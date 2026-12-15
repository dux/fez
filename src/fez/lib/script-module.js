// Build-time parse of a component <script> as ES module code (acorn), shared by
// the bundler plugin (compile-module.js) and `fez compile`, so both accept and
// reject the same scripts.
//
// A script is module code around one anonymous `class { }`, or a bare class
// body. `class {` alone is no valid statement, so it is parsed as
// `export default class {`, and a bare body is wrapped in one. Module code may
// follow the class and use `import.meta`. Imports come back as data for the
// module top; the rest keeps its source order around the class.

import { parse } from 'acorn';
import { findAnonymousClass } from './validate.js';
import { patternNames } from './template-precompile.js';

const EXPORT = 'export default ';

/**
 * @param {string} script - the component script (TypeScript already stripped)
 * @returns {{ imports: Array<{ source: string, tail: string, specifiers: Array<{ kind: string, imported: string, local: string }> }>, before: string, klass: string, after: string, names: Set<string>, members: Set<string> }}
 *   `names`: what the module binds (imports, top-level declarations);
 *   `members`: the class's own instance fields and methods.
 *   Throws an Error with `location: { line, column }` (1-based, within the script) on bad syntax.
 */
export function parseComponentScript(script) {
  const found = findAnonymousClass(script);
  let source;
  let lineShift = 0;
  let classLine = 0;
  let classColumn = 0;
  if (found) {
    const head = script.slice(0, found.index);
    classLine = head.split('\n').length;
    classColumn = found.index - (head.lastIndexOf('\n') + 1);
    source = head + EXPORT + script.slice(found.index);
  } else {
    source = `${EXPORT}class {\n${script}\n}`;
    lineShift = 1;
  }

  // a position in `source` back to the script the author wrote
  const fail = (message, loc) => {
    const error = new Error(message);
    let { line, column } = loc;
    if (found && line === classLine && column >= classColumn + EXPORT.length) {
      column -= EXPORT.length;
    }
    line = Math.min(Math.max(line - lineShift, 1), script.split('\n').length);
    error.location = { line, column: column + 1 };
    return error;
  };

  let ast;
  try {
    ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
  } catch (error) {
    throw fail(error.message.replace(/ \(\d+:\d+\)$/, ''), error.loc || { line: 1, column: 0 });
  }

  const imports = [];
  const cuts = [];
  const names = new Set();
  let component;
  for (const node of ast.body) {
    if (node.type === 'VariableDeclaration') {
      node.declarations.forEach((declaration) => patternNames(declaration.id, names));
    } else if (node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') {
      names.add(node.id.name);
    } else if (node.type === 'ImportDeclaration') {
      node.specifiers.forEach((s) => names.add(s.local.name));
      imports.push({
        source: node.source.value,
        // import attributes (`with { type: 'json' }`)
        tail: source.slice(node.source.end, node.end).replace(/;\s*$/, '').trim(),
        specifiers: node.specifiers.map((s) => ({
          kind: s.type,
          imported: s.imported
            ? s.imported.type === 'Literal'
              ? s.imported.raw
              : s.imported.name
            : '',
          local: s.local.name,
        })),
      });
      cuts.push([node.start, node.end]);
    } else if (node.type === 'ExportDefaultDeclaration' && !component) {
      component = node;
    } else if (node.type.startsWith('Export')) {
      throw fail(
        'export is not allowed in a component script: the component class is what the module exports',
        node.loc.start,
      );
    }
  }

  // the source between two positions, without the imports in it
  const slice = (from, to) => {
    let out = '';
    for (const [start, end] of cuts) {
      if (start >= from && end <= to) {
        out += source.slice(from, start);
        from = end;
      }
    }
    return out + source.slice(from, to);
  };

  const members = new Set();
  for (const member of component.declaration.body.body) {
    if (!member.static && !member.computed && member.key?.type === 'Identifier') {
      members.add(member.key.name);
    }
  }

  return {
    imports,
    before: slice(0, component.start),
    klass: source.slice(component.declaration.start, component.declaration.end),
    after: slice(component.end, source.length),
    names,
    members,
  };
}
