// v: 4.3.5 | AGENTS: https://raw.githubusercontent.com/dux/fez/refs/heads/main/AGENTS.md
import {
  fez_core_default,
  wrapRender
} from "./chunk-SDEAE7MF.js";
import {
  evaluate,
  loadText
} from "./chunk-GJKNTAIC.js";

// src/fez/lib/template-compiler-lib.js
var JS_GLOBALS = /* @__PURE__ */ new Set([
  "console",
  "window",
  "document",
  "globalThis",
  "Math",
  "JSON",
  "Date",
  "Array",
  "Object",
  "String",
  "Number",
  "Boolean",
  "RegExp",
  "Error",
  "TypeError",
  "RangeError",
  "Promise",
  "Map",
  "Set",
  "WeakMap",
  "WeakSet",
  "Symbol",
  "Intl",
  "URL",
  "URLSearchParams",
  "FormData",
  "Blob",
  "CustomEvent",
  "localStorage",
  "parseInt",
  "parseFloat",
  "isNaN",
  "isFinite",
  "encodeURIComponent",
  "decodeURIComponent",
  "encodeURI",
  "decodeURI",
  "structuredClone",
  "queueMicrotask",
  "requestAnimationFrame",
  "cancelAnimationFrame",
  "setTimeout",
  "setInterval",
  "clearTimeout",
  "clearInterval",
  "alert",
  "confirm",
  "prompt",
  "fetch",
  "event",
  "Fez",
  "fez"
]);
var JS_KEYWORDS = /* @__PURE__ */ new Set([
  "if",
  "for",
  "while",
  "switch",
  "catch",
  "return",
  "typeof",
  "function",
  "new",
  "delete",
  "void",
  "do",
  "else",
  "in",
  "of",
  "instanceof"
]);
var COMPONENT_NAMES = /* @__PURE__ */ new Set(["state", "props", "globalState"]);
function mapIdentifiers(code, fn) {
  let out = "";
  let i = 0;
  while (i < code.length) {
    const ch = code[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      let j = i + 1;
      while (j < code.length && code[j] !== ch) {
        j += code[j] === "\\" ? 2 : 1;
      }
      out += code.slice(i, j + 1);
      i = j + 1;
    } else if (/[0-9]/.test(ch)) {
      let j = i + 1;
      while (j < code.length && /[\w.]/.test(code[j])) {
        j++;
      }
      out += code.slice(i, j);
      i = j;
    } else if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < code.length && /[\w$]/.test(code[j])) {
        j++;
      }
      const name = code.slice(i, j);
      const before = out.trimEnd();
      const prev = before[before.length - 1];
      const next = code.slice(j).trimStart()[0];
      const isProperty = prev === "." && before[before.length - 2] !== ".";
      const isKey = next === ":" && (prev === "{" || prev === ",");
      out += isProperty || isKey ? name : fn(name, next);
      i = j;
    } else {
      out += ch;
      i++;
    }
  }
  return out;
}
function prefixComponentNames(body, keep = []) {
  return mapIdentifiers(body, (name, next) => {
    if (keep.includes(name)) {
      return name;
    }
    if (COMPONENT_NAMES.has(name) || next === "(" && !JS_GLOBALS.has(name) && !JS_KEYWORDS.has(name)) {
      return `fez.${name}`;
    }
    return name;
  });
}
function parseLoopBinding(binding) {
  const isDestructured = binding.startsWith("[");
  if (isDestructured) {
    const match = binding.match(/^\[([^\]]+)\](?:\s*,\s*(\w+))?$/);
    if (match) {
      return {
        params: match[1].split(",").map((s) => s.trim()),
        indexParam: match[2] || null,
        isDestructured: true
      };
    }
  }
  const parts = binding.split(",").map((s) => s.trim());
  if (parts.length === 2) {
    return { params: parts, indexParam: null, isDestructured: true };
  }
  return { params: parts, indexParam: null, isDestructured: false };
}
function getLoopVarNames(binding, implicitIndex = true) {
  const parsed = parseLoopBinding(binding);
  const names = [...parsed.params];
  if (parsed.indexParam) {
    names.push(parsed.indexParam);
  }
  if (implicitIndex && !names.includes("i") && (parsed.params.length === 1 || parsed.isDestructured)) {
    names.push("i");
  }
  return names;
}
function getLoopItemVars(binding, objectPairs = false) {
  const parsed = parseLoopBinding(binding);
  if (parsed.isDestructured && parsed.params.length === 2) {
    return objectPairs ? [parsed.params[0], parsed.params[1]] : [parsed.params[0]];
  }
  if (parsed.isDestructured) {
    return parsed.params;
  }
  if (parsed.params.length >= 3) {
    return parsed.params.slice(0, -1);
  }
  if (parsed.params.length === 2) {
    return [parsed.params[0]];
  }
  return parsed.params;
}
function buildCollectionExpr(collection, binding) {
  const parsed = parseLoopBinding(binding);
  if (parsed.isDestructured && parsed.params.length === 2) {
    return `Fez.util.toPairs(${collection})`;
  }
  if (parsed.isDestructured || parsed.params.length >= 3) {
    return `((_c)=>Array.isArray(_c)?_c:(_c&&typeof _c==="object")?Object.entries(_c):[])(${collection})`;
  }
  return `(${collection}||[])`;
}
function buildLoopParams(binding, depth = 0, outerVars = []) {
  const parsed = parseLoopBinding(binding);
  let head;
  let index;
  if (parsed.isDestructured) {
    head = "[" + parsed.params.join(", ") + "]";
    index = parsed.indexParam || (parsed.params.includes("i") || outerVars.includes("i") ? null : "i");
  } else if (parsed.params.length >= 3) {
    const params = [...parsed.params];
    index = params.pop();
    head = "[" + params.join(", ") + "]";
  } else {
    head = parsed.params[0];
    index = head === "i" ? "_i" : "i";
  }
  const hidden = `_fezI${depth}`;
  return {
    params: `${head}, ${hidden}, _fezA${depth}` + (index ? `, ${index} = ${hidden}` : ""),
    implicitIndex: index === "i"
  };
}
function isArrowFunction(expr) {
  return /^\s*(?:async\s+)?(\([^)]*\)|[a-zA-Z_$][a-zA-Z0-9_$]*)\s*=>/.test(expr);
}
function transformArrowToHandler(expr, loopVars = [], loopItemVars = [], maybeItemVars = []) {
  expr = expr.replace(/^\s*async\s+/, "");
  const arrowMatch = expr.match(/^\s*(?:\([^)]*\)|[a-zA-Z_$][a-zA-Z0-9_$]*)\s*=>\s*(.+)$/s);
  if (!arrowMatch) {
    return expr;
  }
  let body = arrowMatch[1].trim();
  const paramMatch = expr.match(/^\s*\(?\s*([a-zA-Z_$][a-zA-Z0-9_$]*)?\s*(?:,\s*[^)]+)?\)?\s*=>/);
  const eventParam = paramMatch?.[1];
  if (eventParam && eventParam !== "event") {
    body = mapIdentifiers(body, (name) => name === eventParam ? "event" : name);
  }
  const used = /* @__PURE__ */ new Set();
  mapIdentifiers(body, (name) => {
    used.add(name);
    return name;
  });
  const usedItemVars = loopItemVars.filter((name) => used.has(name));
  body = prefixComponentNames(body, loopVars);
  const slot = `'Fez(' + UID + ').fezGlobals.handler(' + fez.fezGlobals.setHandler((event) => ${body}) + ')(event)'`;
  if (usedItemVars.length > 0) {
    return `\${${slot}}`;
  }
  const interpolated = mapIdentifiers(
    body,
    (name) => loopVars.includes(name) ? `\${${name}}` : name
  );
  const usedMaybe = maybeItemVars.filter((name) => used.has(name));
  if (!usedMaybe.length) {
    return interpolated;
  }
  const isObject = usedMaybe.map((name) => `(typeof ${name} === 'object' && ${name} !== null)`).join(" || ");
  return `\${${isObject} ? ${slot} : \`${interpolated.replace(/`/g, "\\`")}\`}`;
}
function extractBracedExpression(text, startIndex) {
  let depth = 0;
  let i = startIndex;
  while (i < text.length) {
    const char = text[i];
    if (char === "{") {
      depth++;
    } else if (char === "}") {
      depth--;
      if (depth === 0) {
        return { expression: text.slice(startIndex + 1, i), endIndex: i };
      }
    } else if (char === '"' || char === "'" || char === "`") {
      const quote = char;
      i++;
      while (i < text.length && text[i] !== quote) {
        if (text[i] === "\\") {
          i++;
        }
        i++;
      }
    }
    i++;
  }
  throw new Error(`Unmatched brace at ${startIndex}`);
}
function scanTagEnd(text, pos) {
  let j = pos;
  while (j < text.length) {
    const ch = text[j];
    if (ch === '"' || ch === "'") {
      const close = text.indexOf(ch, j + 1);
      if (close < 0) {
        return -1;
      }
      j = close + 1;
    } else if (ch === "{") {
      try {
        j = extractBracedExpression(text, j).endIndex + 1;
      } catch {
        j++;
      }
    } else if (ch === ">") {
      return j;
    } else {
      j++;
    }
  }
  return -1;
}
function scanAttributes(tag) {
  const attrs = [];
  let j = tag.search(/[\s/>]/);
  while (j >= 0 && j < tag.length) {
    const start = j;
    while (/\s/.test(tag[j] || "")) {
      j++;
    }
    if (j >= tag.length || tag[j] === ">" || tag[j] === "/" && tag[j + 1] === ">") {
      break;
    }
    const nameStart = j;
    while (j < tag.length && !/[\s=>]/.test(tag[j]) && !(tag[j] === "/" && tag[j + 1] === ">")) {
      j++;
    }
    const attr = { name: tag.slice(nameStart, j), value: "", quote: "", start };
    if (j === nameStart) {
      j++;
      continue;
    }
    if (tag[j] === "=") {
      j++;
      const q = tag[j];
      if (q === '"' || q === "'") {
        const close = tag.indexOf(q, j + 1);
        attr.value = tag.slice(j + 1, close);
        attr.quote = q;
        j = close + 1;
      } else if (q === "{") {
        const { expression, endIndex } = extractBracedExpression(tag, j);
        attr.value = expression;
        attr.quote = "{";
        j = endIndex + 1;
      } else {
        const valueStart = j;
        while (j < tag.length && !/[\s>]/.test(tag[j])) {
          j++;
        }
        attr.value = tag.slice(valueStart, j);
      }
    }
    attr.end = j;
    attrs.push(attr);
  }
  return attrs;
}
function mapTags(text, fn) {
  let out = "";
  let pos = 0;
  while (pos < text.length) {
    const ch = text[pos];
    if (ch === "\\" && text[pos + 1] === "{") {
      out += "\\{";
      pos += 2;
    } else if (ch === "{") {
      let end;
      try {
        end = extractBracedExpression(text, pos).endIndex;
      } catch {
        end = pos;
      }
      out += text.slice(pos, end + 1);
      pos = end + 1;
    } else if (ch === "<" && /[a-zA-Z]/.test(text[pos + 1] || "")) {
      const end = scanTagEnd(text, pos + 1);
      if (end < 0) {
        out += text.slice(pos);
        break;
      }
      out += fn(text.slice(pos, end + 1));
      pos = end + 1;
    } else {
      out += ch;
      pos++;
    }
  }
  return out;
}
var ENTITIES = { "&lt;": "<", "&gt;": ">", "&amp;": "&", "&quot;": '"', "&#39;": "'" };
var RAW_TEXT_RE = /<(script|style)\b[\s\S]*?<\/\1\s*>/gi;
var DIRECTIVE_ATTR_RE = /(\s(?::|class:|style:)[\w-]+=)(["'])([\s\S]*?)\2/g;
function decodeExpressionEntities(text) {
  const raw = [];
  const keep = (block) => {
    raw.push(block);
    return `\0${raw.length - 1}\0`;
  };
  const masked = text.replace(RAW_TEXT_RE, keep).replace(
    DIRECTIVE_ATTR_RE,
    (_, head, quote, value) => keep(
      head + quote + value.replace(
        /&(?:lt|gt|amp|quot|#39);/g,
        (e) => ENTITIES[e] === quote ? e : ENTITIES[e]
      ) + quote
    )
  );
  let out = "";
  let pos = 0;
  while (pos < masked.length) {
    if (masked[pos] !== "{") {
      out += masked[pos++];
      continue;
    }
    let end;
    try {
      end = extractBracedExpression(masked, pos).endIndex;
    } catch {
      out += masked[pos++];
      continue;
    }
    out += masked.slice(pos, end + 1).replace(/&(?:lt|gt|amp|quot|#39);/g, (e) => ENTITIES[e]);
    pos = end + 1;
  }
  return out.replace(/\u0000(\d+)\u0000/g, (_, index) => raw[index]);
}
function getAttributeContext(text, pos) {
  let j = pos - 1;
  while (j >= 0 && (text[j] === "{" || text[j] === " " || text[j] === "	")) {
    j--;
  }
  if (j >= 0 && text[j] === "=") {
    j--;
    while (j >= 0 && (text[j] === " " || text[j] === "	")) {
      j--;
    }
    const attrEnd = j + 1;
    while (j >= 0 && /[a-zA-Z0-9_:-]/.test(text[j])) {
      j--;
    }
    const attrName = text.slice(j + 1, attrEnd);
    if (attrName && /^[a-zA-Z]/.test(attrName) && (j < 0 || /\s/.test(text[j])) && !quotedAttrContext(text, j)) {
      return attrName.toLowerCase();
    }
  }
  return null;
}
function quotedAttrContext(text, pos) {
  const tagStart = text.lastIndexOf("<", pos);
  if (tagStart < 0) {
    return null;
  }
  let quote = null;
  let name = null;
  let k = tagStart;
  while (k < pos) {
    const ch = text[k];
    if (quote) {
      if (ch === quote) {
        quote = null;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      name = text.slice(tagStart, k).match(/([^\s=]+)\s*=\s*$/)?.[1] || "";
    } else if (ch === "{") {
      try {
        k = extractBracedExpression(text, k).endIndex;
      } catch {
      }
    } else if (ch === ">") {
      return null;
    }
    k++;
  }
  return quote ? { name } : null;
}
function getEventAttributeContext(text, pos) {
  const attr = getAttributeContext(text, pos);
  if (attr && /^on[a-z]+$/.test(attr)) {
    return attr;
  }
  return null;
}
var PRESERVE_WHITESPACE_RE = /<(pre|textarea)\b[\s\S]*?<\/\1\s*>/gi;
var NODE_GAP_RE = /(>|\{(?:[#:/]|@const\s)[^{}]*\})\s+(?=<|\{(?:[#:/]|@const\s))/g;
function stripNodeWhitespace(text) {
  const kept = [...text.matchAll(PRESERVE_WHITESPACE_RE)].map((m) => [
    m.index,
    m.index + m[0].length
  ]);
  return text.replace(NODE_GAP_RE, (gap, lead, offset) => {
    const start = offset + lead.length;
    return kept.some(([from, to]) => start >= from && start < to) ? gap : lead;
  });
}

// src/fez/lib/close-custom-tags.js
var SELF_CLOSING_TAGS = /* @__PURE__ */ new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "source",
  "track",
  "wbr"
]);
function closeCustomTags(html) {
  const tagRe = /<([a-z][a-z0-9-]*)\b/gi;
  let out = "";
  let pos = 0;
  let match;
  while (match = tagRe.exec(html)) {
    const attrsStart = match.index + match[0].length;
    const end = scanTagEnd(html, attrsStart);
    if (end < 0) {
      break;
    }
    const tag = match[1];
    const attrs = html.slice(attrsStart, end);
    if (attrs.trimEnd().endsWith("/") && !SELF_CLOSING_TAGS.has(tag.toLowerCase())) {
      out += html.slice(pos, match.index) + `<${tag}${attrs.replace(/\s*\/$/, "")}></${tag}>`;
      pos = end + 1;
    }
    tagRe.lastIndex = end + 1;
  }
  return out + html.slice(pos);
}

// src/fez/lib/slim.js
var VOID_TAGS = /* @__PURE__ */ new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr"
]);
var OPENERS = /* @__PURE__ */ new Set(["if", "unless", "each", "for", "await"]);
var CONTINUATIONS = {
  if: ["else if", "else"],
  unless: ["else"],
  each: ["else"],
  for: ["else"],
  await: ["then", "catch"]
};
var KEYWORDS = "- if, - else if, - else, - unless, - each, - for, - await, - then, - catch";
var EACH_HINT = "use `- each list as item` (or `- list.each do |item|`)";
function slimToFez(source, { pretty = false, lineOffset = 0 } = {}) {
  const errors = [];
  const error = (message, line, column = 1) => errors.push({ message, line, column });
  const root = buildTree(readLines(source), error);
  const pieces = [];
  renderChildren(root.children, 0, pieces, error);
  if (pretty) {
    const html2 = pieces.map(
      (p) => `${p.close ? "    " : String(p.line + lineOffset).padStart(4)} | ${"  ".repeat(p.depth)}${p.text}`
    ).join("\n");
    return { html: html2, map: [], errors };
  }
  let html = "";
  const map = [];
  for (const piece of pieces) {
    map.push([html.length, piece.line]);
    html += piece.text;
  }
  return { html, map, errors };
}
function readLines(source) {
  const lines = [];
  const physical = source.split(/\r?\n/);
  for (let i = 0; i < physical.length; i++) {
    const line = i + 1;
    let text = physical[i].replace(/\s+$/, "");
    while (/(^|\s)\\$/.test(text) && i + 1 < physical.length) {
      text = `${text.slice(0, -1).trimEnd()} ${physical[++i].trim()}`;
    }
    if (text.trim()) {
      const indent = text.match(/^[ \t]*/)[0];
      lines.push({ line, indent, column: indent.length + 1, text: text.slice(indent.length) });
    }
  }
  return lines;
}
function buildTree(lines, error) {
  const root = { indent: -1, children: [] };
  const stack = [root];
  let indentChar = null;
  for (const node of lines) {
    node.children = [];
    const width = node.indent.length;
    if (node.indent) {
      const chars = new Set(node.indent);
      indentChar ||= node.indent[0];
      if (chars.size > 1 || !chars.has(indentChar)) {
        error("Mixed tabs and spaces in indentation", node.line);
      }
    }
    while (stack.at(-1).indent >= width) {
      stack.pop();
    }
    const parent = stack.at(-1);
    if (parent.childIndent === void 0) {
      parent.childIndent = width;
    } else if (parent.childIndent !== width) {
      error(
        `Inconsistent indentation: expected ${parent.childIndent} columns, got ${width}`,
        node.line
      );
    }
    node.indent = width;
    parent.children.push(node);
    stack.push(node);
  }
  return root;
}
function renderChildren(nodes, depth, out, error) {
  let prevText = false;
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const control = node.text[0] === "-" ? parseControl(node, error) : null;
    if (!control) {
      const start = out.length;
      renderNode(node, depth, out, error);
      const piece = out[start];
      if (piece?.isText && prevText) {
        piece.text = ` ${piece.text}`;
      }
      prevText = !!piece?.isText;
      continue;
    }
    prevText = false;
    if (control.skip) {
      continue;
    }
    if (!OPENERS.has(control.keyword)) {
      error(`\`- ${control.keyword}\` without a matching opener`, node.line, node.column);
      continue;
    }
    out.push({
      text: `{#${control.keyword}${control.expr ? ` ${control.expr}` : ""}}`,
      line: node.line,
      depth
    });
    renderChildren(node.children, depth + 1, out, error);
    const allowed = CONTINUATIONS[control.keyword];
    let closed = false;
    while (i + 1 < nodes.length && nodes[i + 1].text[0] === "-" && !closed) {
      const next = parseControl(nodes[i + 1], error);
      if (!next || next.skip || !allowed.includes(next.keyword)) {
        break;
      }
      i++;
      if (control.keyword === "if" && next.keyword === "else") {
        closed = true;
      }
      const expr = next.expr ? ` ${next.expr}` : "";
      out.push({ text: `{:${next.keyword}${expr}}`, line: nodes[i].line, depth });
      renderChildren(nodes[i].children, depth + 1, out, error);
    }
    out.push({ text: `{/${control.keyword}}`, line: node.line, depth, close: true });
  }
}
function parseControl(node, error) {
  if (node._control !== void 0) {
    return node._control;
  }
  const body = node.text.slice(1).trim();
  const fail = (message) => {
    error(message, node.line, node.column);
    return node._control = { skip: true };
  };
  const ruby = body.match(/^(.+?)\.(each|each_with_index)\s+do\s*\|\s*([^|]*?)\s*\|$/);
  if (ruby) {
    if (!ruby[3]) {
      return fail(`Empty block parameters - ${EACH_HINT}`);
    }
    return node._control = { keyword: "each", expr: `${ruby[1]} as ${ruby[3]}` };
  }
  if (/\.(each|each_with_index|map|times|each_pair)\b/.test(body)) {
    return fail(`Unsupported Ruby iterator \`- ${body}\` - ${EACH_HINT}`);
  }
  const [, word = "", rest = ""] = body.match(/^(\S*)\s*(.*)$/);
  if (word === "end") {
    return fail("`- end` is not needed - nesting comes from indentation");
  }
  if (word === "elsif" || word === "else" && /^if\b/.test(rest)) {
    const expr = word === "elsif" ? rest : rest.slice(2).trim();
    return expr ? node._control = { keyword: "else if", expr } : fail("`- else if` needs a condition");
  }
  if (!OPENERS.has(word) && !["else", "then", "catch"].includes(word)) {
    return fail(`Unknown \`- ${word}\` - use ${KEYWORDS}`);
  }
  if (["if", "unless", "await"].includes(word) && !rest) {
    return fail(`\`- ${word}\` needs an expression`);
  }
  if (word === "each" && !/\sas\s/.test(` ${rest} `)) {
    return fail(`\`- each\` is missing " as " - ${EACH_HINT}`);
  }
  if (word === "for" && !/\sin\s/.test(` ${rest} `)) {
    return fail('`- for` is missing " in " - use `- for item in list`');
  }
  if (word === "else" && rest) {
    return fail("`- else` takes no expression - did you mean `- else if`?");
  }
  return node._control = { keyword: word, expr: rest };
}
function renderNode(node, depth, out, error) {
  const { text, line, column } = node;
  const first = text[0];
  if (first === "/") {
    return;
  }
  if (first === "<") {
    out.push({ text: interpolate(text), line, depth });
    renderChildren(node.children, depth + 1, out, error);
    return;
  }
  if (first === "|" || first === "{" || text.startsWith("#{")) {
    const own = first === "|" ? text.slice(1).replace(/^ /, "") : text;
    const more = node.children.map((child) => childText(child));
    const joined = [own, ...more].filter(Boolean).join(" ");
    out.push({ text: interpolate(joined), line, depth, isText: true });
    return;
  }
  if (first === "=") {
    const output = renderOutput(text, node, error);
    if (output) {
      out.push({ text: output, line, depth });
    }
    if (node.children.length) {
      error("An output line cannot have children", node.children[0].line, node.children[0].column);
    }
    return;
  }
  if (!/[a-zA-Z.#]/.test(first)) {
    error(`Unexpected \`${first}\` - start text lines with \`| \``, line, column);
    return;
  }
  const el = parseElement(node, error);
  if (!el) {
    return;
  }
  const open = `<${el.tag}${el.attrs}>`;
  if (el.nested && !VOID_TAGS.has(el.tag)) {
    out.push({ text: open, line, depth });
    renderNode(el.nested, depth + 1, out, error);
    out.push({ text: `</${el.tag}>`, line, depth, close: true });
    return;
  }
  if (VOID_TAGS.has(el.tag)) {
    if (el.content || el.nested || node.children.length) {
      error(`<${el.tag}> is a void element and cannot have content`, line, column);
    }
    out.push({ text: open, line, depth });
    return;
  }
  if (!node.children.length) {
    out.push({ text: `${open}${el.content}</${el.tag}>`, line, depth });
    return;
  }
  out.push({ text: `${open}${el.content}`, line, depth });
  renderChildren(node.children, depth + 1, out, error);
  out.push({ text: `</${el.tag}>`, line, depth, close: true });
}
function childText(node) {
  const own = node.text[0] === "|" ? node.text.slice(1).trim() : node.text;
  return [own, ...node.children.map(childText)].filter(Boolean).join(" ");
}
function renderOutput(text, node, error) {
  const raw = text.startsWith("==");
  const expr = text.slice(raw ? 2 : 1).trim();
  if (!expr) {
    error(`Empty \`${raw ? "==" : "="}\` output`, node.line, node.column);
    return "";
  }
  return raw ? `{@html ${expr}}` : `{${expr}}`;
}
function parseElement(node, error) {
  const { text, line, column } = node;
  const fail = (message, offset = 0) => {
    error(message, line, column + offset);
    return null;
  };
  let pos = 0;
  let tag = "div";
  const named = text.match(/^[a-zA-Z][\w-]*/);
  if (named) {
    tag = named[0];
    pos = tag.length;
    if (/[A-Z]/.test(tag)) {
      return fail(`Unknown tag \`${tag}\` - start text lines with \`| \``);
    }
  }
  const classes = [];
  let id = null;
  while (text[pos] === "." || text[pos] === "#") {
    const kind = text[pos];
    const token = readShorthand(text, pos + 1);
    if (token.error) {
      return fail(token.error, pos);
    }
    if (!token.value) {
      return fail(`Empty ${kind === "." ? "class" : "id"} after \`${kind}\``, pos);
    }
    if (kind === "#") {
      if (id) {
        return fail("Element has two ids", pos);
      }
      id = token.value;
    } else {
      classes.push(token.value);
    }
    pos = token.end;
  }
  if (text[pos] === ":" && /\s/.test(text[pos + 1] || "")) {
    const start = pos + 1 + text.slice(pos + 1).match(/^\s*/)[0].length;
    return {
      tag,
      attrs: renderAttrs(classes, id, [], fail),
      content: "",
      nested: { text: text.slice(start), line, column: column + start, children: node.children }
    };
  }
  if (pos < text.length && !/[\s=]/.test(text[pos])) {
    return fail(`Unexpected \`${text[pos]}\` after tag`, pos);
  }
  const attrs = [];
  let content = "";
  while (pos < text.length) {
    if (text[pos] === "=") {
      content = renderOutput(text.slice(pos), node, error);
      break;
    }
    while (/\s/.test(text[pos] || "")) {
      pos++;
    }
    if (pos >= text.length) {
      break;
    }
    if (text[pos] === "=") {
      continue;
    }
    if (text[pos] === "|") {
      content = interpolate(text.slice(pos + 1).replace(/^ /, ""));
      break;
    }
    const name = text.slice(pos).match(/^[^\s="'{}|]+(?==)/);
    if (!name) {
      content = interpolate(text.slice(pos));
      break;
    }
    const valueStart = pos + name[0].length + 1;
    const value = readValue(text, valueStart);
    if (value.error) {
      return fail(value.error, valueStart);
    }
    attrs.push({ name: name[0], ...value });
    pos = value.end;
    if (pos < text.length && text[pos] !== "=" && !/\s/.test(text[pos])) {
      return fail(`Expected a space after attribute \`${name[0]}\``, pos);
    }
  }
  return { tag, attrs: renderAttrs(classes, id, attrs, fail), content };
}
function readShorthand(text, start) {
  let depth = 0;
  let pos = start;
  for (; pos < text.length; pos++) {
    const ch = text[pos];
    if (ch === "[" || ch === "(") {
      depth++;
    } else if (ch === "]" || ch === ")") {
      depth--;
    } else if (depth === 0) {
      if (/\s/.test(ch) || ch === "=" || ch === "#" || ch === ":" && /\s/.test(text[pos + 1] || "")) {
        break;
      }
      if (ch === "." && !isDecimalDot(text, pos, start)) {
        break;
      }
    }
  }
  if (depth > 0) {
    return { error: `Unclosed \`[\` or \`(\` in \`${text.slice(start, pos)}\`` };
  }
  return { value: text.slice(start, pos), end: pos };
}
function isDecimalDot(text, pos, start) {
  if (pos === start || !/\d/.test(text[pos - 1])) {
    return false;
  }
  const digits = text.slice(pos + 1).match(/^\d+/);
  return !!digits && !/[a-zA-Z_-]/.test(text[pos + 1 + digits[0].length] || "");
}
function readValue(text, start) {
  const ch = text[start];
  if (ch === '"' || ch === "'") {
    const end = text.indexOf(ch, start + 1);
    if (end === -1) {
      return { error: `Unclosed ${ch} in attribute value` };
    }
    return { quote: ch, value: text.slice(start + 1, end), end: end + 1 };
  }
  if (ch === "{") {
    const end = braceEnd(text, start);
    if (end === -1) {
      return { error: "Unclosed `{` in attribute value" };
    }
    return { expr: text.slice(start, end + 1), end: end + 1 };
  }
  const bare = text.slice(start).match(/^\S+/);
  if (!bare) {
    return { error: 'Missing attribute value - write `name=""` for a boolean attribute' };
  }
  return { quote: '"', value: bare[0], end: start + bare[0].length };
}
function braceEnd(text, start) {
  let depth = 0;
  let quote = null;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === "\\") {
        i++;
      } else if (ch === quote) {
        quote = null;
      }
    } else if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
    } else if (ch === "{") {
      depth++;
    } else if (ch === "}" && --depth === 0) {
      return i;
    }
  }
  return -1;
}
function renderAttrs(classes, id, attrs, fail) {
  let html = "";
  if (id !== null) {
    if (attrs.some((a) => a.name === "id")) {
      fail("Element has both `#id` shorthand and an `id` attribute");
    }
    html += ` id="${escapeQuote(id)}"`;
  }
  const classAttr = attrs.find((a) => a.name === "class");
  if (classes.length || classAttr) {
    const parts = classes.map(escapeQuote);
    if (classAttr) {
      parts.push(classAttr.expr ?? interpolate(classAttr.value));
    }
    html += ` class="${parts.join(" ")}"`;
  }
  for (const attr of attrs) {
    if (attr.name === "class") {
      continue;
    }
    if (attr.expr) {
      html += ` ${attr.name}=${attr.expr}`;
    } else {
      html += ` ${attr.name}=${attr.quote}${interpolate(attr.value)}${attr.quote}`;
    }
  }
  return html;
}
function escapeQuote(value) {
  return value.replaceAll('"', "&quot;");
}
function interpolate(text) {
  let out = "";
  let pos = 0;
  while (pos < text.length) {
    const at = text.indexOf("#{", pos);
    if (at === -1) {
      break;
    }
    const end = braceEnd(text, at + 1);
    if (end === -1) {
      break;
    }
    out += `${text.slice(pos, at)}${text.slice(at + 1, end + 1)}`;
    pos = end + 1;
  }
  return out + text.slice(pos);
}

// src/fez/lib/source-parser.js
var BLOCK_TAG_RE = /(^|\n)[ \t]*<(demo|info|script|head|style|slim)(?=[\s/>])([^>]*)>/gi;
var DEFINITION_TAG_RE = /<(xmp|template)(?=[\s/>])([^>]*)>/gi;
var GLOBAL_ATTR = /(?:^|\s)global(?:\s*=\s*(?:""|''|"global"|'global'|global))?(?=\s|$)/i;
var FEZ_ATTR = /(?:^|\s)fez\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i;
var GENERATED_NOTICE_RE = /^(?:<!-- |\/\/ )generated from src: [^\r\n|]* \| DO NOT EDIT OR READ THIS FILE(?: -->)?\r?\n?/;
function stripGeneratedNotice(source) {
  return source.replace(GENERATED_NOTICE_RE, "");
}
function lineAt(source, index) {
  return source.slice(0, index).split("\n").length;
}
function blockContent(raw) {
  return raw.replace(/^\r?\n/, "").replace(/\r?\n[ \t]*$/, "");
}
function contentLine(source, index, raw) {
  return lineAt(source, index) + (/^\r?\n/.test(raw) ? 1 : 0);
}
function findClosingTag(source, tag, from) {
  const close = new RegExp(`</${tag}\\s*>`, "gi");
  close.lastIndex = from;
  return close.exec(source);
}
function appendBlock(result, type, content) {
  const repeatable = type === "style" || type === "styleGlobal";
  if (repeatable && result[type]) {
    result[type] += `
${content}`;
  } else {
    result[type] = content;
  }
}
function minIndent(text) {
  const nonEmpty = text.split("\n").filter((line) => line.trim());
  return nonEmpty.length ? Math.min(...nonEmpty.map((line) => line.match(/^(\s*)/)[1].length)) : 0;
}
function dedent(text) {
  const indent = minIndent(text);
  return indent ? text.split("\n").map((line) => line.slice(indent)).join("\n") : text;
}
function formatSourceError(error) {
  if (error.kind !== "Slim") {
    return error.message;
  }
  return `<slim> line ${error.line}${error.column ? `:${error.column}` : ""}: ${error.message}`;
}
function isGlobalStyleTag(attributes) {
  return GLOBAL_ATTR.test(attributes || "");
}
var LANG_ATTR = /\blang\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;
var TAG_NAMES = "a|abbr|address|area|article|aside|audio|b|bdi|bdo|blockquote|br|button|canvas|caption|circle|cite|code|col|colgroup|data|datalist|dd|defs|del|details|dfn|dialog|div|dl|dt|ellipse|em|embed|fieldset|figcaption|figure|footer|form|g|h[1-6]|header|hgroup|hr|i|iframe|img|input|ins|kbd|label|legend|li|line|main|map|mark|menu|meter|nav|noscript|object|ol|optgroup|option|output|p|path|picture|polygon|polyline|pre|progress|q|rect|s|samp|section|select|slot|small|source|span|strong|sub|summary|sup|svg|table|tbody|td|template|textarea|tfoot|th|thead|time|tr|track|u|ul|use|var|video|wbr";
var SLIM_START_RE = new RegExp(
  `^(?:[.#][a-zA-Z_!@*\\[(-]|(?:${TAG_NAMES}|[a-z][a-z0-9]*-[a-z0-9-]*)(?=[.#]|:\\s|=|\\s*$|\\s+[^\\s=]+=)|-\\s*(?:if|unless|each|for|await)\\s|-\\s*\\S.*\\.each(?:_with_index)?\\s+do\\s*\\||==?\\s)`
);
var TYPE_ATTR = /\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;
var TS_LANGS = /* @__PURE__ */ new Set(["ts", "typescript"]);
var TS_TYPES = /* @__PURE__ */ new Set(["ts", "text/typescript"]);
function isTypeScriptTag(attributes) {
  const lang = LANG_ATTR.exec(attributes || "");
  if (lang && TS_LANGS.has((lang[1] ?? lang[2] ?? lang[3] ?? "").toLowerCase())) {
    return true;
  }
  const type = TYPE_ATTR.exec(attributes || "");
  return !!type && TS_TYPES.has((type[1] ?? type[2] ?? type[3] ?? "").toLowerCase());
}
function parseFezSource(source, { dedentDocs = false } = {}) {
  const result = {
    script: "",
    scriptLang: null,
    style: "",
    styleGlobal: "",
    html: "",
    slim: "",
    template: { lang: "html", map: null },
    head: "",
    demo: "",
    info: "",
    blocks: [],
    errors: []
  };
  const counts = /* @__PURE__ */ new Map();
  const segments = [];
  let cursor = 0;
  let match;
  BLOCK_TAG_RE.lastIndex = 0;
  while (match = BLOCK_TAG_RE.exec(source)) {
    const openStart = match.index + match[1].length;
    const tag = match[2].toLowerCase();
    const type = tag === "style" && isGlobalStyleTag(match[3]) ? "styleGlobal" : tag;
    const rawStart = BLOCK_TAG_RE.lastIndex;
    const close = findClosingTag(source, tag, rawStart);
    result.html += source.slice(cursor, openStart);
    segments.push([cursor, openStart]);
    if (!close) {
      result.errors.push({
        kind: "Source",
        message: `Unclosed <${tag}> block`,
        line: lineAt(source, openStart)
      });
      cursor = source.length;
      break;
    }
    const closeEnd = close.index + close[0].length;
    if (hasMarkup(result.html + source.slice(cursor, openStart)) && hasMarkup(withoutBlocks(source.slice(closeEnd)))) {
      result.html += source.slice(openStart, closeEnd);
      segments[segments.length - 1][1] = closeEnd;
      cursor = closeEnd;
      BLOCK_TAG_RE.lastIndex = cursor;
      continue;
    }
    const raw = source.slice(rawStart, close.index);
    let content = blockContent(raw);
    if (type !== "demo" && type !== "info") {
      content = dedent(content);
    }
    if (dedentDocs && (type === "demo" || type === "info")) {
      content = dedent(content);
    }
    const count = (counts.get(type) || 0) + 1;
    counts.set(type, count);
    if (count > 1 && type !== "style" && type !== "styleGlobal") {
      result.errors.push({
        kind: "Source",
        message: `Duplicate <${tag}> block`,
        line: lineAt(source, openStart)
      });
    }
    const lang = type === "script" && isTypeScriptTag(match[3]) ? "ts" : null;
    if (lang) {
      result.scriptLang = lang;
    }
    const block = {
      type,
      tag,
      content,
      lang,
      line: lineAt(source, openStart),
      contentLine: contentLine(source, rawStart, raw),
      indent: minIndent(blockContent(raw))
    };
    result.blocks.push(block);
    appendBlock(result, type, content);
    cursor = close.index + close[0].length;
    BLOCK_TAG_RE.lastIndex = cursor;
  }
  result.html += source.slice(cursor);
  segments.push([cursor, source.length]);
  result.html = stripGeneratedNotice(result.html);
  const slim = result.blocks.find((block) => block.type === "slim");
  if (slim) {
    if (withoutComments(result.html).trim()) {
      result.errors.push({
        kind: "Source",
        message: "<slim> block and an HTML template are both present - keep one",
        line: slim.line
      });
    }
    applySlim(result, slim);
  } else {
    const detected = detectSlim(source, segments);
    if (detected) {
      applySlim(result, detected);
    }
  }
  return result;
}
function hasMarkup(text) {
  return !!withoutComments(stripGeneratedNotice(text)).trim();
}
function withoutBlocks(text) {
  return text.replace(
    /(^|\n)[ \t]*<(demo|info|script|head|style|slim)(?=[\s/>])[^>]*>[\s\S]*?<\/\2\s*>/gi,
    "$1"
  );
}
function withoutComments(html) {
  return html.replace(/<!--[\s\S]*?-->/g, "");
}
function detectSlim(source, segments) {
  const filled = segments.map(([start2, end]) => ({ start: start2, text: source.slice(start2, end) })).filter((segment) => withoutComments(stripGeneratedNotice(segment.text)).trim());
  if (filled.length !== 1) {
    return null;
  }
  const { start, text } = filled[0];
  const first = text.match(/^[ \t]*\S/m);
  if (!first || !SLIM_START_RE.test(text.slice(first.index).split("\n")[0].trim())) {
    return null;
  }
  const lineStart = start + first.index;
  const raw = source.slice(lineStart, start + text.length).replace(/\s+$/, "");
  const line = lineAt(source, lineStart);
  return { content: dedent(raw), contentLine: line, indent: minIndent(raw), line };
}
function applySlim(result, block) {
  const { html, map, errors } = slimToFez(block.content);
  result.html = html;
  result.template = {
    lang: "slim",
    line: block.line,
    content: block.content,
    contentLine: block.contentLine,
    map: map.map(([offset, line]) => [offset, block.contentLine + line - 1])
  };
  for (const error of errors) {
    result.errors.push({
      kind: "Slim",
      message: error.message,
      line: block.contentLine + error.line - 1,
      column: error.column + block.indent
    });
  }
}
function protectedRanges(source) {
  const ranges = [];
  const open = /(^|\n)[ \t]*<(demo|info)(?=[\s/>])[^>]*>/gi;
  let match;
  while (match = open.exec(source)) {
    const close = findClosingTag(source, match[2], open.lastIndex);
    if (!close) {
      break;
    }
    ranges.push([match.index + match[1].length, close.index + close[0].length]);
    open.lastIndex = close.index + close[0].length;
  }
  return ranges;
}
function extractFezDefinitions(source) {
  const definitions = [];
  const errors = [];
  const protectedSections = protectedRanges(source);
  let match;
  DEFINITION_TAG_RE.lastIndex = 0;
  while (match = DEFINITION_TAG_RE.exec(source)) {
    const openStart = match.index;
    if (protectedSections.some(([start, end]) => openStart >= start && openStart < end)) {
      continue;
    }
    const fez = match[2].match(FEZ_ATTR);
    if (!fez) {
      continue;
    }
    const tag = match[1].toLowerCase();
    const name = fez[1] || fez[2] || fez[3];
    const rawStart = DEFINITION_TAG_RE.lastIndex;
    const close = findClosingTag(source, tag, rawStart);
    if (!close) {
      errors.push({
        kind: "Source",
        message: `Unclosed <${tag} fez="${name}"> definition`,
        line: lineAt(source, openStart)
      });
      break;
    }
    const raw = source.slice(rawStart, close.index);
    definitions.push({
      name,
      tag,
      source: blockContent(raw),
      line: lineAt(source, openStart),
      contentLine: contentLine(source, rawStart, raw),
      start: openStart,
      end: close.index + close[0].length
    });
    DEFINITION_TAG_RE.lastIndex = close.index + close[0].length;
  }
  return { definitions, errors };
}
function stripFezDefinitions(source) {
  const { definitions } = extractFezDefinitions(source);
  if (!definitions.length) {
    return source;
  }
  let outer = "";
  let cursor = 0;
  for (const definition of definitions) {
    outer += source.slice(cursor, definition.start);
    cursor = definition.end;
  }
  return outer + source.slice(cursor);
}
function hasFezDefinitions(source) {
  return extractFezDefinitions(source).definitions.length > 0;
}

// src/fez/lib/validate.js
var STYLE_SCOPE_RULES = [
  {
    on: "scoped",
    re: /(?:^|\s)body\s*\{/,
    message: "body { } in a scoped <style>. Move these rules to <style global>."
  },
  {
    on: "global",
    re: /:global\(/,
    message: ":global() inside <style global>. These rules are already global - drop the wrapper."
  },
  {
    on: "both",
    re: /:host\b/,
    message: ":host is not supported. <style> is already scoped - use `&` for the root node."
  },
  {
    on: "both",
    re: /:fez\b/,
    message: ":fez is no longer an author-facing selector. <style> is already scoped - use `&` for the root node."
  }
];
function withoutComments2(style) {
  return style.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).replace(/^([ \t]*)\/\/[^\n]*/gm, (m, indent) => indent + " ".repeat(m.length - indent.length));
}
function skipLineComment(script, i) {
  while (i < script.length && script[i] !== "\n") {
    i++;
  }
  return i;
}
function skipBlockComment(script, i) {
  i += 2;
  while (i < script.length && !(script[i] === "*" && script[i + 1] === "/")) {
    i++;
  }
  return i + 1;
}
function skipString(script, i, quote) {
  i++;
  while (i < script.length) {
    if (script[i] === "\\") {
      i++;
    } else if (script[i] === quote) {
      return i;
    }
    i++;
  }
  return script.length;
}
var REGEX_KEYWORDS = /* @__PURE__ */ new Set([
  "return",
  "typeof",
  "instanceof",
  "in",
  "of",
  "new",
  "delete",
  "void",
  "throw",
  "case",
  "do",
  "else",
  "yield",
  "await"
]);
function startsRegex(script, i) {
  let j = i - 1;
  while (j >= 0 && /\s/.test(script[j])) {
    j--;
  }
  if (j < 0) {
    return true;
  }
  if (/[\w$]/.test(script[j])) {
    let start = j;
    while (start > 0 && /[\w$]/.test(script[start - 1])) {
      start--;
    }
    return REGEX_KEYWORDS.has(script.slice(start, j + 1));
  }
  return !")]}\"'`".includes(script[j]);
}
function skipRegex(script, i) {
  let inClass = false;
  for (let j = i + 1; j < script.length; j++) {
    const c = script[j];
    if (c === "\\") {
      j++;
    } else if (c === "\n") {
      return i;
    } else if (c === "[") {
      inClass = true;
    } else if (c === "]") {
      inClass = false;
    } else if (c === "/" && !inClass) {
      return j;
    }
  }
  return i;
}
function findClosingBrace(script, i) {
  let depth = 0;
  while (i < script.length) {
    const c = script[i];
    const next = script[i + 1];
    if (c === "/" && next === "/") {
      i = skipLineComment(script, i);
    } else if (c === "/" && next === "*") {
      i = skipBlockComment(script, i);
    } else if (c === "/" && startsRegex(script, i)) {
      i = skipRegex(script, i);
    } else if (c === '"' || c === "'") {
      i = skipString(script, i, c);
    } else if (c === "`") {
      i = skipTemplate(script, i);
    } else if (c === "{") {
      depth++;
    } else if (c === "}") {
      depth--;
      if (depth === 0) {
        return i;
      }
    }
    i++;
  }
  return script.length;
}
function skipTemplate(script, i) {
  i++;
  while (i < script.length) {
    const c = script[i];
    if (c === "\\") {
      i += 2;
    } else if (c === "`") {
      return i;
    } else if (c === "$" && script[i + 1] === "{") {
      i = findClosingBrace(script, i + 1);
    } else {
      i++;
    }
  }
  return script.length;
}
function findAnonymousClass(script) {
  for (let i = 0; i < script.length; i++) {
    const c = script[i];
    const next = script[i + 1];
    if (c === "/" && next === "/") {
      i = skipLineComment(script, i);
    } else if (c === "/" && next === "*") {
      i = skipBlockComment(script, i);
    } else if (c === "/" && startsRegex(script, i)) {
      i = skipRegex(script, i);
    } else if (c === '"' || c === "'") {
      i = skipString(script, i, c);
    } else if (c === "`") {
      i = skipTemplate(script, i);
    } else if (c === "c" && script.startsWith("class", i)) {
      const match = /^class[ \t\r\n]*\{/.exec(script.slice(i));
      if (match) {
        return { index: i, match: match[0], end: i + match[0].length };
      }
    }
  }
  return null;
}
function splitScript(script) {
  const found = findAnonymousClass(script);
  if (!found) {
    return { preamble: "", body: script, after: "", hasClass: false };
  }
  const close = findClosingBrace(script, found.end - 1);
  return {
    preamble: script.slice(0, found.index),
    body: script.slice(found.end, close),
    after: script.slice(close + 1),
    hasClass: true
  };
}
function styleScopeErrors(rawStyle, isGlobal) {
  if (!rawStyle) {
    return [];
  }
  const style = withoutComments2(rawStyle);
  const block = isGlobal ? "global" : "scoped";
  return STYLE_SCOPE_RULES.filter((rule) => rule.on === "both" || rule.on === block).map((rule) => ({ message: rule.message, index: style.search(rule.re) })).filter((error) => error.index >= 0);
}
function assertStyleScope(tagName, rawStyle, isGlobal) {
  const [error] = styleScopeErrors(rawStyle, isGlobal);
  if (error) {
    throw new Error(`<${tagName}> style error: ${error.message}`);
  }
}

// src/fez/lib/class-source.js
var PRESERVE_RE = /<(pre|textarea)\b[\s\S]*?<\/\1\s*>/gi;
function escapeTemplateLiteral(value) {
  return String(value).replaceAll("\\", "\\\\").replaceAll("`", "\\`").replaceAll("$", "\\$");
}
function trimTemplateLines(html) {
  const kept = [];
  const masked = String(html).replace(PRESERVE_RE, (block) => {
    kept.push(block);
    return `\0${kept.length - 1}\0`;
  });
  return masked.split("\n").map((line) => line.trim()).join("\n").replace(/\u0000(\d+)\u0000/g, (_, index) => kept[index]);
}
function buildClassSource(parts) {
  const [style, styleGlobal, html] = [parts.style, parts.styleGlobal, parts.html].map(
    (v) => String(v || "")
  );
  const { preamble, body, after } = splitScript(parts.script || "");
  const fields = [];
  if (style.trim()) {
    fields.push(`CSS = \`:fez {
${escapeTemplateLiteral(style)}
}\``);
  }
  if (styleGlobal.trim()) {
    fields.push(`CSS_GLOBAL = \`${escapeTemplateLiteral(styleGlobal)}\``);
  }
  if (/\w/.test(html)) {
    fields.push(`HTML = \`${escapeTemplateLiteral(html.trim())}\``);
  }
  return { preamble, klass: `class {${body}
  ${fields.join("\n  ")}
}`, after };
}

// src/fez/lib/runtime-module.js
var IMPORT_RE = /^[ \t]*import(?![\w$]|\s*[(.])\s*(?:([^'";]*?)\s*from\s*)?(['"])([^'"\n]+)\2(?:\s*with\s*(\{[^}]*\}))?[ \t]*;?/gm;
var IMPORT_META_RE = /\bimport\.meta\b/g;
function lowerModuleSyntax(code, base, imports = {}) {
  let count = 0;
  code = code.replace(IMPORT_RE, (statement, clause, _quote, specifier, attributes) => {
    const url = JSON.stringify(resolveSpecifier(specifier, base, imports));
    const load = `await import(${url}${attributes ? `, { with: ${attributes} }` : ""})`;
    if (!clause) {
      return `${load};`;
    }
    const module = `__fez_module_${count++}`;
    return `const ${module} = ${load};${bindings(clause.trim(), module)}`;
  });
  const lowered = count > 0;
  if (code.search(IMPORT_META_RE) >= 0) {
    code = `const __fez_import_meta = { url: ${JSON.stringify(base)} };
${code.replace(IMPORT_META_RE, "__fez_import_meta")}`;
  }
  return { code: lowered ? `return (async () => {
${code}
})();` : code, async: lowered };
}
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
  } else if (rest.startsWith("{")) {
    const names = rest.slice(1, rest.lastIndexOf("}")).split(",").map((name) => name.trim()).filter(Boolean).map((name) => name.replace(/^(\S+)\s+as\s+([\w$]+)$/, "$1: $2"));
    out.push(`const { ${names.join(", ")} } = ${module};`);
  }
  return out.join("");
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
  const prefix = Object.keys(imports).filter((key) => key.endsWith("/") && specifier.startsWith(key)).sort((a, b) => b.length - a.length)[0];
  return prefix ? imports[prefix] + specifier.slice(prefix.length) : specifier;
}

// src/fez/compile.js
var compileCache = /* @__PURE__ */ new Map();
function definitionSource(node) {
  return node.nodeName === "TEMPLATE" ? decodeExpressionEntities(node.innerHTML) : node.innerHTML;
}
function hasTopLevelFezElements(html) {
  return !!html && hasFezDefinitions(html);
}
function compile(tagName, html) {
  if (arguments.length <= 1) {
    return compileBulk(tagName);
  }
  return compileSource(tagName, html, document.baseURI);
}
function compileSource(tagName, html, base) {
  html = stripGeneratedNotice(html);
  if (hasTopLevelFezElements(html)) {
    if (tagName) {
      Fez.index.ensure(tagName).source = html;
      indexFileDocs(tagName, html);
    }
    return compileBulk(html);
  }
  if (tagName && !tagName.includes("-") && !tagName.includes(".") && !tagName.includes("/")) {
    console.error(`Fez: Invalid name "${tagName}". Must contain a dash (e.g., 'my-element').`);
    return;
  }
  Fez.index.ensure(tagName).source = html;
  const cached = compileCache.get(tagName);
  if (cached?.html === html && Fez.index[tagName]?.class) {
    return Fez.index[tagName].class;
  }
  const parts = compileToClass(html);
  if (parts.scriptLang === "ts") {
    Fez.onError(
      "compile",
      `"${tagName}" uses <script lang="ts">. Compile it with the Vite/Rollup plugin or \`fez compile\` - the browser cannot strip TypeScript types.`
    );
    return;
  }
  const classCode = generateClassCode(tagName, parts);
  hideCustomElement(tagName);
  executeClassCode(tagName, classCode, base);
  compileCache.set(tagName, { html });
  return Fez.index[tagName]?.class;
}
function compileBulk(data) {
  if (data instanceof Node) {
    const node = data;
    node.remove();
    const fezName = node.getAttribute("fez");
    if (fezName?.includes(".") || fezName?.includes("/")) {
      return compileFromUrl(fezName);
    }
    if (fezName && !fezName.includes("-")) {
      console.error(`Fez: Invalid name "${fezName}". Must contain a dash.`);
      return;
    }
    return compile(fezName, definitionSource(node));
  }
  const root = data ? Fez._.domRoot(data) : document.body;
  root.querySelectorAll("template[fez], xmp[fez]").forEach((n) => compileBulk(n));
}
function compileFromUrl(url) {
  Fez._.consoleLog(`Loading from ${url}`);
  if (url.endsWith(".txt")) {
    Fez.head({ fez: url });
    return;
  }
  const base = new URL(url, document.baseURI).href;
  loadText(url).then((content) => {
    const doc = new DOMParser().parseFromString(content, "text/html");
    const fezElements = doc.querySelectorAll("template[fez], xmp[fez]");
    if (fezElements.length > 0) {
      const fileName = Fez._.nameFromPath(url);
      indexFileDocs(fileName, content);
      fezElements.forEach((el) => {
        const name = el.getAttribute("fez");
        if (name && !name.includes("-") && !name.includes(".") && !name.includes("/")) {
          console.error(`Fez: Invalid name "${name}". Must contain a dash.`);
          return;
        }
        compileSource(name, definitionSource(el), base);
      });
    } else {
      const name = Fez._.nameFromPath(url);
      compileSource(name, content, base);
    }
  }).catch((error) => {
    Fez.onError("compile", `Load error for "${url}": ${error.message}`);
  });
}
function compileToClass(html) {
  const result = parseFezSource(html, { dedentDocs: true });
  if (result.errors.length) {
    throw new Error(formatSourceError(result.errors[0]));
  }
  result.html = trimTemplateLines(result.html);
  if (result.head) {
    Fez.head(result.head);
  }
  return result;
}
function indexFileDocs(name, source) {
  const parts = compileToClass(stripFezDefinitions(source));
  if (parts.info?.trim()) {
    Fez.index.ensure(name).info = parts.info;
  }
  if (parts.demo?.trim()) {
    Fez.index.ensure(name).demo = parts.demo;
  }
}
function generateClassCode(tagName, parts) {
  assertStyleScope(tagName, parts.style, false);
  assertStyleScope(tagName, parts.styleGlobal, true);
  const { preamble, klass, after } = buildClassSource(parts);
  if (parts.demo?.trim()) {
    Fez.index.ensure(tagName).demo = closeCustomTags(parts.demo);
  }
  if (parts.info?.trim()) {
    Fez.index.ensure(tagName).info = closeCustomTags(parts.info);
  }
  return [
    preamble,
    `const __fez_class = ${klass};`,
    after,
    `__fez_class.FEZ_SCOPE = function (body) { return eval('(function () {' + body + '\\n})'); };`,
    `window.Fez('${tagName}', __fez_class);`
  ].join("\n");
}
var IMPORTMAP_RE = /Fez\.head\(\s*\{\s*importmap\s*:\s*(\{[\s\S]*?\})\s*\}\s*\)\s*;?/g;
function executeClassCode(tagName, code, base) {
  const imports = {};
  for (const match of code.matchAll(IMPORTMAP_RE)) {
    try {
      Object.assign(imports, evaluate("a runtime .fez importmap", `return ${match[1]}`)());
    } catch (e) {
      Fez._.consoleError(`importmap parse error: ${e.message}`);
    }
  }
  if (Object.keys(imports).length) {
    code = code.replace(IMPORTMAP_RE, "");
    installImportmap(imports);
  }
  const lowered = lowerModuleSyntax(code, base, imports);
  const failed = (e) => {
    Fez._.consoleError(`Template "${tagName}" compile error: ${e.message}`);
    console.log(lowered.code);
  };
  try {
    const run = evaluate("a runtime .fez compile", lowered.code)();
    run?.catch?.(failed);
  } catch (e) {
    failed(e);
  }
}
function installImportmap(imports) {
  if (typeof document === "undefined") {
    return;
  }
  if (!document.head?.appendChild) {
    return;
  }
  if (document.querySelector('script[type="importmap"]')) {
    return;
  }
  try {
    const el = document.createElement("script");
    el.type = "importmap";
    el.textContent = JSON.stringify({ imports });
    document.head.insertBefore(el, document.head.firstChild);
  } catch {
  }
}
var hiddenTags = /* @__PURE__ */ new Set();
function hideCustomElement(tagName) {
  if (!tagName || hiddenTags.has(tagName)) {
    return;
  }
  hiddenTags.add(tagName);
  let styleEl = document.getElementById("fez-hidden-styles");
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "fez-hidden-styles";
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `${[...hiddenTags].sort().join(", ")} { display: none; }
`;
}

// src/fez/lib/template-compiler.js
function createTemplateCompiler(text, opts = {}) {
  try {
    const source = compileTemplateLiteral(text, opts);
    const body = `const fez = this;
with (this) {
return \`${source}\`
}`;
    const tplFunc = opts.scope ? opts.scope(body) : evaluate("a template", body);
    return wrapRender((ctx) => tplFunc.call(ctx), opts, source);
  } catch (e) {
    if (opts.strict) {
      throw new Error(`FEZ template compile error in <${opts.name || "unknown"}>: ${e.message}`, {
        cause: e
      });
    }
    console.error(`FEZ template compile error in <${opts.name || "unknown"}>:`, e.message);
    console.error("Template:", text.substring(0, 200));
    return () => "";
  }
}
function compileTemplateLiteral(text, opts = {}) {
  const componentName = opts.name || "unknown";
  const staticMode = opts.static === true;
  const handlers = opts.precompile ? [] : null;
  if (!staticMode) {
    text = text.replace(/\bfez:([a-z][a-z0-9-]*)=/gi, "fez-$1=");
    text = text.replace(
      /\bon([a-z]+)!=(["'])([\s\S]*?)\2/gi,
      (_, ev, q, body) => `on${ev}=${q}fez.fezBang(event) && (${body})${q}`
    );
    if (handlers) {
      text = mapTags(text, (tag) => rewritePrecompiledHandlers(tag, handlers));
    }
  }
  text = injectEachKeys(text);
  text = mapTags(text, rewriteClassDirectives);
  text = mapTags(text, rewriteStyleDirectives);
  mapTags(text, rejectForeignAttrs);
  const keepOnComponent = text.match(/<([a-z]+-[a-z][a-z0-9-]*)\b[^>]*\bfez-keep=/);
  if (keepOnComponent) {
    console.error(
      `FEZ: fez:keep must be on plain HTML elements, not on fez components. Found on <${keepOnComponent[1]}> in <${componentName}>`
    );
  }
  const blocks = {};
  text = text.replace(/\{@block\s+(\w+)\}([\s\S]*?)\{\/block\}/g, (_, name, content) => {
    blocks[name] = content;
    return "";
  });
  text = text.replace(/\{@block:(\w+)\}/g, (_, name) => blocks[name] || "");
  if (!staticMode) {
    text = mapTags(text, rewriteColonProps);
    text = text.replace(/<!--[\s\S]*?-->/g, "");
    text = stripNodeWhitespace(text).trim();
  }
  text = closeCustomTags(text);
  text = text.replace(/<slot\s*\/>/gi, "<slot></slot>");
  if (!staticMode) {
    text = autoInjectKeys(text);
  }
  let result = "";
  let i = 0;
  const ifStack = [];
  const loopVarStack = [];
  const loopItemVarStack = [];
  const loopMaybeItemStack = [];
  const loopStack = [];
  const blockStack = [];
  const rootFrame = { consts: [] };
  const awaitStack = [];
  let awaitCounter = 0;
  let rawFrom = 0;
  let rawUntil = -1;
  const openBlock = (kind, open) => blockStack.push({ kind, open, consts: [] });
  const closeConsts = (frame) => {
    while (frame.consts.length) {
      const c = frame.consts.pop();
      result += "`)(" + c.expr + ")}";
      loopVarStack.pop();
      loopItemVarStack.pop();
      loopMaybeItemStack.pop();
    }
  };
  const closeBranch = () => closeConsts(blockStack[blockStack.length - 1] || rootFrame);
  const closeBlock = (kind, close) => {
    closeBranch();
    const top = blockStack.pop();
    if (top?.kind !== kind) {
      throw new Error(top ? `{${close}} closes {${top.open}}` : `{${close}} without an open block`);
    }
  };
  const currentBlock = () => blockStack[blockStack.length - 1]?.kind;
  const currentAwait = (tag) => {
    if (currentBlock() !== "await") {
      throw new Error(`{${tag}} without matching {#await}`);
    }
    return awaitStack[awaitStack.length - 1];
  };
  while (i < text.length) {
    const rawOpen = text[i] === "<" && text.slice(i, i + 8).match(/^<(script|style)\b/i);
    if (rawOpen) {
      const close = text.slice(i).search(new RegExp(`</${rawOpen[1]}\\s*>`, "i"));
      const end = close < 0 ? text.length : i + close;
      const openEnd = scanTagEnd(text, i + 1);
      if (openEnd > 0 && openEnd < end) {
        rawUntil = end;
        rawFrom = openEnd + 1;
      }
    }
    if (rawUntil > i && i >= rawFrom) {
      result += text.slice(i, rawUntil).replace(/[\\`]|\$\{/g, (m) => "\\" + m);
      i = rawUntil;
      continue;
    }
    if (text[i] === "`" && !insideTag(text, i)) {
      result += "\\`";
      i++;
      continue;
    }
    if (text[i] === "`") {
      result += "\\`";
      i++;
      while (i < text.length && text[i] !== "`") {
        if (text[i] === "\\") {
          result += "\\\\";
          i++;
          if (i < text.length) {
            if (text[i] === "`") {
              result += "\\`";
            } else if (text[i] === "$") {
              result += "\\$";
            } else {
              result += text[i];
            }
            i++;
          }
        } else if (text[i] === "$" && text[i + 1] === "{") {
          result += "\\${";
          i += 2;
          let depth = 1;
          while (i < text.length && depth > 0) {
            if (text[i] === "{") {
              depth++;
            } else if (text[i] === "}") {
              depth--;
            }
            if (depth > 0 || text[i] !== "}") {
              if (text[i] === "`") {
                result += "\\`";
              } else if (text[i] === "\\") {
                result += "\\\\";
              } else {
                result += text[i];
              }
            } else {
              result += "}";
            }
            i++;
          }
        } else {
          if (text[i] === "$") {
            result += "\\$";
          } else {
            result += text[i];
          }
          i++;
        }
      }
      if (i < text.length) {
        result += "\\`";
        i++;
      }
      continue;
    }
    if (text[i] === "\\" && (text[i + 1] === "{" || text[i + 1] === "}")) {
      result += text[i + 1];
      i += 2;
      continue;
    }
    if (text[i] === "{") {
      const { expression, endIndex } = extractBracedExpression(text, i);
      let expr = expression.trim();
      if (/^(\w+|"\w+"|'\w+')\s*:/.test(expr)) {
        result += "{" + expression + "}";
        i = endIndex + 1;
        continue;
      }
      const elseIf = expr.match(ELSE_IF_RE);
      if (expr.startsWith("#if ")) {
        const cond = expr.slice(4);
        result += "${Fez.util.isTruthy(" + cond + ") ? `";
        ifStack.push(false);
        openBlock("if", "#if");
      } else if (expr.startsWith("#unless ")) {
        const cond = expr.slice(8);
        result += "${!Fez.util.isTruthy(" + cond + ") ? `";
        ifStack.push(false);
        openBlock("if", "#unless");
      } else if (expr === ":else" || expr === "else") {
        closeBranch();
        if (currentBlock() === "loop") {
          loopStack[loopStack.length - 1].hasElse = true;
          result += '`).join("") : `';
        } else if (currentBlock() === "if") {
          result += "` : `";
          ifStack[ifStack.length - 1] = true;
        } else {
          throw new Error("{:else} without matching {#if}, {#unless}, {#each}, or {#for}");
        }
      } else if (elseIf) {
        if (currentBlock() !== "if") {
          throw new Error(`{${expr}} without matching {#if}`);
        }
        closeBranch();
        result += "` : Fez.util.isTruthy(" + expr.slice(elseIf[0].length) + ") ? `";
      } else if (expr === "/if" || expr === "/unless") {
        closeBlock("if", expr);
        const hasElse = ifStack.pop();
        result += hasElse ? "`}" : "` : ``}";
      } else if (expr.startsWith("#each ") || expr.startsWith("#for ")) {
        const isEach = expr.startsWith("#each ");
        let collection, binding;
        if (isEach) {
          const rest = expr.slice(6);
          const asIdx = rest.lastIndexOf(" as ");
          if (asIdx < 0) {
            throw new Error(`{#each} is missing " as ": {${expr}}`);
          }
          collection = rest.slice(0, asIdx).trim();
          binding = rest.slice(asIdx + 4).trim();
        } else {
          const rest = expr.slice(5);
          const inIdx = rest.indexOf(" in ");
          if (inIdx < 0) {
            throw new Error(`{#for} is missing " in ": {${expr}}`);
          }
          binding = rest.slice(0, inIdx).trim();
          collection = rest.slice(inIdx + 4).trim();
        }
        const depth = loopStack.length;
        const collectionExpr = buildCollectionExpr(collection, binding);
        const { params, implicitIndex } = buildLoopParams(binding, depth, loopVarStack.flat());
        loopVarStack.push(getLoopVarNames(binding, implicitIndex));
        loopItemVarStack.push(getLoopItemVars(binding, !isEach));
        const pairVars = getLoopItemVars(binding, true);
        loopMaybeItemStack.push(
          isEach ? pairVars.filter((v) => !loopItemVarStack.at(-1).includes(v)) : []
        );
        loopStack.push({ collectionExpr, hasElse: false, depth });
        openBlock("loop", isEach ? "#each" : "#for");
        result += "${((_arr) => _arr.length ? _arr.map((" + params + ") => `";
      } else if (expr === "/each" || expr === "/for") {
        closeBlock("loop", expr);
        loopVarStack.pop();
        loopItemVarStack.pop();
        loopMaybeItemStack.pop();
        const loopInfo = loopStack.pop();
        if (loopInfo.hasElse) {
          result += "`)(" + loopInfo.collectionExpr + ")}";
        } else {
          result += '`).join("") : "")(' + loopInfo.collectionExpr + ")}";
        }
      } else if (expr.startsWith("#key ")) {
        openBlock("key", "#key");
      } else if (expr === "/key") {
        closeBlock("key", expr);
      } else if (expr.startsWith("@const ")) {
        const decl = expr.slice(7);
        const eq = findAssignment(decl);
        if (eq < 0) {
          throw new Error(`{@const} needs a name and a value: {${expr}}`);
        }
        const target = decl.slice(0, eq).trim();
        const value = decl.slice(eq + 1).trim();
        (blockStack[blockStack.length - 1] || rootFrame).consts.push({ expr: value });
        const names = target.match(/[A-Za-z_$][\w$]*/g) || [];
        loopVarStack.push(names);
        loopItemVarStack.push(names);
        loopMaybeItemStack.push([]);
        result += "${((" + target + ") => `";
      } else if (expr.startsWith("#await ")) {
        const loopKeys = loopStack.filter((l) => !l.hasElse).map((l) => ` + "-" + _fezI${l.depth}`);
        awaitStack.push({
          awaitKey: `"${awaitCounter++}"${loopKeys.join("")}`,
          promiseExpr: expr.slice(7).trim(),
          hasThen: false,
          hasCatch: false
        });
        openBlock("await", "#await");
        result += '${((_aw) => _aw.status === "pending" ? `';
      } else if (expr === ":then" || expr.startsWith(":then ")) {
        const awaitInfo = currentAwait(":then");
        closeBranch();
        awaitInfo.hasThen = true;
        const thenVar = expr.slice(5).trim() || "_value";
        result += '` : _aw.status === "resolved" ? ((' + thenVar + ") => `";
      } else if (expr === ":catch" || expr.startsWith(":catch ")) {
        const awaitInfo = currentAwait(":catch");
        closeBranch();
        awaitInfo.hasCatch = true;
        const catchVar = expr.slice(6).trim() || "_error";
        result += (awaitInfo.hasThen ? "`)(_aw.value)" : "`") + ' : _aw.status === "rejected" ? ((' + catchVar + ") => `";
      } else if (expr === "/await") {
        closeBlock("await", expr);
        const awaitInfo = awaitStack.pop();
        const tail = awaitInfo.hasCatch ? "`)(_aw.error)" : awaitInfo.hasThen ? "`)(_aw.value)" : "`";
        result += tail + " : ``)(Fez._.fezAwait(fez, " + awaitInfo.awaitKey + ", " + awaitInfo.promiseExpr + (awaitInfo.hasCatch ? ", true" : "") + "))}";
      } else if (expr.startsWith("@html ")) {
        const content = expr.slice(6);
        result += "${" + content + "}";
      } else if (expr.startsWith("@json ")) {
        const content = expr.slice(6);
        result += '${`<pre class="json">${Fez.util.htmlEscape(JSON.stringify(' + content + ", null, 2))}</pre>`}";
      } else if (/^[#@/]/.test(expr) || /^:[a-z]/.test(expr)) {
        throw new Error(`Unknown template directive {${expr}}${directiveHint(expr)}`);
      } else if (isArrowFunction(expr) && getAttributeContext(text, i) || /^[A-Za-z_$][\w$]*$/.test(expr) && getEventAttributeContext(text, i)) {
        if (!isArrowFunction(expr)) {
          expr = `(event) => ${expr}(event)`;
        }
        if (getEventAttributeContext(text, i)) {
          const allLoopVars = loopVarStack.flat();
          const allItemVars = loopItemVarStack.flat();
          const handler = transformArrowToHandler(
            expr,
            allLoopVars,
            allItemVars,
            loopMaybeItemStack.flat()
          );
          result += '"' + handler.replace(/"/g, "&quot;") + '"';
        } else {
          result += '"' + escapeLiteralAttr(expr) + '"';
        }
      } else {
        const attrContext = getAttributeContext(text, i);
        const written = attrContext && result.match(/\s([^\s=]+)\s*=\s*$/);
        if (written?.[1].toLowerCase() === attrContext) {
          result = result.slice(0, written.index);
          result += "${Fez.util.htmlAttr(" + JSON.stringify(written[1]) + ", " + expr + ")}";
        } else if (attrContext) {
          result += '"${Fez.util.htmlEscape(' + expr + ')}"';
        } else if (/^on[a-z]+$/i.test(quotedAttrContext(text, i)?.name || "")) {
          result += "${Fez.util.htmlEscape(Fez.util.jsEscape(" + expr + "))}";
        } else {
          result += "${Fez.util.htmlEscape(" + expr + ")}";
        }
      }
      i = endIndex + 1;
      continue;
    }
    if (text[i] === "$" && text[i + 1] === "{") {
      result += "\\$";
    } else if (text[i] === "\\") {
      result += "\\\\";
    } else {
      result += text[i];
    }
    i++;
  }
  if (blockStack.length) {
    throw new Error(`{${blockStack[blockStack.length - 1].open}} is never closed`);
  }
  closeConsts(rootFrame);
  if (typeof Fez !== "undefined" && Fez.LOG) {
    const dynamicFezThis = result.match(/fez-this="[^"]*\{[^}]+\}[^"]*"/g);
    if (dynamicFezThis) {
      console.warn(
        `Fez <${componentName}>: Dynamic fez-this values won't get auto-ID for DOM differ matching:`,
        dynamicFezThis
      );
    }
  }
  if (handlers) {
    result = result.replace(
      /\u0001(\d+)\u0001/g,
      (_, index) => "${fez.fezGlobals.setHandler(" + handlers[index] + ")}"
    );
  }
  return result;
}
var HANDLER_ENTITIES = {
  "&lt;": "<",
  "&gt;": ">",
  "&amp;": "&",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'"
};
function rewritePrecompiledHandlers(tag, handlers) {
  const attrs = scanAttributes(tag);
  const events = attrs.filter((a) => /^on[a-z]+$/i.test(a.name) && a.value.trim());
  const use = attrs.find((a) => a.name === "fez-use" && a.quote === "{");
  if (!events.length && !use) {
    return tag;
  }
  const park = (source) => `${handlers.push(source) - 1}`;
  let out = "";
  let pos = 0;
  for (const attr of attrs) {
    if (attr === use || events.includes(attr)) {
      out += tag.slice(pos, attr.start);
      pos = attr.end;
    }
  }
  out += tag.slice(pos);
  let extra = "";
  if (use) {
    extra += ` fez-use="@{UID}:${park(`(${use.value.trim()})`)}"`;
  }
  if (events.length) {
    const list = events.map((a) => `${a.name.slice(2).toLowerCase()}:${park(handlerFunction(a))}`);
    extra += ` fez-on="{UID} ${list.join(" ")}"`;
  }
  return out.replace(/\s*(\/?>)$/, `${extra}$1`);
}
function handlerFunction(attr) {
  const value = attr.value.trim();
  if (attr.quote !== "{") {
    return `function (event) {
${handlerBody(value)}
}`;
  }
  if (isArrowFunction(value)) {
    return `function (event) {
(${value}).call(this, event);
}`;
  }
  if (/^[A-Za-z_$][\w$]*$/.test(value)) {
    return `function (event) {
${value}(event);
}`;
  }
  return `function (event) {
const _fezHandler = (${value});
if (typeof _fezHandler === 'function') _fezHandler.call(this, event);
}`;
}
function handlerBody(code) {
  code = code.replace(/&(?:lt|gt|amp|quot|#39|apos);/g, (e) => HANDLER_ENTITIES[e]);
  let out = "";
  let i = 0;
  while (i < code.length) {
    const ch = code[i];
    if (ch === "\\" && (code[i + 1] === "{" || code[i + 1] === "}")) {
      out += code[i + 1];
      i += 2;
    } else if (ch === "'" || ch === '"') {
      let j = i + 1;
      let literal = "";
      let interpolated = false;
      while (j < code.length && code[j] !== ch) {
        if (code[j] === "\\") {
          literal += code.slice(j, j + 2);
          j += 2;
        } else if (code[j] === "{") {
          const { expression, endIndex } = extractBracedExpression(code, j);
          literal += "${" + expression.trim() + "}";
          interpolated = true;
          j = endIndex + 1;
        } else {
          literal += code[j] === "`" ? "\\`" : code[j] === "$" && code[j + 1] === "{" ? "\\$" : code[j];
          j++;
        }
      }
      out += interpolated ? "`" + literal + "`" : code.slice(i, j + 1);
      i = j + 1;
    } else if (ch === "`") {
      let j = i + 1;
      while (j < code.length && code[j] !== "`") {
        j += code[j] === "\\" ? 2 : 1;
      }
      out += code.slice(i, j + 1);
      i = j + 1;
    } else if (ch === "{") {
      const { expression, endIndex } = extractBracedExpression(code, i);
      const expr = expression.trim();
      out += /^(\w+|"\w+"|'\w+')\s*:/.test(expr) ? `{${expression}}` : `(${expr})`;
      i = endIndex + 1;
    } else {
      out += ch;
      i++;
    }
  }
  return out;
}
var DIRECTIVE_HINTS = {
  "@debug": "use {@json value} or console.log in beforeRender()",
  "#snippet": "use a child component, or {@block name}...{/block} for static markup",
  "@render": "pass markup as a child component or slot"
};
function directiveHint(expr) {
  const hint = DIRECTIVE_HINTS[expr.match(/^[#@][a-z]+/)?.[0]];
  return hint ? ` - ${hint}` : "";
}
function rejectForeignAttrs(tag) {
  for (const attr of scanAttributes(tag)) {
    if (/^on:/.test(attr.name)) {
      throw new Error(
        `${attr.name} is Svelte syntax - write on${attr.name.slice(3).split("|")[0]}={...}`
      );
    }
    if (/^bind:/.test(attr.name)) {
      throw new Error(`${attr.name} is Svelte syntax - use fez:bind="state.key" on inputs`);
    }
  }
  return tag;
}
function insideTag(text, pos) {
  return text.lastIndexOf("<", pos) > text.lastIndexOf(">", pos);
}
var ELSE_IF_RE = /^:?(?:else\s+if|elseif|elsif)\s+/;
function escapeLiteralAttr(value) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("\\", "\\\\").replaceAll("`", "\\`").replaceAll("${", "\\${");
}
function findAssignment(decl) {
  let depth = 0;
  for (let i = 0; i < decl.length; i++) {
    const ch = decl[i];
    if ("([{".includes(ch)) {
      depth++;
    } else if (")]}".includes(ch)) {
      depth--;
    } else if (ch === "=" && !depth && !"=<>!".includes(decl[i - 1]) && !"=>".includes(decl[i + 1])) {
      return i;
    }
  }
  return -1;
}
function injectEachKeys(text) {
  if (!/\{#each\s[^}]*\)\s*\}/.test(text)) {
    return text;
  }
  let out = "";
  let pos = 0;
  let pendingKey = null;
  while (pos < text.length) {
    const ch = text[pos];
    if (ch === "\\" && text[pos + 1] === "{") {
      out += "\\{";
      pos += 2;
    } else if (ch === "{") {
      let end;
      try {
        end = extractBracedExpression(text, pos).endIndex;
      } catch {
        end = pos;
      }
      let directive = text.slice(pos, end + 1);
      const keyed = directive.match(/^\{(#each\s[\s\S]*\sas\s[\s\S]*?)\s*\(([\s\S]+)\)\s*\}$/);
      if (keyed && balanced(keyed[2])) {
        directive = `{${keyed[1]}}`;
        pendingKey = keyed[2].trim();
      }
      out += directive;
      pos = end + 1;
    } else if (ch === "<" && /[a-zA-Z]/.test(text[pos + 1] || "")) {
      const end = scanTagEnd(text, pos + 1);
      if (end < 0) {
        out += text.slice(pos);
        break;
      }
      let tag = text.slice(pos, end + 1);
      if (pendingKey !== null) {
        if (!scanAttributes(tag).some((a) => a.name === "key")) {
          tag = tag.replace(/^(<[a-zA-Z][\w:-]*)/, `$1 key={${pendingKey}}`);
        }
        pendingKey = null;
      }
      out += tag;
      pos = end + 1;
    } else {
      out += ch;
      pos++;
    }
  }
  return out;
}
function balanced(expr) {
  let depth = 0;
  for (const ch of expr) {
    depth += ch === "(" ? 1 : ch === ")" ? -1 : 0;
    if (depth < 0) {
      return false;
    }
  }
  return depth === 0;
}
function rewriteStyleDirectives(tag) {
  if (!/\sstyle:[\w-]+=/.test(tag)) {
    return tag;
  }
  const attrs = scanAttributes(tag);
  const directives = attrs.filter((a) => a.name.startsWith("style:"));
  if (!directives.length) {
    return tag;
  }
  const styleAttr = attrs.find((a) => a.name === "style");
  const dropped = /* @__PURE__ */ new Set([...directives, styleAttr]);
  let out = "";
  let pos = 0;
  for (const attr of attrs) {
    if (dropped.has(attr)) {
      out += tag.slice(pos, attr.start);
      pos = attr.end;
    }
  }
  out += tag.slice(pos);
  let base = !styleAttr ? "" : styleAttr.quote === "{" ? `{${styleAttr.value}}` : styleAttr.value.trim();
  if (base && !base.endsWith(";")) {
    base += ";";
  }
  const props = directives.map((d) => `{Fez.util.styleProp('${d.name.slice(6)}', (${d.value}))}`).join("");
  return out.replace(/\s*(\/?>)$/, ` style="${base}${props}"$1`);
}
function rewriteColonProps(tag) {
  if (!/\s:[\w-]+=/.test(tag)) {
    return tag;
  }
  let out = "";
  let pos = 0;
  for (const attr of scanAttributes(tag)) {
    const expr = attr.value.trim();
    if (attr.name.length < 2 || attr.name[0] !== ":" || !attr.quote || !expr) {
      continue;
    }
    out += tag.slice(pos, attr.start);
    out += ` ${attr.name}={\`Fez(\${UID}).fezGlobals.value(\${fez.fezGlobals.set((${expr}))})\`}`;
    pos = attr.end;
  }
  return out + tag.slice(pos);
}
function rewriteClassDirectives(tag) {
  if (!/\sclass:[\w-]+=/.test(tag)) {
    return tag;
  }
  const attrs = scanAttributes(tag);
  const directives = attrs.filter((a) => a.name.startsWith("class:"));
  if (!directives.length) {
    return tag;
  }
  const classAttr = attrs.find((a) => a.name === "class");
  const dropped = /* @__PURE__ */ new Set([...directives, classAttr]);
  let out = "";
  let pos = 0;
  for (const attr of attrs) {
    if (dropped.has(attr)) {
      out += tag.slice(pos, attr.start);
      pos = attr.end;
    }
  }
  out += tag.slice(pos);
  const base = !classAttr ? "" : classAttr.quote === "{" ? `{${classAttr.value}}` : classAttr.value;
  const ternaries = directives.map((d) => ` {(${d.value}) ? '${d.name.slice(6)}' : ''}`).join("");
  return out.replace(/\s*(\/?>)$/, ` class="${(base + ternaries).trim()}"$1`);
}
function autoInjectKeys(text) {
  let keyCounter = 0;
  const scopeStack = [];
  let result = "";
  let pos = 0;
  const injectTag = (tag) => {
    const attrs = scanAttributes(tag);
    let extra = "";
    const suffix = scopeStack.map((s) => {
      if (s.type === "loop" && !s.inElse) {
        return `-{_fezI${s.depth}}`;
      }
      return s.type === "key" ? `-k{Fez.util.fnv1(String(${s.expr}))}` : "";
    }).join("");
    if (!attrs.some((a) => a.name === "key")) {
      const name = scopeStack.some((s) => s.type === "key") ? "key" : "fez-key";
      extra += ` ${name}="${keyCounter++}${suffix}"`;
    }
    const fezThis = attrs.find((a) => a.name === "fez-this");
    if (fezThis?.quote === '"' && !fezThis.value.includes("{") && !attrs.some((a) => a.name === "id")) {
      extra += ` id="fez-{UID}-${fezThis.value.replace(/[^a-zA-Z0-9]/g, "-")}${suffix}"`;
    }
    return tag.endsWith("/>") ? tag.slice(0, -2) + extra + "/>" : tag.slice(0, -1) + extra + ">";
  };
  while (pos < text.length) {
    const ch = text[pos];
    if (ch === "\\" && text[pos + 1] === "{") {
      result += "\\{";
      pos += 2;
    } else if (ch === "{") {
      let end;
      try {
        end = extractBracedExpression(text, pos).endIndex;
      } catch {
        end = pos;
      }
      const directive = text.slice(pos + 1, end).trim();
      if (/^#key /.test(directive)) {
        scopeStack.push({ type: "key", expr: directive.slice(5).trim() });
      } else if (/^#(if|unless|await) /.test(directive)) {
        scopeStack.push({ type: "block" });
      } else if (/^#(each|for) /.test(directive)) {
        const depth = scopeStack.filter((s) => s.type === "loop").length;
        scopeStack.push({ type: "loop", depth, inElse: false });
      } else if (/^\/(if|unless|await|each|for|key)$/.test(directive)) {
        scopeStack.pop();
      } else if (directive === ":else" || directive === "else" || ELSE_IF_RE.test(directive)) {
        const top = scopeStack[scopeStack.length - 1];
        if (top?.type === "loop") {
          top.inElse = true;
        }
      }
      result += text.slice(pos, end + 1);
      pos = end + 1;
    } else if (ch === "<" && /[a-zA-Z]/.test(text[pos + 1] || "")) {
      const end = scanTagEnd(text, pos + 1);
      if (end < 0) {
        result += text.slice(pos);
        break;
      }
      result += injectTag(text.slice(pos, end + 1));
      pos = end + 1;
    } else {
      result += ch;
      pos++;
    }
  }
  return result;
}

// src/fez/lib/template.js
var cache = /* @__PURE__ */ new Map();
function createTemplate(text, opts = {}) {
  if (opts.scope) {
    return createTemplateCompiler(normalizeTemplateText(text, opts), opts);
  }
  const cacheKey = `${opts.name || ""}\0${opts.strict ? 1 : 0}\0${text}`;
  if (cache.has(cacheKey)) {
    return cache.get(cacheKey);
  }
  const normalized = normalizeTemplateText(text, opts);
  const fn = createTemplateCompiler(normalized, opts);
  cache.set(cacheKey, fn);
  return fn;
}
function slotTemplate(html) {
  const tag = html.match(/<slot(\s[^>]*)?>/);
  const has = (attr) => !!tag && new RegExp(`\\s${attr}(?=[\\s>\\/=])`).test(tag[0]);
  const slotUnwrap = has("unwrap");
  return {
    slotUnwrap,
    slotLive: !!tag && !slotUnwrap && !has("rebuild"),
    html: html.replace(/<slot(\s[^>]*)?>/, '<div class="fez-slot" fez-keep="default-slot"$1>').replace("</slot>", "</div>")
  };
}
function htmlTemplate(html, opts) {
  const slot = slotTemplate(closeCustomTags(html));
  let render;
  return {
    fezSlotUnwrap: slot.slotUnwrap,
    fezSlotLive: slot.slotLive,
    fezHtmlFunc: (ctx) => (render ||= createTemplate(slot.html, opts))(ctx)
  };
}
function normalizeTemplateText(text, opts = {}) {
  if (hasLegacySyntax(text)) {
    return convertLegacySyntax(text, opts.name);
  }
  return text;
}
function hasLegacySyntax(text) {
  return text.includes("{{") && text.includes("}}");
}
function convertLegacySyntax(text, componentName) {
  text = text.replace(/\{\{block\s+(\w+)\s*\}\}/g, "{@block $1}");
  text = text.replace(/\{\{\/block\}\}/g, "{/block}");
  text = text.replace(/\{\{block:([\w\-]+)\s*\}\}/g, "{@block:$1}");
  text = text.replace(/\{\{#?if\s+(.*?)\}\}/g, "{#if $1}");
  text = text.replace(/\{\{\/if\}\}/g, "{/if}");
  text = text.replace(/\{\{#?unless\s+(.*?)\}\}/g, "{#unless $1}");
  text = text.replace(/\{\{\/unless\}\}/g, "{/unless}");
  text = text.replace(/\{\{:?else\s+if\s+(.*?)\}\}/g, "{:else if $1}");
  text = text.replace(/\{\{:?elsif\s+(.*?)\}\}/g, "{:else if $1}");
  text = text.replace(/\{\{:?elseif\s+(.*?)\}\}/g, "{:else if $1}");
  text = text.replace(/\{\{:?else\}\}/g, "{:else}");
  text = text.replace(/\{\{#?for\s+(.*?)\}\}/g, "{#for $1}");
  text = text.replace(/\{\{\/for\}\}/g, "{/for}");
  text = text.replace(/\{\{#?each\s+(.*?)\}\}/g, "{#each $1}");
  text = text.replace(/\{\{\/each\}\}/g, "{/each}");
  text = text.replace(/\{\{#?(?:raw|html)\s+(.*?)\}\}/g, "{@html $1}");
  text = text.replace(/\{\{json\s+(.*?)\}\}/g, "{@json $1}");
  text = text.replace(/\{\{\s*(.*?)\s*\}\}/g, "{$1}");
  if (componentName) {
    console.warn(`Fez component "${componentName}" uses old {{ ... }} notation, converting.`);
  }
  return text;
}

// src/fez/defaults-compiler.js
function loadCompilerDefaults(Fez2) {
  Fez2(
    "fez-inline",
    class {
      // renders inline so it can sit inside running text
      NAME = "span";
      init(props) {
        const source = document.createElement("template");
        source.innerHTML = this.root._fezSignature || "";
        const template = decodeExpressionEntities(
          (source.content.firstElementChild?.innerHTML || "").trim()
        );
        this.root.innerHTML = "";
        this._fezSlotNodes = this._fezChildNodes = void 0;
        if (template) {
          this.fezHtmlFunc = Fez2._.createTemplate(template, {
            name: "fez-inline"
          });
        }
        if (props.state) {
          Object.assign(this.state, props.state);
        }
      }
    }
  );
  Fez2(
    "fez-demo-nav",
    class {
      PROPS = {
        for: { type: String, default: "" },
        offset: { type: Number, default: 16 },
        names: { type: Array, default: null }
      };
      init(props) {
        this.state.items = props.names || Fez2.index.withDemo().sort();
        this.state.activeIndex = -1;
        this.state.markerTop = 0;
        this.state.markerHeight = 0;
        this.state.open = false;
        this.state.filter = "";
        this.state.visible = [];
      }
      // list rendered by the panel - keeps the original index so data-index,
      // the marker and activeIndex stay valid while filtered
      beforeRender() {
        this.state.visible = this.filtered(this.state.filter);
      }
      filtered(value) {
        const query = String(value || "").trim().toLowerCase();
        return this.state.items.map((name, index) => ({ name, index })).filter((item) => !query || item.name.toLowerCase().includes(query));
      }
      onMount() {
        this.on("scroll", this.updateActive, { throttle: 50 });
        this.on("resize", this.updateMarker, { throttle: 100 });
        this.on("hashchange", this.syncToHash);
        this.on(this.root, "click", this.handleClick);
        this.on(document, "click", this.closeOnOutsideClick);
        if (this.props.for) {
          if (this.props.for === this.globalState.demoSelected) {
            this.whenSectionsReady(() => this.reveal());
          }
        } else if (Fez2.state.get("demoNavReveal")) {
          Fez2.state.set("demoNavReveal", false);
          this.reveal();
        }
      }
      // marker tracks the active link, so re-measure after every render
      afterRender() {
        this.setTimeout(() => this.updateMarker(), 0);
      }
      onRefresh(props, changed) {
        if ("names" in changed) {
          this.state.items = props.names || Fez2.index.withDemo().sort();
        }
        this.syncToHash() || this.updateActive();
      }
      // sections render async, one fetch per component - poll until every demo
      // component has its anchor on the page (or give up after ~3s)
      whenSectionsReady(callback, tries = 0) {
        const names = this.state.items;
        const ready = names.length && names.every((name) => document.getElementById(this.sectionId(name)));
        if (ready || tries > 30) {
          this.setTimeout(callback, 0);
        } else {
          this.setTimeout(() => this.whenSectionsReady(callback, tries + 1), 100);
        }
      }
      sectionId(name) {
        return `fez-demo-${String(name).replace(/[^a-z0-9_-]/gi, "-")}`;
      }
      sectionUrl(name) {
        return window.location.pathname + window.location.search + "#" + this.sectionId(name);
      }
      toggle() {
        this.state.open = !this.state.open;
        this.state.filter = "";
        if (this.state.open) {
          if (!this.props.names) {
            this.state.items = Fez2.index.withDemo().sort();
          }
          this.setTimeout(() => this.updateMarker(), 0);
        }
      }
      closeOnOutsideClick(event) {
        if (this.state.open && !this.root.contains(event.target)) {
          this.state.open = false;
        }
      }
      onFilter(value) {
        this.state.filter = value;
        this.setTimeout(() => this.updateMarker(), 0);
      }
      onFilterKey(event) {
        if (event.key === "Escape") {
          event.preventDefault();
          if (this.state.filter) {
            this.clearFilter();
          } else {
            this.state.open = false;
          }
          return;
        }
        if (event.key === "Enter") {
          event.preventDefault();
          const first = this.filtered(event.target.value)[0];
          if (first) {
            this.select(first.name);
          }
        }
      }
      clearFilter() {
        this.state.filter = "";
        const input = this.find(".fez-demo-nav-filter");
        if (input) {
          input.value = "";
          input.focus();
        }
        this.setTimeout(() => this.updateMarker(), 0);
      }
      syncToHash() {
        const id = window.location.hash.slice(1);
        const name = id && this.state.items.find((item) => this.sectionId(item) === id);
        if (name) {
          if (this.globalState.demoSelected !== name) {
            this.globalState.demoSelected = name;
          }
          return true;
        }
        if (!id && this.globalState.demoSelected) {
          this.globalState.demoSelected = "";
        }
        return false;
      }
      handleClick(event) {
        const link = event.target?.closest?.(".fez-demo-nav-link");
        if (!link) {
          return;
        }
        event.preventDefault();
        const index = Number(link.dataset.index);
        if (Number.isFinite(index) && this.state.items[index]) {
          this.select(this.state.items[index]);
        }
      }
      select(name) {
        this.state.open = false;
        this.state.filter = "";
        if (window.history?.replaceState) {
          window.history.replaceState(window.history.state, "", this.sectionUrl(name));
        }
        if (this.globalState.demoSelected === name) {
          this.revealSection(name);
        } else {
          this.globalState.demoSelected = name;
        }
      }
      clearSelection(event) {
        event?.preventDefault?.();
        event?.stopPropagation?.();
        this.state.open = false;
        if (window.history?.replaceState) {
          window.history.replaceState(
            window.history.state,
            "",
            window.location.pathname + window.location.search
          );
        }
        Fez2.state.set("demoNavReveal", true);
        this.globalState.demoSelected = "";
      }
      scrollTo(node) {
        if (!node?.getBoundingClientRect) {
          return;
        }
        const top = node.getBoundingClientRect().top + window.scrollY - this.props.offset;
        window.scrollTo({ top: Math.max(top, 0), behavior: "auto" });
      }
      reveal() {
        this.scrollTo(this.root);
      }
      revealSection(name) {
        const picker = document.querySelector(`.fez-demo-nav-box[data-for="${name}"]`);
        this.scrollTo(picker || document.getElementById(this.sectionId(name)));
      }
      updateActive() {
        const items = this.state.items;
        if (!items.length) {
          return;
        }
        if (!this.globalState.demoSelected && !window.location.hash && window.scrollY < 20) {
          this.state.activeIndex = -1;
          this.updateMarker(-1);
          return;
        }
        const viewportHeight = window.innerHeight || document.documentElement?.clientHeight || 800;
        const focusLine = Math.min(viewportHeight * 0.35, 260);
        let nextIndex = this.state.activeIndex;
        items.forEach((name, index) => {
          const section = document.getElementById(this.sectionId(name));
          if (!section?.getBoundingClientRect) {
            return;
          }
          if (section.getBoundingClientRect().top <= focusLine) {
            nextIndex = index;
          }
        });
        if (this.state.activeIndex !== nextIndex) {
          this.state.activeIndex = nextIndex;
        }
        this.updateMarker(nextIndex);
      }
      updateMarker(index = this.state.activeIndex) {
        if (index < 0) {
          if (this.state.markerTop !== 0) {
            this.state.markerTop = 0;
          }
          if (this.state.markerHeight !== 0) {
            this.state.markerHeight = 0;
          }
          return;
        }
        const list = this.find(".fez-demo-nav-list");
        if (!list?.getBoundingClientRect) {
          return;
        }
        const activeLink = this.find(`[data-index="${index}"]`);
        if (!activeLink?.getBoundingClientRect) {
          if (this.state.markerHeight !== 0) {
            this.state.markerHeight = 0;
          }
          return;
        }
        const listRect = list.getBoundingClientRect();
        const activeRect = activeLink.getBoundingClientRect();
        const markerTop = Math.round(activeRect.top - listRect.top);
        const markerHeight = Math.round(activeRect.height);
        if (this.state.markerTop !== markerTop) {
          this.state.markerTop = markerTop;
        }
        if (this.state.markerHeight !== markerHeight) {
          this.state.markerHeight = markerHeight;
        }
      }
      CSS() {
        return `.fez-demo-nav-box {
    position: relative;
    z-index: 20;
    box-sizing: border-box;
    width: min(420px, 100%);
    margin: 0 auto;
    text-align: left;
  }

  .fez-demo-nav-control {
    display: flex;
    align-items: center;
    width: 100%;
    min-height: 46px;
    margin: 0 auto;
    border: 1px solid #dedede;
    border-radius: 999px;
    background: #fff;
    color: #20242c;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
  }

  .fez-demo-nav-toggle {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    flex: 1 1 auto;
    gap: 10px;
    min-width: 0;
    min-height: 44px;
    padding: 6px 10px 6px 7px;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: #20242c;
    font: inherit;
    line-height: 1;
    cursor: pointer;
  }

  .fez-demo-nav-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: 0 0 auto;
    width: 32px;
    height: 32px;
    border-radius: 999px;
    background: #20242c;
    color: #fff;
    font-size: 15px;
    font-weight: 800;
  }

  .fez-demo-nav-current {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    color: #242424;
    font-size: 15px;
    font-weight: 650;
    line-height: 1.2;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .fez-demo-nav-current.placeholder {
    color: #9a9a9a;
    font-weight: 500;
  }

  .fez-demo-nav-clear {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: 0 0 auto;
    width: 32px;
    height: 32px;
    margin-right: 7px;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: #8a8a8a;
    font: inherit;
    font-size: 20px;
    line-height: 1;
    cursor: pointer;
  }

  .fez-demo-nav-clear:hover {
    background: #f0f0f0;
    color: #222;
  }

  .fez-demo-nav-panel {
    position: absolute;
    top: calc(100% + 8px);
    left: 0;
    right: 0;
    box-sizing: border-box;
    max-height: min(60vh, 520px);
    overflow: auto;
    padding: 14px 16px 14px 14px;
    border: 1px solid #e3e3e3;
    border-radius: 10px;
    background: #fff;
    box-shadow: 0 16px 42px rgba(0, 0, 0, 0.16);
  }

  .fez-demo-nav-filter-wrap {
    position: sticky;
    top: -14px;
    z-index: 1;
    display: flex;
    align-items: center;
    margin: -14px -16px 12px -14px;
    padding: 14px 16px 10px 14px;
    background: #fff;
  }

  .fez-demo-nav-filter {
    box-sizing: border-box;
    width: 100%;
    padding: 9px 32px 9px 12px;
    border: 1px solid #dedede;
    border-radius: 8px;
    background: #fff;
    color: #20242c;
    font: inherit;
    font-size: 14px;
    line-height: 1.2;
    outline: none;
  }

  .fez-demo-nav-filter:focus {
    border-color: #20242c;
  }

  .fez-demo-nav-filter-clear {
    flex: 0 0 auto;
    margin-left: -30px;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: #8a8a8a;
    font: inherit;
    font-size: 15px;
    line-height: 1;
    cursor: pointer;
  }

  .fez-demo-nav-filter-clear:hover {
    background: #f0f0f0;
    color: #222;
  }

  .fez-demo-nav-empty {
    padding: 9px 0 9px 28px;
    color: #9a9a9a;
    font-size: 15px;
  }

  .fez-demo-nav-list {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 0;
    margin: 0;
    padding: 0 0 0 3px;
    border-left: 4px solid #e7e7e7;
  }

  .fez-demo-nav-marker {
    position: absolute;
    left: -4px;
    top: 0;
    width: 4px;
    height: var(--marker-height, 40px);
    background: #222;
    transform: translateY(var(--marker-top, 0px));
    transition: transform 180ms ease, height 180ms ease;
  }

  .fez-demo-nav-link {
    display: block;
    padding: 9px 0 9px 28px;
    color: #8f8f8f;
    font-size: 15px;
    line-height: 1.35;
    text-decoration: none;
    overflow-wrap: anywhere;
    transition: color 160ms ease, font-weight 160ms ease;
  }

  .fez-demo-nav-link:hover,
  .fez-demo-nav-link.active {
    color: #242424;
  }

  .fez-demo-nav-link.active {
    font-weight: 650;
  }`;
      }
      HTML() {
        return `<nav class="fez-demo-nav-box {globalState.demoSelected ? 'is-selected' : ''}" data-for="{props.for}" aria-label="Demo components">
        <div class="fez-demo-nav-control">
          <button
            class="fez-demo-nav-toggle"
            aria-label="Components"
            aria-expanded={state.open ? 'true' : 'false'}
            onclick="fez.toggle()"
          >
            <span class="fez-demo-nav-icon" aria-hidden="true">F</span>
            <span class="fez-demo-nav-current {globalState.demoSelected ? '' : 'placeholder'}">{globalState.demoSelected || 'quick select'}</span>
          </button>
          {#if globalState.demoSelected}
            <button class="fez-demo-nav-clear" aria-label="Clear selection" onclick="fez.clearSelection(event)">X</button>
          {/if}
        </div>
        {#if state.open}
          <div class="fez-demo-nav-panel" fez:transition="fly, from=top, distance=8, duration=160">
            <div class="fez-demo-nav-filter-wrap">
              <input
                class="fez-demo-nav-filter"
                type="text"
                placeholder="Filter components..."
                aria-label="Filter components"
                autocomplete="off"
                spellcheck="false"
                fez:use="el => el.focus()"
                value={state.filter}
                oninput="fez.onFilter(this.value)"
                onkeydown="fez.onFilterKey(event)"
              />
              {#if state.filter}
                <button class="fez-demo-nav-filter-clear" aria-label="Clear filter" onclick="fez.clearFilter()">X</button>
              {/if}
            </div>
            <div
              class="fez-demo-nav-list"
              style="--marker-top: {state.markerTop}px; --marker-height: {state.markerHeight}px;"
            >
              <span class="fez-demo-nav-marker" aria-hidden="true"></span>
              {#each state.visible as item}
                <a
                  class="fez-demo-nav-link {state.activeIndex === item.index ? 'active' : ''}"
                  href={fez.sectionUrl(item.name)}
                  data-index={item.index}
                  aria-current={state.activeIndex === item.index && state.activeIndex >= 0 ? 'page' : 'false'}
                >{item.name}</a>
              {/each}
              {#if !state.visible.length}
                <div class="fez-demo-nav-empty">No components match.</div>
              {/if}
            </div>
          </div>
        {/if}
      </nav>`;
      }
    }
  );
  Fez2(
    "fez-demo",
    class {
      init(props) {
        this.state.ready = false;
        this.state.components = [];
        this.state.undocumented = [];
        this.state.filtered = false;
        this.state.showAllUrl = "";
        this.state.allComponentsUrl = "";
        const urlParams = new URLSearchParams(window.location.search);
        const name = props.name || urlParams.get("fez");
        const allUrl = new URL(window.location.href);
        allUrl.searchParams.delete("fez");
        this.state.allComponentsUrl = allUrl.pathname + allUrl.search + allUrl.hash;
        if (urlParams.get("fez")) {
          this.state.showAllUrl = this.state.allComponentsUrl;
          this.state.filtered = true;
        }
        const notFez = (n) => !n.startsWith("fez-");
        let lastCount = 0;
        let stableTicks = 0;
        let nameTicks = 0;
        const checkReady = () => {
          if (name) {
            if (Fez2.index[name]?.demo) {
              this.state.components = [name];
              this.markReady();
            } else if (++nameTicks > (Fez2.index[name]?.class ? 20 : 50)) {
              this.state.components = [];
              this.markReady();
            } else {
              this.setTimeout(checkReady, 100);
            }
          } else {
            const all = Fez2.index.names().filter(notFez);
            if (all.length > 0 && all.length === lastCount) {
              stableTicks++;
            } else {
              stableTicks = 0;
            }
            lastCount = all.length;
            if (stableTicks >= 2) {
              this.state.components = Fez2.index.withDemo().filter(notFez).sort();
              this.state.undocumented = all.filter((n) => !Fez2.index[n]?.demo).sort();
              this.markReady();
            } else {
              this.setTimeout(checkReady, 100);
            }
          }
        };
        checkReady();
      }
      markReady() {
        this.state.ready = true;
        this.setTimeout(() => {
          const id = window.location.hash.slice(1);
          const target = id && document.getElementById(id);
          if (target) {
            target.scrollIntoView({ block: "start" });
          }
        }, 50);
      }
      showHtml(name) {
        const html = Fez2.index[name]?.demo || "No demo HTML";
        Fez2.dev.dump("Demo HTML: " + name + "\n\n" + html);
      }
      showFez(name) {
        Fez2.dev.dump(
          "Fez source: " + name + "\n\n" + (Fez2.index[name]?.source || "Made via raw Fez API, source not available")
        );
      }
      openSingle(name) {
        const url = new URL(window.location.href);
        url.searchParams.set("fez", name);
        window.location.href = url.toString();
      }
      openCodePen(name) {
        const demo = Fez2.index[name]?.demo || "";
        const code = Fez2.index[name]?.source || "";
        const body = [
          '<link rel="stylesheet" href="//cdn.simplecss.org/simple.css" />\n<script src="//dux.github.io/fez/dist/fez.js"><\/script>',
          `<!-- FEZ code start -->
<xmp fez="${name}">
${code}
</xmp>
<!-- FEZ code end -->`,
          `<!-- HTML code start -->
${demo}
<!-- HTML code end -->`
        ];
        const data = {
          title: "Fez component - " + name,
          html: body.join("\n\n"),
          css: "body { padding-top: 50px; }",
          js: "",
          editors: "100"
        };
        const form = document.createElement("form");
        form.method = "POST";
        form.action = "https://codepen.io/pen/define";
        form.target = "_blank";
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = "data";
        input.value = JSON.stringify(data);
        form.appendChild(input);
        document.body.appendChild(form);
        form.submit();
        document.body.removeChild(form);
      }
      renderDemo(el) {
        const name = el.dataset.name;
        Fez2.index.apply(name, el);
      }
      renderInfo(el) {
        const name = el.dataset.name;
        const data = Fez2.index.get(name);
        if (data.info) {
          el.innerHTML = data.info.innerHTML;
        } else {
          el.innerHTML = "<em>No info available</em>";
        }
      }
      CSS() {
        return `:fez {
        display: block;
        font-family: system-ui, -apple-system, sans-serif;
        color: #1f2937;
        padding: 0 22px 40px;
        box-sizing: border-box;
      }
      .fez-demo-header {
        display: flex;
        align-items: center;
        justify-content: flex-start;
        padding: 24px 0 18px;
        margin: 0 auto;
        max-width: 980px;
      }
      .fez-demo-header.is-single {
        max-width: 1560px;
      }
      .fez-demo-brand {
        display: flex;
        align-items: baseline;
        gap: 12px;
        min-width: 0;
        text-decoration: none;
        color: inherit;
      }
      .fez-demo-logo {
        font-size: 22px;
        font-weight: 750;
        line-height: 1;
      }
      .fez-demo-subtitle {
        color: #6b7280;
        font-size: 14px;
        line-height: 1.3;
        white-space: nowrap;
      }
      .fez-demo-shell {
        display: block;
        max-width: 980px;
        margin: 0 auto;
      }
      /* single component view has the whole page to itself, let it breathe */
      .fez-demo-shell.is-single {
        max-width: 1560px;
      }
      .fez-demo-shell.is-single .fez-demo-item {
        margin-bottom: 0;
      }
      .fez-demo-main {
        min-width: 0;
      }
      @media (max-width: 640px) {
        .fez-demo-header {
          padding-top: 16px;
        }
        .fez-demo-brand {
          flex-direction: column;
          gap: 4px;
        }
      }
      @media (max-width: 980px) {
        .fez-demo-shell {
          display: block;
        }
      }
      .fez-demo-item {
        margin-bottom: 40px;
        scroll-margin-top: 72px;
      }
      .fez-demo-anchor {
        display: block;
        height: 0;
        scroll-margin-top: 72px;
      }
      .fez-demo-title {
        display: flex;
        align-items: center;
        gap: 15px;
        font-size: 18px;
        font-weight: 600;
        margin: 0 0 25px 0;
        &::before {
          content: '';
          flex: 1;
          height: 1px;
          background: #ddd;
        }
        &::after {
          content: '';
          flex: 1;
          height: 1px;
          background: #ddd;
        }
        .fez-demo-show-all, .fez-demo-open-single {
          font-size: 14px;
          font-weight: normal;
          color: #666;
          text-decoration: none;
          cursor: pointer;
          &:hover { text-decoration: underline; }
        }
      }
      .fez-demo-cols {
        display: flex;
        gap: 40px;
        @media (max-width: 768px) {
          flex-direction: column;
          gap: 20px;
        }
      }
      .fez-demo-left, .fez-demo-right {
        flex: 1;
        min-width: 0;
        overflow: visible;
      }
      .fez-demo-content {
        min-height: 50px;
        text-align: left;
        h3, h4, h5 { margin: 16px 0 8px; }
        h3:first-child, h4:first-child, h5:first-child { margin-top: 0; }
      }
      .fez-demo-info {
        text-align: left;
        background: #fff;
        border: 1px solid #ddd;
        border-radius: 6px;
        padding: 20px;
        line-height: 1.6;
        ul { margin: 0; padding-left: 20px; }
        code { background: #e8e8e8; padding: 2px 5px; border-radius: 3px; font-size: 13px; }
      }
      .fez-demo-buttons {
        margin-top: 30px;
        display: flex;
        gap: 10px;
      }
      .fez-demo-undocumented {
        margin-top: 40px;
        padding-top: 20px;
        border-top: 1px solid #ddd;
        h3 { font-size: 16px; font-weight: 600; color: #6b7280; margin: 0 0 12px; }
        .fez-demo-undocumented-list { display: flex; flex-wrap: wrap; gap: 8px; }
      }
      .fez-demo-btn {
        padding: 8px 16px;
        border: 1px solid #ccc;
        background: #fff;
        color: #333;
        font: inherit;
        line-height: 1.2;
        border-radius: 4px;
        cursor: pointer;
        box-shadow: none;
        &:hover { background: #f0f0f0; color: #333; }
      }`;
      }
      HTML() {
        return `{#if state.ready}
        <header class="fez-demo-header {state.filtered ? 'is-single' : ''}">
          <a class="fez-demo-brand" href="{state.allComponentsUrl}">
            <span class="fez-demo-logo">Fez</span>
            <span class="fez-demo-subtitle">Component demos</span>
          </a>
        </header>
        <div class="fez-demo-shell {state.filtered ? 'is-single' : ''}">
          <main class="fez-demo-main">
            {#each state.components as name}
              <div class="fez-demo-item" data-demo-name={name}>
                <a class="fez-demo-anchor" id="fez-demo-{name}" name="fez-demo-{name}" aria-hidden="true"></a>
                <h2 class="fez-demo-title">{name}{#if state.filtered} <a href="{state.showAllUrl}" class="fez-demo-show-all">show all</a>{:else} <a onclick="fez.openSingle('{name}')" class="fez-demo-open-single">open</a>{/if}</h2>
                <div class="fez-demo-cols">
                  <div class="fez-demo-left">
                    <div class="fez-demo-content" data-name={name} fez-use="renderDemo"></div>
                  </div>
                  <div class="fez-demo-right">
                    <div class="fez-demo-info" data-name={name} fez-use="renderInfo"></div>
                    <div class="fez-demo-buttons">
                      <button class="fez-demo-btn" onclick="fez.showHtml('{name}')">Demo HTML</button>
                      <button class="fez-demo-btn" onclick="fez.showFez('{name}')">Fez Component</button>
                      <button class="fez-demo-btn" onclick="fez.openCodePen('{name}')">CodePen</button>
                    </div>
                  </div>
                </div>
              </div>
            {/each}
            {#if state.undocumented.length}
              <div class="fez-demo-undocumented">
                <h3>Undocumented</h3>
                <div class="fez-demo-undocumented-list">
                  {#each state.undocumented as name}
                    <button class="fez-demo-btn" onclick="fez.showFez('{name}')">{name}</button>
                  {/each}
                </div>
              </div>
            {/if}
          </main>
        </div>
      {:else}
        <div style="text-align: center; color: #888;">Loading components...</div>
      {/if}`;
      }
    }
  );
}

// src/fez/addons/compiler.js
fez_core_default.compile = compile;
fez_core_default._.createTemplate = createTemplate;
fez_core_default._.htmlTemplate = htmlTemplate;
fez_core_default._.stripGeneratedNotice = stripGeneratedNotice;
if (fez_core_default._.primary) {
  loadCompilerDefaults(fez_core_default);
}
//# sourceMappingURL=compiler.js.map
