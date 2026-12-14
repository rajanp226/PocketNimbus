/* Developer kit: screens for the Developer tools. Logic lives in tools/_dev-core.js.
 * Text tools reuse the Text kit's screen (tools/_text-kit.js); form tools use a small screen of their own.
 * Everything runs in the browser on this device. Nothing is loaded from other sites. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_dev-core.js', TEXT = 'tools/_text-kit.js', API = 'tools/_api-kit.js', YAML = 'vendor/js-yaml/js-yaml.min.js';
  const h = (...x) => PW.h(...x);
  let C = PW.devCore;
  function init() {
    C = PW.devCore;
    FORM_TOOLS['gitignore-generator'].fields[0].options = Object.keys(C.GITIGNORE);
    FORM_TOOLS['conventional-commit'].fields[0].options = C.COMMIT_TYPES.map(([t, d]) => [t, t + ': ' + d]);
  }
  const store = {
    get(k, d) { try { const v = localStorage.getItem('pw:dev:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('pw:dev:' + k, JSON.stringify(v)); } catch (e) { /* full or private mode */ } },
  };
  const btn = (icon, label, fn, primary) => { const b = h('button', { type: 'button', class: 'btn' + (primary ? ' btn-primary' : '') }, PW.icon(icon, 16), label); b.addEventListener('click', fn); return b; };
  const save = (text, name, type) => PW.download(new Blob([text], { type: (type || 'text/plain') + ';charset=utf-8' }), name);
  const copyB = (get, label, primary) => btn('copy', label || 'Copy', () => { const t = get(); if (t) PW.copyText(t); else PW.toast('Nothing to copy yet', 'error'); }, primary !== false);
  function textOut(out, text, o) {
    o = o || {};
    out.appendChild(h('div', { class: 'tk-out' + (o.mono !== false ? ' mono' : '') }, text || h('span', { class: 'tk-meta' }, o.empty || 'Nothing yet.')));
    const acts = h('div', { class: 'tk-actions' }, copyB(() => text, o.copyLabel));
    if (o.file) acts.appendChild(btn('download', 'Download', () => save(text, o.file, o.type)));
    out.appendChild(acts);
  }
  const meta = (out, s) => out.appendChild(h('p', { class: 'tk-meta' }, s));
  const errOut = (out, s) => out.appendChild(h('p', { class: 'tk-err' }, s));
  const tiles = (out, list) => out.appendChild(h('div', { class: 'tk-tiles' }, ...list.map(([l, v]) => h('div', { class: 'tk-tile' }, h('span', null, l), h('b', { style: String(v).length > 14 ? 'font-size:15px;word-break:break-all' : '' }, String(v))))));
  function table(out, head, rows, cls) {
    out.appendChild(h('div', { class: 'tk-tbl-wrap' }, h('table', { class: 'tk-tbl' }, head ? h('thead', null, h('tr', null, ...head.map((x) => h('th', null, x)))) : null,
      h('tbody', null, ...rows.map((r) => h('tr', null, ...r.map((c, i) => h('td', { class: (cls && cls[i]) || '' }, c == null ? '' : c))))))));
  }
  const kv = (out, rows) => table(out, null, rows.filter((r) => r[1] !== '' && r[1] != null).map(([k, v]) => [k, String(v)]), ['', 'c w']);
  const tryOut = (out, fn) => { try { return fn(); } catch (e) { errOut(out, e.message); return null; } };
  const fmtDate = (d) => d.toLocaleString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  function css() {
    if (document.getElementById('dv-css')) return;
    document.head.appendChild(h('style', { id: 'dv-css' }, `
    .dv .tk-lab { display: block; font-size: 12.5px; color: var(--muted); margin: 10px 0 4px; }
    .dv .tk-out { white-space: pre-wrap; word-break: break-word; background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; margin: 10px 0 0; font-size: 15px; line-height: 1.45; min-height: 44px; max-height: 60vh; overflow: auto; }
    .dv .mono, .tk-out.mono, .dv-in { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-variant-ligatures: none; font-size: 14px; }
    .dv .tk-meta { color: var(--muted); font-size: 12.5px; margin: 8px 0 0; } .dv .tk-err { color: #b3261e; font-size: 13.5px; margin: 8px 0 0; }
    .dv .tk-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .dv .tk-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 8px; margin-top: 12px; }
    .dv .tk-tile { border: 1px solid var(--line); border-radius: 12px; padding: 8px 10px; background: #fff; } .dv .tk-tile span { display: block; font-size: 12px; color: var(--muted); } .dv .tk-tile b { font-size: 20px; }
    .dv .tk-tbl-wrap { overflow: auto; max-height: 60vh; margin-top: 8px; border: 1px solid var(--line); border-radius: 12px; background: #fff; }
    .dv .tk-tbl { border-collapse: collapse; width: 100%; font-size: 13.5px; } .dv .tk-tbl th, .dv .tk-tbl td { text-align: left; padding: 6px 10px; border-bottom: 1px solid var(--line); vertical-align: top; }
    .dv .tk-tbl th { position: sticky; top: 0; background: #fafaf7; font-size: 12.5px; } .dv .tk-tbl td.c { font-family: ui-monospace, Menlo, Consolas, monospace; } .dv .tk-tbl td.w { word-break: break-all; } .dv .tk-tbl td.n { text-align: right; font-variant-numeric: tabular-nums; }
    .dv .tk-field { margin: 8px 0; } .dv .tk-field .input, .dv .tk-opts select, .dv .tk-opts input[type=text] { font-size: 16px; width: 100%; }
    .dv .tk-opts label, .dv label.dv-chk { display: flex; gap: 8px; align-items: center; margin: 6px 0; }
    .dv-grid { display: grid; gap: 4px 10px; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
    .dv-hl { white-space: pre-wrap; word-break: break-word; background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; margin-top: 10px; font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 14px; max-height: 50vh; overflow: auto; }
    .dv-hl mark { background: #fff1a8; border-radius: 2px; box-shadow: 0 0 0 1px #e6c200 inset; } .dv-hl mark.alt { background: #cde8ff; box-shadow: 0 0 0 1px #6aaee8 inset; }
    .dv-frame { width: 100%; height: 360px; border: 1px solid var(--line); border-radius: 12px; background: #fff; margin-top: 10px; }
    .dv-con { background: #1e1e1e; color: #eee; border-radius: 12px; padding: 8px 12px; margin-top: 10px; font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 13px; max-height: 40vh; overflow: auto; white-space: pre-wrap; word-break: break-word; min-height: 40px; }
    .dv-con .e { color: #ff8a80; } .dv-con .w { color: #ffd180; } .dv-con .i { color: #9e9e9e; }
    .dv-in { width: 100%; min-height: 140px; resize: vertical; }
    .dv-key { font-size: 44px; font-weight: 700; text-align: center; padding: 12px; border: 1px solid var(--line); border-radius: 14px; background: #fff; margin-top: 10px; font-family: ui-monospace, Menlo, Consolas, monospace; }
    .dv-pills { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; } .dv-pills span { border: 1px solid var(--line); border-radius: 999px; padding: 2px 10px; font-size: 13px; background: #fff; } .dv-pills span.on { background: #1a73e8; color: #fff; border-color: #1a73e8; }
    `));
  }

  /* ---------- the form screen (tools with no single text box) ---------- */
  function mountForm(root, id, spec) {
    css();
    const opts = Object.assign({}, spec.defaults || {}, store.get(id + ':o', {}));
    let out, timer = 0; const api = { opts, root };
    const render = () => { clearTimeout(timer); store.set(id + ':o', spec.noSave ? {} : opts); PW.clear(out); try { spec.render(opts, out, api); } catch (e) { errOut(out, 'Something went wrong: ' + e.message); } };
    const soon = () => { clearTimeout(timer); timer = setTimeout(render, 120); };
    api.render = render; api.soon = soon;
    const control = (c) => {
      if (c.type === 'check') { const el = h('input', { type: 'checkbox' }); el.checked = !!opts[c.key]; el.addEventListener('change', () => { opts[c.key] = el.checked; render(); }); return h('label', { class: 'dv-chk' }, el, c.label); }
      if (c.type === 'checks') {
        const cur = new Set(opts[c.key] || []);
        return h('div', { class: 'tk-field' }, h('span', { class: 'tk-lab' }, c.label), h('div', { class: 'dv-grid' }, ...c.options.map((o) => { const el = h('input', { type: 'checkbox' }); el.checked = cur.has(o); el.addEventListener('change', () => { if (el.checked) cur.add(o); else cur.delete(o); opts[c.key] = c.options.filter((x) => cur.has(x)); render(); }); return h('label', { class: 'dv-chk' }, el, o); })));
      }
      if (c.type === 'select') {
        const el = h('select', { class: 'input', 'aria-label': c.label }, ...c.options.map(([v, l], i) => h('option', { value: String(i) }, l)));
        el.value = String(Math.max(0, c.options.findIndex(([v]) => v === opts[c.key])));
        el.addEventListener('change', () => { opts[c.key] = c.options[+el.value][0]; render(); });
        return h('div', { class: 'tk-field' }, h('span', { class: 'tk-lab' }, c.label), el);
      }
      const el = c.type === 'area' ? h('textarea', { class: 'input dv-in', 'aria-label': c.label, placeholder: c.placeholder || '', spellcheck: 'false', autocapitalize: 'off', rows: c.rows || 4, style: c.rows ? 'min-height:' + (c.rows * 22) + 'px' : '' })
        : h('input', { type: c.type === 'number' ? 'number' : 'text', inputmode: c.inputmode || null, class: 'input' + (c.mono ? ' mono' : ''), 'aria-label': c.label, placeholder: c.placeholder || '', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', min: c.min, max: c.max });
      el.value = opts[c.key] == null ? '' : opts[c.key];
      el.addEventListener('input', () => { opts[c.key] = c.type === 'number' ? Number(el.value) : el.value; soon(); });
      return h('div', { class: 'tk-field' }, h('span', { class: 'tk-lab' }, c.label), el);
    };
    api.control = control;
    PW.shell(root, { start: true, stage: false, mode: 'file', onReady(s) {
      out = h('div', { class: 'tk-result', 'aria-live': 'polite' });
      const card = h('div', { class: 'out-card dv' }, ...(spec.fields || []).map(control), out);
      s.main.appendChild(card);
      const panel = h('div', { class: 'tk-opts dv' }, ...(spec.controls || []).map(control));
      if (spec.note) panel.appendChild(h('p', { class: 'tk-meta' }, spec.note));
      s.panelBody.appendChild(panel);
      if (spec.setup) spec.setup(api, card);
      render();
    } });
    return { out: () => out, text: () => out.textContent, api };
  }

  /* ---------- text tool helpers ---------- */
  const DIR = [['enc', 'Encode'], ['dec', 'Decode']];
  const SEPS = [[' ', 'Spaces'], ['', 'Nothing'], [',', 'Commas'], ['\n', 'New lines']];
  const codec = (def, enc, dec, extra) => Object.assign({
    mono: true, defaults: Object.assign({ dir: def }, (extra && extra.defaults) || {}),
    mainControls: [{ type: 'select', key: 'dir', label: 'Direction', options: DIR }].concat((extra && extra.main) || []),
    render(t, o, out) {
      const r = tryOut(out, () => o.dir === 'dec' ? dec(t, o) : enc(t, o));
      if (r == null) return;
      textOut(out, r, { empty: 'Type or paste above.' });
      if (t) meta(out, PW.formatBytes(C.utf8(t).length) + ' in → ' + PW.formatBytes(C.utf8(r).length) + ' out');
    },
  }, extra || {});

  const LANG_OPTS = () => (PW.apiKit ? PW.apiKit.LANGS.map(([v, l]) => [v, l]) : []);
  const HTTP_SAMPLE = 'POST https://api.example.com/v1/users?team=design\nContent-Type: application/json\nAuthorization: Bearer YOUR_TOKEN\n\n{\n  "name": "Sam Lee",\n  "email": "sam@example.com"\n}';
  const reqFromMessage = (t) => {
    const m = C.parseHttpMessage(t), K = PW.apiKit;
    const ct = (m.headers.find((x) => /^content-type$/i.test(x[0])) || [])[1] || '';
    const r = K.newRequest({ method: m.method, url: m.url, headers: m.headers.map(([key, value]) => ({ key, value, enabled: true })) });
    r.params = K.splitUrl(m.url).params;
    if (m.body) { r.body.mode = 'raw'; r.body.raw = m.body; r.body.lang = /json/i.test(ct) ? 'json' : /xml/i.test(ct) ? 'xml' : 'text'; }
    return r;
  };
  const codeFrom = (req, lang) => PW.apiKit.code(lang, PW.apiKit.prepare(req, [], { parents: [] }));
  const generator = (lang) => ({
    sample: HTTP_SAMPLE, mono: true, inputLabel: 'Request (method and address, then headers, a blank line and the body)', defaults: { lang },
    mainControls: [{ type: 'select', key: 'lang', label: 'Make code for', options: LANG_OPTS() }],
    note: 'Write the request like an .http file: the first line is the method and address, then one header per line, then a blank line and the body. Nothing is sent. To send it, use the API Tester.',
    render(t, o, out) { const r = tryOut(out, () => codeFrom(reqFromMessage(t), o.lang)); if (r != null) textOut(out, r); },
  });

  const highlight = (text, ms) => {
    const d = h('div', { class: 'dv-hl' }); let last = 0;
    ms.forEach((m, i) => { if (m.index > last) d.appendChild(document.createTextNode(text.slice(last, m.index))); d.appendChild(h('mark', { class: i % 2 ? 'alt' : '', title: 'Match ' + (i + 1) + ' at ' + m.index }, m.text || '​')); last = Math.max(last, m.end); });
    d.appendChild(document.createTextNode(text.slice(last)));
    return d;
  };
  const FLAG_OPTS = [{ type: 'check', key: 'g', label: 'g: find all matches' }, { type: 'check', key: 'i', label: 'i: ignore capitals' }, { type: 'check', key: 'm', label: 'm: ^ and $ match each line' }, { type: 'check', key: 's', label: 's: . matches new lines too' }, { type: 'check', key: 'u', label: 'u: Unicode (needed for \\p{…})' }];
  const flagsOf = (o) => ['g', 'i', 'm', 's', 'u'].filter((f) => o[f]).join('');
  const reOf = (o) => C.makeRegex(o.pattern || '', flagsOf(o));
  const goTool = (id) => { location.hash = '#/t/' + id; };

  const ipLines = (out, c) => kv(out, [['Address', c.ip], ['Network', c.network + '/' + c.prefix], ['Subnet mask', c.mask], ['Wildcard mask', c.wildcard], ['Broadcast', c.prefix >= 31 ? 'none (/' + c.prefix + ')' : c.broadcast], ['First usable', c.first], ['Last usable', c.last], ['Usable hosts', c.hosts.toLocaleString('en-US')], ['Total addresses', c.size.toLocaleString('en-US')], ['Class', c.cls], ['Type', c.kind], ['Address in binary', c.binIp], ['Mask in binary', c.binMask]]);

  /* ---------- tool definitions ---------- */
  const TEXT_TOOLS = {
    'url-encoder': codec('enc', (t, o) => C.urlEncode(t, o.mode), (t, o) => C.urlDecode(t, o.plus), { sample: 'https://example.com/search?q=café & crème&page=2', defaults: { mode: 'component', plus: true }, controls: [{ type: 'select', key: 'mode', label: 'Encode', options: [['component', 'Everything except letters and - _ . ! ~ * \' ( ) (for one value)'], ['uri', 'A whole address (keeps : / ? & =)'], ['form', 'Form style (spaces become +)'], ['all', 'Every byte as %XX']] }, { type: 'check', key: 'plus', label: 'When decoding, read + as a space' }], note: 'Encode one query value with the first option. Use “a whole address” to fix spaces and accents in a full link.' }),
    'url-decoder': null, 'html-entities-encoder': codec('enc', (t, o) => C.htmlEncode(t, o.mode), (t) => C.htmlDecode(t), { sample: '<p class="note">Café & crème — 5 < 6 © 2026</p>', defaults: { mode: 'named' }, controls: [{ type: 'select', key: 'mode', label: 'Encode', options: [['basic', 'Only & < > " \''], ['named', 'Also accents and symbols, by name where there is one'], ['numeric', 'Also accents and symbols, as &#x…; numbers'], ['all', 'Every character as &#…;']] }], note: 'Encoding makes text safe to show inside HTML. Decoding turns &amp;, &eacute;, &#233; and the like back into characters.' }),
    'html-decoder': null,
    'hex-encoder': codec('enc', (t, o) => C.hexEncode(t, o.sep, o.prefix ? '0x' : ''), (t) => C.hexDecode(t), { sample: 'Hello, café!', defaults: { sep: ' ', prefix: false }, controls: [{ type: 'select', key: 'sep', label: 'Between bytes', options: SEPS }, { type: 'check', key: 'prefix', label: 'Add 0x before each byte' }], note: 'Text is turned into UTF-8 bytes first, so é becomes two bytes (C3 A9). Decoding accepts spaces, commas, 0x and \\x.' }),
    'hex-decoder': null,
    'binary-converter': codec('enc', (t, o) => C.binEncode(t, o.sep), (t) => C.binDecode(t), { sample: 'Hi!', defaults: { sep: ' ' }, controls: [{ type: 'select', key: 'sep', label: 'Between bytes', options: SEPS }], note: 'Each byte becomes 8 bits. Text is UTF-8, so accents and emoji take more than one byte.' }),
    'ascii-converter': codec('enc', (t, o) => C.asciiEncode(t, o.sep), (t) => C.asciiDecode(t), { sample: 'Hello', defaults: { sep: ' ' }, controls: [{ type: 'select', key: 'sep', label: 'Between codes', options: SEPS.filter((x) => x[0] !== '') }], note: 'Shows each character’s code as a decimal number (A is 65). Characters past 127 are not ASCII; their Unicode number is shown.', render(t, o, out) { const r = tryOut(out, () => o.dir === 'dec' ? C.asciiDecode(t) : C.asciiEncode(t, o.sep)); if (r == null) return; textOut(out, r); const non = Array.from(o.dir === 'dec' ? r : t).filter((c) => c.codePointAt(0) > 127); if (non.length) meta(out, non.length + ' character' + (non.length === 1 ? ' is' : 's are') + ' not ASCII: ' + [...new Set(non)].slice(0, 10).join(' ')); } }),
    'octal-converter': codec('enc', (t, o) => C.octEncode(t, o.sep), (t) => C.octDecode(t), { sample: 'Hi!', defaults: { sep: ' ' }, controls: [{ type: 'select', key: 'sep', label: 'Between bytes', options: SEPS }], note: 'Each UTF-8 byte as a 3-digit octal number (0 to 377).' }),
    'unicode-converter': codec('enc', (t, o) => C.unicodeEncode(t, o.style, o.all), (t) => C.unicodeDecode(t), { sample: 'Café ☕ 😀', defaults: { style: 'js', all: false }, controls: [{ type: 'select', key: 'style', label: 'Escape style', options: [['js', 'JavaScript / JSON \\u00E9'], ['es6', 'Modern JavaScript \\u{1F600}'], ['python', 'Python \\u00e9 and \\U0001F600'], ['html', 'HTML &#xE9;'], ['css', 'CSS \\E9'], ['uplus', 'U+00E9']] }, { type: 'check', key: 'all', label: 'Escape plain ASCII letters too' }], note: 'Decoding understands all of these styles mixed together.' }),
    'base32-encoder': codec('enc', (t, o) => C.base32Encode(t, o.v, o.pad), (t, o) => C.base32Decode(t, o.v), { sample: 'Hello, world', defaults: { v: 'rfc', pad: true }, controls: [{ type: 'select', key: 'v', label: 'Alphabet', options: [['rfc', 'Standard (RFC 4648, used by 2FA keys)'], ['hex', 'Base32hex'], ['crockford', 'Crockford (no I, L, O, U)']] }, { type: 'check', key: 'pad', label: 'Add = padding' }] }),
    'rot13': { sample: 'Why did the chicken cross the road?', mono: false, defaults: { mode: 'rot13', shift: 3 }, mainControls: [{ type: 'select', key: 'mode', label: 'Cipher', options: [['rot13', 'ROT13 (letters move 13)'], ['rot47', 'ROT47 (letters, digits and symbols)'], ['caesar', 'Caesar shift (choose how far)']] }], controls: [{ type: 'number', key: 'shift', label: 'Caesar shift (−25 to 25)' }], note: 'ROT13 and ROT47 undo themselves: run the result again to get the original. For a Caesar shift, use the negative number to decode. These hide spoilers, not secrets.', render(t, o, out) { textOut(out, o.mode === 'rot47' ? C.rot(t, 0, 'rot47') : C.rot(t, o.mode === 'caesar' ? Math.round(+o.shift || 0) : 13), { mono: false }); } },
    'morse-code': codec('enc', (t) => C.morseEncode(t).text, (t) => C.morseDecode(t), { mono: true, sample: 'SOS Help is on the way', note: 'Letters are split by spaces and words by /. Decoding also accepts • and — and three spaces between words. Accents are dropped; other characters with no Morse code are skipped.', render(t, o, out) { if (o.dir === 'dec') { const r = C.morseDecode(t); textOut(out, r); if (/�/.test(r)) meta(out, '� marks a code that is not in the table.'); return; } const r = C.morseEncode(t); textOut(out, r.text); if (r.skipped.length) meta(out, 'Skipped: ' + r.skipped.join(' ')); out.appendChild(h('div', { class: 'tk-actions' }, btn('play', 'Play sound', () => playMorse(r.text)))); } }),

    'regex-extractor': { mono: true, sample: 'Orders: #A-1042 (2026-12-01), #B-77 (2026-12-09), #A-1100 (2026-12-14)', inputLabel: 'Text to search', defaults: { pattern: '#([A-Z])-(\\d+)', g: true, i: false, m: false, s: false, u: false, group: '0', sep: '\n', unique: false },
      mainControls: [{ type: 'text', key: 'pattern', label: 'Pattern' }], controls: FLAG_OPTS.concat([{ type: 'text', key: 'group', label: 'Take group (0 = whole match, a number or a name)' }, { type: 'select', key: 'sep', label: 'List as', options: [['\n', 'One per line'], [', ', 'Commas'], ['\t', 'Tabs']] }, { type: 'check', key: 'unique', label: 'Remove repeats' }]),
      render(t, o, out) { const re = tryOut(out, () => reOf(Object.assign({}, o, { g: true }))); if (!re) return; const ms = C.matchAll(re, t); let list = ms.map((m) => o.group === '0' || o.group === '' ? m.text : /^\d+$/.test(o.group) ? m.groups[+o.group - 1] : (m.named || {})[o.group]).filter((x) => x != null); if (o.unique) list = [...new Set(list)]; textOut(out, list.join(o.sep), { empty: 'No matches.', file: 'matches.txt' }); meta(out, ms.length + ' match' + (ms.length === 1 ? '' : 'es')); } },
    'regex-escape': { mono: true, sample: 'Price: $5.00 (approx.) [sale]', inputLabel: 'Text to match exactly', defaults: { flavor: 'js', wrap: false }, controls: [{ type: 'select', key: 'flavor', label: 'Escape for', options: [['js', 'A normal pattern (JavaScript, Python, PCRE)'], ['class', 'Inside [ … ] brackets'], ['posix', 'Basic POSIX (grep, sed)']] }, { type: 'check', key: 'wrap', label: 'Each line becomes one choice in (a|b|c)' }], note: 'Puts a \\ before characters that have a special meaning, so the pattern matches your text letter for letter.', render(t, o, out) { const r = o.wrap ? '(?:' + t.split(/\r?\n/).filter(Boolean).map((x) => C.regexEscape(x, o.flavor)).join('|') + ')' : C.regexEscape(t, o.flavor); textOut(out, r); } },
    'regex-splitter': { mono: true, sample: 'apples, pears;bananas |  plums\tcherries', inputLabel: 'Text to split', defaults: { pattern: '\\s*[,;|\\t]\\s*', i: false, trim: true, empty: true, sep: '\n' }, mainControls: [{ type: 'text', key: 'pattern', label: 'Split where this pattern matches' }], controls: [{ type: 'check', key: 'i', label: 'Ignore capitals' }, { type: 'check', key: 'trim', label: 'Trim spaces from each piece' }, { type: 'check', key: 'empty', label: 'Drop empty pieces' }, { type: 'select', key: 'sep', label: 'Show pieces', options: [['\n', 'One per line'], ['json', 'As a JSON array']] }], note: 'Groups ( ) in the pattern keep what they match as pieces of their own.', render(t, o, out) { const re = tryOut(out, () => C.makeRegex(o.pattern, o.i ? 'i' : '')); if (!re) return; let parts = t.split(re).filter((x) => x !== undefined); if (o.trim) parts = parts.map((x) => x.trim()); if (o.empty) parts = parts.filter((x) => x !== ''); textOut(out, o.sep === 'json' ? JSON.stringify(parts, null, 2) : parts.join('\n')); meta(out, parts.length + ' piece' + (parts.length === 1 ? '' : 's')); } },

    'sql-formatter': { mono: true, sample: 'select u.id, u.name, count(o.id) as orders from users u left join orders o on o.user_id = u.id and o.status = \'paid\' where u.created_at >= \'2026-01-01\' and (u.country = \'CA\' or u.vip = true) group by u.id, u.name having count(o.id) > 2 order by orders desc limit 20;', inputLabel: 'SQL', defaults: { indent: 2, upper: true }, controls: [{ type: 'select', key: 'indent', label: 'Indent', options: [[2, '2 spaces'], [4, '4 spaces'], ['\t', 'Tabs']] }, { type: 'select', key: 'upper', label: 'Keywords', options: [[true, 'UPPER CASE'], [false, 'lower case']] }], note: 'Works with most SQL (PostgreSQL, MySQL, SQLite, SQL Server). Strings, quoted names and comments are kept as they are.', render(t, o, out) { textOut(out, C.sqlFormat(t, { indent: o.indent, upper: o.upper }), { file: 'query.sql', type: 'application/sql' }); } },
    'sql-minifier': { mono: true, sample: '-- Paid orders this year\nSELECT  id,\n        total\nFROM    orders\nWHERE   status = \'paid\'   /* only paid */\n  AND   created_at >= \'2026-01-01\';', inputLabel: 'SQL', defaults: { keep: false }, controls: [{ type: 'check', key: 'keep', label: 'Keep /* */ comments' }], render(t, o, out) { const r = C.sqlMinify(t, o.keep); textOut(out, r, { file: 'query.min.sql' }); if (t) meta(out, PW.formatBytes(C.utf8(t).length) + ' → ' + PW.formatBytes(C.utf8(r).length)); } },
    'sql-in-clause': { mono: true, sample: '1042\n1043\nO\'Neil\nsam@example.com\n1042', inputLabel: 'Values (one per line, or with commas)', defaults: { column: 'id', quote: 'auto', unique: true, chunk: 0, not: false }, mainControls: [{ type: 'text', key: 'column', label: 'Column name' }], controls: [{ type: 'select', key: 'quote', label: 'Quotes', options: [['auto', 'Only around text (numbers stay bare)'], ['always', 'Around every value']] }, { type: 'check', key: 'unique', label: 'Remove repeats' }, { type: 'check', key: 'not', label: 'NOT IN' }, { type: 'select', key: 'chunk', label: 'Split long lists', options: [[0, 'Never'], [1000, 'Every 1,000 (Oracle limit)'], [500, 'Every 500'], [100, 'Every 100']] }], note: 'Single quotes inside values are doubled (O\'\'Neil), the safe SQL way.', render(t, o, out) { const r = C.inClause(t, o); textOut(out, r.sql, { empty: 'Add some values.' }); meta(out, r.count + ' value' + (r.count === 1 ? '' : 's')); } },
    'xml-formatter': { mono: true, sample: '<?xml version="1.0" encoding="UTF-8"?><catalog><book id="b1"><title>Rain &amp; Sun</title><author>Sam Lee</author><price currency="CAD">19.99</price></book><book id="b2"><title>Night Train</title><author>Ana Ruiz</author><price currency="CAD">24.50</price></book><!-- more soon --></catalog>', inputLabel: 'XML', defaults: { indent: '  ', mode: 'pretty', comments: true }, controls: [{ type: 'select', key: 'mode', label: 'Make it', options: [['pretty', 'Readable'], ['min', 'Small (minified)']] }, { type: 'select', key: 'indent', label: 'Indent', options: [['  ', '2 spaces'], ['    ', '4 spaces'], ['\t', 'Tabs']] }, { type: 'check', key: 'comments', label: 'Keep comments when minifying' }], render(t, o, out) { const v = C.xmlValidate(t); if (!v.ok) errOut(out, 'Line ' + v.errors[0].line + ': ' + v.errors[0].msg + ' The result may be off until this is fixed.'); textOut(out, o.mode === 'min' ? C.xmlMinify(t, o.comments) : C.markupFormat(t, { indent: o.indent }), { file: o.mode === 'min' ? 'data.min.xml' : 'data.xml', type: 'application/xml' }); } },
    'xml-validator': { mono: true, sample: '<?xml version="1.0"?>\n<order id="42">\n  <item sku=A1>Tea & biscuits</item>\n  <item sku="B2">Coffee</itme>\n</order>', inputLabel: 'XML', note: 'Checks that the XML is well formed: one root, every tag closed in order, quoted attributes and escaped & and <. It does not check against a schema (XSD or DTD).', render(t, o, out) { const v = C.xmlValidate(t); if (v.ok) { tiles(out, [['Result', 'Well formed ✓'], ['Elements', v.elements]]); return; } tiles(out, [['Result', 'Problems found'], ['Count', v.errors.length]]); table(out, ['Line', 'Column', 'Problem'], v.errors.slice(0, 200).map((e) => [String(e.line), String(e.col), e.msg]), ['n', 'n', '']); } },
    'yaml-formatter': { mono: true, sample: 'name:   my-app\nversion: 1.2.0\nscripts: {build: "vite build", test: vitest}\ndependencies:\n    react: ^18.2.0\n    vite:   ^5.0.0\nfeatures: [login,   search, "dark mode"]\n', inputLabel: 'YAML', defaults: { indent: 2, sort: false, flow: -1 }, controls: [{ type: 'select', key: 'indent', label: 'Indent', options: [[2, '2 spaces'], [4, '4 spaces']] }, { type: 'check', key: 'sort', label: 'Sort keys A to Z' }, { type: 'select', key: 'flow', label: 'Short lists and maps', options: [[-1, 'One item per line'], [2, 'Inline when deep ({ } and [ ])']] }], note: 'Comments are dropped, because they are not part of the data. Several documents split by --- are kept.', render(t, o, out) { const Y = window.jsyaml; const docs = tryOut(out, () => { const d = []; Y.loadAll(t, (x) => d.push(x)); return d; }); if (!docs) return; textOut(out, docs.map((d) => Y.dump(d, { indent: +o.indent, sortKeys: !!o.sort, lineWidth: -1, noRefs: true, flowLevel: +o.flow })).join('---\n'), { file: 'formatted.yaml' }); } },
    'html-formatter': { mono: true, sample: '<!doctype html><html><head><meta charset="utf-8"><title>Hello</title><style>body{font-family:sans-serif}</style></head><body><header class="top"><h1>Welcome</h1><nav><a href="/">Home</a> <a href="/about">About</a></nav></header><main><p>This is <strong>formatted</strong> HTML with a <a href="#list">link</a>.</p><ul id="list"><li>One</li><li>Two</li></ul><img src="photo.jpg" alt="A photo"></main><script>document.title = "Hi";</script></body></html>', inputLabel: 'HTML', defaults: { indent: '  ', width: 100 }, controls: [{ type: 'select', key: 'indent', label: 'Indent', options: [['  ', '2 spaces'], ['    ', '4 spaces'], ['\t', 'Tabs']] }, { type: 'select', key: 'width', label: 'Keep short elements on one line up to', options: [[80, '80 characters'], [100, '100 characters'], [140, '140 characters'], [0, 'Never (one tag per line)']] }], note: 'Text inside <pre> and <textarea> is left exactly as it is. Nothing in the HTML is run or loaded.', render(t, o, out) { textOut(out, C.markupFormat(t, { html: true, indent: o.indent, width: +o.width || 1 }), { file: 'page.html', type: 'text/html' }); } },
    'html-minifier': { mono: true, sample: '<!doctype html>\n<html>\n  <head>\n    <title>  My page  </title>\n  </head>\n  <body>\n    <!-- main area -->\n    <div class="card">\n      <p>Hello   <b>there</b>, friend.</p>\n      <pre>  keep\n  spacing</pre>\n    </div>\n  </body>\n</html>', inputLabel: 'HTML', defaults: { comments: false, quotes: false }, controls: [{ type: 'check', key: 'comments', label: 'Keep comments' }, { type: 'check', key: 'quotes', label: 'Drop quotes around simple attribute values' }], note: 'Removes comments and extra spaces, but keeps the space between words and inline tags. <pre>, <textarea>, scripts and styles are left as they are.', render(t, o, out) { const r = C.htmlMinify(t, o); textOut(out, r, { file: 'page.min.html', type: 'text/html' }); if (t) meta(out, PW.formatBytes(C.utf8(t).length) + ' → ' + PW.formatBytes(C.utf8(r).length)); } },

    'curl-converter': { mono: true, sample: 'curl -X POST \'https://api.example.com/v1/users\' \\\n  -H \'Content-Type: application/json\' \\\n  -H \'Authorization: Bearer YOUR_TOKEN\' \\\n  -d \'{"name":"Sam Lee","email":"sam@example.com"}\'', inputLabel: 'cURL command', defaults: { lang: 'fetch' }, mainControls: [{ type: 'select', key: 'lang', label: 'Turn it into', options: LANG_OPTS() }], note: 'Understands -X, -H, -d and its kinds, -F, -u, -b, -G, --json and more. Nothing is sent. To send it, paste it into the API Tester.', render(t, o, out) { const r = tryOut(out, () => { if (!/^\s*curl\b/i.test(t)) throw new Error('Paste a command that starts with curl.'); return codeFrom(PW.apiKit.parseCurl(t), o.lang); }); if (r != null) textOut(out, r); } },
    'curl-generator': null, 'fetch-generator': null, 'axios-generator': null, 'httpie-generator': null,

    'url-parser': { mono: true, sample: 'https://shop.example.com:8443/en/products/blue%20chair?color=navy&size=L&ref=newsletter#reviews', inputLabel: 'Web address', render(t, o, out) { const u = tryOut(out, () => C.parseUrl(t.split('\n')[0])); if (!u) return; kv(out, [['Scheme', u.protocol], ['User', u.username], ['Password', u.password], ['Host', u.hostname], ['Port', u.port], ['Origin', u.origin], ['Path', u.pathname], ['Path parts', u.segments.join('  ›  ')], ['Query', u.search], ['Fragment', u.hash], ['Top-level domain', u.tld]]); if (u.params.length) { out.appendChild(h('h3', { class: 'tk-h' }, 'Query parameters')); table(out, ['Name', 'Value'], u.params, ['c', 'c w']); } out.appendChild(h('div', { class: 'tk-actions' }, copyB(() => JSON.stringify(Object.assign({}, u, { params: C.queryToObject(u.params.map(([key, value]) => ({ key, value }))) }), null, 2), 'Copy as JSON'))); } },
    'query-string-parser': { mono: true, sample: '?q=blue+chair&tags[]=sale&tags[]=new&page=2&utm_source=newsletter&empty=&flag', inputLabel: 'Query string or full address', defaults: { brackets: true }, controls: [{ type: 'check', key: 'brackets', label: 'Read a[b]=1 and a[]=1 as nested data' }], render(t, o, out) { const q = C.parseQuery(t); if (!q.length) { meta(out, 'No parameters found.'); return; } table(out, ['Name', 'Value'], q.map((x) => [x.key, x.noEq ? '(no value)' : x.value]), ['c', 'c w']); out.appendChild(h('h3', { class: 'tk-h' }, 'As JSON')); textOut(out, JSON.stringify(C.queryToObject(q, o.brackets), null, 2)); } },
    'query-string-builder': { mono: true, sample: 'q=blue chair\ncolor=navy & white\npage=2\nutm_source=newsletter', inputLabel: 'One name=value per line', defaults: { base: 'https://shop.example.com/search', space: '%20', skipEmpty: false }, mainControls: [{ type: 'text', key: 'base', label: 'Add to this address (optional)' }], controls: [{ type: 'select', key: 'space', label: 'Spaces become', options: [['%20', '%20'], ['+', '+ (form style)']] }, { type: 'check', key: 'skipEmpty', label: 'Leave out names with no value' }], note: 'Each value is encoded for you, so &, = and spaces are safe. Repeat a name on two lines to send it twice.', render(t, o, out) { const rows = t.split(/\r?\n/).filter((l) => l.trim()).map((l) => { const e = l.indexOf('='); return e < 0 ? { key: l.trim(), value: '' } : { key: l.slice(0, e).trim(), value: l.slice(e + 1).trim() }; }); textOut(out, C.buildQuery(rows, o)); } },
    'github-url-parser': { mono: true, sample: 'https://github.com/rajanp226/Pixelwell/blob/main/README.md#L10-L20', inputLabel: 'GitHub address', note: 'Works with repository, file, folder, commit, pull request, issue, release, raw and git@ addresses. It only reads the address and does not contact GitHub.', render(t, o, out) { const g = tryOut(out, () => C.parseGithubUrl(t.split('\n')[0])); if (!g) return; kv(out, [['Kind', g.kind], ['Owner', g.owner], ['Repository', g.repo], ['Branch, tag or ref', g.ref], ['Path', g.path], ['Lines', g.lines], ['Commit', g.sha], ['Number', g.number], ['Gist id', g.id]]); out.appendChild(h('h3', { class: 'tk-h' }, 'Related addresses')); table(out, null, g.links.map(([k, v]) => [k, v]), ['', 'c w']); } },
    'user-agent-parser': { mono: true, sample: typeof navigator !== 'undefined' ? navigator.userAgent : '', inputLabel: 'User agent string (starts with yours)', note: 'User agents can be faked and are often frozen or trimmed by browsers, so treat this as a good guess. Every browser on iPhone uses Apple’s WebKit engine.', render(t, o, out) { const r = C.parseUA(t); kv(out, [['Browser', r.browser + (r.version ? ' ' + r.version : '')], ['In-app browser', r.inApp], ['Engine', r.engine], ['System', r.os + (r.osVersion ? ' ' + r.osVersion : '')], ['Device', r.device + (r.model ? ' (' + r.model + ')' : '')], ['Bot or script', r.bot ? 'Yes' : 'No'], ['Note', r.note]]); out.appendChild(h('div', { class: 'tk-actions' }, copyB(() => JSON.stringify(r, null, 2), 'Copy as JSON'))); } },

    'semver-parser': { mono: true, sample: '1.0.0\nv2.1.3-beta.2+build.45\n1.0.0-alpha\n1.10.0\n1.2.0-rc.1\n01.2.3\n1.0.0-alpha.1', inputLabel: 'Versions (one per line)', note: 'Follows Semantic Versioning 2.0.0. Sorting puts pre-releases (like -beta) before the release they lead to. Build data after + is ignored when sorting.', render(t, o, out) { const lines = t.split(/\r?\n/).map((x) => x.trim()).filter(Boolean); const rows = lines.map((l) => { const v = C.semverParse(l); return v ? [l, '✓', String(v.major), String(v.minor), String(v.patch), v.pre.join('.'), v.build.join('.')] : [l, '✗ ' + C.semverWhy(l), '', '', '', '', '']; }); table(out, ['Version', 'Valid', 'Major', 'Minor', 'Patch', 'Pre-release', 'Build'], rows, ['c', '', 'n', 'n', 'n', 'c', 'c']); const ok = lines.filter((l) => C.semverParse(l)).sort(C.semverCompare); if (ok.length > 1) { out.appendChild(h('h3', { class: 'tk-h' }, 'Sorted, oldest first')); textOut(out, ok.join('\n')); } } },
    'ipv6-calculator': { mono: true, sample: '2001:db8:85a3::8a2e:370:7334/64', inputLabel: 'IPv6 address (with /prefix if you like)', render(t, o, out) { const r = tryOut(out, () => C.ip6Info(t.split('\n')[0])); if (!r) return; kv(out, [['Short form', r.short], ['Full form', r.full], ['Type', r.kind], ['Network', r.network], ['First address', r.first], ['Last address', r.last], ['Addresses in it', C.bigCount(r.size)], ['Prefix mask', r.mask], ['Reverse DNS', r.ptr], ['Binary', r.binary]]); } },
    'ip-converter': { mono: true, sample: '192.168.1.10', inputLabel: 'IPv4 address in any form (dotted, a whole number, 0x hex or 32 bits)', render(t, o, out) { const n = tryOut(out, () => C.ip4Parse(t.split('\n')[0])); if (n == null) return; const s = C.ip4Str(n); kv(out, [['Dotted', s], ['Whole number', String(n)], ['Hex', '0x' + n.toString(16).toUpperCase().padStart(8, '0')], ['Dotted hex', s.split('.').map((x) => '0x' + (+x).toString(16).toUpperCase().padStart(2, '0')).join('.')], ['Binary', n.toString(2).padStart(32, '0').replace(/(.{8})(?!$)/g, '$1.')], ['Octal', s.split('.').map((x) => '0' + (+x).toString(8)).join('.')], ['IPv6 (mapped)', '::ffff:' + s], ['IPv6 (mapped, hex)', '::ffff:' + (n >>> 16).toString(16) + ':' + (n & 0xFFFF).toString(16)], ['Reverse DNS', s.split('.').reverse().join('.') + '.in-addr.arpa'], ['Type', C.ip4Cidr(s).kind]]); } },
  };
  const alias = (to, from, defs) => { const b = TEXT_TOOLS[from]; TEXT_TOOLS[to] = Object.assign({}, b, { defaults: Object.assign({}, b.defaults, defs) }); };
  alias('url-decoder', 'url-encoder', { dir: 'dec' }); TEXT_TOOLS['url-decoder'].sample = 'https%3A%2F%2Fexample.com%2Fsearch%3Fq%3Dcaf%C3%A9%20%26%20cr%C3%A8me';
  alias('html-decoder', 'html-entities-encoder', { dir: 'dec' }); TEXT_TOOLS['html-decoder'].sample = '&lt;p&gt;Caf&eacute; &amp; cr&#232;me &mdash; &copy; 2026&lt;/p&gt;';
  alias('hex-decoder', 'hex-encoder', { dir: 'dec' }); TEXT_TOOLS['hex-decoder'].sample = '48 65 6C 6C 6F 2C 20 63 61 66 C3 A9 21';
  [['curl-generator', 'curl'], ['fetch-generator', 'fetch'], ['axios-generator', 'axios'], ['httpie-generator', 'httpie']].forEach(([id, l]) => { TEXT_TOOLS[id] = generator(l); });
  TEXT_TOOLS['code-point-converter'] = { mono: true, sample: 'Hi é 😀', inputLabel: 'Text, or code points like U+0041 66 0x1F600', defaults: { dir: 'enc' }, mainControls: [{ type: 'select', key: 'dir', label: 'Direction', options: [['enc', 'Text to code points'], ['dec', 'Code points to text']] }], render(t, o, out) { if (o.dir === 'dec') { const r = tryOut(out, () => C.parseCodePoints(t)); if (r != null) textOut(out, r, { mono: false }); return; } const cps = C.codePoints(t); textOut(out, cps.map((x) => x.hex).join(' ')); if (cps.length) table(out, ['Char', 'Code point', 'Decimal', 'UTF-8 bytes', 'UTF-16'], cps.slice(0, 500).map((x) => [/\s/.test(x.ch) ? '␣' : x.ch, x.hex, String(x.cp), x.utf8, x.utf16]), ['', 'c', 'n', 'c', 'c']); } };

  const FORM_TOOLS = {
    'regex-tester': {
      defaults: { pattern: '(?<user>[\\w.+-]+)@(?<domain>[\\w-]+\\.[\\w.]+)', g: true, i: true, m: false, s: false, u: false, text: 'Write to sam.lee@example.com or support@shop.co.uk.\nNot an email: hello@world', replace: '$<user> at $<domain>' },
      fields: [{ type: 'text', key: 'pattern', label: 'Pattern (without slashes, or as /…/flags)', mono: true }, { type: 'area', key: 'text', label: 'Test text', rows: 5 }, { type: 'text', key: 'replace', label: 'Replace with (optional: $1, $<name>, $&)', mono: true }],
      controls: FLAG_OPTS, note: 'Uses your browser’s JavaScript regular expressions. Most patterns from Python, PHP and Java work the same; lookbehind and named groups need a recent browser.',
      setup(api) { const pick = store.get('regex-pick', null); if (pick) { Object.assign(api.opts, pick); store.set('regex-pick', null); } },
      render(o, out) {
        const re = tryOut(out, () => reOf(o)); if (!re) return;
        const ms = C.matchAll(re, o.text || '');
        meta(out, ms.length ? ms.length + ' match' + (ms.length === 1 ? '' : 'es') + (re.global ? '' : ' (turn on g to find all)') : 'No match.');
        out.appendChild(highlight(o.text || '', ms));
        if (ms.length && (ms[0].groups.length)) table(out, ['#', 'Match', 'At'].concat(ms[0].groups.map((_, i) => { const n = ms[0].named && Object.keys(ms[0].named)[i]; return 'Group ' + (i + 1) + (n ? ' (' + n + ')' : ''); })), ms.slice(0, 300).map((m, i) => [String(i + 1), m.text, String(m.index)].concat(m.groups.map((g) => g == null ? '—' : g))), ['n', 'c', 'n']);
        if (o.replace) { out.appendChild(h('h3', { class: 'tk-h' }, 'After replacing')); textOut(out, (o.text || '').replace(re, o.replace)); }
        out.appendChild(h('div', { class: 'tk-actions' }, copyB(() => '/' + re.source + '/' + re.flags, 'Copy as /pattern/flags', false), copyB(() => 'new RegExp(' + JSON.stringify(re.source) + ', ' + JSON.stringify(re.flags) + ')', 'Copy as JavaScript', false)));
      },
    },
    'regex-library': {
      defaults: { q: '' }, fields: [{ type: 'text', key: 'q', label: 'Search patterns' }], noSave: true,
      note: 'Ready-made patterns for common things. Tap Try it to open one in the Regex Tester with its example.',
      render(o, out) {
        const q = (o.q || '').toLowerCase();
        const list = C.REGEX_LIBRARY.filter((x) => !q || (x.name + ' ' + x.note).toLowerCase().includes(q));
        if (!list.length) { meta(out, 'Nothing matches “' + o.q + '”.'); return; }
        list.forEach((x) => {
          out.appendChild(h('div', { class: 'tk-tile', style: 'margin-top:10px' }, h('b', { style: 'font-size:15px' }, x.name), x.note ? h('span', null, x.note) : null,
            h('div', { class: 'tk-out mono', style: 'margin-top:6px' }, '/' + x.pattern + '/' + x.flags),
            h('div', { class: 'tk-actions' }, copyB(() => x.pattern, 'Copy pattern', false), btn('play', 'Try it', () => { store.set('regex-pick', { pattern: x.pattern, text: x.sample, replace: '', g: x.flags.includes('g'), i: x.flags.includes('i'), m: x.flags.includes('m'), s: x.flags.includes('s'), u: x.flags.includes('u') }); goTool('regex-tester'); }, true))));
        });
      },
    },
    'http-status-codes': {
      defaults: { q: '' }, fields: [{ type: 'text', key: 'q', label: 'Search by number or words (like 404 or rate)' }], noSave: true,
      render(o, out) {
        const q = (o.q || '').toLowerCase().trim();
        const list = C.HTTP_STATUS.filter(([c, n, d]) => !q || String(c).startsWith(q) || (n + ' ' + d).toLowerCase().includes(q));
        const grp = { 1: 'Information', 2: 'Success', 3: 'Redirects', 4: 'Client errors (your request)', 5: 'Server errors' };
        [1, 2, 3, 4, 5].forEach((k) => { const rows = list.filter(([c]) => Math.floor(c / 100) === k); if (!rows.length) return; out.appendChild(h('h3', { class: 'tk-h' }, k + 'xx · ' + grp[k])); table(out, ['Code', 'Name', 'What it means'], rows.map(([c, n, d]) => [String(c), n, d]), ['c', '', '']); });
        if (!list.length) meta(out, 'No code matches “' + o.q + '”.');
      },
    },
    'http-headers': {
      defaults: { q: '', kind: 'all' }, fields: [{ type: 'text', key: 'q', label: 'Search headers' }, { type: 'select', key: 'kind', label: 'Show', options: [['all', 'All'], ['request', 'Sent by the client'], ['response', 'Sent by the server']] }], noSave: true,
      render(o, out) { const q = (o.q || '').toLowerCase(); const list = C.HTTP_HEADERS.filter((x) => (o.kind === 'all' || x.kind === o.kind || x.kind === 'both') && (!q || (x.name + ' ' + x.what).toLowerCase().includes(q))); if (!list.length) { meta(out, 'Nothing matches.'); return; } meta(out, list.length + ' header' + (list.length === 1 ? '' : 's')); table(out, ['Header', 'Sent in', 'What it does', 'Example'], list.map((x) => [x.name, x.kind === 'both' ? 'both' : x.kind, x.what, x.example]), ['c', '', '', 'c w']); },
    },
    'git-commands': {
      defaults: { q: '' }, fields: [{ type: 'text', key: 'q', label: 'Search (like undo, branch or stash)' }], noSave: true,
      render(o, out) { const q = (o.q || '').toLowerCase(); const list = C.GIT.filter((x) => !q || (x.cmd + ' ' + x.what + ' ' + x.group).toLowerCase().includes(q)); if (!list.length) { meta(out, 'Nothing matches.'); return; } [...new Set(list.map((x) => x.group))].forEach((g) => { out.appendChild(h('h3', { class: 'tk-h' }, g)); table(out, null, list.filter((x) => x.group === g).map((x) => [x.cmd, x.what]), ['c', '']); }); },
    },
    'gitignore-generator': {
      defaults: { picks: ['macOS', 'Windows', 'VS Code', 'Environment files', 'Node'], extra: '' },
      fields: [{ type: 'checks', key: 'picks', label: 'What is in your project?', options: null }, { type: 'area', key: 'extra', label: 'Your own lines (optional)', rows: 3, placeholder: 'secrets/\n*.local' }],
      render(o, out) { const r = C.gitignore(o.picks || [], o.extra); textOut(out, r, { file: '.gitignore' }); meta(out, 'Save it as .gitignore in the top folder of your project. Files git already tracks stay tracked until you run git rm --cached <file>.'); },
    },
    'conventional-commit': {
      defaults: { type: 'feat', scope: '', desc: 'add dark mode toggle', body: '', breaking: false, breakingText: '', issues: '', closes: true, check: '' },
      fields: [{ type: 'select', key: 'type', label: 'Type', options: null }, { type: 'text', key: 'scope', label: 'Scope (optional, like api or login)' }, { type: 'text', key: 'desc', label: 'Short description' }, { type: 'area', key: 'body', label: 'More detail (optional)', rows: 3 }, { type: 'check', key: 'breaking', label: 'This breaks something for users (adds !)' }, { type: 'text', key: 'breakingText', label: 'What breaks (if it does)' }, { type: 'text', key: 'issues', label: 'Issue numbers (optional, like 12 34)' }, { type: 'check', key: 'closes', label: 'Say “Closes” (otherwise “Refs”)' }],
      controls: [{ type: 'area', key: 'check', label: 'Or check a message you wrote', rows: 4 }],
      render(o, out) {
        const msg = C.commitBuild(o); textOut(out, msg); const l = C.commitLint(msg);
        meta(out, l.ok ? 'Follows Conventional Commits 1.0.' : l.issues.join(' '));
        meta(out, 'Paste it into your git app, or use: git commit -m "' + msg.split('\n')[0].replace(/"/g, '\\"') + '"');
        if (o.check && o.check.trim()) { const c = C.commitLint(o.check); out.appendChild(h('h3', { class: 'tk-h' }, 'Your message')); (c.ok ? meta : errOut)(out, c.ok ? 'Looks good. Type: ' + c.type + (c.scope ? ', scope: ' + c.scope : '') + (c.breaking ? ', breaking change.' : '.') : c.issues.join(' ')); }
      },
    },
    'git-branch-name': {
      defaults: { prefix: 'feature', ticket: 'PN-142', desc: 'Add dark mode to settings page', sep: '/', max: 60, lower: true },
      fields: [{ type: 'select', key: 'prefix', label: 'Kind of work', options: [['feature', 'feature'], ['fix', 'fix'], ['bugfix', 'bugfix'], ['hotfix', 'hotfix'], ['chore', 'chore'], ['docs', 'docs'], ['refactor', 'refactor'], ['test', 'test'], ['release', 'release'], ['', '(no prefix)']] }, { type: 'text', key: 'ticket', label: 'Ticket (optional)' }, { type: 'text', key: 'desc', label: 'What it is about' }],
      controls: [{ type: 'select', key: 'sep', label: 'After the prefix', options: [['/', 'slash /'], ['-', 'dash -'], ['_', 'underscore _']] }, { type: 'select', key: 'max', label: 'Longest name', options: [[40, '40 characters'], [60, '60 characters'], [80, '80 characters']] }, { type: 'check', key: 'lower', label: 'Lower case' }],
      render(o, out) { const n = C.branchName(o); textOut(out, n); const bad = C.checkRef(n); if (bad.length) errOut(out, bad.join(' ')); out.appendChild(h('div', { class: 'tk-actions' }, copyB(() => 'git switch -c ' + n, 'Copy git command', false))); },
    },
    'semver-calculator': {
      defaults: { v: '1.4.2', id: 'beta', range: '^1.2.0', other: '1.10.0' },
      fields: [{ type: 'text', key: 'v', label: 'Version', mono: true }, { type: 'text', key: 'id', label: 'Pre-release name (for the pre- steps)', mono: true }, { type: 'text', key: 'range', label: 'Check against a range (like ^1.2.0, ~1.4, >=2 <3 or 1.x || 2.x)', mono: true }, { type: 'text', key: 'other', label: 'Compare with another version', mono: true }],
      note: 'Ranges follow npm’s rules: ^ allows changes that do not touch the first non-zero number, ~ allows patch changes. Pre-releases only match a range that names a pre-release of the same version.',
      render(o, out) {
        const v = C.semverParse(o.v); if (!v) { errOut(out, C.semverWhy(o.v)); return; }
        out.appendChild(h('h3', { class: 'tk-h' }, 'Next versions'));
        table(out, ['Step', 'Result', 'Use for'], [['patch', C.semverInc(o.v, 'patch'), 'Bug fixes'], ['minor', C.semverInc(o.v, 'minor'), 'New features, nothing broken'], ['major', C.semverInc(o.v, 'major'), 'Breaking changes'], ['prepatch', C.semverInc(o.v, 'prepatch', o.id), 'Test build of the next patch'], ['preminor', C.semverInc(o.v, 'preminor', o.id), 'Test build of the next minor'], ['premajor', C.semverInc(o.v, 'premajor', o.id), 'Test build of the next major'], ['prerelease', C.semverInc(o.v, 'prerelease', o.id), 'Next test build']].map((r) => r.map(String)), ['c', 'c', '']);
        if (o.range && o.range.trim()) { const r = tryOut(out, () => ({ ok: C.semverSatisfies(o.v, o.range), text: C.semverRangeText(o.range) })); if (r) { out.appendChild(h('h3', { class: 'tk-h' }, 'Range')); kv(out, [['Matches?', r.ok ? 'Yes, ' + v.version + ' is in ' + o.range : 'No, ' + v.version + ' is not in ' + o.range], ['Means', r.text]]); } }
        if (o.other && o.other.trim()) { const w = C.semverParse(o.other); out.appendChild(h('h3', { class: 'tk-h' }, 'Compare')); if (!w) errOut(out, C.semverWhy(o.other)); else { const k = C.semverCompare(v, w); meta(out, k === 0 ? 'They are the same version.' : (k < 0 ? v.version + ' is older than ' + w.version : v.version + ' is newer than ' + w.version) + '.'); } }
      },
    },
    'subnet-calculator': {
      defaults: { ip: '192.168.1.130/26' }, fields: [{ type: 'text', key: 'ip', label: 'IPv4 address with /prefix or a mask (like 10.0.0.5 255.255.255.0)', mono: true, inputmode: 'decimal' }],
      render(o, out) { const c = tryOut(out, () => C.ip4Cidr(o.ip)); if (!c) return; tiles(out, [['Network', c.network + '/' + c.prefix], ['Usable hosts', c.hosts.toLocaleString('en-US')], ['Range', c.first + ' – ' + c.last]]); ipLines(out, c); },
    },
    'cidr-splitter': {
      defaults: { ip: '10.0.0.0/22', to: 24 }, fields: [{ type: 'text', key: 'ip', label: 'Network to split (CIDR)', mono: true }, { type: 'number', key: 'to', label: 'Into subnets of size /', min: 1, max: 32 }],
      render(o, out) { const r = tryOut(out, () => C.cidrSplit(o.ip, +o.to, 1024)); if (!r) return; meta(out, r.total.toLocaleString('en-US') + ' subnet' + (r.total === 1 ? '' : 's') + ' of ' + (r.list[0] ? r.list[0].size.toLocaleString('en-US') : 0) + ' addresses each' + (r.total > r.list.length ? ' (first 1,024 shown)' : '')); table(out, ['Subnet', 'First usable', 'Last usable', 'Broadcast'], r.list.map((c) => [c.network + '/' + c.prefix, c.first, c.last, c.broadcast]), ['c', 'c', 'c', 'c']); out.appendChild(h('div', { class: 'tk-actions' }, copyB(() => r.list.map((c) => c.network + '/' + c.prefix).join('\n'), 'Copy list'))); },
    },
    'ip-range-to-cidr': {
      defaults: { a: '10.0.0.5', b: '10.0.0.20' }, fields: [{ type: 'text', key: 'a', label: 'First address', mono: true }, { type: 'text', key: 'b', label: 'Last address', mono: true }],
      render(o, out) { const r = tryOut(out, () => C.rangeToCidrs(o.a, o.b)); if (!r) return; textOut(out, r.join('\n')); meta(out, r.length + ' block' + (r.length === 1 ? '' : 's') + ' cover the range exactly.'); },
    },
    'chmod-calculator': {
      defaults: { v: '755' }, fields: [{ type: 'text', key: 'v', label: 'Permissions as a number (755), letters (rwxr-xr-x) or a change (u=rwx,go=rx)', mono: true }],
      setup(api, card) {
        const grid = h('div', { class: 'tk-tbl-wrap', style: 'margin-top:10px' }); card.insertBefore(grid, card.lastChild); api.grid = grid;
      },
      render(o, out, api) {
        const n = tryOut(out, () => C.chmodParse(o.v || '0')); if (n == null) return;
        const info = C.chmodInfo(n);
        PW.clear(api.grid);
        const who = [['Owner', 6], ['Group', 3], ['Others', 0]], what = [['Read', 4], ['Write', 2], ['Run', 1]];
        api.grid.appendChild(h('table', { class: 'tk-tbl' }, h('thead', null, h('tr', null, h('th', null, ''), ...what.map(([w]) => h('th', null, w)))), h('tbody', null, ...who.map(([w, sh]) => h('tr', null, h('td', null, w), ...what.map(([, b]) => { const el = h('input', { type: 'checkbox', 'aria-label': w + ' ' + b }); el.checked = !!(n & (b << sh)); el.addEventListener('change', () => { const x = el.checked ? n | (b << sh) : n & ~(b << sh); o.v = C.chmodInfo(x).octal; const f = api.root.querySelector('.out-card input.input'); if (f) f.value = o.v; api.render(); }); return h('td', null, el); }))))));
        tiles(out, [['Number', info.octal], ['Letters', info.symbolic]]);
        kv(out, [['Owner can', info.owner], ['Group can', info.group], ['Others can', info.others], ['Command', info.command]]);
        info.warn.forEach((w) => meta(out, '⚠ ' + w));
        out.appendChild(h('div', { class: 'tk-actions' }, copyB(() => info.command, 'Copy command')));
      },
    },
    'cron-helper': {
      defaults: { expr: '30 8 * * 1-5', count: 8 }, fields: [{ type: 'text', key: 'expr', label: 'Cron line: minute hour day month weekday', mono: true }],
      controls: [{ type: 'select', key: 'count', label: 'Show next runs', options: [[5, '5'], [8, '8'], [20, '20']] }],
      setup(api, card) { const sel = h('select', { class: 'input', 'aria-label': 'Examples' }, h('option', { value: '' }, 'Pick an example…'), ...C.CRON_PRESETS.map(([e, l]) => h('option', { value: e }, l + '  (' + e + ')'))); sel.addEventListener('change', () => { if (!sel.value) return; api.opts.expr = sel.value; const f = card.querySelector('input.input'); if (f) f.value = sel.value; sel.value = ''; api.render(); }); card.insertBefore(h('div', { class: 'tk-field' }, sel), card.lastChild); },
      note: 'Times are shown in this device’s time zone. Servers often run cron in UTC, so check the server’s zone. @hourly, @daily, @weekly, @monthly and @yearly work too.',
      render(o, out) {
        const c = tryOut(out, () => C.cronParse(o.expr)); if (!c) return;
        out.appendChild(h('p', { style: 'font-size:17px;margin:10px 0 0' }, C.cronDescribe(c)));
        if (c.seconds) meta(out, 'The first of 6 parts was read as seconds and left out of the times below.');
        const next = C.cronNext(c, new Date(), +o.count || 8);
        if (next.length) { out.appendChild(h('h3', { class: 'tk-h' }, 'Next runs')); table(out, null, next.map((d, i) => [String(i + 1), fmtDate(d)]), ['n', '']); }
        else if (!c.reboot) meta(out, 'This never runs (for example 30 February).');
        kv(out, [['Minutes', [...c.min.set].join(', ') || '—'], ['Hours', [...c.hour.set].join(', ')], ['Days of month', c.dom.star ? 'every day' : [...c.dom.set].join(', ')], ['Months', c.mon.star ? 'every month' : [...c.mon.set].join(', ')], ['Weekdays (0 = Sunday)', c.dow.star ? 'every day' : [...c.dow.set].sort().join(', ')]].filter(() => !c.reboot));
      },
    },
    'nanoid-generator': {
      defaults: { size: 21, alpha: 'url', custom: '', count: 5 },
      fields: [{ type: 'number', key: 'size', label: 'Length', min: 2, max: 256 }, { type: 'select', key: 'alpha', label: 'Characters', options: [['url', 'URL-safe A–Z a–z 0–9 _ - (standard)'], ['alnum', 'Letters and digits'], ['lower', 'Lower case and digits'], ['hex', 'Hex 0–9 a–f'], ['numbers', 'Digits only'], ['nolook', 'No look-alikes (no 0 O 1 l I)'], ['custom', 'My own']] }, { type: 'text', key: 'custom', label: 'My own characters (when chosen)' }, { type: 'number', key: 'count', label: 'How many', min: 1, max: 500 }],
      setup(api, card) { card.insertBefore(h('div', { class: 'tk-actions' }, btn('refresh-cw', 'Make new IDs', () => api.render(), true)), card.lastChild); },
      render(o, out) {
        const a = o.alpha === 'custom' ? (o.custom || '') : C.NANO_ALPHABETS[o.alpha];
        const size = Math.min(256, Math.max(2, Math.round(+o.size || 21))), count = Math.min(500, Math.max(1, Math.round(+o.count || 1)));
        const ids = tryOut(out, () => Array.from({ length: count }, () => C.nanoid(size, a))); if (!ids) return;
        textOut(out, ids.join('\n'), { file: 'ids.txt' });
        const n = new Set(Array.from(a)).size, c = C.collisionCount(n, size);
        meta(out, n + ' characters, ' + (size * Math.log2(n)).toFixed(0) + ' bits each. About ' + (c > 1e15 ? c.toExponential(1) : Math.round(c).toLocaleString('en-US')) + ' IDs before a 1% chance of any repeat. Made with your browser’s secure random numbers.');
      },
    },
    'ascii-table': {
      defaults: { q: '', ctl: true }, fields: [{ type: 'text', key: 'q', label: 'Find a character, number or name' }, { type: 'check', key: 'ctl', label: 'Show control codes (0 to 31 and 127)' }], noSave: true,
      render(o, out) { const q = (o.q || '').trim().toLowerCase(); const rows = C.asciiRows().filter((r) => (o.ctl || !r.control) && (!q || r.ch.toLowerCase() === q || String(r.dec) === q || r.hex.toLowerCase() === q.replace(/^0x/, '') || r.name.toLowerCase().includes(q) || r.ch.toLowerCase().includes(q) && q.length > 1)); table(out, ['Dec', 'Hex', 'Oct', 'Binary', 'Char', 'Name', 'HTML'], rows.map((r) => [String(r.dec), r.hex, r.oct, r.bin, r.ch, r.name, r.html]), ['n', 'c', 'c', 'c', 'c', '', 'c']); if (!rows.length) meta(out, 'Nothing matches.'); },
    },
    'browser-info': {
      fields: [], noSave: true, note: 'Read from your browser on this device. Nothing is sent anywhere.',
      render(o, out) {
        const n = navigator, s = screen, ua = C.parseUA(n.userAgent);
        const yes = (b) => b ? 'Yes' : 'No';
        let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { /* old browser */ }
        const rows = [['Browser', ua.browser + (ua.version ? ' ' + ua.version : '')], ['System', ua.os + (ua.osVersion ? ' ' + ua.osVersion : '')], ['Device type', ua.device], ['Engine', ua.engine], ['User agent', n.userAgent],
          ['Languages', (n.languages || [n.language]).join(', ')], ['Time zone', tz], ['Local time', new Date().toString()],
          ['Screen', s.width + ' × ' + s.height + ' (CSS pixels)'], ['Window', innerWidth + ' × ' + innerHeight], ['Pixel ratio', String(devicePixelRatio)], ['Colour depth', s.colorDepth + '-bit'], ['Orientation', s.orientation ? s.orientation.type : (innerWidth > innerHeight ? 'landscape' : 'portrait')],
          ['Touch points', String(n.maxTouchPoints || 0)], ['CPU cores', n.hardwareConcurrency ? String(n.hardwareConcurrency) : 'hidden'], ['Memory', n.deviceMemory ? 'about ' + n.deviceMemory + ' GB' : 'hidden'],
          ['Dark mode', yes(matchMedia('(prefers-color-scheme: dark)').matches)], ['Reduce motion', yes(matchMedia('(prefers-reduced-motion: reduce)').matches)], ['Online', yes(n.onLine)], ['Cookies on', yes(n.cookieEnabled)], ['Do Not Track', n.doNotTrack === '1' ? 'On' : 'Off'],
          ['Installed as an app', yes(matchMedia('(display-mode: standalone)').matches || n.standalone)], ['Service worker', yes('serviceWorker' in n)], ['WebGL', yes((() => { try { return !!document.createElement('canvas').getContext('webgl'); } catch (e) { return false; } })())], ['WebAssembly', yes(typeof WebAssembly === 'object')], ['Web Crypto', yes(!!(window.crypto && crypto.subtle))], ['Share sheet', yes(!!n.share)], ['Clipboard', yes(!!(n.clipboard && n.clipboard.writeText))], ['Camera and mic API', yes(!!(n.mediaDevices && n.mediaDevices.getUserMedia))], ['Vibration', yes(!!n.vibrate)], ['Secure page (HTTPS)', yes(isSecureContext)]];
        kv(out, rows);
        out.appendChild(h('div', { class: 'tk-actions' }, copyB(() => rows.map(([k, v]) => k + ': ' + v).join('\n'), 'Copy all')));
      },
    },
    'keyboard-tester': {
      fields: [], noSave: true, note: 'On a phone, tap the box to bring up the keyboard. Some keys (like the Windows key or volume) are kept by the system and never reach the page.',
      setup(api, card) {
        const box = h('input', { type: 'text', class: 'input', placeholder: 'Tap or click here, then press keys', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Type here' });
        const big = h('div', { class: 'dv-key' }, '—'), info = h('div'), mods = h('div', { class: 'dv-pills' }), seen = h('div', { class: 'dv-pills' }), log = []; const got = new Set();
        const MODS = ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'];
        const show = (e, type) => {
          if (!card.isConnected) return;
          if (type === 'down') { big.textContent = e.key === ' ' ? 'Space' : e.key; got.add(e.code || e.key); }
          PW.clear(info); kv(info, [['key', JSON.stringify(e.key)], ['code', e.code], ['keyCode (old)', String(e.keyCode)], ['location', ['standard', 'left', 'right', 'number pad'][e.location] || String(e.location)], ['repeat', e.repeat ? 'yes' : 'no']]);
          PW.clear(mods); MODS.forEach((m) => mods.appendChild(h('span', { class: e.getModifierState && e.getModifierState(m) ? 'on' : '' }, m === 'Meta' ? 'Meta (⌘ / ⊞)' : m)));
          if (type === 'down') { log.unshift(type + '  ' + e.key + '  ' + e.code); log.length = Math.min(log.length, 30); }
          PW.clear(seen); [...got].slice(-60).forEach((k) => seen.appendChild(h('span', null, k)));
          api.logEl.textContent = log.join('\n');
        };
        box.addEventListener('keydown', (e) => { if (!/^(Tab)$/.test(e.key) && (e.key.length > 1 || e.ctrlKey || e.metaKey)) e.preventDefault(); show(e, 'down'); });
        box.addEventListener('keyup', (e) => show(e, 'up'));
        box.addEventListener('input', () => { const v = box.value; if (v && !big.dataset.k) big.textContent = v.slice(-1); box.value = ''; });
        api.logEl = h('div', { class: 'dv-con' });
        card.insertBefore(h('div', null, box, big, mods, info, h('h3', { class: 'tk-h' }, 'Keys pressed so far'), seen, h('div', { class: 'tk-actions' }, btn('x', 'Clear', () => { got.clear(); log.length = 0; PW.clear(seen); api.logEl.textContent = ''; big.textContent = '—'; box.focus(); })), api.logEl), card.lastChild);
      },
      render() { /* updated by key events */ },
    },
    'html-playground': { playground: 'html' }, 'javascript-playground': { playground: 'js' },
  };
  FORM_TOOLS['gitignore-generator'].fields[0].options = null;
  FORM_TOOLS['conventional-commit'].fields[0].options = null;

  /* ---------- playgrounds ---------- */
  const PG = {
    html: { html: '<main class="card">\n  <h1>Hello!</h1>\n  <p>Edit the HTML, CSS and JavaScript. The preview updates as you type.</p>\n  <button id="b">Count: 0</button>\n</main>', css: 'body { font-family: system-ui, sans-serif; background: #f4f1ea; padding: 24px; }\n.card { background: #fff; border-radius: 16px; padding: 20px; box-shadow: 0 4px 20px #0001; }\nbutton { font-size: 18px; padding: 8px 16px; border-radius: 10px; border: 0; background: #1a73e8; color: #fff; }', js: 'let n = 0;\nconst b = document.getElementById("b");\nb.onclick = () => { n++; b.textContent = "Count: " + n; console.log("clicked", n); };' },
    js: { js: '// Your code runs in a safe box on this page.\nconst people = [\n  { name: "Sam", age: 31 },\n  { name: "Ana", age: 27 },\n];\nconsole.log(people.map((p) => p.name).join(", "));\nconsole.table(people);\nconst avg = people.reduce((a, p) => a + p.age, 0) / people.length;\nconsole.log("Average age:", avg);\n\nasync function later() {\n  await new Promise((r) => setTimeout(r, 300));\n  return "done after 300 ms";\n}\nlater().then(console.log);' },
  };
  function pgDoc(kind, o, token) {
    const bridge = '<script>(function(){var T=' + JSON.stringify(token) + ';function s(v){try{if(typeof v==="string")return v;if(v instanceof Error)return v.name+": "+v.message;if(typeof v==="function")return v.toString();if(typeof v==="undefined")return "undefined";return JSON.stringify(v,function(k,x){return typeof x==="bigint"?x+"n":x},2)}catch(e){return String(v)}}function p(l,a){parent.postMessage({pwpg:T,level:l,text:Array.prototype.map.call(a,s).join(" ")},"*")}["log","info","warn","error","debug"].forEach(function(l){var o=console[l];console[l]=function(){p(l,arguments);try{o.apply(console,arguments)}catch(e){}}});console.table=function(d){p("log",[d])};console.clear=function(){p("clear",[])};addEventListener("error",function(e){p("error",[(e.message||"Error")+(e.lineno?" (line "+e.lineno+")":"")])});addEventListener("unhandledrejection",function(e){p("error",["Unhandled promise: "+s(e.reason)])})})();<\/script>';
    const csp = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' \'unsafe-eval\'; style-src \'unsafe-inline\'; img-src data: blob:; font-src data:; media-src data: blob:">';
    const esc = (s) => String(s).replace(/<\/script/gi, '<\\/script');
    if (kind === 'js') return '<!doctype html><html><head><meta charset="utf-8">' + csp + bridge + '</head><body><script>' + esc(o.js) + '\n<\/script></body></html>';
    return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' + csp + bridge + '<style>' + String(o.css).replace(/<\/style/gi, '') + '</style></head><body>' + o.html + '<script>' + esc(o.js) + '\n<\/script></body></html>';
  }
  function mountPlayground(root, id, kind) {
    const spec = {
      defaults: Object.assign({ auto: true }, PG[kind]),
      fields: kind === 'js' ? [{ type: 'area', key: 'js', label: 'JavaScript', rows: 12 }] : [{ type: 'area', key: 'html', label: 'HTML', rows: 6 }, { type: 'area', key: 'css', label: 'CSS', rows: 5 }, { type: 'area', key: 'js', label: 'JavaScript', rows: 5 }],
      controls: [{ type: 'check', key: 'auto', label: 'Run as I type' }],
      note: 'Your code runs in a sealed frame: it cannot see this site, your files or other tabs, and it cannot load anything from the internet (no outside scripts, fonts, pictures or fetch). Your last code is kept on this device.',
      setup(api, card) {
        const run = btn('play', 'Run', () => go(true), true), con = h('div', { class: 'dv-con', 'aria-live': 'polite' });
        const frame = h('iframe', { class: 'dv-frame', sandbox: 'allow-scripts allow-modals', title: 'Result', referrerpolicy: 'no-referrer', style: kind === 'js' ? 'position:absolute;left:-9999px;width:10px;height:10px;opacity:0;pointer-events:none' : '', 'aria-hidden': kind === 'js' ? 'true' : null, tabindex: kind === 'js' ? '-1' : null });
        let token = '';
        const add = (level, text) => { const line = h('div', { class: level === 'error' ? 'e' : level === 'warn' ? 'w' : level === 'info' || level === 'debug' ? 'i' : '' }, (level === 'error' ? '✖ ' : level === 'warn' ? '⚠ ' : '› ') + text); con.appendChild(line); con.scrollTop = con.scrollHeight; };
        const onMsg = (e) => { if (!card.isConnected) { removeEventListener('message', onMsg); return; } if (e.source !== frame.contentWindow || !e.data || e.data.pwpg !== token) return; if (e.data.level === 'clear') PW.clear(con); else add(e.data.level, String(e.data.text).slice(0, 20000)); };
        addEventListener('message', onMsg);
        const go = (force) => { if (!force && !api.opts.auto) return; token = Math.random().toString(36).slice(2); PW.clear(con); frame.srcdoc = pgDoc(kind, api.opts, token); };
        api.go = go;
        card.insertBefore(h('div', null, h('div', { class: 'tk-actions' }, run, btn('download', 'Save as .html', () => save(pgDoc(kind, api.opts, 'x').replace(/<script>\(function\(\)\{var T=[\s\S]*?<\/script>/, ''), kind === 'js' ? 'script.html' : 'page.html', 'text/html')), btn('rotate-ccw', 'Start over', () => { Object.assign(api.opts, PG[kind]); card.querySelectorAll('textarea').forEach((t, i) => { t.value = api.opts[spec.fields[i].key]; }); go(true); })), frame, h('span', { class: 'tk-lab' }, 'Console'), con), card.lastChild);
      },
      render(o, out, api) { if (api.go) api.go(!api.started); api.started = true; },
    };
    return mountForm(root, id, spec);
  }

  let morseCtx = null;
  function playMorse(code) {
    try {
      morseCtx = morseCtx || new (window.AudioContext || window.webkitAudioContext)();
      const ctx = morseCtx, unit = 0.08; let t = ctx.currentTime + 0.05;
      const osc = ctx.createOscillator(), g = ctx.createGain(); osc.frequency.value = 650; g.gain.value = 0; osc.connect(g).connect(ctx.destination); osc.start(t);
      for (const ch of code.slice(0, 600)) {
        if (ch === '.' || ch === '-') { const d = ch === '.' ? unit : unit * 3; g.gain.setValueAtTime(0.25, t); g.gain.setValueAtTime(0, t + d); t += d + unit; }
        else if (ch === ' ') t += unit * 2; else if (ch === '/') t += unit * 2;
      }
      osc.stop(t + 0.1);
    } catch (e) { PW.toast('Sound is not available here', 'error'); }
  }

  const NEEDS_API = /^(curl-converter|curl-generator|fetch-generator|axios-generator|httpie-generator)$/;
  let registered = false;
  async function mount(root, id) {
    await PW.loadScript(CORE); init();
    if (FORM_TOOLS[id]) {
      const f = FORM_TOOLS[id];
      return f.playground ? mountPlayground(root, id, f.playground) : mountForm(root, id, f);
    }
    if (NEEDS_API.test(id)) await PW.loadScript(API);
    if (id === 'yaml-formatter' && !window.jsyaml) await PW.loadScript(YAML);
    await PW.loadScript(TEXT);
    if (!registered || !PW.textKit.TOOLS[id]) {
      if (NEEDS_API.test(id)) { const L = LANG_OPTS(); ['curl-converter', 'curl-generator', 'fetch-generator', 'axios-generator', 'httpie-generator'].forEach((k) => { TEXT_TOOLS[k].mainControls[0].options = L; }); }
      for (const k in TEXT_TOOLS) if (TEXT_TOOLS[k]) PW.textKit.TOOLS[k] = TEXT_TOOLS[k];
      registered = true;
    }
    css();
    root.classList.add('dv');
    return PW.textKit.mount(root, id);
  }

  /* Self-test: render the tool's example into a loose element and check it worked. */
  async function selfTest(id, check) {
    await PW.loadScript(CORE); init();
    if (NEEDS_API.test(id)) { await PW.loadScript(API); const L = LANG_OPTS(); for (const k in TEXT_TOOLS) (TEXT_TOOLS[k].mainControls || []).forEach((c) => { if (c.key === 'lang') c.options = L; }); }
    if (id === 'yaml-formatter' && !window.jsyaml) await PW.loadScript(YAML);
    const out = document.createElement('div');
    const t = TEXT_TOOLS[id], f = FORM_TOOLS[id];
    let ok = true;
    try {
      if (t) t.render(t.sample || '', Object.assign({}, t.defaults), out, '', {});
      else if (f && f.playground) ok = /Content-Security-Policy/.test(pgDoc(f.playground, PG[f.playground], 'x'));
      else if (f && !/browser-info|keyboard-tester/.test(id)) f.render(Object.assign({}, f.defaults), out, { opts: {}, root: out, render() {}, grid: document.createElement('div') });
    } catch (e) { ok = false; }
    ok = ok && !out.querySelector('.tk-err');
    const res = [{ name: 'example works', ok }, { name: 'has a screen', ok: !!(t || f) }];
    if (check) { let c = false; try { c = !!check(C); } catch (e) { c = false; } res.unshift({ name: 'core', ok: c }); }
    return res;
  }
  // LANG_OPTS needs the API kit; until it loads the generators hold an empty list that mount() fills in.
  PW.devKit = { mount, init, selfTest, TEXT_TOOLS, FORM_TOOLS, store, pgDoc };
})(window.PW);
