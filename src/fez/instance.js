/**
 * FezBase - Base class for all Fez components
 *
 * Provides lifecycle hooks, reactive state, DOM utilities, and template rendering
 *
 * `Fez` is read as the global set by src/fez-core.js on purpose, not imported from
 * root.js: an import would cycle (root -> connect -> instance) and would bind
 * each inlined copy of the dist bundle to its own Fez. The global always points
 * at the primary copy, so multiple copies share one registry (see the
 * fezPrimary guard in src/fez-core.js).
 */

import parseNode from './lib/n.js';
import evaluate from './lib/evaluate.js';
import RenderSlots from './lib/render-slots.js';
import { storeTargets, unwrapStore, bumpStoreVersions, storeVersion } from './lib/store-version.js';
import { BOOLEAN_ATTRS } from './lib/attrs.js';
import { componentSubscribe, componentPublish } from './lib/pubsub.js';
import {
  parseTransition,
  runTransition,
  measureFlip,
  playFlip,
  animateSize,
} from './lib/transitions.js';

const BOOLEAN_ATTR_SELECTOR = [...BOOLEAN_ATTRS].map((name) => `[${name}]`).join(',');

// Method names of a component class prototype, own and inherited, walked once
// per prototype (see fezRegisterBindMethods). FezBase's internal fez* methods
// are left out: Fez only calls them as methods (a scheduled render goes
// through func.call(this)), and binding them was half of every mount's binds.
const methodNames = new WeakMap();

function methodsOf(proto) {
  let names = methodNames.get(proto);
  if (!names) {
    names = [];
    const seen = new Set(['constructor']);
    for (let p = proto; p && p !== Object.prototype; p = Object.getPrototypeOf(p)) {
      for (const name of Object.getOwnPropertyNames(p)) {
        if (seen.has(name)) {
          continue;
        }
        seen.add(name);
        if (p === FezBase.prototype && name.startsWith('fez')) {
          continue;
        }
        // the descriptor, never p[name]: that would run a getter before init
        if (typeof Object.getOwnPropertyDescriptor(p, name).value === 'function') {
          names.push(name);
        }
      }
    }
    methodNames.set(proto, names);
  }
  return names;
}

// `Fez(<uid>).fezGlobals.value(<key>)`, what the compiler writes for :attr
const SLOT_VALUE_RE = /^\s*Fez\((\d+)\)\.fezGlobals\.value\((\d+)\)\s*$/;
// `Fez._.POINTER[<uid>]`, what Fez.pointer(fn) hands out
const POINTER_RE = /^\s*Fez\._\.POINTER\[(\d+)\]\s*$/;

// fez-this / fez-bind paths: `name`, `state.form.email`, `refs[2]`
const pathKeys = (path) => path.match(/[^.[\]'"\s]+/g) || [];

function getPath(obj, path) {
  for (const key of pathKeys(path)) {
    obj = obj?.[key];
  }
  return obj;
}

function setPath(obj, path, value) {
  const keys = pathKeys(path);
  const last = keys.pop();
  for (const key of keys) {
    obj = obj[key];
  }
  obj[last] = value;
}

// Form fields take a value (a checkbox its truthiness, a radio whether it is
// the chosen one), anything else its innerHTML. val() and fez-bind.
function setNodeValue(node, data) {
  if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(node.nodeName)) {
    node.innerHTML = data;
  } else if (node.type === 'checkbox') {
    node.checked = !!data;
  } else if (node.type === 'radio') {
    node.checked = node.value === String(data);
  } else {
    node.value = data;
  }
}

// One listener per node and event type for fez-on handlers (fezRenderPostProcess)
function bindFezOn(node) {
  node._fezOn ||= new Set();
  for (const entry of node.getAttribute('fez-on').split(' ').slice(1)) {
    const type = entry.slice(0, entry.indexOf(':'));
    if (type && !node._fezOn.has(type)) {
      node._fezOn.add(type);
      node.addEventListener(type, dispatchFezOn);
    }
  }
}

// Runs like an inline handler: `this` is the node, `return false` cancels
function dispatchFezOn(event) {
  const [uid, ...entries] = (this.getAttribute('fez-on') || '').split(' ');
  const prefix = `${event.type}:`;
  const entry = entries.find((e) => e.startsWith(prefix));
  const handler =
    entry &&
    Fez._.instances.get(Number(uid))?.fezGlobals.handler(Number(entry.slice(prefix.length)));
  if (handler && handler.call(this, event) === false) {
    event.preventDefault();
  }
}

/**
 * Event names that default to `window` in `this.on('event', handler)`.
 * Anything not in this set defaults to `document`. Exposed as `Fez.WINDOW_EVENTS`
 * for userland customization.
 */
export const WINDOW_EVENTS = new Set([
  'resize',
  'scroll',
  'load',
  'beforeunload',
  'unload',
  'pagehide',
  'pageshow',
  'hashchange',
  'popstate',
  'online',
  'offline',
  'message',
  'storage',
  'orientationchange',
  'error',
]);

/**
 * Wrapper attribute that mirrors this.props for the DOM inspector. The source
 * tag is replaced by the wrapper on connect (connect.js), so without it the
 * tree shows only <div class="fez name-fez"> - nothing about what the
 * component was created with. Write-only orientation: root attributes never
 * feed this.props, and the morph never syncs them.
 */
export const PROPS_ATTR = 'fez-props';
const PROPS_ATTR_MAX_STRING = 60;

// Writes unwrap the value and its direct children - what spreading or
// copying a store value (`[...state.list]`, `{ ...state.user }`) leaves behind
function unwrapStoreValue(value) {
  value = unwrapStore(value);
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const raw = storeTargets.get(value[i]);
      if (raw) {
        value[i] = raw;
      }
    }
  } else if (
    value &&
    typeof value === 'object' &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    for (const key in value) {
      const raw = storeTargets.get(value[key]);
      if (raw) {
        value[key] = raw;
      }
    }
  }
  return value;
}

/**
 * Serialize props CSS-declaration style: `count: 3; label: Hits; user: {}`.
 * Primitives print their value; anything structured is only typed - `{}`,
 * `[]`, `()=>{}` - the inspector is for orientation, not for dumping data.
 */
export function formatPropsAttr(props) {
  const parts = [];
  for (const [key, value] of Object.entries(props || {})) {
    let text;
    if (value === null) {
      text = 'null';
    } else if (value === undefined) {
      text = 'undefined';
    } else if (typeof value === 'function') {
      text = '()=>{}';
    } else if (Array.isArray(value)) {
      text = '[]';
    } else if (typeof value === 'object') {
      text = '{}';
    } else {
      text = String(value).replace(/\s+/g, ' ').trim();
      if (text.length > PROPS_ATTR_MAX_STRING) {
        text = text.slice(0, PROPS_ATTR_MAX_STRING) + '…';
      }
    }
    parts.push(`${key}: ${text}`);
  }
  return parts.join('; ');
}

export default class FezBase {
  // ===========================================================================
  // STATIC METHODS
  // ===========================================================================

  static nodeName = 'div';

