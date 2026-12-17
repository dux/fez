// v: 4.3.5 | AGENTS: https://raw.githubusercontent.com/dux/fez/refs/heads/main/AGENTS.md
import {
  fez_core_default,
  root_default
} from "./chunk-SDEAE7MF.js";
import "./chunk-GJKNTAIC.js";

// src/fez/lib/url.js
var MARK = Symbol.for("fez.url");
var SHORTCUTS = [
  "proto",
  "host",
  "port",
  "path",
  "pqs",
  "qs",
  "hpath",
  "hqs",
  "anchor",
  "href",
  "push",
  "replace"
];
var hasLocation = () => typeof location !== "undefined";
var currentHref = () => hasLocation() ? location.href : "http://localhost/";
var blank = (value) => value == null || value === false || value === "";
var safeDecode = (value) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};
var encodeQuery = (value) => encodeURIComponent(String(value)).replace(
  /%(3A|2F|2C|40|5B|5D|24|21|27|28|29|2A|3B)/gi,
  (m) => decodeURIComponent(m)
);
var encodeNoSlash = (v) => encodeQuery(v).replace(/\//g, "%2F");
var CODECS = {
  _qs: { decode: (v) => safeDecode(v.replace(/\+/g, " ")), encode: encodeQuery },
  _hqs: { decode: (v) => safeDecode(v.replace(/\+/g, " ")), encode: encodeNoSlash },
  _pqs: { decode: safeDecode, encode: encodeNoSlash }
};
var encodePath = (value) => String(value).replace(/[^A-Za-z0-9\-._~!$&'()*+,;=:@/%]/g, (c) => encodeURIComponent(c));
var parsePairs = (raw) => raw ? raw.split("&").filter(Boolean).map((pair) => {
  const at = pair.indexOf("=");
  return at === -1 ? [pair, null] : [pair.slice(0, at), pair.slice(at + 1)];
}) : [];
var joinPairs = (pairs, sep, glue) => pairs.map(([k, v]) => v === null ? k : `${k}${glue}${v}`).join(sep);
var splitPath = (pathname) => {
  const parts = pathname.split("/");
  const pairs = [];
  let seg;
  while (parts.length > 1 && (seg = parts[parts.length - 1]).includes(":") && seg[0] !== ":") {
    parts.pop();
    const at = seg.indexOf(":");
    pairs.unshift([seg.slice(0, at), seg.slice(at + 1)]);
  }
  return { path: parts.join("/") || "/", pairs };
};
var FezUrl = class {
  constructor(href) {
    const url = new URL(href == null ? currentHref() : String(href), currentHref());
    const { path, pairs } = splitPath(url.pathname);
    this._proto = url.protocol.slice(0, -1);
    this._host = url.hostname;
    this._port = url.port;
    this._path = path;
    this._pqs = pairs;
    this._qs = parsePairs(url.search.slice(1));
    this._hpath = "";
    this._hqs = [];
    this._anchor = "";
    this._parseFragment(url.hash.slice(1));
  }
  get [MARK]() {
    return true;
  }
  _parseFragment(raw) {
    const mark = raw.indexOf("?");
    const head = mark === -1 ? raw : raw.slice(0, mark);
    const query = mark === -1 ? "" : raw.slice(mark + 1);
    if (head.includes("/")) {
      this._hpath = head;
      this._hqs = parsePairs(query);
    } else if (head === "") {
      this._hqs = parsePairs(query);
    } else if (mark === -1 && head.includes("=")) {
      this._hqs = parsePairs(head);
    } else {
      this._anchor = raw;
    }
  }
  // one key/value list: read a key, read all as an object, write a key, write
  // an object, or clear the list with null
  _pairs(list, key, value, arity) {
    const { decode, encode } = CODECS[list];
    if (arity === 0) {
      const out = {};
      for (const [k, v] of this[list]) {
        const name2 = decode(k);
        if (!(name2 in out)) {
          out[name2] = v === null ? "" : decode(v);
        }
      }
      return out;
    }
    if (key === null) {
      this[list] = [];
      return this;
    }
    if (typeof key === "object") {
      for (const [k, v] of Object.entries(key)) {
        this._pairs(list, k, v, 2);
      }
      return this;
    }
    const name = String(key);
    const index = this[list].findIndex(([k]) => decode(k) === name);
    if (arity === 1) {
      if (index === -1) {
        return void 0;
      }
      const raw = this[list][index][1];
      return raw === null ? "" : decode(raw);
    }
    const rest = this[list].filter(([k]) => decode(k) !== name);
    if (!blank(value)) {
      rest.splice(index === -1 ? rest.length : index, 0, [encode(name), encode(value)]);
    }
    this[list] = rest;
    return this;
  }
  proto(value) {
    if (arguments.length === 0) {
      return this._proto;
    }
    this._proto = String(value).replace(/:\/*$/, "");
    return this;
  }
  host(value) {
    if (arguments.length === 0) {
      return this._host;
    }
    this._host = String(value);
    return this;
  }
  // '' for the protocol's default port
  port(value) {
    if (arguments.length === 0) {
      return this._port;
    }
    this._port = blank(value) ? "" : String(value);
    return this;
  }
  // the path without its /key:value params; trailing ones in a written path
  // are merged into pqs
  path(value) {
    if (arguments.length === 0) {
      return this._path;
    }
    const { path, pairs } = splitPath(
      encodePath(blank(value) ? "/" : value).replace(/^(?!\/)/, "/")
    );
    this._path = path;
    for (const [k, v] of pairs) {
      this._pairs("_pqs", safeDecode(k), safeDecode(v), 2);
    }
    return this;
  }
  // /key:value path params; writing one drops the same key from the query
  pqs(key, value) {
    if (key && typeof key === "object") {
      for (const [k, v] of Object.entries(key)) {
        this.pqs(k, v);
      }
      return this;
    }
    const result = this._pairs("_pqs", key, value, arguments.length);
    if (arguments.length === 2 && key !== null) {
      this._pairs("_qs", key, null, 2);
    }
    return result;
  }
  qs(key, value) {
    return this._pairs("_qs", key, value, arguments.length);
  }
  // the fragment route ('/some/hpath'), '' when the fragment is not a route.
  // A path without a '/' becomes '/path', so it parses back as a route.
  hpath(value) {
    if (arguments.length === 0) {
      return this._hpath;
    }
    this._hpath = blank(value) ? "" : encodePath(String(value).includes("/") ? value : `/${value}`);
    this._anchor = "";
    return this;
  }
  // the fragment query, on a route (#/path?a=1) or alone (#a=1)
  hqs(key, value) {
    const result = this._pairs("_hqs", key, value, arguments.length);
    if (result === this) {
      this._anchor = "";
    }
    return result;
  }
  // a plain #anchor; writing one drops the hash route and its query
  anchor(value) {
    if (arguments.length === 0) {
      return this._anchor;
    }
    this._anchor = blank(value) ? "" : String(value).replace(/^#/, "");
    this._hpath = "";
    this._hqs = [];
    return this;
  }
  _origin() {
    return `${this._proto}://${this._host}${this._port ? `:${this._port}` : ""}`;
  }
  _relative() {
    const path = this._pqs.length ? `${this._path.replace(/\/$/, "")}/${joinPairs(this._pqs, "/", ":")}` : this._path;
    const qs = this._qs.length ? `?${joinPairs(this._qs, "&", "=")}` : "";
    const hqs = joinPairs(this._hqs, "&", "=");
    let fragment = "";
    if (this._hpath) {
      fragment = `#${this._hpath}${hqs ? `?${hqs}` : ""}`;
    } else if (hqs) {
      fragment = `#${hqs}`;
    } else if (this._anchor) {
      fragment = `#${this._anchor}`;
    }
    return path + qs + fragment;
  }
  // always absolute
  href() {
    return this._origin() + this._relative();
  }
  // relative on the page's own origin, absolute elsewhere
  toString() {
    const same = !hasLocation() || this._origin() === location.origin;
    return same ? this._relative() : this.href();
  }
  // Write to history without fetching. Goes through the page's primary
  // Fez.pjax (window.Fez), so its Back/Forward bookkeeping stays right even
  // when this copy of fez was inlined into a second bundle.
  push() {
    const pjax = window.Fez?.pjax;
    pjax ? pjax.push(this.toString()) : window.history.pushState({}, "", this.toString());
  }
  replace() {
    const pjax = window.Fez?.pjax;
    pjax ? pjax.replace(this.toString()) : window.history.replaceState({}, "", this.toString());
  }
};
var isFezUrl = (value) => !!value?.[MARK];
function attachUrl(Fez) {
  const url = (href) => new FezUrl(href);
  for (const name of SHORTCUTS) {
    url[name] = (...args) => new FezUrl()[name](...args);
  }
  Fez.url = url;
}

// src/fez/pjax/onclick.js
function createOnClick(Pjax) {
  const PjaxOnClick = {
    main(event) {
      if (event.defaultPrevented) {
        return;
      }
      const node = event.target.closest(
        '*[href]:not([href=""]), *[pjax-refresh]:not([pjax-refresh=""])'
      );
      if (!node) {
        return;
      }
      const href = node.getAttribute("href");
      if (node.tagName === "A" && href?.startsWith("#") && !node.hasAttribute("pjax-target") && !node.hasAttribute("pjax-refresh") && !node.hasAttribute("pjax-confirm")) {
        return;
      }
      const newTab = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button > 0;
      if (newTab && node.tagName === "A" && href) {
        return;
      }
      event.stopPropagation();
      event.preventDefault();
      const ctx = { node, newTab };
      const proceed = () => PjaxOnClick.execute(ctx);
      const confirmMsg = node.getAttribute("pjax-confirm");
      if (confirmMsg) {
        const result = Pjax.confirm(confirmMsg, node);
        if (result && typeof result.then === "function") {
          result.then((ok) => {
            if (ok) {
              proceed();
            }
          }).catch((err) => Pjax.error(`confirm rejected: ${err}`));
          return;
        }
        if (!result) {
          return;
        }
      }
      proceed();
    },
    execute(ctx) {
      const node = ctx.node;
      const href = node.getAttribute("href");
      if (/^\s*javascript:/i.test(href || "")) {
        console.warn(`fez pjax: javascript: links are not run (${href.slice(0, 40)})`);
        return;
      }
      const history = node.hasAttribute("pjax-replace") ? "replace" : void 0;
      const target = node.getAttribute("target");
      if (ctx.newTab && href) {
        return window.open(href);
      }
      const pjaxRefresh = node.getAttribute("pjax-refresh");
      if (pjaxRefresh) {
        const targetNode = document.querySelector(pjaxRefresh);
        if (!targetNode) {
          Pjax.error(`pjax-refresh selector did not match: ${pjaxRefresh}`);
          return;
        }
        Pjax.refresh(pjaxRefresh);
        return;
      }
      const pjaxTarget = node.getAttribute("pjax-target");
      if (pjaxTarget) {
        const targetNode = document.querySelector(pjaxTarget);
        if (!targetNode) {
          Pjax.error(`pjax-target selector did not match: ${pjaxTarget}`);
          return;
        }
        Pjax.load(href, { target: targetNode, history });
        return;
      }
      if (!href) {
        return;
      }
      if (href.startsWith("#")) {
        return PjaxOnClick.leave(href);
      }
      const noPjaxSel = Pjax.config.no_pjax_class.map((cls) => `.${cls}`).join(", ");
      if (noPjaxSel && node.closest(noPjaxSel)) {
        return PjaxOnClick.leave(href, target);
      }
      if (/^\w+:/.test(href) || href.startsWith("//") || target) {
        return PjaxOnClick.leave(href, target);
      }
      Pjax.load(href, { source: node, history });
      return false;
    },
    // Leave the SPA. Open a new window only when the link declares a `target`;
    // otherwise navigate the current tab. Kept as a seam so tests can stub it -
    // DOM test environments forbid assigning window.location.
    leave(href, target) {
      if (target) {
        window.open(href, target);
      } else {
        window.location.href = href;
      }
    }
  };
  return PjaxOnClick;
}

// src/fez/pjax/scripts.js
var isInlineJs = (script) => {
  if (script.getAttribute("src") || script.getAttribute("fez")) {
    return false;
  }
  return (script.getAttribute("type") || "javascript").includes("javascript");
};
function responseNonce(header) {
  return header?.match(/script-src[^;]*'nonce-([^']+)'/)?.[1] || "";
}
var allowed = (script, nonce) => !root_default.nonce() || !!nonce && (script.nonce || script.getAttribute("nonce")) === nonce;
var execute = (script, nonce) => {
  if (!allowed(script, nonce)) {
    console.warn("fez pjax: skipped an inline script without the response CSP nonce");
    return;
  }
  const code = script.textContent;
  if (script.hasAttribute("pjax-delay")) {
    requestAnimationFrame(() => root_default._.runScript(code));
  } else {
    root_default._.runScript(code);
  }
};
function runScripts(node, nonce) {
  for (const script of Array.from(node.getElementsByTagName("script"))) {
    if (isInlineJs(script)) {
      execute(script, nonce);
      script.remove();
    }
  }
  return node;
}
function runHeadScripts(root, pjaxBody, onError, nonce) {
  const outside = (node) => !pjaxBody?.contains(node);
  for (const node of Array.from(root.querySelectorAll("template[fez], xmp[fez], script[fez]"))) {
    if (!outside(node)) {
      continue;
    }
    try {
      root_default.compile(node);
    } catch (err) {
      onError(`Head component failed: ${err?.message || err}`);
    }
  }
  for (const script of Array.from(root.getElementsByTagName("script"))) {
    if (outside(script) && isInlineJs(script)) {
      execute(script, nonce);
    }
  }
}

// src/fez/pjax/pjax.js
function createPjax() {
  class Pjax {
    static config = {
      is_silent: typeof location === "undefined" ? true : !location.port || parseInt(location.port) < 1e3,
      no_scroll_selector: [".no-scroll"],
      paths_to_skip: [],
      no_pjax_class: ["no-pjax", "direct"],
      no_ajax_class: ["ajax-skip", "skip-ajax", "no-ajax", "top"],
      ajax_selector: ".ajax",
      timeout: 1e4,
      history_max: 20
    };
    // full-swap responses by path, restored on Back/Forward without a fetch
    static historyData = {};
    // in-flight AbortController per swap key ('full', or the target / region id)
    static requests = /* @__PURE__ */ new Map();
    static LOAD_OPTIONS = ["target", "source", "form", "history", "scroll"];
    // --- public class methods ---
    // Bind all document/window level handlers. Called by boot.js once the page
    // is known to have a pjax container; call it manually if the container is
    // injected after DOMContentLoaded.
    static start() {
      if (Pjax._booted) {
        return;
      }
      Pjax._booted = true;
      Pjax._historyPath = Pjax.path();
      setTimeout(() => Pjax.sendGlobalEvent(), 0);
      Pjax.onDocumentClick();
      window.addEventListener("popstate", () => Pjax.onPopState());
      document.body.addEventListener("submit", (e) => {
        const form = e.target;
        const pjaxAttr = form.getAttribute("data-pjax");
        if (pjaxAttr) {
          e.preventDefault();
          const target = pjaxAttr === "true" ? void 0 : pjaxAttr;
          Pjax.load(form.getAttribute("action"), { form, target });
        }
      });
    }
    // Back/Forward: restore a cached full-swap page without a fetch, or load it
    static onPopState() {
      const path = Pjax.path();
      const previousPath = Pjax._historyPath;
      Pjax._historyPath = path;
      if (path === previousPath) {
        return;
      }
      window.requestAnimationFrame(() => {
        const entry = Pjax.historyData[path];
        if (entry) {
          Pjax.console(`from history: ${path}`);
          Pjax._abort("full");
          const root = document.createElement("div");
          root.innerHTML = entry.html;
          Promise.resolve(Pjax.setPageBody(root, path, entry.nonce)).then((applied) => {
            if (!applied) {
              return;
            }
            if (entry.scrollY) {
              window.scrollTo(0, entry.scrollY);
            }
            Pjax._dispatchRender({
              from: previousPath,
              to: path,
              status: 200,
              error: null,
              duration: 0,
              mode: "full",
              opts: { history: false }
            });
          }, Pjax.error);
        } else {
          Pjax.load(path, { history: false });
        }
      });
    }
    static onDocumentClick() {
      if (!Pjax._clickBound) {
        Pjax._clickBound = true;
        window.addEventListener("click", Pjax.PjaxOnClick.main);
      }
    }
    // load and refresh share one signature and differ only in defaults:
    // refresh sends no-cache, skips the same-URL debounce and keeps scroll.
    // Both return a Promise that never rejects - it resolves the pjax:render
    // detail, or null when nothing was requested.
    static load(what, opts) {
      return Pjax.fetch(what, opts, false);
    }
    static refresh(what, opts) {
      return Pjax.fetch(what, opts, true);
    }
    static refreshed() {
      if (!Pjax.pastHref) {
        return false;
      }
      return Pjax.pastHref === Pjax.lastHref;
    }
    static path() {
      return location.pathname + location.search;
    }
    static last() {
      return Pjax.lastHref || Pjax.path();
    }
    static node() {
      const el = document.getElementsByTagName("pjax")[0] || document.getElementsByClassName("pjax")[0];
      if (!el) {
        Pjax.error(".pjax or <pjax> not found");
        return;
      }
      if (el.nodeName === "BODY") {
        Pjax.error("You cant bind PJAX to body");
        return;
      }
      return el;
    }
    static console(msg) {
      if (Pjax.DEV || !Pjax.config.is_silent) {
        console.log(msg);
      }
    }
    static before() {
      return true;
    }
    static after() {
      return true;
    }
    static confirm(message, _node) {
      return window.confirm(message);
    }
    static error(msg) {
      console.error(`Pjax error: ${msg}`);
    }
    static pushState(href) {
      window.history.pushState({}, document.title, href);
      Pjax._historyPath = Pjax.path();
    }
    static push(href) {
      return Pjax.pushState(href);
    }
    static replace(href) {
      window.history.replaceState({}, document.title, href);
      Pjax._historyPath = Pjax.path();
    }
    static sendGlobalEvent() {
      Pjax._dispatchRender({
        from: null,
        to: Pjax.path(),
        status: 200,
        error: null,
        duration: 0,
        mode: "full",
        opts: {}
      });
    }
    static _dispatchRender(detail) {
      document.dispatchEvent(new CustomEvent("pjax:render", { bubbles: true, detail }));
    }
    static emit(name, detail) {
      const event = new CustomEvent(`pjax:${name}`, { bubbles: true, cancelable: true, detail });
      document.dispatchEvent(event);
      return !event.defaultPrevented;
    }
    // --- option normalization ---
    // Normalizes load/refresh arguments into { href, opts }, or null when the
    // call is invalid (reported through Pjax.error). `what` is a URL, or a
    // '#selector' / element that becomes the swap target for the current URL.
    // The caller's object is copied, never written to.
    static getOpts(what, input) {
      const opts = {};
      for (const [key, value] of Object.entries(input || {})) {
        if (!Pjax.LOAD_OPTIONS.includes(key)) {
          Pjax.error(`unknown load option: ${key}`);
        } else if (value != null) {
          opts[key] = value;
        }
      }
      let href = isFezUrl(what) ? String(what) : what || null;
      if (href?.nodeType === 1 || typeof href === "string" && href[0] === "#") {
        if (opts.target) {
          Pjax.error("target given twice - pass a #selector/element or opts.target, not both");
          return null;
        }
        opts.target = href;
        href = null;
      } else if (href !== null && typeof href !== "string") {
        Pjax.error("load expects a URL, a #selector or an element");
        return null;
      }
      if (opts.target) {
        const node = Pjax._findNode(opts.target);
        if (!node) {
          Pjax.error(`target not found: ${opts.target}`);
          return null;
        }
        if (!node.id) {
          Pjax.error("target has no id attribute");
          return null;
        }
        opts.target = node;
      }
      return { href, opts };
    }
    static _findNode(target) {
      if (typeof target !== "string") {
        return target?.nodeType === 1 ? target : null;
      }
      try {
        return document.querySelector(target);
      } catch {
        return null;
      }
    }
    // The .ajax region a source element sits in, unless an ancestor opts out.
    static _sourceRegion(source) {
      if (!source?.closest) {
        return;
      }
      for (const cls of Pjax.config.no_ajax_class) {
        if (source.closest(`.${cls}`)) {
          return;
        }
      }
      return source.closest(Pjax.config.ajax_selector) || void 0;
    }
    static _regionPath(region) {
      return region?.getAttribute("data-path") || region?.getAttribute("path");
    }
    // No href means the current URL, fragment included (a hash route survives a
    // refresh) - or the region's own URL for a region refresh. A '?query' href
    // is resolved against the region path or pathname.
    static _resolveHref(href, region) {
      if (!href) {
        return Pjax._regionPath(region) || Pjax.path() + location.hash;
      }
      if (href[0] === "?") {
        const base = Pjax._regionPath(region);
        return (base ? base.split("?")[0] : location.pathname) + href;
      }
      return href;
    }
    static _abort(key) {
      for (const [k, req] of Pjax.requests) {
        if (key === "full" || k === key) {
          Pjax.requests.delete(k);
          req.abort();
        }
      }
    }
    // --- scroll management ---
    static shouldSkipScroll(node) {
      if (!node || !node.closest) {
        return;
      }
      for (const el of Pjax.config.no_scroll_selector) {
        if (node.closest(el)) {
          return true;
        }
      }
      return false;
    }
    static scrollLock() {
      const now = Date.now();
      if (Pjax._scrollLockTime && now - Pjax._scrollLockTime < 1e3) {
        return;
      }
      Pjax._scrollLockTime = now;
      const scrollPosition = window.scrollY;
      const body = document.body;
      body.style.height = window.getComputedStyle(body).height;
      window.scrollTo(0, scrollPosition);
      window.requestAnimationFrame(() => {
        body.style.height = "";
        window.scrollTo(0, scrollPosition);
      });
    }
    // Layout id of the mounted page (<meta name="pjax-layout">), null without one.
    static layout() {
      return document.querySelector('meta[name="pjax-layout"]')?.getAttribute("content") || null;
    }
    // The element a URL fragment points at, by id or by name like the browser.
    static _anchor(fragment) {
      if (!fragment) {
        return null;
      }
      let name = fragment;
      try {
        name = decodeURIComponent(fragment);
      } catch {
      }
      return document.getElementById(name) || document.getElementsByName(name)[0] || null;
    }
    // --- page rendering ---
    // `nonce` is the CSP nonce of the response the root came from (see scripts.js)
    static setPageBody(root, href, nonce) {
      const title = root.querySelector("title")?.innerHTML;
      document.title = title || "no page title (pjax)";
      Pjax.scrollLock();
      const pjaxNode = Pjax.node();
      if (!pjaxNode) {
        return false;
      }
      const newBody = Pjax.findById(root, pjaxNode.id);
      if (!newBody) {
        return false;
      }
      const finish = () => {
        runHeadScripts(root, newBody, Pjax.error, nonce);
        Pjax.morphInto(pjaxNode, runScripts(newBody, nonce));
        Pjax.after(href);
      };
      if (Pjax.useViewTransition && document.startViewTransition) {
        return document.startViewTransition(finish).updateCallbackDone.then(() => true);
      }
      finish();
      return true;
    }
    // `source` is an element whose children become the target's children, or
    // an HTML string. Both reach nodeMorph as a DocumentFragment, never through
    // its string path: that would unwrap a single root child whose tag matches
    // the target (e.g. a lone <div class="flex"> wrapper inside a
    // <div class="pjax"> container) and flatten the layout.
    static morphInto(target, source) {
      let fragment;
      if (typeof source === "string") {
        const range = document.createRange();
        range.selectNodeContents(target);
        fragment = range.createContextualFragment(source);
      } else {
        fragment = document.createDocumentFragment();
        fragment.append(...source.childNodes);
      }
      root_default.nodeMorph(target, fragment);
    }
    static findById(root, id) {
      if (!root || !id) {
        return;
      }
      return root.querySelector(`[id="${id.replace(/["\\]/g, "\\$&")}"]`);
    }
    // --- history management ---
    static _addHistoryEntry(href, html, nonce) {
      const keys = Object.keys(Pjax.historyData);
      const max = Pjax.config.history_max || 20;
      if (keys.length >= max) {
        delete Pjax.historyData[keys[0]];
      }
      Pjax.historyData[href] = { html, nonce, scrollY: 0 };
    }
    // --- internal ---
    static fetch(what, opts, fresh) {
      try {
        const args = Pjax.getOpts(what, opts);
        return args ? new Pjax(args.href, args.opts, fresh).run() : Promise.resolve(null);
      } catch (err) {
        Pjax.error(`load failed: ${err?.message || err}`);
        return Promise.resolve(null);
      }
    }
    // --- instance methods ---
    // `opts` is the normalized copy from getOpts; defaults are filled in here,
    // so pjax:start / pjax:render publish exactly what the request used.
    constructor(href, opts = {}, fresh = false) {
      this.opts = opts;
      this.fresh = fresh;
      this.explicitHref = !!href;
      this.target = opts.target;
      this.region = Pjax._sourceRegion(opts.source);
      this.href = Pjax._resolveHref(href, this.region);
      this.resolve = () => {
      };
      const mark = this.href.indexOf("#");
      if (mark !== -1) {
        this.fragment = this.href.slice(mark + 1);
        this.href = this.href.slice(0, mark) || Pjax.path();
      }
      if (opts.form) {
        if ((opts.form.getAttribute("method") || "get").toLowerCase() === "post") {
          this.method = "POST";
          this.body = new FormData(opts.form);
        } else {
          const params = new URLSearchParams(new FormData(opts.form)).toString();
          if (params) {
            this.href += (this.href.includes("?") ? "&" : "?") + params;
          }
        }
      }
      this.key = this.target ? this.target.id : this.region ? this.region.id || "ajax" : "full";
      const nodeSwap = !!(this.target || this.region);
      opts.scroll ??= !nodeSwap && !fresh;
      opts.history ??= (this.target ? !href : this.region) ? false : "push";
    }
    // Resolves exactly once: the pjax:render detail, or null when no request
    // went out (debounced, cancelled, handed to a full navigation, failed hook).
    run() {
      return new Promise((resolve) => {
        this.resolve = (detail) => {
          if (!this.settled) {
            this.settled = true;
            resolve(detail);
          }
        };
        try {
          if (!this.load()) {
            this.resolve(null);
          }
        } catch (err) {
          Pjax.error(`load failed: ${err?.message || err}`);
          this.resolve(null);
        }
      });
    }
    historyHref() {
      return this.fragment ? `${this.href}#${this.fragment}` : this.href;
    }
    redirect() {
      const href = this.historyHref() || location.href;
      if (href.slice(0, 4) === "http" && !href.includes(location.host)) {
        window.open(href);
      } else {
        location.href = href;
      }
      return false;
    }
    // A same-origin redirect (e.g. lux `redirect_to`) comes back as a non-200
    // with a `Location` header. Re-run it through pjax so we swap in place
    // instead of forcing a full document load. External hosts fall back to a
    // real browser navigation.
    followRedirect(url) {
      let path;
      if (url[0] === "/" && url[1] !== "/") {
        path = url;
      } else {
        const parsed = new URL(url, location.href);
        if (parsed.origin !== location.origin) {
          this.resolve(null);
          location.href = url;
          return false;
        }
        path = parsed.pathname + parsed.search;
      }
      this.redirects = (this.redirects || 0) + 1;
      if (this.redirects > 5) {
        this.resolve(null);
        return this.redirect();
      }
      this.href = path;
      if (this.opts.history) {
        this.opts.history = "replace";
      }
      Pjax.lastHref = this.href;
      if (!this.sendRequest()) {
        this.resolve(null);
      }
      return false;
    }
    swapMode() {
      if (this.target) {
        return "target";
      }
      if (this.region) {
        return "ajax";
      }
      return "full";
    }
    emitDone(extra = {}) {
      const detail = Object.assign(
        {
          from: this.fromHref || Pjax.pastHref || null,
          to: this.href,
          status: null,
          error: null,
          duration: this.startedAt ? Date.now() - this.startedAt : 0,
          mode: this.swapMode(),
          opts: this.opts
        },
        extra
      );
      Pjax._dispatchRender(detail);
      this.resolve(detail);
    }
    // Returns true when a request went out.
    load() {
      if (this.explicitHref && this.fragment && !this.fresh && this.key === "full" && this.href === Pjax.path()) {
        this.historyAddCurrent(this.historyHref());
        Pjax._anchor(this.fragment)?.scrollIntoView({ behavior: "smooth", block: "start" });
        return false;
      }
      const now = Date.now();
      const last = Pjax._lastLoad;
      if (!this.fresh && last && last.key === this.key && last.href === this.href && now - last.time < 2e3) {
        return false;
      }
      Pjax._lastLoad = { key: this.key, href: this.href, time: now };
      this.fromHref = Pjax.path();
      const currentEntry = Pjax.historyData[this.fromHref];
      if (currentEntry) {
        currentEntry.scrollY = window.scrollY;
      }
      Pjax.pastHref = Pjax.lastHref;
      Pjax.lastHref = this.href;
      if (Pjax.before(this.href, this.opts) === false) {
        return false;
      }
      if (/^http/.test(this.href)) {
        return this.redirect();
      }
      for (const el of Pjax.config.paths_to_skip) {
        switch (typeof el) {
          case "object":
            if (el.test(this.href)) {
              return this.redirect();
            }
            break;
          case "function":
            if (el(this.href)) {
              return this.redirect();
            }
            break;
          default:
            if (this.href.startsWith(el)) {
              return this.redirect();
            }
        }
      }
      return this.sendRequest();
    }
    // Starts the request and returns true, or false when a pjax:start listener
    // cancelled it.
    sendRequest() {
      this.startedAt = Date.now();
      const go = Pjax.emit("start", {
        from: this.fromHref || Pjax.pastHref || null,
        to: this.href,
        mode: this.swapMode(),
        opts: this.opts
      });
      if (!go) {
        return false;
      }
      Pjax._abort(this.key);
      this.request();
      return true;
    }
    // Never throws: every outcome ends in emitDone, redirect or resolve(null).
    async request() {
      const headers = {};
      if (this.fresh) {
        headers["cache-control"] = "no-cache";
      }
      this.layout = this.swapMode() === "full" ? Pjax.layout() : null;
      if (this.layout) {
        headers["x-pjax-layout"] = this.layout;
      }
      const req = root_default.req({
        url: this.href,
        method: this.method || "GET",
        headers,
        data: this.body,
        timeout: Pjax.config.timeout || 1e4
      });
      Pjax.requests.set(this.key, req);
      const res = await req;
      const current = Pjax.requests.get(this.key) === req;
      if (current) {
        Pjax.requests.delete(this.key);
      }
      if (res.error === "network") {
        Pjax.error("Net error: Server response not received (Pjax)");
        this.emitDone({ status: 0, error: "network" });
        return;
      }
      if (res.error === "timeout") {
        Pjax.error(`Request timeout: ${this.href}`);
        this.emitDone({ status: 0, error: "timeout" });
        this.redirect();
        return;
      }
      if (res.error === "abort") {
        this.emitDone({ status: 0, error: "abort" });
        return;
      }
      if (!current) {
        this.resolve(null);
        return;
      }
      try {
        this.handleResponse(res, res.text);
      } catch (err) {
        Pjax.error(`Response failed: ${err?.message || err}`);
        console.error(err);
        this.resolve(null);
      }
    }
    handleResponse(res, html) {
      this.response = html;
      this.nonce = responseNonce(res.headers.get("content-security-policy"));
      const note = this.opts.history === false ? " (no history)" : "";
      Pjax.console(
        `Pjax.load ${this.href}${note} (app ${res.headers.get("x-lux-speed") || "n/a"}, real ${Date.now() - this.startedAt}ms, status ${res.status})`
      );
      if (res.status !== 200) {
        const redirectTo = res.headers.get("Location");
        if (redirectTo) {
          return this.followRedirect(redirectTo);
        }
        this.emitDone({ status: res.status, error: "status" });
        return this.redirect();
      }
      if (res.url) {
        const url = new URL(res.url);
        this.href = url.pathname + url.search;
      }
      if (this.layout && res.headers.get("x-pjax-layout") !== this.layout) {
        this.emitDone({ status: res.status, error: "layout" });
        return this.redirect();
      }
      this.historyAddCurrent(this.historyHref());
      const failed = (err) => {
        Pjax.error(`Apply failed: ${err?.message || err}`);
        console.error(err);
        return false;
      };
      const done = (applied2) => {
        if (!applied2) {
          this.emitDone({ status: res.status, error: "apply" });
          return this.redirect();
        }
        this.emitDone({ status: res.status });
        this.scrollAfterSwap();
      };
      let applied;
      try {
        applied = this.applyLoadedData();
      } catch (err) {
        applied = failed(err);
      }
      if (applied?.then) {
        applied.then(done, (err) => done(failed(err)));
      } else {
        done(applied);
      }
    }
    scrollAfterSwap() {
      if (!this.opts.scroll || Pjax.shouldSkipScroll(this.target || this.opts.source)) {
        Pjax.scrollLock();
        return;
      }
      const anchor = Pjax._anchor(this.fragment);
      window.requestAnimationFrame(() => {
        if (anchor) {
          anchor.scrollIntoView({ behavior: "smooth", block: "start" });
        } else {
          window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
        }
      });
    }
    applyLoadedData() {
      const pjaxNode = Pjax.node();
      if (!pjaxNode) {
        return;
      }
      if (!pjaxNode.id) {
        return Pjax.error("No ID attribute on pjax node");
      }
      this.responseRoot = document.createElement("div");
      this.responseRoot.innerHTML = this.response;
      if (this.target && this.applyTarget()) {
        return true;
      }
      if (this.region) {
        return this.applyAjax();
      }
      return this.applyFullSwap();
    }
    applyTarget() {
      const source = Pjax.findById(this.responseRoot, this.target.id);
      if (!source) {
        return false;
      }
      Pjax.scrollLock();
      Pjax.morphInto(this.target, runScripts(source, this.nonce));
      return true;
    }
    applyAjax() {
      const region = this.region;
      region.setAttribute("data-path", this.href);
      region.removeAttribute("path");
      if (!region.id) {
        Pjax.error("Pjax .ajax node has no ID");
        return false;
      }
      const source = Pjax.findById(this.responseRoot, region.id) || this.responseRoot;
      Pjax.morphInto(region, runScripts(source, this.nonce));
      return true;
    }
    applyFullSwap() {
      Pjax._addHistoryEntry(this.href, this.response, this.nonce);
      return Pjax.setPageBody(this.responseRoot, this.href, this.nonce);
    }
    historyAddCurrent(href) {
      if (this.opts.history === false || this.historyAdded) {
        return;
      }
      this.historyAdded = true;
      const current = location.pathname + location.search + location.hash;
      if (this.opts.history === "replace" || href === current) {
        Pjax.replace(href);
      } else {
        Pjax.push(href);
      }
    }
  }
  Pjax.PjaxOnClick = createOnClick(Pjax);
  return Pjax;
}

// src/fez/pjax/boot.js
function bootPjax() {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }
  root_default.pjax = createPjax();
  root_default.load = (...args) => root_default.pjax.load(...args);
  root_default.refresh = (...args) => root_default.pjax.refresh(...args);
  root_default.runScripts = (node, csp) => runScripts(node, responseNonce(csp));
  const boot = () => {
    const container = document.getElementsByTagName?.("pjax")[0] || document.getElementsByClassName?.("pjax")[0];
    if (container) {
      root_default.pjax.start();
    }
  };
  if (!document.readyState || document.readyState === "loading") {
    document.addEventListener?.("DOMContentLoaded", boot);
  } else {
    boot();
  }
}

// src/fez/addons/pjax.js
attachUrl(fez_core_default);
if (fez_core_default._.primary) {
  bootPjax();
}
//# sourceMappingURL=pjax.js.map
