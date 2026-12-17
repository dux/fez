// v: 4.3.5 | AGENTS: https://raw.githubusercontent.com/dux/fez/refs/heads/main/AGENTS.md

// src/fez/lib/evaluate.js
function evaluate(what, ...args) {
  return new Function(...args);
}

// src/fez/lib/request.js
var CACHE_MAX = 100;
var cache = /* @__PURE__ */ new Map();
var inflight = /* @__PURE__ */ new Map();
var isBlob = (v) => typeof Blob !== "undefined" && v instanceof Blob;
var isRaw = (v) => typeof v === "string" || isBlob(v) || v instanceof ArrayBuffer || typeof FormData !== "undefined" && v instanceof FormData || typeof URLSearchParams !== "undefined" && v instanceof URLSearchParams;
var pairs = (obj, scope, out = []) => {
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
var param = (obj) => pairs(obj).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
var queryString = (data) => {
  if (typeof data === "string") {
    return data.replace(/^\?/, "");
  }
  if (isRaw(data)) {
    return new URLSearchParams(data).toString();
  }
  return param(data);
};
var encodeBody = (data, json) => {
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
var sameOrigin = (url) => {
  if (typeof location === "undefined") {
    return true;
  }
  try {
    return new URL(url, location.href).origin === location.origin;
  } catch {
    return false;
  }
};
var parseHeaders = (raw) => {
  const headers = new Headers();
  for (const line of (raw || "").trim().split(/[\r\n]+/)) {
    const i = line.indexOf(":");
    if (i > 0) {
      headers.append(line.slice(0, i).trim(), line.slice(i + 1).trim());
    }
  }
  return headers;
};
var progress = (fn) => (e) => fn({
  loaded: e.loaded,
  total: e.lengthComputable ? e.total : 0,
  percent: e.lengthComputable && e.total ? Math.round(e.loaded / e.total * 100) : null
});
var send = (o) => {
  const xhr = new XMLHttpRequest();
  const promise = new Promise((resolve) => {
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
      resolve(res);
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
request.headers = {};
request.clearCache = () => {
  cache.clear();
  inflight.clear();
};
request.param = param;
var loadText = (url) => request(url, { cache: 300 }).then((res) => {
  if (!res.ok) {
    const why = res.error || `${res.status} ${res.statusText}`.trim();
    throw new Error(`${why} for GET ${url}`);
  }
  return res.data;
});

export {
  evaluate,
  request,
  loadText
};
//# sourceMappingURL=chunk-GJKNTAIC.js.map