  /**
   * Extract props from a DOM node's attributes
   * Handles :attr syntax for evaluated expressions and data-props JSON.
   * Every path runs through castProps() so PROPS schema coercion and defaults
   * apply on connect, keyed refresh and <fez-component> passthrough alike.
   */
  static getProps(node, newNode) {
    const tagName = node.tagName?.toLowerCase();

    // Direct props attachment
    if (node.props) {
      return this.castProps(node.props, tagName);
    }

    let attrs = {};

    // Collect attributes; fez-slot marks slot content for scoped CSS, it is no
    // prop. :attr ones are evaluated after the others, so they win over a plain
    // attribute of the same name.
    // (names and getAttribute: iterating node.attributes builds an Attr object each)
    let evaluated;
    for (const name of node.getAttributeNames()) {
      if (name[0] === ':') {
        (evaluated ||= []).push(name);
      } else if (name !== 'fez-slot') {
        attrs[name] = node.getAttribute(name);
      }
    }

    // Evaluate :attr expressions. A template's :attr is a render slot reference
    // (see lib/render-slots.js) and a Fez.pointer() is a `Fez._.POINTER[<uid>]`
    // reference: both are read without evaluating code.
    for (const key of evaluated || []) {
      const val = node.getAttribute(key);
      const slot = val.match(SLOT_VALUE_RE);
      const pointer = !slot && val.match(POINTER_RE);
      try {
        attrs[key.slice(1)] = slot
          ? Fez._.instances.get(Number(slot[1]))?.fezGlobals.value(Number(slot[2]))
          : pointer
            ? Fez._.POINTER[pointer[1]]
            : evaluate(`${key}="${val}"`, `return (${val})`).bind(newNode)();
      } catch (e) {
        Fez.onError('attr', `<${tagName}> Error evaluating ${key}="${val}": ${e.message}`);
      }
    }

    // Handle data-props JSON
    if (attrs['data-props']) {
      let data = attrs['data-props'];
      if (typeof data === 'object') {
        attrs = data;
      } else {
        if (data[0] !== '{') {
          data = decodeURIComponent(data);
        }
        try {
          attrs = JSON.parse(data);
        } catch (e) {
          Fez.onError('props', `<${tagName}> Invalid JSON in data-props: ${e.message}`);
        }
      }
    }
    // Handle JSON template
    else if (attrs['data-json-template']) {
      // the element before the component (a <script type="application/json">), not
      // the whitespace text node between them
      const source = newNode.previousElementSibling;
      const data = source?.textContent;
      if (data) {
        try {
          attrs = JSON.parse(data);
          source.remove();
        } catch (e) {
          Fez.onError('props', `<${tagName}> Invalid JSON in template: ${e.message}`);
        }
      }
    }

    return this.castProps(attrs, tagName);
  }

  /**
   * Fresh root element for this component. NAME may be a tag string or a
   * function of the source node (connect) / current root (render).
   */
  static createRootNode(node) {
    const name = typeof this.nodeName === 'function' ? this.nodeName(node) : this.nodeName;
    return document.createElement(name || 'div');
  }

  /**
   * Normalized PROPS schema for this class: shorthand `name: String` becomes
   * `{ type: String }`. Memoized per class (own property, so subclasses with
   * their own PROPS do not inherit a parent's cache).
   */
  static propsSchema() {
    if (Object.prototype.hasOwnProperty.call(this, '_propsSchema')) {
      return this._propsSchema;
    }
    const raw = this.PROPS;
    let schema = null;
    if (raw && typeof raw === 'object') {
      schema = {};
      for (const [name, spec] of Object.entries(raw)) {
        schema[name] =
          spec && typeof spec === 'object' && !Array.isArray(spec) ? spec : { type: spec };
      }
    }
    Object.defineProperty(this, '_propsSchema', {
      value: schema,
      writable: true,
      configurable: true,
    });
    return schema;
  }

  /** The PROPS names, memoized per class like propsSchema */
  static propsNames() {
    if (!Object.prototype.hasOwnProperty.call(this, '_propsNames')) {
      Object.defineProperty(this, '_propsNames', {
        value: Object.keys(this.propsSchema() || {}),
        writable: true,
        configurable: true,
      });
    }
    return this._propsNames;
  }

  /**
   * True when a value already is what the PROPS entry declares, so coercion
   * (and the transform in castProp) has nothing left to do.
   */
  static matchesType(value, type) {
    if (value === null || value === undefined) {
      return false;
    }
    if (type === Array) {
      return Array.isArray(value);
    }
    if (type === Object) {
      return typeof value === 'object' && !Array.isArray(value);
    }
    if (type === Number) {
      return typeof value === 'number';
    }
    if (type === Boolean) {
      return typeof value === 'boolean';
    }
    if (type === String) {
      return typeof value === 'string';
    }
    if (type === Date) {
      return value instanceof Date;
    }
    if (type === Function) {
      return typeof value === 'function';
    }
    return false;
  }

  /**
   * Shallow copy of an Array or plain object; anything else is returned as is.
   * Used wherever a schema value must not be shared by reference (literal
   * defaults, state seeding).
   */
  static cloneShallow(value) {
    if (Array.isArray(value)) {
      return [...value];
    }
    if (
      value &&
      typeof value === 'object' &&
      [Object.prototype, null].includes(Object.getPrototypeOf(value))
    ) {
      return { ...value };
    }
    return value;
  }

  /**
   * Cast a single prop through its PROPS entry. Unknown keys pass through
   * untouched. Errors are reported via Fez.onError("props", ...) and never
   * thrown - a bad attribute must not kill the page.
   */
  static castProp(name, value, tagName) {
    const spec = this.propsSchema()?.[name];
    if (!spec) {
      return value;
    }

    let failed = false;
    const fail = (msg) => {
      Fez.onError('props', `<${tagName || 'fez'}> prop "${name}": ${msg}`);
      failed = true;
      return undefined;
    };
    const show = (v) => (typeof v === 'string' ? JSON.stringify(v) : String(v));

    let v = value;
    const type = spec.type;

    // A `default` function that declares a parameter doubles as a transform:
    // it gets the raw attribute value (undefined when the attribute is
    // missing) and its result is what gets type checked. Zero-arg functions
    // stay lazy defaults, applied at the end only when nothing came in.
    // A Function prop's default is always the handler itself, never a transform.
    const transform =
      typeof spec.default === 'function' && type !== Function && spec.default.length > 0
        ? spec.default
        : null;

    // A transform parses raw attribute text. A value that already arrived as
    // the declared type - `:tags="someArray"`, data-props JSON, a parent
    // passing a real object - is handed through untouched, so a string parser
    // never sees an Array. Strings still go through it (String transforms are
    // the point of `{ type: String, default: raw => raw.trim() }`).
    if (transform && !(typeof v !== 'string' && FezBase.matchesType(v, type))) {
      try {
        v = transform(v === null ? undefined : v, name);
      } catch (e) {
        v = fail(`default(${show(value)}) failed: ${e.message}`);
      }
    }

    if (v === null || v === undefined) {
      v = undefined;
    } else if (type === String) {
      v = String(v);
    } else if (type === Number) {
      const n = typeof v === 'number' ? v : Number(String(v).trim());
      v = Number.isNaN(n) || String(v).trim() === '' ? fail(`expected Number, got ${show(v)}`) : n;
    } else if (type === Boolean) {
      v = FezBase.toBoolean(v, name);
    } else if (type === Array || type === Object) {
      if (typeof v === 'string') {
        const str = v.trim();
        try {
          v = str === '' ? undefined : JSON.parse(str);
        } catch (e) {
          v = fail(`invalid JSON ${show(v)}: ${e.message}`);
        }
      }
      if (v !== undefined) {
        const ok = type === Array ? Array.isArray(v) : typeof v === 'object' && !Array.isArray(v);
        if (!ok) {
          v = fail(`expected ${type.name}, got ${show(value)}`);
        }
      }
    } else if (type === Function) {
      // string handlers (onclick="doIt()") resolve the same way inline
      // template handlers do; anything else must arrive via :name="..."
      if (typeof v === 'string') {
        v = v.trim() === '' ? undefined : Fez.getFunction(v);
      } else if (typeof v !== 'function') {
        v = fail(`expected Function (pass it with :${name}="..."), got ${show(v)}`);
      }
    } else if (type === Date) {
      if (!(v instanceof Date)) {
        const str = String(v).trim();
        const d = new Date(/^-?\d+(\.\d+)?$/.test(str) ? Number(str) : str);
        v = Number.isNaN(d.getTime()) ? fail(`expected Date, got ${show(v)}`) : d;
      } else if (Number.isNaN(v.getTime())) {
        v = fail('expected Date, got Invalid Date');
      }
    } else if (typeof type === 'function') {
      // custom caster
      try {
        v = type(v, name);
      } catch (e) {
        v = fail(e.message);
      }
    }

    if (v === undefined && spec.required) {
      fail('is required');
    }

    if (v !== undefined && Array.isArray(spec.enum) && !spec.enum.includes(v)) {
      v = fail(`expected one of ${spec.enum.map(show).join(', ')}, got ${show(v)}`);
    }

    // transform already had its say - calling it again would just repeat it.
    // A literal [] / {} default is copied so instances never share one object.
    if (v === undefined && spec.default !== undefined && !transform) {
      v =
        typeof spec.default === 'function' && type !== Function
          ? spec.default()
          : FezBase.cloneShallow(spec.default);
    }

    // declared Boolean with no attribute and no default reads as false
    if (v === undefined && type === Boolean) {
      v = false;
    }

    // declared Object / Array with no value and no default reads as an empty
    // container, the way a Boolean reads as false. A coercion error is still
    // reported and dropped, a missing `required` stays absent, and an explicit
    // default wins (it already set v above).
    if (v === undefined && !spec.required && !failed) {
      if (type === Object) {
        v = {};
      } else if (type === Array) {
        v = [];
      }
    }

    return v;
  }

