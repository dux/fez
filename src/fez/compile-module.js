/**
 * Build-time compiler: turn a .fez source into an ES module.
 *
 * The module reads the fez runtime from `window.Fez` (the runtime is loaded once
 * by the host page), defines the component class, registers it with
 * `Fez(name, Klass)` and default-exports the class. All checks run at build time:
 * component name, script syntax, style scope and template compilation (strict).
 * The template itself is compiled into the module (`Klass.FEZ_TEMPLATE`), so the
 * browser evaluates no code from strings (see lib/template-precompile.js).
 *
 * The bundler entry of the Vite and Rollup plugins, and what `fez compile`
 * checks and prints. The runtime `<script fez="...">` / `Fez.compile` path is
 * compile.js.
 */

import path from 'node:path';
import { extractFezDefinitions, formatSourceError, parseFezSource } from './lib/source-parser.js';
import { assertStyleScope } from './lib/validate.js';
import { stripTypeScript } from './lib/strip-types.js';
import { parseComponentScript } from './lib/script-module.js';
import { precompileTemplate } from './lib/template-precompile.js';
import { locateSlimError } from './lib/slim.js';
import { trimTemplateLines } from './lib/class-source.js';
import minifyCss from './lib/minify-css.js';

function assertName(name) {
  if (!name.includes('-')) {
    throw new Error(
      `Invalid component name "${name}". Custom element names must contain a dash (e.g., 'my-element', 'ui-button').`,
    );
  }
}

// `(line N, column M)`, counted from the start of the <script> content
const at = (location) => (location ? ` (line ${location.line}, column ${location.column})` : '');

// The template as module code (see lib/template-precompile.js), or null
function compileTemplate(name, html, template, moduleNames) {
  if (!/\w/.test(html)) {
    return null;
  }
  try {
    return precompileTemplate(html, { name, moduleNames });
  } catch (error) {
    const line = template.lang === 'slim' ? locateSlimError(html, template.map) : null;
    const message = `FEZ template compile error in <${name}>: ${error.message}`;
    throw new Error(line ? `<slim> line ${line}: ${message}` : message);
  }
}

/**
 * Compile a single component. Returns its script parts (see
 * lib/script-module.js), CSS, head, template and metadata, or throws on any
 * error.
 */
function compileUnit(name, source, { minify }) {
  const parts = parseFezSource(source, { dedentDocs: true });
  if (parts.errors.length) {
    throw new Error(formatSourceError(parts.errors[0]));
  }

  assertName(name);
  const html = trimTemplateLines(parts.html);
  let script = parts.script;
  if (parts.scriptLang === 'ts') {
    // esbuild drops an import nothing in the script reads; the template may read it
    const keep = compileTemplate(name, html, parts.template)?.names;
    try {
      script = stripTypeScript(script, { keep });
    } catch (error) {
      throw new Error(error.message + at(error.location));
    }
  }
  let parsed;
  try {
    parsed = parseComponentScript(script);
  } catch (error) {
    throw new Error(`<${name}> script error: ${error.message}${at(error.location)}`);
  }
  assertStyleScope(name, parts.style, false);
  assertStyleScope(name, parts.styleGlobal, true);
  const template = compileTemplate(name, html, parts.template, parsed.names);
  // a name both the module and the class define resolves to the module's
  // binding; the author says which one is meant
  for (const use of template?.moduleUses || []) {
    if (parsed.members.has(use)) {
      throw new Error(
        `<${name}> template reads "${use}", which is both a module-level name and a component member: write fez.${use} for the member, or rename one of them`,
      );
    }
  }

  let { style, styleGlobal } = parts;
  if (minify) {
    style = minifyCss(style);
    styleGlobal = minifyCss(styleGlobal);
  }

  const metadata = [];
  if (!minify && parts.info?.trim()) {
    metadata.push(`Fez.index.ensure('${name}').info = ${JSON.stringify(parts.info)};`);
  }
  if (!minify && parts.demo?.trim()) {
    metadata.push(`Fez.index.ensure('${name}').demo = ${JSON.stringify(parts.demo)};`);
  }

  return {
    ...parsed,
    css: style?.trim() ? `:fez {\n${style}\n}` : '',
    cssGlobal: styleGlobal?.trim() ? styleGlobal : '',
    head: parts.head?.trim() || '',
    template,
    registration: metadata.join('\n'),
  };
}

