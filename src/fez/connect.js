/**
 * Fez Component Registration & Connection
 *
 * This file handles:
 * - Registering components with customElements
 * - Transforming plain classes to FezBase subclasses
 * - Instantiating components when they appear in DOM
 *
 * Flow:
 * 1. connect(name, class) - registers custom element
 * 2. connectedCallback() - when element appears in DOM
 * 3. connectNode() - creates instance, renders, calls lifecycle
 */

import createTemplate, { slotTemplate } from './lib/template.js';
import { wrapRender } from './lib/template-compiler.js';
import closeCustomTags from './lib/close-custom-tags.js';
import FezBase from './instance.js';
import { $ } from './lib/dollar.js';
import { markSlotContent, slotOwner } from './lib/slot-owner.js';

// =============================================================================
// MAIN CONNECT FUNCTION
// =============================================================================

/**
 * Register a Fez component
 *
 * @param {string} name - Custom element name (must contain dash)
 * @param {Class} klass - Component class
 *
 * @example
 * Fez('ui-button', class {
 *   HTML = '<button><slot /></button>'
 *   CSS = 'button { color: blue; }'
 *   init() { console.log('created') }
 * })
 */
export default function connect(name, klass) {
  const Fez = globalThis.window?.Fez || globalThis.Fez;

  // Validate name
  if (!name.includes('-')) {
    console.error(`Fez: Invalid name "${name}". Must contain a dash.`);
    return;
  }

  // Transform to FezBase subclass
  klass = ensureFezBase(Fez, name, klass);

  // Process HTML template. The wrapper div is the morph anchor for slot
  // content, not legacy cruft. Slotted children are external light DOM
  // injected once - they never appear in the template output. fez-keep lets the
  // differ match the empty .fez-slot placeholder on each re-render and
  // preserve the captured children in place. Drop the wrapper (unwrap) and
  // there is nothing for the differ to match, so the content gets removed on
  // the next render - which is why unwrap disables this.state. unwrap exists
  // for layout transparency (flex/grid/ul/table), at the cost of reactivity;
  // the two modes are a trade, not redundancy. A slot is live by default: a
  // parent render morphs its new children into the kept slot (lib/fez-morph.js);
  // <slot rebuild /> and <slot unwrap /> rebuild the component instead.
  const precompiled = klass.FEZ_TEMPLATE;
  if (precompiled) {
    // the bundler plugin compiled the template into the module (no eval)
    klass.fezSlotUnwrap = precompiled.slotUnwrap;
    klass.fezSlotLive = precompiled.slotLive;
    klass.fezHtmlFunc = wrapRender((ctx) => precompiled.render.call(ctx), { name });
  } else if (klass.html) {
    const slot = slotTemplate(klass.html);
    klass.fezSlotUnwrap = slot.slotUnwrap;
    klass.fezSlotLive = slot.slotLive;
    klass.html = slot.html;
    // compiled on first render: a component that never mounts never evaluates
    // code (the CSP build cannot, see lib/evaluate.js)
    let render;
    klass.fezHtmlFunc = (ctx) =>
      (render ||= createTemplate(klass.html, { name, scope: klass.FEZ_SCOPE }))(ctx);
  }

  // Register CSS. Scoped block gets the component name so :fez resolves;
  // the global block is injected verbatim. Injection dedupes on the text, so
  // these stay the source CSS and re-registering is a no-op.
  if (klass.css) {
    Fez.css.global(klass.css, { name });
  }

  if (klass.cssGlobal) {
    Fez.css.global(klass.cssGlobal);
  }

  // Store class in index
  Fez.index.ensure(name).class = klass;

  // Register custom element
  if (!customElements.get(name)) {
    customElements.define(
      name,
      class extends HTMLElement {
        connectedCallback() {
          // the parser may still be inside this element: mounting now would move
          // only the children parsed so far and leave the rest in the detached tag
          if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => connectNode(name, this), {
              once: true,
            });
          } else {
            connectNode(name, this);
          }
        }
      },
    );
  }
}

// =============================================================================
// CLASS TRANSFORMATION
// =============================================================================

/**
 * Transform plain class to FezBase subclass
 * Maps uppercase config props (HTML, CSS, etc.)
 */