  /**
   * Cast a props object through the PROPS schema. Schema keys are walked
   * first so defaults and Boolean=false land even for absent attributes;
   * everything else is copied through as is. Returns a new object.
   */
  static castProps(props, tagName) {
    const schema = this.propsSchema();
    if (!schema) {
      return props;
    }

    const out = {};
    for (const name of this.propsNames()) {
      const v = this.castProp(name, props?.[name], tagName);
      if (v !== undefined) {
        out[name] = v;
      }
    }
    if (props) {
      for (const name of Object.keys(props)) {
        if (!(name in schema)) {
          out[name] = props[name];
        }
      }
    }
    return out;
  }

  /**
   * HTML-ish boolean parsing for attribute values. Presence ("") and the
   * attribute's own name (`disabled="disabled"`) are true; the usual
   * negative words are false; anything else falls back to Fez.util.isTrue.
   */
  static toBoolean(value, name) {
    if (typeof value === 'boolean') {
      return value;
    }
    if (typeof value === 'number') {
      return value !== 0;
    }
    const s = String(value).trim().toLowerCase();
    if (s === '' || s === name) {
      return true;
    }
    if (['false', '0', 'off', 'no', 'null', 'undefined'].includes(s)) {
      return false;
    }
    return Fez.util.isTrue(s);
  }

  /**
   * Get form data from closest/child form
   */
  static formData(node) {
    const formNode = node.closest('form') || node.querySelector('form');
    if (!formNode) {
      Fez._.consoleLog('No form found for formData()');
      return {};
    }
    const formData = new FormData(formNode);
    const formObject = {};
    formData.forEach((value, key) => {
      formObject[key] = value;
    });
    return formObject;
  }

  // ===========================================================================
  // CONSTRUCTOR & CORE
  // ===========================================================================

  constructor() {}

  n = parseNode;

  // Depth of noChangeStateTrigger() scopes; while > 0, state and props writes
  // land silently: no onStateChange, no render scheduling.
  _fezSilent = 0;

  // True while onStateChange runs, so a write inside it does not re-enter the hook
  _fezInStateHook = false;

  /**
   * Run func in this scope with state change triggers off. Fez runs
   * seeding + init() and every render (beforeRender, template, afterRender)
   * in it; components can use it for bulk writes that must not paint:
   * this.noChangeStateTrigger(() => {...})
   */
  noChangeStateTrigger(func) {
    this._fezSilent++;
    try {
      return func.call(this);
    } finally {
      this._fezSilent--;
    }
  }

  /**
   * Seed state from PROPS and run the user's init hook. Both write state
   * silently: the first render follows right after. onMount is outside the
   * scope on purpose, so a write there to a rendered key (a measured size)
   * still paints.
   */
  fezInit() {
    this.noChangeStateTrigger(() => {
      this.fezSeedProps();
      this.init(this.props);
    });
  }

  /**
   * Props are reactive: writing this.props.x schedules a render, exactly like
   * this.state.x. A component that owns a list can render props.items straight
   * from the template instead of copying it into state first.
   *
   * Assigning the whole object (connect, parent re-render) re-wraps it. The raw
   * object stays on _propsRaw, and the store version of every value on
   * _propsVersions: a value the parent wrote to in place keeps its identity,
   * so prop change detection compares both (lib/store-version.js).
   */
  get props() {
    return this._props;
  }

  set props(value) {
    this._propsRaw = value || {};
    this._propsVersions = {};
    for (const key in this._propsRaw) {
      this._propsVersions[key] = storeVersion(this._propsRaw[key]);
    }
    // shallow - nested values come back raw, so props keep the plain object
    // identity they had before they became reactive (including across
    // component boundaries). Writing a nested field does not re-render,
    // assign the container instead: this.props.user = { ...this.props.user }
    this._props = this.fezReactiveStore(
      this._propsRaw,
      () => {
        this.fezSyncPropsAttr();
        if (this._fezSilent) {
          return;
        }
        this.fezScheduleRender();
      },
      { shallow: true },
    );
    this.fezSyncPropsAttr();
  }

  /**
   * Mirror this.props onto the root as `fez-props` (see formatPropsAttr).
   * Runs on every props assignment and every this.props.x write, so the
   * inspector never shows stale values. Never diffed: the morph does not sync
   * root attributes, and parents treat live components as preserved.
   */
  fezSyncPropsAttr() {
    const root = this.root;
    if (!root?.setAttribute) {
      return;
    }
    const text = formatPropsAttr(this._propsRaw);
    if (text) {
      if (root.getAttribute(PROPS_ATTR) !== text) {
        root.setAttribute(PROPS_ATTR, text);
      }
    } else if (root.hasAttribute(PROPS_ATTR)) {
      root.removeAttribute(PROPS_ATTR);
    }
  }

  // Slots for passing live values (:attr props, loop handlers) through
  // rendered HTML, see lib/render-slots.js
  fezGlobals = new RenderSlots();

  /**
   * Report error with component name always included
   * @param {string} kind - Error category
   * @param {string} message - Error message
   * @param {Object} [context] - Additional context
   * @returns {string} Formatted error message
   */
  fezError(kind, message, context) {
    const name = this.fezName || this.root?.tagName?.toLowerCase() || 'unknown';
    // an Error spread into the context would lose message and stack
    if (context instanceof Error) {
      context = { error: context };
    }
    return Fez.onError(kind, `<${name}> ${message}`, { ...context, componentName: name });
  }

  /**
   * String selector for use in HTML nodes
   */
  get fezHtmlRoot() {
    return `Fez(${this.UID}).`;
  }

  /**
   * Check if node is attached to DOM
   */
  get isConnected() {
    return !!this.root?.isConnected;
  }

  // ===========================================================================
  // LIFECYCLE HOOKS
  // ===========================================================================

  init() {}
  onMount() {}
  beforeRender() {}
  afterRender() {}
  onDestroy() {}
  onStateChange() {}
  onGlobalStateChange() {}
  onRefresh() {}

  /**
   * Replace props with an already cast object, the way a parent re-render
   * hands them to a preserved child: re-render when a value changed, then
   * always fire onRefresh(props, changed), where changed maps every key whose
   * value differs to its new value (a removed key maps to undefined).
   * A value is changed when it is another value, or the same store object
   * written to in place since the last props (_propsVersions).
   */
  fezApplyProps(nextProps) {
    const prevProps = this._propsRaw || {};
    const prevVersions = this._propsVersions || {};
    const changed = {};
    for (const key of new Set([...Object.keys(prevProps), ...Object.keys(nextProps)])) {
      const next = nextProps[key];
      if (prevProps[key] !== next || (prevVersions[key] || 0) !== storeVersion(next)) {
        changed[key] = next;
      }
    }

    this.props = nextProps;
    if (Object.keys(changed).length) {
      this.fezScheduleRender();
    }
    this.onRefresh(this.props, changed);
  }

