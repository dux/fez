// Assemble the component class source of the runtime compiler (compile.js)
// from parsed .fez parts. The bundler plugin and `fez compile` emit modules
// instead (compile-module.js).

import { splitScript } from './validate.js';

// <pre>/<textarea> bodies keep their indentation
const PRESERVE_RE = /<(pre|textarea)\b[\s\S]*?<\/\1\s*>/gi;

export function escapeTemplateLiteral(value) {
  return String(value).replaceAll('\\', '\\\\').replaceAll('`', '\\`').replaceAll('$', '\\$');
}

/**
 * Trim every template line, except inside <pre> and <textarea>.
 */
export function trimTemplateLines(html) {
  const kept = [];
  const masked = String(html).replace(PRESERVE_RE, (block) => {
    kept.push(block);
    return `\u0000${kept.length - 1}\u0000`;
  });
  return masked
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\u0000(\d+)\u0000/g, (_, index) => kept[index]);
}

/**
 * Split the script around its anonymous class (a bare script is the class
 * body) and append the CSS, CSS_GLOBAL and HTML fields to the class as
 * template literals. Returns { preamble, klass, after }: the module code before
 * the class, the class expression and the module code after it.
 */
export function buildClassSource(parts) {
  const [style, styleGlobal, html] = [parts.style, parts.styleGlobal, parts.html].map((v) =>
    String(v || ''),
  );
  const { preamble, body, after } = splitScript(parts.script || '');

  const fields = [];
  if (style.trim()) {
    fields.push(`CSS = \`:fez {\n${escapeTemplateLiteral(style)}\n}\``);
  }
  if (styleGlobal.trim()) {
    fields.push(`CSS_GLOBAL = \`${escapeTemplateLiteral(styleGlobal)}\``);
  }
  if (/\w/.test(html)) {
    fields.push(`HTML = \`${escapeTemplateLiteral(html.trim())}\``);
  }

  return { preamble, klass: `class {${body}\n  ${fields.join('\n  ')}\n}`, after };
}
