// v: 4.3.5 | AGENTS: https://raw.githubusercontent.com/dux/fez/refs/heads/main/AGENTS.md
(() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res) => function __init() {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // src/fez/lib/evaluate.js
  function evaluate(what, ...args) {
    return new Function(...args);
  }
  var init_evaluate = __esm({
    "src/fez/lib/evaluate.js"() {
    }
  });

  // src/fez/lib/request.js
  function request(url, opts) {
    const o = typeof url === "string" ? { ...opts, url } : { ...url };
    const method = (o.method || "GET").toUpperCase();
    if (!o.cache || method !== "GET") {
      return send(o);
    }
    const key = `${o.url}\0${o.data == null ? "" : queryString(o.data)}`;
    const hit = cache.get(key);
    if (hit && hit.expires > Date.now()) {
      const promise = Promise.resolve(hit.res);
      promise.abort = () => {
      };
      promise.xhr = hit.res.xhr;
      return promise;
    }
    let req = inflight.get(key);
    if (!req) {
      req = send(o);
      inflight.set(key, req);
      req.then((res) => {
        inflight.delete(key);
        if (res.ok) {
          if (cache.size >= CACHE_MAX) {
            cache.delete(cache.keys().next().value);
          }
          cache.set(key, { res, expires: Date.now() + o.cache * 1e3 });
        }
      });
    }
    return req;
  }
  var CACHE_MAX, cache, inflight, isBlob, isRaw, pairs, param, queryString, encodeBody, sameOrigin, parseHeaders, progress, send, loadText;
  var init_request = __esm({
    "src/fez/lib/request.js"() {
      CACHE_MAX = 100;
      cache = /* @__PURE__ */ new Map();
      inflight = /* @__PURE__ */ new Map();
      isBlob = (v) => typeof Blob !== "undefined" && v instanceof Blob;
      isRaw = (v) => typeof v === "string" || isBlob(v) || v instanceof ArrayBuffer || typeof FormData !== "undefined" && v instanceof FormData || typeof URLSearchParams !== "undefined" && v instanceof URLSearchParams;
      pairs = (obj, scope, out = []) => {
        const isArr = Array.isArray(obj);
        for (const k in obj) {
          let v = obj[k];
          if (v instanceof Date) {
            v = v.toISOString();
          }
          const nested = v != null && typeof v === "object" && !isBlob(v);
          const key = scope ? `${scope}[${isArr && !nested ? "" : k}]` : k;
          if (nested) {
            pairs(v, key, out);
          } else {
            out.push([key, v == null ? "" : v]);
          }
        }
        return out;
      };
      param = (obj) => pairs(obj).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
      queryString = (data) => {
        if (typeof data === "string") {
          return data.replace(/^\?/, "");
        }
        if (isRaw(data)) {
          return new URLSearchParams(data).toString();
        }
        return param(data);
      };
      encodeBody = (data, json) => {
        if (data == null) {
          return [null];
        }
        if (json) {
          return [JSON.stringify(data), "application/json"];
        }
        if (isRaw(data)) {
          return [data];
        }
        const list = pairs(data);
        if (list.some(([, v]) => isBlob(v))) {
          const form = new FormData();
          list.forEach(([k, v]) => form.append(k, v));
          return [form];
        }
        return [param(data), "application/x-www-form-urlencoded; charset=UTF-8"];
      };
      sameOrigin = (url) => {
        if (typeof location === "undefined") {
          return true;
        }
        try {
          return new URL(url, location.href).origin === location.origin;
        } catch {
          return false;
        }
      };
      parseHeaders = (raw) => {
        const headers = new Headers();
        for (const line of (raw || "").trim().split(/[\r\n]+/)) {
          const i = line.indexOf(":");
          if (i > 0) {
            headers.append(line.slice(0, i).trim(), line.slice(i + 1).trim());
          }
        }
        return headers;
      };
      progress = (fn) => (e) => fn({
        loaded: e.loaded,
        total: e.lengthComputable ? e.total : 0,
        percent: e.lengthComputable && e.total ? Math.round(e.loaded / e.total * 100) : null
      });
      send = (o) => {
        const xhr = new XMLHttpRequest();
        const promise = new Promise((resolve2) => {
          const method = (o.method || "GET").toUpperCase();
          const bodyless = method === "GET" || method === "HEAD";
          let url = o.url;
          let body = null;
          let type;
          if (bodyless) {
            const qs = o.data == null ? "" : queryString(o.data);
            if (qs) {
              url += (url.includes("?") ? "&" : "?") + qs;
            }
          } else {
            [body, type] = encodeBody(o.data, o.json);
          }
          xhr.open(method, url, true);
          const headers = sameOrigin(url) ? { "x-requested-with": "XMLHttpRequest", ...request.headers } : {};
          if (type) {
            headers["content-type"] = type;
          }
          Object.assign(headers, o.headers);
          for (const k in headers) {
            if (headers[k] != null) {
              xhr.setRequestHeader(k, headers[k]);
            }
          }
          if (o.timeout) {
            xhr.timeout = o.timeout;
          }
          if (o.responseType) {
            xhr.responseType = o.responseType;
          }
          if (o.credentials) {
            xhr.withCredentials = true;
          }
          if (o.onUpload) {
            xhr.upload.onprogress = progress(o.onUpload);
          }
          if (o.onProgress) {
            xhr.onprogress = progress(o.onProgress);
          }
          let done = false;
          const finish = (error) => {
            if (done) {
              return;
            }
            done = true;
            o.signal?.removeEventListener("abort", onSignal);
            const status = error ? 0 : xhr.status;
            const textual = !xhr.responseType || xhr.responseType === "text";
            const text = textual ? xhr.responseText || "" : "";
            const res = {
              ok: !error && status >= 200 && status < 300,
              status,
              statusText: error ? "" : xhr.statusText || "",
              url: xhr.responseURL || "",
              headers: parseHeaders(error ? "" : xhr.getAllResponseHeaders()),
              text,
              data: textual ? text : xhr.response,
              xhr
            };
            if (error) {
              res.error = error;
            } else if (textual && text && (res.headers.get("content-type") || "").includes("json")) {
              try {
                res.data = JSON.parse(text);
              } catch {
              }
            }
            resolve2(res);
          };
          const onSignal = () => xhr.abort();
          xhr.onload = () => finish();
          xhr.onerror = () => finish("network");
          xhr.ontimeout = () => finish("timeout");
          xhr.onabort = () => finish("abort");
          if (o.signal?.aborted) {
            return finish("abort");
          }
          o.signal?.addEventListener("abort", onSignal);
          xhr.send(body);
        });
        promise.abort = () => xhr.abort();
        promise.xhr = xhr;
        return promise;
      };
      request.headers = {};
      request.clearCache = () => {
        cache.clear();
        inflight.clear();
      };
      request.param = param;
      loadText = (url) => request(url, { cache: 300 }).then((res) => {
        if (!res.ok) {
          const why = res.error || `${res.status} ${res.statusText}`.trim();
          throw new Error(`${why} for GET ${url}`);
        }
        return res.data;
      });
    }
  });

  // src/fez/defaults.js
  var defaults_exports = {};
  __export(defaults_exports, {
    loadDefaults: () => loadDefaults
  });
  var loadDefaults;
  var init_defaults = __esm({
    "src/fez/defaults.js"() {
      init_evaluate();
      init_request();
      loadDefaults = () => {
        Fez(
          "fez-component",
          class {
            init() {
              this.state.fallback = this.root.innerHTML;
            }
            // Mount and every parent re-render: a new name swaps the child, the same
            // name keeps it and hands it the new props (re-render on change + onRefresh).
            onRefresh(props, changed) {
              if ("name" in changed) {
                this.show(props);
                return;
              }
              const node = this.root.firstElementChild;
              const child = node?.fez;
              if (child && !child._destroyed) {
                child.fezApplyProps(child.class.castProps(this.childProps(), props.name));
              } else if (node?.tagName.toLowerCase() === props.name) {
                node.props = this.childProps();
              }
            }
            show(props) {
              if (Fez.index[props.name]?.class) {
                const tag = document.createElement(props.name);
                tag.props = this.childProps();
                this.root.replaceChildren(tag);
              } else {
                this.root.innerHTML = this.state.fallback;
              }
            }
            // raw values, never this component's props proxy: a child write through
            // it would re-render this wrapper. `name` is ours, not the child's.
            childProps() {
              const { name, ...rest } = this._propsRaw;
              return rest.props || rest["data-props"] || rest;
            }
          }
        );
        Fez(
          "fez-include",
          class {
            init(props) {
              loadText(props.src).then((data) => {
                if (!this.root) {
                  return;
                }
                const dom = Fez._.domRoot(data);
                Fez.head(dom);
                this.root.innerHTML = dom.innerHTML;
              }).catch((error) => Fez.onError("fetch", error));
            }
          }
        );
        Fez(
          "fez-if",
          class {
            init(props) {
              const test = evaluate("<fez-if>", `return (${props.if || props.test})`);
              if (!test()) {
                this.root.remove();
              }
            }
          }
        );
      };
      if (typeof Fez !== "undefined" && Fez && typeof document !== "undefined" && document.head) {
        loadDefaults();
      }
    }
  });

  // src/fez/lib/attrs.js
  var BOOLEAN_ATTRS = /* @__PURE__ */ new Set([
    "allowfullscreen",
    "async",
    "autofocus",
    "autoplay",
    "checked",
    "controls",
    "default",
    "defer",
    "disabled",
    "formnovalidate",
    "hidden",
    "inert",
    "ismap",
    "itemscope",
    "loop",
    "multiple",
    "muted",
    "nomodule",
    "novalidate",
    "open",
    "playsinline",
    "readonly",
    "required",
    "reversed",
    "selected"
  ]);
  function htmlAttr(name, value, escape) {
    if (value == null) {
      return "";
    }
    if (BOOLEAN_ATTRS.has(name.toLowerCase())) {
      return value && value !== "false" ? ` ${name}=""` : "";
    }
    return ` ${name}="${escape(value)}"`;
  }
  function styleProp(name, value) {
    return value == null || value === false ? "" : `${name}: ${value};`;
  }

  // src/fez/lib/n.js
  function n(name, attrs = {}, data) {
    if (typeof attrs === "string") {
      [attrs, data] = [data, attrs];
      attrs ||= {};
    }
    if (attrs instanceof Node) {
      data = attrs;
      attrs = {};
    }
    if (Array.isArray(name)) {
      data = name;
      name = "div";
    }
    if (typeof attrs !== "object" || Array.isArray(attrs)) {
      data = attrs;
      attrs = {};
    }
    attrs = { ...attrs };
    if (name.includes(".")) {
      const parts = name.split(".");
      name = parts.shift() || "div";
      const c = parts.join(" ");
      if (attrs.class) {
        attrs.class += ` ${c}`;
      } else {
        attrs.class = c;
      }
    }
    const node = document.createElement(name);
    const fezRoot = this?.fezHtmlRoot || "";
    for (const [k, v] of Object.entries(attrs)) {
      if (typeof v === "function") {
        node[k] = v.bind(this);
      } else if (BOOLEAN_ATTRS.has(k)) {
        if (v) {
          node.setAttribute(k, k);
        }
      } else {
        const value = fezRoot ? String(v).replaceAll("fez.", fezRoot) : String(v);
        node.setAttribute(k, value);
      }
    }
    if (data != null && data !== false) {
      if (Array.isArray(data)) {
        for (const item of data) {
          node.appendChild(item);
        }
      } else if (data instanceof Node) {
        node.appendChild(data);
      } else {
        node.innerHTML = String(data);
      }
    }
    return node;
  }

  // src/fez/instance.js
  init_evaluate();

  // src/fez/lib/store-version.js
  var storeTargets = /* @__PURE__ */ new WeakMap();
  var unwrapStore = (value) => storeTargets.get(value) || value;
  var versions = /* @__PURE__ */ new WeakMap();
  function bumpStoreVersions(node) {
    const seen = /* @__PURE__ */ new Set();
    for (; node && !seen.has(node); node = node.parent) {
      seen.add(node);
      versions.set(node.target, (versions.get(node.target) || 0) + 1);
    }
  }
  function storeVersion(value) {
    if (typeof value !== "object" || value === null) {
      return 0;
    }
    return versions.get(unwrapStore(value)) || 0;
  }

  // src/fez/lib/render-slots.js
  var emptySlots = () => ({ values: [], versions: [], handlers: [] });
  var RenderSlots = class {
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
  };

  // src/fez/lib/pubsub.js
  var globalSubs = /* @__PURE__ */ new Map();
  var componentSubs = /* @__PURE__ */ Object.create(null);
  function subscribe(nodeOrSelector, channelOrCallback, callback) {
    let selector = null;
    let node = null;
    let channel;
    if (typeof channelOrCallback === "function") {
      channel = nodeOrSelector;
      callback = channelOrCallback;
    } else {
      channel = channelOrCallback;
      if (typeof nodeOrSelector === "string") {
        selector = nodeOrSelector;
      } else {
        node = nodeOrSelector;
      }
    }
    if (!globalSubs.has(channel)) {
      globalSubs.set(channel, /* @__PURE__ */ new Set());
    }
    const channelSubs = globalSubs.get(channel);
    for (const sub of channelSubs) {
      if (sub.callback === callback && sub.selector === selector && sub.node === node) {
        channelSubs.delete(sub);
      }
    }
    const subscription = { selector, node, callback };
    channelSubs.add(subscription);
    return () => channelSubs.delete(subscription);
  }
  function publish(channel, ...args) {
    const channelSubs = globalSubs.get(channel);
    if (channelSubs) {
      for (const sub of channelSubs) {
        let target = null;
        if (sub.selector) {
          target = document.querySelector(sub.selector);
          if (!target) {
            continue;
          }
        } else if (sub.node) {
          if (!sub.node.isConnected) {
            channelSubs.delete(sub);
            continue;
          }
          target = sub.node;
        }
        try {
          sub.callback.call(target, ...args);
        } catch (e) {
          console.error(`Fez pubsub error on "${channel}":`, e);
        }
      }
    }
    if (componentSubs[channel]) {
      componentSubs[channel].forEach(([comp, cb]) => {
        if (comp.isConnected) {
          try {
            cb.call(comp, ...args);
          } catch (e) {
            console.error(`Fez pubsub error on "${channel}":`, e);
          }
        }
      });
    }
  }
  function componentSubscribe(component, channel, callback) {
    componentSubs[channel] ||= [];
    componentSubs[channel] = componentSubs[channel].filter(([comp]) => !comp._destroyed);
    componentSubs[channel].push([component, callback]);
    return () => {
      componentSubs[channel] = componentSubs[channel].filter(
        ([comp, cb]) => !(comp === component && cb === callback)
      );
    };
  }
  function componentPublish(component, channel, ...args) {
    const handlePublish = (comp) => {
      const subs = componentSubs[channel];
      if (!subs) {
        return false;
      }
      let handled = false;
      for (const [c, cb] of subs) {
        if (c !== comp) {
          continue;
        }
        handled = true;
        try {
          cb.bind(comp)(...args);
        } catch (e) {
          console.error(`Fez pubsub error on "${channel}":`, e);
        }
      }
      return handled;
    };
    if (handlePublish(component)) {
      return true;
    }
    let parent = component.root?.parentElement;
    while (parent) {
      if (parent.fez) {
        if (handlePublish(parent.fez)) {
          return true;
        }
      }
      parent = parent.parentElement;
    }
    return false;
  }

  // src/fez/lib/transitions.js
  var EASINGS = {
    linear: "linear",
    ease: "ease",
    easeIn: "ease-in",
    easeOut: "ease-out",
    easeInOut: "ease-in-out",
    sineIn: "cubic-bezier(0.12, 0, 0.39, 0)",
    sineOut: "cubic-bezier(0.61, 1, 0.88, 1)",
    sineInOut: "cubic-bezier(0.37, 0, 0.63, 1)",
    quadIn: "cubic-bezier(0.11, 0, 0.5, 0)",
    quadOut: "cubic-bezier(0.5, 1, 0.89, 1)",
    quadInOut: "cubic-bezier(0.45, 0, 0.55, 1)",
    cubicIn: "cubic-bezier(0.32, 0, 0.67, 0)",
    cubicOut: "cubic-bezier(0.33, 1, 0.68, 1)",
    cubicInOut: "cubic-bezier(0.65, 0, 0.35, 1)",
    quartIn: "cubic-bezier(0.5, 0, 0.75, 0)",
    quartOut: "cubic-bezier(0.25, 1, 0.5, 1)",
    quartInOut: "cubic-bezier(0.76, 0, 0.24, 1)",
    quintIn: "cubic-bezier(0.64, 0, 0.78, 0)",
    quintOut: "cubic-bezier(0.22, 1, 0.36, 1)",
    quintInOut: "cubic-bezier(0.83, 0, 0.17, 1)",
    expoIn: "cubic-bezier(0.7, 0, 0.84, 0)",
    expoOut: "cubic-bezier(0.16, 1, 0.3, 1)",
    expoInOut: "cubic-bezier(0.87, 0, 0.13, 1)",
    circIn: "cubic-bezier(0.55, 0, 1, 0.45)",
    circOut: "cubic-bezier(0, 0.55, 0.45, 1)",
    circInOut: "cubic-bezier(0.85, 0, 0.15, 1)",
    backIn: "cubic-bezier(0.36, 0, 0.66, -0.56)",
    backOut: "cubic-bezier(0.34, 1.56, 0.64, 1)",
    backInOut: "cubic-bezier(0.68, -0.6, 0.32, 1.6)"
  };
  function resolveEasing(name, fallback = "cubicOut") {
    const key = name == null || name === "" ? fallback : String(name);
    return EASINGS[key] || key;
  }
  var DEFAULT_DURATION = 300;
  function parseTransition(text) {
    const parts = String(text ?? "").split(/[,;](?![^(]*\))/).map((s) => s.trim()).filter(Boolean);
    const name = parts.shift() || "";
    const params = {};
    for (const part of parts) {
      const m = part.match(/^([^=:\s]+)\s*[=:]\s*(.*)$/);
      if (!m) {
        params[part] = true;
        continue;
      }
      params[m[1]] = coerce(m[2].trim());
    }
    return { name, params };
  }
  function coerce(value) {
    if (/^-?\d+(\.\d+)?$/.test(value)) {
      return Number(value);
    }
    if (value === "true") {
      return true;
    }
    if (value === "false") {
      return false;
    }
    const q = value[0];
    if ((q === '"' || q === "'") && value.endsWith(q) && value.length >= 2) {
      return value.slice(1, -1);
    }
    return value;
  }
  var num = (v, fallback) => typeof v === "number" && !Number.isNaN(v) ? v : fallback;
  var baseValue = (cs, prop) => cs[prop] && cs[prop] !== "none" ? cs[prop] : "";
  var computed = (node) => {
    const win = node.ownerDocument?.defaultView || globalThis;
    return typeof win.getComputedStyle === "function" ? win.getComputedStyle(node) : {};
  };
  var builtins = {
    fade(node, p) {
      const cs = computed(node);
      return {
        keyframes: [{ opacity: 0 }, { opacity: cs.opacity || 1 }],
        duration: num(p.duration, DEFAULT_DURATION),
        easing: resolveEasing(p.easing, "linear")
      };
    },
    fly(node, p) {
      const cs = computed(node);
      const base = baseValue(cs, "transform");
      const d = num(p.distance, 40);
      const preset = FLY_FROM[p.from] || [0, 0];
      const x = num(p.x, preset[0] * d);
      const y = num(p.y, preset[1] * d);
      const opacity = num(p.opacity, 0);
      return {
        keyframes: [
          { transform: `${base} translate(${x}px, ${y}px)`.trim(), opacity },
          { transform: base || "none", opacity: cs.opacity || 1 }
        ],
        duration: num(p.duration, 400),
        easing: resolveEasing(p.easing, "cubicOut")
      };
    },
    scale(node, p) {
      const cs = computed(node);
      const base = baseValue(cs, "transform");
      const start = num(p.start, 0);
      const opacity = num(p.opacity, 0);
      return {
        keyframes: [
          { transform: `${base} scale(${start})`.trim(), opacity },
          { transform: base || "none", opacity: cs.opacity || 1 }
        ],
        duration: num(p.duration, DEFAULT_DURATION),
        easing: resolveEasing(p.easing, "cubicOut")
      };
    },
    blur(node, p) {
      const cs = computed(node);
      const base = baseValue(cs, "filter");
      const amount = num(p.amount, 5);
      const opacity = num(p.opacity, 0);
      return {
        keyframes: [
          { filter: `${base} blur(${amount}px)`.trim(), opacity },
          { filter: base || "none", opacity: cs.opacity || 1 }
        ],
        duration: num(p.duration, DEFAULT_DURATION),
        easing: resolveEasing(p.easing, "cubicInOut")
      };
    },
    slide(node, p) {
      const cs = computed(node);
      const vertical = p.axis !== "x";
      const size = vertical ? "height" : "width";
      const from = vertical ? [
        "paddingTop",
        "paddingBottom",
        "marginTop",
        "marginBottom",
        "borderTopWidth",
        "borderBottomWidth"
      ] : [
        "paddingLeft",
        "paddingRight",
        "marginLeft",
        "marginRight",
        "borderLeftWidth",
        "borderRightWidth"
      ];
      const collapsed = { [size]: "0px" };
      const natural = { [size]: cs[size] };
      for (const prop of from) {
        collapsed[prop] = "0px";
        natural[prop] = cs[prop];
      }
      if (typeof p.opacity === "number") {
        collapsed.opacity = p.opacity;
        natural.opacity = cs.opacity || 1;
      }
      const prevOverflow = node.style.overflow;
      node.style.overflow = "hidden";
      return {
        keyframes: [collapsed, natural],
        duration: num(p.duration, 400),
        easing: resolveEasing(p.easing, "cubicOut"),
        cleanup: () => {
          node.style.overflow = prevOverflow;
        }
      };
    },
    // dialogs, popovers, toasts, dropdowns: subtle scale with overshoot + fade
    pop(node, p) {
      const cs = computed(node);
      const base = baseValue(cs, "transform");
      const start = num(p.start, 0.8);
      const opacity = num(p.opacity, 0);
      return {
        keyframes: [
          { transform: `${base} scale(${start})`.trim(), opacity },
          { transform: base || "none", opacity: cs.opacity || 1 }
        ],
        duration: num(p.duration, 250),
        easing: resolveEasing(p.easing, "backOut")
      };
    },
    // 3D card flip around the y (default) or x axis
    flip(node, p) {
      const cs = computed(node);
      const base = baseValue(cs, "transform");
      const axis = p.axis === "x" ? "X" : "Y";
      const angle = num(p.angle, 90);
      const perspective = num(p.perspective, 600);
      const opacity = num(p.opacity, 0);
      return {
        keyframes: [
          {
            transform: `${base} perspective(${perspective}px) rotate${axis}(${angle}deg)`.trim(),
            opacity
          },
          { transform: base || "none", opacity: cs.opacity || 1 }
        ],
        duration: num(p.duration, 400),
        easing: resolveEasing(p.easing, "cubicOut")
      };
    },
    // spin in: rotate from `angle` degrees (+ optional scale) to rest
    rotate(node, p) {
      const cs = computed(node);
      const base = baseValue(cs, "transform");
      const angle = num(p.angle, -90);
      const start = num(p.start, 1);
      const opacity = num(p.opacity, 0);
      return {
        keyframes: [
          { transform: `${base} rotate(${angle}deg) scale(${start})`.trim(), opacity },
          { transform: base || "none", opacity: cs.opacity || 1 }
        ],
        duration: num(p.duration, DEFAULT_DURATION),
        easing: resolveEasing(p.easing, "cubicOut")
      };
    },
    // SVG stroke drawing (<path>, <circle>, <line> ... anything with getTotalLength).
    // duration, or speed in px/ms (duration = length / speed). Non-SVG nodes just fade.
    draw(node, p) {
      if (typeof node.getTotalLength !== "function") {
        return builtins.fade(node, p);
      }
      const len = node.getTotalLength();
      const duration = typeof p.speed === "number" && p.speed > 0 ? len / p.speed : num(p.duration, 800);
      return {
        keyframes: [
          { strokeDasharray: `${len}`, strokeDashoffset: `${len}` },
          { strokeDasharray: `${len}`, strokeDashoffset: "0" }
        ],
        duration,
        easing: resolveEasing(p.easing, "cubicInOut")
      };
    }
  };
  var FLY_FROM = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] };
  var transitions = { ...builtins };
  function reducedMotion() {
    return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  function runTransition(node, spec, direction = "in") {
    if (!node || node.nodeType !== 1 || !spec?.name) {
      return Promise.resolve();
    }
    const { name, params } = spec;
    const fn = transitions[name];
    const reverse = direction === "out";
    if (reducedMotion()) {
      return Promise.resolve();
    }
    if (typeof fn === "function") {
      let def;
      try {
        def = fn(node, params) || {};
      } catch (error) {
        console.error(`Fez: transition "${name}" failed`, error);
        return Promise.resolve();
      }
      if (!def.keyframes || typeof node.animate !== "function") {
        def.cleanup?.();
        return Promise.resolve();
      }
      const anim = node.animate(def.keyframes, {
        duration: num(def.duration, num(params.duration, DEFAULT_DURATION)),
        delay: num(def.delay, num(params.delay, 0)),
        easing: resolveEasing(def.easing ?? params.easing),
        // intro: hold frame 0 during delay, then hand back to the stylesheet.
        // outro: hold the last (hidden) frame until the node is detached.
        fill: reverse ? "both" : "backwards",
        direction: reverse ? "reverse" : "normal"
      });
      return anim.finished.catch(() => {
      }).then(() => def.cleanup?.());
    }
    const duration = num(params.duration, DEFAULT_DURATION);
    const delay = num(params.delay, 0);
    const easing = resolveEasing(params.easing, "ease");
    const fill = reverse ? "both reverse" : "backwards";
    return new Promise((resolve2) => {
      let done = false;
      const finish = (event) => {
        if (done || event && event.target !== node) {
          return;
        }
        done = true;
        clearTimeout(timer);
        node.removeEventListener("animationend", finish);
        node.removeEventListener("animationcancel", finish);
        if (!reverse) {
          node.style.animation = "";
        }
        resolve2();
      };
      node.addEventListener("animationend", finish);
      node.addEventListener("animationcancel", finish);
      const timer = setTimeout(finish, duration + delay + 50);
      node.style.animation = `${name} ${duration}ms ${easing} ${delay}ms ${fill}`;
    });
  }
  function measureFlip(nodes2) {
    const entries = [];
    for (const node of nodes2 || []) {
      if (!node?.isConnected || node._fezLeaving || !node._fezAnimate) {
        continue;
      }
      entries.push({ node, rect: node.getBoundingClientRect(), spec: node._fezAnimate });
    }
    return entries;
  }
  function playFlip(entries) {
    if (!entries?.length || reducedMotion()) {
      return;
    }
    const live = entries.filter(
      ({ node }) => node.isConnected && !node._fezLeaving && typeof node.animate === "function"
    );
    for (const { node } of live) {
      node._fezFlipAnim?.cancel();
    }
    const moves = [];
    for (const { node, rect, spec } of live) {
      const next = node.getBoundingClientRect();
      const dx = rect.left - next.left;
      const dy = rect.top - next.top;
      if (Math.abs(dx) >= 0.5 || Math.abs(dy) >= 0.5) {
        moves.push({ node, spec, dx, dy, base: baseValue(computed(node), "transform") });
      }
    }
    for (const { node, spec, dx, dy, base } of moves) {
      const p = spec.params || {};
      const anim = node.animate(
        [{ transform: `${base} translate(${dx}px, ${dy}px)`.trim() }, { transform: base || "none" }],
        {
          duration: num(p.duration, DEFAULT_DURATION),
          delay: num(p.delay, 0),
          easing: resolveEasing(p.easing, "cubicOut"),
          fill: "backwards"
        }
      );
      node._fezFlipAnim = anim;
      anim.finished.catch(() => {
      }).then(() => {
        if (node._fezFlipAnim === anim) {
          node._fezFlipAnim = null;
        }
      });
    }
  }
  var SIZE_AXES = { height: ["height"], width: ["width"], size: ["width", "height"] };
  function animateSize(node, spec) {
    if (typeof spec === "string") {
      spec = parseTransition(spec);
    }
    const axes = SIZE_AXES[spec?.name];
    if (!axes || !node || node.nodeType !== 1) {
      return false;
    }
    node._fezSize = { axes, params: spec.params || {} };
    if (node._fezSizeObserver || typeof ResizeObserver !== "function") {
      return true;
    }
    let last = null;
    const observer2 = new ResizeObserver(() => {
      const rect = node.getBoundingClientRect();
      const prev = last;
      last = { width: rect.width, height: rect.height };
      if (prev) {
        playSize(node, prev, last, observer2);
      }
    });
    node._fezSizeObserver = observer2;
    observer2.observe(node);
    return true;
  }
  function playSize(node, prev, next, observer2) {
    if (!node.isConnected || node._fezLeaving || reducedMotion()) {
      return;
    }
    if (typeof node.animate !== "function") {
      return;
    }
    const cs = computed(node);
    const px = (v) => parseFloat(v) || 0;
    const inset = cs.boxSizing === "border-box" ? { width: 0, height: 0 } : {
      width: px(cs.paddingLeft) + px(cs.paddingRight) + px(cs.borderLeftWidth) + px(cs.borderRightWidth),
      height: px(cs.paddingTop) + px(cs.paddingBottom) + px(cs.borderTopWidth) + px(cs.borderBottomWidth)
    };
    const { axes, params } = node._fezSize;
    const from = {};
    const to = {};
    let changed = false;
    for (const axis of axes) {
      if (Math.abs(prev[axis] - next[axis]) < 0.5) {
        continue;
      }
      from[axis] = `${Math.max(0, prev[axis] - inset[axis])}px`;
      to[axis] = `${Math.max(0, next[axis] - inset[axis])}px`;
      changed = true;
    }
    if (!changed) {
      return;
    }
    observer2.unobserve(node);
    const prevOverflow = node.style.overflow;
    node.style.overflow = "hidden";
    const anim = node.animate([from, to], {
      duration: num(params.duration, DEFAULT_DURATION),
      delay: num(params.delay, 0),
      easing: resolveEasing(params.easing, "cubicOut"),
      fill: "backwards"
    });
    node._fezSizeAnim = anim;
    anim.finished.catch(() => {
    }).then(() => {
      if (node._fezSizeAnim === anim) {
        node._fezSizeAnim = null;
      }
      node.style.overflow = prevOverflow;
      observer2.observe(node);
    });
  }

  // src/fez/instance.js
  var BOOLEAN_ATTR_SELECTOR = [...BOOLEAN_ATTRS].map((name) => `[${name}]`).join(",");
  var methodNames = /* @__PURE__ */ new WeakMap();
  function methodsOf(proto) {
    let names = methodNames.get(proto);
    if (!names) {
      names = [];
      const seen = /* @__PURE__ */ new Set(["constructor"]);
      for (let p = proto; p && p !== Object.prototype; p = Object.getPrototypeOf(p)) {
        for (const name of Object.getOwnPropertyNames(p)) {
          if (seen.has(name)) {
            continue;
          }
          seen.add(name);
          if (p === FezBase.prototype && name.startsWith("fez")) {
            continue;
          }
          if (typeof Object.getOwnPropertyDescriptor(p, name).value === "function") {
            names.push(name);
          }
        }
      }
      methodNames.set(proto, names);
    }
    return names;
  }
  var SLOT_VALUE_RE = /^\s*Fez\((\d+)\)\.fezGlobals\.value\((\d+)\)\s*$/;
  var POINTER_RE = /^\s*Fez\._\.POINTER\[(\d+)\]\s*$/;
  var pathKeys = (path) => path.match(/[^.[\]'"\s]+/g) || [];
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
  function setNodeValue(node, data) {
    if (!["INPUT", "TEXTAREA", "SELECT"].includes(node.nodeName)) {
      node.innerHTML = data;
    } else if (node.type === "checkbox") {
      node.checked = !!data;
    } else if (node.type === "radio") {
      node.checked = node.value === String(data);
    } else {
      node.value = data;
    }
  }
  function bindFezOn(node) {
    node._fezOn ||= /* @__PURE__ */ new Set();
    for (const entry of node.getAttribute("fez-on").split(" ").slice(1)) {
      const type = entry.slice(0, entry.indexOf(":"));
      if (type && !node._fezOn.has(type)) {
        node._fezOn.add(type);
        node.addEventListener(type, dispatchFezOn);
      }
    }
  }
  function dispatchFezOn(event) {
    const [uid, ...entries] = (this.getAttribute("fez-on") || "").split(" ");
    const prefix = `${event.type}:`;
    const entry = entries.find((e) => e.startsWith(prefix));
    const handler = entry && Fez._.instances.get(Number(uid))?.fezGlobals.handler(Number(entry.slice(prefix.length)));
    if (handler && handler.call(this, event) === false) {
      event.preventDefault();
    }
  }
  var WINDOW_EVENTS = /* @__PURE__ */ new Set([
    "resize",
    "scroll",
    "load",
    "beforeunload",
    "unload",
    "pagehide",
    "pageshow",
    "hashchange",
    "popstate",
    "online",
    "offline",
    "message",
    "storage",
    "orientationchange",
    "error"
  ]);
  var PROPS_ATTR = "fez-props";
  var PROPS_ATTR_MAX_STRING = 60;
  function unwrapStoreValue(value) {
    value = unwrapStore(value);
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) {
        const raw = storeTargets.get(value[i]);
        if (raw) {
          value[i] = raw;
        }
      }
    } else if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
      for (const key in value) {
        const raw = storeTargets.get(value[key]);
        if (raw) {
          value[key] = raw;
        }
      }
    }
    return value;
  }
  function formatPropsAttr(props) {
    const parts = [];
    for (const [key, value] of Object.entries(props || {})) {
      let text;
      if (value === null) {
        text = "null";
      } else if (value === void 0) {
        text = "undefined";
      } else if (typeof value === "function") {
        text = "()=>{}";
      } else if (Array.isArray(value)) {
        text = "[]";
      } else if (typeof value === "object") {
        text = "{}";
      } else {
        text = String(value).replace(/\s+/g, " ").trim();
        if (text.length > PROPS_ATTR_MAX_STRING) {
          text = text.slice(0, PROPS_ATTR_MAX_STRING) + "\u2026";
        }
      }
      parts.push(`${key}: ${text}`);
    }
    return parts.join("; ");
  }
  var FezBase = class _FezBase {
    // ===========================================================================
    // STATIC METHODS
    // ===========================================================================
    static nodeName = "div";
    /**
     * Extract props from a DOM node's attributes
     * Handles :attr syntax for evaluated expressions and data-props JSON.
     * Every path runs through castProps() so PROPS schema coercion and defaults
     * apply on connect, keyed refresh and <fez-component> passthrough alike.
     */
    static getProps(node, newNode) {
      const tagName = node.tagName?.toLowerCase();
      if (node.props) {
        return this.castProps(node.props, tagName);
      }
      let attrs = {};
      let evaluated;
      for (const name of node.getAttributeNames()) {
        if (name[0] === ":") {
          (evaluated ||= []).push(name);
        } else if (name !== "fez-slot") {
          attrs[name] = node.getAttribute(name);
        }
      }
      for (const key of evaluated || []) {
        const val = node.getAttribute(key);
        const slot = val.match(SLOT_VALUE_RE);
        const pointer = !slot && val.match(POINTER_RE);
        try {
          attrs[key.slice(1)] = slot ? Fez._.instances.get(Number(slot[1]))?.fezGlobals.value(Number(slot[2])) : pointer ? Fez._.POINTER[pointer[1]] : evaluate(`${key}="${val}"`, `return (${val})`).bind(newNode)();
        } catch (e) {
          Fez.onError("attr", `<${tagName}> Error evaluating ${key}="${val}": ${e.message}`);
        }
      }
      if (attrs["data-props"]) {
        let data = attrs["data-props"];
        if (typeof data === "object") {
          attrs = data;
        } else {
          if (data[0] !== "{") {
            data = decodeURIComponent(data);
          }
          try {
            attrs = JSON.parse(data);
          } catch (e) {
            Fez.onError("props", `<${tagName}> Invalid JSON in data-props: ${e.message}`);
          }
        }
      } else if (attrs["data-json-template"]) {
        const source = newNode.previousElementSibling;
        const data = source?.textContent;
        if (data) {
          try {
            attrs = JSON.parse(data);
            source.remove();
          } catch (e) {
            Fez.onError("props", `<${tagName}> Invalid JSON in template: ${e.message}`);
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
      const name = typeof this.nodeName === "function" ? this.nodeName(node) : this.nodeName;
      return document.createElement(name || "div");
    }
    /**
     * Normalized PROPS schema for this class: shorthand `name: String` becomes
     * `{ type: String }`. Memoized per class (own property, so subclasses with
     * their own PROPS do not inherit a parent's cache).
     */
    static propsSchema() {
      if (Object.prototype.hasOwnProperty.call(this, "_propsSchema")) {
        return this._propsSchema;
      }
      const raw = this.PROPS;
      let schema = null;
      if (raw && typeof raw === "object") {
        schema = {};
        for (const [name, spec] of Object.entries(raw)) {
          schema[name] = spec && typeof spec === "object" && !Array.isArray(spec) ? spec : { type: spec };
        }
      }
      Object.defineProperty(this, "_propsSchema", {
        value: schema,
        writable: true,
        configurable: true
      });
      return schema;
    }
    /** The PROPS names, memoized per class like propsSchema */
    static propsNames() {
      if (!Object.prototype.hasOwnProperty.call(this, "_propsNames")) {
        Object.defineProperty(this, "_propsNames", {
          value: Object.keys(this.propsSchema() || {}),
          writable: true,
          configurable: true
        });
      }
      return this._propsNames;
    }
    /**
     * True when a value already is what the PROPS entry declares, so coercion
     * (and the transform in castProp) has nothing left to do.
     */
    static matchesType(value, type) {
      if (value === null || value === void 0) {
        return false;
      }
      if (type === Array) {
        return Array.isArray(value);
      }
      if (type === Object) {
        return typeof value === "object" && !Array.isArray(value);
      }
      if (type === Number) {
        return typeof value === "number";
      }
      if (type === Boolean) {
        return typeof value === "boolean";
      }
      if (type === String) {
        return typeof value === "string";
      }
      if (type === Date) {
        return value instanceof Date;
      }
      if (type === Function) {
        return typeof value === "function";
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
      if (value && typeof value === "object" && [Object.prototype, null].includes(Object.getPrototypeOf(value))) {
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
        Fez.onError("props", `<${tagName || "fez"}> prop "${name}": ${msg}`);
        failed = true;
        return void 0;
      };
      const show = (v2) => typeof v2 === "string" ? JSON.stringify(v2) : String(v2);
      let v = value;
      const type = spec.type;
      const transform = typeof spec.default === "function" && type !== Function && spec.default.length > 0 ? spec.default : null;
      if (transform && !(typeof v !== "string" && _FezBase.matchesType(v, type))) {
        try {
          v = transform(v === null ? void 0 : v, name);
        } catch (e) {
          v = fail(`default(${show(value)}) failed: ${e.message}`);
        }
      }
      if (v === null || v === void 0) {
        v = void 0;
      } else if (type === String) {
        v = String(v);
      } else if (type === Number) {
        const n2 = typeof v === "number" ? v : Number(String(v).trim());
        v = Number.isNaN(n2) || String(v).trim() === "" ? fail(`expected Number, got ${show(v)}`) : n2;
      } else if (type === Boolean) {
        v = _FezBase.toBoolean(v, name);
      } else if (type === Array || type === Object) {
        if (typeof v === "string") {
          const str = v.trim();
          try {
            v = str === "" ? void 0 : JSON.parse(str);
          } catch (e) {
            v = fail(`invalid JSON ${show(v)}: ${e.message}`);
          }
        }
        if (v !== void 0) {
          const ok = type === Array ? Array.isArray(v) : typeof v === "object" && !Array.isArray(v);
          if (!ok) {
            v = fail(`expected ${type.name}, got ${show(value)}`);
          }
        }
      } else if (type === Function) {
        if (typeof v === "string") {
          v = v.trim() === "" ? void 0 : Fez.getFunction(v);
        } else if (typeof v !== "function") {
          v = fail(`expected Function (pass it with :${name}="..."), got ${show(v)}`);
        }
      } else if (type === Date) {
        if (!(v instanceof Date)) {
          const str = String(v).trim();
          const d = new Date(/^-?\d+(\.\d+)?$/.test(str) ? Number(str) : str);
          v = Number.isNaN(d.getTime()) ? fail(`expected Date, got ${show(v)}`) : d;
        } else if (Number.isNaN(v.getTime())) {
          v = fail("expected Date, got Invalid Date");
        }
      } else if (typeof type === "function") {
        try {
          v = type(v, name);
        } catch (e) {
          v = fail(e.message);
        }
      }
      if (v === void 0 && spec.required) {
        fail("is required");
      }
      if (v !== void 0 && Array.isArray(spec.enum) && !spec.enum.includes(v)) {
        v = fail(`expected one of ${spec.enum.map(show).join(", ")}, got ${show(v)}`);
      }
      if (v === void 0 && spec.default !== void 0 && !transform) {
        v = typeof spec.default === "function" && type !== Function ? spec.default() : _FezBase.cloneShallow(spec.default);
      }
      if (v === void 0 && type === Boolean) {
        v = false;
      }
      if (v === void 0 && !spec.required && !failed) {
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
        if (v !== void 0) {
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
      if (typeof value === "boolean") {
        return value;
      }
      if (typeof value === "number") {
        return value !== 0;
      }
      const s = String(value).trim().toLowerCase();
      if (s === "" || s === name) {
        return true;
      }
      if (["false", "0", "off", "no", "null", "undefined"].includes(s)) {
        return false;
      }
      return Fez.util.isTrue(s);
    }
    /**
     * Get form data from closest/child form
     */
    static formData(node) {
      const formNode = node.closest("form") || node.querySelector("form");
      if (!formNode) {
        Fez._.consoleLog("No form found for formData()");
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
    constructor() {
    }
    n = n;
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
      this._props = this.fezReactiveStore(
        this._propsRaw,
        () => {
          this.fezSyncPropsAttr();
          if (this._fezSilent) {
            return;
          }
          this.fezScheduleRender();
        },
        { shallow: true }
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
      const name = this.fezName || this.root?.tagName?.toLowerCase() || "unknown";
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
    init() {
    }
    onMount() {
    }
    beforeRender() {
    }
    afterRender() {
    }
    onDestroy() {
    }
    onStateChange() {
    }
    onGlobalStateChange() {
    }
    onRefresh() {
    }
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
      for (const key of /* @__PURE__ */ new Set([...Object.keys(prevProps), ...Object.keys(nextProps)])) {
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
      if (this._destroyed) {
        return;
      }
      this._destroyed = true;
      const callbacks = this._onDestroyCallbacks;
      this._onDestroyCallbacks = null;
      callbacks?.forEach((callback) => {
        try {
          callback();
        } catch (e) {
          this.fezError("destroy", `Error in cleanup callback: ${e.message}`, e);
        }
      });
      for (const n2 of this._fezUseNodes || []) {
        try {
          n2._fezUse.destroy?.();
        } catch (e) {
          this.fezError("destroy", `Error in fez:use destroy: ${e.message}`, e);
        }
      }
      this._fezUseNodes = null;
      try {
        this.onDestroy();
      } catch (e) {
        this.fezError("destroy", `Error in onDestroy: ${e.message}`, e);
      }
      this.onDestroy = () => {
      };
      this.fezGlobals.clear();
      const handle = this.class?.GLOBAL;
      if (handle && window[handle] === this) {
        delete window[handle];
      }
      Fez._.instances?.delete(this.UID);
      if (this.root) {
        this.root.fez = void 0;
      }
      this.root = void 0;
    }
    /**
     * Add a cleanup callback for destroy. Returns a function that drops it, for
     * resources released early (a fired timeout, a disposed listener).
     */
    addOnDestroy(callback) {
      (this._onDestroyCallbacks ||= /* @__PURE__ */ new Set()).add(callback);
      return () => this._onDestroyCallbacks?.delete(callback);
    }
    // ===========================================================================
    // RENDERING
    // ===========================================================================
    /**
     * Parse HTML and replace fez. references
     */
    fezParseHtml(text) {
      const base = this.fezHtmlRoot.replaceAll('"', "&quot;");
      text = text.replace(
        /\bon[a-z]+=(["'])([\s\S]*?)\1/gi,
        (attr) => attr.replace(/\bfez\.(\w)/g, `${base}$1`)
      ).replace(/>[ \t]*\r?\n[ \t]*</g, "><");
      return text.trim();
    }
    /**
     * Schedule work on next animation frame (debounced by name)
     */
    fezNextTick(func, name) {
      const schedule = document.hidden ? (fn) => setTimeout(fn, 0) : window.requestAnimationFrame;
      if (name) {
        this._nextTicks ||= {};
        this._nextTicks[name] ||= schedule(() => {
          this._nextTicks[name] = null;
          try {
            func.call(this);
          } finally {
            if (name === "fezRender") {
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
      return new Promise((resolve2) => (this._fezTickWaiters ||= []).push(resolve2));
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
      if (typeof key === "function") {
        [key, fn, deps] = [Symbol("task"), key, fn];
      }
      const tasks = this._fezTasks ||= /* @__PURE__ */ new Map();
      if (tasks.size === 0) {
        this.addOnDestroy(() => {
          tasks.forEach((t2) => t2.controller?.abort());
          tasks.clear();
        });
      }
      tasks.get(key)?.controller?.abort();
      const t = { fn, deps, args: null, controller: null, promise: null };
      tasks.set(key, t);
      this._fezTaskRun(key, t, deps?.() || []);
      if (this._fezRendered && !this._isRendering) {
        this.fezScheduleRender();
      }
      const complete = () => {
        const p = t.promise;
        return p.then(
          (value) => t.promise === p ? value : complete(),
          (error) => {
            if (t.promise !== p) {
              return complete();
            }
            throw error;
          }
        );
      };
      return {
        run: () => tasks.get(key) === t ? this._fezTaskRun(key, t, t.deps?.() || []) : t.promise,
        abort: () => t.controller?.abort(),
        get complete() {
          return complete();
        }
      };
    }
    _fezTaskRun(key, t, args) {
      t.controller?.abort();
      const controller = t.controller = new AbortController();
      t.args = args;
      const { signal } = controller;
      const promise = t.promise = new Promise(
        (resolve2, reject) => queueMicrotask(() => {
          if (signal.aborted) {
            reject(signal.reason);
            return;
          }
          try {
            resolve2(t.fn(args, { signal }));
          } catch (error) {
            reject(error);
          }
        })
      );
      const settled = () => {
        if (t.controller === controller) {
          t.controller = null;
        }
      };
      const keyed = typeof key === "string";
      promise.then(settled, (error) => {
        settled();
        if (controller.signal.aborted) {
          return;
        }
        if (!keyed || !this._fezReadsAll && !this._fezReads?.has(key)) {
          const name = keyed ? `task "${key}"` : "task";
          this.fezError("task", `${name} failed: ${error?.message || error}`, error);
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
      waiters?.forEach((resolve2) => resolve2());
    }
    /**
     * Context for descendants, Svelte's setContext / getContext in one call:
     * this.context('theme', value) provides it here, this.context('theme') reads
     * it from the nearest component up the tree (this one included). Read it in
     * init(); it is not reactive - provide an object, or use globalState.
     */
    context(key, ...value) {
      if (value.length) {
        (this._fezContext ||= /* @__PURE__ */ new Map()).set(key, value[0]);
        return value[0];
      }
      for (let node = this.root; node; node = node.parentElement) {
        if (node.fez?._fezContext?.has(key)) {
          return node.fez._fezContext.get(key);
        }
      }
      return void 0;
    }
    /**
     * Hand an error to the nearest ancestor component that defines onError(error,
     * component) - an error boundary. Returns true when one took it.
     */
    fezBubbleError(error) {
      for (let node = this.root?.parentElement; node; node = node.parentElement) {
        const boundary = node.fez;
        if (boundary && !boundary._destroyed && typeof boundary.onError === "function") {
          try {
            boundary.onError(error, this);
            return true;
          } catch (e) {
            error = e;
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
      this.fezNextTick(this.fezRender, "fezRender");
    }
    /**
     * Render the component template to DOM
     * Uses component-aware DOM differ with hash-based skip
     */
    fezRender(template) {
      template ||= this.fezHtmlFunc || this.class?.fezHtmlFunc;
      if (!template || !this.root) {
        return;
      }
      if (this._fezStateDisabled && this._fezRendered) {
        return;
      }
      this._fezRendered = true;
      this._isRendering = true;
      try {
        this.noChangeStateTrigger(() => this.fezRenderPass(template));
      } catch (error) {
        if (!this.fezBubbleError(error)) {
          throw error;
        }
      } finally {
        this._isRendering = false;
        this.fezGlobals.abortRender();
      }
    }
    fezRenderPass(template) {
      this._fezReads = /* @__PURE__ */ new Set();
      this._fezReadsAll = false;
      this._fezGlobalReads = /* @__PURE__ */ new Set();
      this._fezGlobalReadsAll = false;
      this.beforeRender();
      this.fezCheckTasks();
      const newNode = this.class.createRootNode(this.root);
      this.fezGlobals.beginRender();
      let renderedTpl;
      if (Array.isArray(template)) {
        if (template[0] instanceof Node) {
          template.forEach((n2) => newNode.appendChild(n2));
        } else {
          renderedTpl = template.join("");
        }
      } else if (typeof template === "string") {
        const name = this.root?.tagName?.toLowerCase();
        renderedTpl = Fez._.createTemplate(template, { name })(this);
      } else if (typeof template === "function") {
        renderedTpl = template(this);
      }
      if (renderedTpl === null) {
        const error = this._fezTemplateError;
        this._fezTemplateError = null;
        this.fezBubbleError(error);
        return;
      }
      let html = null;
      if (renderedTpl) {
        if (renderedTpl instanceof DocumentFragment || renderedTpl instanceof Node) {
          newNode.appendChild(renderedTpl);
        } else {
          html = this.fezParseHtml(renderedTpl);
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
      const flip = measureFlip(this._fezFlipNodes);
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
          if (node.tagName === "INPUT" || node.tagName === "TEXTAREA" || node.tagName === "SELECT") {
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
      const saved = /* @__PURE__ */ new Map();
      const directives = this.class.fezDirectives;
      if (directives && !directives.has("fez-this") && !directives.has("fez-bind")) {
        return saved;
      }
      for (const el of this.fezOwnInputs()) {
        if (el._fezThisName && el.type !== "file") {
          saved.set(el.id || el._fezThisName, {
            value: el.value,
            checked: el.checked,
            defaultValue: el.defaultValue,
            defaultChecked: el.defaultChecked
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
    fezRunAction(value, n2) {
      const slot = value.match(/^@(\d+):(\d+)$/);
      if (slot) {
        return Fez._.instances.get(Number(slot[1]))?.fezGlobals.handler(Number(slot[2]))?.(n2);
      }
      if (value.includes("=>")) {
        return Fez.getFunction(value)(n2);
      }
      if (value.includes(".")) {
        return Fez.getFunction(value).bind(n2)();
      }
      const target = this[value];
      if (typeof target === "function") {
        return target(n2);
      }
      this.fezError("fez-use", `"${value}" is not a function`);
    }
    /**
     * Post-render processing for fez-* attributes
     */
    fezRenderPostProcess() {
      const liveSlot = this.class.fezSlotLive ? this.fezOwnSlot() : null;
      const directives = this.class.fezDirectives;
      const fetchAttr = (name, func) => {
        if (directives && !directives.has(name)) {
          return;
        }
        this.root.querySelectorAll(`*[${name}]`).forEach((n2) => {
          if (liveSlot?.contains(n2)) {
            return;
          }
          const value = n2.getAttribute(name);
          n2.removeAttribute(name);
          if (value) {
            func.bind(this)(value, n2);
          }
        });
      };
      if (!directives || directives.has("fez-on")) {
        this.root.querySelectorAll("[fez-on]").forEach(bindFezOn);
      }
      fetchAttr("fez-this", (value, n2) => {
        setPath(this._stateRaw, value, n2);
        n2._fezThisName = value;
      });
      fetchAttr("fez-use", (value, n2) => {
        if (n2._fezUse) {
          n2._fezUse.update?.(n2);
          return;
        }
        const result = this.fezRunAction(value, n2);
        n2._fezUse = typeof result === "function" ? { destroy: result } : result || {};
        (this._fezUseNodes ||= /* @__PURE__ */ new Set()).add(n2);
      });
      for (const n2 of this._fezUseNodes || []) {
        if (!this.root.contains(n2)) {
          this._fezUseNodes.delete(n2);
          n2._fezUse.destroy?.();
        }
      }
      fetchAttr("fez-class", (value, n2) => {
        const classes = value.split(/\s+/);
        const lastClass = classes.pop();
        classes.forEach((c) => n2.classList.add(c));
        if (lastClass) {
          setTimeout(() => {
            n2.classList.add(lastClass);
          }, 1);
        }
      });
      this._fezFlipNodes = [];
      fetchAttr("fez-animate", (value, n2) => {
        const spec = parseTransition(value);
        if (animateSize(n2, spec)) {
          return;
        }
        for (const axis of ["height", "width", "size"]) {
          if (spec.params[axis] === true) {
            animateSize(n2, { name: axis, params: spec.params });
          }
        }
        n2._fezAnimate = spec;
        this._fezFlipNodes.push(n2);
      });
      fetchAttr("fez-transition", (value, n2) => {
        const spec = parseTransition(value);
        if (!n2.hasAttribute("fez-out")) {
          n2._fezOut = spec;
        }
        if (n2.hasAttribute("fez-in") || n2._fezIn) {
          return;
        }
        n2._fezIn = true;
        runTransition(n2, spec, "in");
      });
      fetchAttr("fez-in", (value, n2) => {
        if (n2._fezIn) {
          return;
        }
        n2._fezIn = true;
        runTransition(n2, parseTransition(value), "in");
      });
      fetchAttr("fez-out", (value, n2) => {
        n2._fezOut = parseTransition(value);
      });
      fetchAttr("fez-bind", (text, n2) => {
        if (["INPUT", "SELECT", "TEXTAREA"].includes(n2.nodeName)) {
          const value = getPath(this, text);
          const type = n2.type.toLowerCase();
          const isCb = type === "checkbox";
          const isRadio = type === "radio";
          if (n2._fezBind === void 0) {
            const eventName = n2.nodeName === "SELECT" || isCb || isRadio ? "change" : "input";
            n2.addEventListener(
              eventName,
              () => setPath(this, n2._fezBind, isCb ? n2.checked : n2.value)
            );
          }
          n2._fezBind = text;
          setNodeValue(n2, value);
          n2._fezThisName = isRadio ? `${text}=${n2.value}` : text;
        } else {
          this.fezError(
            "fez-bind",
            `Can't bind "${text}" to ${n2.nodeName} (needs INPUT, SELECT or TEXTAREA)`
          );
        }
      });
      if (directives && !directives.has("boolean")) {
        return;
      }
      this.root.querySelectorAll(BOOLEAN_ATTR_SELECTOR).forEach((n2) => {
        for (const attr of BOOLEAN_ATTRS) {
          if (!n2.hasAttribute(attr)) {
            continue;
          }
          const value = n2.getAttribute(attr);
          if (["false", "null", "undefined"].includes(value)) {
            n2.removeAttribute(attr);
            n2[attr] = false;
          } else {
            n2.setAttribute(attr, attr);
          }
        }
      });
    }
    /**
     * Move compiler-generated key markers off the DOM attribute surface.
     */
    fezPromoteInternalKeys(node) {
      node.querySelectorAll?.("[fez-key]").forEach((el) => {
        el._fezKey = el.getAttribute("fez-key");
        el.removeAttribute("fez-key");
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
      const newSlot = newNode.querySelector(".fez-slot");
      if (newSlot) {
        this._fezSlotInitialized = true;
        this._fezSlotNodes.forEach((child) => {
          newSlot.appendChild(child);
        });
        if (newSlot.hasAttribute("unwrap")) {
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
      return [...this.root?.querySelectorAll(".fez-slot") || []].find(
        (el) => el.parentElement?.closest(".fez") === this.root
      ) || null;
    }
    // ===========================================================================
    // REACTIVE STATE
    // ===========================================================================
    /**
     * Register component: setup state and bind methods. CSS is registered once
     * per class in connect().
     */
    fezRegister() {
      if (this.class.fezSlotUnwrap) {
        this._fezStateDisabled = true;
      }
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
        const raw = this._propsRaw?.[name];
        if (raw === void 0) {
          continue;
        }
        const key = typeof spec.state === "string" ? spec.state : name;
        this._stateRaw[key] = _FezBase.cloneShallow(raw);
      }
    }
    /**
     * Create a reactive store that triggers re-renders on changes
     */
    fezReactiveStore(obj, handler, options = {}) {
      obj ||= {};
      handler ||= (o, k, v, oldValue, rootKey) => {
        if (this._fezSilent) {
          return;
        }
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
        if (this._fezStateDisabled) {
          console.error(
            `Fez: <${this.fezName}> uses <slot unwrap /> and renders once, state.${rootKey} is rendered and cannot change`
          );
          return;
        }
        this.fezScheduleRender();
      };
      const fez = this;
      function shouldProxy(obj2) {
        if (typeof obj2 !== "object" || obj2 === null) {
          return false;
        }
        if (obj2.nodeType) {
          return false;
        }
        if (Array.isArray(obj2)) {
          return true;
        }
        const proto = Object.getPrototypeOf(obj2);
        return proto === Object.prototype || proto === null;
      }
      const wrappers = /* @__PURE__ */ new Map();
      function createReactive(obj2, handler2, rootKey, parent = null) {
        obj2 = unwrapStore(obj2);
        if (!shouldProxy(obj2)) {
          return obj2;
        }
        const isRoot = rootKey === void 0;
        let byTarget;
        if (!isRoot) {
          byTarget = wrappers.get(rootKey);
          if (!byTarget) {
            wrappers.set(rootKey, byTarget = /* @__PURE__ */ new WeakMap());
          }
          const hit = byTarget.get(obj2);
          if (hit) {
            hit.node.parent = parent;
            return hit.proxy;
          }
        }
        const node = { target: obj2, parent };
        const track = (property) => {
          if (isRoot && fez._isRendering && typeof property !== "symbol") {
            fez._fezReads?.add(property);
          }
        };
        const changed = (target, property, value, currentValue) => {
          bumpStoreVersions(node);
          handler2(target, property, value, currentValue, isRoot ? property : rootKey);
        };
        const proxy = new Proxy(obj2, {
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
            if (!Object.prototype.hasOwnProperty.call(target, property)) {
              return true;
            }
            const currentValue = target[property];
            const result = Reflect.deleteProperty(target, property);
            changed(target, property, void 0, currentValue);
            return result;
          },
          get(target, property, receiver) {
            track(property);
            const value = Reflect.get(target, property, receiver);
            if (!options.shallow && shouldProxy(value)) {
              return createReactive(value, handler2, isRoot ? property : rootKey, node);
            }
            return value;
          },
          has(target, property) {
            track(property);
            return Reflect.has(target, property);
          },
          ownKeys(target) {
            if (isRoot && fez._isRendering) {
              fez._fezReadsAll = true;
            }
            return Reflect.ownKeys(target);
          }
        });
        storeTargets.set(proxy, obj2);
        byTarget?.set(obj2, { proxy, node });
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
      return typeof selector === "string" ? this.root ? this.root.querySelector(selector) : null : selector;
    }
    /**
     * Get or set node value (input/textarea/select or innerHTML)
     */
    val(selector, data) {
      const node = this.find(selector);
      if (!node) {
        return void 0;
      }
      if (typeof data !== "undefined") {
        setNodeValue(node, data);
        return void 0;
      }
      return ["INPUT", "TEXTAREA", "SELECT"].includes(node.nodeName) ? node.value : node.innerHTML;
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
      if (typeof value === "undefined") {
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
      if (value === null || value === void 0) {
        this.root.removeAttribute(name);
      } else {
        this.root.setAttribute(name, value);
      }
      const cast = this.class.castProp(name, value ?? void 0, this.fezName);
      this.props[name] = cast;
      const spec = this.class.propsSchema?.()?.[name];
      if (spec?.state) {
        this.state[typeof spec.state === "string" ? spec.state : name] = _FezBase.cloneShallow(cast);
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
      if (key && typeof key === "object") {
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
        if (value !== void 0) {
          if (name === "class") {
            const klass = this.root.getAttribute(name, value);
            if (klass) {
              value = [klass, value].join(" ");
            }
          }
          if (typeof value === "string") {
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
        inNode.classList.add("fez");
        inNode.classList.add(`${this.fezName}-fez`);
        inNode.fez = this;
        if (this.attr("id")) {
          inNode.setAttribute("id", this.attr("id"));
        }
        this.root.replaceChildren(inNode);
      }
      const node = this.root;
      const parent = node.parentNode;
      const nodes2 = inNode ? [inNode] : this.childNodes();
      if (parent) {
        nodes2.slice().reverse().forEach((el) => parent.insertBefore(el, node.nextSibling));
      }
      node.remove();
      this.root = inNode || void 0;
      return nodes2;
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
      if (typeof target === "string") {
        [target, eventName, handler, opts] = [
          WINDOW_EVENTS.has(target) ? window : document,
          target,
          eventName,
          handler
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
      const observer2 = new ResizeObserver(throttledFunc);
      observer2.observe(el);
      func.call(this, el.getBoundingClientRect(), el);
      this.addOnDestroy(() => {
        observer2.disconnect();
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
      if (typeof func === "number") {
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
      target ||= document.createElement("template");
      while (source.firstChild) {
        target.appendChild(source.firstChild);
      }
      return target;
    }
  };

  // src/fez/utils/css_inject.js
  var injected = /* @__PURE__ */ new Set();
  var chunks = [];
  var statements = [];
  var STATEMENT_LINE = /^@(import|layer)\b[^{]*;$/;
  var sheet = null;
  var headSheet = null;
  var cssHash = (text) => {
    let hash2 = 11;
    for (let i = 0; i < text.length; i++) {
      hash2 = 101 * hash2 + text.charCodeAt(i) >>> 0;
    }
    return "fez-" + hash2.toString(36);
  };
  var ensureStyleNode = () => {
    if (sheet && sheet.isConnected) {
      return { node: sheet, rebuilt: false };
    }
    const existing = document.getElementById("fez-css");
    if (existing) {
      sheet = existing;
      return { node: existing, rebuilt: false };
    }
    sheet = document.createElement("style");
    sheet.id = "fez-css";
    for (const chunk of chunks) {
      sheet.appendChild(document.createTextNode(`${chunk}
`));
    }
    document.head.appendChild(sheet);
    return { node: sheet, rebuilt: true };
  };
  var ensureHeadNode = (main) => {
    if (!(headSheet && headSheet.isConnected)) {
      headSheet = document.getElementById("fez-css-head");
    }
    if (!headSheet) {
      headSheet = document.createElement("style");
      headSheet.id = "fez-css-head";
    }
    if (headSheet.nextSibling !== main) {
      main.parentNode.insertBefore(headSheet, main);
    }
    headSheet.textContent = statements.join("\n");
  };
  var injectCss = (text) => {
    const key = cssHash(text);
    if (injected.has(key)) {
      return key;
    }
    injected.add(key);
    const lines = text.split("\n");
    let rules = 0;
    for (; rules < lines.length && /^@(import|layer|charset)\b[^{]*;$/.test(lines[rules]); rules++) {
      if (STATEMENT_LINE.test(lines[rules]) && !statements.includes(lines[rules])) {
        statements.push(lines[rules]);
      }
    }
    text = lines.slice(rules).join("\n");
    chunks.push(text);
    try {
      const { node, rebuilt } = ensureStyleNode();
      if (!rebuilt) {
        node.appendChild(document.createTextNode(`${text}
`));
      }
      if (statements.length) {
        ensureHeadNode(node);
      }
    } catch {
    }
    return key;
  };
  var extractCss = () => [...statements, ...chunks].join("\n");

  // src/fez/utils/flatten_css.js
  var CONDITIONAL = /^@(media|supports|container|layer|scope|document|starting-style)\b/i;
  var VERBATIM = /^@(-\w+-)?(keyframes|font-face|property|counter-style|page|namespace|font-feature-values|viewport|position-try|view-transition)\b/i;
  var STATEMENT = /^@(import|charset|layer\s+[^{]*$)/i;
  function parse(css) {
    const root = { prelude: "", declarations: [], children: [] };
    const stack = [root];
    let buf = "";
    for (let i = 0; i < css.length; i++) {
      const ch = css[i];
      if (ch === "/" && css[i + 1] === "*") {
        const end = css.indexOf("*/", i + 2);
        i = end === -1 ? css.length : end + 1;
        continue;
      }
      if (ch === '"' || ch === "'") {
        let j = i + 1;
        while (j < css.length && css[j] !== ch) {
          if (css[j] === "\\") {
            j++;
          }
          j++;
        }
        buf += css.slice(i, j + 1);
        i = j;
        continue;
      }
      if (ch === "(") {
        let depth = 1;
        let j = i + 1;
        while (j < css.length && depth) {
          if (css[j] === "\\") {
            j += 2;
            continue;
          }
          if (css[j] === "(") {
            depth++;
          } else if (css[j] === ")") {
            depth--;
          }
          j++;
        }
        buf += css.slice(i, j);
        i = j - 1;
        continue;
      }
      if (ch === "{") {
        const node = { prelude: buf.trim(), declarations: [], children: [] };
        stack[stack.length - 1].children.push(node);
        stack.push(node);
        buf = "";
        continue;
      }
      if (ch === "}") {
        const tail2 = buf.trim();
        if (tail2) {
          stack[stack.length - 1].declarations.push(tail2);
        }
        buf = "";
        if (stack.length > 1) {
          stack.pop();
        }
        continue;
      }
      if (ch === ";") {
        const decl = buf.trim();
        if (decl) {
          stack[stack.length - 1].declarations.push(decl);
        }
        buf = "";
        continue;
      }
      buf += ch;
    }
    const tail = buf.trim();
    if (tail) {
      root.declarations.push(tail);
    }
    return root;
  }
  function splitSelectors(selector) {
    const parts = [];
    let depth = 0;
    let quote = null;
    let buf = "";
    for (const ch of selector) {
      if (quote) {
        if (ch === quote) {
          quote = null;
        }
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === "(" || ch === "[") {
        depth++;
      } else if (ch === ")" || ch === "]") {
        depth--;
      }
      if (ch === "," && !depth && !quote) {
        parts.push(buf.trim());
        buf = "";
      } else {
        buf += ch;
      }
    }
    if (buf.trim()) {
      parts.push(buf.trim());
    }
    return parts;
  }
  function globalEnd(sel, start) {
    let depth = 1;
    let j = start + 8;
    while (j < sel.length && depth) {
      if (sel[j] === "(") {
        depth++;
      } else if (sel[j] === ")") {
        depth--;
      }
      j++;
    }
    return j;
  }
  function expandGlobalLists(sel) {
    const start = sel.indexOf(":global(");
    if (start < 0) {
      return [sel];
    }
    const end = globalEnd(sel, start);
    const items = splitSelectors(sel.slice(start + 8, end - 1));
    const rest = expandGlobalLists(sel.slice(end));
    return items.flatMap(
      (item) => rest.map((tail) => `${sel.slice(0, start)}:global(${item})${tail}`)
    );
  }
  function unwrapGlobal(sel) {
    let out = "";
    let pos = 0;
    let start;
    while ((start = sel.indexOf(":global(", pos)) >= 0) {
      const j = globalEnd(sel, start);
      out += sel.slice(pos, start) + sel.slice(start + 8, j - 1);
      pos = j;
    }
    return (out + sel.slice(pos)).trim();
  }
  function replaceAmp(selector, parent) {
    return selector.replace(/"[^"]*"|'[^']*'|&/g, (m) => m === "&" ? parent : m);
  }
  var hasAmp = (selector) => /&/.test(selector.replace(/"[^"]*"|'[^']*'/g, ""));
  function resolve(parents, selector) {
    const out = [];
    for (const rawChild of splitSelectors(selector).flatMap(expandGlobalLists)) {
      if (/^:global\(/.test(rawChild) && !hasAmp(rawChild)) {
        const end = globalEnd(rawChild, 0);
        const head = rawChild.slice(8, end - 1).trim();
        const rest = rawChild.slice(end).trim();
        if (!rest || !parents.length) {
          out.push(unwrapGlobal(rawChild));
        } else {
          for (const parent of parents) {
            out.push(`${head} ${parent} ${unwrapGlobal(rest)}`);
          }
        }
        continue;
      }
      const child = unwrapGlobal(rawChild);
      if (!parents.length) {
        out.push(child);
        continue;
      }
      for (const parent of parents) {
        out.push(hasAmp(child) ? replaceAmp(child, parent) : `${parent} ${child}`);
      }
    }
    return out;
  }
  var scopePrelude = (name) => `@scope (.fez.${name}-fez, [fez-slot="${name}"]) to (:scope .fez > *, :scope[fez-slot="${name}"]:not(.${name}-fez).fez > *, :scope [fez-slot]:not([fez-slot="${name}"]))`;
  var SUBJECT_IN_SCOPE = ":where(:scope, :scope *)";
  var PSEUDO_ELEMENT = /^(::|:(before|after|first-line|first-letter)\b)/i;
  function inScope(selector) {
    let depth = 0;
    let quote = null;
    let pseudo = -1;
    for (let i = 0; i < selector.length; i++) {
      const ch = selector[i];
      if (quote) {
        if (ch === quote) {
          quote = null;
        }
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === "(" || ch === "[") {
        depth++;
      } else if (ch === ")" || ch === "]") {
        depth--;
      } else if (!depth && /[\s>+~]/.test(ch)) {
        pseudo = -1;
      } else if (!depth && ch === ":" && pseudo < 0 && PSEUDO_ELEMENT.test(selector.slice(i))) {
        pseudo = i;
      }
    }
    const at = pseudo < 0 ? selector.length : pseudo;
    return selector.slice(0, at) + SUBJECT_IN_SCOPE + selector.slice(at);
  }
  function emitRule(sink, conditions, selectors, declarations) {
    const body = `{${declarations.join(";")};}`;
    const scoped = sink.scope ? selectors.filter((s) => sink.scope.test(s)) : [];
    const plain = scoped.length ? selectors.filter((s) => !scoped.includes(s)) : selectors;
    if (plain.length) {
      sink.rules.push(wrap(conditions, plain.join(",") + body));
    }
    if (scoped.length) {
      sink.scoped.push(wrap(conditions, scoped.map(inScope).join(",") + body));
    }
  }
  function serialize(node, parents, conditions, sink) {
    for (const child of node.children) {
      const prelude = child.prelude;
      if (VERBATIM.test(prelude)) {
        sink.verbatim.push(wrap(conditions, `${prelude}{${stringifyRaw(child)}}`));
        continue;
      }
      if (CONDITIONAL.test(prelude)) {
        const inner = [...conditions, prelude];
        const declarations2 = takeStatements(child, sink);
        if (declarations2.length && parents.length) {
          emitRule(sink, inner, parents, declarations2);
        }
        serialize(child, parents, inner, sink);
        continue;
      }
      if (STATEMENT.test(prelude)) {
        continue;
      }
      const resolved = resolve(parents, prelude);
      const declarations = takeStatements(child, sink);
      if (declarations.length) {
        emitRule(sink, conditions, resolved, declarations);
      }
      serialize(child, resolved, conditions, sink);
    }
  }
  function takeStatements(node, sink) {
    return node.declarations.filter((d) => {
      if (STATEMENT.test(d)) {
        sink.statements.push(d);
        return false;
      }
      return true;
    });
  }
  function stringifyRaw(node) {
    let out = node.declarations.length ? node.declarations.join(";") + ";" : "";
    for (const child of node.children) {
      out += `${child.prelude}{${stringifyRaw(child)}}`;
    }
    return out;
  }
  var wrap = (conditions, inner) => conditions.reduceRight((acc, cond) => `${cond}{${acc}}`, inner);
  function flattenCss(css, { scope } = {}) {
    if (!css || !css.trim()) {
      return "";
    }
    const root = parse(css);
    const sink = {
      rules: [],
      scoped: [],
      verbatim: [],
      statements: [],
      scope: scope ? new RegExp(`\\.fez\\.${scope}-fez(?![\\w-])`) : null
    };
    takeStatements(root, sink);
    serialize(root, [], [], sink);
    const scoped = sink.scoped.length ? [`${scopePrelude(scope)}{${sink.scoped.join("\n")}}`] : [];
    return [...sink.statements.map((s) => s + ";"), ...sink.verbatim, ...sink.rules, ...scoped].join(
      "\n"
    );
  }

  // src/fez/lib/morph.js
  function nodeMorph(target, newNode, opts = {}) {
    diffChildren(target, newNode, opts);
  }
  function syncAttributes(oldNode, newNode) {
    const oldAttrs = oldNode.attributes;
    const newAttrs = newNode.attributes;
    const isActiveInput = oldNode === document.activeElement && isFormInput(oldNode);
    const newHasStyle = newNode.hasAttribute("style");
    const oldClass = oldNode.getAttribute("class") || "";
    const newClass = newNode.getAttribute("class") || "";
    const sameNamedClass = oldClass !== "" && oldClass === newClass;
    for (let i = oldAttrs.length - 1; i >= 0; i--) {
      const name = oldAttrs[i].name;
      if (!newNode.hasAttribute(name)) {
        if (name === "style" && !newHasStyle && sameNamedClass) {
          continue;
        }
        oldNode.removeAttribute(name);
      }
    }
    for (let i = 0; i < newAttrs.length; i++) {
      const attr = newAttrs[i];
      if (isActiveInput && (attr.name === "value" || attr.name === "checked")) {
        continue;
      }
      if (oldNode.getAttribute(attr.name) !== attr.value) {
        if (attr.name === "class") {
          syncClassList(oldNode, newNode);
        } else {
          try {
            oldNode.setAttribute(attr.name, attr.value);
          } catch (error) {
            console.error("Error setting attribute:", {
              node: oldNode,
              attribute: attr.name,
              error: error.message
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
    if (newNode._fezKey !== void 0) {
      oldNode._fezKey = newNode._fezKey;
    } else {
      delete oldNode._fezKey;
    }
  }
  function syncClassList(oldNode, newNode) {
    const oldClasses = new Set((oldNode.getAttribute("class") || "").split(/\s+/).filter(Boolean));
    const newClasses = new Set((newNode.getAttribute("class") || "").split(/\s+/).filter(Boolean));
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
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  }
  function builtinKey(node) {
    if (node.nodeType !== 1) {
      return null;
    }
    const keepKey = node.getAttribute?.("fez-keep");
    if (keepKey) {
      return { key: "keep-" + keepKey, preserve: true };
    }
    if (node._fezKey !== void 0) {
      return { key: "key-" + node._fezKey, preserve: false };
    }
    const fezKey = node.getAttribute?.("fez-key");
    if (fezKey) {
      return { key: "key-" + fezKey, preserve: false };
    }
    const key = node.getAttribute?.("key");
    if (key) {
      return { key: "key-" + key, preserve: false };
    }
    const id = node.id;
    if (id) {
      return { key: "id-" + id, preserve: false };
    }
    return null;
  }
  function describeOld(node, opts) {
    if (opts.describeOld) {
      const d = opts.describeOld(node);
      if (d) {
        return d;
      }
    }
    return builtinKey(node);
  }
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
  function diffChildren(target, newParent, opts) {
    const oldChildren = Array.from(target.childNodes).filter(isLive);
    const newChildren = Array.from(newParent.childNodes);
    if (oldChildren.length === 0 && newChildren.length === 0) {
      return;
    }
    if (oldChildren.length === 0) {
      for (const child of newChildren) {
        target.appendChild(child);
      }
      return;
    }
    if (newChildren.length === 0) {
      for (const child of oldChildren) {
        removeChild(target, child, opts);
      }
      return;
    }
    applyMatches(
      target,
      orderedMatches(oldChildren, newChildren, opts) || matchChildren(target, oldChildren, newChildren, opts),
      opts
    );
  }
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
      if (!desc || !key || desc.key !== key && !desc.aliases?.includes(key)) {
        return null;
      }
      matches.push({ old: oldChild, new: newChild, preserve: !!desc.preserve });
    }
    return matches;
  }
  function matchChildren(target, oldChildren, newChildren, opts) {
    const oldByKey = /* @__PURE__ */ new Map();
    const oldDescriptors = /* @__PURE__ */ new Map();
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
    const matches = [];
    const usedOld = /* @__PURE__ */ new Set();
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
    const unmatchedOld = oldChildren.filter((c) => !usedOld.has(c));
    const oldIndex = new Map(oldChildren.map((child, index2) => [child, index2]));
    const candidates = [];
    for (let i = 0; i < matches.length; i++) {
      if (matches[i].old) {
        continue;
      }
      const newChild = matches[i].new;
      if (newChild.nodeType === 1) {
        const b = builtinKey(newChild);
        if (b?.preserve) {
          continue;
        }
      }
      const newUserKey = userKey(newChild);
      for (let j = 0; j < unmatchedOld.length; j++) {
        const candidate = unmatchedOld[j];
        if (candidate.nodeType === 1) {
          const desc = oldDescriptors.get(candidate);
          if (desc?.preserve) {
            continue;
          }
          if (desc && desc.softMatch === false) {
            continue;
          }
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
    candidates.sort((a, b) => b.score - a.score || a.dist - b.dist);
    const usedOldIdx = /* @__PURE__ */ new Set();
    const assignedMatch = /* @__PURE__ */ new Set();
    for (const c of candidates) {
      if (assignedMatch.has(c.matchIdx) || usedOldIdx.has(c.oldIdx)) {
        continue;
      }
      matches[c.matchIdx].old = unmatchedOld[c.oldIdx];
      usedOld.add(unmatchedOld[c.oldIdx]);
      usedOldIdx.add(c.oldIdx);
      assignedMatch.add(c.matchIdx);
    }
    for (const child of oldChildren) {
      if (!usedOld.has(child)) {
        removeChild(target, child, opts);
      }
    }
    return matches;
  }
  function applyMatches(target, matches, opts) {
    let cursor = nextLive(target.firstChild);
    for (const match of matches) {
      if (match.old) {
        const oldChild = match.old;
        const newChild = match.new;
        if (match.preserve) {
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
          if (oldChild !== cursor) {
            target.insertBefore(oldChild, cursor);
          } else {
            cursor = nextLive(cursor.nextSibling);
          }
          continue;
        }
        if (oldChild.nodeType === 3 && newChild.nodeType === 3) {
          if (oldChild.textContent !== newChild.textContent) {
            oldChild.textContent = newChild.textContent;
          }
        } else if (oldChild.nodeType === 8 && newChild.nodeType === 8) {
          if (oldChild.textContent !== newChild.textContent) {
            oldChild.textContent = newChild.textContent;
          }
        } else if (oldChild.nodeType === 1 && newChild.nodeType === 1) {
          if (opts.skipNode && opts.skipNode(oldChild)) {
          } else if (oldChild.nodeName === newChild.nodeName) {
            const formDefaults = isFormControl(oldChild) ? readFormDefaults(oldChild) : null;
            syncAttributes(oldChild, newChild);
            syncInternalKeys(oldChild, newChild);
            diffChildren(oldChild, newChild, opts);
            syncDomProperties(oldChild, newChild, formDefaults);
          } else {
            const replacement = newChild;
            target.insertBefore(replacement, oldChild);
            removeChild(target, oldChild, opts);
            cursor = nextLive(replacement.nextSibling);
            continue;
          }
        } else {
          target.insertBefore(newChild, oldChild);
          removeChild(target, oldChild, opts);
          cursor = nextLive(newChild.nextSibling);
          continue;
        }
        if (oldChild !== cursor) {
          target.insertBefore(oldChild, cursor);
        } else {
          cursor = nextLive(cursor.nextSibling);
        }
      } else {
        target.insertBefore(match.new, cursor);
      }
    }
  }
  var FORM_CONTROLS = /* @__PURE__ */ new Set(["INPUT", "TEXTAREA", "SELECT"]);
  function isFormControl(node) {
    return FORM_CONTROLS.has(node.nodeName);
  }
  function readFormDefaults(node) {
    return {
      value: node.getAttribute("value"),
      checked: node.getAttribute("checked"),
      text: node.nodeName === "TEXTAREA" ? node.defaultValue : null,
      options: node.nodeName === "SELECT" ? templateSelection(node) : null
    };
  }
  function templateSelection(select) {
    return Array.from(
      select.options,
      (option) => booleanAttrEnabled(option, "selected") ? 1 : 0
    ).join("");
  }
  function syncDomProperties(oldNode, newNode, before) {
    if (oldNode.nodeType !== 1 || newNode.nodeType !== 1) {
      return;
    }
    if ("disabled" in oldNode) {
      syncBooleanProperty(oldNode, newNode, "disabled");
    }
    if (!before || oldNode === document.activeElement && isFormInput(oldNode)) {
      return;
    }
    const tag = oldNode.nodeName;
    if (tag === "INPUT") {
      const type = (oldNode.getAttribute("type") || "").toLowerCase();
      if (type !== "file" && newNode.getAttribute("value") !== before.value) {
        oldNode.value = newNode.value;
      }
      if ((type === "checkbox" || type === "radio") && newNode.getAttribute("checked") !== before.checked) {
        syncBooleanProperty(oldNode, newNode, "checked");
      }
    } else if (tag === "TEXTAREA") {
      if (newNode.defaultValue !== before.text) {
        oldNode.value = newNode.value;
      }
    } else if (tag === "SELECT") {
      const wanted = templateSelection(newNode);
      if (wanted !== before.options) {
        if (oldNode.multiple) {
          Array.from(oldNode.options).forEach((option, i) => option.selected = wanted[i] === "1");
        } else if (wanted.includes("1")) {
          oldNode.selectedIndex = wanted.indexOf("1");
        }
      }
    }
  }
  function booleanAttrEnabled(node, attr) {
    if (!node.hasAttribute(attr)) {
      return false;
    }
    return !["false", "null", "undefined"].includes(node.getAttribute(attr));
  }
  function syncBooleanProperty(oldNode, newNode, attr) {
    const enabled = booleanAttrEnabled(newNode, attr);
    oldNode[attr] = enabled;
    if (!enabled) {
      oldNode.removeAttribute(attr);
    }
  }
  function getClassSet(node) {
    const raw = node.getAttribute?.("class");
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
    if (oldNode.attributes && newNode.attributes && oldNode.attributes.length === newNode.attributes.length) {
      score += 2;
    }
    return score;
  }
  function callBeforeRemoveDeep(node, opts) {
    if (!opts.beforeRemove) {
      return;
    }
    opts.beforeRemove(node);
    if (node.querySelectorAll) {
      node.querySelectorAll(".fez").forEach((child) => {
        opts.beforeRemove(child);
      });
    }
  }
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
  function userKey(node) {
    return node.nodeType === 1 ? node.getAttribute("key") : null;
  }
  function isLive(node) {
    return !node._fezLeaving;
  }
  function nextLive(node) {
    while (node && node._fezLeaving) {
      node = node.nextSibling;
    }
    return node;
  }

  // src/fez/lib/slot-owner.js
  function slotOwner(node) {
    if (node.hasAttribute?.("fez-slot")) {
      return node.getAttribute("fez-slot");
    }
    const host = node.parentElement?.closest(".fez, [fez-slot]");
    if (!host) {
      return null;
    }
    return host.classList.contains("fez") ? host.fez?.fezName || null : host.getAttribute("fez-slot");
  }
  function markSlotContent(parent, owner) {
    if (!owner) {
      return;
    }
    for (const child of parent.children) {
      child.setAttribute("fez-slot", owner);
    }
  }

  // src/fez/lib/fez-morph.js
  function hashText(text) {
    text = String(text || "").trim();
    let hash2 = 2166136261;
    for (let i = 0; i < text.length; i++) {
      hash2 ^= text.charCodeAt(i);
      hash2 = Math.imul(hash2, 16777619);
    }
    return (hash2 >>> 0).toString(36);
  }
  function signatureHash(node, live = false) {
    if (node._fezSigHash) {
      return node._fezSigHash;
    }
    const text = live ? openTagSource(node) : String(node?._fezSignature ?? node?.outerHTML ?? "");
    const result = hashText(text.trim());
    node._fezSigHash = result;
    return result;
  }
  function openTagSource(node) {
    if (node._fezSignature == null) {
      return node.cloneNode(false).outerHTML;
    }
    const parsed = document.createElement("template");
    parsed.innerHTML = node._fezSignature;
    return parsed.content.firstElementChild?.cloneNode(false).outerHTML ?? node._fezSignature;
  }
  function innerFromOuterHtml(html) {
    const src = String(html || "");
    const start = src.indexOf(">");
    const end = src.lastIndexOf("<");
    if (start < 0 || end <= start) {
      return "";
    }
    return src.slice(start + 1, end);
  }
  function shouldPreserveFezComponent(oldNode, newNode) {
    if (!oldNode?.fez || oldNode.fez._destroyed) {
      return true;
    }
    if (oldNode.fez.class?.fezSlotLive && oldNode.fez.fezOwnSlot?.()) {
      return true;
    }
    if (oldNode._fezSignature == null) {
      return true;
    }
    if (!newNode || newNode.nodeType !== 1) {
      return true;
    }
    return hashText(innerFromOuterHtml(oldNode._fezSignature)) === hashText(newNode.innerHTML);
  }
  function explicitFezKey(node) {
    return node._fezKey ?? node.getAttribute?.("fez-key") ?? void 0;
  }
  function wrapperName(node) {
    for (const cls of node.classList || []) {
      const name = cls.endsWith("-fez") ? cls.slice(0, -4) : "";
      if (name.includes("-")) {
        return name;
      }
    }
    return null;
  }
  function fezKeyAlias(internalKey, keyAttr, base, node, live) {
    if (internalKey !== void 0) {
      return "key-" + internalKey;
    }
    if (keyAttr) {
      return "key-" + keyAttr;
    }
    return `${base}:sig-${signatureHash(node, live)}`;
  }
  function fezDescribeOld(node) {
    if (node.nodeType !== 1) {
      return null;
    }
    if (!node.classList?.contains("fez") || !node.fez) {
      return null;
    }
    const aliases = [];
    if (node.id) {
      aliases.push("id-" + node.id);
    }
    const internalKey = explicitFezKey(node);
    if (internalKey !== void 0) {
      aliases.push("key-" + internalKey);
    }
    const keyAttr = node.getAttribute?.("key");
    if (keyAttr) {
      aliases.push("key-" + keyAttr);
    }
    const name = node.fez.fezName || wrapperName(node);
    if (name) {
      aliases.push(`fez-class-${name}:sig-${signatureHash(node, node.fez.class?.fezSlotLive)}`);
    }
    return {
      key: "fez-uid-" + node.fez.UID,
      aliases,
      preserve: true,
      softMatch: false
    };
  }
  function refreshPreservedComponent(oldNode, newNode) {
    const fez = oldNode.fez;
    if (!fez || fez._destroyed) {
      return;
    }
    const on = newNode?.getAttribute?.("fez-on");
    if (on) {
      oldNode.setAttribute("fez-on", on);
    } else if (newNode) {
      oldNode.removeAttribute("fez-on");
    }
    let nextProps = fez._propsRaw || {};
    if (newNode && fez.class?.getProps) {
      nextProps = fez.class.getProps(newNode, oldNode);
    }
    fez.fezApplyProps(nextProps);
  }
  function attachMorph(Fez3) {
    function fezDescribeNew(node) {
      if (node.nodeType !== 1) {
        return null;
      }
      const internalKey = explicitFezKey(node);
      const keyAttr = node.getAttribute?.("key");
      const live = (component) => Fez3.index?.[component]?.class?.fezSlotLive;
      const name = node.classList?.contains("fez") && wrapperName(node);
      if (name) {
        return fezKeyAlias(internalKey, keyAttr, "fez-class-" + name, node, live(name));
      }
      const tag = node.tagName?.toLowerCase();
      if (tag && Fez3.index?.[tag]) {
        return fezKeyAlias(internalKey, keyAttr, "fez-class-" + tag, node, live(tag));
      }
      const fezAttr = node.getAttribute?.("fez");
      if (fezAttr && Fez3.index?.[fezAttr]) {
        const attrKey = node.getAttribute?.("fez-key") ?? void 0;
        return fezKeyAlias(attrKey, keyAttr, "fez-class-" + fezAttr, node, live(fezAttr));
      }
      return null;
    }
    function morphLiveSlot(oldNode, newNode) {
      const slot = oldNode.fez.fezOwnSlot();
      if (!slot || newNode?.nodeType !== 1) {
        return;
      }
      const html = newNode.innerHTML.trim();
      const same = oldNode._fezSignature != null && !html.includes("fezGlobals.value(") && innerFromOuterHtml(oldNode._fezSignature).trim() === html;
      oldNode._fezSignature = newNode.outerHTML;
      oldNode._fezSigHash = void 0;
      if (same) {
        return;
      }
      const children = document.createElement("div");
      while (newNode.firstChild) {
        children.appendChild(newNode.firstChild);
      }
      markSlotContent(children, slotOwner(oldNode));
      nodeMorph(slot, children, fezMorphOpts);
    }
    const fezMorphOpts = {
      describeOld: fezDescribeOld,
      describeNew: fezDescribeNew,
      // Keyed preserve is only valid when source (attrs + slot content) still matches
      shouldPreserve: shouldPreserveFezComponent,
      // Cleanup destroyed fez components
      beforeRemove: (node) => {
        if (node.classList?.contains("fez") && node.fez) {
          node.fez.fezOnDestroy?.();
        }
      },
      // fez:out - play the outro, detach when done. The node stays in the DOM
      // flagged _fezLeaving so the differ ignores it (see morph.js).
      removeNode: (parent, node) => {
        if (node.nodeType === 1 && node._fezOut && node.isConnected && !node._fezLeaving) {
          node._fezLeaving = true;
          node.style.pointerEvents = "none";
          runTransition(node, node._fezOut, "out").then(() => node.remove()).catch(() => node.remove());
        } else {
          parent.removeChild(node);
        }
      },
      // Notify preserved fez children that their parent re-rendered
      onPreserve: (oldNode, newNode) => {
        if (oldNode.classList?.contains("fez") && oldNode.fez && !oldNode.fez._destroyed) {
          if (oldNode.fez.class?.fezSlotLive) {
            morphLiveSlot(oldNode, newNode);
          }
          refreshPreservedComponent(oldNode, newNode);
        }
      }
    };
    Fez3.nodeMorph = (target, src, opts = {}) => {
      if (!target || target.nodeType !== 1) {
        Fez3.onError("nodeMorph", "target must be an Element");
        return;
      }
      const tagName = target.tagName;
      const tagLower = tagName.toLowerCase();
      let newNode;
      if (typeof src === "string") {
        src = src.trim();
        const wrapper = document.createElement(tagLower);
        wrapper.innerHTML = src;
        if (wrapper.children.length === 1 && wrapper.firstElementChild.tagName === tagName && Array.from(wrapper.childNodes).every(
          (node) => node.nodeType !== 3 || !node.textContent.trim()
        )) {
          newNode = wrapper.firstElementChild;
        } else {
          newNode = wrapper;
        }
      } else if (src && src.nodeType === 11) {
        newNode = document.createElement(tagLower);
        newNode.appendChild(src);
      } else if (src && src.nodeType === 1) {
        if (src.tagName === tagName) {
          newNode = src;
        } else {
          newNode = document.createElement(tagLower);
          newNode.appendChild(src);
        }
      } else {
        Fez3.onError("nodeMorph", "src must be a string, Element, or DocumentFragment");
        return;
      }
      nodeMorph(target, newNode, { ...fezMorphOpts, ...opts });
    };
  }

  // src/fez/lib/render-wrap.js
  function wrapRender(render, opts = {}, source = "") {
    const componentName = opts.name || "unknown";
    return (ctx) => {
      try {
        return render(ctx);
      } catch (e) {
        if (opts.strict) {
          throw new Error(
            `FEZ template runtime error in <${ctx.fezName || componentName}>: ${e.message}`,
            { cause: e }
          );
        }
        console.error(`FEZ template runtime error in <${ctx.fezName || componentName}>:`, e.message);
        if (source) {
          console.error("Template source:", source.substring(0, 500));
        }
        ctx._fezTemplateError = e;
        return null;
      }
    };
  }

  // src/fez/connect.js
  function connect(name, klass) {
    const Fez3 = globalThis.window?.Fez || globalThis.Fez;
    if (!name.includes("-")) {
      console.error(`Fez: Invalid name "${name}". Must contain a dash.`);
      return;
    }
    klass = ensureFezBase(Fez3, name, klass);
    const precompiled = klass.FEZ_TEMPLATE;
    if (precompiled) {
      klass.fezSlotUnwrap = precompiled.slotUnwrap;
      klass.fezSlotLive = precompiled.slotLive;
      klass.fezDirectives = precompiled.directives ? new Set(precompiled.directives) : null;
      klass.fezHtmlFunc = wrapRender((ctx) => precompiled.render.call(ctx), { name });
    } else if (klass.html) {
      Object.assign(klass, Fez3._.htmlTemplate(klass.html, { name, scope: klass.FEZ_SCOPE }));
    }
    if (klass.css) {
      Fez3.css.global(klass.css, { name });
    }
    if (klass.cssGlobal) {
      Fez3.css.global(klass.cssGlobal);
    }
    Fez3.index.ensure(name).class = klass;
    if (!customElements.get(name)) {
      customElements.define(
        name,
        class extends HTMLElement {
          connectedCallback() {
            if (document.readyState === "loading") {
              document.addEventListener("DOMContentLoaded", () => connectNode(name, this), {
                once: true
              });
            } else {
              connectNode(name, this);
            }
          }
        }
      );
    }
  }
  function ensureFezBase(Fez3, name, klass) {
    if (klass.prototype instanceof FezBase) {
      if (klass.PROPS) {
        Fez3.index.ensure(name).props = klass.PROPS;
      }
      return klass;
    }
    const instance = new klass();
    const userKlass = klass;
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
    for (const prop of Object.getOwnPropertyNames(klass.prototype)) {
      if (prop !== "constructor") {
        Object.defineProperty(
          newKlass.prototype,
          prop,
          Object.getOwnPropertyDescriptor(klass.prototype, prop)
        );
      }
    }
    const configMap = {
      GLOBAL: "GLOBAL",
      MOUNT: "MOUNT",
      NAME: "nodeName",
      PROPS: "PROPS"
    };
    for (const [from, to] of Object.entries(configMap)) {
      const value = instance[from] || klass[from];
      if (value) {
        newKlass[to] = value;
      }
    }
    const css = instance.CSS || klass.CSS;
    if (css) {
      newKlass.css = typeof css === "function" ? css() : css;
    }
    const cssGlobal = instance.CSS_GLOBAL || klass.CSS_GLOBAL;
    if (cssGlobal) {
      newKlass.cssGlobal = typeof cssGlobal === "function" ? cssGlobal() : cssGlobal;
    }
    if (klass.FEZ_TEMPLATE) {
      newKlass.FEZ_TEMPLATE = klass.FEZ_TEMPLATE;
    }
    if (klass.FEZ_SCOPE) {
      newKlass.FEZ_SCOPE = klass.FEZ_SCOPE;
    }
    if (instance.HTML) {
      const html = typeof instance.HTML === "function" ? instance.HTML() : instance.HTML;
      newKlass.html = html;
    }
    if (instance.META) {
      newKlass.META = instance.META;
      Fez3.index.ensure(name).meta = instance.META;
    }
    if (newKlass.PROPS) {
      Fez3.index.ensure(name).props = newKlass.PROPS;
    }
    if (newKlass.GLOBAL && typeof newKlass.GLOBAL !== "string") {
      Fez3.onError(
        "compile",
        `<${name}>: GLOBAL must be a window name string, use MOUNT = true to auto-mount`
      );
      delete newKlass.GLOBAL;
    }
    if (newKlass.MOUNT) {
      Fez3.util.onReady(() => {
        if (!document.querySelector(`${name}, .${name}-fez`)) {
          document.body.appendChild(document.createElement(name));
        }
      });
    }
    Fez3._.consoleLog(`${name} compiled`);
    return newKlass;
  }
  function connectNode(name, node) {
    if (!node.isConnected) {
      return;
    }
    if (node.classList?.contains("fez")) {
      return;
    }
    if (!node.parentNode) {
      console.warn(`Fez: ${name} has no parent, skipping`);
      return;
    }
    const host = node.parentElement.closest(".fez");
    if (host?._fezPendingChildren) {
      host._fezPendingChildren.push([name, node]);
      return;
    }
    const klass = Fez.index[name]?.class;
    const newNode = klass.createRootNode(node);
    newNode.classList.add("fez", `${name}-fez`);
    const owner = slotOwner(node);
    node.parentNode.replaceChild(newNode, node);
    const fez = new klass();
    fez.UID = ++Fez._.instanceCount;
    Fez._.instances.set(fez.UID, fez);
    fez.oldRoot = node;
    fez.fezName = name;
    fez.root = newNode;
    fez.props = klass.getProps(node, newNode);
    fez.class = klass;
    newNode._fezSignature = node.outerHTML;
    newNode._fezPendingChildren = [];
    fez.fezSlot(node, newNode);
    markSlotContent(newNode, owner);
    newNode.fez = fez;
    if (klass.GLOBAL) {
      window[klass.GLOBAL] = fez;
    }
    if (fez.props.id) {
      newNode.setAttribute("id", fez.props.id);
    }
    for (const attr of ["key", "fez-key", "fez-keep", "fez-on", "fez-slot"]) {
      const value = node.getAttribute(attr);
      if (value) {
        newNode.setAttribute(attr, value);
      }
    }
    if (node._fezKey !== void 0) {
      newNode._fezKey = node._fezKey;
    }
    fez.fezRegister();
    try {
      fez.fezInit();
      const pending = newNode._fezPendingChildren;
      delete newNode._fezPendingChildren;
      pending.forEach(([childName, child]) => connectNode(childName, child));
      if (fez.root.childNodes.length) {
        fez._fezSlotNodes = Array.from(fez.root.childNodes);
        fez._fezChildNodes = fez._fezSlotNodes.filter((n2) => n2.nodeType === 1);
      }
      fez.fezRender();
      const cleanup = fez.onMount(fez.props);
      if (typeof cleanup === "function") {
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
          Fez.state.set(key, typeof value === "function" ? value.call(fez) : value);
        }
      }
      fez.onRefresh(fez.props, { ...fez._propsRaw });
    } catch (error) {
      if (!fez.fezBubbleError(error)) {
        fez.fezError("mount", `failed to mount: ${error.message}`, error);
      }
      delete newNode._fezPendingChildren;
      fez.fezOnDestroy();
      return;
    }
    if (fez.onSubmit) {
      fez.on(fez.root, "submit", (e) => {
        if (e.target.closest(".fez") !== fez.root) {
          return;
        }
        e.preventDefault();
        fez.onSubmit(fez.formData(e.target));
      });
    }
  }

  // src/fez/lib/global-state.js
  var GlobalState = {
    // Null-prototype: a key named `__proto__` / `constructor` must not touch
    // Object.prototype or hit inherited members.
    data: /* @__PURE__ */ Object.create(null),
    subs: /* @__PURE__ */ new Map(),
    // key -> Set of { fn, fez? }
    anySubs: /* @__PURE__ */ new Set(),
    // Set of fn listening to every key
    // `writer` is the component behind a this.globalState write (internal),
    // so its own listener can tell a self-write apart from an outside one
    set(key, value, writer) {
      const oldValue = this.data[key];
      if (oldValue === value) {
        return;
      }
      this.data[key] = value;
      this.notify(key, value, oldValue, writer);
    },
    get(key) {
      return this.data[key];
    },
    delete(key) {
      if (!Object.hasOwn(this.data, key)) {
        return;
      }
      const oldValue = this.data[key];
      delete this.data[key];
      this.notify(key, void 0, oldValue);
    },
    notify(key, value, oldValue, writer) {
      Fez._.consoleLog(`Global state change for ${key}: ${value} (from ${oldValue})`);
      const subs = this.subs.get(key);
      if (subs) {
        for (const sub of subs) {
          if (sub.fez?._destroyed) {
            subs.delete(sub);
            continue;
          }
          try {
            sub.fn(value, oldValue, key, writer);
          } catch (error) {
            console.error(`Error in subscriber for key ${key}:`, error);
          }
        }
      }
      for (const fn of this.anySubs) {
        try {
          fn(value, oldValue, key);
        } catch (error) {
          console.error("Error in global subscriber:", error);
        }
      }
    },
    addSub(key, sub) {
      if (!this.subs.has(key)) {
        this.subs.set(key, /* @__PURE__ */ new Set());
      }
      this.subs.get(key).add(sub);
      return () => {
        const subs = this.subs.get(key);
        if (!subs) {
          return;
        }
        subs.delete(sub);
        if (subs.size === 0) {
          this.subs.delete(key);
        }
      };
    },
    // Subscribe to state changes, returns unsubscribe function
    //   Fez.state.subscribe(func)      - listen to all changes
    //   Fez.state.subscribe(key, func) - listen to specific key changes
    subscribe(keyOrFunc, func) {
      if (typeof keyOrFunc === "function") {
        this.anySubs.add(keyOrFunc);
        return () => this.anySubs.delete(keyOrFunc);
      }
      if (typeof func !== "function") {
        console.error(`Fez.state.subscribe("${keyOrFunc}") expects a function`);
        return () => {
        };
      }
      return this.addSub(keyOrFunc, { fn: func });
    },
    // Execute function for each connected component listening to a key
    forEach(key, func) {
      const subs = this.subs.get(key);
      if (!subs) {
        return;
      }
      for (const sub of subs) {
        if (!sub.fez) {
          continue;
        }
        if (sub.fez._destroyed) {
          subs.delete(sub);
        } else if (sub.fez.isConnected) {
          func(sub.fez);
        }
      }
    },
    createProxy(component) {
      const keys = /* @__PURE__ */ new Map();
      component.addOnDestroy(() => {
        keys.forEach((unsub) => unsub());
        keys.clear();
      });
      const listen = (key) => {
        if (keys.has(key)) {
          return;
        }
        const fn = (value, oldValue, _key, writer) => {
          component.onGlobalStateChange(key, value, oldValue);
          const reads = component._fezGlobalReads;
          const rendered = !reads || component._fezGlobalReadsAll || reads.has(key);
          const selfWrite = writer === component && component._fezSilent;
          if (rendered && !selfWrite) {
            component.fezScheduleRender();
          }
        };
        keys.set(key, this.addSub(key, { fn, fez: component }));
      };
      return new Proxy(
        {},
        {
          get: (_, key) => {
            if (typeof key === "symbol") {
              return void 0;
            }
            listen(key);
            if (component._isRendering) {
              component._fezGlobalReads?.add(key);
            }
            return this.data[key];
          },
          set: (_, key, value) => {
            if (typeof key !== "symbol") {
              this.set(key, value, component);
            }
            return true;
          },
          deleteProperty: (_, key) => {
            if (typeof key !== "symbol") {
              this.delete(key);
            }
            return true;
          },
          has: (_, key) => typeof key !== "symbol" && key in this.data,
          // Object.keys / {@json globalState}: every key, all of them read
          ownKeys: () => {
            const all = Object.keys(this.data);
            all.forEach(listen);
            if (component._isRendering) {
              component._fezGlobalReadsAll = true;
            }
            return all;
          },
          getOwnPropertyDescriptor: (_, key) => typeof key !== "symbol" && key in this.data ? { value: this.data[key], enumerable: true, configurable: true, writable: true } : void 0
        }
      );
    }
  };
  var global_state_default = GlobalState;

  // src/fez/lib/localstorage.js
  var storage = () => globalThis.localStorage;
  function set(key, value) {
    try {
      if (value === void 0) {
        storage().removeItem(key);
        return;
      }
      storage().setItem(key, JSON.stringify(value));
    } catch (e) {
      console.error(`Fez localStorage: Failed to set "${key}"`, e);
    }
  }
  function get(key, defaultValue = null) {
    try {
      const item = storage().getItem(key);
      if (item === null) {
        return defaultValue;
      }
      return JSON.parse(item);
    } catch (e) {
      console.error(`Fez localStorage: Failed to get "${key}"`, e);
      return defaultValue;
    }
  }
  function remove(key) {
    try {
      storage().removeItem(key);
    } catch (e) {
      console.error(`Fez localStorage: Failed to remove "${key}"`, e);
    }
  }
  function clear() {
    try {
      storage().clear();
    } catch (e) {
      console.error("Fez localStorage: Failed to clear", e);
    }
  }
  var localstorage_default = { set, get, remove, clear };

  // src/fez/lib/await-helper.js
  function awaitHelper(component, awaitId, promiseOrValue, hasCatch = false) {
    component._awaitStates ||= /* @__PURE__ */ new Map();
    if (!component._awaitStatesCleanupAdded) {
      component._awaitStatesCleanupAdded = true;
      component.addOnDestroy?.(() => {
        component._awaitStates = null;
      });
    }
    const existing = component._awaitStates.get(awaitId);
    if (!promiseOrValue || typeof promiseOrValue.then !== "function") {
      return { status: "resolved", value: promiseOrValue, error: null };
    }
    if (existing && existing.promise === promiseOrValue) {
      existing.justSettled = false;
      return existing;
    }
    const loops = existing?.justSettled ? existing.loops + 1 : 0;
    if (loops >= 3) {
      if (!existing.reported) {
        existing.reported = true;
        component.fezError?.(
          "await",
          "{#await} gets a new promise on every render - assign it to state once (this.state.data = fetchData()) and await state.data"
        );
      }
      return existing;
    }
    const state = { status: "pending", value: null, error: null, promise: promiseOrValue, loops };
    component._awaitStates.set(awaitId, state);
    const settle = (status, key, result) => {
      const current = component._awaitStates?.get(awaitId);
      if (current?.promise !== promiseOrValue) {
        return;
      }
      current.status = status;
      current[key] = result;
      current.justSettled = true;
      if (status === "rejected" && !hasCatch) {
        component.fezError?.(
          "await",
          `{#await} rejected and has no {:catch}: ${result?.message || result}`,
          result instanceof Error ? result : void 0
        );
      }
      component.fezScheduleRender?.();
    };
    promiseOrValue.then(
      (value) => settle("resolved", "value", value),
      (error) => settle("rejected", "error", error)
    );
    return state;
  }

  // src/fez/lib/index.js
  init_evaluate();
  function createDomNode(html) {
    const node = document.createElement("div");
    node.innerHTML = html;
    return node;
  }
  var ENTRY_PREFIX = "_entry_";
  var reservedNames = /* @__PURE__ */ new Set();
  var entryKey = (name) => name;
  var index = {
    // Component entries stored directly: index['ui-btn'] = { class, meta, ... }
    /**
     * Get or create entry for component
     * @param {string} name - Component name
     * @returns {{ class: Function|null, meta: Object|null, demo: string|null, info: string|null, source: string|null }}
     */
    ensure(name) {
      const key = entryKey(name);
      if (!this[key] || typeof this[key] !== "object" || !("class" in this[key])) {
        this[key] = {
          class: null,
          meta: null,
          demo: null,
          info: null,
          source: null
        };
      }
      return this[key];
    },
    /**
     * Get component data with DOM nodes for demo/info
     * @param {string} name - Component name
     * @returns {{ class: Function|null, meta: Object|null, demo: HTMLDivElement|null, info: HTMLDivElement|null, source: string|null }}
     */
    get(name) {
      const entry = this[entryKey(name)];
      if (!entry || typeof entry !== "object" || !("class" in entry)) {
        return { class: null, meta: null, demo: null, info: null, source: null };
      }
      return {
        class: entry.class,
        meta: entry.meta,
        source: entry.source,
        demo: entry.demo ? createDomNode(entry.demo) : null,
        info: entry.info ? createDomNode(entry.info) : null
      };
    },
    /**
     * Apply demo to element and execute scripts
     * Scripts are executed first to define data/variables, then DOM is injected
     * @param {string} name - Component name
     * @param {HTMLElement} target - Target element to render into
     * @returns {boolean} - True if demo was found and applied
     */
    apply(name, target) {
      const entry = this[entryKey(name)];
      if (!entry?.demo || !target) {
        return false;
      }
      const tempDiv = document.createElement("div");
      tempDiv.innerHTML = entry.demo;
      tempDiv.querySelectorAll(":scope > script").forEach((script) => {
        const content = script.textContent;
        if (content.trim()) {
          try {
            evaluate("a demo script", content)();
          } catch (e) {
            console.error(`Fez.index.apply("${name}") script error:`, e.message);
          }
        }
        script.remove();
      });
      target.innerHTML = tempDiv.innerHTML;
      return true;
    },
    /**
     * Get all registered component names
     * @returns {string[]}
     */
    names() {
      return Object.keys(this).filter((k) => typeof this[k] === "object" && this[k] !== null && "class" in this[k]).map((k) => k.startsWith(ENTRY_PREFIX) ? k.slice(ENTRY_PREFIX.length) : k);
    },
    /**
     * Get names of components that have demos
     * @returns {string[]}
     */
    withDemo() {
      return this.names().filter((name) => this[entryKey(name)].demo);
    },
    /**
     * Get all components as object with DOM nodes
     * @returns {Object} Object with component names as keys
     */
    all() {
      const result = {};
      for (const name of this.names()) {
        result[name] = this.get(name);
      }
      return result;
    },
    /**
     * Print registered components to console
     */
    info() {
      console.log("Fez components:", this.names());
    }
  };
  reservedNames = new Set(Object.keys(index).filter((k) => typeof index[k] === "function"));
  entryKey = (name) => reservedNames.has(name) ? ENTRY_PREFIX + name : name;
  var lib_default = index;

  // package.json
  var version = "4.3.5";

  // src/fez/lib/utility.js
  init_evaluate();
  init_request();
  function appendHeadHtml(html) {
    const container = document.createElement("div");
    container.innerHTML = html;
    for (const node of Array.from(container.children)) {
      if (node.tagName !== "SCRIPT") {
        document.head.appendChild(node);
        continue;
      }
      const script = document.createElement("script");
      for (const attr of node.attributes) {
        script.setAttribute(attr.name, attr.value);
      }
      script.type ||= "text/javascript";
      if (node.src) {
        document.head.appendChild(script);
      } else if (script.type.includes("javascript") || script.type === "module") {
        const nonce = globalThis.Fez?.nonce();
        if (nonce) {
          script.nonce = nonce;
        }
        script.textContent = node.textContent;
        document.head.appendChild(script);
      }
    }
  }
  var utility_default = (Fez3) => {
    const util = Fez3.util = {};
    Fez3._ = {};
    Fez3.nonce = () => {
      if (Fez3._.nonce === void 0 && typeof document !== "undefined") {
        Fez3._.nonce = document.querySelector("script[nonce]")?.nonce || void 0;
      }
      return Fez3._.nonce || "";
    };
    Fez3._.runScript = (code) => {
      const script = document.createElement("script");
      if (Fez3.nonce()) {
        script.nonce = Fez3.nonce();
      }
      script.textContent = `(function () {
${code}
})();`;
      document.head.appendChild(script);
      script.remove();
    };
    Fez3.head = (config, callback) => {
      if (typeof config === "string") {
        appendHeadHtml(config);
        return;
      }
      if (config.nodeName) {
        if (config.nodeName === "SCRIPT") {
          Fez3.head({ script: config.innerText });
          config.remove();
        } else {
          config.querySelectorAll("script").forEach((n2) => Fez3.head(n2));
          config.querySelectorAll("template[fez], xmp[fez], script[fez]").forEach((n2) => Fez3.compile(n2));
        }
        return;
      }
      if (typeof config !== "object" || config === null) {
        throw new Error("head requires an object parameter");
      }
      let src, elementType;
      const attributes = {};
      if (config.fez) {
        const fezPath = config.fez;
        if (fezPath.endsWith(".txt")) {
          loadText(fezPath).then((content) => {
            const basePath = fezPath.substring(0, fezPath.lastIndexOf("/") + 1);
            const lines = content.split("\n").map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));
            const loads = lines.map((line) => {
              const path = line.endsWith(".fez") ? line : line + ".fez";
              const componentPath = path.startsWith("/") ? path : basePath + path;
              const name2 = Fez3._.nameFromPath(componentPath);
              return loadText(componentPath).then((componentContent) => Fez3.compile(name2, componentContent)).catch(
                (error) => Fez3.onError("compile", `Load error for "${componentPath}": ${error.message}`)
              );
            });
            Promise.all(loads).then(() => {
              if (callback) {
                callback();
              }
            });
          }).catch((error) => {
            Fez3.onError("compile", `Load error for "${fezPath}": ${error.message}`);
            if (callback) {
              callback(error);
            }
          });
          return;
        }
        const name = Fez3._.nameFromPath(fezPath);
        loadText(fezPath).then((content) => {
          Fez3.compile(name, content);
          if (callback) {
            callback();
          }
        }).catch((error) => {
          Fez3.onError("compile", `Load error for "${fezPath}": ${error.message}`);
          if (callback) {
            callback(error);
          }
        });
        return;
      }
      if (config.script) {
        if (config.script.includes("import ")) {
          const blobUrl = URL.createObjectURL(new Blob([config.script], { type: "text/javascript" }));
          import(
            /* webpackIgnore: true */
            blobUrl
          ).then(() => {
            URL.revokeObjectURL(blobUrl);
            if (callback) {
              callback(null);
            }
          }).catch((error) => {
            URL.revokeObjectURL(blobUrl);
            if (callback) {
              callback(error);
            }
          });
        } else {
          Fez3._.runScript(config.script);
          if (callback) {
            callback();
          }
        }
        return;
      } else if (config.js) {
        src = config.js;
        elementType = "script";
        for (const [key, value] of Object.entries(config)) {
          if (key !== "js" && key !== "module") {
            attributes[key] = value;
          }
        }
        if (config.module) {
          attributes.type = "module";
        }
      } else if (config.css) {
        src = config.css;
        elementType = "link";
        attributes.rel = "stylesheet";
        for (const [key, value] of Object.entries(config)) {
          if (key !== "css") {
            attributes[key] = value;
          }
        }
      } else {
        throw new Error('head requires either "script", "js" or "css" property');
      }
      const assignModule = () => {
        if (config.module && elementType === "script") {
          import(src).then((module) => {
            window[config.module] = module.default || module[config.module] || module;
          }).catch((error) => {
            console.error(`Error importing module ${config.module}:`, error);
          });
        }
      };
      const attrName = elementType === "link" ? "href" : "src";
      const existingNode = Array.from(document.querySelectorAll(elementType)).find(
        (n2) => n2.getAttribute(attrName) === src || n2[attrName] === src
      );
      if (existingNode) {
        assignModule();
        if (callback) {
          callback();
        }
        return existingNode;
      }
      const element = document.createElement(elementType);
      if (elementType === "link") {
        element.href = src;
      } else {
        element.src = src;
      }
      for (const [key, value] of Object.entries(attributes)) {
        element.setAttribute(key, value);
      }
      if (callback || config.module) {
        element.onload = () => {
          assignModule();
          if (callback) {
            callback();
          }
        };
      }
      document.head.appendChild(element);
      return element;
    };
    Fez3.req = request;
    util.darkenColor = (color, percent = 20) => {
      const num2 = parseInt(color.replace("#", ""), 16);
      const amt = Math.round(2.55 * percent);
      const R = (num2 >> 16) - amt;
      const G = (num2 >> 8 & 255) - amt;
      const B = (num2 & 255) - amt;
      return "#" + (16777216 + (R < 255 ? R < 1 ? 0 : R : 255) * 65536 + (G < 255 ? G < 1 ? 0 : G : 255) * 256 + (B < 255 ? B < 1 ? 0 : B : 255)).toString(16).slice(1);
    };
    util.lightenColor = (color, percent = 20) => {
      const num2 = parseInt(color.replace("#", ""), 16);
      const amt = Math.round(2.55 * percent);
      const R = (num2 >> 16) + amt;
      const G = (num2 >> 8 & 255) + amt;
      const B = (num2 & 255) + amt;
      return "#" + (16777216 + (R < 255 ? R < 1 ? 0 : R : 255) * 65536 + (G < 255 ? G < 1 ? 0 : G : 255) * 256 + (B < 255 ? B < 1 ? 0 : B : 255)).toString(16).slice(1);
    };
    util.htmlEscape = (text) => {
      if (text == null) {
        return "";
      }
      return String(text).replaceAll("&", "&amp;").replaceAll("'", "&apos;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    };
    util.htmlAttr = (name, value) => htmlAttr(name, value, util.htmlEscape);
    util.styleProp = styleProp;
    util.jsEscape = (value) => {
      if (value == null) {
        return "";
      }
      return JSON.stringify(String(value)).slice(1, -1).replace(/['`$]/g, "\\$&");
    };
    Fez3._.domRoot = (data, name = "div") => {
      if (data instanceof Node) {
        return data;
      } else {
        const root = document.createElement(name);
        root.innerHTML = data;
        return root;
      }
    };
    util.activateNode = (node, klass = "active") => {
      if (!node || !node.parentElement) {
        return;
      }
      Array.from(node.parentElement.children).forEach((child) => {
        child.classList.remove(klass);
      });
      node.classList.add(klass);
    };
    util.isTrue = (val) => {
      return ["1", "true", "on"].includes(String(val).toLowerCase());
    };
    util.uid = /* @__PURE__ */ (() => {
      let seq = 111;
      return () => "fez_uid_" + (++seq).toString(32);
    })();
    Fez3._.POINTER_SEQ = 0;
    Fez3._.POINTER = {};
    Fez3._.POINTER_CREATED = {};
    Fez3.pointer = (func, opts = {}) => {
      if (typeof func === "function") {
        const uid = ++Fez3._.POINTER_SEQ;
        if (opts.persist) {
          Fez3._.POINTER[uid] = func;
        } else {
          Fez3._.POINTER_CREATED[uid] = Date.now();
          Fez3._.POINTER[uid] = (...args) => {
            const result = func(...args);
            delete Fez3._.POINTER[uid];
            delete Fez3._.POINTER_CREATED[uid];
            return result;
          };
        }
        return `Fez._.POINTER[${uid}]`;
      }
    };
    Fez3._.sweepPointers = () => {
      const cutoff = Date.now() - 5 * 60 * 1e3;
      for (const uid of Object.keys(Fez3._.POINTER_CREATED)) {
        if (Fez3._.POINTER_CREATED[uid] < cutoff) {
          delete Fez3._.POINTER[uid];
          delete Fez3._.POINTER_CREATED[uid];
        }
      }
    };
    if (typeof document !== "undefined") {
      setInterval(Fez3._.sweepPointers, 60 * 1e3);
    }
    Fez3.getFunction = (pointer) => {
      if (!pointer) {
        return () => {
        };
      } else if (typeof pointer === "function") {
        return pointer;
      } else if (typeof pointer === "string") {
        const arrowFuncPattern = /^\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*=>/;
        const functionPattern = /^\s*function\s*\(/;
        if (arrowFuncPattern.test(pointer) || functionPattern.test(pointer)) {
          return evaluate("Fez.getFunction(string)", "return " + pointer)();
        } else if (pointer.includes(".") && !pointer.includes("(")) {
          return evaluate("Fez.getFunction(string)", `return function() { return ${pointer}(); }`);
        } else {
          return evaluate("Fez.getFunction(string)", pointer);
        }
      }
      return () => {
      };
    };
    util.onReady = (callback) => {
      if (typeof document === "undefined") {
        callback();
      } else if (document.readyState === "loading") {
        document.addEventListener(
          "DOMContentLoaded",
          () => {
            callback();
          },
          { once: true }
        );
      } else {
        callback();
      }
    };
    util.fnv1 = (str) => {
      let hash2 = 2166136261;
      for (let i = 0; i < str.length; i++) {
        hash2 ^= str.charCodeAt(i);
        hash2 = Math.imul(hash2, 16777619) >>> 0;
      }
      return hash2.toString(36);
    };
    Fez3._.nameFromPath = (url) => {
      const clean = String(url).split(/[?#]/)[0];
      const base = clean.split("/").pop() || "";
      return base.replace(/\.[^.]*$/, "");
    };
    util.untilTrue = (func, pingRate) => {
      pingRate ||= 200;
      if (!func()) {
        setTimeout(() => {
          util.untilTrue(func, pingRate);
        }, pingRate);
      }
    };
    const DEFAULT_THROTTLE_DELAY = 200;
    util.throttle = (func, delay = DEFAULT_THROTTLE_DELAY) => {
      let lastRun = 0;
      let timeout;
      return function(...args) {
        const now = Date.now();
        if (now - lastRun >= delay) {
          func.apply(this, args);
          lastRun = now;
        } else {
          clearTimeout(timeout);
          timeout = setTimeout(
            () => {
              func.apply(this, args);
              lastRun = Date.now();
            },
            delay - (now - lastRun)
          );
        }
      };
    };
    util.isTruthy = (v) => {
      if (Array.isArray(v)) {
        return v.length > 0;
      }
      if (v && typeof v === "object") {
        return Object.keys(v).length > 0;
      }
      return !!v;
    };
    util.toPairs = (c) => {
      if (Array.isArray(c)) {
        return c.map((v, i) => [v, i]);
      }
      if (c && typeof c === "object") {
        return Object.entries(c);
      }
      return [];
    };
    Fez3.tag = (tag, opts = {}, html = "") => {
      const json = encodeURIComponent(JSON.stringify(opts));
      return `<${tag} data-props="${json}">${html}</${tag}>`;
    };
    util.typeof = (data) => {
      if (data === null || data === void 0) {
        return "u";
      }
      if (Array.isArray(data)) {
        return "a";
      }
      const t = typeof data;
      if (t === "function") {
        return "f";
      }
      if (t === "string") {
        return "s";
      }
      if (t === "number") {
        return Number.isInteger(data) ? "i" : "n";
      }
      if (t === "object") {
        return "o";
      }
      return t[0];
    };
  };

  // src/fez/utils/css_mixin.js
  var CssMixins = {};
  var escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  var declRe = (key) => new RegExp(`(^|[\\s{;])(?::|@include\\s+)${escapeRe(key)}\\s*;`, "g");
  var blockRe = (key) => new RegExp(`(^|[\\s{;])(?::|@include\\s+)${escapeRe(key)}(?=\\s+\\{)`, "g");
  var css_mixin_default = (Fez3) => {
    Fez3.css.mixin = (name, content) => {
      if (content !== void 0) {
        CssMixins[name] = { body: content, decl: declRe(name), block: blockRe(name) };
        return;
      }
      for (const [key, mixin] of Object.entries(CssMixins)) {
        if (!name.includes(key)) {
          continue;
        }
        name = name.replace(mixin.decl, (_, lead) => `${lead}${mixin.body.replace(/;\s*$/, "")};`);
        name = name.replace(mixin.block, (_, lead) => `${lead}${mixin.body}`);
      }
      return name;
    };
    Fez3.css.mixin("mobile", "@media (max-width: 767px)");
    Fez3.css.mixin("tablet", "@media (min-width: 768px) and (max-width: 1023px)");
    Fez3.css.mixin("desktop", "@media (min-width:  1200px)");
    Fez3.css.mixin("dark", "&:where(.dark, .dark *)");
  };

  // src/fez/root.js
  var Fez2 = (name, klass) => {
    if (typeof name === "number") {
      const fez = Fez2._.instances.get(name);
      if (fez) {
        return fez;
      }
      Fez2.onError(
        "lookup",
        `Instance with UID "${name}" not found. Component may have been destroyed or never created.`,
        { uid: name }
      );
      return;
    }
    if (!name) {
      Fez2.onError(
        "lookup",
        "Fez() called without arguments. Expected component name, UID, or DOM node."
      );
      return;
    }
    if (klass) {
      const source = typeof klass === "function" ? klass.toString() : "";
      const isPureFn = typeof klass === "function" && !/^\s*class/.test(source) && (!klass.prototype || !/\b(this|new)\b/.test(source));
      if (isPureFn) {
        const list = Array.from(document.querySelectorAll(`.fez.${name}-fez`)).map((n2) => n2.fez).filter(Boolean);
        list.forEach((fez) => klass(fez));
        return list;
      }
      if (typeof klass !== "function") {
        return Fez2.find(klass, name);
      }
      return connect(name, klass);
    }
    const node = name.nodeName ? name.closest(".fez") : document.querySelector(name.includes("#") ? name : `.fez.${name}-fez`);
    if (!node) {
      Fez2.onError(
        "lookup",
        `Component "${name}" not found in DOM. Ensure the component is defined and rendered.`,
        { componentName: name }
      );
      return;
    }
    if (!node.fez) {
      Fez2.onError(
        "lookup",
        `DOM node "${name}" exists but has no Fez instance attached. Component may not be initialized yet.`,
        { node, tagName: name }
      );
      return;
    }
    return node.fez;
  };
  Fez2.WINDOW_EVENTS = WINDOW_EVENTS;
  Fez2.version = version;
  Fez2.index = lib_default;
  Fez2.find = (onode, name) => {
    let node = typeof onode === "string" ? document.body.querySelector(onode) : onode;
    if (node?.root && node.UID) {
      node = node.root;
    } else if (node?.jquery || Array.isArray(node)) {
      node = node[0];
    }
    if (!node?.closest) {
      return;
    }
    const selector = name ? `.fez.${name}-fez` : ".fez";
    const closestNode = node.closest(selector);
    if (closestNode?.fez) {
      return closestNode.fez;
    }
    Fez2.onError("find", `Node connector not found. Selector: "${selector}", node: ${onode}`, {
      original: onode,
      resolved: node,
      selector
    });
  };
  Fez2.css = (text) => {
    const name = cssHash(text);
    injectCss(flattenCss(`.${name} { ${text} }`));
    return name;
  };
  Fez2.css.extract = extractCss;
  Fez2.css.scoped = typeof CSSScopeRule !== "undefined" && !/Version\/26\.[0-3]\b|OS 26_[0-3]\b/.test(globalThis.navigator?.userAgent || "");
  Fez2.css.global = (cssClass, opts = {}) => {
    if (typeof cssClass === "function") {
      cssClass = cssClass();
    }
    let text = cssClass;
    if (opts.wrap) {
      text = `:fez { ${text} }`;
    }
    text = Fez2.css.mixin(text);
    if (opts.name) {
      text = text.replace(/:fez\b/g, `.fez.${opts.name}-fez`);
    }
    return injectCss(flattenCss(text, { scope: Fez2.css.scoped ? opts.name : null }));
  };
  attachMorph(Fez2);
  Fez2.subscribe = subscribe;
  Fez2.publish = publish;
  Fez2.localStorage = localstorage_default;
  Fez2.transitions = transitions;
  Fez2.onError = (kind, message, context) => {
    let componentName = context?.componentName || context?.name;
    if (!componentName && typeof message === "string") {
      const match = message.match(/<([^>]+)>/);
      if (match) {
        componentName = match[1];
      }
    }
    const prefix = componentName ? ` [${componentName}]` : "";
    const errorMsg = typeof message === "string" ? message : message?.message || String(message);
    const fullMessage = `Fez ${kind}:${prefix} ${errorMsg}`;
    if (context && Fez2.LOG) {
      console.error(fullMessage, context);
    } else {
      console.error(fullMessage);
    }
    const error = message instanceof Error ? message : context?.error;
    if (error instanceof Error && error.stack) {
      console.error(error.stack);
    }
    return fullMessage;
  };
  utility_default(Fez2);
  css_mixin_default(Fez2);
  Fez2.state = global_state_default;
  Fez2.util.animateSize = animateSize;
  Fez2._.fezAwait = awaitHelper;
  var needsCompiler = (what) => Fez2.onError(
    "compile",
    `${what} needs the runtime compiler: import '@dinoreic/fez/compiler' or precompile it with the bundler plugin`
  );
  Fez2.compile = () => needsCompiler("Fez.compile");
  Fez2._.createTemplate = () => {
    needsCompiler("A string template");
    return () => "";
  };
  Fez2._.htmlTemplate = (html, { name }) => {
    needsCompiler(`The string template of <${name}>`);
    return {};
  };
  Fez2._.instanceCount = 0;
  Fez2._.instances = /* @__PURE__ */ new Map();
  Fez2._.consoleError = (text, show) => {
    text = `Fez: ${text}`;
    console.error(text);
    if (show) {
      return `<span style="border: 1px solid red; font-size: 14px; padding: 3px 7px; background: #fee; border-radius: 4px;">${text}</span>`;
    }
  };
  Fez2._.consoleLog = (text) => {
    if (Fez2.LOG) {
      console.log(`Fez: ${String(text).substring(0, 180)}`);
    }
  };
  Fez2.util.onReady(() => Fez2._.consoleLog("Fez.LOG === true, logging enabled."));
  var root_default = Fez2;

  // src/fez-core.js
  var hasDOM = typeof window !== "undefined" && typeof document !== "undefined";
  var fezPrimary = hasDOM && !window.Fez;
  if (fezPrimary) {
    window.FezBase = FezBase;
    window.Fez = root_default;
    root_default._.nonce = document.currentScript?.nonce || void 0;
    root_default._.primary = true;
    Promise.resolve().then(() => init_defaults());
  }
  var observer = !hasDOM ? null : new MutationObserver((mutations) => {
    for (const { addedNodes, removedNodes } of mutations) {
      addedNodes.forEach((node) => {
        if (node.nodeType !== 1) {
          return;
        }
        if (node.matches?.("template[fez], xmp[fez], script[fez]")) {
          root_default.compile(node);
          node.remove();
        }
        node.querySelectorAll?.("template[fez], xmp[fez], script[fez]").forEach((tpl) => {
          root_default.compile(tpl);
          tpl.remove();
        });
      });
      removedNodes.forEach((node) => {
        if (node.nodeType !== 1) {
          return;
        }
        const cleanup = (el) => {
          if (el.fez && !el.fez._destroyed) {
            queueMicrotask(() => {
              if (!el.isConnected && el.fez && !el.fez._destroyed) {
                el.fez.fezOnDestroy();
              }
            });
          }
        };
        cleanup(node);
        node.querySelectorAll?.(".fez")?.forEach(cleanup);
      });
    }
  });
  if (fezPrimary) {
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true
    });
  }
  var fez_core_default = root_default;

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
    let index2;
    if (parsed.isDestructured) {
      head = "[" + parsed.params.join(", ") + "]";
      index2 = parsed.indexParam || (parsed.params.includes("i") || outerVars.includes("i") ? null : "i");
    } else if (parsed.params.length >= 3) {
      const params = [...parsed.params];
      index2 = params.pop();
      head = "[" + params.join(", ") + "]";
    } else {
      head = parsed.params[0];
      index2 = head === "i" ? "_i" : "i";
    }
    const hidden = `_fezI${depth}`;
    return {
      params: `${head}, ${hidden}, _fezA${depth}` + (index2 ? `, ${index2} = ${hidden}` : ""),
      implicitIndex: index2 === "i"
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
    return out.replace(/\u0000(\d+)\u0000/g, (_, index2) => raw[index2]);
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

  // src/fez/compile.js
  init_evaluate();

  // src/fez/lib/slim.js
  init_evaluate();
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
  function renderChildren(nodes2, depth, out, error) {
    let prevText = false;
    for (let i = 0; i < nodes2.length; i++) {
      const node = nodes2[i];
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
      const allowed2 = CONTINUATIONS[control.keyword];
      let closed = false;
      while (i + 1 < nodes2.length && nodes2[i + 1].text[0] === "-" && !closed) {
        const next = parseControl(nodes2[i + 1], error);
        if (!next || next.skip || !allowed2.includes(next.keyword)) {
          break;
        }
        i++;
        if (control.keyword === "if" && next.keyword === "else") {
          closed = true;
        }
        const expr = next.expr ? ` ${next.expr}` : "";
        out.push({ text: `{:${next.keyword}${expr}}`, line: nodes2[i].line, depth });
        renderChildren(nodes2[i].children, depth + 1, out, error);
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
  function lineAt(source, index2) {
    return source.slice(0, index2).split("\n").length;
  }
  function blockContent(raw) {
    return raw.replace(/^\r?\n/, "").replace(/\r?\n[ \t]*$/, "");
  }
  function contentLine(source, index2, raw) {
    return lineAt(source, index2) + (/^\r?\n/.test(raw) ? 1 : 0);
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
    return masked.split("\n").map((line) => line.trim()).join("\n").replace(/\u0000(\d+)\u0000/g, (_, index2) => kept[index2]);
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

  // src/fez/compile.js
  init_request();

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
    root.querySelectorAll("template[fez], xmp[fez]").forEach((n2) => compileBulk(n2));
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
  init_evaluate();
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
        (_, index2) => "${fez.fezGlobals.setHandler(" + handlers[index2] + ")}"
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
  var cache2 = /* @__PURE__ */ new Map();
  function createTemplate(text, opts = {}) {
    if (opts.scope) {
      return createTemplateCompiler(normalizeTemplateText(text, opts), opts);
    }
    const cacheKey = `${opts.name || ""}\0${opts.strict ? 1 : 0}\0${text}`;
    if (cache2.has(cacheKey)) {
      return cache2.get(cacheKey);
    }
    const normalized = normalizeTemplateText(text, opts);
    const fn = createTemplateCompiler(normalized, opts);
    cache2.set(cacheKey, fn);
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
  function loadCompilerDefaults(Fez3) {
    Fez3(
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
            this.fezHtmlFunc = Fez3._.createTemplate(template, {
              name: "fez-inline"
            });
          }
          if (props.state) {
            Object.assign(this.state, props.state);
          }
        }
      }
    );
    Fez3(
      "fez-demo-nav",
      class {
        PROPS = {
          for: { type: String, default: "" },
          offset: { type: Number, default: 16 },
          names: { type: Array, default: null }
        };
        init(props) {
          this.state.items = props.names || Fez3.index.withDemo().sort();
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
          return this.state.items.map((name, index2) => ({ name, index: index2 })).filter((item) => !query || item.name.toLowerCase().includes(query));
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
          } else if (Fez3.state.get("demoNavReveal")) {
            Fez3.state.set("demoNavReveal", false);
            this.reveal();
          }
        }
        // marker tracks the active link, so re-measure after every render
        afterRender() {
          this.setTimeout(() => this.updateMarker(), 0);
        }
        onRefresh(props, changed) {
          if ("names" in changed) {
            this.state.items = props.names || Fez3.index.withDemo().sort();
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
              this.state.items = Fez3.index.withDemo().sort();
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
          const index2 = Number(link.dataset.index);
          if (Number.isFinite(index2) && this.state.items[index2]) {
            this.select(this.state.items[index2]);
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
          Fez3.state.set("demoNavReveal", true);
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
          items.forEach((name, index2) => {
            const section = document.getElementById(this.sectionId(name));
            if (!section?.getBoundingClientRect) {
              return;
            }
            if (section.getBoundingClientRect().top <= focusLine) {
              nextIndex = index2;
            }
          });
          if (this.state.activeIndex !== nextIndex) {
            this.state.activeIndex = nextIndex;
          }
          this.updateMarker(nextIndex);
        }
        updateMarker(index2 = this.state.activeIndex) {
          if (index2 < 0) {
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
          const activeLink = this.find(`[data-index="${index2}"]`);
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
    Fez3(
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
          const notFez = (n2) => !n2.startsWith("fez-");
          let lastCount = 0;
          let stableTicks = 0;
          let nameTicks = 0;
          const checkReady = () => {
            if (name) {
              if (Fez3.index[name]?.demo) {
                this.state.components = [name];
                this.markReady();
              } else if (++nameTicks > (Fez3.index[name]?.class ? 20 : 50)) {
                this.state.components = [];
                this.markReady();
              } else {
                this.setTimeout(checkReady, 100);
              }
            } else {
              const all = Fez3.index.names().filter(notFez);
              if (all.length > 0 && all.length === lastCount) {
                stableTicks++;
              } else {
                stableTicks = 0;
              }
              lastCount = all.length;
              if (stableTicks >= 2) {
                this.state.components = Fez3.index.withDemo().filter(notFez).sort();
                this.state.undocumented = all.filter((n2) => !Fez3.index[n2]?.demo).sort();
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
          const html = Fez3.index[name]?.demo || "No demo HTML";
          Fez3.dev.dump("Demo HTML: " + name + "\n\n" + html);
        }
        showFez(name) {
          Fez3.dev.dump(
            "Fez source: " + name + "\n\n" + (Fez3.index[name]?.source || "Made via raw Fez API, source not available")
          );
        }
        openSingle(name) {
          const url = new URL(window.location.href);
          url.searchParams.set("fez", name);
          window.location.href = url.toString();
        }
        openCodePen(name) {
          const demo = Fez3.index[name]?.demo || "";
          const code = Fez3.index[name]?.source || "";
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
          Fez3.index.apply(name, el);
        }
        renderInfo(el) {
          const name = el.dataset.name;
          const data = Fez3.index.get(name);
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
  var joinPairs = (pairs2, sep, glue) => pairs2.map(([k, v]) => v === null ? k : `${k}${glue}${v}`).join(sep);
  var splitPath = (pathname) => {
    const parts = pathname.split("/");
    const pairs2 = [];
    let seg;
    while (parts.length > 1 && (seg = parts[parts.length - 1]).includes(":") && seg[0] !== ":") {
      parts.pop();
      const at = seg.indexOf(":");
      pairs2.unshift([seg.slice(0, at), seg.slice(at + 1)]);
    }
    return { path: parts.join("/") || "/", pairs: pairs2 };
  };
  var FezUrl = class {
    constructor(href) {
      const url = new URL(href == null ? currentHref() : String(href), currentHref());
      const { path, pairs: pairs2 } = splitPath(url.pathname);
      this._proto = url.protocol.slice(0, -1);
      this._host = url.hostname;
      this._port = url.port;
      this._path = path;
      this._pqs = pairs2;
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
      const index2 = this[list].findIndex(([k]) => decode(k) === name);
      if (arity === 1) {
        if (index2 === -1) {
          return void 0;
        }
        const raw = this[list][index2][1];
        return raw === null ? "" : decode(raw);
      }
      const rest = this[list].filter(([k]) => decode(k) !== name);
      if (!blank(value)) {
        rest.splice(index2 === -1 ? rest.length : index2, 0, [encode(name), encode(value)]);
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
      const { path, pairs: pairs2 } = splitPath(
        encodePath(blank(value) ? "/" : value).replace(/^(?!\/)/, "/")
      );
      this._path = path;
      for (const [k, v] of pairs2) {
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
  function attachUrl(Fez3) {
    const url = (href) => new FezUrl(href);
    for (const name of SHORTCUTS) {
      url[name] = (...args) => new FezUrl()[name](...args);
    }
    Fez3.url = url;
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
        return new Promise((resolve2) => {
          this.resolve = (detail) => {
            if (!this.settled) {
              this.settled = true;
              resolve2(detail);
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

  // src/fez/lib/dollar.js
  var HTML = /^\s*</;
  var isStr = (v) => typeof v === "string";
  var isFn = (v) => typeof v === "function";
  var arr = (v) => Array.prototype.slice.call(v);
  var uniq = (a) => [...new Set(a)];
  var hash = (str) => {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24)) >>> 0;
    }
    return h.toString(36);
  };
  var onReady = (fn) => document.readyState !== "loading" ? fn() : document.addEventListener("DOMContentLoaded", fn);
  var DISPLAY = {};
  var reveal = (el) => {
    el.style.display = "";
    if (getComputedStyle(el).display === "none") {
      const tag = el.tagName.toLowerCase();
      if (!DISPLAY[tag]) {
        const probe = document.createElement(tag);
        document.body.appendChild(probe);
        const d = getComputedStyle(probe).display;
        probe.remove();
        DISPLAY[tag] = d === "none" ? "block" : d;
      }
      el.style.display = DISPLAY[tag];
    }
  };
  var ONS = Symbol("fez.$.on");
  var evkey = (tok) => {
    const i = tok.indexOf(".");
    return i < 0 ? [tok, ""] : [tok.slice(0, i), tok.slice(i + 1)];
  };
  var Dollar = class extends Array {
  };
  var frag = (c) => {
    if (c instanceof Dollar) {
      return [...c];
    }
    if (c.nodeType) {
      return [c];
    }
    if (isStr(c)) {
      if (!HTML.test(c)) {
        return [document.createTextNode(c)];
      }
      const t = document.createElement("template");
      t.innerHTML = c.trim();
      return arr(t.content.childNodes);
    }
    return arr(c);
  };
  var nodes = (sel, ctx) => {
    if (!sel) {
      return [];
    }
    if (sel instanceof Dollar) {
      return [...sel];
    }
    if (isFn(sel)) {
      onReady(sel);
      return [];
    }
    if (sel.nodeType || sel === window) {
      return [sel];
    }
    if (isStr(sel)) {
      return HTML.test(sel) ? frag(sel) : arr((ctx ? $(ctx)[0] : document).querySelectorAll(sel));
    }
    return typeof sel.length === "number" ? arr(sel) : [sel];
  };
  var $ = (sel, ctx) => Dollar.from(nodes(sel, ctx));
  var collect = (set2, fn) => $(uniq([].concat(...[...set2].map(fn)).filter(Boolean)));
  var narrow = (set2, sel) => sel ? set2.filter(sel) : set2;
  var insert = (place) => function(c) {
    return this.each(function(i) {
      const list = frag(c).map((n2) => i ? n2.cloneNode(true) : n2);
      this[place](...list);
    });
  };
  Object.assign(Dollar.prototype, {
    each(fn) {
      [...this].forEach((e, i) => fn.call(e, i, e));
      return this;
    },
    map(fn) {
      return $([...this].map((e, i) => fn.call(e, i, e)));
    },
    filter(f) {
      return $([...this].filter((e, i) => isStr(f) ? e.matches(f) : f.call(e, i, e)));
    },
    get(i) {
      return i === void 0 ? [...this] : this[i < 0 ? this.length + i : i];
    },
    eq(i) {
      return $(this.get(i));
    },
    first() {
      return this.eq(0);
    },
    last() {
      return this.eq(-1);
    },
    add(sel) {
      return $(uniq([...this, ...nodes(sel)]));
    },
    not(sel) {
      return $([...this].filter((e) => isFn(sel) ? !sel(e) : !e.matches(sel)));
    },
    is(sel) {
      return [...this].some((e) => isFn(sel) ? sel(e) : e.matches(sel));
    },
    addClass(c) {
      return this.each(function() {
        this.classList.add(...c.split(/\s+/).filter(Boolean));
      });
    },
    removeClass(c) {
      return this.each(function() {
        this.classList.remove(...c.split(/\s+/).filter(Boolean));
      });
    },
    toggleClass(c, force) {
      return this.each(function() {
        c.split(/\s+/).filter(Boolean).forEach((n2) => this.classList.toggle(n2, force));
      });
    },
    hasClass(c) {
      return [...this].some((e) => e.classList.contains(c));
    },
    attr(n2, v) {
      if (v === void 0 && isStr(n2)) {
        return this[0]?.getAttribute(n2);
      }
      return this.each(function() {
        if (typeof n2 === "object") {
          Object.entries(n2).forEach(([k, x]) => this.setAttribute(k, x));
        } else {
          this.setAttribute(n2, v);
        }
      });
    },
    removeAttr(n2) {
      return this.each(function() {
        this.removeAttribute(n2);
      });
    },
    prop(n2, v) {
      return v === void 0 ? this[0]?.[n2] : this.each(function() {
        this[n2] = v;
      });
    },
    data(n2, v) {
      return v === void 0 ? this[0]?.dataset[n2] : this.each(function() {
        this.dataset[n2] = v;
      });
    },
    css(n2, v) {
      if (typeof n2 === "object") {
        return this.each(function() {
          Object.assign(this.style, n2);
        });
      }
      if (v === void 0) {
        return this[0] && getComputedStyle(this[0])[n2];
      }
      return this.each(function() {
        this.style[n2] = v;
      });
    },
    val(v) {
      return v === void 0 ? this[0]?.value : this.each(function() {
        this.value = v;
      });
    },
    html(v) {
      return v === void 0 ? this[0]?.innerHTML : this.each(function() {
        this.innerHTML = v;
      });
    },
    text(v) {
      return v === void 0 ? this[0]?.textContent : this.each(function() {
        this.textContent = v;
      });
    },
    serialize() {
      return new URLSearchParams(new FormData(this[0])).toString();
    },
    width() {
      return this[0] ? this[0].getBoundingClientRect().width : 0;
    },
    height() {
      return this[0] ? this[0].getBoundingClientRect().height : 0;
    },
    offset() {
      const r = this[0].getBoundingClientRect();
      return { top: r.top + window.scrollY, left: r.left + window.scrollX };
    },
    scrollTop(v) {
      return v === void 0 ? this[0]?.scrollTop : this.each(function() {
        this.scrollTop = v;
      });
    },
    show() {
      return this.each(function() {
        reveal(this);
      });
    },
    hide() {
      return this.each(function() {
        this.style.display = "none";
      });
    },
    toggle(force) {
      return this.each(function() {
        const show = force === void 0 ? getComputedStyle(this).display === "none" : force;
        if (show) {
          reveal(this);
        } else {
          this.style.display = "none";
        }
      });
    },
    append: insert("append"),
    prepend: insert("prepend"),
    before: insert("before"),
    after: insert("after"),
    replaceWith: insert("replaceWith"),
    appendTo(t) {
      $(t).append(this);
      return this;
    },
    prependTo(t) {
      $(t).prepend(this);
      return this;
    },
    clone() {
      return $([...this].map((e) => e.cloneNode(true)));
    },
    empty() {
      return this.each(function() {
        this.replaceChildren();
      });
    },
    remove() {
      return this.each(function() {
        this.remove();
      });
    },
    find(sel) {
      return collect(this, (e) => arr(e.querySelectorAll(sel)));
    },
    children(sel) {
      return narrow(
        collect(this, (e) => arr(e.children)),
        sel
      );
    },
    closest(sel) {
      return collect(this, (e) => e.closest(sel));
    },
    parent(sel) {
      return narrow(
        collect(this, (e) => e.parentElement),
        sel
      );
    },
    parents(sel) {
      const ups = (e) => {
        const out = [];
        for (let p = e.parentElement; p; p = p.parentElement) {
          out.push(p);
        }
        return out;
      };
      return narrow(collect(this, ups), sel);
    },
    next(sel) {
      return narrow(
        collect(this, (e) => e.nextElementSibling),
        sel
      );
    },
    prev(sel) {
      return narrow(
        collect(this, (e) => e.previousElementSibling),
        sel
      );
    },
    siblings(sel) {
      return narrow(
        collect(this, (e) => arr(e.parentNode.children).filter((c) => c !== e)),
        sel
      );
    },
    on(type, sel, fn) {
      const dele = isStr(sel);
      const cb = dele ? fn : sel;
      const h = dele ? function(ev) {
        const t = ev.target.closest?.(sel);
        if (t && this.contains(t)) {
          cb.call(t, ev);
        }
      } : cb;
      if (dele) {
        cb.__fezDelegate = h;
      }
      return this.each(function() {
        const reg = this[ONS] ||= [];
        type.split(/\s+/).forEach((tok) => {
          const [ev, ns] = evkey(tok);
          const key = ns || hash((dele ? sel + "\0" : "") + String(cb));
          const i = reg.findIndex((e) => e.ev === ev && e.key === key);
          if (i >= 0) {
            this.removeEventListener(ev, reg[i].h);
            reg.splice(i, 1);
          }
          reg.push({ ev, key, h });
          this.addEventListener(ev, h);
        });
      });
    },
    off(type, fn) {
      const target = fn && (fn.__fezDelegate || fn);
      return this.each(function() {
        const reg = this[ONS] || [];
        type.split(/\s+/).forEach((tok) => {
          const [ev, ns] = evkey(tok);
          if (target && ev) {
            this.removeEventListener(ev, target);
          }
          for (let i = reg.length - 1; i >= 0; i--) {
            const e = reg[i];
            if ((!ev || e.ev === ev) && (!ns || e.key === ns) && (!target || e.h === target)) {
              this.removeEventListener(e.ev, e.h);
              reg.splice(i, 1);
            }
          }
        });
      });
    },
    one(type, sel, fn) {
      const dele = isStr(sel);
      const cb = dele ? fn : sel;
      return this.each(function() {
        const node = this;
        const h = function(ev) {
          const t = dele ? ev.target.closest?.(sel) : node;
          if (dele && !(t && node.contains(t))) {
            return;
          }
          type.split(/\s+/).forEach((tok) => node.removeEventListener(evkey(tok)[0], h));
          cb.call(t, ev);
        };
        type.split(/\s+/).forEach((tok) => node.addEventListener(evkey(tok)[0], h));
      });
    },
    trigger(type, detail) {
      return this.each(function() {
        this.dispatchEvent(new CustomEvent(type, { bubbles: true, cancelable: true, detail }));
      });
    },
    ready(fn) {
      onReady(fn);
      return this;
    }
  });
  "click focus blur submit change input keydown keyup".split(" ").forEach((ev) => {
    Dollar.prototype[ev] = function(fn) {
      if (fn !== void 0) {
        return this.on(ev, fn);
      }
      return this.each(function() {
        if (isFn(this[ev])) {
          this[ev]();
        } else {
          $(this).trigger(ev);
        }
      });
    };
  });
  $.fn = Dollar.prototype;
  $.ready = onReady;
  function attachDollar(Fez3) {
    const chain = (req, success) => {
      req.done = (f) => (req.then((res) => res.ok && f(res.data, res)), req);
      req.fail = (f) => (req.then((res) => !res.ok && f(res)), req);
      req.always = (f) => (req.then(f), req);
      return success ? req.done(success) : req;
    };
    $.ajax = (o) => {
      const { type, success, error, complete, contentType, ...rest } = o;
      const json = rest.json || contentType === "json" || contentType === "application/json";
      const req = chain(Fez3.req({ ...rest, method: type || rest.method, json }), success);
      if (error) {
        req.fail(error);
      }
      if (complete) {
        req.always(complete);
      }
      return req;
    };
    const shorthand = (method) => (url, data, success) => {
      if (isFn(data)) {
        success = data;
        data = void 0;
      }
      return chain(Fez3.req({ method, url, data }), success);
    };
    $.get = shorthand("GET");
    $.post = shorthand("POST");
    $.param = Fez3.req.param;
    Fez3.$ = $;
  }

  // src/fez/addons/dollar.js
  attachDollar(fez_core_default);
  Object.defineProperty(FezBase.prototype, "$root", {
    configurable: true,
    get() {
      return fez_core_default.$(this.root);
    }
  });

  // src/fez/utils/dump.js
  var log_pretty_print = (html) => {
    const parts = html.split(/(<\/?[^>]+>)/g).map((p) => p.trim()).filter((p) => p);
    let indent = 0;
    const lines = [];
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const nextPart = parts[i + 1];
      const nextNextPart = parts[i + 2];
      if (part.startsWith("<")) {
        if (!part.startsWith("</") && !part.endsWith("/>") && nextPart && !nextPart.startsWith("<") && nextNextPart && nextNextPart.startsWith("</")) {
          const actualIndent = Math.max(0, indent);
          lines.push("  ".repeat(actualIndent) + part + nextPart + nextNextPart);
          i += 2;
        } else if (part.startsWith("</")) {
          indent--;
          const actualIndent = Math.max(0, indent);
          lines.push("  ".repeat(actualIndent) + part);
        } else if (part.endsWith("/>") || part.includes(" />")) {
          const actualIndent = Math.max(0, indent);
          lines.push("  ".repeat(actualIndent) + part);
        } else {
          const actualIndent = Math.max(0, indent);
          lines.push("  ".repeat(actualIndent) + part);
          indent++;
        }
      } else if (part) {
        const actualIndent = Math.max(0, indent);
        lines.push("  ".repeat(actualIndent) + part);
      }
    }
    return lines.join("\n");
  };
  var LOG = (() => {
    const logs = [];
    const logTypes = [];
    let currentIndex = 0;
    let renderContent = null;
    const onKeydown = (e) => {
      if (e.key === "Escape") {
        const dialog = document.getElementById("dump-dialog");
        const button = document.getElementById("log-reopen-button");
        if (dialog) {
          e.preventDefault();
          dialog.remove();
          createLogButton();
        } else if (button) {
          e.preventDefault();
          button.remove();
          showLogDialog();
        }
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowDown") {
        const dialog = document.getElementById("dump-dialog");
        if (dialog && logs.length > 0) {
          e.preventDefault();
          if (e.key === "ArrowLeft" && currentIndex > 0) {
            currentIndex--;
            localStorage.setItem("_LOG_INDEX", currentIndex);
            renderContent();
          } else if (e.key === "ArrowRight" && currentIndex < logs.length - 1) {
            currentIndex++;
            localStorage.setItem("_LOG_INDEX", currentIndex);
            renderContent();
          } else if (e.key === "ArrowUp" && currentIndex > 0) {
            currentIndex = Math.max(0, currentIndex - 5);
            localStorage.setItem("_LOG_INDEX", currentIndex);
            renderContent();
          } else if (e.key === "ArrowDown" && currentIndex < logs.length - 1) {
            currentIndex = Math.min(logs.length - 1, currentIndex + 5);
            localStorage.setItem("_LOG_INDEX", currentIndex);
            renderContent();
          }
        }
      }
    };
    if (typeof document !== "undefined") {
      document.addEventListener("keydown", onKeydown);
    }
    const createLogButton = () => {
      let btn = document.getElementById("log-reopen-button");
      if (!btn) {
        btn = document.body.appendChild(document.createElement("button"));
        btn.id = "log-reopen-button";
        btn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;margin-right:4px"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>LOG';
        btn.style.cssText = "position:fixed; top: 10px; right: 10px;padding:10px 20px;background:#ff3333;color:#fff;border:none;cursor:pointer;font:14px/1.4 monospace;z-index:2147483647;border-radius:8px;display:flex;align-items:center;opacity:1;visibility:visible;box-shadow:0 4px 12px rgba(255,51,51,0.3)";
        btn.onclick = () => {
          btn.remove();
          showLogDialog();
        };
      }
    };
    const showLogDialog = () => {
      const existingBtn = document.getElementById("log-reopen-button");
      if (existingBtn) {
        existingBtn.remove();
      }
      let d = document.getElementById("dump-dialog");
      if (!d) {
        d = document.body.appendChild(document.createElement("div"));
        d.id = "dump-dialog";
        d.style.cssText = "position:fixed; top:20px; left:20px; right:20px; max-height:calc(100vh - 40px);background:#fff; border:1px solid #333; box-shadow:0 0 10px rgba(0,0,0,0.5);padding:20px; overflow:auto; z-index:2147483646; font:13px/1.4 monospace;white-space:pre; display:block; opacity:1; visibility:visible";
      }
      const savedIndex = parseInt(localStorage.getItem("_LOG_INDEX"));
      if (!isNaN(savedIndex) && savedIndex >= 0 && savedIndex < logs.length) {
        currentIndex = savedIndex;
      } else {
        currentIndex = logs.length - 1;
      }
      renderContent = () => {
        const buttons = logs.map((_, i) => {
          let bgColor = "#f0f0f0";
          if (i !== currentIndex) {
            if (logTypes[i] === "object") {
              bgColor = "#d6e3ef";
            } else if (logTypes[i] === "array") {
              bgColor = "#d8d5ef";
            }
          }
          return `<button style="font-size: 14px; font-weight: 400; padding:2px 6px; margin: 0 2px 2px 0;cursor:pointer;background:${i === currentIndex ? "#333" : bgColor};color:${i === currentIndex ? "#fff" : "#000"}" data-index="${i}">${i + 1}</button>`;
        }).join("");
        d.innerHTML = '<div style="display:flex;flex-direction:column;height:100%"><div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px"><div style="display:flex;flex-wrap:wrap;gap:4px;flex:1;margin-right:10px">' + buttons + '</div><div style="display:flex;gap:4px;flex-shrink:0"><button data-action="clear" style="padding:4px 8px;cursor:pointer">clear all</button><button data-action="close" style="padding:4px 8px;cursor:pointer">&times;</button></div></div><xmp style="font-family:monospace;flex:1;overflow:auto;margin:0;padding:0;color:#000;background:#fff;font-size:14px;line-height:22px">' + logs[currentIndex] + "</xmp></div>";
        d.querySelector('button[data-action="close"]').onclick = () => {
          d.remove();
          createLogButton();
        };
        d.querySelector('button[data-action="clear"]').onclick = () => {
          logs.length = 0;
          logTypes.length = 0;
          currentIndex = 0;
          localStorage.removeItem("_LOG_INDEX");
          d.remove();
          const btn = document.getElementById("log-reopen-button");
          if (btn) {
            btn.remove();
          }
        };
        d.querySelectorAll("button[data-index]").forEach((btn) => {
          btn.onclick = () => {
            currentIndex = parseInt(btn.dataset.index);
            localStorage.setItem("_LOG_INDEX", currentIndex);
            renderContent();
          };
        });
      };
      renderContent();
    };
    return (o) => {
      if (!document.body) {
        window.requestAnimationFrame(() => LOG(o));
        return;
      }
      let originalType = typeof o;
      if (o instanceof Node) {
        if (o.nodeType === Node.TEXT_NODE) {
          o = o.textContent || String(o);
        } else {
          o = log_pretty_print(o.outerHTML);
        }
      }
      if (o === void 0) {
        o = "undefined";
      }
      if (o === null) {
        o = "null";
      }
      if (Array.isArray(o)) {
        originalType = "array";
      } else if (typeof o === "object" && o !== null) {
        originalType = "object";
      }
      if (typeof o !== "string") {
        o = JSON.stringify(
          o,
          (key, value) => {
            if (typeof value === "function") {
              return String(value);
            }
            return value;
          },
          2
        ).replaceAll("<", "&lt;");
      }
      o = o.trim();
      logs.push(o + `

type: ${originalType}`);
      logTypes.push(originalType);
      currentIndex = logs.length - 1;
      localStorage.setItem("_LOG_INDEX", currentIndex);
      if (document.getElementById("dump-dialog")) {
        if (renderContent) {
          renderContent();
        }
      } else {
        showLogDialog();
      }
    };
  })();
  if (typeof window !== "undefined" && !window.LOG) {
    window.LOG = LOG;
  }
  var dump_default = LOG;

  // src/fez/utils/highlight_all.js
  var highlightAll = () => {
    const port = parseInt(window.location.port) || 80;
    if (!(Fez.DEV === true || port > 2999 && Fez.DEV !== false)) {
      return;
    }
    const existingHighlights = document.querySelectorAll(".fez-highlight-overlay");
    if (existingHighlights.length > 0) {
      existingHighlights.forEach((el) => el.remove());
      return;
    }
    const allElements = document.querySelectorAll(".fez");
    allElements.forEach((el) => {
      let componentName = null;
      if (el.classList.contains("fez") && el.fez && el.fez.fezName) {
        componentName = el.fez.fezName;
      }
      if (componentName) {
        const overlay = document.createElement("div");
        overlay.className = "fez-highlight-overlay";
        const rect = el.getBoundingClientRect();
        const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
        const scrollLeft = window.pageXOffset || document.documentElement.scrollLeft;
        overlay.style.cssText = `
        position: absolute;
        top: ${rect.top + scrollTop}px;
        left: ${rect.left + scrollLeft}px;
        width: ${rect.width}px;
        height: ${rect.height}px;
        border: 1px solid red;
        pointer-events: none;
        z-index: 9999;
      `;
        const label = document.createElement("div");
        label.textContent = componentName;
        label.style.cssText = `
        position: absolute;
        top: -20px;
        left: 0;
        background: red;
        color: white;
        padding: 4px 6px 2px 6px;
        font-size: 14px;
        font-family: monospace;
        line-height: 1;
        white-space: nowrap;
        cursor: pointer;
        pointer-events: auto;
        text-transform: uppercase;
      `;
        label.addEventListener("click", (e) => {
          e.stopPropagation();
          Fez.dev.dump(el);
        });
        overlay.appendChild(label);
        document.body.appendChild(overlay);
      }
    });
  };
  if (typeof document !== "undefined") {
    document.addEventListener("keydown", (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "e") {
        if (!event.target?.closest?.("form")) {
          event.preventDefault();
          highlightAll();
        }
      }
    });
  }
  var highlight_all_default = highlightAll;

  // src/fez/addons/dev.js
  fez_core_default.dev = { dump: dump_default, highlightAll: highlight_all_default };

  // src/fez.js
  var fez_default = fez_core_default;
})();
//# sourceMappingURL=fez.js.map