  /**
   * Centralized destroy logic - called by MutationObserver when element is removed
   */
  fezOnDestroy() {
    // Guard against double-cleanup
    if (this._destroyed) {
      return;
    }
    this._destroyed = true;

    // Execute cleanup callbacks (intervals, observers, event listeners)
    const callbacks = this._onDestroyCallbacks;
    this._onDestroyCallbacks = null;
    callbacks?.forEach((callback) => {
      try {
        callback();
      } catch (e) {
        this.fezError('destroy', `Error in cleanup callback: ${e.message}`, e);
      }
    });

    for (const n of this._fezUseNodes || []) {
      try {
        n._fezUse.destroy?.();
      } catch (e) {
        this.fezError('destroy', `Error in fez:use destroy: ${e.message}`, e);
      }
    }
    this._fezUseNodes = null;

    // Call user's onDestroy hook; a throw must not skip the release below
    try {
      this.onDestroy();
    } catch (e) {
      this.fezError('destroy', `Error in onDestroy: ${e.message}`, e);
    }
    this.onDestroy = () => {};

    // Drop parked :attr values and loop handlers
    this.fezGlobals.clear();

    // Release the window handle only if it still points here (a replacement may own it)
    const handle = this.class?.GLOBAL;
    if (handle && window[handle] === this) {
      delete window[handle];
    }
    Fez._.instances?.delete(this.UID);

    // Clean up root references
    if (this.root) {
      this.root.fez = undefined;
    }
    this.root = undefined;
  }

  /**
   * Add a cleanup callback for destroy. Returns a function that drops it, for
   * resources released early (a fired timeout, a disposed listener).
   */
  addOnDestroy(callback) {
    (this._onDestroyCallbacks ||= new Set()).add(callback);
    return () => this._onDestroyCallbacks?.delete(callback);
  }

  // ===========================================================================
  // RENDERING
  // ===========================================================================

