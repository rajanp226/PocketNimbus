/* Data core: the parts of the Data tools that do the work (CSV and JSON reading and writing, JSON
 * checks with line numbers, JSONPath, JSON Schema, diff, flatten, TypeScript and SQL output, statistics
 * and made-up test data). No page code here, so it can be tested on its own. Everything runs in this
 * browser; nothing is sent anywhere. Loaded by tools/_data-kit.js. */
(function (PW) {
  'use strict';

  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  // Set a key without ever touching an object's prototype (safe for keys like __proto__).
  const setKey = (o, k, v) => { Object.defineProperty(o, k, { value: v, writable: true, enumerable: true, configurable: true }); return o; };
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const typeOf = (v) => v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v;

  /* ======================================================================
   * CSV
   * ====================================================================== */
  const DELIMS = [',', ';', '\t', '|'];
  const delimName = (d) => ({ ',': 'comma', ';': 'semicolon', '\t': 'tab', '|': 'pipe' })[d] || '"' + d + '"';

  // Guess the delimiter from the first lines, ignoring anything inside quotes.
  function detectDelim(text) {
    const sample = String(text).slice(0, 20000);
    const lines = []; let cur = '', q = false;
    for (let i = 0; i < sample.length && lines.length < 30; i++) {
      const c = sample[i];
      if (c === '"') q = !q;
      if (!q && (c === '\n' || c === '\r')) { if (cur) lines.push(cur); cur = ''; if (c === '\r' && sample[i + 1] === '\n') i++; continue; }
      cur += q ? (c === '"' ? '"' : 'x') : c;
    }
    if (cur) lines.push(cur);
    let best = ',', bestScore = -1;
    for (const d of DELIMS) {
      const counts = lines.map((l) => l.split(d).length - 1);
      const n = counts[0] || 0;
      if (!n) continue;
      const same = counts.filter((c) => c === n).length;
      const score = same / counts.length * 1000 + n;
      if (score > bestScore) { bestScore = score; best = d; }
    }
    return best;
  }

  // RFC 4180 reader. Returns { rows, delim, issues } where issues are problems found on the way.
  function parseCSV(text, o) {
    o = o || {};
    let s = String(text == null ? '' : text);
    const bom = s.charCodeAt(0) === 0xfeff; if (bom) s = s.slice(1);
    const d = !o.delim || o.delim === 'auto' ? detectDelim(s) : o.delim === 'tab' ? '\t' : o.delim;
    const rows = [], issues = [];
    let row = [], field = '', i = 0, line = 1, rowLine = 1, quoted = false;
    const n = s.length;
    const endField = () => { row.push(field); field = ''; quoted = false; };
    const endRow = () => { endField(); rows.push(row); row = []; };
    while (i < n) {
      const c = s[i];
      if (c === '"' && field === '' && !quoted) {
        // quoted field
        quoted = true; i++;
        const start = line;
        for (;;) {
          if (i >= n) { issues.push({ line: start, kind: 'quote', text: 'A quote opened on line ' + start + ' is never closed.' }); break; }
          const ch = s[i];
          if (ch === '"') { if (s[i + 1] === '"') { field += '"'; i += 2; continue; } i++; break; }
          if (ch === '\n') line++;
          else if (ch === '\r') { if (s[i + 1] !== '\n') line++; }
          field += ch; i++;
        }
        // anything between the closing quote and the delimiter is a stray
        if (i < n && s[i] !== d && s[i] !== '\n' && s[i] !== '\r') {
          let extra = '';
          while (i < n && s[i] !== d && s[i] !== '\n' && s[i] !== '\r') extra += s[i++];
          issues.push({ line, kind: 'stray', text: 'Line ' + line + ': text after a closing quote (' + extra.slice(0, 20) + ').' });
          field += extra;
        }
        continue;
      }
      if (c === d) { endField(); i++; continue; }
      if (c === '\r' || c === '\n') {
        endRow(); i += c === '\r' && s[i + 1] === '\n' ? 2 : 1; line++; rowLine = line; continue;
      }
      if (c === '"' && !quoted) issues.push({ line, kind: 'stray', text: 'Line ' + line + ': a quote in the middle of a value that is not in quotes.' });
      field += c; i++;
    }
    if (field !== '' || row.length || quoted) endRow();
    void rowLine;
    return { rows, delim: d, bom, issues };
  }

  const needsQuote = (v, d) => v.includes(d) || v.includes('"') || v.includes('\n') || v.includes('\r') || /^\s|\s$/.test(v);
  // Write rows. quote: 'minimal' (only when needed), 'all', 'text' (everything that is not a number).
  function toCSV(rows, o) {
    o = o || {};
    const d = o.delim === 'tab' ? '\t' : o.delim || ',', eol = o.eol === 'crlf' ? '\r\n' : '\n', mode = o.quote || 'minimal';
    const cell = (v) => {
      v = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
      if (o.tabSafe && d === '\t') v = v.replace(/[\t\r\n]+/g, ' ');
      const q = mode === 'all' || (mode === 'text' && v !== '' && !isNumText(v)) || needsQuote(v, d);
      return q ? '"' + v.replace(/"/g, '""') + '"' : v;
    };
    let out = rows.map((r) => r.map(cell).join(d)).join(eol);
    if (o.finalNewline !== false && rows.length) out += eol;
    return (o.bom ? '\ufeff' : '') + out;
  }
  const isNumText = (v) => /^-?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(String(v).trim());

  // Header row plus body, padded so every row has the same number of cells.
  function table(text, o) {
    const p = parseCSV(text, o);
    let rows = p.rows;
    if (!o || o.skipBlank !== false) rows = rows.filter((r) => !(r.length === 1 && r[0] === ''));
    const width = rows.reduce((m, r) => Math.max(m, r.length), 0);
    let head;
    if (o && o.header === false) head = Array.from({ length: width }, (_, i) => 'Column ' + (i + 1));
    else head = (rows.shift() || []).slice();
    while (head.length < width) head.push('Column ' + (head.length + 1));
    head = head.map((h, i) => h === '' ? 'Column ' + (i + 1) : h);
    const body = rows.map((r) => { const x = r.slice(); while (x.length < head.length) x.push(''); return x; });
    return { head, body, delim: p.delim, issues: p.issues, bom: p.bom };
  }

  // Turn text into a typed value: numbers, true/false, null for empty.
  function typed(v, o) {
    if (v === '') return o && o.emptyAs === 'string' ? '' : null;
    if (v === 'true' || v === 'TRUE' || v === 'True') return true;
    if (v === 'false' || v === 'FALSE' || v === 'False') return false;
    if (v === 'null' || v === 'NULL') return null;
    if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][-+]?\d+)?$/.test(v)) { const n = Number(v); if (Number.isFinite(n) && (Math.abs(n) <= Number.MAX_SAFE_INTEGER || /[.eE]/.test(v))) return n; }
    return v;
  }

  function csvToJSON(text, o) {
    o = o || {};
    const t = table(text, { delim: o.delim, header: o.header !== false });
    const val = (v) => o.types === false ? v : typed(v, o);
    let data;
    if (o.shape === 'arrays') data = (o.header !== false ? [t.head] : []).concat(t.body.map((r) => r.map(val)));
    else {
      const objs = t.body.map((r) => { const ob = {}; t.head.forEach((k, i) => setKey(ob, k, val(r[i] == null ? '' : r[i]))); return o.nest ? unflatten(ob, { sep: '.' }) : ob; });
      if (o.shape === 'keyed') { data = {}; for (const ob of objs) { const k = String(ob[t.head[0]]); if (!o.nest) delete ob[t.head[0]]; setKey(data, k, ob); } }
      else data = objs;
    }
    return { data, rows: t.body.length, cols: t.head.length, delim: t.delim };
  }

  // Find the list of records in a JSON value: an array, an object of arrays, or a single object.
  function recordsOf(v) {
    if (Array.isArray(v)) return v;
    if (isObj(v)) {
      for (const k of Object.keys(v)) if (Array.isArray(v[k]) && v[k].length && v[k].every((x) => isObj(x))) return v[k];
      return [v];
    }
    return [v];
  }
  function jsonToRows(v, o) {
    o = o || {};
    const recs = recordsOf(v);
    const keys = [], seen = new Set();
    const flat = recs.map((r) => {
      let f;
      if (isObj(r)) f = o.flatten === false ? r : flatten(r, { sep: o.sep || '.', arrays: o.arrays === 'index' ? 'index' : 'keep' });
      else if (Array.isArray(r)) { f = {}; r.forEach((x, i) => setKey(f, 'Column ' + (i + 1), x)); }
      else f = { value: r };
      for (const k of Object.keys(f)) if (!seen.has(k)) { seen.add(k); keys.push(k); }
      return f;
    });
    const cell = (x) => x == null ? '' : Array.isArray(x) ? (o.arrays === 'json' ? JSON.stringify(x) : x.every((y) => y === null || typeof y !== 'object') ? x.join('; ') : JSON.stringify(x)) : typeof x === 'object' ? JSON.stringify(x) : String(x);
    return { head: keys, body: flat.map((f) => keys.map((k) => own(f, k) ? cell(f[k]) : '')) };
  }

  /* ======================================================================
   * JSON reading with exact line and column for errors
   * ====================================================================== */
  function posOf(s, i) { let line = 1, col = 1; for (let k = 0; k < i && k < s.length; k++) { if (s[k] === '\n') { line++; col = 1; } else col++; } return { line, col }; }
  class JSONError extends Error { constructor(msg, s, i, hint) { const p = posOf(s, i); super('Line ' + p.line + ', column ' + p.col + ': ' + msg); this.line = p.line; this.col = p.col; this.index = i; this.plain = msg; this.hint = hint || ''; } }

  // A strict JSON reader that says where and why it stops, and notes repeated keys.
  function parseJSONStrict(s) {
    s = String(s);
    let i = 0; const warnings = [];
    if (s.charCodeAt(0) === 0xfeff) i = 1;
    const ws = () => { for (;;) { const c = s.charCodeAt(i); if (c === 32 || c === 9 || c === 10 || c === 13) i++; else break; } };
    const show = (c) => c === undefined ? 'the end of the text' : c === '\n' ? 'a line break' : '"' + c + '"';
    const fail = (msg, at, hint) => { throw new JSONError(msg, s, at == null ? i : at, hint); };
    function value(path) {
      ws();
      const c = s[i];
      if (c === '{') return object(path);
      if (c === '[') return array(path);
      if (c === '"') return string();
      if (c === '-' || (c >= '0' && c <= '9')) return number();
      if (s.startsWith('true', i)) { i += 4; return true; }
      if (s.startsWith('false', i)) { i += 5; return false; }
      if (s.startsWith('null', i)) { i += 4; return null; }
      if (c === "'") fail('Text must be in double quotes ("), not single quotes.', i, 'Change \' to ".');
      if (c === '/' && (s[i + 1] === '/' || s[i + 1] === '*')) fail('JSON does not allow comments.', i, 'Remove the comment.');
      if (s.startsWith('undefined', i) || s.startsWith('NaN', i) || s.startsWith('Infinity', i)) fail('JSON has no ' + s.slice(i).match(/^\w+/)[0] + '. Use null or a number.');
      if (c === undefined) fail('The text ends where a value should be.');
      if (/[A-Za-z_$]/.test(c)) fail('Unexpected word "' + (s.slice(i).match(/^[\w$]+/) || [''])[0] + '". Text values need double quotes.');
      fail('Unexpected ' + show(c) + ' where a value should be.');
    }
    function object(path) {
      const start = i; i++; const o = {}; const keys = new Set();
      ws(); if (s[i] === '}') { i++; return o; }
      for (;;) {
        ws();
        if (s[i] === '}') fail('There is a comma before this }.', i, 'Remove the last comma.');
        if (s[i] !== '"') { if (s[i] === "'") fail('Key names need double quotes ("), not single quotes.'); if (/[A-Za-z_$]/.test(s[i] || '')) fail('Key names need double quotes, like "' + (s.slice(i).match(/^[\w$]+/) || [''])[0] + '".'); fail(s[i] === undefined ? 'The text ends inside an object that started on line ' + posOf(s, start).line + '. A } is missing.' : 'Expected a key in double quotes, found ' + show(s[i]) + '.'); }
        const kAt = i, k = string();
        if (keys.has(k)) warnings.push({ line: posOf(s, kAt).line, text: 'The key "' + k + '" appears twice in the same object' + (path ? ' (' + path + ')' : '') + '. Only the last one is kept.' });
        keys.add(k);
        ws(); if (s[i] !== ':') fail('Expected a colon (:) after the key "' + k + '", found ' + show(s[i]) + '.');
        i++;
        setKey(o, k, value(path + '.' + k));
        ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === '}') { i++; return o; }
        if (s[i] === '"') fail('A comma is missing before this key.', i, 'Add a comma at the end of the line before.');
        fail(s[i] === undefined ? 'The text ends inside an object that started on line ' + posOf(s, start).line + '. A } is missing.' : 'Expected a comma or }, found ' + show(s[i]) + '.');
      }
    }
    function array(path) {
      const start = i; i++; const a = [];
      ws(); if (s[i] === ']') { i++; return a; }
      for (;;) {
        ws();
        if (s[i] === ']') fail('There is a comma before this ].', i, 'Remove the last comma.');
        a.push(value(path + '[' + a.length + ']'));
        ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === ']') { i++; return a; }
        fail(s[i] === undefined ? 'The text ends inside a list that started on line ' + posOf(s, start).line + '. A ] is missing.' : 'Expected a comma or ], found ' + show(s[i]) + '.', i, s[i] === '}' ? 'A [ was closed with }.' : 'Add a comma between the values.');
      }
    }
    function string() {
      const start = i; i++; let out = '';
      for (;;) {
        const c = s[i];
        if (c === undefined) fail('A text value that starts here is never closed with ".', start);
        if (c === '"') { i++; return out; }
        if (c === '\n' || c === '\r') fail('A line break inside a text value. Use \\n instead.', i);
        if (c < ' ') fail('A control character inside a text value. Use an escape like \\t.', i);
        if (c === '\\') {
          const e = s[i + 1];
          const map = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
          if (e in map) { out += map[e]; i += 2; continue; }
          if (e === 'u') { const h = s.substr(i + 2, 4); if (!/^[0-9a-fA-F]{4}$/.test(h)) fail('\\u must be followed by 4 hex digits.', i); out += String.fromCharCode(parseInt(h, 16)); i += 6; continue; }
          fail('\\' + (e || '') + ' is not a JSON escape. Use \\\\ for a backslash.', i);
        }
        out += c; i++;
      }
    }
    function number() {
      const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][-+]?\d+)?/.exec(s.slice(i, i + 400));
      if (!m) fail('This is not a valid number.');
      if (/^-?0\d/.test(s.slice(i, i + 3))) fail('Numbers cannot start with 0 (like 007).');
      i += m[0].length;
      if (s[i] === '.' || /[0-9a-zA-Z]/.test(s[i] || '')) fail('This is not a valid number.');
      return Number(m[0]);
    }
    const v = value('$');
    ws();
    if (i < s.length) fail('There is more after the end of the JSON (' + show(s[i]) + ').', i, 'Only one value is allowed at the top. Wrap several in [ ].');
    return { value: v, warnings };
  }
  // Fast path with the browser's own reader; the careful reader only runs to explain a problem.
  function parseJSON(s, careful) {
    if (careful) return parseJSONStrict(s);
    const t = String(s);
    if (!t.trim()) throw new Error('Paste some JSON first.');
    try { return { value: JSON.parse(t.charCodeAt(0) === 0xfeff ? t.slice(1) : t), warnings: [] }; } catch (e) { return parseJSONStrict(t); }
  }

  // Numbers JavaScript can't hold exactly (like 12345678901234567890, or 0.1234567890123456789) would lose digits
  // in JSON.parse. keepNumbers swaps each one for a marker string before parsing; restoreNumbers puts the exact
  // digits back in the written text, so formatting never changes the data.
  const NUM_MARK = '\u0000N';
  function lossyNumber(lit) {
    const digits = lit.replace(/^-/, '').replace(/[eE].*$/, '').replace('.', '').replace(/^0+/, '');
    if (/[.eE]/.test(lit)) return digits.replace(/0+$/, '').length > 17;
    return !Number.isSafeInteger(Number(lit));
  }
  function keepNumbers(text) {
    const t = String(text), nums = [];
    let out = '', i = 0, last = 0;
    while (i < t.length) {
      const c = t[i];
      if (c === '"') { i++; while (i < t.length && t[i] !== '"') i += t[i] === '\\' ? 2 : 1; i++; continue; }
      if (c === '-' || (c >= '0' && c <= '9')) {
        const m = /^-?\d+(\.\d+)?([eE][+-]?\d+)?/.exec(t.slice(i, i + 400));
        if (m && lossyNumber(m[0])) { out += t.slice(last, i) + '"\\u0000N' + nums.length + '"'; nums.push(m[0]); last = i + m[0].length; }
        i += m ? m[0].length : 1; continue;
      }
      i++;
    }
    return nums.length ? { text: out + t.slice(last), nums } : { text: t, nums };
  }
  function restoreNumbers(text, nums) {
    if (!nums || !nums.length) return text;
    return text.replace(/"\\u0000N(\d+)"/g, (m, k) => (nums[+k] != null ? nums[+k] : m));
  }

  function stringify(v, indent) { return indent === 'tab' ? JSON.stringify(v, null, '\t') : JSON.stringify(v, null, indent === 0 ? undefined : (indent || 2)); }

  function sortKeys(v, o) {
    o = o || {};
    const cmp = o.natural ? (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }) : (a, b) => (a < b ? -1 : a > b ? 1 : 0);
    const go = (x, depth) => {
      if (Array.isArray(x)) return o.arrays ? x.map((y) => go(y, depth + 1)) : x.map((y) => go(y, depth + 1));
      if (!isObj(x)) return x;
      if (o.depth && depth >= o.depth) return x;
      const keys = Object.keys(x).sort(cmp); if (o.desc) keys.reverse();
      const out = {}; for (const k of keys) setKey(out, k, go(x[k], depth + 1)); return out;
    };
    return go(v, 0);
  }

  /* ---------- flatten / unflatten ---------- */
  const safeKeyPart = (k) => /^[A-Za-z_$][\w$]*$/.test(k);
  function flatten(v, o) {
    o = o || {}; const sep = o.sep == null ? '.' : o.sep, out = {};
    const go = (x, p) => {
      if (Array.isArray(x)) {
        if (o.arrays === 'keep') { setKey(out, p, x); return; }
        if (!x.length) { if (p) setKey(out, p, []); return; }
        x.forEach((y, i) => go(y, o.arrays === 'bracket' ? p + '[' + i + ']' : (p ? p + sep : '') + i));
        return;
      }
      if (isObj(x)) {
        const ks = Object.keys(x);
        if (!ks.length) { if (p) setKey(out, p, {}); return; }
        for (const k of ks) go(x[k], p ? p + sep + k : k);
        return;
      }
      setKey(out, p || '', x);
    };
    go(v, '');
    return out;
  }
  function splitPath(k, sep) {
    const parts = [];
    for (const piece of sep ? String(k).split(sep) : [String(k)]) {
      const re = /([^[\]]+)|\[(\d+)\]/g; let m, any = false;
      while ((m = re.exec(piece))) { any = true; parts.push(m[2] != null ? { i: +m[2] } : { k: m[1] }); }
      if (!any) parts.push({ k: piece });
    }
    return parts;
  }
  function unflatten(flat, o) {
    o = o || {}; const sep = o.sep == null ? '.' : o.sep, arraysFromNumbers = o.numbers !== false;
    if (!isObj(flat)) throw new Error('Flattened data must be one object of "path": value pairs.');
    let root;
    for (const k of Object.keys(flat)) {
      const parts = splitPath(k, sep).map((p) => (p.k != null && arraysFromNumbers && /^\d+$/.test(p.k) ? { i: +p.k } : p));
      if (!parts.length) continue;
      if (root === undefined) root = parts[0].i != null ? [] : {};
      let cur = root;
      for (let j = 0; j < parts.length; j++) {
        const p = parts[j], last = j === parts.length - 1, key = p.i != null ? p.i : p.k;
        if (Array.isArray(cur) && p.i == null) throw new Error('"' + k + '" mixes a list and named keys at the same place.');
        if (last) { if (Array.isArray(cur)) cur[key] = flat[k]; else setKey(cur, key, flat[k]); break; }
        const next = parts[j + 1];
        let child = Array.isArray(cur) ? cur[key] : own(cur, key) ? cur[key] : undefined;
        if (child == null || typeof child !== 'object') { child = next.i != null ? [] : {}; if (Array.isArray(cur)) cur[key] = child; else setKey(cur, key, child); }
        cur = child;
      }
    }
    const fill = (x) => { if (Array.isArray(x)) { for (let i = 0; i < x.length; i++) { if (!(i in x)) x[i] = null; else fill(x[i]); } } else if (isObj(x)) Object.keys(x).forEach((k) => fill(x[k])); return x; };
    return fill(root === undefined ? {} : root);
  }

  /* ---------- escape ---------- */
  function escapeJSON(text, o) {
    o = o || {};
    let s = JSON.stringify(String(text));
    if (o.ascii) s = s.replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
    if (o.slash) s = s.replace(/\//g, '\\/');
    if (o.html) s = s.replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
    return o.quotes === false ? s.slice(1, -1) : s;
  }
  function unescapeJSON(text) {
    let s = String(text).trim();
    if (!(s.length >= 2 && s[0] === '"' && s[s.length - 1] === '"')) s = '"' + s.replace(/(^|[^\\])((?:\\\\)*)"/g, '$1$2\\"') + '"';
    const r = parseJSONStrict(s.replace(/\r?\n/g, '\\n'));
    if (typeof r.value !== 'string') throw new Error('That is not an escaped JSON string.');
    return r.value;
  }

  /* ---------- diff ---------- */
  function diffJSON(a, b, o) {
    o = o || {}; const out = [];
    const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
    const go = (x, y, p) => {
      const tx = typeOf(x), ty = typeOf(y);
      if (tx !== ty) { out.push({ path: p, kind: 'changed', a: x, b: y }); return; }
      if (tx === 'object') {
        for (const k of Object.keys(x)) { const q = p + (safeKeyPart(k) ? '.' + k : '[' + JSON.stringify(k) + ']'); if (!own(y, k)) out.push({ path: q, kind: 'removed', a: x[k] }); else go(x[k], y[k], q); }
        for (const k of Object.keys(y)) if (!own(x, k)) out.push({ path: p + (safeKeyPart(k) ? '.' + k : '[' + JSON.stringify(k) + ']'), kind: 'added', b: y[k] });
        return;
      }
      if (tx === 'array') {
        if (o.unordered) {
          const left = x.map((v) => JSON.stringify(v)), right = y.map((v) => JSON.stringify(v)), used = new Array(right.length).fill(false);
          left.forEach((l, i) => { const j = right.findIndex((r, jj) => !used[jj] && r === l); if (j >= 0) used[j] = true; else out.push({ path: p + '[' + i + ']', kind: 'removed', a: x[i] }); });
          right.forEach((r, j) => { if (!used[j]) out.push({ path: p + '[' + j + ']', kind: 'added', b: y[j] }); });
          return;
        }
        const n = Math.max(x.length, y.length);
        for (let i = 0; i < n; i++) { const q = p + '[' + i + ']'; if (i >= y.length) out.push({ path: q, kind: 'removed', a: x[i] }); else if (i >= x.length) out.push({ path: q, kind: 'added', b: y[i] }); else go(x[i], y[i], q); }
        return;
      }
      if (o.caseless && tx === 'string' ? x.toLowerCase() !== y.toLowerCase() : !same(x, y)) out.push({ path: p, kind: 'changed', a: x, b: y });
    };
    go(a, b, '$');
    return out;
  }

  /* ======================================================================
   * JSONPath (no eval: filters are read by a small expression reader)
   * ====================================================================== */
  function jsonPath(root, path) {
    path = String(path || '').trim();
    if (!path) throw new Error('Type a path that starts with $.');
    if (path[0] !== '$') path = '$' + (path[0] === '.' || path[0] === '[' ? '' : '.') + path;
    let i = 1; const steps = [];
    const err = (m) => { throw new Error('In the path at character ' + (i + 1) + ': ' + m); };
    const readName = () => { const m = /^[\w$\-\u00a0-\uffff]+/.exec(path.slice(i)); if (!m) err('expected a name.'); i += m[0].length; return m[0]; };
    const readBracket = () => {
      // i at '['
      let depth = 0, j = i, q = null;
      for (; j < path.length; j++) {
        const c = path[j];
        if (q) { if (c === '\\') { j++; continue; } if (c === q) q = null; continue; }
        if (c === '"' || c === "'") q = c; else if (c === '[') depth++; else if (c === ']') { depth--; if (!depth) break; }
      }
      if (j >= path.length) err('a [ is never closed.');
      const inner = path.slice(i + 1, j).trim(); i = j + 1; return inner;
    };
    while (i < path.length) {
      if (path.startsWith('..', i)) {
        i += 2;
        if (path[i] === '[') steps.push({ deep: true, sel: selector(readBracket()) });
        else if (path[i] === '*') { i++; steps.push({ deep: true, sel: { all: true } }); }
        else steps.push({ deep: true, sel: { names: [readName()] } });
      } else if (path[i] === '.') {
        i++;
        if (path[i] === '*') { i++; steps.push({ sel: { all: true } }); } else steps.push({ sel: { names: [readName()] } });
      } else if (path[i] === '[') steps.push({ sel: selector(readBracket()) });
      else err('expected . or [.');
    }
    function selector(inner) {
      if (inner === '*') return { all: true };
      if (inner[0] === '?') { let e = inner.slice(1).trim(); if (e[0] === '(' && e[e.length - 1] === ')') e = e.slice(1, -1); return { filter: parseExpr(e) }; }
      if (/^-?\d*:-?\d*(:-?\d+)?$/.test(inner)) { const [a, b, c] = inner.split(':'); return { slice: [a === '' ? null : +a, b === '' || b == null ? null : +b, c ? +c : 1] }; }
      const parts = splitTop(inner, ',').map((x) => x.trim());
      if (parts.every((x) => /^-?\d+$/.test(x))) return { idx: parts.map(Number) };
      return { names: parts.map((x) => (/^(['"]).*\1$/.test(x) ? x.slice(1, -1).replace(/\\(['"\\])/g, '$1') : x)) };
    }
    let results = [{ v: root, p: '$' }];
    const kids = (node) => {
      const v = node.v, out = [];
      if (Array.isArray(v)) v.forEach((x, k) => out.push({ v: x, p: node.p + '[' + k + ']', key: k }));
      else if (isObj(v)) for (const k of Object.keys(v)) out.push({ v: v[k], p: node.p + (safeKeyPart(k) ? '.' + k : "['" + k.replace(/'/g, "\\'") + "']"), key: k });
      return out;
    };
    const apply = (node, sel) => {
      const v = node.v, out = [];
      if (sel.all) return kids(node);
      if (sel.names) { if (isObj(v)) for (const n of sel.names) if (own(v, n)) out.push({ v: v[n], p: node.p + (safeKeyPart(n) ? '.' + n : "['" + n + "']"), key: n }); if (Array.isArray(v) && sel.names.length === 1 && sel.names[0] === 'length') out.push({ v: v.length, p: node.p + '.length' }); return out; }
      if (sel.idx) { if (Array.isArray(v)) for (let n of sel.idx) { if (n < 0) n += v.length; if (n >= 0 && n < v.length) out.push({ v: v[n], p: node.p + '[' + n + ']', key: n }); } return out; }
      if (sel.slice) {
        if (!Array.isArray(v)) return out;
        let [a, b, st] = sel.slice; const L = v.length; if (!st) return out;
        const norm = (x, d) => x == null ? d : x < 0 ? Math.max(0, L + x) : Math.min(L, x);
        if (st > 0) { for (let k = norm(a, 0); k < norm(b, L); k += st) out.push({ v: v[k], p: node.p + '[' + k + ']', key: k }); }
        else { for (let k = a == null ? L - 1 : norm(a, 0); k > (b == null ? -1 : norm(b, 0)); k += st) if (k < L) out.push({ v: v[k], p: node.p + '[' + k + ']', key: k }); }
        return out;
      }
      if (sel.filter) return kids(node).filter((c) => truthy(evalExpr(sel.filter, c.v, root)));
      return out;
    };
    for (const st of steps) {
      const next = [];
      for (const node of results) {
        if (st.deep) { const stack = [node]; while (stack.length) { const n = stack.shift(); for (const r of apply(n, st.sel)) next.push(r); for (const c of kids(n)) stack.push(c); } }
        else for (const r of apply(node, st.sel)) next.push(r);
        if (next.length > 100000) throw new Error('Too many matches. Make the path more specific.');
      }
      results = next;
    }
    return results.map((r) => ({ path: r.p, value: r.v }));
  }
  function splitTop(s, ch) { const out = []; let depth = 0, q = null, cur = ''; for (let k = 0; k < s.length; k++) { const c = s[k]; if (q) { cur += c; if (c === '\\') { cur += s[++k] || ''; continue; } if (c === q) q = null; continue; } if (c === '"' || c === "'") q = c; else if (c === '(' || c === '[') depth++; else if (c === ')' || c === ']') depth--; if (c === ch && !depth) { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out; }
  const truthy = (v) => !(v === false || v == null || v === 0 || v === '' || (typeof v === 'number' && isNaN(v)));
  // Filter expressions: @.a.b, $.x, numbers, 'text', true/false/null, == != < <= > >= =~ /re/flags, in, && || ! and ( ).
  function parseExpr(src) {
    const toks = []; let k = 0;
    while (k < src.length) {
      const c = src[k];
      if (/\s/.test(c)) { k++; continue; }
      const two = src.substr(k, 2), three = src.substr(k, 3);
      if (three === '===' || three === '!==') { toks.push({ op: three.slice(0, 2) }); k += 3; continue; }
      if (['==', '!=', '<=', '>=', '&&', '||', '=~'].includes(two)) { toks.push({ op: two }); k += 2; continue; }
      if ('<>!()'.includes(c)) { toks.push({ op: c }); k++; continue; }
      if (c === '"' || c === "'") { let j = k + 1, s = ''; while (j < src.length && src[j] !== c) { if (src[j] === '\\') j++; s += src[j++]; } if (j >= src.length) throw new Error('A quote in the filter is never closed.'); toks.push({ lit: s }); k = j + 1; continue; }
      if (c === '/' && toks.length && toks[toks.length - 1].op === '=~') { let j = k + 1, s = ''; while (j < src.length && src[j] !== '/') { if (src[j] === '\\') { s += src[j++]; } s += src[j++]; } const fl = /^[gimsuy]*/.exec(src.slice(j + 1))[0]; try { toks.push({ lit: new RegExp(s, fl.replace('g', '')) }); } catch (e) { throw new Error('The pattern in the filter is not valid.'); } k = j + 1 + fl.length; continue; }
      const num = /^-?\d+(\.\d+)?([eE][-+]?\d+)?/.exec(src.slice(k)); if (num && !(toks.length && !toks[toks.length - 1].op)) { toks.push({ lit: Number(num[0]) }); k += num[0].length; continue; }
      if (c === '@' || c === '$') { let j = k + 1; let depth = 0; while (j < src.length) { const d = src[j]; if (d === '[') depth++; else if (d === ']') depth--; else if (!depth && !/[\w.$\-*]/.test(d)) break; j++; } toks.push({ path: src.slice(k, j) }); k = j; continue; }
      const word = /^[A-Za-z_]+/.exec(src.slice(k)); if (word) { const w = word[0]; k += w.length; if (w === 'true') toks.push({ lit: true }); else if (w === 'false') toks.push({ lit: false }); else if (w === 'null') toks.push({ lit: null }); else if (w === 'in') toks.push({ op: 'in' }); else throw new Error('The filter has a word it does not know: ' + w); continue; }
      if (c === '[') { let j = k, depth = 0; for (; j < src.length; j++) { if (src[j] === '[') depth++; else if (src[j] === ']' && !--depth) break; } let arr; try { arr = JSON.parse(src.slice(k, j + 1).replace(/'/g, '"')); } catch (e) { throw new Error('The list in the filter is not valid.'); } toks.push({ lit: arr }); k = j + 1; continue; }
      throw new Error('The filter has a character it does not understand: ' + c);
    }
    let p = 0;
    const peek = () => toks[p], take = () => toks[p++];
    const or = () => { let l = and(); while (peek() && peek().op === '||') { take(); l = { t: '||', l, r: and() }; } return l; };
    const and = () => { let l = not(); while (peek() && peek().op === '&&') { take(); l = { t: '&&', l, r: not() }; } return l; };
    const not = () => { if (peek() && peek().op === '!') { take(); return { t: '!', e: not() }; } return cmp(); };
    const cmp = () => { const l = atom(); const o = peek(); if (o && ['==', '!=', '<', '<=', '>', '>=', '=~', 'in'].includes(o.op)) { take(); return { t: o.op, l, r: atom() }; } return l; };
    const atom = () => { const t = take(); if (!t) throw new Error('The filter ends too early.'); if (t.op === '(') { const e = or(); const c = take(); if (!c || c.op !== ')') throw new Error('A ( in the filter is never closed.'); return e; } if ('lit' in t) return { t: 'lit', v: t.lit }; if (t.path) return { t: 'path', v: t.path }; throw new Error('The filter has ' + t.op + ' in an odd place.'); };
    const e = or(); if (p < toks.length) throw new Error('The filter has extra text at the end.');
    return e;
  }
  function evalExpr(e, cur, root) {
    switch (e.t) {
      case 'lit': return e.v;
      case 'path': { const r = e.v === '@' ? [{ value: cur }] : jsonPath(e.v[0] === '@' ? cur : root, '$' + e.v.slice(1)); return r.length ? r[0].value : undefined; }
      case '!': return !truthy(evalExpr(e.e, cur, root));
      case '&&': return truthy(evalExpr(e.l, cur, root)) && truthy(evalExpr(e.r, cur, root));
      case '||': return truthy(evalExpr(e.l, cur, root)) || truthy(evalExpr(e.r, cur, root));
      default: {
        const a = evalExpr(e.l, cur, root), b = evalExpr(e.r, cur, root);
        switch (e.t) {
          case '==': return JSON.stringify(a) === JSON.stringify(b);
          case '!=': return JSON.stringify(a) !== JSON.stringify(b);
          case '<': return a != null && b != null && a < b; case '<=': return a != null && b != null && a <= b;
          case '>': return a != null && b != null && a > b; case '>=': return a != null && b != null && a >= b;
          case '=~': return typeof a === 'string' && b instanceof RegExp && b.test(a);
          case 'in': return Array.isArray(b) && b.some((x) => JSON.stringify(x) === JSON.stringify(a));
        }
      }
    }
    return undefined;
  }

  /* ======================================================================
   * JSON Schema: make one from examples, and check data against one
   * ====================================================================== */
  const FORMATS = {
    'date-time': (s) => /^\d{4}-\d\d-\d\d[Tt ]\d\d:\d\d(:\d\d(\.\d+)?)?([Zz]|[+-]\d\d:?\d\d)?$/.test(s) && !isNaN(Date.parse(s.replace(' ', 'T'))),
    date: (s) => /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s)),
    time: (s) => /^\d\d:\d\d(:\d\d(\.\d+)?)?([Zz]|[+-]\d\d:?\d\d)?$/.test(s),
    email: (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s),
    uri: (s) => /^[a-zA-Z][a-zA-Z0-9+.-]*:[^\s]*$/.test(s),
    uuid: (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s),
    ipv4: (s) => /^((25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(25[0-5]|2[0-4]\d|1?\d?\d)$/.test(s),
    hostname: (s) => /^(?=.{1,253}$)([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/.test(s),
  };
  function guessFormat(s) { for (const f of ['date-time', 'date', 'email', 'uuid', 'uri', 'ipv4']) if (FORMATS[f](s)) return f; return null; }
  function makeSchema(v, o) {
    o = o || {};
    const merge = (list) => {
      const types = new Set(list.map((x) => (Number.isInteger(x) ? 'integer' : typeOf(x))));
      if (types.has('integer') && types.has('number')) types.delete('integer');
      const tlist = [...types];
      const parts = tlist.map((t) => {
        const xs = list.filter((x) => (t === 'number' ? typeof x === 'number' : t === 'integer' ? Number.isInteger(x) : typeOf(x) === t));
        if (t === 'object') {
          const keys = []; const seen = new Set();
          xs.forEach((x) => Object.keys(x).forEach((k) => { if (!seen.has(k)) { seen.add(k); keys.push(k); } }));
          const props = {}; for (const k of keys) setKey(props, k, merge(xs.filter((x) => own(x, k)).map((x) => x[k])));
          const s = { type: 'object', properties: props };
          const req = keys.filter((k) => xs.every((x) => own(x, k))); if (o.required !== false && req.length) s.required = req;
          if (o.strict) s.additionalProperties = false;
          return s;
        }
        if (t === 'array') { const items = [].concat(...xs); const s = { type: 'array' }; if (items.length) s.items = merge(items); return s; }
        if (t === 'string') { const s = { type: 'string' }; if (o.formats !== false) { const f = xs.map(guessFormat); if (f[0] && f.every((x) => x === f[0])) s.format = f[0]; } return s; }
        return { type: t };
      });
      if (!parts.length) return {};
      if (parts.length === 1) return parts[0];
      if (parts.every((p) => Object.keys(p).length === 1)) return { type: parts.map((p) => p.type) };
      return { anyOf: parts };
    };
    const body = merge(o.samples ? recordsOf(v) : [v]);
    return Object.assign({ $schema: 'https://json-schema.org/draft/2020-12/schema', title: o.title || 'Generated schema' }, body);
  }
  function validateSchema(data, schema) {
    const errors = [];
    if (!isObj(schema) && typeof schema !== 'boolean') throw new Error('The schema must be a JSON object.');
    const resolve = (ref) => {
      if (!ref.startsWith('#')) throw new Error('Only references inside the schema (#/...) are supported, not ' + ref);
      let cur = schema; for (const part of ref.slice(1).split('/').filter(Boolean)) { const k = decodeURIComponent(part).replace(/~1/g, '/').replace(/~0/g, '~'); if (cur == null || !own(cur, k)) throw new Error('The reference ' + ref + ' points nowhere.'); cur = cur[k]; } return cur;
    };
    const eq = (a, b) => JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));
    const tmatch = (t, x) => t === 'integer' ? Number.isInteger(x) : t === 'number' ? typeof x === 'number' : typeOf(x) === t;
    const show = (x) => { const s = JSON.stringify(x); return s && s.length > 40 ? s.slice(0, 37) + '…' : s; };
    function check(x, s, p, depth, errs) {
      if (depth > 200) throw new Error('The schema refers to itself too deeply.');
      if (s === true || s == null) return; if (s === false) { errs.push({ path: p, text: 'No value is allowed here.' }); return; }
      if (s.$ref) { check(x, resolve(s.$ref), p, depth + 1, errs); if (Object.keys(s).length === 1) return; }
      if (s.type) { const ts = [].concat(s.type); if (!ts.some((t) => tmatch(t, x))) { errs.push({ path: p, text: 'Should be ' + ts.join(' or ') + ', but is ' + (Number.isInteger(x) ? 'integer' : typeOf(x)) + '.' }); return; } }
      if (s.enum && !s.enum.some((e) => eq(e, x))) errs.push({ path: p, text: 'Should be one of ' + s.enum.map(show).join(', ') + '.' });
      if (own(s, 'const') && !eq(s.const, x)) errs.push({ path: p, text: 'Should be exactly ' + show(s.const) + '.' });
      if (typeof x === 'number') {
        if (s.minimum != null && x < s.minimum) errs.push({ path: p, text: 'Should be at least ' + s.minimum + '.' });
        if (s.maximum != null && x > s.maximum) errs.push({ path: p, text: 'Should be at most ' + s.maximum + '.' });
        if (typeof s.exclusiveMinimum === 'number' && x <= s.exclusiveMinimum) errs.push({ path: p, text: 'Should be more than ' + s.exclusiveMinimum + '.' });
        if (typeof s.exclusiveMaximum === 'number' && x >= s.exclusiveMaximum) errs.push({ path: p, text: 'Should be less than ' + s.exclusiveMaximum + '.' });
        if (s.multipleOf && Math.abs(x / s.multipleOf - Math.round(x / s.multipleOf)) > 1e-9) errs.push({ path: p, text: 'Should be a multiple of ' + s.multipleOf + '.' });
      }
      if (typeof x === 'string') {
        const len = Array.from(x).length;
        if (s.minLength != null && len < s.minLength) errs.push({ path: p, text: 'Should have at least ' + s.minLength + ' characters.' });
        if (s.maxLength != null && len > s.maxLength) errs.push({ path: p, text: 'Should have at most ' + s.maxLength + ' characters.' });
        if (s.pattern) { let re; try { re = new RegExp(s.pattern, 'u'); } catch (e) { re = null; } if (re && !re.test(x)) errs.push({ path: p, text: 'Should match the pattern ' + s.pattern + '.' }); }
        if (s.format && FORMATS[s.format] && !FORMATS[s.format](x)) errs.push({ path: p, text: 'Should be a valid ' + s.format + '.' });
      }
      if (Array.isArray(x)) {
        if (s.minItems != null && x.length < s.minItems) errs.push({ path: p, text: 'Should have at least ' + s.minItems + ' items.' });
        if (s.maxItems != null && x.length > s.maxItems) errs.push({ path: p, text: 'Should have at most ' + s.maxItems + ' items.' });
        if (s.uniqueItems) { const seen = new Set(); x.forEach((y, i) => { const k = JSON.stringify(sortKeys(y)); if (seen.has(k)) errs.push({ path: p + '[' + i + ']', text: 'Repeats an earlier item; items should be unique.' }); seen.add(k); }); }
        const pre = s.prefixItems || (Array.isArray(s.items) ? s.items : null);
        if (pre) pre.forEach((ps, i) => { if (i < x.length) check(x[i], ps, p + '[' + i + ']', depth + 1, errs); });
        const rest = pre ? (Array.isArray(s.items) ? s.additionalItems : s.items) : s.items;
        if (rest !== undefined) for (let i = pre ? pre.length : 0; i < x.length; i++) check(x[i], rest, p + '[' + i + ']', depth + 1, errs);
        if (s.contains) { if (!x.some((y) => { const e = []; check(y, s.contains, p, depth + 1, e); return !e.length; })) errs.push({ path: p, text: 'Should contain at least one matching item.' }); }
      }
      if (isObj(x)) {
        const keys = Object.keys(x);
        for (const r of s.required || []) if (!own(x, r)) errs.push({ path: p, text: 'Is missing the required key "' + r + '".' });
        if (s.minProperties != null && keys.length < s.minProperties) errs.push({ path: p, text: 'Should have at least ' + s.minProperties + ' keys.' });
        if (s.maxProperties != null && keys.length > s.maxProperties) errs.push({ path: p, text: 'Should have at most ' + s.maxProperties + ' keys.' });
        const props = s.properties || {}, pats = s.patternProperties || {};
        for (const k of keys) {
          const kp = p + (safeKeyPart(k) ? '.' + k : '[' + JSON.stringify(k) + ']');
          let matched = false;
          if (own(props, k)) { matched = true; check(x[k], props[k], kp, depth + 1, errs); }
          for (const pat of Object.keys(pats)) { let re; try { re = new RegExp(pat, 'u'); } catch (e) { continue; } if (re.test(k)) { matched = true; check(x[k], pats[pat], kp, depth + 1, errs); } }
          if (!matched && s.additionalProperties !== undefined) { if (s.additionalProperties === false) errs.push({ path: kp, text: 'Is not an allowed key.' }); else check(x[k], s.additionalProperties, kp, depth + 1, errs); }
        }
        if (s.dependentRequired) for (const k of Object.keys(s.dependentRequired)) if (own(x, k)) for (const r of s.dependentRequired[k]) if (!own(x, r)) errs.push({ path: p, text: 'Has "' + k + '", so it also needs "' + r + '".' });
      }
      const sub = (ss) => { const e = []; check(x, ss, p, depth + 1, e); return e; };
      if (s.allOf) s.allOf.forEach((ss) => sub(ss).forEach((e) => errs.push(e)));
      if (s.anyOf && !s.anyOf.some((ss) => !sub(ss).length)) errs.push({ path: p, text: 'Does not match any of the allowed shapes (anyOf).' });
      if (s.oneOf) { const n = s.oneOf.filter((ss) => !sub(ss).length).length; if (n !== 1) errs.push({ path: p, text: n ? 'Matches ' + n + ' shapes, but should match exactly one (oneOf).' : 'Does not match any of the allowed shapes (oneOf).' }); }
      if (s.not && !sub(s.not).length) errs.push({ path: p, text: 'Matches a shape that is not allowed (not).' });
      if (s.if) { const ok = !sub(s.if).length; if (ok && s.then) sub(s.then).forEach((e) => errs.push(e)); if (!ok && s.else) sub(s.else).forEach((e) => errs.push(e)); }
    }
    check(data, schema, '$', 0, errors);
    return errors;
  }

  /* ======================================================================
   * TypeScript types from an example
   * ====================================================================== */
  const pascal = (s) => { const w = String(s).replace(/[^A-Za-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean).map((x) => x[0].toUpperCase() + x.slice(1)).join(''); return /^\d/.test(w) ? 'T' + w : w || 'Item'; };
  const singular = (s) => /ies$/i.test(s) ? s.slice(0, -3) + 'y' : /(ss|us|is)$/i.test(s) ? s : /s$/i.test(s) && s.length > 3 ? s.slice(0, -1) : s + 'Item';
  function toTypeScript(v, o) {
    o = o || {};
    const decls = [], bySig = new Map(), names = new Set();
    const uniq = (n) => { let x = n, k = 2; while (names.has(x)) x = n + k++; names.add(x); return x; };
    const keyName = (k) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k));
    const kw = o.kind === 'type' ? 'type' : 'interface';
    const ro = o.readonly ? 'readonly ' : '';
    const union = (ts) => { const u = [...new Set(ts)]; if (u.includes('any') ) return 'any'; return u.length ? u.join(' | ') : 'unknown'; };
    function typeOfList(list, name) {
      const objs = list.filter(isObj), arrs = list.filter(Array.isArray), prims = list.filter((x) => !isObj(x) && !Array.isArray(x));
      const ts = prims.map((x) => x === null ? 'null' : typeof x);
      if (objs.length) ts.push(objType(objs, name));
      if (arrs.length) { const inner = typeOfList([].concat(...arrs), singular(name)); ts.push(/[|&]/.test(inner) ? '(' + inner + ')[]' : inner + '[]'); }
      return union(ts.map((t) => (t === 'undefined' ? 'null' : t)));
    }
    function objType(objs, name) {
      const keys = [], seen = new Set();
      objs.forEach((x) => Object.keys(x).forEach((k) => { if (!seen.has(k)) { seen.add(k); keys.push(k); } }));
      const lines = keys.map((k) => {
        const vals = objs.filter((x) => own(x, k)).map((x) => x[k]);
        let t = typeOfList(vals, pascal(k));
        const opt = vals.length < objs.length || (o.nullOptional && vals.every((x) => x === null));
        return '  ' + ro + keyName(k) + (opt ? '?' : '') + ': ' + t + ';';
      });
      const sig = lines.join('\n');
      if (bySig.has(sig)) return bySig.get(sig);
      const n = uniq(pascal(name));
      bySig.set(sig, n);
      decls.push((o.exportAll !== false ? 'export ' : '') + kw + ' ' + n + (kw === 'type' ? ' = {\n' : ' {\n') + sig + (sig ? '\n' : '') + '}' + (kw === 'type' ? ';' : ''));
      return n;
    }
    const root = o.name || 'Root';
    const t = typeOfList([v], root);
    if (!isObj(v)) decls.push((o.exportAll !== false ? 'export ' : '') + 'type ' + uniq(pascal(root) === t ? pascal(root) + 'Data' : pascal(root)) + ' = ' + t + ';');
    return decls.join('\n\n') + '\n';
  }

  /* ======================================================================
   * SQL from rows
   * ====================================================================== */
  const DIALECTS = {
    postgres: { q: (n) => '"' + n.replace(/"/g, '""') + '"', int: 'INTEGER', big: 'BIGINT', dec: 'NUMERIC', bool: 'BOOLEAN', date: 'DATE', ts: 'TIMESTAMP', text: 'TEXT', vc: (n) => 'VARCHAR(' + n + ')', json: 'JSONB', t: 'TRUE', f: 'FALSE', esc: (s) => s.replace(/'/g, "''") },
    mysql: { q: (n) => '`' + n.replace(/`/g, '``') + '`', int: 'INT', big: 'BIGINT', dec: 'DECIMAL(18,6)', bool: 'BOOLEAN', date: 'DATE', ts: 'DATETIME', text: 'TEXT', vc: (n) => 'VARCHAR(' + n + ')', json: 'JSON', t: 'TRUE', f: 'FALSE', esc: (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "''") },
    sqlite: { q: (n) => '"' + n.replace(/"/g, '""') + '"', int: 'INTEGER', big: 'INTEGER', dec: 'REAL', bool: 'INTEGER', date: 'TEXT', ts: 'TEXT', text: 'TEXT', vc: () => 'TEXT', json: 'TEXT', t: '1', f: '0', esc: (s) => s.replace(/'/g, "''") },
    sqlserver: { q: (n) => '[' + n.replace(/]/g, ']]') + ']', int: 'INT', big: 'BIGINT', dec: 'DECIMAL(18,6)', bool: 'BIT', date: 'DATE', ts: 'DATETIME2', text: 'NVARCHAR(MAX)', vc: (n) => 'NVARCHAR(' + n + ')', json: 'NVARCHAR(MAX)', t: '1', f: '0', esc: (s) => s.replace(/'/g, "''"), n: 'N' },
  };
  function colKind(values) {
    let kind = null, maxLen = 0;
    const rank = { bool: 1, int: 2, big: 3, dec: 4, date: 5, ts: 6, text: 9, json: 10 };
    for (const v of values) {
      if (v == null || v === '') continue;
      let k;
      if (typeof v === 'object') k = 'json';
      else if (typeof v === 'boolean' || /^(true|false)$/i.test(v)) k = 'bool';
      else if (typeof v === 'number' ? Number.isInteger(v) : /^-?\d{1,18}$/.test(v)) { const n = Math.abs(Number(v)); k = n > 2147483647 ? 'big' : 'int'; if (typeof v === 'string' && /^-?0\d/.test(v)) k = 'text'; }
      else if (typeof v === 'number' || /^-?(\d+\.\d*|\.\d+|\d+)([eE][-+]?\d+)?$/.test(v)) k = 'dec';
      else if (/^\d{4}-\d\d-\d\d$/.test(v)) k = 'date';
      else if (/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:?\d\d)?$/.test(v)) k = 'ts';
      else k = 'text';
      maxLen = Math.max(maxLen, String(typeof v === 'object' ? JSON.stringify(v) : v).length);
      if (!kind) kind = k;
      else if (kind !== k) {
        const nums = ['int', 'big', 'dec'];
        if (nums.includes(kind) && nums.includes(k)) kind = rank[k] > rank[kind] ? k : kind;
        else if ((kind === 'date' && k === 'ts') || (kind === 'ts' && k === 'date')) kind = 'ts';
        else if (kind === 'json' || k === 'json') kind = 'json';
        else kind = 'text';
      }
    }
    return { kind: kind || 'text', maxLen };
  }
  function toSQL(head, body, o) {
    o = o || {};
    const D = DIALECTS[o.dialect] || DIALECTS.postgres;
    const name = o.table || 'my_table';
    const qn = (n) => (o.quote === false && /^[A-Za-z_][A-Za-z0-9_]*$/.test(n) ? n : D.q(n));
    const tbl = name.split('.').map(qn).join('.');
    const cols = head.map((h, i) => Object.assign({ name: h }, colKind(body.map((r) => r[i]))));
    const out = [];
    if (o.drop) out.push(o.dialect === 'sqlserver' ? 'IF OBJECT_ID(N\'' + name.replace(/'/g, "''") + '\', N\'U\') IS NOT NULL DROP TABLE ' + tbl + ';' : 'DROP TABLE IF EXISTS ' + tbl + ';');
    const sqlType = (c) => {
      if (c.kind === 'text') { if (o.textOnly || c.maxLen > 255 || !c.maxLen) return D.text; const n = c.maxLen <= 50 ? Math.max(50, Math.ceil(c.maxLen / 10) * 10) : 255; return D.vc(n); }
      return D[c.kind] || D.text;
    };
    if (o.create !== false) {
      const lines = cols.map((c, i) => '  ' + qn(c.name) + ' ' + sqlType(c) + (o.pk === i ? ' PRIMARY KEY' : '') + (o.notNull && body.every((r) => r[i] != null && r[i] !== '') ? ' NOT NULL' : ''));
      out.push('CREATE TABLE ' + tbl + ' (\n' + lines.join(',\n') + '\n);');
    }
    const lit = (v, c) => {
      if (v == null || (v === '' && c.kind !== 'text')) return 'NULL';
      if (v === '' && o.emptyNull) return 'NULL';
      if (c.kind === 'bool') return /^true$/i.test(String(v)) ? D.t : D.f;
      if (['int', 'big', 'dec'].includes(c.kind)) return String(v);
      const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
      return (D.n && c.kind !== 'date' && c.kind !== 'ts' ? D.n : '') + "'" + D.esc(s) + "'";
    };
    const size = Math.max(1, o.batch | 0 || 100), colList = '(' + cols.map((c) => qn(c.name)).join(', ') + ')';
    const max = o.dialect === 'sqlserver' ? Math.min(size, 1000) : size;
    for (let i = 0; i < body.length; i += max) {
      const chunk = body.slice(i, i + max).map((r) => '(' + cols.map((c, j) => lit(r[j], c)).join(', ') + ')');
      out.push('INSERT INTO ' + tbl + ' ' + colList + ' VALUES\n' + chunk.join(',\n') + ';');
    }
    return { sql: out.join('\n\n') + '\n', cols };
  }

  /* ======================================================================
   * Statistics
   * ====================================================================== */
  function parseNumbers(text, o) {
    o = o || {};
    let s = String(text || '');
    if (o.thousands) s = s.replace(/(\d),(?=\d{3}(\D|$))/g, '$1');
    const parts = s.split(o.thousands ? /[\s;\t]+/ : /[\s,;\t]+/).filter(Boolean);
    const nums = [], skipped = [];
    for (let p of parts) {
      p = p.replace(/^[$€£¥₹(]+|[)%]+$/g, '');
      const n = Number(p);
      if (p !== '' && Number.isFinite(n)) nums.push(n); else skipped.push(p);
    }
    return { nums, skipped };
  }
  const sum = (a) => { let s = 0, c = 0; for (const x of a) { const y = x - c, t = s + y; c = t - s - y; s = t; } return s; };
  // Excel PERCENTILE.INC (R-7), PERCENTILE.EXC (R-6) and nearest rank. p from 0 to 100.
  function percentile(sorted, p, method) {
    const n = sorted.length; if (!n) return NaN;
    const q = p / 100;
    if (method === 'nearest') { const r = Math.max(1, Math.ceil(q * n)); return sorted[Math.min(n, r) - 1]; }
    let h;
    if (method === 'exclusive') { h = (n + 1) * q; if (h < 1 || h > n) return NaN; h -= 1; }
    else h = (n - 1) * q;
    const lo = Math.floor(h), hi = Math.ceil(h);
    return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
  }
  function percentRank(sorted, x) {
    const n = sorted.length; if (!n) return null;
    const below = sorted.filter((v) => v < x).length, equal = sorted.filter((v) => v === x).length;
    const inc = n > 1 ? (equal ? below / (n - 1) : null) : null;
    return { mid: (below + 0.5 * equal) / n * 100, below: below / n * 100, inc: inc == null ? null : inc * 100, count: { below, equal, above: n - below - equal } };
  }
  function stats(nums, o) {
    o = o || {};
    const n = nums.length; if (!n) return null;
    const a = nums.slice().sort((x, y) => x - y);
    const total = sum(a), mean = total / n;
    const sq = sum(a.map((x) => (x - mean) * (x - mean)));
    const freq = new Map(); for (const x of a) freq.set(x, (freq.get(x) || 0) + 1);
    let top = 0; for (const c of freq.values()) top = Math.max(top, c);
    const mode = top > 1 ? [...freq].filter(([, c]) => c === top).map(([v]) => v) : [];
    const m = o.method || 'inclusive';
    const q1 = percentile(a, 25, m), q3 = percentile(a, 75, m);
    const iqr = q3 - q1, lowF = q1 - 1.5 * iqr, highF = q3 + 1.5 * iqr;
    const popVar = sq / n, sampVar = n > 1 ? sq / (n - 1) : NaN;
    const sd = Math.sqrt(sampVar), psd = Math.sqrt(popVar);
    const m3 = sum(a.map((x) => Math.pow(x - mean, 3))) / n, m4 = sum(a.map((x) => Math.pow(x - mean, 4))) / n;
    const geo = a.every((x) => x > 0) ? Math.exp(sum(a.map(Math.log)) / n) : null;
    const harm = a.every((x) => x > 0) ? n / sum(a.map((x) => 1 / x)) : null;
    return {
      count: n, sum: total, mean, median: percentile(a, 50, 'inclusive'), mode, modeCount: top, min: a[0], max: a[n - 1], range: a[n - 1] - a[0],
      q1, q3, iqr, outliers: a.filter((x) => x < lowF || x > highF), fences: [lowF, highF], sampleVariance: sampVar, populationVariance: popVar, sampleSD: sd, populationSD: psd,
      sem: n > 1 ? sd / Math.sqrt(n) : NaN, cv: mean ? (sd / Math.abs(mean)) * 100 : NaN, skewness: popVar ? m3 / Math.pow(popVar, 1.5) : NaN, kurtosis: popVar ? m4 / (popVar * popVar) - 3 : NaN,
      geometricMean: geo, harmonicMean: harm, sorted: a, sumSquares: sq,
    };
  }
  // Round for display without long floating-point tails.
  function fmt(x, dp) {
    if (x == null || (typeof x === 'number' && isNaN(x))) return '—';
    if (!Number.isFinite(x)) return String(x);
    const d = dp == null ? 6 : dp;
    let s = Number(x.toFixed(d)).toString();
    if (Math.abs(x) >= 1e15 || (Math.abs(x) < 1e-6 && x !== 0)) s = x.toExponential(4);
    return s;
  }

  /* ======================================================================
   * CSV column tools
   * ====================================================================== */
  function detectType(values) {
    let n = 0, ints = 0, nums = 0, dates = 0, bools = 0;
    for (const v of values) {
      const t = String(v).trim(); if (!t) continue; n++;
      if (/^-?\d+$/.test(t)) { ints++; nums++; } else if (isNumText(t)) nums++;
      else if (/^(true|false|yes|no)$/i.test(t)) bools++;
      else if (/^\d{4}-\d\d-\d\d([T ]\d\d:\d\d(:\d\d)?)?/.test(t) || /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(t)) dates++;
    }
    if (!n) return 'empty';
    if (ints === n) return 'integer';
    if (nums === n) return 'number';
    if (bools === n) return 'yes/no';
    if (dates === n) return 'date';
    if (nums / n >= 0.9) return 'mostly numbers';
    return 'text';
  }
  function profile(head, body, o) {
    o = o || {};
    const nulls = new Set((o.nulls || ['']).map((x) => x.toLowerCase()));
    const isMissing = (v) => v == null || nulls.has(String(v).trim().toLowerCase());
    return head.map((h, i) => {
      const vals = body.map((r) => (r[i] == null ? '' : r[i]));
      const filled = vals.filter((v) => !isMissing(v));
      const counts = new Map(); for (const v of filled) counts.set(v, (counts.get(v) || 0) + 1);
      const type = detectType(filled);
      const num = filled.map((v) => Number(String(v).trim())).filter((x) => Number.isFinite(x));
      const st = (type === 'integer' || type === 'number' || type === 'mostly numbers') && num.length ? stats(num) : null;
      const lens = filled.map((v) => String(v).length);
      return {
        name: h, index: i, type, filled: filled.length, empty: vals.length - filled.length, distinct: counts.size,
        top: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3),
        min: st ? st.min : lens.length ? Math.min(...lens) : null, max: st ? st.max : lens.length ? Math.max(...lens) : null,
        mean: st ? st.mean : null, median: st ? st.median : null, sd: st ? st.sampleSD : null, numeric: !!st,
      };
    });
  }
  const titleCase = (s) => s.toLowerCase().replace(/(^|[\s\-_/(])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
  const caseFn = (m) => m === 'lower' ? (s) => s.toLowerCase() : m === 'upper' ? (s) => s.toUpperCase() : m === 'title' ? titleCase : m === 'sentence' ? (s) => { const t = s.toLowerCase(); return t.replace(/^(\s*\p{L})/u, (x) => x.toUpperCase()); } : null;
  const snake = (s) => s.trim().replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '').toLowerCase() || 'column';
  function cleanTable(head, body, o) {
    o = o || {}; const stat = { trimmed: 0, blankRows: 0, blankCols: 0, dupRows: 0, changed: 0 };
    const cf = caseFn(o.caseMode);
    const fix = (v) => {
      let x = v == null ? '' : String(v); const before = x;
      if (o.invisible) x = x.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200d\u2060\ufeff]/g, '');
      if (o.nbsp) x = x.replace(/\u00a0/g, ' ');
      if (o.newlines) x = x.replace(/\s*[\r\n]+\s*/g, ' ');
      if (o.collapse) x = x.replace(/[ \t]{2,}/g, ' ');
      if (o.trim) { const t = x.trim(); if (t !== x) stat.trimmed++; x = t; }
      if (o.quotes) x = x.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');
      if (cf && o.caseWhere !== 'header') x = cf(x);
      if (x !== before) stat.changed++;
      return x;
    };
    let h = head.map((x) => { let y = String(x); if (o.trim) y = y.trim(); if (cf && o.caseWhere !== 'values') y = cf(y); if (o.snakeHead) y = snake(y); return y; });
    if (o.snakeHead) { const seen = new Map(); h = h.map((x) => { const n = (seen.get(x) || 0) + 1; seen.set(x, n); return n > 1 ? x + '_' + n : x; }); }
    let b = body.map((r) => r.map(fix));
    if (o.blankRows) { const n = b.length; b = b.filter((r) => r.some((v) => v !== '')); stat.blankRows = n - b.length; }
    if (o.blankCols) { const keep = h.map((_, i) => b.some((r) => (r[i] || '') !== '')); stat.blankCols = keep.filter((k) => !k).length; h = h.filter((_, i) => keep[i]); b = b.map((r) => r.filter((_, i) => keep[i])); }
    if (o.dedupe) { const seen = new Set(), n = b.length; b = b.filter((r) => { const k = JSON.stringify(r); if (seen.has(k)) return false; seen.add(k); return true; }); stat.dupRows = n - b.length; }
    return { head: h, body: b, stat };
  }
  function dedupeRows(head, body, o) {
    o = o || {};
    const keys = o.cols && o.cols.length ? o.cols.map((c) => head.indexOf(c)).filter((i) => i >= 0) : head.map((_, i) => i);
    const norm = (v) => { let x = String(v == null ? '' : v); if (o.trim) x = x.trim().replace(/\s+/g, ' '); if (o.caseless) x = x.toLowerCase(); return x; };
    const keyOf = (r) => JSON.stringify(keys.map((i) => norm(r[i])));
    const groups = new Map();
    body.forEach((r, i) => { const k = keyOf(r); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
    const dupGroups = [...groups.values()].filter((g) => g.length > 1);
    let rows, h = head;
    if (o.mode === 'show') rows = body.filter((r) => groups.get(keyOf(r)).length > 1);
    else if (o.mode === 'mark') { h = head.concat(['Times seen']); rows = body.map((r) => r.concat([String(groups.get(keyOf(r)).length)])); }
    else if (o.mode === 'count') { h = keys.map((i) => head[i]).concat(['Count']); rows = [...groups.values()].map((g) => keys.map((i) => body[g[0]][i]).concat([String(g.length)])); }
    else { const keepIdx = new Set([...groups.values()].map((g) => (o.keep === 'last' ? g[g.length - 1] : g[0]))); rows = body.filter((_, i) => keepIdx.has(i)); }
    return { head: h, body: rows, groups: dupGroups.length, extra: dupGroups.reduce((a, g) => a + g.length - 1, 0) };
  }
  const NULLS = ['', 'null', 'na', 'n/a', 'nan', 'none', '-', '#n/a', 'undefined', 'nil'];
  function fillMissing(head, body, o) {
    o = o || {};
    const nulls = new Set((o.tokens != null ? String(o.tokens).split(',').map((x) => x.trim().toLowerCase()) : NULLS).concat(['']));
    const miss = (v) => v == null || nulls.has(String(v).trim().toLowerCase());
    const target = o.cols && o.cols.length ? o.cols.map((c) => head.indexOf(c)).filter((i) => i >= 0) : head.map((_, i) => i);
    const perCol = head.map((_, i) => body.filter((r) => miss(r[i])).length);
    const total = target.reduce((a, i) => a + perCol[i], 0);
    const rowsWith = body.filter((r) => target.some((i) => miss(r[i]))).length;
    let h = head, b = body.map((r) => r.slice()), filled = 0, dropped = 0;
    const a = o.action || 'report';
    if (a === 'drop-rows') { b = b.filter((r) => !target.some((i) => miss(r[i]))); dropped = body.length - b.length; }
    else if (a === 'drop-cols') { const lim = (o.pct == null ? 50 : o.pct) / 100; const keep = head.map((_, i) => !target.includes(i) || perCol[i] / Math.max(1, body.length) < lim); dropped = keep.filter((k) => !k).length; h = head.filter((_, i) => keep[i]); b = b.map((r) => r.filter((_, i) => keep[i])); }
    else if (a === 'only') b = b.filter((r) => target.some((i) => miss(r[i])));
    else if (a !== 'report') {
      for (const i of target) {
        let fillVal = null;
        if (a === 'value') fillVal = o.value == null ? '' : String(o.value);
        if (a === 'mean' || a === 'median' || a === 'mode') {
          const vals = body.map((r) => r[i]).filter((v) => !miss(v));
          if (a === 'mode') { const c = new Map(); vals.forEach((v) => c.set(v, (c.get(v) || 0) + 1)); let best = null, bn = 0; for (const [v, n] of c) if (n > bn) { best = v; bn = n; } fillVal = best; }
          else { const nums = vals.map((v) => Number(String(v).trim())).filter(Number.isFinite); if (nums.length) { const st = stats(nums); fillVal = fmt(a === 'mean' ? st.mean : st.median, o.dp == null ? 4 : o.dp); } }
          if (fillVal == null) continue;
        }
        if (a === 'previous') { let last = null; for (const r of b) { if (miss(r[i])) { if (last != null) { r[i] = last; filled++; } } else last = r[i]; } continue; }
        if (a === 'next') { let nx = null; for (let k = b.length - 1; k >= 0; k--) { const r = b[k]; if (miss(r[i])) { if (nx != null) { r[i] = nx; filled++; } } else nx = r[i]; } continue; }
        for (const r of b) if (miss(r[i])) { r[i] = fillVal; filled++; }
      }
    }
    return { head: h, body: b, perCol, total, rowsWith, filled, dropped, target };
  }
  function splitColumn(head, body, o) {
    const i = head.indexOf(o.col); if (i < 0) throw new Error('Pick the column to split.');
    let sep = o.sep == null ? ',' : o.sep; if (sep === '\\t') sep = '\t';
    const limit = Math.max(0, o.max | 0);
    const split = (v) => {
      v = String(v == null ? '' : v);
      let parts;
      if (o.mode === 'regex') { let re; try { re = new RegExp(sep); } catch (e) { throw new Error('The pattern is not valid.'); } parts = v.split(re); }
      else if (o.mode === 'space') parts = v.trim() ? v.trim().split(/\s+/) : [''];
      else parts = sep === '' ? Array.from(v) : v.split(sep);
      if (limit && parts.length > limit) parts = parts.slice(0, limit - 1).concat([parts.slice(limit - 1).join(o.mode === 'space' ? ' ' : sep)]);
      return o.trim !== false ? parts.map((p) => p.trim()) : parts;
    };
    const all = body.map((r) => split(r[i]));
    const width = Math.max(1, ...all.map((p) => p.length));
    const given = String(o.names || '').split(',').map((x) => x.trim()).filter(Boolean);
    const names = Array.from({ length: width }, (_, k) => given[k] || head[i] + ' ' + (k + 1));
    const keep = o.keep;
    const h = head.slice(0, i + (keep ? 1 : 0)).concat(names, head.slice(i + 1));
    const b = body.map((r, k) => { const p = all[k].concat(Array(width - all[k].length).fill('')); return r.slice(0, i + (keep ? 1 : 0)).concat(p, r.slice(i + 1)); });
    return { head: h, body: b, width };
  }
  function mergeColumns(head, body, o) {
    const idx = (o.cols || []).map((c) => head.indexOf(c)).filter((i) => i >= 0);
    if (idx.length < 2) throw new Error('Tick two or more columns to join.');
    let sep = o.sep == null ? ' ' : o.sep; if (sep === '\\t') sep = '\t'; else sep = sep.replace(/\\n/g, '\n');
    const name = o.name || idx.map((i) => head[i]).join(' ');
    const join = (r) => idx.map((i) => (r[i] == null ? '' : String(r[i]))).filter((v) => !o.skipEmpty || v.trim() !== '').join(sep);
    const drop = new Set(o.keep ? [] : idx);
    const pos = o.where === 'first' ? Math.min(...idx) : head.length;
    const build = (row, val) => { const out = []; row.forEach((v, i) => { if (i === pos) out.push(val); if (!drop.has(i)) out.push(v); }); if (pos >= row.length) out.push(val); return out; };
    return { head: build(head, name), body: body.map((r) => build(r, join(r))) };
  }
  const OPS = {
    contains: (a, b) => a.toLowerCase().includes(b.toLowerCase()), 'not-contains': (a, b) => !a.toLowerCase().includes(b.toLowerCase()),
    equals: (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase(), 'not-equals': (a, b) => a.trim().toLowerCase() !== b.trim().toLowerCase(),
    'starts': (a, b) => a.toLowerCase().startsWith(b.toLowerCase()), 'ends': (a, b) => a.toLowerCase().endsWith(b.toLowerCase()),
    gt: (a, b) => cmpVal(a, b) > 0, gte: (a, b) => cmpVal(a, b) >= 0, lt: (a, b) => cmpVal(a, b) < 0, lte: (a, b) => cmpVal(a, b) <= 0,
    empty: (a) => a.trim() === '', 'not-empty': (a) => a.trim() !== '',
    regex: (a, b, re) => re.test(a),
  };
  const asNum = (v) => { const t = String(v).trim().replace(/^[$€£¥₹]/, '').replace(/,(?=\d{3}\b)/g, ''); return t !== '' && isNumText(t) ? Number(t) : null; };
  function cmpVal(a, b) { const x = asNum(a), y = asNum(b); if (x != null && y != null) return x - y; return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' }); }
  function sortFilter(head, body, o) {
    o = o || {};
    const conds = (o.filters || []).filter((f) => f && f.col && head.includes(f.col) && f.op).map((f) => {
      let re = null; if (f.op === 'regex') { try { re = new RegExp(f.value || '', 'i'); } catch (e) { throw new Error('The pattern "' + f.value + '" is not valid.'); } }
      return { i: head.indexOf(f.col), fn: OPS[f.op], v: String(f.value == null ? '' : f.value), re };
    });
    let b = body;
    if (conds.length) b = b.filter((r) => { const res = conds.map((c) => c.fn(String(r[c.i] == null ? '' : r[c.i]), c.v, c.re)); return o.any ? res.some(Boolean) : res.every(Boolean); });
    if (o.search) { const q = o.search.toLowerCase(); b = b.filter((r) => r.some((v) => String(v).toLowerCase().includes(q))); }
    const sorts = (o.sorts || []).filter((s) => s && s.col && head.includes(s.col)).map((s) => ({ i: head.indexOf(s.col), d: s.desc ? -1 : 1 }));
    if (sorts.length) b = b.map((r, k) => [r, k]).sort((x, y) => { for (const s of sorts) { const ax = x[0][s.i] == null ? '' : x[0][s.i], ay = y[0][s.i] == null ? '' : y[0][s.i]; if (ax === '' && ay !== '') return 1; if (ay === '' && ax !== '') return -1; const c = cmpVal(ax, ay); if (c) return c * s.d; } return x[1] - y[1]; }).map((x) => x[0]);
    return { head, body: b };
  }
  function validateCSV(text, o) {
    o = o || {};
    const s = String(text || ''), issues = [], info = [];
    if (!s.trim()) return { issues: [{ text: 'The file is empty.' }], info, rows: 0 };
    const p = parseCSV(s, { delim: o.delim });
    info.push('Delimiter: ' + delimName(p.delim) + (o.delim && o.delim !== 'auto' ? '' : ' (detected)'));
    if (p.bom) info.push('Starts with a byte order mark (BOM). Excel likes it; some tools show it as odd characters.');
    const crlf = (s.match(/\r\n/g) || []).length, lf = (s.match(/(^|[^\r])\n/g) || []).length, cr = (s.match(/\r(?!\n)/g) || []).length;
    if ([crlf, lf, cr].filter(Boolean).length > 1) issues.push({ text: 'Line endings are mixed (' + [crlf && crlf + ' Windows', lf && lf + ' Unix', cr && cr + ' old Mac'].filter(Boolean).join(', ') + '). Use CSV Formatter to make them the same.' });
    else info.push('Line endings: ' + (crlf ? 'Windows (CRLF)' : cr ? 'old Mac (CR)' : 'Unix (LF)'));
    if (s.includes('\ufffd')) issues.push({ text: 'Contains � characters: the file was probably saved in another encoding, and some letters were lost.' });
    p.issues.forEach((x) => issues.push({ line: x.line, text: x.text }));
    // where each row starts, for line numbers
    const rows = p.rows; let line = 1; const starts = [];
    { let q = false; starts.push(1); for (let k = 0; k < s.length; k++) { const c = s[k]; if (c === '"') q = !q; else if (!q && (c === '\n' || (c === '\r' && s[k + 1] !== '\n'))) { line++; starts.push(line); } } }
    const head = rows[0] || [];
    if (o.header !== false) {
      const seen = new Map(); head.forEach((h, i) => { const k = h.trim().toLowerCase(); if (!k) issues.push({ line: 1, text: 'Column ' + (i + 1) + ' has no name in the header.' }); else if (seen.has(k)) issues.push({ line: 1, text: 'The column name "' + h + '" is used twice (columns ' + (seen.get(k) + 1) + ' and ' + (i + 1) + ').' }); else seen.set(k, i); });
      if (head.some((h) => h !== h.trim())) issues.push({ line: 1, text: 'Some column names have spaces at the start or end.' });
    }
    const width = head.length;
    let bad = 0, blank = 0, trailing = 0;
    rows.forEach((r, k) => {
      const ln = starts[k] || k + 1;
      if (r.length === 1 && r[0] === '') { blank++; if (blank <= 20) issues.push({ line: ln, text: 'Line ' + ln + ' is empty.' }); return; }
      if (r.length !== width) {
        if (r.length === width + 1 && r[r.length - 1] === '') trailing++;
        bad++; if (bad <= 200) issues.push({ line: ln, text: 'Line ' + ln + ' has ' + r.length + ' values, but the header has ' + width + '.' });
      }
    });
    if (bad > 200) issues.push({ text: '…and ' + (bad - 200) + ' more rows with the wrong number of values.' });
    if (blank > 20) issues.push({ text: '…and ' + (blank - 20) + ' more empty lines.' });
    if (trailing) info.push(trailing + ' rows end with an extra delimiter.');
    info.push(rows.length + ' rows, ' + width + ' columns' + (o.header !== false ? ' (first row is the header)' : ''));
    return { issues, info, rows: rows.length, cols: width, delim: p.delim };
  }

  /* ======================================================================
   * Made-up test data
   * ====================================================================== */
  const FIRST = 'Olivia Liam Emma Noah Ava Oliver Sophia Elijah Mia Lucas Amara Mateo Isla Arjun Chloe Kenji Zara Diego Leila Omar Hannah Ethan Priya Sven Yuki Aisha Leo Nora Felix Ines Tariq Maya Jonas Rosa Kofi Lena Hugo Sara Ravi Grace Mei Daniel Fatima Lucia Ben Ana Sami Clara Ivan Noor'.split(' ');
  const LAST = 'Smith Garcia Chen Patel Johnson Nguyen Müller Rossi Silva Kim Okafor Brown Martin Singh Lopez Dubois Tanaka Novak Wilson Ahmed Costa Jensen Ivanova Murphy Khan Moreau Schmidt Haddad Park Reyes Walker Ali Fischer Santos Clarke Yamamoto Russo Hughes Kowalski Mensah'.split(' ');
  const CITIES = [['Toronto', 'Canada'], ['Vancouver', 'Canada'], ['Montreal', 'Canada'], ['New York', 'United States'], ['Chicago', 'United States'], ['Austin', 'United States'], ['London', 'United Kingdom'], ['Manchester', 'United Kingdom'], ['Dublin', 'Ireland'], ['Paris', 'France'], ['Lyon', 'France'], ['Berlin', 'Germany'], ['Munich', 'Germany'], ['Madrid', 'Spain'], ['Lisbon', 'Portugal'], ['Rome', 'Italy'], ['Amsterdam', 'Netherlands'], ['Stockholm', 'Sweden'], ['Warsaw', 'Poland'], ['Mumbai', 'India'], ['Bengaluru', 'India'], ['Tokyo', 'Japan'], ['Seoul', 'South Korea'], ['Singapore', 'Singapore'], ['Sydney', 'Australia'], ['Auckland', 'New Zealand'], ['Nairobi', 'Kenya'], ['Lagos', 'Nigeria'], ['Cape Town', 'South Africa'], ['São Paulo', 'Brazil'], ['Mexico City', 'Mexico'], ['Buenos Aires', 'Argentina']];
  const STREETS = 'Maple Oak Pine Cedar Elm Willow Birch Lake Hill River Park Main King Queen Church Mill Station Spring Bay Garden'.split(' ');
  const STREET_KIND = 'Street Avenue Road Lane Drive Way Court Place'.split(' ');
  const CO_A = 'Blue North Bright Silver Green Rapid Clear Summit Harbor Pine Cedar Nova Atlas Orbit Maple Iron Swift Golden Prairie Lumen'.split(' ');
  const CO_B = 'Labs Works Systems Studio Foods Logistics Health Design Analytics Supply Media Energy Robotics Partners Retail Ventures'.split(' ');
  const CO_C = ['Inc.', 'Ltd.', 'LLC', 'Co.', 'Group', ''];
  const JOBS = 'Engineer Designer Analyst Manager Accountant Nurse Teacher Developer Consultant Technician Writer Planner Coordinator Scientist Pharmacist Architect Chef Librarian'.split(' ');
  const DEPTS = 'Sales Marketing Engineering Finance Support Operations Legal Design Research HR'.split(' ');
  const PRODUCTS = 'Desk Lamp|Water Bottle|Notebook|Backpack|Headphones|Coffee Mug|Phone Case|Running Shoes|Yoga Mat|Keyboard|Monitor Stand|Plant Pot|Tea Kettle|Sunglasses|Wall Clock|Throw Pillow|Bike Light|Travel Adapter'.split('|');
  const COLORS = 'red orange yellow green teal blue indigo violet pink brown gray black white'.split(' ');
  const LOREM = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur'.split(' ');
  const STATUSES = ['active', 'pending', 'inactive', 'cancelled', 'complete'];
  // Small fast generator so a seed gives the same data every time.
  function rng(seed) {
    if (seed == null || seed === '') { return () => { const u = new Uint32Array(1); (typeof crypto !== 'undefined' ? crypto : { getRandomValues: (a) => { a[0] = Math.random() * 4294967296; return a; } }).getRandomValues(u); return u[0] / 4294967296; }; }
    let h = 1779033703 ^ String(seed).length; for (const c of String(seed)) { h = Math.imul(h ^ c.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = h >>> 0;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const MOCK_TYPES = [
    ['id', 'Row number (1, 2, 3…)'], ['uuid', 'UUID'], ['firstName', 'First name'], ['lastName', 'Last name'], ['fullName', 'Full name'], ['email', 'Email (example.com)'], ['username', 'Username'],
    ['phone', 'Phone (555 numbers)'], ['company', 'Company'], ['job', 'Job title'], ['department', 'Department'], ['street', 'Street address'], ['city', 'City'], ['country', 'Country'], ['postcode', 'Postal code'],
    ['int', 'Whole number (min to max)'], ['decimal', 'Decimal number (min to max)'], ['price', 'Price'], ['bool', 'True or false'], ['date', 'Date (past 3 years)'], ['datetime', 'Date and time'], ['time', 'Time'],
    ['product', 'Product'], ['color', 'Colour'], ['status', 'Status'], ['word', 'Word'], ['sentence', 'Sentence'], ['paragraph', 'Paragraph'], ['url', 'Website (example.com)'], ['ip', 'IP address (test range)'], ['hex', 'Hex colour'], ['list', 'One of your values'],
  ];
  function mockRows(fields, o) {
    o = o || {};
    const r = rng(o.seed), n = Math.max(0, Math.min(100000, o.rows | 0));
    const pick = (a) => a[Math.floor(r() * a.length)];
    const int = (a, b) => Math.floor(a + r() * (b - a + 1));
    const pad = (x, k) => String(x).padStart(k || 2, '0');
    const now = o.now || Date.now();
    const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
    const rows = [];
    for (let k = 0; k < n; k++) {
      const person = { first: pick(FIRST), last: pick(LAST) }; const place = pick(CITIES);
      const row = fields.map((f) => {
        const lo = f.min === '' || f.min == null ? null : Number(f.min), hi = f.max === '' || f.max == null ? null : Number(f.max);
        if (f.blank && r() * 100 < f.blank) return null;
        switch (f.type) {
          case 'id': return k + 1 + (lo != null && Number.isFinite(lo) ? lo - 1 : 0);
          case 'uuid': { const b = Array.from({ length: 16 }, () => int(0, 255)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; const x = b.map((v) => pad(v.toString(16))).join(''); return x.slice(0, 8) + '-' + x.slice(8, 12) + '-' + x.slice(12, 16) + '-' + x.slice(16, 20) + '-' + x.slice(20); }
          case 'firstName': return person.first;
          case 'lastName': return person.last;
          case 'fullName': return person.first + ' ' + person.last;
          case 'email': return slug(person.first) + '.' + slug(person.last) + (r() < 0.4 ? int(1, 99) : '') + '@example.' + pick(['com', 'org', 'net']);
          case 'username': return slug(person.first) + pick(['', '_', '.']) + slug(person.last).slice(0, int(1, 4)) + int(1, 999);
          case 'phone': return '+1 ' + pick(['416', '212', '312', '604', '415', '206']) + '-555-01' + pad(int(0, 99));
          case 'company': return (pick(CO_A) + ' ' + pick(CO_B) + ' ' + pick(CO_C)).trim();
          case 'job': return pick(['', 'Senior ', 'Junior ', 'Lead ']) + pick(JOBS);
          case 'department': return pick(DEPTS);
          case 'street': return int(1, 999) + ' ' + pick(STREETS) + ' ' + pick(STREET_KIND);
          case 'city': return place[0];
          case 'country': return place[1];
          case 'postcode': return pad(int(1000, 99999), 5);
          case 'int': return int(lo == null ? 0 : lo, hi == null ? 100 : hi);
          case 'decimal': { const a = lo == null ? 0 : lo, b = hi == null ? 100 : hi; return Number((a + r() * (b - a)).toFixed(f.dp == null ? 2 : f.dp)); }
          case 'price': { const a = lo == null ? 1 : lo, b = hi == null ? 200 : hi; return Number((Math.floor(a + r() * (b - a)) + pick([0.99, 0.49, 0, 0.95, 0.5])).toFixed(2)); }
          case 'bool': return r() < 0.5;
          case 'date': { const d = new Date(now - r() * 3 * 365 * 864e5); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
          case 'datetime': return new Date(Math.floor((now - r() * 365 * 864e5) / 1000) * 1000).toISOString().replace('.000', '');
          case 'time': return pad(int(0, 23)) + ':' + pad(int(0, 59)) + ':' + pad(int(0, 59));
          case 'product': return pick(PRODUCTS);
          case 'color': return pick(COLORS);
          case 'status': return pick(STATUSES);
          case 'word': return pick(LOREM);
          case 'sentence': { const w = Array.from({ length: int(5, 12) }, () => pick(LOREM)).join(' '); return w[0].toUpperCase() + w.slice(1) + '.'; }
          case 'paragraph': return Array.from({ length: int(3, 5) }, () => { const w = Array.from({ length: int(6, 12) }, () => pick(LOREM)).join(' '); return w[0].toUpperCase() + w.slice(1) + '.'; }).join(' ');
          case 'url': return 'https://' + pick(['www.', '']) + slug(pick(CO_A) + pick(CO_B)) + '.example.com/' + pick(['', 'about', 'shop', 'blog', 'contact']);
          case 'ip': return pick(['192.0.2.', '198.51.100.', '203.0.113.']) + int(1, 254);
          case 'hex': return '#' + Array.from({ length: 3 }, () => pad(int(0, 255).toString(16))).join('');
          case 'list': { const opts = String(f.values || '').split(',').map((x) => x.trim()).filter(Boolean); return opts.length ? pick(opts) : ''; }
          default: return '';
        }
      });
      rows.push(row);
    }
    return rows;
  }
  function mockOutput(fields, rows, o) {
    const head = fields.map((f) => f.name || f.type);
    const fmtType = o.format || 'json';
    if (fmtType === 'csv' || fmtType === 'tsv') return toCSV([head].concat(rows.map((r) => r.map((v) => (v == null ? '' : v)))), { delim: fmtType === 'tsv' ? '\t' : o.delim || ',', eol: o.eol });
    if (fmtType === 'sql') return toSQL(head, rows, { dialect: o.dialect, table: o.table || 'test_data', drop: false }).sql;
    const objs = rows.map((r) => { const ob = {}; head.forEach((h, i) => setKey(ob, h, r[i])); return ob; });
    if (fmtType === 'ndjson') return objs.map((x) => JSON.stringify(x)).join('\n') + '\n';
    return JSON.stringify(objs, null, 2) + '\n';
  }

  PW.dataCore = {
    setKey, isObj, typeOf, detectDelim, delimName, parseCSV, toCSV, table, typed, csvToJSON, recordsOf, jsonToRows, parseJSON, parseJSONStrict, keepNumbers, restoreNumbers, stringify, sortKeys, flatten, unflatten, escapeJSON, unescapeJSON,
    diffJSON, jsonPath, makeSchema, validateSchema, toTypeScript, toSQL, DIALECTS, parseNumbers, percentile, percentRank, stats, fmt, detectType, profile, cleanTable, dedupeRows, fillMissing, NULLS, splitColumn, mergeColumns,
    sortFilter, OPS, cmpVal, validateCSV, MOCK_TYPES, mockRows, mockOutput, rng, isNumText,
  };
})(window.PW);