function ensureFezBase(Fez, name, klass) {
  // Already a FezBase subclass
  if (klass.prototype instanceof FezBase) {
    if (klass.html) {
      klass.html = closeCustomTags(klass.html);
    }
    if (klass.PROPS) {
      Fez.index.ensure(name).props = klass.PROPS;
    }
    return klass;
  }

  // Throwaway instance, read once for config fields (HTML, CSS, PROPS, ...)
  const instance = new klass();
  const userKlass = klass;

  // Each component runs the user class's field initializers on itself, so an
  // arrow field (`inc = () => this.state.n++`) binds to the live instance and an
  // object field (`cache = {}`) is not shared between instances.
  const newKlass = class extends FezBase {
    constructor() {
      super();
      const own = Reflect.construct(userKlass, [], new.target);
      for (const key of Object.keys(this)) {
        if (!Object.hasOwn(own, key)) {
          own[key] = this[key];
        }
      }
      return own;
    }
  };

  // descriptors, so getters and setters stay accessors
  for (const prop of Object.getOwnPropertyNames(klass.prototype)) {
    if (prop !== 'constructor') {
      Object.defineProperty(
        newKlass.prototype,
        prop,
        Object.getOwnPropertyDescriptor(klass.prototype, prop),
      );
    }
  }

  // Map config properties
  const configMap = {
    GLOBAL: 'GLOBAL',
    MOUNT: 'MOUNT',
    NAME: 'nodeName',
    PROPS: 'PROPS',
  };
  for (const [from, to] of Object.entries(configMap)) {
    // instance field (`PROPS = {...}`) or static (`static PROPS = {...}`) on a plain class
    const value = instance[from] || klass[from];
    if (value) {
      newKlass[to] = value;
    }
  }

  // CSS and CSS_GLOBAL: a field or a static (what compiled modules set), a
  // string or a function returning one
  const css = instance.CSS || klass.CSS;
  if (css) {
    newKlass.css = typeof css === 'function' ? css() : css;
  }

  const cssGlobal = instance.CSS_GLOBAL || klass.CSS_GLOBAL;
  if (cssGlobal) {
    newKlass.cssGlobal = typeof cssGlobal === 'function' ? cssGlobal() : cssGlobal;
  }

  if (klass.FEZ_TEMPLATE) {
    newKlass.FEZ_TEMPLATE = klass.FEZ_TEMPLATE;
  }
  // a runtime-compiled script's scope for its template (compile.js)
  if (klass.FEZ_SCOPE) {
    newKlass.FEZ_SCOPE = klass.FEZ_SCOPE;
  }

  // Handle HTML (can be string or function)
  if (instance.HTML) {
    const html = typeof instance.HTML === 'function' ? instance.HTML() : instance.HTML;
    newKlass.html = closeCustomTags(html);
  }

  // Handle META (generic metadata object)
  if (instance.META) {
    newKlass.META = instance.META;
    Fez.index.ensure(name).meta = instance.META;
  }

  // Expose PROPS schema on the index for introspection (docs, inspect, tooling)
  if (newKlass.PROPS) {
    Fez.index.ensure(name).props = newKlass.PROPS;
  }

  // GLOBAL only names the instance (window[name]); MOUNT is the singleton body-append
  if (newKlass.GLOBAL && typeof newKlass.GLOBAL !== 'string') {
    Fez.onError(
      'compile',
      `<${name}>: GLOBAL must be a window name string, use MOUNT = true to auto-mount`,
    );
    delete newKlass.GLOBAL;
  }

  // Skip when the page already placed the tag, so a mount is idempotent
  if (newKlass.MOUNT) {
    Fez.util.onReady(() => {
      if (!document.querySelector(`${name}, .${name}-fez`)) {
        document.body.appendChild(document.createElement(name));
      }
    });
  }

  Fez._.consoleLog(`${name} compiled`);
  return newKlass;
}

// =============================================================================
// NODE CONNECTION (Instantiation)
// =============================================================================

/**
 * Initialize component instance from DOM node
 */