  /**
   * Parse HTML and replace fez. references
   */
  fezParseHtml(text) {
    const base = this.fezHtmlRoot.replaceAll('"', '&quot;');
    text = text
      .replace(/\bon[a-z]+=(["'])([\s\S]*?)\1/gi, (attr) =>
        attr.replace(/\bfez\.(\w)/g, `${base}$1`),
      )
      .replace(/>[ \t]*\r?\n[ \t]*</g, '><');
    return text.trim();
  }

  /**
   * Schedule work on next animation frame (debounced by name)
   */
  fezNextTick(func, name) {
    // a hidden tab pauses requestAnimationFrame: render on a timer instead, so
    // state written in the background is painted and tick() still resolves
    const schedule = document.hidden ? (fn) => setTimeout(fn, 0) : window.requestAnimationFrame;
    if (name) {
      this._nextTicks ||= {};
      // cleared before the call: a throwing render must not block every later
      // one, and a refresh requested while it runs gets a frame of its own
      this._nextTicks[name] ||= schedule(() => {
        this._nextTicks[name] = null;
        try {
          func.call(this);
        } finally {
          if (name === 'fezRender') {
            this.fezFlushTicks();
          }
        }
      });
    } else {
      schedule(func.bind(this));
    }
  }

  /**
   * Resolves once the pending render has reached the DOM (right away when
   * nothing is pending): `this.state.open = true; await this.tick(); focus()`.
   */
  tick() {
    if (!this._nextTicks?.fezRender) {
      return Promise.resolve();
    }
    return new Promise((resolve) => (this._fezTickWaiters ||= []).push(resolve));
  }

  /**
   * Async work tied to dependencies: this.task('user', ([id], { signal }) =>
   * fetch(url(id), { signal }).then(r => r.json()), () => [this.props.id]).
   * The promise lands in this.state[key] for {#await state.user}. fn starts
   * (in a microtask) now and again whenever deps() (an array, compared with
   * Object.is) changes; a
   * rerun and destroy abort the previous signal. Returns { run, abort, complete }.
   * Without a key (this.task(fn, deps)) nothing lands in state: fn writes its
   * own results, checking signal.aborted after each await (latest run wins).
   */
  task(key, fn, deps) {
    if (typeof key === 'function') {
      [key, fn, deps] = [Symbol('task'), key, fn];
    }
    const tasks = (this._fezTasks ||= new Map());
    if (tasks.size === 0) {
      this.addOnDestroy(() => {
        tasks.forEach((t) => t.controller?.abort());
        tasks.clear();
      });
    }
    // same key again replaces the task
    tasks.get(key)?.controller?.abort();

    const t = { fn, deps, args: null, controller: null, promise: null };
    tasks.set(key, t);
    this._fezTaskRun(key, t, deps?.() || []);
    // after the first render, a render must read deps so their reads are tracked
    if (this._fezRendered && !this._isRendering) {
      this.fezScheduleRender();
    }
    // settles with the latest run: a rerun started while waiting is followed
    const complete = () => {
      const p = t.promise;
      return p.then(
        (value) => (t.promise === p ? value : complete()),
        (error) => {
          if (t.promise !== p) {
            return complete();
          }
          throw error;
        },
      );
    };
    return {
      run: () => (tasks.get(key) === t ? this._fezTaskRun(key, t, t.deps?.() || []) : t.promise),
      abort: () => t.controller?.abort(),
      get complete() {
        return complete();
      },
    };
  }

  _fezTaskRun(key, t, args) {
    t.controller?.abort();
    const controller = (t.controller = new AbortController());
    t.args = args;
    // fn starts in a microtask, never inside a render pass (where deps are
    // checked): its writes then schedule renders like any outside write, and
    // its reads are not taken for template reads. A run aborted before it
    // started never calls fn.
    const { signal } = controller;
    const promise = (t.promise = new Promise((resolve, reject) =>
      queueMicrotask(() => {
        if (signal.aborted) {
          reject(signal.reason);
          return;
        }
        try {
          resolve(t.fn(args, { signal }));
        } catch (error) {
          reject(error);
        }
      }),
    ));
    // a settled run is never aborted: its signal listeners would fire for nothing
    const settled = () => {
      if (t.controller === controller) {
        t.controller = null;
      }
    };
    // a failure is reported for the current run only, never a superseded or
    // aborted one, and for a keyed task only when the last render did not read
    // the key ({#await} reports those itself)
    const keyed = typeof key === 'string';
    promise.then(settled, (error) => {
      settled();
      if (controller.signal.aborted) {
        return;
      }
      if (!keyed || (!this._fezReadsAll && !this._fezReads?.has(key))) {
        const name = keyed ? `task "${key}"` : 'task';
        this.fezError('task', `${name} failed: ${error?.message || error}`, error);
      }
    });
    if (keyed) {
      this.state[key] = promise;
    }
    return promise;
  }

  // Rerun every task whose deps() changed; called inside the render pass so the
  // deps reads are tracked like template reads.
  fezCheckTasks() {
    this._fezTasks?.forEach((t, key) => {
      const args = t.deps?.() || [];
      const old = t.args;
      if (args.length !== old.length || args.some((v, i) => !Object.is(v, old[i]))) {
        this._fezTaskRun(key, t, args);
      }
    });
  }

  fezFlushTicks() {
    const waiters = this._fezTickWaiters;
    this._fezTickWaiters = null;
    waiters?.forEach((resolve) => resolve());
  }

  /**
   * Context for descendants, Svelte's setContext / getContext in one call:
   * this.context('theme', value) provides it here, this.context('theme') reads
   * it from the nearest component up the tree (this one included). Read it in
   * init(); it is not reactive - provide an object, or use globalState.
   */
  context(key, ...value) {
    if (value.length) {
      (this._fezContext ||= new Map()).set(key, value[0]);
      return value[0];
    }
    for (let node = this.root; node; node = node.parentElement) {
      if (node.fez?._fezContext?.has(key)) {
        return node.fez._fezContext.get(key);
      }
    }
    return undefined;
  }

  /**
   * Hand an error to the nearest ancestor component that defines onError(error,
   * component) - an error boundary. Returns true when one took it.
   */
  fezBubbleError(error) {
    for (let node = this.root?.parentElement; node; node = node.parentElement) {
      const boundary = node.fez;
      if (boundary && !boundary._destroyed && typeof boundary.onError === 'function') {
        try {
          boundary.onError(error, this);
          return true;
        } catch (e) {
          error = e; // a boundary that throws passes the error further up
        }
      }
    }
    return false;
  }

  /**
   * Re-render on the next frame. Same tick as state writes, so a refresh and a
   * write in one frame still produce a single render.
   */
  refresh() {
    this.fezScheduleRender();
  }

  // What Fez itself calls to re-render: a component may define its own
  // refresh() (a data reload), which must not replace the render.
  fezScheduleRender() {
    this.fezNextTick(this.fezRender, 'fezRender');
  }

  /**
   * Render the component template to DOM
   * Uses component-aware DOM differ with hash-based skip
   */
  fezRender(template) {
    // Check instance-level template first, then class-level
    template ||= this.fezHtmlFunc || this.class?.fezHtmlFunc;

    if (!template || !this.root) {
      return;
    }

    // <slot unwrap /> dissolves the slot wrapper on first render and the
    // children can never be re-inserted, so those components render once. Every
    // later request (props, globalState, a settled {#await}) lands here.
    if (this._fezStateDisabled && this._fezRendered) {
      return;
    }
    this._fezRendered = true;

    // A render is one silent scope: beforeRender, the template and afterRender
    // may write state without firing onStateChange or scheduling another
    // render. _isRendering only marks the window in which state reads are
    // collected (fezReactiveStore).
    this._isRendering = true;
    try {
      this.noChangeStateTrigger(() => this.fezRenderPass(template));
    } catch (error) {
      if (!this.fezBubbleError(error)) {
        throw error;
      }
    } finally {
      this._isRendering = false;
      // a render that did not commit leaves the slots its DOM still points at
      this.fezGlobals.abortRender();
    }
  }

  fezRenderPass(template) {
    // Every top-level state key this render reads is collected here; a later
    // write to a key that is not in the set schedules nothing (fezReactiveStore)
    this._fezReads = new Set();
    this._fezReadsAll = false;
    this._fezGlobalReads = new Set();
    this._fezGlobalReadsAll = false;

    this.beforeRender();
    this.fezCheckTasks();

    const newNode = this.class.createRootNode(this.root);

    this.fezGlobals.beginRender();

    let renderedTpl;
    if (Array.isArray(template)) {
      if (template[0] instanceof Node) {
        template.forEach((n) => newNode.appendChild(n));
      } else {
        renderedTpl = template.join('');
      }
    } else if (typeof template === 'string') {
      const name = this.root?.tagName?.toLowerCase();
      renderedTpl = Fez._.createTemplate(template, { name })(this);
    } else if (typeof template === 'function') {
      renderedTpl = template(this);
    }

    // a template that threw (logged by the compiler) keeps the current DOM and
    // its committed slots (fezRender aborts the render)
    if (renderedTpl === null) {
      const error = this._fezTemplateError;
      this._fezTemplateError = null;
      this.fezBubbleError(error);
      return;
    }

    // Only a string render is remembered. Empty output or nodes clear it, so
    // the next string render morphs even when it equals the one before them
    // (an {#if} closed and opened on the same content).
    let html = null;
    if (renderedTpl) {
      if (renderedTpl instanceof DocumentFragment || renderedTpl instanceof Node) {
        newNode.appendChild(renderedTpl);
      } else {
        html = this.fezParseHtml(renderedTpl);

        // Hash-skip: identical template output means nothing to morph, unless
        // a :attr slot now holds a different object - the HTML only carries
        // the slot key, so preserved children need the morph to receive the
        // new props and re-render. The previous string is kept and compared
        // directly: a changed render stops at its first different character,
        // an unchanged one costs no more than hashing it would.
        if (html === this._fezHtml && !this.fezGlobals.valuesChanged) {
          this.fezGlobals.commitRender();
          this.afterRender();
          return;
        }

        newNode.innerHTML = html;
        this.fezPromoteInternalKeys(newNode);
      }
    }
    this._fezHtml = html;

    this.fezKeepNode(newNode);

    const inputValues = this.fezSaveInputValues();
    // fez-animate: where were the kept nodes before the morph moved them
    const flip = measureFlip(this._fezFlipNodes);

    // Children the morph mounts or refreshes run their own code, which may write
    // this component's state (a publish, a callback prop). Those writes are not
    // part of this render: they fire and schedule like any outside write.
    const silent = this._fezSilent;
    this._fezSilent = 0;
    this._isRendering = false;
    try {
      Fez.nodeMorph(this.root, newNode);
    } finally {
      this._fezSilent = silent;
      this._isRendering = true;
    }

    this.fezRestoreInputValues(inputValues);
    this.fezRenderPostProcess();
    playFlip(flip);
    this.fezGlobals.commitRender();
    this.afterRender();
  }

  /**
   * Inputs this component rendered itself. A child component's inputs are left
   * to the child: its refs share names across instances (every ui-input's ref is
   * `input`), so saving them here would copy one child's value into the others,
   * and restoring would undo the value the child just took from new props.
   */
  fezOwnInputs() {
    const inputs = [];
    const walk = (parent) => {
      for (const node of parent.children) {
        if (node.fez) {
          continue;
        }
        if (node.tagName === 'INPUT' || node.tagName === 'TEXTAREA' || node.tagName === 'SELECT') {
          inputs.push(node);
        } else {
          walk(node);
        }
      }
    };
    walk(this.root);
    return inputs;
  }

  /**
   * Values typed into fez-this / fez-bind inputs survive the morph: the
   * differ syncs the template's value attribute, which would wipe them.
   * The template's own value (defaultValue / defaultChecked) is saved too:
   * when a render changes it, the template wins and nothing is restored -
   * otherwise a `value={state.value}` input could never leave its first value.
   */
  fezSaveInputValues() {
    const saved = new Map();
    // only fez:this and fez:bind mark inputs for preservation
    const directives = this.class.fezDirectives;
    if (directives && !directives.has('fez-this') && !directives.has('fez-bind')) {
      return saved;
    }
    for (const el of this.fezOwnInputs()) {
      // a file input keeps its files across the morph and cannot be assigned
      // by id first: one fez:this name repeats on every row of a loop
      if (el._fezThisName && el.type !== 'file') {
        saved.set(el.id || el._fezThisName, {
          value: el.value,
          checked: el.checked,
          defaultValue: el.defaultValue,
          defaultChecked: el.defaultChecked,
        });
      }
    }
    return saved;
  }

  fezRestoreInputValues(saved) {
    if (!saved.size) {
      return;
    }
    for (const el of this.fezOwnInputs()) {
      const entry = el._fezThisName && saved.get(el.id || el._fezThisName);
      if (!entry) {
        continue;
      }
      if (el.defaultValue === entry.defaultValue) {
        el.value = entry.value;
      }
      if (el.defaultChecked === entry.defaultChecked) {
        el.checked = entry.checked;
      }
    }
  }

  fezRunAction(value, n) {
    // fez:use={fn} in a precompiled template: @<uid>:<handler slot>
    const slot = value.match(/^@(\d+):(\d+)$/);
    if (slot) {
      return Fez._.instances.get(Number(slot[1]))?.fezGlobals.handler(Number(slot[2]))?.(n);
    }
    if (value.includes('=>')) {
      return Fez.getFunction(value)(n);
    }
    if (value.includes('.')) {
      return Fez.getFunction(value).bind(n)();
    }
    const target = this[value];
    if (typeof target === 'function') {
      return target(n);
    }
    this.fezError('fez-use', `"${value}" is not a function`);
  }

  /**
   * Post-render processing for fez-* attributes
   */
  fezRenderPostProcess() {
    // A live slot holds the parent's markup: its fez:this refs, actions and
    // classes are the parent's, which takes them in its own post-process.
    const liveSlot = this.class.fezSlotLive ? this.fezOwnSlot() : null;
    // a precompiled template lists the directives it can produce: the scans
    // for the others are skipped (null: scan for all)
    const directives = this.class.fezDirectives;
    const fetchAttr = (name, func) => {
      if (directives && !directives.has(name)) {
        return;
      }
      this.root.querySelectorAll(`*[${name}]`).forEach((n) => {
        if (liveSlot?.contains(n)) {
          return;
        }
        const value = n.getAttribute(name);
        n.removeAttribute(name);
        if (value) {
          func.bind(this)(value, n);
        }
      });
    };

    // fez-on="<uid> click:<slot> ...": handlers of a precompiled template (see
    // rewritePrecompiledHandlers in lib/template-compiler.js). The attribute
    // stays, the differ keeps it current, and one listener per node and event
    // looks the handler up when the event fires.
    if (!directives || directives.has('fez-on')) {
      this.root.querySelectorAll('[fez-on]').forEach(bindFezOn);
    }

    // fez-this="button" -> this.state.button = node. Written to the raw object:
    // a ref is re-assigned on every render and must not fire onStateChange or
    // schedule anything. Read it as this.state.button (nodes are never proxied).
    fetchAttr('fez-this', (value, n) => {
      setPath(this._stateRaw, value, n);
      // Mark element for value preservation on re-render
      n._fezThisName = value;
    });

    // fez-use="action": runs once per node (the differ re-syncs the attribute
    // every render). The action may return a cleanup function or
    // { update(node), destroy() }: update runs on later renders, destroy when
    // the node leaves or the component is destroyed.
    fetchAttr('fez-use', (value, n) => {
      if (n._fezUse) {
        n._fezUse.update?.(n);
        return;
      }
      const result = this.fezRunAction(value, n);
      n._fezUse = typeof result === 'function' ? { destroy: result } : result || {};
      (this._fezUseNodes ||= new Set()).add(n);
    });
    for (const n of this._fezUseNodes || []) {
      if (!this.root.contains(n)) {
        this._fezUseNodes.delete(n);
        n._fezUse.destroy?.();
      }
    }

    // fez-class="dialog animate" -> add class after init for animation
    fetchAttr('fez-class', (value, n) => {
      const classes = value.split(/\s+/);
      const lastClass = classes.pop();
      classes.forEach((c) => n.classList.add(c));
      if (lastClass) {
        setTimeout(() => {
          n.classList.add(lastClass);
        }, 1);
      }
    });

    // fez-animate="height|width|size" -> animate the box when content changes
    // fez-animate="flip, duration=300" -> FLIP when the differ moves the node
    // (list reorder); "flip, height" does both. Flip nodes are rebuilt every
    // render - the attribute is re-synced from the template - so removed items
    // drop out of the list on their own.
    this._fezFlipNodes = [];
    fetchAttr('fez-animate', (value, n) => {
      const spec = parseTransition(value);
      if (animateSize(n, spec)) {
        return;
      }
      for (const axis of ['height', 'width', 'size']) {
        if (spec.params[axis] === true) {
          animateSize(n, { name: axis, params: spec.params });
        }
      }
      n._fezAnimate = spec;
      this._fezFlipNodes.push(n);
    });

    // fez-transition="fade" -> shorthand for fez-in + fez-out with the same
    // spec. Runs before the explicit handlers so their attributes are still on
    // the node: an explicit fez-in / fez-out wins for its direction.
    fetchAttr('fez-transition', (value, n) => {
      const spec = parseTransition(value);
      if (!n.hasAttribute('fez-out')) {
        n._fezOut = spec;
      }
      if (n.hasAttribute('fez-in') || n._fezIn) {
        return;
      }
      n._fezIn = true;
      runTransition(n, spec, 'in');
    });

    // fez-in="fade, duration=200" -> intro once, when the node first appears.
    // The morph re-syncs the attribute from the template on every render, so
    // a kept node sees it again - the flag stops a second intro.
    fetchAttr('fez-in', (value, n) => {
      if (n._fezIn) {
        return;
      }
      n._fezIn = true;
      runTransition(n, parseTransition(value), 'in');
    });

    // fez-out="fade" -> remembered on the node; the morph's removeNode hook
    // plays it before detaching (see lib/fez-morph.js)
    fetchAttr('fez-out', (value, n) => {
      n._fezOut = parseTransition(value);
    });

    // fez-bind="state.inputNode" -> two-way binding
    fetchAttr('fez-bind', (text, n) => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(n.nodeName)) {
        const value = getPath(this, text);
        const type = n.type.toLowerCase();
        const isCb = type === 'checkbox';
        const isRadio = type === 'radio';
        // one listener per node; it writes to the path of the latest render
        if (n._fezBind === undefined) {
          // "input" covers typing, paste, autofill and slider drags alike;
          // select, checkbox and radio have no meaningful intermediate state
          const eventName = n.nodeName === 'SELECT' || isCb || isRadio ? 'change' : 'input';
          n.addEventListener(eventName, () =>
            setPath(this, n._fezBind, isCb ? n.checked : n.value),
          );
        }
        n._fezBind = text;
        setNodeValue(n, value);
        // Mark element for value preservation on re-render; radios of one
        // group share the binding, so each keeps its own entry
        n._fezThisName = isRadio ? `${text}=${n.value}` : text;
      } else {
        this.fezError(
          'fez-bind',
          `Can't bind "${text}" to ${n.nodeName} (needs INPUT, SELECT or TEXTAREA)`,
        );
      }
    });

    // A quoted value (disabled="{state.busy}") arrives as text: "false" turns the attribute off
    if (directives && !directives.has('boolean')) {
      return;
    }
    this.root.querySelectorAll(BOOLEAN_ATTR_SELECTOR).forEach((n) => {
      for (const attr of BOOLEAN_ATTRS) {
        if (!n.hasAttribute(attr)) {
          continue;
        }
        const value = n.getAttribute(attr);
        if (['false', 'null', 'undefined'].includes(value)) {
          n.removeAttribute(attr);
          n[attr] = false;
        } else {
          n.setAttribute(attr, attr);
        }
      }
    });
  }

