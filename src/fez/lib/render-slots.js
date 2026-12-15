// Per-instance slots for passing live values through rendered HTML.
//
// A rendered template is a string, so a parent can't hand an object or a
// closure to a child directly. The value is parked here during render and the
// HTML carries only a small key; the other side resolves it through
// Fez(UID).fezGlobals. Keys are positional per render, so a template that
// renders the same text yields byte-identical HTML and the render hash-skip in
// fezRender keeps working.
//
// Two slot kinds:
//
// * values   - `:attr="expr"` props, read by the child in getProps() while the
//              morph runs and later (children deferred to rAF during page
//              load, connect.js). `valuesChanged` tells fezRender whether any
//              slot holds a different object than the committed render did, or
//              the same store object written to in place (lib/store-version.js)
//              - identical HTML with changed slot values must still morph so
//              preserved children receive the new props and re-render.
// * handlers - arrow handlers in loops that close over loop items, called by
//              the DOM later.
//
// A render is a transaction: beginRender opens pending slots, commitRender
// makes them the ones the DOM resolves, abortRender drops them. A render that
// throws therefore leaves the committed slots - the ones its DOM still points
// at - untouched, and the next render compares against what reached the DOM.

import { storeVersion } from './store-version.js';

const emptySlots = () => ({ values: [], versions: [], handlers: [] });

export default class RenderSlots {
  constructor() {
    this.clear();
  }

  beginRender() {
    this.pending = emptySlots();
  }

  commitRender() {
    if (this.pending) {
      this.committed = this.pending;
      this.pending = null;
    }
  }

  abortRender() {
    this.pending = null;
  }

  // Slots keys resolve against: the render in flight (its morph mounts and
  // refreshes children), else the committed one.
  get current() {
    return this.pending || this.committed;
  }

  // True when any value slot of the render in flight holds a different
  // reference, or a different store version, than the committed render (or
  // the count changed).
  get valuesChanged() {
    const next = this.pending;
    const prev = this.committed;
    if (!next) {
      return false;
    }
    if (prev.values.length !== next.values.length) {
      return true;
    }
    for (let i = 0; i < next.values.length; i++) {
      if (prev.values[i] !== next.values[i] || prev.versions[i] !== next.versions[i]) {
        return true;
      }
    }
    return false;
  }

  // --- values ---------------------------------------------------------------

  set(value) {
    const slots = this.pending;
    slots.versions.push(storeVersion(value));
    return slots.values.push(value) - 1;
  }

  value(key) {
    return this.current.values[key];
  }

  // --- handlers -------------------------------------------------------------

  setHandler(fn) {
    return this.pending.handlers.push(fn) - 1;
  }

  handler(key) {
    return this.current.handlers[key];
  }

  // --- lifecycle ------------------------------------------------------------

  clear() {
    this.pending = null;
    this.committed = emptySlots();
  }
}