/**
 * The import statements of every component, one per binding, so two components
 * may import the same name. A name two components bind to different imports
 * is an error: all imports share the module top.
 */
function importStatements(units) {
  const statements = new Set();
  const bound = new Map();
  for (const { name, imports } of units) {
    for (const { source, tail, specifiers } of imports) {
      const from = `${JSON.stringify(source)}${tail ? ` ${tail}` : ''}`;
      if (!specifiers.length) {
        statements.add(`import ${from};`);
      }
      for (const { kind, imported, local } of specifiers) {
        const binding =
          kind === 'ImportDefaultSpecifier'
            ? local
            : kind === 'ImportNamespaceSpecifier'
              ? `* as ${local}`
              : `{ ${imported} as ${local} }`;
        const statement = `import ${binding} from ${from};`;
        const previous = bound.get(local);
        if (previous && previous.statement !== statement) {
          throw new Error(
            `<${name}> imports "${local}" differently than <${previous.name}> in the same file; rename one of them`,
          );
        }
        bound.set(local, { name, statement });
        statements.add(statement);
      }
    }
  }
  return [...statements];
}

/**
 * Compile a .fez file into a complete ES module source string.
 *
 * @param {string} filePath - Absolute path, used for the default component name
 * @param {string} source - .fez source
 * @param {Object} [options]
 * @param {boolean} [options.minify=false] - drop <info>/<demo> metadata and minify component CSS
 * @returns {string}
 */
export function compileFileToModule(filePath, source, options = {}) {
  const minify = options.minify === true;

  const { definitions, errors } = extractFezDefinitions(source);
  if (errors.length) {
    throw new Error(formatSourceError(errors[0]));
  }
  const units = (
    definitions.length
      ? definitions.map((definition) => ({ name: definition.name, source: definition.source }))
      : [{ name: path.basename(filePath, '.fez'), source }]
  ).map((unit) => ({ name: unit.name, ...compileUnit(unit.name, unit.source, { minify }) }));

  const classBlocks = [];
  const registrations = [];
  units.forEach((unit, index) => {
    const varName = `__fez_component_${index}`;
    const head = unit.head ? `Fez.head(${JSON.stringify(unit.head)});\n` : '';
    // the script gets a block of its own, so two components of one file may
    // both declare `const helper`; the template sits in it, so it sees the
    // script's module-level names
    const template = unit.template
      ? `${varName}.FEZ_TEMPLATE = { render: ${unit.template.code}, slotUnwrap: ${unit.template.slotUnwrap}, slotLive: ${unit.template.slotLive}, directives: ${JSON.stringify(unit.template.directives)} };\n`
      : '';
    const statics = [
      unit.css && `${varName}.CSS = ${JSON.stringify(unit.css)};`,
      unit.cssGlobal && `${varName}.CSS_GLOBAL = ${JSON.stringify(unit.cssGlobal)};`,
    ].filter(Boolean);
    classBlocks.push(
      [
        `// --- ${unit.name} ---\nlet ${varName};\n{\n${head}${unit.before.trim()}`,
        `${varName} = ${unit.klass};`,
        `${unit.after.trim()}\n${template}}`,
        ...statics,
        '',
      ].join('\n'),
    );
    registrations.push(`Fez('${unit.name}', ${varName});`);
    if (unit.registration) {
      registrations.push(unit.registration);
    }
  });

  const imports = importStatements(units);
  const lines = [
    ...imports,
    imports.length ? '' : null,
    `const Fez = window.Fez;`,
    `if (!Fez) throw new Error('fez runtime not loaded: load fez (window.Fez) before component modules');`,
    '',
    ...classBlocks,
    '',
    ...registrations,
    '',
    `export default __fez_component_0;`,
    '',
  ].filter((line) => line !== null);

  return lines.join('\n');
}