  /**
   * Move compiler-generated key markers off the DOM attribute surface.
   */
  fezPromoteInternalKeys(node) {
    node.querySelectorAll?.('[fez-key]').forEach((el) => {
      el._fezKey = el.getAttribute('fez-key');
      el.removeAttribute('fez-key');
    });
  }

  /**
   * Handle slot initialization on first render.
   * Moves captured children from _fezSlotNodes into the .fez-slot container.
   * fez-keep matching is handled natively by the differ (morph.js).
   */
  fezKeepNode(newNode) {
    if (this._fezSlotInitialized) {
      return;
    }
    if (!this._fezSlotNodes) {
      return;
    }

    const newSlot = newNode.querySelector('.fez-slot');
    if (newSlot) {
      this._fezSlotInitialized = true;
      this._fezSlotNodes.forEach((child) => {
        newSlot.appendChild(child);
      });

      if (newSlot.hasAttribute('unwrap')) {
        const parent = newSlot.parentNode;
        while (newSlot.firstChild) {
          parent.insertBefore(newSlot.firstChild, newSlot);
        }
        newSlot.remove();
      }
    }
  }

  /**
   * The .fez-slot this component's template rendered itself, not one of a
   * child component. A slot placed inside another component's slot is that
   * component's content, so it is not found here (a live slot, see lib/fez-morph.js).
   */
  fezOwnSlot() {
    return (
      [...(this.root?.querySelectorAll('.fez-slot') || [])].find(
        (el) => el.parentElement?.closest('.fez') === this.root,
      ) || null
    );
  }

