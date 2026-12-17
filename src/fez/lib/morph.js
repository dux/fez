/**
 * nodeMorph - Pluggable DOM differ
 *
 * A simple, hook-driven DOM differ that:
 * - Matches keyed elements by id, key, fez-key, or fez-keep attribute
 * - Lets callers extend keying via describeOld/describeNew (used by fez to match live
 *   component instances by UID and template placeholders by class)
 * - Falls back to tag+class similarity scoring for unkeyed siblings
 * - Uses classList.add/remove for class sync (preserves CSS animations)
 * - Skips value sync on focused INPUT/TEXTAREA/SELECT
 */

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Morph target element to match newNode structure.
 * Mutates target in-place. newNode is consumed (nodes may be moved out of it).
 *
 * The target's own attributes are NOT touched - only its children are diffed.
 *
 * @param {Element} target  - live DOM element to update
 * @param {Element} newNode - detached element with desired state
 * @param {Object}  opts
 * @param {Function} [opts.describeOld(oldNode)] - return { key, aliases?, preserve?, softMatch? } or null
 * @param {Function} [opts.describeNew(newNode)] - return primary key string or null
 * @param {Function} [opts.skipNode(oldNode)]    - return true to preserve subtree as-is
 * @param {Function} [opts.shouldPreserve(oldNode, newNode)] - return false to force rewrite of a preserve match
 * @param {Function} [opts.beforeRemove(node)]   - called before removing a node
 * @param {Function} [opts.removeNode(parent, node)] - performs the actual removal (default parent.removeChild).
 *   A hook may defer it (outro animation); while deferred it must flag the node with `_fezLeaving = true`
 *   so later diffs treat it as already gone.
 * @param {Function} [opts.onPreserve(oldNode, newNode)] - called when a keyed node is matched and preserved
 */
export function nodeMorph(target, newNode, opts = {}) {
  // NOTE: We do NOT sync root element attributes here.
  // Callers may set root attributes (e.g. component wrappers); diffing them
  // would surprise the caller.
  diffChildren(target, newNode, opts);
}

// ---------------------------------------------------------------------------
// Attribute Sync
// ---------------------------------------------------------------------------

function syncAttributes(oldNode, newNode) {
  const oldAttrs = oldNode.attributes;
  const newAttrs = newNode.attributes;

  // Check if this is a focused form input - skip value/checked sync
  const isActiveInput = oldNode === document.activeElement && isFormInput(oldNode);

  // Remove attributes not present in new node
  // Exception: preserve `style` if new node doesn't set it AND both nodes
  // share a non-empty class - then this is the same element being re-synced
  // and any JS-set style (e.g. positioning) should survive. Empty class
  // matching empty class is not identity (soft-matched bare tags like <th>
  // must not keep a previous column's width). If class changed, the node is
  // being repurposed (e.g. pjax page swap), so stale style must be cleared.
  const newHasStyle = newNode.hasAttribute('style');
  const oldClass = oldNode.getAttribute('class') || '';
  const newClass = newNode.getAttribute('class') || '';
  const sameNamedClass = oldClass !== '' && oldClass === newClass;
  for (let i = oldAttrs.length - 1; i >= 0; i--) {
    const name = oldAttrs[i].name;
    if (!newNode.hasAttribute(name)) {
      if (name === 'style' && !newHasStyle && sameNamedClass) {
        continue;
      }
      oldNode.removeAttribute(name);
    }
  }

  // Set/update attributes from new node
  for (let i = 0; i < newAttrs.length; i++) {
    const attr = newAttrs[i];

    // Skip value/checked on focused form inputs
    if (isActiveInput && (attr.name === 'value' || attr.name === 'checked')) {
      continue;
    }

    if (oldNode.getAttribute(attr.name) !== attr.value) {
      if (attr.name === 'class') {
        syncClassList(oldNode, newNode);
      } else {
        try {
          oldNode.setAttribute(attr.name, attr.value);
        } catch (error) {
          console.error('Error setting attribute:', {
            node: oldNode,
            attribute: attr.name,
            error: error.message,
          });
        }
      }
    }
  }
}

function syncInternalKeys(oldNode, newNode) {
  if (oldNode.nodeType !== 1 || newNode.nodeType !== 1) {
    return;
  }
  if (newNode._fezKey !== undefined) {
    oldNode._fezKey = newNode._fezKey;
  } else {
    delete oldNode._fezKey;
  }
}

/**
 * Sync classes using classList.add/remove to preserve CSS animations.
 */
