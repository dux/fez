// Phase 0b prototype of the part model (doc/feature/part-renderer.md).
// Hand-written hole lists, one <template> parse per definition, clone per
// instance; text, attribute and each holes; keyed reconciliation that moves
// only the rows outside the longest increasing subsequence (Lit's repeat idea).
// No directives, no child components: a ceiling for the cases it covers.
//
// Markers in a definition's html:
//   <!--t-->            text hole
//   <!--e-->            each hole (rows are inserted before it)
//   data-p="class"      attribute hole on that element (one per element)

export function define(html, rows = []) {
  const template = document.createElement('template');
  template.innerHTML = html;
  const holes = [];
  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_COMMENT);
  let index = 0;
  let row = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode(), index++) {
    if (node.nodeType === 8) {
      if (node.data === 't') {
        holes.push({ kind: 'text', index });
      } else if (node.data === 'e') {
        holes.push({ kind: 'each', index, row: rows[row++] });
      }
    } else if (node.hasAttribute('data-p')) {
      holes.push({ kind: 'attr', index, name: node.getAttribute('data-p') });
    }
  }
  return { template, holes };
}

export function instantiate(def) {
  const fragment = def.template.content.cloneNode(true);
  const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_COMMENT);
  const nodes = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    nodes.push(node);
  }
  const parts = def.holes.map((hole) => {
    const node = nodes[hole.index];
    if (hole.kind === 'text') {
      const text = document.createTextNode('');
      node.replaceWith(text);
      return { kind: 'text', node: text, last: undefined };
    }
    if (hole.kind === 'attr') {
      node.removeAttribute('data-p');
      return { kind: 'attr', node, name: hole.name, last: undefined };
    }
    return { kind: 'each', marker: node, row: hole.row, keys: [], rows: new Map() };
  });
  return { fragment, first: fragment.firstChild, parts };
}

export function commit(instance, values) {
  const { parts } = instance;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const value = values[i];
    if (part.kind === 'each') {
      commitEach(part, value);
      continue;
    }
    if (Object.is(value, part.last)) {
      continue;
    }
    part.last = value;
    if (part.kind === 'text') {
      part.node.data = value == null ? '' : String(value);
    } else if (value == null || value === false) {
      part.node.removeAttribute(part.name);
    } else {
      part.node.setAttribute(part.name, value === true ? '' : String(value));
    }
  }
}

// value: { keys: [...], rows: [[values of the row template], ...] }
function commitEach(part, { keys, rows }) {
  const parent = part.marker.parentNode;
  const oldKeys = part.keys;
  const oldIndex = new Map(oldKeys.map((key, i) => [key, i]));

  // rows whose key is gone
  const newSet = new Set(keys);
  for (const key of oldKeys) {
    if (!newSet.has(key)) {
      part.rows.get(key).node.remove();
      part.rows.delete(key);
    }
  }

  // old positions of the kept rows in new order; -1 for new rows
  const sources = keys.map((key) => (oldIndex.has(key) ? oldIndex.get(key) : -1));
  const stable = lis(sources);

  let next = part.marker;
  for (let i = keys.length - 1; i >= 0; i--) {
    const key = keys[i];
    let row = part.rows.get(key);
    if (!row) {
      const instance = instantiate(part.row);
      commit(instance, rows[i]);
      row = { instance, node: instance.first };
      part.rows.set(key, row);
      parent.insertBefore(instance.fragment, next);
    } else {
      commit(row.instance, rows[i]);
      if (!stable.has(i)) {
        parent.insertBefore(row.node, next);
      }
    }
    next = row.node;
  }
  part.keys = keys;
}

// indices (into `sources`) of a longest increasing subsequence of the non -1 entries
function lis(sources) {
  const tails = [];
  const prev = new Array(sources.length);
  for (let i = 0; i < sources.length; i++) {
    const value = sources[i];
    if (value < 0) {
      continue;
    }
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sources[tails[mid]] < value) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    prev[i] = lo > 0 ? tails[lo - 1] : -1;
    tails[lo] = i;
  }
  const result = new Set();
  let i = tails.length ? tails[tails.length - 1] : -1;
  while (i !== undefined && i >= 0) {
    result.add(i);
    i = prev[i];
  }
  return result;
}

/**
 * A fezRenderPass for a Fez component rendered by parts: same read tracking,
 * beforeRender and tasks as the stock pass, then values() and the commit.
 */
export function partsRenderPass(def, values) {
  return function () {
    this._fezReads = new Set();
    this._fezReadsAll = false;
    this._fezGlobalReads = new Set();
    this._fezGlobalReadsAll = false;
    this.beforeRender();
    this.fezCheckTasks();
    const next = values.call(this);
    if (!this.__parts) {
      this.__parts = instantiate(def);
      commit(this.__parts, next);
      this.root.replaceChildren(this.__parts.fragment);
    } else {
      commit(this.__parts, next);
    }
    this.afterRender();
  };
}
