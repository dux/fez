// A .fez script compiled in the browser (compile.js) runs as classic code
// through evaluate(): its template is compiled in the script's scope and needs
// `with`, which module code forbids. So the module syntax a script may use is
// lowered here: each static import becomes `await import()` (the script then
// runs in an async function), and `import.meta` becomes `{ url }` of the .fez
// file. Relative specifiers resolve against the .fez file, bare ones through
// the script's Fez.head({ importmap }) and then the page's importmap.
// Imported names are bound once, when the import settles (no live bindings).

// `import 'x'` and `import <clause> from 'x'`, optionally `with { ... }`
const IMPORT_RE =
  /^[ \t]*import(?![\w$]|\s*[(.])\s*(?:([^'";]*?)\s*from\s*)?(['"])([^'"\n]+)\2\s*(?:with\s*(\{[^}]*\}))?[ \t]*;?/gm;
const IMPORT_META_RE = /\bimport\.meta\b/g;

/**
 * @param {string} code - the script with the component class in it
 * @param {string} base - URL the .fez file was loaded from (or the page)
 * @param {Object} imports - importmap entries the script declared
 * @returns {{ code: string, async: boolean }}
 */
export function lowerModuleSyntax(code, base, imports = {}) {
  let count = 0;
  code = code.replace(IMPORT_RE, (statement, clause, _quote, specifier, attributes) => {
    const url = JSON.stringify(resolveSpecifier(specifier, base, imports));
    const load = `await import(${url}${attributes ? `, { with: ${attributes} }` : ''})`;
    if (!clause) {
      return `${load};`;
    }
    const module = `__fez_module_${count++}`;
    return `const ${module} = ${load};${bindings(clause.trim(), module)}`;
  });
  const lowered = count > 0;
  if (code.search(IMPORT_META_RE) >= 0) {
    code = `const __fez_import_meta = { url: ${JSON.stringify(base)} };\n${code.replace(IMPORT_META_RE, '__fez_import_meta')}`;
  }
  return { code: lowered ? `return (async () => {\n${code}\n})();` : code, async: lowered };
}

// `d`, `* as ns`, `{ a, b as c }`, `d, * as ns`, `d, { a }` -> const declarations
function bindings(clause, module) {
  const out = [];
  let rest = clause;
  const head = rest.match(/^([\w$]+)\s*(?:,\s*|$)/);
  if (head) {
    out.push(`const ${head[1]} = ${module}.default;`);
    rest = rest.slice(head[0].length);
  }
  const namespace = rest.match(/^\*\s*as\s+([\w$]+)/);
  if (namespace) {
    out.push(`const ${namespace[1]} = ${module};`);
  } else if (rest.startsWith('{')) {
    const names = rest
      .slice(1, rest.lastIndexOf('}'))
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean)
      .map((name) => name.replace(/^(\S+)\s+as\s+([\w$]+)$/, '$1: $2'));
    out.push(`const { ${names.join(', ')} } = ${module};`);
  }
  return out.join('');
}

function resolveSpecifier(specifier, base, imports) {
  if (/^\.{0,2}\//.test(specifier)) {
    return new URL(specifier, base).href;
  }
  if (/^[a-z][a-z\d+.-]*:/i.test(specifier)) {
    return specifier;
  }
  if (imports[specifier]) {
    return imports[specifier];
  }
  // the longest "prefix/" entry, like an importmap
  const prefix = Object.keys(imports)
    .filter((key) => key.endsWith('/') && specifier.startsWith(key))
    .sort((a, b) => b.length - a.length)[0];
  return prefix ? imports[prefix] + specifier.slice(prefix.length) : specifier;
}