  // ===========================================================================
  // REACTIVE STATE
  // ===========================================================================

  /**
   * Register component: setup state and bind methods. CSS is registered once
   * per class in connect().
   */
  fezRegister() {
    // <slot unwrap /> dissolves the slot wrapper on first render and the
    // children can never be re-inserted, so those components render once.
    // State still works for everything the template does not read.
    if (this.class.fezSlotUnwrap) {
      this._fezStateDisabled = true;
    }
    // _stateRaw is the object behind the store - writes that must not fire
    // onStateChange or schedule a render (prop seeding, fez:this) go straight to it
    this._stateRaw = {};
    this.state = this.fezReactiveStore(this._stateRaw);
    this.globalState = Fez.state.createProxy(this);
    this.fezRegisterBindMethods();
  }

  /**
   * Bind all instance methods to this, own and inherited (refresh, find, ...),
   * so this.method can be handed out as a callback. The names are collected
   * once per class.
   */
  fezRegisterBindMethods() {
    for (const name of methodsOf(Object.getPrototypeOf(this))) {
      this[name] = this[name].bind(this);
    }
  }

  /**
   * Seed this.state from PROPS entries flagged `state`.
   * `state: true` uses the prop name, `state: 'other_key'` renames it.
   * Runs once before init(), so a component that owns a list can declare it
   * as a prop and mutate this.state from there - no copy line in init().
   */
  fezSeedProps() {
    const schema = this.class?.propsSchema?.();
    if (!schema) {
      return;
    }

    for (const [name, spec] of Object.entries(schema)) {
      if (!spec.state) {
        continue;
      }
      // _propsRaw, not this.props - a value read through the props proxy
      // would land in state still wrapped in the props store
      const raw = this._propsRaw?.[name];
      if (raw === undefined) {
        continue;
      }
      // Seed with a copy: state owns the value from here, and an in place
      // this.state.list.push() must not write through to props (or to the
      // object the parent passed in with :prop="...").
      // Straight into the raw object: seeding happens before init(), so
      // onStateChange must not fire on setup the component has not done yet.
      const key = typeof spec.state === 'string' ? spec.state : name;
      this._stateRaw[key] = FezBase.cloneShallow(raw);
    }
  }

  /**
   * Create a reactive store that triggers re-renders on changes
   */
  fezReactiveStore(obj, handler, options = {}) {
    obj ||= {};

    // Default handler (this.state): onStateChange fires for every write, but a
    // render is scheduled only when the last render read the written key. A key
    // no template reads (library instance, ref, counter) is free to write.
    // The proxy only calls the handler when the value actually changed.
    handler ||= (o, k, v, oldValue, rootKey) => {
      if (this._fezSilent) {
        return;
      }
      // A write made by the hook itself skips the hook (no recursion) but
      // still goes through the read check below - deriving a rendered key
      // from one the template never reads must paint.
      if (!this._fezInStateHook) {
        this._fezInStateHook = true;
        try {
          this.onStateChange(k, v, oldValue);
        } finally {
          this._fezInStateHook = false;
        }
      }
      if (!this._fezReadsAll && !this._fezReads?.has(rootKey)) {
        return;
      }
      // <slot unwrap /> renders once - a rendered key can never be updated
      if (this._fezStateDisabled) {
        console.error(
          `Fez: <${this.fezName}> uses <slot unwrap /> and renders once, state.${rootKey} is rendered and cannot change`,
        );
        return;
      }
      this.fezScheduleRender();
    };

    const fez = this;

    // Only plain objects and arrays are wrapped. Everything with internal
    // slots (Date, Map, Set, RegExp, Promise, class instances, DOM nodes)
    // breaks when its methods run with a Proxy as `this` - a Date prop would
    // throw on .getFullYear() the moment it was read through the store.
    function shouldProxy(obj) {
      if (typeof obj !== 'object' || obj === null) {
        return false;
      }
      if (obj.nodeType) {
        return false;
      }
      if (Array.isArray(obj)) {
        return true;
      }
      const proto = Object.getPrototypeOf(obj);
      return proto === Object.prototype || proto === null;
    }

    // `shallow` wraps only the object itself and hands nested values back raw
    // (this.props). Deep wrapping (this.state) makes nested writes reactive.
    // Props are values the parent owns and hands over whole, and they cross
    // component boundaries, so they keep plain identity instead.
    // A nested object gets one wrapper per root key (`wrappers`), so a value
    // read twice compares equal; a write bumps the store version of the written
    // object and of every object above it, which is how render slots and prop
    // refresh still see an in place change (lib/store-version.js). "Above" is
    // the path of the latest read (`node.parent`), so an item moved to another
    // list reports to the list it was last read from.
    // `rootKey` is the top-level key a nested proxy hangs off, so a nested
    // write (state.list.push) is reported against the key the template reads.
    // The top-level proxy (no rootKey) is also where render reads are tracked.
    const wrappers = new Map();

    function createReactive(obj, handler, rootKey, parent = null) {
      obj = unwrapStore(obj);
      if (!shouldProxy(obj)) {
        return obj;
      }
      const isRoot = rootKey === undefined;
      let byTarget;
      if (!isRoot) {
        byTarget = wrappers.get(rootKey);
        if (!byTarget) {
          wrappers.set(rootKey, (byTarget = new WeakMap()));
        }
        const hit = byTarget.get(obj);
        if (hit) {
          hit.node.parent = parent;
          return hit.proxy;
        }
      }
      const node = { target: obj, parent };
      const track = (property) => {
        if (isRoot && fez._isRendering && typeof property !== 'symbol') {
          fez._fezReads?.add(property);
        }
      };

      const changed = (target, property, value, currentValue) => {
        bumpStoreVersions(node);
        handler(target, property, value, currentValue, isRoot ? property : rootKey);
      };

      const proxy = new Proxy(obj, {
        set(target, property, value, receiver) {
          value = unwrapStoreValue(value);
          const currentValue = Reflect.get(target, property, receiver);

          if (currentValue !== value) {
            const result = Reflect.set(target, property, value, receiver);
            changed(target, property, value, currentValue);
            return result;
          }

          return true;
        },
        deleteProperty(target, property) {
          // delete state.x is a write to undefined as far as the template cares
          if (!Object.prototype.hasOwnProperty.call(target, property)) {
            return true;
          }
          const currentValue = target[property];
          const result = Reflect.deleteProperty(target, property);
          changed(target, property, undefined, currentValue);
          return result;
        },
        get(target, property, receiver) {
          track(property);
          const value = Reflect.get(target, property, receiver);
          if (!options.shallow && shouldProxy(value)) {
            return createReactive(value, handler, isRoot ? property : rootKey, node);
          }
          return value;
        },
        has(target, property) {
          track(property);
          return Reflect.has(target, property);
        },
        ownKeys(target) {
          // {@json state}, Object.keys(state), {...state}: every key counts as read
          if (isRoot && fez._isRendering) {
            fez._fezReadsAll = true;
          }
          return Reflect.ownKeys(target);
        },
      });
      storeTargets.set(proxy, obj);
      byTarget?.set(obj, { proxy, node });
      return proxy;
    }

    return createReactive(obj, handler);
  }

  // ===========================================================================
  // DOM HELPERS
  // ===========================================================================

  /**
   * Find element by selector
   */
  find(selector) {
    // root is cleared on destroy; a late timer/await calling find() gets null, not a TypeError
    return typeof selector === 'string'
      ? this.root
        ? this.root.querySelector(selector)
        : null
      : selector;
  }

  /**
   * Get or set node value (input/textarea/select or innerHTML)
   */
  val(selector, data) {
    const node = this.find(selector);
    if (!node) {
      return undefined;
    }
    if (typeof data !== 'undefined') {
      setNodeValue(node, data);
      return undefined;
    }
    return ['INPUT', 'TEXTAREA', 'SELECT'].includes(node.nodeName) ? node.value : node.innerHTML;
  }