function syncClassList(oldNode, newNode) {
  const oldClasses = new Set((oldNode.getAttribute('class') || '').split(/\s+/).filter(Boolean));
  const newClasses = new Set((newNode.getAttribute('class') || '').split(/\s+/).filter(Boolean));

  for (const cls of oldClasses) {
    if (!newClasses.has(cls)) {
      oldNode.classList.remove(cls);
    }
  }
  for (const cls of newClasses) {
    if (!oldClasses.has(cls)) {
      oldNode.classList.add(cls);
    }
  }
}

function isFormInput(node) {
  const tag = node.nodeName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

// ---------------------------------------------------------------------------
// Node Keys
// ---------------------------------------------------------------------------

/**
 * Built-in attribute keying. Same logic for old and new nodes.
 * Returns { key, preserve } or null.
 */
function builtinKey(node) {
  if (node.nodeType !== 1) {
    return null;
  }

  const keepKey = node.getAttribute?.('fez-keep');
  if (keepKey) {
    return { key: 'keep-' + keepKey, preserve: true };
  }

  if (node._fezKey !== undefined) {
    return { key: 'key-' + node._fezKey, preserve: false };
  }

  // Attribute form: compiled templates promote fez-key to _fezKey before the
  // morph, so this only fires for server-rendered HTML (pjax swaps).
  const fezKey = node.getAttribute?.('fez-key');
  if (fezKey) {
    return { key: 'key-' + fezKey, preserve: false };
  }

  const key = node.getAttribute?.('key');
  if (key) {
    return { key: 'key-' + key, preserve: false };
  }

  const id = node.id;
  if (id) {
    return { key: 'id-' + id, preserve: false };
  }

  return null;
}

/**
 * Resolve descriptor for an old (live) node.
 * Caller hook wins; falls back to built-in attribute keying.
 */
function describeOld(node, opts) {
  if (opts.describeOld) {
    const d = opts.describeOld(node);
    if (d) {
      return d;
    }
  }
  return builtinKey(node);
}

/**
 * Resolve key for a new (template) node.
 * Caller hook wins; falls back to built-in attribute keying.
 */
function describeNewKey(node, opts) {
  if (opts.describeNew) {
    const k = opts.describeNew(node);
    if (k) {
      return k;
    }
  }
  const b = builtinKey(node);
  return b ? b.key : null;
}

// ---------------------------------------------------------------------------
// Child Diffing
// ---------------------------------------------------------------------------

function diffChildren(target, newParent, opts) {
  // Nodes mid-outro (see opts.removeNode) are still attached but already
  // "removed" from the diff's point of view.
  const oldChildren = Array.from(target.childNodes).filter(isLive);
  const newChildren = Array.from(newParent.childNodes);

  if (oldChildren.length === 0 && newChildren.length === 0) {
    return;
  }

  // Fast path: no old children, just append all new
  if (oldChildren.length === 0) {
    for (const child of newChildren) {
      target.appendChild(child);
    }
    return;
  }

  // Fast path: no new children, remove all old
  if (newChildren.length === 0) {
    for (const child of oldChildren) {
      removeChild(target, child, opts);
    }
    return;
  }

  applyMatches(
    target,
    orderedMatches(oldChildren, newChildren, opts) ||
      matchChildren(target, oldChildren, newChildren, opts),
    opts,
  );
}

/**
 * Fast path: siblings that kept their keys and their order (a compiled
 * template's children carry internal keys) pair up one to one, without the key
 * maps and soft-match scoring. Unkeyed elements, a key change or a different
 * node type anywhere fall back to matchChildren.
 */
function orderedMatches(oldChildren, newChildren, opts) {
  if (oldChildren.length !== newChildren.length) {
    return null;
  }
  const matches = [];
  for (let i = 0; i < newChildren.length; i++) {
    const oldChild = oldChildren[i];
    const newChild = newChildren[i];
    if (oldChild.nodeType !== newChild.nodeType) {
      return null;
    }
    if (oldChild.nodeType !== 1) {
      matches.push({ old: oldChild, new: newChild, preserve: false });
      continue;
    }
    const desc = describeOld(oldChild, opts);
    const key = describeNewKey(newChild, opts);
    if (!desc || !key || (desc.key !== key && !desc.aliases?.includes(key))) {
      return null;
    }
    matches.push({ old: oldChild, new: newChild, preserve: !!desc.preserve });
  }
  return matches;
}

/**
 * Pair every new child with an old one by key, then by similarity, and remove
 * the old children nothing claimed. Returns the matches in new-child order.
 */
function matchChildren(target, oldChildren, newChildren, opts) {
  // Build key map for old children.
  // A node may register under multiple keys (primary + aliases).
  const oldByKey = new Map();
  const oldDescriptors = new Map(); // node -> descriptor
  const addOldKey = (key, child) => {
    if (!oldByKey.has(key)) {
      oldByKey.set(key, []);
    }
    oldByKey.get(key).push(child);
  };
  for (const child of oldChildren) {
    const desc = describeOld(child, opts);
    if (!desc) {
      continue;
    }
    oldDescriptors.set(child, desc);
    addOldKey(desc.key, child);
    if (desc.aliases) {
      for (const alias of desc.aliases) {
        addOldKey(alias, child);
      }
    }
  }

  // Phase 1: Match each new child to an old child
  const matches = []; // [{old, new, preserve}]
  const usedOld = new Set();

  // Pass 1a: match by key
  // Multiple new children can resolve to the same alias (e.g. when fezDescribeNew
  // returns 'fez-class-fez-X' for every <X> sibling because the template has no
  // explicit key=). Skip claiming an old child that's already been claimed —
  // treat the duplicate as unmatched so it falls through to soft-match or
  // insertion-as-new. Otherwise N siblings collapse onto the first old child
  // and the rest get garbage-collected in Phase 2.
  for (let i = 0; i < newChildren.length; i++) {
    const newChild = newChildren[i];
    const key = describeNewKey(newChild, opts);

    if (key && oldByKey.has(key)) {
      const oldBucket = oldByKey.get(key);
      while (oldBucket.length && usedOld.has(oldBucket[0])) {
        oldBucket.shift();
      }
      const oldChild = oldBucket.shift();

      if (!oldChild) {
        matches.push({ old: null, new: newChild, preserve: false });
        continue;
      }
      const desc = oldDescriptors.get(oldChild);
      const preserve = !!desc?.preserve;
      matches.push({ old: oldChild, new: newChild, preserve });
      usedOld.add(oldChild);
    } else {
      matches.push({ old: null, new: newChild, preserve: false });
    }
  }

  // Pass 1b: for unmatched new children, find best-match among unmatched old
  // Uses class similarity scoring to avoid mismatching when leading siblings
  // are added/removed by {#if} blocks.
  // Two-pass: collect all candidate pairs with scores, then assign highest first.
  // This prevents low-quality matches from consuming candidates needed by better ones.
  const unmatchedOld = oldChildren.filter((c) => !usedOld.has(c));
  const oldIndex = new Map(oldChildren.map((child, index) => [child, index]));
  const candidates = [];

  for (let i = 0; i < matches.length; i++) {
    if (matches[i].old) {
      continue;
    } // already matched

    const newChild = matches[i].new;
    // Don't soft-match new nodes that have a preserve key (e.g. fez-keep).
    // They were keyed for an exact match; soft-matching by tag would be wrong.
    if (newChild.nodeType === 1) {
      const b = builtinKey(newChild);
      if (b?.preserve) {
        continue;
      }
    }

    const newUserKey = userKey(newChild);
    for (let j = 0; j < unmatchedOld.length; j++) {
      const candidate = unmatchedOld[j];
      // Caller can opt nodes out of soft-matching (e.g. fez components, fez-keep)
      if (candidate.nodeType === 1) {
        const desc = oldDescriptors.get(candidate);
        if (desc?.preserve) {
          continue;
        }
        if (desc && desc.softMatch === false) {
          continue;
        }
        // Two different user keys are two different items: reusing the node
        // would carry DOM state over and skip their fez:in / fez:out
        if (newUserKey && userKey(candidate)) {
          continue;
        }
      }
      const score = scoreSoftMatch(candidate, newChild);
      if (score > 0) {
        const dist = Math.abs(i - oldIndex.get(candidate));
        candidates.push({ matchIdx: i, oldIdx: j, score, dist });
      }
    }
  }

  // Sort by score descending - highest quality matches get priority. Equal
  // scores go to the pair closest in position, so identical siblings
  // (<option>, <li>) keep their own node instead of trading places.
  candidates.sort((a, b) => b.score - a.score || a.dist - b.dist);

  // Assign matches: best-scored pairs first
  const usedOldIdx = new Set();
  const assignedMatch = new Set();
  for (const c of candidates) {
    if (assignedMatch.has(c.matchIdx) || usedOldIdx.has(c.oldIdx)) {
      continue;
    }
    matches[c.matchIdx].old = unmatchedOld[c.oldIdx];
    usedOld.add(unmatchedOld[c.oldIdx]);
    usedOldIdx.add(c.oldIdx);
    assignedMatch.add(c.matchIdx);
  }

  // Phase 2: Remove unmatched old children
  for (const child of oldChildren) {
    if (!usedOld.has(child)) {
      removeChild(target, child, opts);
    }
  }

  return matches;
}

/**
 * Phase 3: apply the matches in order (morph + position); a match without an
 * old node is inserted.
 */
function applyMatches(target, matches, opts) {
  let cursor = nextLive(target.firstChild);

  for (const match of matches) {
    if (match.old) {
      // We have a matched old node
      const oldChild = match.old;
      const newChild = match.new;

      if (match.preserve) {
        // Allow callers (Fez) to reject preserve when source content changed
        // (e.g. slot text STEP → PDF) even if the key still matches.
        if (opts.shouldPreserve && !opts.shouldPreserve(oldChild, newChild)) {
          target.insertBefore(newChild, oldChild);
          removeChild(target, oldChild, opts);
          cursor = nextLive(newChild.nextSibling);
          continue;
        }
        if (opts.onPreserve) {
          opts.onPreserve(oldChild, newChild);
        }
        syncInternalKeys(oldChild, newChild);
        // preserve entirely, just ensure position
        if (oldChild !== cursor) {
          target.insertBefore(oldChild, cursor);
        } else {
          cursor = nextLive(cursor.nextSibling);
        }
        continue;
      }

      // Morph the matched pair
      if (oldChild.nodeType === 3 && newChild.nodeType === 3) {
        // Both text nodes
        if (oldChild.textContent !== newChild.textContent) {
          oldChild.textContent = newChild.textContent;
        }
      } else if (oldChild.nodeType === 8 && newChild.nodeType === 8) {
        // Both comment nodes
        if (oldChild.textContent !== newChild.textContent) {
          oldChild.textContent = newChild.textContent;
        }
      } else if (oldChild.nodeType === 1 && newChild.nodeType === 1) {
        // Both elements
        if (opts.skipNode && opts.skipNode(oldChild)) {
          // Skip this subtree entirely
        } else if (oldChild.nodeName === newChild.nodeName) {
          // Same tag: sync attributes and recurse
          const formDefaults = isFormControl(oldChild) ? readFormDefaults(oldChild) : null;
          syncAttributes(oldChild, newChild);
          syncInternalKeys(oldChild, newChild);
          diffChildren(oldChild, newChild, opts);
          syncDomProperties(oldChild, newChild, formDefaults);
        } else {
          // Different tag: replace
          const replacement = newChild;
          target.insertBefore(replacement, oldChild);
          removeChild(target, oldChild, opts);
          cursor = nextLive(replacement.nextSibling);
          continue;
        }
      } else {
        // Different node types: replace
        target.insertBefore(newChild, oldChild);
        removeChild(target, oldChild, opts);
        cursor = nextLive(newChild.nextSibling);
        continue;
      }

      // Ensure correct position
      if (oldChild !== cursor) {
        target.insertBefore(oldChild, cursor);
      } else {
        cursor = nextLive(cursor.nextSibling);
      }
    } else {
      // No old match: insert new node
      target.insertBefore(match.new, cursor);
    }
  }
}

const FORM_CONTROLS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

function isFormControl(node) {
  return FORM_CONTROLS.has(node.nodeName);
}

// What the template said last render: value/checked/selected attributes and
// the textarea body. Only a change there may overwrite what the user did.
function readFormDefaults(node) {
  return {
    value: node.getAttribute('value'),
    checked: node.getAttribute('checked'),
    text: node.nodeName === 'TEXTAREA' ? node.defaultValue : null,
    options: node.nodeName === 'SELECT' ? templateSelection(node) : null,
  };
}

// which options the template marks selected, as a comparable string
function templateSelection(select) {
  return Array.from(select.options, (option) =>
    booleanAttrEnabled(option, 'selected') ? 1 : 0,
  ).join('');
}

/**
 * Sync live form state (value, checked, selected) from the template. A user's
 * input is kept unless the template's own value for it changed: an unrelated
 * re-render must not wipe what was typed into a field nothing binds.
 */
function syncDomProperties(oldNode, newNode, before) {
  if (oldNode.nodeType !== 1 || newNode.nodeType !== 1) {
    return;
  }

  if ('disabled' in oldNode) {
    syncBooleanProperty(oldNode, newNode, 'disabled');
  }
  if (!before || (oldNode === document.activeElement && isFormInput(oldNode))) {
    return;
  }

  const tag = oldNode.nodeName;
  if (tag === 'INPUT') {
    const type = (oldNode.getAttribute('type') || '').toLowerCase();
    // a file input's value can only be cleared, and the template never sets it
    if (type !== 'file' && newNode.getAttribute('value') !== before.value) {
      // '' when the template dropped the value attribute
      oldNode.value = newNode.value;
    }
    if (
      (type === 'checkbox' || type === 'radio') &&
      newNode.getAttribute('checked') !== before.checked
    ) {
      syncBooleanProperty(oldNode, newNode, 'checked');
    }
  } else if (tag === 'TEXTAREA') {
    if (newNode.defaultValue !== before.text) {
      oldNode.value = newNode.value;
    }
  } else if (tag === 'SELECT') {
    // Applied once for the whole select, after its options were diffed:
    // toggling options one by one lets a single select fall back to its
    // default option midway and lose the template's choice.
    const wanted = templateSelection(newNode);
    if (wanted !== before.options) {
      if (oldNode.multiple) {
        Array.from(oldNode.options).forEach((option, i) => (option.selected = wanted[i] === '1'));
      } else if (wanted.includes('1')) {
        oldNode.selectedIndex = wanted.indexOf('1');
      }
    }
  }
}

function booleanAttrEnabled(node, attr) {
  if (!node.hasAttribute(attr)) {
    return false;
  }
  return !['false', 'null', 'undefined'].includes(node.getAttribute(attr));
}

function syncBooleanProperty(oldNode, newNode, attr) {
  const enabled = booleanAttrEnabled(newNode, attr);
  oldNode[attr] = enabled;
  if (!enabled) {
    oldNode.removeAttribute(attr);
  }
}

/**
 * Score how well two nodes match for soft matching.
 * Returns 0 for no match (different nodeType or tagName).
 * Higher score = better match.
 *
 * Scoring:
 *   1  = same nodeType (text/comment nodes)
 *   1  = same tagName (elements, base score)
 *  +3  per shared CSS class
 *  +2  for same number of attributes
 */
function getClassSet(node) {
  const raw = node.getAttribute?.('class');
  return raw ? new Set(raw.split(/\s+/).filter(Boolean)) : null;
}

function scoreSoftMatch(oldNode, newNode) {
  if (oldNode.nodeType !== newNode.nodeType) {
    return 0;
  }
  if (oldNode.nodeType !== 1) {
    return 1;
  }
  if (oldNode.nodeName !== newNode.nodeName) {
    return 0;
  }

  let score = 1;

  const oldSet = getClassSet(oldNode);
  const newSet = getClassSet(newNode);
  if (oldSet && newSet) {
    for (const cls of newSet) {
      if (oldSet.has(cls)) {
        score += 3;
      }
    }
  } else if (!oldSet && !newSet) {
    score += 1;
  }

  if (
    oldNode.attributes &&
    newNode.attributes &&
    oldNode.attributes.length === newNode.attributes.length
  ) {
    score += 2;
  }

  return score;
}

/**
 * Call beforeRemove on a node and all fez components inside it.
 */
function callBeforeRemoveDeep(node, opts) {
  if (!opts.beforeRemove) {
    return;
  }
  opts.beforeRemove(node);
  if (node.querySelectorAll) {
    node.querySelectorAll('.fez').forEach((child) => {
      opts.beforeRemove(child);
    });
  }
}

/**
 * Remove an old child: run beforeRemove hooks (elements only) and detach.
 * opts.removeNode may defer the detach (outro animation) - the node then
 * stays in the DOM flagged `_fezLeaving` and is invisible to the diff.
 */
function removeChild(target, child, opts) {
  if (child.nodeType === 1) {
    callBeforeRemoveDeep(child, opts);
  }
  if (opts.removeNode) {
    opts.removeNode(target, child);
  } else {
    target.removeChild(child);
  }
}

// A key the author wrote (`key=`), not the compiler's positional fez-key
function userKey(node) {
  return node.nodeType === 1 ? node.getAttribute('key') : null;
}

function isLive(node) {
  return !node._fezLeaving;
}

/** First node at or after `node` that is not mid-outro. */
function nextLive(node) {
  while (node && node._fezLeaving) {
    node = node.nextSibling;
  }
  return node;
}

// Export for testing
export { syncClassList, isFormInput };