function connectNode(name, node) {
  if (!node.isConnected) {
    return;
  }
  if (node.classList?.contains('fez')) {
    return;
  }
  if (!node.parentNode) {
    console.warn(`Fez: ${name} has no parent, skipping`);
    return;
  }

  // A component that is still mounting holds back the children it moves in
  // (server-rendered slot content) until its init() ran, so the context it
  // provides there reaches them
  const host = node.parentElement.closest('.fez');
  if (host?._fezPendingChildren) {
    host._fezPendingChildren.push([name, node]);
    return;
  }

  const klass = Fez.index[name]?.class;
  const newNode = klass.createRootNode(node);
  newNode.classList.add('fez', `${name}-fez`);
  // read while the tag still sits where its owner rendered it
  const owner = slotOwner(node);

  // Replace custom element with component node
  node.parentNode.replaceChild(newNode, node);

  // Create instance
  const fez = new klass();
  fez.UID = ++Fez._.instanceCount;
  Fez._.instances.set(fez.UID, fez);

  fez.oldRoot = node;
  fez.fezName = name;
  fez.root = newNode;
  fez.props = klass.getProps(node, newNode);
  fez.class = klass;

  // Source snapshot for unkeyed identity matching in the differ. The live DOM
  // is rendered output and never resembles the source again, so this is the
  // only record of what this component was created from (tag + attrs + content).
  newNode._fezSignature = node.outerHTML;

  // Move children (slot content); custom tags among them connect while they
  // move, and wait in _fezPendingChildren
  newNode._fezPendingChildren = [];
  fez.fezSlot(node, newNode);
  markSlotContent(newNode, owner);

  newNode.fez = fez;

  // Global component reference. Last connected wins: the differ connects the
  // replacement before the old instance is destroyed, so `||=` would keep a dead one.
  if (klass.GLOBAL) {
    window[klass.GLOBAL] = fez;
  }

  fez.$root = $(newNode);

  if (fez.props.id) {
    newNode.setAttribute('id', fez.props.id);
  }

  // Identity attributes the differ matches on: `key` from the compiler or the
  // user, `fez-key` as the explicit opt-in for server-rendered HTML (a matched
  // component is preserved and gets a props refresh instead of destroy +
  // recreate, even when attrs or content changed), `fez-keep` for plain
  // preservation. `fez-on` are the parent's precompiled handlers on this tag,
  // `fez-slot` marks it as slot content of its owner (lib/slot-owner.js).
  for (const attr of ['key', 'fez-key', 'fez-keep', 'fez-on', 'fez-slot']) {
    const value = node.getAttribute(attr);
    if (value) {
      newNode.setAttribute(attr, value);
    }
  }
  if (node._fezKey !== undefined) {
    newNode._fezKey = node._fezKey;
  }

  // === LIFECYCLE ===

  fez.fezRegister();

  // A throw anywhere in mount leaves no half-built instance behind: it is
  // reported and destroyed, so timers and subscriptions made so far are released
  try {
    fez.fezInit();

    // children mount once init() provided its context, before the slot snapshot
    const pending = newNode._fezPendingChildren;
    delete newNode._fezPendingChildren;
    pending.forEach(([childName, child]) => connectNode(childName, child));

    // Capture children before rendering replaces them
    if (fez.root.childNodes.length) {
      fez._fezSlotNodes = Array.from(fez.root.childNodes);
      fez._fezChildNodes = fez._fezSlotNodes.filter((n) => n.nodeType === 1);
    }

    fez.fezRender();
    // onMount may return a cleanup, run on destroy
    const cleanup = fez.onMount(fez.props);
    if (typeof cleanup === 'function') {
      fez.addOnDestroy(cleanup);
    }
    if (fez.GLOBAL_STATE) {
      const entries = Object.entries(fez.GLOBAL_STATE);
      fez.addOnDestroy(() => {
        for (const [key] of entries) {
          Fez.state.delete(key);
        }
      });
      for (const [key, value] of entries) {
        Fez.state.set(key, typeof value === 'function' ? value.call(fez) : value);
      }
    }
    // every prop counts as changed at mount, so a component can load from onRefresh alone
    fez.onRefresh(fez.props, { ...fez._propsRaw });
  } catch (error) {
    // an ancestor onError(error, component) boundary takes it before the global report
    if (!fez.fezBubbleError(error)) {
      fez.fezError('mount', `failed to mount: ${error.message}`, error);
    }
    // a failed init leaves its children unmounted, never held for good
    delete newNode._fezPendingChildren;
    fez.fezOnDestroy();
    return;
  }

  // Form submit handling: delegated, so a form rendered later (inside {#if})
  // or replaced by the morph still submits here. A child component's own form
  // is left to the child.
  if (fez.onSubmit) {
    fez.on(fez.root, 'submit', (e) => {
      if (e.target.closest('.fez') !== fez.root) {
        return;
      }
      e.preventDefault();
      fez.onSubmit(fez.formData(e.target));
    });
  }
}