  /**
   * Instance form data helper
   */
  formData(node) {
    return this.class.formData(node || this.root);
  }

  /**
   * Get or set root attribute
   */
  attr(name, value) {
    if (typeof value === 'undefined') {
      return this.root.getAttribute(name);
    } else {
      this.root.setAttribute(name, value);
      return value;
    }
  }

  /**
   * Inbound channel for outside code: Fez(el).setAttribute('count', 7).
   * Writes the wrapper attribute and feeds the value through the PROPS schema
   * into this.props; an entry flagged `state` also updates the linked state
   * key, so the component re-renders as it would for its own state write.
   * null removes the attribute and the prop falls back to its default.
   */
  setAttribute(name, value) {
    if (value === null || value === undefined) {
      this.root.removeAttribute(name);
    } else {
      this.root.setAttribute(name, value);
    }
    const cast = this.class.castProp(name, value ?? undefined, this.fezName);
    this.props[name] = cast;
    const spec = this.class.propsSchema?.()?.[name];
    if (spec?.state) {
      this.state[typeof spec.state === 'string' ? spec.state : name] = FezBase.cloneShallow(cast);
    }
    return cast;
  }

  childNodes(func) {
    let children = this._fezChildNodes || Array.from(this.root.children);
    if (func) {
      children = children.map(func);
    }
    return children;
  }

  childObjects() {
    return this.childNodes().map((node) => {
      const obj = { html: node.innerHTML, ROOT: node, NODE_NAME: node.nodeName.toLowerCase() };
      for (const attr of node.attributes) {
        obj[attr.name] = attr.value;
      }
      return obj;
    });
  }

  /**
   * Set CSS properties on root
   */
  setStyle(key, value) {
    if (key && typeof key === 'object') {
      Object.entries(key).forEach(([prop, val]) => {
        this.root.style.setProperty(prop, val);
      });
    } else {
      this.root.style.setProperty(key, value);
    }
  }

  /**
   * Copy props as attributes to root
   */
  copy() {
    for (const name of Array.from(arguments)) {
      let value = this.props[name];

      if (value !== undefined) {
        if (name === 'class') {
          const klass = this.root.getAttribute(name, value);
          if (klass) {
            value = [klass, value].join(' ');
          }
        }

        if (typeof value === 'string') {
          this.root.setAttribute(name, value);
        } else {
          this.root[name] = value;
        }
      }
    }
  }

  /**
   * Get or set root ID
   */
  rootId() {
    this.root.id ||= `fez_${this.UID}`;
    return this.root.id;
  }

  /**
   * Dissolve component into parent
   */
  dissolve(inNode) {
    if (inNode) {
      inNode.classList.add('fez');
      inNode.classList.add(`${this.fezName}-fez`);
      inNode.fez = this;
      if (this.attr('id')) {
        inNode.setAttribute('id', this.attr('id'));
      }
      this.root.replaceChildren(inNode);
    }

    const node = this.root;
    const parent = node.parentNode;
    // Prefer the node just inserted. childNodes() returns the pre-connect
    // slot snapshot (_fezChildNodes), which is empty for tags like <ui-ficon>
    // and would drop the icon while still removing the wrapper.
    const nodes = inNode ? [inNode] : this.childNodes();
    if (parent) {
      nodes
        .slice()
        .reverse()
        .forEach((el) => parent.insertBefore(el, node.nextSibling));
    }

    node.remove();
    this.root = inNode || undefined;

    return nodes;
  }

  // ===========================================================================
  // EVENTS
  // ===========================================================================

  /**
   * Gate for the `on<event>!="..."` strict-handler sugar, which the template
   * compiler expands to `fez.fezBang(event) && (body)`. Runs the body only when
   * the element itself is the event target (no child captured the event) and
   * swallows it with stopPropagation + preventDefault.
   */
  fezBang(e) {
    if (e.target !== e.currentTarget) {
      return false;
    }
    e.stopPropagation();
    e.preventDefault();
    return true;
  }

  /**
   * Add an event listener on any EventTarget with auto-cleanup.
   * Handler is bound to the component and only fires while it is connected.
   *
   *   this.on('resize', () => this.recompute())                  // window (event in WINDOW_EVENTS)
   *   this.on('pjax:render', () => this.refresh())               // document (default for unknown events)
   *   this.on(window, 'keydown', e => ...)                       // explicit target
   *   this.on(this.find('.x'), 'click', e => ..., { throttle: 100 })
   *
   * Returns a disposer for early unregister.
   */
  on(target, eventName, handler, opts) {
    if (typeof target === 'string') {
      [target, eventName, handler, opts] = [
        WINDOW_EVENTS.has(target) ? window : document,
        target,
        eventName,
        handler,
      ];
    }
    const call = handler.bind(this);
    const guarded = (e) => {
      if (this.isConnected) {
        call(e);
      }
    };
    const fn = opts?.throttle ? Fez.util.throttle(guarded, opts.throttle) : guarded;
    target.addEventListener(eventName, fn, opts);
    const dispose = () => {
      target.removeEventListener(eventName, fn, opts);
      forget();
    };
    const forget = this.addOnDestroy(dispose);
    return dispose;
  }

  /**
   * Call func(rect, el) now and whenever el resizes (ResizeObserver, throttled).
   * Window resize and scroll go through this.on('resize' | 'scroll', fn, { throttle }).
   */
  observeResize(el, func, delay = 200) {
    const throttledFunc = Fez.util.throttle(() => {
      if (this.isConnected) {
        func.call(this, el.getBoundingClientRect(), el);
      }
    }, delay);

    const observer = new ResizeObserver(throttledFunc);
    observer.observe(el);

    func.call(this, el.getBoundingClientRect(), el);

    this.addOnDestroy(() => {
      observer.disconnect();
    });
  }

  /**
   * Timeout with auto-cleanup
   */
  setTimeout(func, delay) {
    const timeoutID = setTimeout(() => {
      forget();
      if (this.isConnected) {
        func();
      }
    }, delay);

    const forget = this.addOnDestroy(() => clearTimeout(timeoutID));

    return timeoutID;
  }

  /**
   * Interval with auto-cleanup. A named interval replaces the running one
   * with the same name.
   */
  setInterval(func, tick, name) {
    if (typeof func === 'number') {
      [tick, func] = [func, tick];
    }

    this._setIntervalCache ||= {};
    if (name) {
      this._setIntervalCache[name]?.();
    }

    const intervalID = setInterval(() => {
      if (this.isConnected) {
        func();
      }
    }, tick);

    const stop = () => {
      clearInterval(intervalID);
      forget();
      if (this._setIntervalCache[name] === stop) {
        delete this._setIntervalCache[name];
      }
    };
    const forget = this.addOnDestroy(stop);
    if (name) {
      this._setIntervalCache[name] = stop;
    }

    return intervalID;
  }

  // ===========================================================================
  // PUB/SUB
  // ===========================================================================

  /**
   * Publish to parent components (bubbles up through DOM)
   * @param {string} channel - Event name
   * @param {...any} args - Arguments to pass
   * @returns {boolean} True if a parent handled the event
   */
  publish(channel, ...args) {
    return componentPublish(this, channel, ...args);
  }

  /**
   * Subscribe to a channel (auto-cleanup on destroy)
   * @param {string} channel - Event name
   * @param {Function} func - Handler function
   * @returns {Function} Unsubscribe function
   */
  subscribe(channel, func) {
    const unsubscribe = componentSubscribe(this, channel, func);
    this.addOnDestroy(unsubscribe);
    return unsubscribe;
  }

  // ===========================================================================
  // SLOTS
  // ===========================================================================

  /**
   * Copy child nodes natively to preserve bound events
   */
  fezSlot(source, target) {
    target ||= document.createElement('template');
    while (source.firstChild) {
      target.appendChild(source.firstChild);
    }
    return target;
  }
}
