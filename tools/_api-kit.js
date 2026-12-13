/* API kit for the API Tester (tools/api-tester.js).
 * Everything that is not screen code: the request model, {{variables}}, building a fetch() call,
 * auth (Bearer, Basic, API key, OAuth 2.0, AWS Signature v4), cURL parsing and generating,
 * code snippets in a dozen languages, collection import and export (v2.0 / v2.1 collection JSON,
 * environment files, OpenAPI 3 and Swagger 2 JSON, cURL, our own backups) and the script sandbox
 * that runs pre-request and test scripts in a Web Worker.
 *
 * Load with `await PW.loadScript('tools/_api-kit.js')`, then use `PW.apiKit`. */
(function (PW) {
  'use strict';
  if (PW.apiKit) return;
  const K = (PW.apiKit = {});

  /* ------------------------------------------------------------------ *
   * Model
   * ------------------------------------------------------------------ */
  K.METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
  K.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  const row = (key = '', value = '', extra) => Object.assign({ key, value, enabled: true, desc: '' }, extra);
  K.row = row;
  K.newRequest = (o) => Object.assign({
    id: K.uid(), type: 'request', name: 'New request', method: 'GET', url: '',
    params: [], headers: [], auth: { type: 'inherit' },
    body: { mode: 'none', raw: '', lang: 'json', urlencoded: [], formdata: [], graphql: { query: '', variables: '' }, fileName: '' },
    scripts: { pre: '', test: '' }, settings: { timeout: 0, redirect: 'follow', credentials: 'omit' }, desc: '',
  }, o || {});
  K.newFolder = (name) => ({ id: K.uid(), type: 'folder', name: name || 'New folder', items: [], auth: { type: 'inherit' }, scripts: { pre: '', test: '' }, desc: '' });
  K.newCollection = (name) => ({ id: K.uid(), type: 'collection', name: name || 'New collection', items: [], auth: { type: 'none' }, scripts: { pre: '', test: '' }, variables: [], desc: '' });
  K.newEnvironment = (name) => ({ id: K.uid(), name: name || 'New environment', vars: [] });
  /** Fill in any missing parts of a stored request (older saves, imports). */
  K.fixRequest = (r) => {
    const d = K.newRequest();
    r = Object.assign(d, r);
    r.body = Object.assign(K.newRequest().body, r.body || {});
    r.body.graphql = Object.assign({ query: '', variables: '' }, r.body.graphql || {});
    r.scripts = Object.assign({ pre: '', test: '' }, r.scripts || {});
    r.settings = Object.assign({ timeout: 0, redirect: 'follow', credentials: 'omit' }, r.settings || {});
    ['params', 'headers'].forEach((k) => { r[k] = (r[k] || []).map((x) => row(x.key, x.value, { enabled: x.enabled !== false, desc: x.desc || '' })); });
    r.body.urlencoded = (r.body.urlencoded || []).map((x) => row(x.key, x.value, { enabled: x.enabled !== false }));
    r.body.formdata = (r.body.formdata || []).map((x) => row(x.key, x.value, { enabled: x.enabled !== false, type: x.type === 'file' ? 'file' : 'text', fileName: x.fileName || '' }));
    r.auth = r.auth || { type: 'inherit' };
    return r;
  };
  K.clone = (o) => JSON.parse(JSON.stringify(o));
  /** Walk a collection tree. fn(item, parents) */
  K.walk = (items, fn, parents = []) => { for (const it of items || []) { fn(it, parents); if (it.items) K.walk(it.items, fn, parents.concat(it)); } };
  K.findPath = (col, id) => { let out = null; K.walk(col.items, (it, ps) => { if (it.id === id) out = [col].concat(ps, it); }); return out; };

  /* ------------------------------------------------------------------ *
   * Variables
   * ------------------------------------------------------------------ */
  const FIRST = ['Ava', 'Noah', 'Mia', 'Leo', 'Zara', 'Omar', 'Ivy', 'Raj', 'Lena', 'Kai'];
  const LAST = ['Patel', 'Nguyen', 'Garcia', 'Smith', 'Kim', 'Okafor', 'Rossi', 'Silva', 'Novak', 'Chen'];
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
  K.DYNAMIC = {
    $guid: uuid, $randomUUID: uuid,
    $timestamp: () => String(Math.floor(Date.now() / 1000)),
    $isoTimestamp: () => new Date().toISOString(),
    $randomInt: () => String(Math.floor(Math.random() * 1001)),
    $randomFirstName: () => pick(FIRST), $randomLastName: () => pick(LAST),
    $randomFullName: () => pick(FIRST) + ' ' + pick(LAST),
    $randomEmail: () => pick(FIRST).toLowerCase() + '.' + pick(LAST).toLowerCase() + Math.floor(Math.random() * 100) + '@example.com',
    $randomBoolean: () => String(Math.random() < 0.5),
    $randomColor: () => pick(['red', 'green', 'blue', 'teal', 'amber', 'violet']),
    $randomHexColor: () => '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0'),
    $randomAlphaNumeric: () => Math.random().toString(36).charAt(2) || 'a',
    $randomWord: () => pick(['cloud', 'pocket', 'river', 'maple', 'ember', 'quartz', 'harbor', 'lumen']),
  };
  /** scopes: array of {name -> value} objects, highest priority first. */
  K.lookup = (name, scopes) => {
    for (const s of scopes) if (s && Object.prototype.hasOwnProperty.call(s, name)) return s[name];
    return undefined;
  };
  K.resolve = (str, scopes, missing) => {
    if (str == null) return '';
    str = String(str);
    for (let pass = 0; pass < 5 && str.indexOf('{{') >= 0; pass++) {
      let changed = false;
      str = str.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (m, name) => {
        if (name[0] === '$' && K.DYNAMIC[name]) { changed = true; return K.DYNAMIC[name](); }
        const v = K.lookup(name, scopes);
        if (v === undefined) { if (missing && pass === 0) missing.add(name); return m; }
        changed = true; return String(v);
      });
      if (!changed) break;
    }
    return str;
  };
  K.varsToObj = (list) => { const o = {}; (list || []).forEach((v) => { if (v && v.key && v.enabled !== false) o[v.key] = v.value == null ? '' : String(v.value); }); return o; };
  K.objToVars = (obj, old) => {
    const prev = {}; (old || []).forEach((v) => { prev[v.key] = v; });
    return Object.keys(obj).map((k) => Object.assign({}, prev[k] || { enabled: true, secret: false }, { key: k, value: String(obj[k]) }));
  };

  /* ------------------------------------------------------------------ *
   * URLs and query parameters
   * ------------------------------------------------------------------ */
  const dec = (s) => { try { return decodeURIComponent(String(s).replace(/\+/g, ' ')); } catch (e) { return s; } };
  /** Split a URL (which may hold {{vars}}) into its base and its query rows. */
  K.splitUrl = (url) => {
    url = String(url || '');
    const hashAt = url.indexOf('#');
    const noHash = hashAt >= 0 ? url.slice(0, hashAt) : url;
    const q = noHash.indexOf('?');
    if (q < 0) return { base: noHash, params: [], hash: hashAt >= 0 ? url.slice(hashAt) : '' };
    const params = noHash.slice(q + 1).split('&').filter((p) => p !== '').map((p) => {
      const eq = p.indexOf('=');
      return eq < 0 ? row(dec(p), '', { noEq: true }) : row(dec(p.slice(0, eq)), dec(p.slice(eq + 1)));
    });
    return { base: noHash.slice(0, q), params, hash: hashAt >= 0 ? url.slice(hashAt) : '' };
  };
  // Keep {{var}} readable while encoding the rest of a query part.
  const encPart = (s) => String(s).split(/(\{\{[^{}]*\}\})/).map((x, i) => (i % 2 ? x : encodeURIComponent(x).replace(/%20/g, '+').replace(/%2C/g, ',').replace(/%3A/gi, ':').replace(/%2F/gi, '/').replace(/%40/g, '@').replace(/%24/g, '$'))).join('');
  K.joinUrl = (base, params, hash) => {
    const on = (params || []).filter((p) => p.enabled !== false && (p.key !== '' || p.value !== ''));
    const qs = on.map((p) => encPart(p.key) + (p.noEq && p.value === '' ? '' : '=' + encPart(p.value))).join('&');
    return String(base || '') + (qs ? '?' + qs : '') + (hash || '');
  };
  K.withScheme = (u) => (/^[a-z][a-z0-9+.-]*:\/\//i.test(u) ? u : (u ? 'https://' + u.replace(/^\/\//, '') : u));
  const rfc3986 = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

  /* ------------------------------------------------------------------ *
   * Base64 and hashing
   * ------------------------------------------------------------------ */
  /** UTF-8 bytes of a string (TextEncoder where there is one). */
  K.utf8 = (str) => {
    str = String(str == null ? '' : str);
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    const bin = unescape(encodeURIComponent(str)); const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };
  K.b64 = (str) => { const b = K.utf8(str); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); };
  const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
  const enc = (s) => (typeof s === 'string' ? K.utf8(s) : s);
  async function sha256(data) { return crypto.subtle.digest('SHA-256', enc(data)); }
  async function hmac(key, data) {
    const k = await crypto.subtle.importKey('raw', enc(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return crypto.subtle.sign('HMAC', k, enc(data));
  }

  /* ------------------------------------------------------------------ *
   * Auth
   * ------------------------------------------------------------------ */
  K.AUTH_TYPES = [
    ['inherit', 'Inherit from parent'], ['none', 'No auth'], ['bearer', 'Bearer token'], ['basic', 'Basic auth'],
    ['apikey', 'API key'], ['oauth2', 'OAuth 2.0'], ['awsv4', 'AWS Signature'],
  ];
  /** The auth that applies to a request: its own, or the nearest parent's. */
  K.effectiveAuth = (req, parents) => {
    if (req.auth && req.auth.type && req.auth.type !== 'inherit') return { auth: req.auth, from: null };
    for (let i = (parents || []).length - 1; i >= 0; i--) {
      const a = parents[i].auth;
      if (a && a.type && a.type !== 'inherit') return { auth: a, from: parents[i] };
    }
    return { auth: { type: 'none' }, from: null };
  };

  /* ------------------------------------------------------------------ *
   * Preparing a request: variables resolved, auth and default headers added.
   * Returns a plain object used for sending, code snippets and history.
   * ------------------------------------------------------------------ */
  const CT = { json: 'application/json', xml: 'application/xml', text: 'text/plain', html: 'text/html', javascript: 'application/javascript' };
  K.hasHeader = (list, name) => list.some((h) => h[0].toLowerCase() === name.toLowerCase());
  K.prepare = (req, scopes, opts) => {
    opts = opts || {};
    const missing = new Set();
    const R = (s) => K.resolve(s, scopes, missing);
    const method = (R(req.method) || 'GET').toUpperCase();
    const sp = K.splitUrl(R(req.url).trim());
    // Params from the table win over the URL text (they are kept in step by the editor).
    const params = (req.params && req.params.length ? req.params.filter((p) => p.enabled !== false) : sp.params)
      .map((p) => row(R(p.key), R(p.value), { noEq: p.noEq }));
    const headers = (req.headers || []).filter((h) => h.enabled !== false && String(h.key).trim()).map((h) => [R(h.key).trim(), R(h.value)]);
    const b = req.body || {};
    let body = { kind: 'none' };
    if (!/^(GET|HEAD)$/.test(method) || opts.bodyOnGet) {
      if (b.mode === 'raw') { body = { kind: 'text', text: R(b.raw) }; if (!K.hasHeader(headers, 'content-type') && CT[b.lang]) headers.push(['Content-Type', CT[b.lang]]); }
      else if (b.mode === 'json') { body = { kind: 'text', text: R(b.raw) }; if (!K.hasHeader(headers, 'content-type')) headers.push(['Content-Type', 'application/json']); }
      else if (b.mode === 'urlencoded') {
        const f = (b.urlencoded || []).filter((x) => x.enabled !== false && x.key !== '').map((x) => [R(x.key), R(x.value)]);
        body = { kind: 'urlencoded', fields: f, text: f.map(([k, v]) => rfc3986(k).replace(/%20/g, '+') + '=' + rfc3986(v).replace(/%20/g, '+')).join('&') };
        if (!K.hasHeader(headers, 'content-type')) headers.push(['Content-Type', 'application/x-www-form-urlencoded']);
      } else if (b.mode === 'formdata') {
        body = { kind: 'form', fields: (b.formdata || []).filter((x) => x.enabled !== false && x.key !== '').map((x) => ({ key: R(x.key), value: x.type === 'file' ? '' : R(x.value), type: x.type || 'text', fileName: x.fileName || '', rowId: x.id || null, ref: x })) };
      } else if (b.mode === 'binary') { body = { kind: 'file', fileName: b.fileName || '' }; }
      else if (b.mode === 'graphql') {
        let vars = R(b.graphql.variables || '').trim(), parsed = undefined;
        if (vars) { try { parsed = JSON.parse(vars); } catch (e) { parsed = undefined; } }
        const payload = { query: R(b.graphql.query || '') }; if (parsed !== undefined) payload.variables = parsed;
        body = { kind: 'text', text: JSON.stringify(payload) };
        if (!K.hasHeader(headers, 'content-type')) headers.push(['Content-Type', 'application/json']);
      }
    }
    // Auth
    const ea = K.effectiveAuth(req, opts.parents);
    const a = ea.auth; let pendingAws = null;
    if (a.type === 'bearer' && R(a.token)) { if (!K.hasHeader(headers, 'authorization')) headers.push(['Authorization', 'Bearer ' + R(a.token)]); }
    else if (a.type === 'basic' && (R(a.username) || R(a.password))) { if (!K.hasHeader(headers, 'authorization')) headers.push(['Authorization', 'Basic ' + K.b64(R(a.username) + ':' + R(a.password))]); }
    else if (a.type === 'apikey' && R(a.key)) {
      if (a.in === 'query') params.push(row(R(a.key), R(a.value)));
      else if (!K.hasHeader(headers, R(a.key))) headers.push([R(a.key), R(a.value)]);
    } else if (a.type === 'oauth2' && R(a.accessToken)) {
      if (a.addTo === 'query') params.push(row('access_token', R(a.accessToken)));
      else if (!K.hasHeader(headers, 'authorization')) headers.push(['Authorization', ((R(a.prefix) || 'Bearer') + ' ' + R(a.accessToken)).trim()]);
    } else if (a.type === 'awsv4') {
      pendingAws = { accessKey: R(a.accessKey), secretKey: R(a.secretKey), sessionToken: R(a.sessionToken), region: R(a.region) || 'us-east-1', service: R(a.service) || 'execute-api' };
    }
    let url = K.withScheme(K.joinUrl(sp.base, params, ''));
    return { method, url, headers, body, missing: [...missing], aws: pendingAws, authFrom: ea.from ? ea.from.name : null, authType: a.type };
  };

  /** Sign a prepared request with AWS Signature v4 (adds headers in place). */
  K.signAws = async (p, bodyBytes) => {
    const c = p.aws; if (!c || !c.accessKey || !c.secretKey) return;
    const u = new URL(p.url);
    const now = new Date(), amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, ''), day = amzDate.slice(0, 8);
    const payloadHash = bodyBytes == null ? (p.body.kind === 'none' ? hex(await sha256('')) : 'UNSIGNED-PAYLOAD') : hex(await sha256(bodyBytes));
    const add = [['x-amz-date', amzDate], ['x-amz-content-sha256', payloadHash]];
    if (c.sessionToken) add.push(['x-amz-security-token', c.sessionToken]);
    add.forEach((x) => { if (!K.hasHeader(p.headers, x[0])) p.headers.push(x); });
    const signed = [['host', u.host]].concat(p.headers.map(([k, v]) => [k.toLowerCase(), String(v).trim().replace(/\s+/g, ' ')]).filter(([k]) => k === 'content-type' || k.startsWith('x-amz-')));
    signed.sort((a, b) => (a[0] < b[0] ? -1 : 1));
    const q = [...u.searchParams.entries()].map(([k, v]) => [rfc3986(k), rfc3986(v)]).sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1)).map((x) => x.join('=')).join('&');
    const path = c.service === 's3' ? u.pathname : u.pathname.split('/').map((s) => rfc3986(dec(s))).join('/');
    const canonical = [p.method, path || '/', q, signed.map(([k, v]) => k + ':' + v + '\n').join(''), signed.map((x) => x[0]).join(';'), payloadHash].join('\n');
    const scope = day + '/' + c.region + '/' + c.service + '/aws4_request';
    const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, hex(await sha256(canonical))].join('\n');
    let key = await hmac('AWS4' + c.secretKey, day); key = await hmac(key, c.region); key = await hmac(key, c.service); key = await hmac(key, 'aws4_request');
    const sig = hex(await hmac(key, toSign));
    p.headers.push(['Authorization', 'AWS4-HMAC-SHA256 Credential=' + c.accessKey + '/' + scope + ', SignedHeaders=' + signed.map((x) => x[0]).join(';') + ', Signature=' + sig]);
  };

  /** Headers that browsers set themselves and will not let a page change. */
  K.FORBIDDEN = /^(accept-charset|accept-encoding|access-control-request-headers|access-control-request-method|connection|content-length|cookie|cookie2|date|dnt|expect|host|keep-alive|origin|referer|te|trailer|transfer-encoding|upgrade|via|user-agent|proxy-.*|sec-.*)$/i;
  K.COMMON_HEADERS = ['Accept', 'Accept-Language', 'Authorization', 'Cache-Control', 'Content-Type', 'If-Match', 'If-None-Match', 'If-Modified-Since', 'Pragma', 'Prefer', 'X-API-Key', 'X-Request-ID', 'X-Requested-With', 'X-Correlation-ID'];

  /* ------------------------------------------------------------------ *
   * Sending
   * ------------------------------------------------------------------ */
  /** files: { body: File, rows: { rowId: File } } */
  K.send = async (p, files, settings, signal) => {
    settings = settings || {};
    const init = { method: p.method, headers: [], redirect: settings.redirect || 'follow', credentials: settings.credentials || 'omit', signal, cache: 'no-store' };
    let bodyBytes = null;
    if (p.body.kind === 'text' || p.body.kind === 'urlencoded') { init.body = p.body.text; bodyBytes = K.utf8(p.body.text); }
    else if (p.body.kind === 'form') {
      const fd = new FormData();
      for (const f of p.body.fields) {
        if (f.type === 'file') { const file = files && files.rows && (files.rows[f.rowId] || (f.ref && files.rows[f.ref.id])); if (file) fd.append(f.key, file, file.name); }
        else fd.append(f.key, f.value);
      }
      init.body = fd;
      p.headers = p.headers.filter((h) => !/^content-type$/i.test(h[0]) || !/multipart\/form-data/i.test(h[1]));
    } else if (p.body.kind === 'file') {
      const file = files && files.body;
      if (file) { init.body = file; if (p.aws) bodyBytes = new Uint8Array(await file.arrayBuffer()); }
    }
    if (p.aws) await K.signAws(p, bodyBytes);
    const dropped = [];
    for (const [k, v] of p.headers) {
      if (K.FORBIDDEN.test(k)) { dropped.push(k); continue; }
      try { init.headers.push([k, v]); } catch (e) { dropped.push(k); }
    }
    const t0 = performance.now();
    let timer = null, timedOut = false;
    const ctl = new AbortController();
    if (signal) signal.addEventListener('abort', () => ctl.abort());
    init.signal = ctl.signal;
    if (settings.timeout > 0) timer = setTimeout(() => { timedOut = true; ctl.abort(); }, settings.timeout);
    let res;
    try { res = await fetch(p.url, init); }
    catch (e) { clearTimeout(timer); const err = new Error(timedOut ? 'timeout' : (e.name === 'AbortError' ? 'aborted' : e.message)); err.kind = timedOut ? 'timeout' : (e.name === 'AbortError' ? 'aborted' : 'network'); err.dropped = dropped; throw err; }
    const tHead = performance.now();
    const buf = new Uint8Array(await res.arrayBuffer());
    clearTimeout(timer);
    const t1 = performance.now();
    const headers = []; res.headers.forEach((v, k) => headers.push([k, v]));
    let timing = null;
    try {
      const list = performance.getEntriesByName(res.url || p.url).filter((e) => e.initiatorType === 'fetch');
      const e = list[list.length - 1];
      if (e && e.responseStart > 0) timing = {
        dns: e.domainLookupEnd - e.domainLookupStart, connect: e.connectEnd - e.connectStart,
        tls: e.secureConnectionStart > 0 ? e.connectEnd - e.secureConnectionStart : 0,
        wait: e.responseStart - e.requestStart, download: e.responseEnd - e.responseStart,
      };
    } catch (e) { /* no timing */ }
    return {
      status: res.status, statusText: res.statusText || K.STATUS[res.status] || '', ok: res.ok, type: res.type, redirected: res.redirected, url: res.url,
      headers, bytes: buf, size: buf.length, headerSize: headers.reduce((n, [k, v]) => n + k.length + v.length + 4, 0),
      time: Math.round(t1 - t0), ttfb: Math.round(tHead - t0), timing, dropped, sentHeaders: init.headers,
    };
  };
  K.STATUS = { 100: 'Continue', 101: 'Switching Protocols', 200: 'OK', 201: 'Created', 202: 'Accepted', 204: 'No Content', 206: 'Partial Content', 301: 'Moved Permanently', 302: 'Found', 303: 'See Other', 304: 'Not Modified', 307: 'Temporary Redirect', 308: 'Permanent Redirect', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed', 406: 'Not Acceptable', 408: 'Request Timeout', 409: 'Conflict', 410: 'Gone', 413: 'Payload Too Large', 415: 'Unsupported Media Type', 418: "I'm a teapot", 422: 'Unprocessable Content', 429: 'Too Many Requests', 500: 'Internal Server Error', 501: 'Not Implemented', 502: 'Bad Gateway', 503: 'Service Unavailable', 504: 'Gateway Timeout' };

  /** OAuth 2.0 token request (client credentials or password grant). */
  K.fetchToken = async (a, R) => {
    const body = new URLSearchParams();
    body.set('grant_type', a.grant === 'password' ? 'password' : 'client_credentials');
    if (a.grant === 'password') { body.set('username', R(a.username)); body.set('password', R(a.password)); }
    if (R(a.scope)) body.set('scope', R(a.scope));
    if (R(a.audience)) body.set('audience', R(a.audience));
    const headers = { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' };
    if (a.clientAuth === 'body') { body.set('client_id', R(a.clientId)); if (R(a.clientSecret)) body.set('client_secret', R(a.clientSecret)); }
    else headers.Authorization = 'Basic ' + K.b64(R(a.clientId) + ':' + R(a.clientSecret));
    const res = await fetch(K.withScheme(R(a.tokenUrl)), { method: 'POST', headers, body: body.toString() });
    const text = await res.text();
    let j = null; try { j = JSON.parse(text); } catch (e) { j = Object.fromEntries(new URLSearchParams(text)); }
    if (!res.ok || !j.access_token) throw new Error((j && (j.error_description || j.error)) || ('The token server answered ' + res.status));
    return j;
  };

  /* ------------------------------------------------------------------ *
   * Response helpers
   * ------------------------------------------------------------------ */
  K.headerValue = (headers, name) => { const h = (headers || []).find((x) => x[0].toLowerCase() === name.toLowerCase()); return h ? h[1] : ''; };
  K.kindOf = (ctype, bytes) => {
    ctype = (ctype || '').toLowerCase();
    if (/json/.test(ctype)) return 'json';
    if (/html/.test(ctype)) return 'html';
    if (/xml/.test(ctype)) return 'xml';
    if (/^image\//.test(ctype)) return 'image';
    if (/pdf/.test(ctype)) return 'pdf';
    if (/^(text\/|application\/(javascript|x-www-form-urlencoded))/.test(ctype)) return 'text';
    if (!bytes || !bytes.length) return 'text';
    const head = K.text(bytes.subarray(0, 64)).trim();
    if (/^[[{]/.test(head)) return 'json';
    if (/^<!doctype html|^<html/i.test(head)) return 'html';
    if (/^<\?xml|^</.test(head)) return 'xml';
    let bin = 0; for (let i = 0; i < Math.min(bytes.length, 512); i++) if (bytes[i] === 0) bin++;
    return bin ? 'binary' : 'text';
  };
  K.text = (bytes) => {
    bytes = bytes || new Uint8Array();
    if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(bytes);
    let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    try { return decodeURIComponent(escape(s)); } catch (e) { return s; }
  };
  /** Pick a value out of JSON with a simple path: data.items[0].name, $.a.b, items[*].id */
  K.jsonPath = (obj, path) => {
    path = String(path || '').trim().replace(/^\$\.?/, '');
    if (!path) return obj;
    const parts = []; path.replace(/\[(\*|-?\d+|'[^']*'|"[^"]*")\]|([^.[\]]+)/g, (m, br, name) => { parts.push(br != null ? br.replace(/^['"]|['"]$/g, '') : name); });
    let cur = [obj], spread = false;
    for (const p of parts) {
      const next = [];
      for (const c of cur) {
        if (c == null) continue;
        if (p === '*') { spread = true; (Array.isArray(c) ? c : Object.values(c)).forEach((x) => next.push(x)); }
        else if (Array.isArray(c) && /^-?\d+$/.test(p)) { const i = +p; next.push(c[i < 0 ? c.length + i : i]); }
        else if (Array.isArray(c) && spread) c.forEach((x) => x && next.push(x[p]));
        else next.push(c[p]);
      }
      cur = next;
    }
    return spread ? cur : cur[0];
  };

  /* ------------------------------------------------------------------ *
   * cURL: parse and write
   * ------------------------------------------------------------------ */
  K.shellWords = (s) => {
    s = String(s).replace(/\\\r?\n/g, ' ').replace(/\^\r?\n/g, ' ').replace(/`\r?\n/g, ' ');
    const out = []; let cur = '', has = false, i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { if (has) { out.push(cur); cur = ''; has = false; } i++; continue; }
      has = true;
      if (c === "'") { const j = s.indexOf("'", i + 1); cur += s.slice(i + 1, j < 0 ? s.length : j); i = j < 0 ? s.length : j + 1; continue; }
      if (c === '$' && s[i + 1] === "'") {
        i += 2; while (i < s.length && s[i] !== "'") { if (s[i] === '\\' && i + 1 < s.length) { const n = s[i + 1]; cur += ({ n: '\n', t: '\t', r: '\r', "'": "'", '\\': '\\', '"': '"' })[n] != null ? ({ n: '\n', t: '\t', r: '\r', "'": "'", '\\': '\\', '"': '"' })[n] : '\\' + n; i += 2; } else cur += s[i++]; }
        i++; continue;
      }
      if (c === '"') { i++; while (i < s.length && s[i] !== '"') { if (s[i] === '\\' && /["\\$`]/.test(s[i + 1])) { cur += s[i + 1]; i += 2; } else cur += s[i++]; } i++; continue; }
      if (c === '\\' && i + 1 < s.length) { cur += s[i + 1]; i += 2; continue; }
      cur += c; i++;
    }
    if (has) out.push(cur);
    return out;
  };
  K.parseCurl = (text) => {
    const w = K.shellWords(String(text).trim());
    if (!w.length || !/^curl(\.exe)?$/i.test(w[0])) throw new Error('This does not start with curl.');
    const r = K.newRequest({ name: 'Imported from cURL' });
    let method = null, url = '', data = [], form = [], get = false, isJson = false, dataUrl = [];
    const takes = new Set(['-X', '--request', '-H', '--header', '-d', '--data', '--data-raw', '--data-binary', '--data-ascii', '--data-urlencode', '-F', '--form', '--form-string', '-u', '--user', '--url', '-A', '--user-agent', '-b', '--cookie', '-e', '--referer', '--json', '-o', '--output', '-m', '--max-time', '--connect-timeout', '-x', '--proxy', '-w', '--write-out', '--oauth2-bearer', '-T', '--upload-file', '--retry', '-c', '--cookie-jar', '--cacert', '--cert', '--key', '-E']);
    for (let i = 1; i < w.length; i++) {
      let a = w[i], v = null;
      const m = a.match(/^(--[a-z0-9-]+)=(.*)$/s); if (m) { a = m[1]; v = m[2]; }
      else if (/^-[A-Za-z]./.test(a) && takes.has(a.slice(0, 2)) && !a.startsWith('--')) { v = a.slice(2); a = a.slice(0, 2); }
      const val = () => (v != null ? v : w[++i] || '');
      switch (a) {
        case '-X': case '--request': method = val().toUpperCase(); break;
        case '-H': case '--header': { const h = val(); const c = h.indexOf(':'); if (c > 0) { const k = h.slice(0, c).trim(), vv = h.slice(c + 1).trim(); r.headers.push(row(k, vv)); } break; }
        case '-d': case '--data': case '--data-raw': case '--data-binary': case '--data-ascii': data.push(val()); break;
        case '--data-urlencode': dataUrl.push(val()); break;
        case '--json': data.push(val()); isJson = true; break;
        case '-F': case '--form': case '--form-string': { const f = val(); const e = f.indexOf('='); if (e > 0) { const k = f.slice(0, e), fv = f.slice(e + 1); if (fv[0] === '@' && a !== '--form-string') form.push(row(k, '', { type: 'file', fileName: fv.slice(1).split(';')[0] })); else form.push(row(k, fv.replace(/^"|"$/g, ''), { type: 'text' })); } break; }
        case '-u': case '--user': { const u = val(); const c = u.indexOf(':'); r.auth = { type: 'basic', username: c < 0 ? u : u.slice(0, c), password: c < 0 ? '' : u.slice(c + 1) }; break; }
        case '--oauth2-bearer': r.auth = { type: 'bearer', token: val() }; break;
        case '--url': url = val(); break;
        case '-A': case '--user-agent': r.headers.push(row('User-Agent', val())); break;
        case '-b': case '--cookie': r.headers.push(row('Cookie', val())); break;
        case '-e': case '--referer': r.headers.push(row('Referer', val())); break;
        case '-G': case '--get': get = true; break;
        case '-I': case '--head': method = 'HEAD'; break;
        case '-L': case '--location': break;
        default:
          if (takes.has(a)) { if (v == null) i++; }
          else if (!a.startsWith('-') && !url) url = a;
      }
    }
    if (!url) throw new Error('No web address found in the cURL command.');
    r.url = url;
    if (isJson) { if (!r.headers.some((h) => /^content-type$/i.test(h.key))) r.headers.push(row('Content-Type', 'application/json')); if (!r.headers.some((h) => /^accept$/i.test(h.key))) r.headers.push(row('Accept', 'application/json')); }
    const encUrlPart = (x) => { const e = x.indexOf('='); return e < 0 ? encodeURIComponent(x) : x.slice(0, e + 1) + encodeURIComponent(x.slice(e + 1)); };
    const allData = data.concat(dataUrl.map(encUrlPart));
    if (get && allData.length) { r.url += (r.url.includes('?') ? '&' : '?') + allData.join('&'); }
    else if (form.length) { r.body.mode = 'formdata'; r.body.formdata = form; }
    else if (allData.length) {
      const joined = allData.join('&');
      const ct = (r.headers.find((h) => /^content-type$/i.test(h.key)) || {}).value || '';
      if (/json/i.test(ct) || (!ct && /^\s*[[{]/.test(joined) && !dataUrl.length)) { r.body.mode = 'raw'; r.body.lang = 'json'; r.body.raw = data.join(''); try { r.body.raw = JSON.stringify(JSON.parse(r.body.raw), null, 2); } catch (e) { /* keep */ } }
      else if (!ct || /x-www-form-urlencoded/i.test(ct)) {
        r.body.mode = 'urlencoded';
        r.body.urlencoded = joined.split('&').filter(Boolean).map((p) => { const e = p.indexOf('='); return e < 0 ? row(dec(p), '') : row(dec(p.slice(0, e)), dec(p.slice(e + 1))); });
        r.headers = r.headers.filter((h) => !/^content-type$/i.test(h.key));
      } else { r.body.mode = 'raw'; r.body.lang = /xml/.test(ct) ? 'xml' : /html/.test(ct) ? 'html' : 'text'; r.body.raw = joined; }
    }
    r.method = method || (get ? 'GET' : (r.body.mode !== 'none' ? 'POST' : 'GET'));
    const sp = K.splitUrl(r.url); r.params = sp.params;
    try { const u = new URL(K.withScheme(r.url)); r.name = r.method + ' ' + (u.pathname === '/' ? u.host : u.pathname); } catch (e) { /* keep name */ }
    return r;
  };

  /* ------------------------------------------------------------------ *
   * Code snippets
   * ------------------------------------------------------------------ */
  const sq = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
  const js = (s) => JSON.stringify(String(s));
  const pyStr = (s) => JSON.stringify(String(s));
  const goStr = (s) => (/`/.test(s) || /\n/.test(s) === false ? JSON.stringify(String(s)) : '`' + s + '`');
  const phpStr = (s) => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  const csStr = (s) => (/\n|"/.test(s) ? '@"' + String(s).replace(/"/g, '""') + '"' : JSON.stringify(String(s)));
  const psStr = (s) => "'" + String(s).replace(/'/g, "''") + "'";
  const swStr = (s) => (/\n/.test(s) ? '"""\n' + String(s).replace(/\\/g, '\\\\') + '\n"""' : JSON.stringify(String(s)));
  const fileOf = (f) => f.fileName || 'path/to/file';

  K.LANGS = [
    ['curl', 'cURL'], ['fetch', 'JavaScript (fetch)'], ['axios', 'Node.js (axios)'], ['python', 'Python (requests)'], ['go', 'Go'],
    ['php', 'PHP (cURL)'], ['csharp', 'C# (HttpClient)'], ['java', 'Java (HttpClient)'], ['ruby', 'Ruby'], ['swift', 'Swift'],
    ['powershell', 'PowerShell'], ['httpie', 'HTTPie'], ['wget', 'wget'],
  ];
  K.code = (lang, p) => {
    const H = p.headers.filter(([k]) => !(p.body.kind === 'form' && /^content-type$/i.test(k)));
    const b = p.body, M = p.method;
    const textBody = b.kind === 'text' || b.kind === 'urlencoded' ? b.text : null;
    switch (lang) {
      case 'curl': {
        const L = ['curl' + (M === 'GET' ? '' : M === 'HEAD' ? ' --head' : ' --request ' + M) + ' ' + sq(p.url)];
        H.forEach(([k, v]) => L.push("--header " + sq(k + ': ' + v)));
        if (textBody != null) L.push('--data-raw ' + sq(textBody));
        if (b.kind === 'form') b.fields.forEach((f) => L.push('--form ' + sq(f.key + '=' + (f.type === 'file' ? '@' + fileOf(f) : f.value))));
        if (b.kind === 'file') L.push('--data-binary ' + sq('@' + fileOf(b)));
        return L.join(' \\\n  ');
      }
      case 'fetch': {
        const L = [];
        if (b.kind === 'form') { L.push('const form = new FormData();'); b.fields.forEach((f) => L.push(f.type === 'file' ? `form.append(${js(f.key)}, fileInput.files[0], ${js(fileOf(f))});` : `form.append(${js(f.key)}, ${js(f.value)});`)); L.push(''); }
        const opts = ['  method: ' + js(M)];
        if (H.length) opts.push('  headers: {\n' + H.map(([k, v]) => '    ' + js(k) + ': ' + js(v)).join(',\n') + '\n  }');
        if (textBody != null) opts.push('  body: ' + (b.kind === 'text' && isJsonText(textBody) ? 'JSON.stringify(' + JSON.stringify(JSON.parse(textBody), null, 2).replace(/\n/g, '\n  ') + ')' : js(textBody)));
        if (b.kind === 'form') opts.push('  body: form');
        if (b.kind === 'file') opts.push('  body: fileInput.files[0]');
        L.push(`const response = await fetch(${js(p.url)}, {\n${opts.join(',\n')}\n});`, '', 'console.log(response.status);', 'console.log(await response.text());');
        return L.join('\n');
      }
      case 'axios': {
        const L = ["const axios = require('axios');"];
        if (b.kind === 'form' || b.kind === 'file') L.push("const fs = require('fs');");
        if (b.kind === 'form') { L.push("const FormData = require('form-data');", '', 'const form = new FormData();'); b.fields.forEach((f) => L.push(f.type === 'file' ? `form.append(${js(f.key)}, fs.createReadStream(${js(fileOf(f))}));` : `form.append(${js(f.key)}, ${js(f.value)});`)); }
        const cfg = ['  method: ' + js(M.toLowerCase()), '  url: ' + js(p.url)];
        const hh = H.map(([k, v]) => '    ' + js(k) + ': ' + js(v));
        if (b.kind === 'form') hh.push('    ...form.getHeaders()');
        if (hh.length) cfg.push('  headers: {\n' + hh.join(',\n') + '\n  }');
        if (textBody != null) cfg.push('  data: ' + (isJsonText(textBody) ? JSON.stringify(JSON.parse(textBody), null, 2).replace(/\n/g, '\n  ') : js(textBody)));
        if (b.kind === 'form') cfg.push('  data: form');
        if (b.kind === 'file') cfg.push('  data: fs.readFileSync(' + js(fileOf(b)) + ')');
        L.push('', `axios({\n${cfg.join(',\n')}\n})`, '  .then((res) => console.log(res.status, res.data))', '  .catch((err) => console.error(err.response ? err.response.status : err.message));');
        return L.join('\n');
      }
      case 'python': {
        const L = ['import requests', '', 'url = ' + pyStr(p.url)];
        if (H.length) L.push('headers = {\n' + H.map(([k, v]) => '    ' + pyStr(k) + ': ' + pyStr(v)).join(',\n') + '\n}');
        const args = ['url'];
        if (H.length) args.push('headers=headers');
        if (textBody != null) { L.push('payload = ' + pyStr(textBody)); args.push('data=payload'); }
        if (b.kind === 'form') {
          const tf = b.fields.filter((f) => f.type !== 'file'), ff = b.fields.filter((f) => f.type === 'file');
          if (tf.length) { L.push('data = {\n' + tf.map((f) => '    ' + pyStr(f.key) + ': ' + pyStr(f.value)).join(',\n') + '\n}'); args.push('data=data'); }
          if (ff.length) { L.push('files = {\n' + ff.map((f) => '    ' + pyStr(f.key) + ': open(' + pyStr(fileOf(f)) + ', "rb")').join(',\n') + '\n}'); args.push('files=files'); }
        }
        if (b.kind === 'file') { L.push('payload = open(' + pyStr(fileOf(b)) + ', "rb")'); args.push('data=payload'); }
        L.push('', `response = requests.request(${pyStr(M)}, ${args.join(', ')})`, '', 'print(response.status_code)', 'print(response.text)');
        return L.join('\n');
      }
      case 'go': {
        const L = ['package main', '', 'import (', '  "fmt"', '  "io"', '  "net/http"'];
        if (textBody != null) L.push('  "strings"');
        if (b.kind === 'form') L.push('  "bytes"', '  "mime/multipart"', '  "os"');
        if (b.kind === 'file') L.push('  "os"');
        L.push(')', '', 'func main() {');
        let bodyVar = 'nil';
        if (textBody != null) { L.push('  payload := strings.NewReader(' + goStr(textBody) + ')'); bodyVar = 'payload'; }
        if (b.kind === 'form') {
          L.push('  payload := &bytes.Buffer{}', '  writer := multipart.NewWriter(payload)');
          b.fields.forEach((f) => { if (f.type === 'file') L.push(`  file, _ := os.Open(${goStr(fileOf(f))})`, '  defer file.Close()', `  part, _ := writer.CreateFormFile(${goStr(f.key)}, ${goStr(fileOf(f))})`, '  io.Copy(part, file)'); else L.push(`  writer.WriteField(${goStr(f.key)}, ${goStr(f.value)})`); });
          L.push('  writer.Close()'); bodyVar = 'payload';
        }
        if (b.kind === 'file') { L.push('  payload, _ := os.Open(' + goStr(fileOf(b)) + ')', '  defer payload.Close()'); bodyVar = 'payload'; }
        L.push(`  req, err := http.NewRequest(${goStr(M)}, ${goStr(p.url)}, ${bodyVar})`, '  if err != nil {', '    panic(err)', '  }');
        H.forEach(([k, v]) => L.push(`  req.Header.Add(${goStr(k)}, ${goStr(v)})`));
        if (b.kind === 'form') L.push('  req.Header.Set("Content-Type", writer.FormDataContentType())');
        L.push('', '  res, err := http.DefaultClient.Do(req)', '  if err != nil {', '    panic(err)', '  }', '  defer res.Body.Close()', '  body, _ := io.ReadAll(res.Body)', '  fmt.Println(res.Status)', '  fmt.Println(string(body))', '}');
        return L.join('\n');
      }
      case 'php': {
        const L = ['<?php', '', '$curl = curl_init();', '', 'curl_setopt_array($curl, [', '  CURLOPT_URL => ' + phpStr(p.url) + ',', '  CURLOPT_RETURNTRANSFER => true,', '  CURLOPT_CUSTOMREQUEST => ' + phpStr(M) + ','];
        if (textBody != null) L.push('  CURLOPT_POSTFIELDS => ' + phpStr(textBody) + ',');
        if (b.kind === 'form') L.push('  CURLOPT_POSTFIELDS => [\n' + b.fields.map((f) => '    ' + phpStr(f.key) + ' => ' + (f.type === 'file' ? 'new CURLFile(' + phpStr(fileOf(f)) + ')' : phpStr(f.value))).join(',\n') + '\n  ],');
        if (b.kind === 'file') L.push('  CURLOPT_POSTFIELDS => file_get_contents(' + phpStr(fileOf(b)) + '),');
        if (H.length) L.push('  CURLOPT_HTTPHEADER => [\n' + H.map(([k, v]) => '    ' + phpStr(k + ': ' + v)).join(',\n') + '\n  ],');
        L.push(']);', '', '$response = curl_exec($curl);', 'curl_close($curl);', 'echo $response;');
        return L.join('\n');
      }
      case 'csharp': {
        const L = ['using var client = new HttpClient();', `var request = new HttpRequestMessage(new HttpMethod(${csStr(M)}), ${csStr(p.url)});`];
        let ctype = '';
        H.forEach(([k, v]) => { if (/^content-type$/i.test(k)) ctype = v; else L.push(`request.Headers.TryAddWithoutValidation(${csStr(k)}, ${csStr(v)});`); });
        if (textBody != null) L.push(`request.Content = new StringContent(${csStr(textBody)});`, ctype ? `request.Content.Headers.ContentType = System.Net.Http.Headers.MediaTypeHeaderValue.Parse(${csStr(ctype)});` : '');
        if (b.kind === 'form') { L.push('var content = new MultipartFormDataContent();'); b.fields.forEach((f) => L.push(f.type === 'file' ? `content.Add(new StreamContent(File.OpenRead(${csStr(fileOf(f))})), ${csStr(f.key)}, ${csStr(fileOf(f).split('/').pop())});` : `content.Add(new StringContent(${csStr(f.value)}), ${csStr(f.key)});`)); L.push('request.Content = content;'); }
        if (b.kind === 'file') L.push(`request.Content = new StreamContent(File.OpenRead(${csStr(fileOf(b))}));`);
        L.push('', 'var response = await client.SendAsync(request);', 'Console.WriteLine((int)response.StatusCode);', 'Console.WriteLine(await response.Content.ReadAsStringAsync());');
        return L.filter((x) => x !== '').join('\n').replace('\nvar response', '\n\nvar response');
      }
      case 'java': {
        const L = ['import java.net.URI;', 'import java.net.http.*;', '', 'HttpClient client = HttpClient.newHttpClient();', 'HttpRequest request = HttpRequest.newBuilder()', '    .uri(URI.create(' + js(p.url) + '))'];
        H.forEach(([k, v]) => L.push(`    .header(${js(k)}, ${js(v)})`));
        let pub = 'HttpRequest.BodyPublishers.noBody()';
        if (textBody != null) pub = 'HttpRequest.BodyPublishers.ofString(' + js(textBody) + ')';
        if (b.kind === 'file') pub = 'HttpRequest.BodyPublishers.ofFile(java.nio.file.Path.of(' + js(fileOf(b)) + '))';
        if (b.kind === 'form') L.unshift('// Multipart bodies need a helper library such as Apache HttpClient MultipartEntityBuilder.');
        L.push(`    .method(${js(M)}, ${pub})`, '    .build();', '', 'HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());', 'System.out.println(response.statusCode());', 'System.out.println(response.body());');
        return L.join('\n');
      }
      case 'ruby': {
        const cls = { GET: 'Get', POST: 'Post', PUT: 'Put', PATCH: 'Patch', DELETE: 'Delete', HEAD: 'Head', OPTIONS: 'Options' }[M];
        const L = ["require 'uri'", "require 'net/http'", '', 'url = URI(' + js(p.url) + ')', 'http = Net::HTTP.new(url.host, url.port)', "http.use_ssl = url.scheme == 'https'", '',
          cls ? `request = Net::HTTP::${cls}.new(url)` : `request = Net::HTTPGenericRequest.new(${js(M)}, true, true, url)`];
        H.forEach(([k, v]) => L.push(`request[${js(k)}] = ${js(v)}`));
        if (textBody != null) L.push('request.body = ' + js(textBody));
        if (b.kind === 'form') L.push('request.set_form([' + b.fields.map((f) => f.type === 'file' ? `[${js(f.key)}, File.open(${js(fileOf(f))})]` : `[${js(f.key)}, ${js(f.value)}]`).join(', ') + "], 'multipart/form-data')");
        if (b.kind === 'file') L.push('request.body = File.binread(' + js(fileOf(b)) + ')');
        L.push('', 'response = http.request(request)', 'puts response.code', 'puts response.read_body');
        return L.join('\n');
      }
      case 'swift': {
        const L = ['import Foundation', '', 'var request = URLRequest(url: URL(string: ' + js(p.url) + ')!)', 'request.httpMethod = ' + js(M)];
        H.forEach(([k, v]) => L.push(`request.addValue(${js(v)}, forHTTPHeaderField: ${js(k)})`));
        if (textBody != null) L.push('request.httpBody = ' + swStr(textBody) + '.data(using: .utf8)');
        if (b.kind === 'file') L.push('request.httpBody = try Data(contentsOf: URL(fileURLWithPath: ' + js(fileOf(b)) + '))');
        if (b.kind === 'form') L.push('// Build a multipart/form-data body here; URLSession has no form helper.');
        L.push('', 'let (data, response) = try await URLSession.shared.data(for: request)', 'print((response as! HTTPURLResponse).statusCode)', 'print(String(data: data, encoding: .utf8) ?? "")');
        return L.join('\n');
      }
      case 'powershell': {
        const L = [];
        if (H.length) L.push('$headers = @{\n' + H.map(([k, v]) => '  ' + psStr(k) + ' = ' + psStr(v)).join('\n') + '\n}');
        const args = ['-Uri ' + psStr(p.url), '-Method ' + M];
        if (H.length) args.push('-Headers $headers');
        if (textBody != null) { L.push('$body = ' + psStr(textBody)); args.push('-Body $body'); }
        if (b.kind === 'form') { L.push('$form = @{\n' + b.fields.map((f) => '  ' + psStr(f.key) + ' = ' + (f.type === 'file' ? 'Get-Item -Path ' + psStr(fileOf(f)) : psStr(f.value))).join('\n') + '\n}'); args.push('-Form $form'); }
        if (b.kind === 'file') args.push('-InFile ' + psStr(fileOf(b)));
        L.push('$response = Invoke-WebRequest ' + args.join(' '), '$response.StatusCode', '$response.Content');
        return L.join('\n');
      }
      case 'httpie': {
        const L = ['http'];
        if (b.kind === 'form') L.push('--form');
        L.push(M, sq(p.url));
        H.forEach(([k, v]) => L.push(sq(k + ':' + v)));
        if (b.kind === 'form') b.fields.forEach((f) => L.push(sq(f.key + (f.type === 'file' ? '@' + fileOf(f) : '=' + f.value))));
        const pre = textBody != null ? 'printf %s ' + sq(textBody) + ' | ' : b.kind === 'file' ? '' : '';
        return pre + L.join(' ') + (b.kind === 'file' ? ' < ' + sq(fileOf(b)) : '');
      }
      case 'wget': {
        const L = ['wget --quiet --method ' + M];
        H.forEach(([k, v]) => L.push('--header ' + sq(k + ': ' + v)));
        if (textBody != null) L.push('--body-data ' + sq(textBody));
        if (b.kind === 'file') L.push('--body-file ' + sq(fileOf(b)));
        if (b.kind === 'form') L.push('# wget cannot send multipart forms; use curl instead');
        L.push('--output-document - ' + sq(p.url));
        return L.join(' \\\n  ');
      }
    }
    return '';
  };
  function isJsonText(t) { if (!/^\s*[[{]/.test(t)) return false; try { JSON.parse(t); return true; } catch (e) { return false; } }

  /* ------------------------------------------------------------------ *
   * Import
   * ------------------------------------------------------------------ */
  const kv = (list) => (Array.isArray(list) ? list : []).filter((x) => x && typeof x === 'object').map((x) => row(x.key == null ? '' : String(x.key), x.value == null ? '' : String(x.value), { enabled: !x.disabled, desc: typeof x.description === 'string' ? x.description : (x.description && x.description.content) || '' }));
  const script = (events, listen) => { const e = (events || []).find((x) => x && x.listen === listen); if (!e || !e.script) return ''; const ex = e.script.exec; return Array.isArray(ex) ? ex.join('\n') : (ex || ''); };
  const descOf = (d) => (typeof d === 'string' ? d : (d && d.content) || '');
  function authFromV2(a) {
    if (!a || !a.type) return null;
    const get = (name) => {
      const v = a[a.type];
      if (Array.isArray(v)) { const f = v.find((x) => x.key === name); return f ? (f.value == null ? '' : String(f.value)) : ''; }
      if (v && typeof v === 'object') return v[name] == null ? '' : String(v[name]);
      return '';
    };
    switch (a.type) {
      case 'noauth': return { type: 'none' };
      case 'bearer': return { type: 'bearer', token: get('token') };
      case 'basic': return { type: 'basic', username: get('username'), password: get('password') };
      case 'apikey': return { type: 'apikey', key: get('key'), value: get('value'), in: get('in') === 'query' ? 'query' : 'header' };
      case 'oauth2': return { type: 'oauth2', accessToken: get('accessToken'), prefix: get('headerPrefix') || 'Bearer', addTo: get('addTokenTo') === 'queryParams' ? 'query' : 'header', tokenUrl: get('accessTokenUrl'), clientId: get('clientId'), clientSecret: get('clientSecret'), scope: get('scope'), grant: get('grant_type') === 'password_credentials' ? 'password' : 'client_credentials', username: get('username'), password: get('password'), clientAuth: get('client_authentication') === 'body' ? 'body' : 'header' };
      case 'awsv4': return { type: 'awsv4', accessKey: get('accessKey'), secretKey: get('secretKey'), sessionToken: get('sessionToken'), region: get('region'), service: get('service') };
      default: return { type: 'none', unsupported: a.type };
    }
  }
  function urlFromV2(u) {
    if (u == null) return '';
    if (typeof u === 'string') return u;
    if (u.raw) return u.raw;
    let s = (u.protocol ? u.protocol + '://' : '') + (Array.isArray(u.host) ? u.host.join('.') : (u.host || '')) + (u.port ? ':' + u.port : '');
    if (u.path) s += '/' + (Array.isArray(u.path) ? u.path.map((x) => (typeof x === 'string' ? x : x.value)).join('/') : u.path);
    if (u.query && u.query.length) s += '?' + u.query.filter((q) => !q.disabled).map((q) => q.key + (q.value == null ? '' : '=' + q.value)).join('&');
    return s;
  }
  function requestFromV2(it, warn) {
    const rq = typeof it.request === 'string' ? { url: it.request, method: 'GET' } : (it.request || {});
    const r = K.newRequest({ name: it.name || 'Request', method: (rq.method || 'GET').toUpperCase(), desc: descOf(rq.description || it.description) });
    r.url = urlFromV2(rq.url);
    // :path variables become {{var}} only when they have values given
    if (rq.url && typeof rq.url === 'object' && Array.isArray(rq.url.variable)) rq.url.variable.forEach((v) => { if (v.key && v.value != null && v.value !== '') r.url = r.url.replace(new RegExp(':' + v.key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=/|$|\\?)'), String(v.value)); });
    const sp = K.splitUrl(r.url); r.params = sp.params;
    if (rq.url && typeof rq.url === 'object' && Array.isArray(rq.url.query)) {
      r.params = kv(rq.url.query); r.url = K.joinUrl(sp.base, r.params.filter((p) => p.enabled), sp.hash);
    }
    r.headers = kv(typeof rq.header === 'string' ? rq.header.split('\n').map((l) => { const c = l.indexOf(':'); return c > 0 ? { key: l.slice(0, c).trim(), value: l.slice(c + 1).trim() } : null; }).filter(Boolean) : rq.header);
    const a = authFromV2(rq.auth); if (a) { r.auth = a; if (a.unsupported) warn.add('Some requests use ' + a.unsupported + ' sign-in, which is not supported here; set their auth again.'); }
    const b = rq.body;
    if (b && b.mode && !b.disabled) {
      if (b.mode === 'raw') { const lang = (b.options && b.options.raw && b.options.raw.language) || ''; r.body.mode = 'raw'; r.body.raw = b.raw || ''; r.body.lang = ['json', 'xml', 'html', 'javascript', 'text'].includes(lang) ? lang : (isJsonText(b.raw || '') ? 'json' : 'text'); }
      else if (b.mode === 'urlencoded') { r.body.mode = 'urlencoded'; r.body.urlencoded = kv(b.urlencoded); }
      else if (b.mode === 'formdata') { r.body.mode = 'formdata'; r.body.formdata = (b.formdata || []).map((x) => row(x.key || '', x.type === 'file' ? '' : (x.value == null ? '' : String(x.value)), { enabled: !x.disabled, type: x.type === 'file' ? 'file' : 'text', fileName: x.type === 'file' ? String(Array.isArray(x.src) ? x.src[0] || '' : x.src || '') : '' })); }
      else if (b.mode === 'file') { r.body.mode = 'binary'; r.body.fileName = (b.file && b.file.src) || ''; }
      else if (b.mode === 'graphql') { r.body.mode = 'graphql'; r.body.graphql = { query: (b.graphql && b.graphql.query) || '', variables: (b.graphql && (typeof b.graphql.variables === 'string' ? b.graphql.variables : JSON.stringify(b.graphql.variables || '', null, 2))) || '' }; }
    }
    r.scripts = { pre: script(it.event, 'prerequest'), test: script(it.event, 'test') };
    return K.fixRequest(r);
  }
  function itemsFromV2(items, warn) {
    return (items || []).map((it) => {
      if (Array.isArray(it.item)) {
        const f = K.newFolder(it.name || 'Folder');
        f.items = itemsFromV2(it.item, warn); f.desc = descOf(it.description);
        const a = authFromV2(it.auth); if (a) f.auth = a;
        f.scripts = { pre: script(it.event, 'prerequest'), test: script(it.event, 'test') };
        return f;
      }
      return requestFromV2(it, warn);
    });
  }
  /** Read any supported file. Returns { collections, environments, requests, globals, warnings, kind }. */
  K.importText = (text, fileName) => {
    const out = { collections: [], environments: [], requests: [], globals: null, warnings: [], kind: '' };
    const warn = new Set();
    const t = String(text || '').trim();
    if (!t) throw new Error('The file is empty.');
    if (/^curl(\.exe)?\s/i.test(t)) { out.requests.push(K.parseCurl(t)); out.kind = 'cURL command'; return out; }
    let j; try { j = JSON.parse(t.replace(/^\uFEFF/, '')); } catch (e) {
      if (/^(openapi|swagger)\s*:/m.test(t)) throw new Error('This is an OpenAPI file in YAML. Please save it as JSON first, then import it.');
      throw new Error('This is not JSON or a cURL command, so it cannot be imported.');
    }
    if (j && j.format === 'pocketnimbus-api') {
      out.kind = 'PocketNimbus backup';
      out.collections = (j.collections || []).map(fixCollection);
      out.environments = (j.environments || []).map((e) => Object.assign(K.newEnvironment(e.name), e, { vars: (e.vars || []).map((v) => Object.assign({ enabled: true, secret: false }, v)) }));
      out.globals = j.globals || null; out.history = j.history || null;
      return out;
    }
    if (j && j.info && Array.isArray(j.item)) {
      out.kind = 'collection';
      const c = K.newCollection(j.info.name || fileName || 'Imported collection');
      c.desc = descOf(j.info.description);
      c.items = itemsFromV2(j.item, warn);
      c.variables = kv(j.variable);
      const a = authFromV2(j.auth); c.auth = a && a.type !== 'inherit' ? a : { type: 'none' };
      if (a && a.unsupported) warn.add('The collection uses ' + a.unsupported + ' sign-in, which is not supported here.');
      c.scripts = { pre: script(j.event, 'prerequest'), test: script(j.event, 'test') };
      out.collections.push(c);
    } else if (j && Array.isArray(j.requests) && j.name) {
      out.kind = 'collection (older v1 format)';
      const c = K.newCollection(j.name);
      c.items = j.requests.map((q) => K.fixRequest(K.newRequest({ name: q.name || q.url, method: (q.method || 'GET').toUpperCase(), url: q.url || '', params: K.splitUrl(q.url || '').params,
        headers: String(q.headers || '').split('\n').map((l) => { const i = l.indexOf(':'); return i > 0 ? row(l.slice(0, i).trim(), l.slice(i + 1).trim()) : null; }).filter(Boolean),
        body: Object.assign(K.newRequest().body, q.dataMode === 'raw' ? { mode: 'raw', raw: q.rawModeData || '', lang: isJsonText(q.rawModeData || '') ? 'json' : 'text' } : q.dataMode === 'urlencoded' ? { mode: 'urlencoded', urlencoded: kv(q.data) } : {}),
        scripts: { pre: q.preRequestScript || '', test: q.tests || '' } })));
      out.collections.push(c);
    } else if (j && Array.isArray(j.values) && (j.name || j._postman_variable_scope)) {
      const scope = j._postman_variable_scope;
      const vars = j.values.map((v) => ({ key: v.key, value: v.value == null ? '' : String(v.value), enabled: v.enabled !== false, secret: v.type === 'secret' }));
      if (scope === 'globals') { out.globals = vars; out.kind = 'globals'; }
      else { const e = K.newEnvironment(j.name || 'Imported environment'); e.vars = vars; out.environments.push(e); out.kind = 'environment'; }
    } else if (j && (j.openapi || j.swagger) && j.paths) {
      out.kind = j.openapi ? 'OpenAPI ' + j.openapi : 'Swagger ' + j.swagger;
      out.collections.push(fromOpenApi(j));
    } else if (j && j.log && Array.isArray(j.log.entries)) {
      out.kind = 'HAR file';
      const c = K.newCollection(fileName ? fileName.replace(/\.[^.]+$/, '') : 'Imported HAR');
      c.items = j.log.entries.slice(0, 500).map((e) => {
        const q = e.request || {}; const r = K.newRequest({ name: (q.method || 'GET') + ' ' + (q.url || '').replace(/^https?:\/\/[^/]+/, '').slice(0, 60), method: q.method || 'GET', url: q.url || '' });
        r.params = K.splitUrl(r.url).params;
        r.headers = (q.headers || []).filter((h) => !/^:/.test(h.name) && !K.FORBIDDEN.test(h.name)).map((h) => row(h.name, h.value));
        if (q.postData && q.postData.text) { r.body.mode = 'raw'; r.body.raw = q.postData.text; r.body.lang = /json/.test(q.postData.mimeType || '') ? 'json' : /xml/.test(q.postData.mimeType || '') ? 'xml' : 'text'; }
        return K.fixRequest(r);
      });
      out.collections.push(c);
    } else throw new Error('This file is not a collection, environment, OpenAPI, HAR or backup file that this app knows.');
    out.warnings = [...warn];
    return out;
  };
  function fixCollection(c) {
    c = Object.assign(K.newCollection(c.name), c);
    const fixItems = (items) => (items || []).map((it) => (it.type === 'folder' ? Object.assign(K.newFolder(it.name), it, { items: fixItems(it.items) }) : K.fixRequest(it)));
    c.items = fixItems(c.items);
    c.variables = (c.variables || []).map((v) => row(v.key, v.value, { enabled: v.enabled !== false }));
    return c;
  }
  K.fixCollection = fixCollection;
  function fromOpenApi(j) {
    const c = K.newCollection((j.info && j.info.title) || 'API');
    c.desc = (j.info && j.info.description) || '';
    let base = '';
    if (j.servers && j.servers[0]) { base = j.servers[0].url || ''; const sv = j.servers[0].variables || {}; base = base.replace(/\{(\w+)\}/g, (m, k) => (sv[k] && sv[k].default != null ? sv[k].default : m)); }
    else if (j.host) base = ((j.schemes && j.schemes[0]) || 'https') + '://' + j.host + (j.basePath || '');
    c.variables = [row('baseUrl', base.replace(/\/$/, ''))];
    const comps = (j.components && j.components.schemas) || j.definitions || {};
    const deref = (s, depth = 0) => { if (!s || depth > 6) return s; if (s.$ref) { const name = s.$ref.split('/').pop(); return deref(comps[name], depth + 1); } return s; };
    const sample = (s, depth = 0) => {
      s = deref(s, depth); if (!s || depth > 6) return null;
      if (s.example !== undefined) return s.example;
      if (s.default !== undefined) return s.default;
      if (s.enum) return s.enum[0];
      if (s.allOf) return Object.assign({}, ...s.allOf.map((x) => sample(x, depth + 1) || {}));
      if (s.oneOf || s.anyOf) return sample((s.oneOf || s.anyOf)[0], depth + 1);
      const ty = s.type || (s.properties ? 'object' : s.items ? 'array' : 'string');
      if (ty === 'object') { const o = {}; Object.keys(s.properties || {}).forEach((k) => { o[k] = sample(s.properties[k], depth + 1); }); return o; }
      if (ty === 'array') return [sample(s.items, depth + 1)];
      if (ty === 'integer' || ty === 'number') return 0;
      if (ty === 'boolean') return true;
      if (s.format === 'date-time') return '2026-01-01T00:00:00Z';
      if (s.format === 'email') return 'name@example.com';
      return 'string';
    };
    const folders = {};
    const secSchemes = (j.components && j.components.securitySchemes) || j.securityDefinitions || {};
    const globalSec = j.security;
    Object.keys(j.paths).forEach((path) => {
      const pi = j.paths[path] || {};
      ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'].forEach((m) => {
        const op = pi[m]; if (!op) return;
        const r = K.newRequest({ name: op.summary || op.operationId || (m.toUpperCase() + ' ' + path), method: m.toUpperCase(), desc: op.description || '' });
        const params = (pi.parameters || []).concat(op.parameters || []).map((p) => deref(p));
        let url = '{{baseUrl}}' + path.replace(/\{([^}]+)\}/g, '{{$1}}');
        const pathVars = params.filter((p) => p && p.in === 'path');
        pathVars.forEach((p) => { if (!c.variables.some((v) => v.key === p.name)) c.variables.push(row(p.name, String((p.example != null ? p.example : (p.schema && (p.schema.example != null ? p.schema.example : p.schema.default))) ?? ''))); });
        r.params = params.filter((p) => p && p.in === 'query').map((p) => row(p.name, String(p.example != null ? p.example : (p.schema && p.schema.default != null ? p.schema.default : '')), { enabled: !!p.required, desc: p.description || '' }));
        r.headers = params.filter((p) => p && p.in === 'header').map((p) => row(p.name, String(p.example || ''), { desc: p.description || '' }));
        r.url = K.joinUrl(url, r.params.filter((p) => p.enabled), '');
        const rb = deref(op.requestBody);
        if (rb && rb.content) {
          const ct = Object.keys(rb.content)[0]; const media = rb.content[ct] || {};
          const ex = media.example !== undefined ? media.example : (media.examples && Object.values(media.examples)[0] && Object.values(media.examples)[0].value) || sample(media.schema);
          if (/json/.test(ct)) { r.body.mode = 'raw'; r.body.lang = 'json'; r.body.raw = JSON.stringify(ex, null, 2); }
          else if (/x-www-form-urlencoded/.test(ct)) { r.body.mode = 'urlencoded'; r.body.urlencoded = Object.keys((deref(media.schema) || {}).properties || {}).map((k) => row(k, '')); }
          else if (/multipart/.test(ct)) { r.body.mode = 'formdata'; const pr = (deref(media.schema) || {}).properties || {}; r.body.formdata = Object.keys(pr).map((k) => row(k, '', { type: (deref(pr[k]) || {}).format === 'binary' ? 'file' : 'text' })); }
          else { r.body.mode = 'raw'; r.body.lang = /xml/.test(ct) ? 'xml' : 'text'; r.body.raw = typeof ex === 'string' ? ex : ''; }
        } else {
          const bp = params.find((p) => p && p.in === 'body');
          if (bp) { r.body.mode = 'raw'; r.body.lang = 'json'; r.body.raw = JSON.stringify(sample(bp.schema), null, 2); }
        }
        const sec = op.security || globalSec;
        if (sec && sec[0]) {
          const s = secSchemes[Object.keys(sec[0])[0]];
          if (s) {
            if ((s.type === 'http' && s.scheme === 'bearer') || s.type === 'oauth2' || s.type === 'openIdConnect') r.auth = { type: 'bearer', token: '{{token}}' };
            else if ((s.type === 'http' && s.scheme === 'basic') || s.type === 'basic') r.auth = { type: 'basic', username: '{{username}}', password: '{{password}}' };
            else if (s.type === 'apiKey') r.auth = { type: 'apikey', key: s.name, value: '{{apiKey}}', in: s.in === 'query' ? 'query' : 'header' };
          }
        }
        const tag = (op.tags && op.tags[0]) || '';
        const fr = K.fixRequest(r);
        if (tag) { if (!folders[tag]) { folders[tag] = K.newFolder(tag); c.items.push(folders[tag]); } folders[tag].items.push(fr); }
        else c.items.push(fr);
      });
    });
    return c;
  }

  /* ------------------------------------------------------------------ *
   * Export (v2.1 collection JSON, the format most API clients read)
   * ------------------------------------------------------------------ */
  function authToV2(a) {
    if (!a || a.type === 'inherit') return undefined;
    const L = (o) => Object.keys(o).map((k) => ({ key: k, value: o[k] == null ? '' : o[k], type: 'string' }));
    switch (a.type) {
      case 'none': return { type: 'noauth' };
      case 'bearer': return { type: 'bearer', bearer: L({ token: a.token || '' }) };
      case 'basic': return { type: 'basic', basic: L({ username: a.username || '', password: a.password || '' }) };
      case 'apikey': return { type: 'apikey', apikey: L({ key: a.key || '', value: a.value || '', in: a.in || 'header' }) };
      case 'oauth2': return { type: 'oauth2', oauth2: L({ accessToken: a.accessToken || '', headerPrefix: a.prefix || 'Bearer', addTokenTo: a.addTo === 'query' ? 'queryParams' : 'header', accessTokenUrl: a.tokenUrl || '', clientId: a.clientId || '', clientSecret: a.clientSecret || '', scope: a.scope || '', grant_type: a.grant === 'password' ? 'password_credentials' : 'client_credentials' }) };
      case 'awsv4': return { type: 'awsv4', awsv4: L({ accessKey: a.accessKey || '', secretKey: a.secretKey || '', sessionToken: a.sessionToken || '', region: a.region || '', service: a.service || '' }) };
    }
    return undefined;
  }
  const events = (s) => { const ev = []; if (s && s.pre) ev.push({ listen: 'prerequest', script: { type: 'text/javascript', exec: s.pre.split('\n') } }); if (s && s.test) ev.push({ listen: 'test', script: { type: 'text/javascript', exec: s.test.split('\n') } }); return ev.length ? ev : undefined; };
  const kvOut = (list) => (list || []).map((x) => { const o = { key: x.key, value: x.value }; if (x.enabled === false) o.disabled = true; if (x.desc) o.description = x.desc; return o; });
  function requestToV2(r) {
    const sp = K.splitUrl(r.url);
    const url = { raw: r.url };
    const hm = sp.base.match(/^([a-z][a-z0-9+.-]*):\/\/([^/]*)(.*)$/i);
    if (hm) { url.protocol = hm[1]; url.host = hm[2].split('.'); url.path = hm[3].replace(/^\//, '').split('/').filter((x, i, a) => x !== '' || i < a.length - 1); }
    else { const s = sp.base.split('/'); url.host = [s[0]]; url.path = s.slice(1); }
    if (r.params.length) url.query = kvOut(r.params);
    const req = { method: r.method, header: kvOut(r.headers), url };
    const a = authToV2(r.auth); if (a) req.auth = a;
    if (r.desc) req.description = r.desc;
    const b = r.body;
    if (b.mode === 'raw' || b.mode === 'json') req.body = { mode: 'raw', raw: b.raw, options: { raw: { language: b.mode === 'json' ? 'json' : b.lang } } };
    else if (b.mode === 'urlencoded') req.body = { mode: 'urlencoded', urlencoded: kvOut(b.urlencoded) };
    else if (b.mode === 'formdata') req.body = { mode: 'formdata', formdata: b.formdata.map((x) => { const o = { key: x.key, type: x.type || 'text' }; if (x.type === 'file') o.src = x.fileName || ''; else o.value = x.value; if (x.enabled === false) o.disabled = true; return o; }) };
    else if (b.mode === 'binary') req.body = { mode: 'file', file: { src: b.fileName || '' } };
    else if (b.mode === 'graphql') { let v = {}; try { v = b.graphql.variables ? JSON.parse(b.graphql.variables) : {}; } catch (e) { v = b.graphql.variables; } req.body = { mode: 'graphql', graphql: { query: b.graphql.query, variables: v } }; }
    const it = { name: r.name, request: req, response: [] };
    const ev = events(r.scripts); if (ev) it.event = ev;
    return it;
  }
  function itemsToV2(items) {
    return (items || []).map((it) => {
      if (it.type === 'folder') { const o = { name: it.name, item: itemsToV2(it.items) }; const a = authToV2(it.auth); if (a) o.auth = a; const ev = events(it.scripts); if (ev) o.event = ev; if (it.desc) o.description = it.desc; return o; }
      return requestToV2(it);
    });
  }
  K.exportCollection = (c) => {
    const out = { info: { _postman_id: c.id, name: c.name, description: c.desc || '', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' }, item: itemsToV2(c.items) };
    const a = authToV2(c.auth); if (a && a.type !== 'noauth') out.auth = a;
    const ev = events(c.scripts); if (ev) out.event = ev;
    if (c.variables && c.variables.length) out.variable = kvOut(c.variables);
    return out;
  };
  K.exportEnvironment = (e) => ({ id: e.id, name: e.name, values: e.vars.map((v) => ({ key: v.key, value: v.value, type: v.secret ? 'secret' : 'default', enabled: v.enabled !== false })), _postman_variable_scope: 'environment' });

  /* ------------------------------------------------------------------ *
   * Script sandbox. The function below runs inside a Web Worker (its own thread, no access to
   * this page or its saved data). If workers are unavailable it runs here, as a fallback.
   * ------------------------------------------------------------------ */
  function sandbox(msg, post) {
    const logs = [], tests = [], pending = [];
    const fmt = (a) => { if (typeof a === 'string') return a; try { return JSON.stringify(a, null, 2); } catch (e) { return String(a); } };
    const cons = {};
    ['log', 'info', 'warn', 'error', 'debug'].forEach((lv) => { cons[lv] = (...a) => logs.push({ level: lv, text: a.map(fmt).join(' ') }); });
    const deepEq = (a, b) => {
      if (a === b) return true;
      if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return Number.isNaN(a) && Number.isNaN(b);
      if (Array.isArray(a) !== Array.isArray(b)) return false;
      const ka = Object.keys(a), kb = Object.keys(b);
      return ka.length === kb.length && ka.every((k) => deepEq(a[k], b[k]));
    };
    const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
    const show = (v) => { try { const s = JSON.stringify(v); return s === undefined ? String(v) : s.length > 120 ? s.slice(0, 117) + '...' : s; } catch (e) { return String(v); } };
    function expect(obj, label) {
      const flags = { not: false, deep: false };
      const A = {};
      const check = (ok, what) => { if (flags.not ? ok : !ok) throw new Error((label ? label + ': ' : '') + 'expected ' + show(obj) + (flags.not ? ' not' : '') + ' ' + what); return A; };
      ['to', 'be', 'been', 'is', 'that', 'which', 'and', 'has', 'have', 'with', 'at', 'of', 'same', 'does', 'but', 'own', 'nested', 'any', 'all'].forEach((w) => Object.defineProperty(A, w, { get: () => A }));
      Object.defineProperty(A, 'not', { get: () => { flags.not = !flags.not; return A; } });
      Object.defineProperty(A, 'deep', { get: () => { flags.deep = true; return A; } });
      const isRes = obj && obj.__isResponse;
      Object.defineProperty(A, 'ok', { get: () => (isRes ? check(obj.code >= 200 && obj.code < 300, 'to have a 2xx status (got ' + (obj && obj.code) + ')') : check(!!obj, 'to be truthy')) });
      Object.defineProperty(A, 'true', { get: () => check(obj === true, 'to be true') });
      Object.defineProperty(A, 'false', { get: () => check(obj === false, 'to be false') });
      Object.defineProperty(A, 'null', { get: () => check(obj === null, 'to be null') });
      Object.defineProperty(A, 'undefined', { get: () => check(obj === undefined, 'to be undefined') });
      Object.defineProperty(A, 'NaN', { get: () => check(Number.isNaN(obj), 'to be NaN') });
      Object.defineProperty(A, 'exist', { get: () => check(obj != null, 'to exist') });
      Object.defineProperty(A, 'empty', { get: () => check(obj == null ? true : typeof obj === 'string' || Array.isArray(obj) ? obj.length === 0 : typeof obj === 'object' ? Object.keys(obj).length === 0 : false, 'to be empty') });
      Object.defineProperty(A, 'success', { get: () => check(isRes && obj.code >= 200 && obj.code < 300, 'to be a success') });
      Object.defineProperty(A, 'json', { get: () => { let ok = true; try { obj.json(); } catch (e) { ok = false; } return check(isRes && ok, 'to have a JSON body'); } });
      A.equal = A.equals = A.eq = (v) => check(flags.deep ? deepEq(obj, v) : obj === v, 'to equal ' + show(v));
      A.eql = A.eqls = (v) => check(deepEq(obj, v), 'to deeply equal ' + show(v));
      A.above = A.gt = A.greaterThan = (n) => check(obj > n, 'to be above ' + n);
      A.below = A.lt = A.lessThan = (n) => check(obj < n, 'to be below ' + n);
      A.least = A.gte = (n) => check(obj >= n, 'to be at least ' + n);
      A.most = A.lte = (n) => check(obj <= n, 'to be at most ' + n);
      A.within = (a, b) => check(obj >= a && obj <= b, 'to be within ' + a + '..' + b);
      A.a = A.an = (t) => check(typeOf(obj) === String(t).toLowerCase() || (t === 'object' && typeOf(obj) === 'object'), 'to be a ' + t);
      A.include = A.includes = A.contain = A.contains = (v) => check(
        typeof obj === 'string' ? obj.includes(v) : Array.isArray(obj) ? obj.some((x) => (flags.deep || typeof v === 'object' ? deepEq(x, v) : x === v)) : obj && typeof obj === 'object' && typeof v === 'object' ? Object.keys(v).every((k) => deepEq(obj[k], v[k])) : false, 'to include ' + show(v));
      A.property = (...pa) => { const name = pa[0], val = pa[1]; const has = obj != null && Object.prototype.hasOwnProperty.call(Object(obj), name); const r = pa.length < 2 ? check(has, 'to have property ' + show(name)) : check(has && (flags.deep ? deepEq(obj[name], val) : obj[name] === val), 'to have property ' + show(name) + ' of ' + show(val)); if (has && !flags.not) { obj = obj[name]; flags.deep = false; } return r; };
      A.lengthOf = A.length = (n) => check(obj != null && obj.length === n, 'to have length ' + n);
      A.match = A.matches = (re) => check(re.test(String(obj)), 'to match ' + re);
      A.oneOf = (list) => check(list.some((x) => (flags.deep ? deepEq(x, obj) : x === obj)), 'to be one of ' + show(list));
      A.keys = A.key = (...ks) => { ks = Array.isArray(ks[0]) ? ks[0] : ks; return check(obj && ks.every((k) => Object.prototype.hasOwnProperty.call(obj, k)), 'to have keys ' + ks.join(', ')); };
      A.string = (s) => check(String(obj).includes(s), 'to contain ' + show(s));
      A.status = (c) => (typeof c === 'number' ? check(isRes && obj.code === c, 'to have status ' + c + ' (got ' + (obj && obj.code) + ')') : check(isRes && String(obj.status).toLowerCase() === String(c).toLowerCase(), 'to have status ' + c));
      A.header = (k, v) => { const hv = isRes ? obj.headers.get(k) : undefined; return check(hv != null && (v === undefined || hv === v), 'to have header ' + k + (v !== undefined ? ': ' + v : '')); };
      A.body = (b) => check(isRes && (b === undefined ? obj.text().length > 0 : obj.text() === (typeof b === 'string' ? b : JSON.stringify(b))), 'to have body ' + show(b));
      A.jsonBody = (path, val) => { let j; try { j = obj.json(); } catch (e) { return check(false, 'to have a JSON body'); } if (path === undefined) return check(true, ''); const got = path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), j); return check(val === undefined ? got !== undefined : deepEq(got, val), 'to have JSON ' + path); };
      A.responseTime = { below: (n) => check(obj.responseTime < n, 'to respond within ' + n + ' ms') };
      A.instanceOf = A.instanceof = (C) => check(obj instanceof C, 'to be an instance of ' + (C && C.name));
      A.members = (list) => check(Array.isArray(obj) && list.length === obj.length && list.every((x) => obj.some((y) => deepEq(x, y))), 'to have members ' + show(list));
      A.throw = (re) => { let threw = false, msg = ''; try { obj(); } catch (e) { threw = true; msg = e.message; } return check(threw && (!re || (re instanceof RegExp ? re.test(msg) : msg.includes(re))), 'to throw'); };
      return A;
    }
    const scope = (obj, name) => ({
      get: (k) => (Object.prototype.hasOwnProperty.call(obj, k) ? obj[k] : undefined),
      set: (k, v) => { obj[k] = v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); },
      unset: (k) => { delete obj[k]; }, has: (k) => Object.prototype.hasOwnProperty.call(obj, k),
      clear: () => { Object.keys(obj).forEach((k) => delete obj[k]); }, toObject: () => Object.assign({}, obj),
      replaceIn: (s) => String(s).replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (m, k) => (Object.prototype.hasOwnProperty.call(obj, k) ? obj[k] : m)),
      get name() { return name; },
    });
    const S = msg.scopes; // { local, data, env, collection, global }
    const allGet = (k) => { for (const n of ['local', 'data', 'env', 'collection', 'global']) if (S[n] && Object.prototype.hasOwnProperty.call(S[n], k)) return S[n][k]; return undefined; };
    function headerList(list) {
      const H = {
        all: () => list.map(([k, v]) => ({ key: k, value: v })),
        get: (k) => { const f = list.find((x) => x[0].toLowerCase() === String(k).toLowerCase()); return f ? f[1] : undefined; },
        has: (k, v) => list.some((x) => x[0].toLowerCase() === String(k).toLowerCase() && (v === undefined || x[1] === v)),
        add: (h, v) => { if (typeof h === 'string') { const c = h.indexOf(':'); if (v === undefined && c > 0) list.push([h.slice(0, c).trim(), h.slice(c + 1).trim()]); else list.push([h, String(v)]); } else list.push([h.key, String(h.value)]); },
        upsert: (h, v) => { const key = typeof h === 'string' ? h : h.key, val = typeof h === 'string' ? v : h.value; const f = list.find((x) => x[0].toLowerCase() === key.toLowerCase()); if (f) f[1] = String(val); else list.push([key, String(val)]); },
        remove: (k) => { for (let i = list.length - 1; i >= 0; i--) if (list[i][0].toLowerCase() === String(k).toLowerCase()) list.splice(i, 1); },
        toObject: () => { const o = {}; list.forEach(([k, v]) => { o[k] = v; }); return o; },
        each: (fn) => list.forEach(([k, v]) => fn({ key: k, value: v })),
        count: () => list.length,
      };
      return H;
    }
    const rq = msg.request;
    const urlObj = { raw: rq.url, toString() { return this.raw; }, getHost() { try { return new URL(this.raw).host; } catch (e) { return ''; } }, getPath() { try { return new URL(this.raw).pathname; } catch (e) { return ''; } },
      query: { add: (q) => { const s = typeof q === 'string' ? q : encodeURIComponent(q.key) + '=' + encodeURIComponent(q.value); urlObj.raw += (urlObj.raw.includes('?') ? '&' : '?') + s; }, get: (k) => { try { return new URL(urlObj.raw).searchParams.get(k); } catch (e) { return null; } }, toObject: () => { try { return Object.fromEntries(new URL(urlObj.raw).searchParams); } catch (e) { return {}; } } } };
    const request = { method: rq.method, headers: headerList(rq.headers), body: rq.body, name: rq.name, id: rq.id, auth: { type: rq.authType } };
    Object.defineProperty(request, 'url', { get: () => urlObj, set: (v) => { urlObj.raw = String(v); }, enumerable: true });
    let response = null;
    if (msg.response) {
      const r = msg.response; const headers = headerList(r.headers.slice());
      response = { __isResponse: true, code: r.status, status: r.statusText, headers, responseTime: r.time, responseSize: r.size,
        text: () => r.text, json: () => JSON.parse(r.text), reason: () => r.statusText };
      response.to = expect(response); Object.defineProperty(response, 'to', { get: () => expect(response) });
      Object.defineProperty(response, 'have', { get: () => expect(response).have });
    }
    const control = { skip: false, next: undefined };
    const sendRequest = (opt, cb) => {
      const o = typeof opt === 'string' ? { url: opt, method: 'GET' } : opt || {};
      const hdr = []; if (Array.isArray(o.header)) o.header.forEach((h) => hdr.push([h.key, h.value])); else if (o.header && typeof o.header === 'object') Object.keys(o.header).forEach((k) => hdr.push([k, o.header[k]]));
      let body; if (o.body) { if (o.body.mode === 'raw') body = o.body.raw; else if (o.body.mode === 'urlencoded') body = (o.body.urlencoded || []).map((x) => encodeURIComponent(x.key) + '=' + encodeURIComponent(x.value)).join('&'); else if (typeof o.body === 'string') body = o.body; }
      const t0 = Date.now();
      const p = fetch(typeof o.url === 'string' ? o.url : String(o.url), { method: o.method || 'GET', headers: hdr, body }).then(async (res) => {
        const text = await res.text(); const h = []; res.headers.forEach((v, k) => h.push([k, v]));
        const out = { __isResponse: true, code: res.status, status: res.statusText, headers: headerList(h), responseTime: Date.now() - t0, text: () => text, json: () => JSON.parse(text) };
        if (cb) cb(null, out); return out;
      }, (err) => { if (cb) cb(err, null); else throw err; });
      pending.push(p.catch(() => {}));
      return p;
    };
    const vars = scope(S.local, 'local');
    const api = {
      environment: scope(S.env, 'environment'), collectionVariables: scope(S.collection, 'collection'), globals: scope(S.global, 'globals'),
      iterationData: scope(S.data, 'data'),
      variables: { get: allGet, set: vars.set, unset: vars.unset, has: (k) => allGet(k) !== undefined, toObject: () => Object.assign({}, S.global, S.collection, S.env, S.data, S.local), replaceIn: (s) => String(s).replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (m, k) => { const v = allGet(k); return v === undefined ? m : v; }) },
      request, response, expect, info: msg.info,
      test: (name, fn) => {
        const rec = { name: String(name), ok: true, error: '' }; tests.push(rec);
        try { const r = fn && fn(); if (r && typeof r.then === 'function') pending.push(r.then(() => {}, (e) => { rec.ok = false; rec.error = e && e.message || String(e); })); }
        catch (e) { rec.ok = false; rec.error = e && e.message || String(e); }
      },
      sendRequest,
      execution: { skipRequest: () => { control.skip = true; }, setNextRequest: (n) => { control.next = n === null ? null : String(n); } },
      setNextRequest: (n) => { control.next = n === null ? null : String(n); },
    };
    api.test.skip = (name) => tests.push({ name: String(name), ok: true, skipped: true, error: '' });
    const legacyTests = {};
    let fn;
    try { fn = new (Object.getPrototypeOf(async function () {}).constructor)('api', 'pm', 'console', 'tests', 'responseBody', 'responseCode', 'responseTime', 'postman', msg.script); }
    catch (e) { post({ error: 'Script has a syntax error: ' + e.message, logs, tests }); return; }
    const legacy = { setEnvironmentVariable: api.environment.set, getEnvironmentVariable: api.environment.get, setGlobalVariable: api.globals.set, getGlobalVariable: api.globals.get, setNextRequest: api.setNextRequest };
    const finish = (error) => {
      Object.keys(legacyTests).forEach((k) => tests.push({ name: k, ok: !!legacyTests[k], error: legacyTests[k] ? '' : 'returned false' }));
      post({ error, logs, tests, scopes: S, request: { method: request.method, url: String(request.url), headers: rq.headers }, control });
    };
    let done = false;
    Promise.resolve().then(() => fn(api, api, cons, legacyTests, response ? response.text() : undefined, response ? { code: response.code, name: response.status } : undefined, response ? response.responseTime : undefined, legacy))
      .then(async () => { let n = 0; while (pending.length > n) { n = pending.length; await Promise.all(pending.slice()); } })
      .then(() => { if (!done) { done = true; finish(null); } }, (e) => { if (!done) { done = true; finish(e && e.message ? e.message : String(e)); } });
  }
  let workerUrl = null;
  K.canWorker = () => typeof Worker !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && !!URL.createObjectURL && !(typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent));
  /** Run one script. msg: { script, scopes, request, response, info }. Resolves with the sandbox result. */
  K.runScript = (msg, timeoutMs) => new Promise((resolve) => {
    if (!msg.script || !msg.script.trim()) { resolve({ logs: [], tests: [], scopes: msg.scopes, request: msg.request, control: {} }); return; }
    const data = JSON.parse(JSON.stringify(msg));
    if (K.canWorker()) {
      try {
        if (!workerUrl) workerUrl = URL.createObjectURL(new Blob(['"use strict";const sandbox=' + sandbox.toString() + ';self.onmessage=(e)=>sandbox(e.data,(r)=>{try{self.postMessage(r)}catch(x){self.postMessage({error:"The script result could not be passed back: "+x.message,logs:r.logs,tests:r.tests})}});'], { type: 'text/javascript' }));
        const w = new Worker(workerUrl);
        const timer = setTimeout(() => { w.terminate(); resolve({ error: 'The script took longer than ' + Math.round((timeoutMs || 30000) / 1000) + ' seconds and was stopped.', logs: [], tests: [] }); }, timeoutMs || 30000);
        w.onmessage = (e) => { clearTimeout(timer); w.terminate(); resolve(e.data); };
        w.onerror = (e) => { clearTimeout(timer); w.terminate(); resolve({ error: e.message || 'The script failed.', logs: [], tests: [] }); e.preventDefault && e.preventDefault(); };
        w.postMessage(data);
        return;
      } catch (e) { /* fall back below */ }
    }
    try { sandbox(data, resolve); } catch (e) { resolve({ error: e.message, logs: [], tests: [] }); }
  });
  K._sandbox = sandbox;
})(window.PW);
