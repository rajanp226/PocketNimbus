/* Design kit: the screens for the Design tools. The maths lives in tools/_design-core.js.
 * Everything runs in this browser. Only option choices (sizes, colours, units and the like) are kept on
 * this device (localStorage pw:design:*). Files and text you add are never saved or uploaded. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js';
  const h = (...x) => PW.h(...x);
  let D = PW.designCore || null;
  const store = {
    get(k, d) { try { const v = localStorage.getItem('pw:design:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('pw:design:' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };
  // Like el.append, but skips null and false (the DOM would write them out as text).
  const put = (el, ...kids) => { for (const k of kids.flat(9)) if (k != null && k !== false) el.appendChild(k instanceof Node ? k : document.createTextNode(String(k))); return el; };
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function css() {
    if (document.getElementById('design-css')) return;
    document.head.appendChild(h('style', { id: 'design-css' }, `
    .dk-card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-lg); padding: 14px; box-shadow: var(--sh-1); }
    .dk-card + .dk-card { margin-top: 12px; }
    .dk-lab { display: block; font-size: 12.5px; color: var(--muted); margin: 10px 0 4px; }
    .dk-in { width: 100%; font-size: 16px; }
    textarea.dk-in { min-height: 150px; resize: vertical; line-height: 1.45; font-family: var(--mono); font-size: 13.5px; }
    .dk-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-top: 10px; }
    .dk-row .grow { flex: 1; min-width: 0; }
    .dk-colr { display: flex; gap: 6px; align-items: center; }
    .dk-colr input[type=color] { width: 44px; height: 40px; padding: 2px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); flex: none; }
    .dk-stage { position: relative; min-height: 260px; border-radius: var(--r); border: 1px solid var(--line); display: grid; place-items: center; padding: 28px 16px; overflow: hidden; background: #f4f2ee; }
    .dk-stage.checker { background-color: #fff; background-image: linear-gradient(45deg, #eee 25%, transparent 25%), linear-gradient(-45deg, #eee 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #eee 75%), linear-gradient(-45deg, transparent 75%, #eee 75%); background-size: 20px 20px; background-position: 0 0, 0 10px, 10px -10px, -10px 0; }
    .dk-stage.colorful { background: radial-gradient(circle at 20% 25%, #ff6b6b 0 18%, transparent 19%), radial-gradient(circle at 80% 70%, #4dabf7 0 22%, transparent 23%), radial-gradient(circle at 65% 20%, #ffd43b 0 12%, transparent 13%), linear-gradient(135deg, #845ef7, #20c997); }
    .dk-code { position: relative; margin-top: 12px; }
    .dk-code pre { margin: 0; font-family: var(--mono); font-size: 13px; line-height: 1.5; background: var(--paper-2, #f6f4ef); border: 1px solid var(--line); border-radius: var(--r); padding: 12px 14px; overflow: auto; max-height: 340px; white-space: pre-wrap; word-break: break-word; user-select: text; -webkit-user-select: text; }
    .dk-code .dk-code-h { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; font-size: 12.5px; color: var(--muted); }
    .dk-code .dk-code-h span { flex: 1; }
    .dk-sw { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 8px; margin-top: 10px; }
    .dk-sw button { border: 1px solid rgba(0,0,0,.08); border-radius: 12px; min-height: 84px; padding: 8px; font: 600 12.5px/1.3 var(--mono); text-align: left; display: flex; flex-direction: column; justify-content: flex-end; cursor: pointer; }
    .dk-sw button small { font-weight: 400; opacity: .8; }
    .dk-big { font-family: var(--mono); font-size: clamp(22px, 6vw, 34px); font-weight: 600; line-height: 1.2; word-break: break-all; }
    .dk-meta { font-size: 13px; color: var(--muted); margin: 8px 0 0; line-height: 1.5; }
    .dk-list { display: grid; gap: 6px; margin-top: 10px; }
    .dk-item { display: flex; gap: 8px; align-items: center; }
    .dk-item b { width: 74px; flex: none; font-size: 12.5px; color: var(--muted); font-weight: 600; }
    .dk-item code { flex: 1; min-width: 0; font-family: var(--mono); font-size: 13.5px; background: var(--paper-2, #f6f4ef); border: 1px solid var(--line); border-radius: 10px; padding: 8px 10px; word-break: break-all; user-select: all; -webkit-user-select: all; }
    .dk-table { width: 100%; border-collapse: collapse; font-size: 13.5px; margin-top: 10px; }
    .dk-table th, .dk-table td { text-align: left; padding: 7px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
    .dk-table th { font-weight: 600; color: var(--muted); font-size: 12.5px; }
    .dk-table td.m { font-family: var(--mono); white-space: nowrap; }
    .dk-scroll { overflow-x: auto; }
    .dk-pass { color: var(--pine-ink, #1f6b4f); font-weight: 700; } .dk-fail { color: #b3261e; font-weight: 700; }
    .dk-tag { display: inline-block; border: 1px solid var(--line); border-radius: 999px; padding: 2px 9px; font-size: 12px; margin: 3px 4px 0 0; font-family: var(--mono); }
    .dk-seg { display: inline-flex; flex-wrap: wrap; border: 1px solid var(--line); border-radius: 999px; padding: 3px; gap: 2px; background: var(--surface-2); }
    .dk-seg button { border: 0; background: none; padding: 7px 14px; border-radius: 999px; font: inherit; font-size: 14px; cursor: pointer; color: var(--ink-2); min-height: 36px; }
    .dk-seg button.on { background: var(--ink); color: var(--paper, #fff); }
    label.dk-chk { display: flex; gap: 8px; align-items: center; margin: 8px 0; font-size: 14px; }
    .dk-prev img { max-width: 100%; max-height: 320px; display: block; margin: 0 auto; }
    .dk-two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    @media (max-width: 560px) { .dk-two { grid-template-columns: 1fr; } }
    .dk-glyphs { display: grid; grid-template-columns: repeat(auto-fill, minmax(48px, 1fr)); gap: 4px; margin-top: 10px; }
    .dk-glyphs span { border: 1px solid var(--line); border-radius: 8px; height: 52px; display: grid; place-items: center; font-size: 24px; overflow: hidden; }
    .dk-bar { height: 14px; background: var(--ink); border-radius: 4px; opacity: .8; }
    .dk-frame { width: 100%; height: 420px; border: 1px solid var(--line); border-radius: var(--r); background: #fff; display: block; margin: 0 auto; }
    textarea.dk-in, .dk-code pre, .dk-item code, .dk-tree, .dk-big { font-variant-ligatures: none; font-feature-settings: 'liga' 0, 'calt' 0; }
    .dk-tree { font-family: var(--mono); font-size: 12.5px; white-space: pre; overflow: auto; max-height: 300px; background: var(--paper-2, #f6f4ef); border: 1px solid var(--line); border-radius: var(--r); padding: 10px; }
    `));
  }
  async function copyText(t) {
    if (!t) return;
    const fallback = () => { const ta = h('textarea', { style: 'position:fixed;top:0;left:0;opacity:0' }); ta.value = t; document.body.appendChild(ta); ta.focus(); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ } ta.remove(); return ok; };
    try { await navigator.clipboard.writeText(t); PW.toast('Copied'); } catch (e) { if (fallback()) PW.toast('Copied'); else PW.toast('Could not copy. Select the text and copy it.', 'error'); }
  }
  const btn = (icon, label, onClick, primary) => { const b = h('button', { type: 'button', class: 'btn' + (primary ? ' btn-primary' : '') }, PW.icon(icon, 16), label || ''); if (!label) b.setAttribute('aria-label', icon === 'copy' ? 'Copy' : icon); b.addEventListener('click', onClick); return b; };
  const copyBtn = (get, label) => btn('copy', label, () => copyText(typeof get === 'function' ? get() : get), !!label);
  const saveBlob = (blob, name) => PW.download(blob, name);
  const saveText = (text, name, type) => saveBlob(new Blob([text], { type: type || 'text/plain' }), name);
  const errBox = (msg) => h('div', { class: 'tool-error' }, PW.icon('circle-alert', 18), h('span', null, msg));
  const card = (...kids) => h('div', { class: 'dk-card' }, ...kids);
  // A code block with a Copy button (and Save when a file name is given).
  function codeBox(title, fileName, type) {
    const pre = h('pre'); let text = '';
    const save = fileName ? btn('download', '', () => saveText(text, fileName, type)) : null;
    if (save) save.setAttribute('aria-label', 'Save');
    const el = h('div', { class: 'dk-code' }, h('div', { class: 'dk-code-h' }, h('span', null, title), copyBtn(() => text, 'Copy'), save), pre);
    return { el, set(t) { text = t; pre.textContent = t; } };
  }
  const table = (head, rows) => h('div', { class: 'dk-scroll' }, h('table', { class: 'dk-table' }, head ? h('thead', null, h('tr', null, ...head.map((x) => h('th', null, x)))) : null, h('tbody', null, ...rows.map((r) => h('tr', null, ...r.map((c, i) => (c instanceof Node ? h('td', null, c) : h('td', { class: i ? 'm' : '' }, String(c)))))))));
  const item = (label, value) => h('div', { class: 'dk-item' }, h('b', null, label), h('code', null, value), copyBtn(value));
  const seg = (options, value, onPick) => { const wrap = h('div', { class: 'dk-seg', role: 'group' }); const draw = (v) => { PW.clear(wrap); options.forEach(([k, l]) => { const b = h('button', { type: 'button', class: k === v ? 'on' : '' }, l); b.addEventListener('click', () => { draw(k); onPick(k); }); wrap.appendChild(b); }); }; draw(value); return wrap; };
  // Adds ".dkp " in front of every selector, so preview styles stay inside the preview.
  const scope = (cssText) => cssText.replace(/(^|\})(\s*)([^{}@]+)\{/g, (m, a, ws, sel) => a + ws + sel.split(',').map((s) => '.dkp ' + s.trim()).join(', ') + ' {');

  /* ---------- panel controls ---------- */
  function colorField(value, onSet, label) {
    const toHex6 = (v) => { const c = D.parseColor(v); return c ? D.toHex(c) : '#000000'; };
    const pick = h('input', { type: 'color', 'aria-label': label }); pick.value = toHex6(value);
    const txt = h('input', { type: 'text', class: 'input dk-in', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': label + ' (any CSS colour)' }); txt.value = value;
    pick.addEventListener('input', () => { txt.value = pick.value; onSet(pick.value); });
    txt.addEventListener('input', PW.debounce(() => { if (D.parseColor(txt.value)) { pick.value = toHex6(txt.value); onSet(txt.value.trim()); txt.style.borderColor = ''; } else txt.style.borderColor = '#d33'; }, 200));
    return h('div', { class: 'dk-colr' }, pick, txt);
  }
  function buildPanel(panel, spec, opts, onChange) {
    for (const c of spec.controls || []) {
      if (c.when && !c.when(opts)) continue;
      const lab = typeof c.label === 'function' ? c.label(opts) : c.label;
      if (c.type === 'check') {
        const el = h('input', { type: 'checkbox' }); el.checked = !!opts[c.key];
        el.addEventListener('change', () => { opts[c.key] = el.checked; onChange(c.key, true); });
        panel.appendChild(h('label', { class: 'dk-chk' }, el, lab));
      } else if (c.type === 'select') {
        const el = h('select', { class: 'input dk-in', 'aria-label': lab }, ...c.options.map(([v, l]) => h('option', { value: String(v) }, l)));
        el.value = String(opts[c.key]);
        el.addEventListener('change', () => { opts[c.key] = typeof c.options[0][0] === 'number' ? Number(el.value) : el.value; onChange(c.key, true); });
        panel.appendChild(h('div', null, h('span', { class: 'dk-lab' }, lab), el));
      } else if (c.type === 'number') {
        const el = h('input', { type: 'number', class: 'input dk-in', min: c.min, max: c.max, step: c.step || 1, inputmode: 'decimal', 'aria-label': lab });
        el.value = opts[c.key];
        const range = c.range != null ? h('input', { type: 'range', min: c.rmin != null ? c.rmin : c.min, max: c.range, step: c.step || 1, 'aria-label': lab, style: 'width:100%' }) : null;
        if (range) range.value = opts[c.key];
        const set = (v, from) => { v = Math.max(c.min, Math.min(c.max, +v)); if (!isFinite(v)) return; opts[c.key] = v; if (from !== el) el.value = v; if (range && from !== range) range.value = v; onChange(c.key); };
        el.addEventListener('change', () => set(el.value === '' ? c.min : el.value, null));
        el.addEventListener('input', () => { if (el.value !== '' && +el.value >= c.min && +el.value <= c.max) set(el.value, el); });
        if (range) range.addEventListener('input', () => set(range.value, range));
        panel.appendChild(h('div', null, h('span', { class: 'dk-lab' }, lab + (c.unit ? ' (' + c.unit + ')' : '')), el, range));
      } else if (c.type === 'color') {
        panel.appendChild(h('div', null, h('span', { class: 'dk-lab' }, lab), colorField(opts[c.key], (v) => { opts[c.key] = v; onChange(c.key); }, lab)));
      } else if (c.type === 'text') {
        const el = h('input', { type: 'text', class: 'input dk-in', placeholder: c.placeholder || '', autocomplete: 'off', spellcheck: 'false', 'aria-label': lab });
        el.value = opts[c.key] == null ? '' : opts[c.key];
        el.addEventListener('input', PW.debounce(() => { opts[c.key] = el.value; onChange(c.key); }, 150));
        panel.appendChild(h('div', null, h('span', { class: 'dk-lab' }, lab), el));
      }
    }
    if (spec.note) panel.appendChild(h('p', { class: 'dk-meta' }, spec.note));
    panel.appendChild(h('p', { class: 'dk-meta' }, 'Made in your browser. Nothing is uploaded.'));
  }
  function mountTool(root, id, spec) {
    css();
    const opts = Object.assign({}, spec.defaults || {}, spec.noStore ? {} : store.get(id, {}));
    const api = { opts, id };
    PW.shell(root, { start: true, stage: false, mode: 'file', panelTitle: spec.panelTitle || 'Options', onReady(s) {
      const out = h('div');
      s.main.appendChild(out);
      api.out = out; api.main = s.main; api.panel = s.panelBody;
      api.redrawPanel = () => { PW.clear(s.panelBody); buildPanel(s.panelBody, spec, opts, (key, picked) => { if (!spec.noStore) store.set(id, Object.fromEntries(Object.entries(opts).filter(([k]) => !(spec.keep || []).includes(k)))); if (picked && (spec.controls || []).some((c) => c.when)) api.redrawPanel(); safe(key); }); };
      const safe = (key) => { try { api.update(key); } catch (e) { if (api.err) { PW.clear(api.err); api.err.appendChild(errBox(e.message)); } else PW.toast(e.message, 'error'); } };
      api.set = (k, v) => { opts[k] = v; if (!spec.noStore) store.set(id, opts); api.redrawPanel(); safe(k); };
      api.update = () => {};
      spec.mount(api);
      api.redrawPanel();
      safe();
    } });
    return api;
  }

  /* ---------- a CSS maker: live preview + code ---------- */
  function cssMaker(spec) {
    return Object.assign({}, spec, {
      mount(api) {
        const stage = h('div', { class: 'dk-stage' }), styleEl = h('style'), host = h('div', { class: 'dkp' }), err = h('div');
        put(stage, styleEl, host);
        const cssBox = codeBox('CSS', null), htmlBox = spec.html ? codeBox('HTML', null) : null;
        const extra = h('div', { class: 'dk-row' });
        api.err = err;
        put(api.out, card(stage, err, cssBox.el, htmlBox ? htmlBox.el : null, extra));
        if (spec.actions) spec.actions(api, extra);
        api.update = () => {
          PW.clear(err);
          const r = spec.build(api.opts, api);
          stage.className = 'dk-stage ' + (r.stage || spec.stage || '');
          stage.style.background = r.stageBg || '';
          styleEl.textContent = scope(r.previewCss || r.css);
          host.innerHTML = r.html;
          cssBox.set(r.css);
          if (htmlBox) htmlBox.set(r.htmlOut || r.html);
          api.last = r;
        };
      },
    });
  }
  const decls = (list, ind) => list.map(([k, v]) => (ind || '  ') + k + ': ' + v + ';').join('\n');
  const rule = (sel, list) => sel + ' {\n' + decls(list) + '\n}';
  const n = (k, label, min, max, range, extra) => Object.assign({ type: 'number', key: k, label, min, max, range }, extra || {});
  const col = (k, label, when) => ({ type: 'color', key: k, label, when });
  const sel = (k, label, options, when) => ({ type: 'select', key: k, label, options, when });
  const chk = (k, label, when) => ({ type: 'check', key: k, label, when });
  const txt = (k, label, placeholder) => ({ type: 'text', key: k, label, placeholder });

  // Draws a CSS-style linear, radial or conic gradient on a canvas, for PNG downloads.
  function gradientCanvas(o, W, H) {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d');
    const posMap = { center: [0.5, 0.5], top: [0.5, 0], bottom: [0.5, 1], left: [0, 0.5], right: [1, 0.5], 'top left': [0, 0], 'top right': [1, 0], 'bottom left': [0, 1], 'bottom right': [1, 1] };
    const [px, py] = (posMap[o.at] || [0.5, 0.5]).map((v, i) => v * (i ? H : W));
    let g;
    if (o.type === 'radial') { const r = Math.max(Math.hypot(px, py), Math.hypot(W - px, py), Math.hypot(px, H - py), Math.hypot(W - px, H - py)); g = ctx.createRadialGradient(px, py, 0, px, py, r); if (o.shape === 'ellipse') { ctx.translate(px, py); ctx.scale(1, H / W); ctx.translate(-px, -py); g = ctx.createRadialGradient(px, py, 0, px, py, r * W / Math.max(W, H)); } }
    else if (o.type === 'conic') { if (!ctx.createConicGradient) throw new Error('This browser cannot draw conic gradients as PNG. The CSS still works.'); g = ctx.createConicGradient((o.angle - 90) * Math.PI / 180, px, py); }
    else { const a = (o.angle | 0) * Math.PI / 180, len = Math.abs(W * Math.sin(a)) + Math.abs(H * Math.cos(a)), dx = Math.sin(a) * len / 2, dy = -Math.cos(a) * len / 2; g = ctx.createLinearGradient(W / 2 - dx, H / 2 - dy, W / 2 + dx, H / 2 + dy); }
    const cnt = Math.max(2, Math.min(5, o.count | 0));
    for (let i = 1; i <= cnt; i++) { const p = o.positions ? (+o['p' + i] || 0) / 100 : (i - 1) / (cnt - 1); g.addColorStop(Math.max(0, Math.min(1, p)), D.toHex(D.parseColor(o['c' + i]) || { r: 0, g: 0, b: 0 }, true)); }
    ctx.fillStyle = g; ctx.fillRect(-W, -H, W * 3, H * 3);
    return cv;
  }
  const randomHex = () => '#' + Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, '0')).join('');
  const randomNice = () => D.toHex(D.oklchToRgb(0.55 + Math.random() * 0.25, 0.1 + Math.random() * 0.1, Math.random() * 360));

  /* ---------- text and file input for SVG and CSS tools ---------- */
  function sourceInput(api, o) {
    const ta = h('textarea', { class: 'input dk-in', rows: o.rows || 10, spellcheck: 'false', autocapitalize: 'off', placeholder: o.placeholder || '' });
    ta.value = api.src != null ? api.src : o.example || '';
    const open = btn('folder-open', 'Open ' + PW.ui.fileKind(o.accept).one, async () => {
      const f = (await PW.ui.pickFiles({ accept: o.accept }))[0]; if (!f) return;
      if (f.size > (o.maxBytes || 20e6)) { PW.toast('That file is too big for this tool.', 'error'); return; }
      ta.value = await f.text(); api.fileName = f.name.replace(/\.[^.]+$/, ''); fire();
    });
    const ex = btn('sparkles', 'Example', () => { ta.value = o.example; api.fileName = null; fire(); });
    const clear = btn('x', 'Clear', () => { ta.value = ''; fire(); });
    const fire = () => { api.src = ta.value; api.update(); };
    ta.addEventListener('input', PW.debounce(fire, 250));
    api.src = ta.value;
    return card(h('span', { class: 'dk-lab', style: 'margin-top:0' }, o.label), ta, h('div', { class: 'dk-row' }, open, ex, clear));
  }
  const svgImg = (src) => { const url = URL.createObjectURL(new Blob([src], { type: 'image/svg+xml' })); const img = h('img', { alt: 'SVG preview' }); img.onload = () => setTimeout(() => URL.revokeObjectURL(url), 1000); img.onerror = () => URL.revokeObjectURL(url); img.src = url; return img; };
  async function svgToBlob(src, scale, type, bg) {
    const { w, h: hh } = D.svgSize(src), W = Math.max(1, Math.round(w * scale)), H = Math.max(1, Math.round(hh * scale));
    if (W * H > 16777216) throw new Error('That is too big to draw. Try a smaller scale.');
    const url = URL.createObjectURL(new Blob([src], { type: 'image/svg+xml' }));
    try {
      const img = new Image(); img.decoding = 'sync';
      await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('The browser could not draw this SVG. Check it has an xmlns="http://www.w3.org/2000/svg" setting.')); img.src = url; });
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d');
      if (bg || type !== 'png') { ctx.fillStyle = bg || '#ffffff'; ctx.fillRect(0, 0, W, H); }
      ctx.drawImage(img, 0, 0, W, H);
      return { blob: await PW.encode(cv, type === 'jpeg' ? 'jpeg' : type, { quality: 0.92 }), W, H };
    } finally { URL.revokeObjectURL(url); }
  }
  const EXAMPLE_SVG = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!-- Created with an editor -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" width="240" height="240" viewBox="0 0 240 240" inkscape:version="1.3">
  <metadata id="metadata1">Example file</metadata>
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#7c3aed"/>
      <stop offset="1.000000" stop-color="#ec4899"/>
    </linearGradient>
  </defs>
  <g id="layer1" inkscape:label="Layer 1">
    <g>
      <rect id="bg" x="0.000000" y="0.000000" width="240.000000" height="240.000000" rx="48.000000" fill="url(#sky)"/>
      <path id="path12" d="M 60.123456 150.000000 L 100.500000 95.250000 L 130.000000 130.000000 L 150.750000 110.000000 L 185.000000 150.000000 Z" fill="#ffffff" fill-opacity="0.9"/>
      <circle id="sun" cx="165.000000" cy="75.000000" r="18.000000" fill="#fde68a"/>
    </g>
    <g></g>
  </g>
</svg>`;

  // SVG views shared by the SVG tools.
  function svgOptimizeView(api, box) {
    const o = api.opts, r = D.optimizeSvg(api.src, { comments: o.comments, metadata: o.metadata, editor: o.editor, titles: o.titles, emptyGroups: o.emptyGroups, unusedIds: o.unusedIds, precision: o.precision, xmlDecl: o.xmlDecl, pretty: o.pretty });
    const saved = r.before - r.after, pct = r.before ? saved / r.before * 100 : 0;
    const code = codeBox('Optimized SVG', (api.fileName || 'image') + '.min.svg', 'image/svg+xml'); code.set(r.out);
    const changes = Object.entries(r.log).map(([k, v]) => k + ': ' + v);
    put(box, 
      card(h('div', { class: 'dk-big' }, PW.formatBytes(r.before) + ' → ' + PW.formatBytes(r.after)),
        h('p', { class: 'dk-meta' }, saved > 0 ? 'Smaller by ' + PW.formatBytes(saved) + ' (' + pct.toFixed(1) + '%).' : 'Already lean: nothing to take out with these options.'),
        changes.length ? h('p', { class: 'dk-meta' }, 'Taken out or simplified: ' + changes.join(', ') + '.') : null,
        h('div', { class: 'dk-two', style: 'margin-top:10px' }, h('div', null, h('span', { class: 'dk-lab' }, 'Before'), h('div', { class: 'dk-stage checker dk-prev', style: 'min-height:160px' }, svgImg(api.src))), h('div', null, h('span', { class: 'dk-lab' }, 'After'), h('div', { class: 'dk-stage checker dk-prev', style: 'min-height:160px' }, svgImg(r.out)))),
        h('p', { class: 'dk-meta' }, 'Check that both look the same. If something moved, raise the decimal places.'),
        code.el));
    return r;
  }
  function svgInspectView(api, box) {
    const r = D.inspectSvg(api.src);
    const rows = [['File size', PW.formatBytes(r.size)], ['viewBox', r.viewBox || 'none'], ['Width × height', (r.width || 'not set') + ' × ' + (r.height || 'not set')], ['Elements', r.nodes], ['Paths', r.paths + (r.paths ? ' (' + r.cmds + ' drawing commands)' : '')], ['Embedded images', r.images], ['Text characters', r.textChars], ['ids', r.ids.length ? r.ids.slice(0, 30).join(', ') + (r.ids.length > 30 ? ' and ' + (r.ids.length - 30) + ' more' : '') : 'none'], ['Fonts', r.fonts.join(', ') || 'none named']];
    put(box, card(
      r.warn.length ? h('div', { class: 'tool-error', style: 'margin-bottom:10px' }, PW.icon('triangle-alert', 18), h('span', null, r.warn.join(' '))) : h('p', { class: 'dk-meta', style: 'margin-top:0' }, 'No scripts, event handlers or web links found.'),
      table(null, rows),
      h('span', { class: 'dk-lab' }, 'Elements by type'), h('div', null, ...Object.entries(r.counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => h('span', { class: 'dk-tag' }, k + ' ' + v))),
      r.colors.length ? [h('span', { class: 'dk-lab' }, 'Colours used'), h('div', { class: 'dk-sw' }, ...r.colors.slice(0, 40).map(([c, k]) => { const p = D.parseColor(c); const b = h('button', { type: 'button', style: { background: c, color: p ? D.textOn(p) : '#000' }, title: 'Copy ' + c }, c, h('small', null, k + '×')); b.addEventListener('click', () => copyText(c)); return b; }))] : null,
      h('span', { class: 'dk-lab' }, 'Tree'), h('div', { class: 'dk-tree' }, r.tree.join('\n') + (r.tree.length > 400 ? '\n…' : ''))));
    return r;
  }
  function svgExportView(api, box) {
    const size = D.svgSize(api.src), o = api.opts;
    const b64 = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(api.src)));
    const uri = D.svgUrl(api.src).slice(5, -2);
    const go = (type) => btn('download', type.toUpperCase(), async () => { try { const r = await svgToBlob(api.src, o.scale || 2, type, o.bg ? o.bgColor : null); saveBlob(r.blob, (api.fileName || 'image') + '.' + (type === 'jpeg' ? 'jpg' : type)); } catch (e) { PW.toast(e.message, 'error'); } }, type === 'png');
    put(box, card(h('div', { class: 'dk-stage checker dk-prev' }, svgImg(api.src)),
      h('p', { class: 'dk-meta' }, 'Draws at ' + Math.round(size.w) + ' × ' + Math.round(size.h) + '. Downloads at ' + (o.scale || 2) + '×: ' + Math.round(size.w * (o.scale || 2)) + ' × ' + Math.round(size.h * (o.scale || 2)) + ' pixels.'),
      h('div', { class: 'dk-row' }, go('png'), go('jpeg'), go('webp'), btn('download', 'SVG', () => saveText(api.src, (api.fileName || 'image') + '.svg', 'image/svg+xml'))),
      h('div', { class: 'dk-list' }, item('Data URI', uri), item('Base64', b64), item('CSS', 'background-image: ' + D.svgUrl(api.src) + ';'), item('<img>', '<img src="' + uri.replace(/"/g, '&quot;') + '" alt="">'))));
  }
  const SVG_OPT_CONTROLS = [
    chk('comments', 'Remove comments'), chk('metadata', 'Remove metadata'), chk('editor', 'Remove editor leftovers (Inkscape, Illustrator, Sketch, Figma)'),
    chk('xmlDecl', 'Remove the <?xml?> and doctype lines'), chk('emptyGroups', 'Remove empty and pointless groups'), chk('unusedIds', 'Remove ids nothing uses'),
    chk('titles', 'Remove title and description (screen readers use these)'), n('precision', 'Decimal places for numbers', 0, 8, 8, { rmin: 0 }), chk('pretty', 'Keep it readable (indented)'),
  ];
  const SVG_OPT_DEFAULTS = { comments: true, metadata: true, editor: true, xmlDecl: true, emptyGroups: true, unusedIds: true, titles: false, precision: 3, pretty: false };
  function svgTool(view, controls, defaults, extra) {
    return Object.assign({ defaults, controls, mount(api) {
      const box = h('div', { style: 'margin-top:12px' });
      put(api.out, sourceInput(api, { label: 'Paste SVG code or open an .svg file', accept: '.svg,image/svg+xml', example: EXAMPLE_SVG, placeholder: '<svg …>' }), box);
      api.update = () => { PW.clear(box); if (!api.src.trim()) { box.appendChild(h('p', { class: 'dk-meta' }, 'Paste an SVG above, open a file, or try the example.')); return; } try { view(api, box); } catch (e) { box.appendChild(errBox(e.message)); } };
    } }, extra);
  }

  /* ---------- fonts ---------- */
  const STACKS = [
    ['system', 'System UI', 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'],
    ['instrument', 'Instrument Sans (in this site)', '"Instrument Sans", system-ui, sans-serif'],
    ['fraunces', 'Fraunces (in this site)', 'Fraunces, Georgia, serif'],
    ['anton', 'Anton (in this site)', 'Anton, Impact, "Arial Narrow", sans-serif'],
    ['caveat', 'Caveat (in this site)', 'Caveat, "Bradley Hand", cursive'],
    ['jetbrains', 'JetBrains Mono (in this site)', '"JetBrains Mono", ui-monospace, Menlo, monospace'],
    ['helvetica', 'Helvetica Neue', '"Helvetica Neue", Helvetica, Arial, sans-serif'],
    ['avenir', 'Avenir Next', '"Avenir Next", Avenir, "Segoe UI", sans-serif'],
    ['futura', 'Futura', 'Futura, "Century Gothic", "Trebuchet MS", sans-serif'],
    ['gill', 'Gill Sans', '"Gill Sans", "Gill Sans MT", Calibri, sans-serif'],
    ['optima', 'Optima', 'Optima, Candara, "Segoe UI", sans-serif'],
    ['verdana', 'Verdana', 'Verdana, Geneva, sans-serif'],
    ['trebuchet', 'Trebuchet MS', '"Trebuchet MS", "Lucida Grande", sans-serif'],
    ['rounded', 'Rounded', 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", sans-serif'],
    ['georgia', 'Georgia', 'Georgia, "Times New Roman", serif'],
    ['charter', 'Charter', 'Charter, "Bitstream Charter", "Sitka Text", Cambria, serif'],
    ['iowan', 'Iowan Old Style', '"Iowan Old Style", "Palatino Linotype", Palatino, serif'],
    ['palatino', 'Palatino', 'Palatino, "Palatino Linotype", "Book Antiqua", serif'],
    ['baskerville', 'Baskerville', 'Baskerville, "Baskerville Old Face", Georgia, serif'],
    ['didot', 'Didot', 'Didot, "Bodoni 72", "Bodoni MT", serif'],
    ['times', 'Times New Roman', '"Times New Roman", Times, serif'],
    ['rockwell', 'Rockwell', 'Rockwell, "Rockwell Nova", "Roboto Slab", serif'],
    ['typewriter', 'American Typewriter', '"American Typewriter", "Courier New", serif'],
    ['mono', 'Monospace', 'ui-monospace, Menlo, Consolas, "Courier New", monospace'],
    ['own1', 'My font file (headings)', '"PW Own Heading", system-ui, sans-serif'],
    ['own2', 'My font file (text)', '"PW Own Body", system-ui, sans-serif'],
  ];
  const PAIRS = [['', 'Pick a ready pair…'], ['didot|avenir', 'Didot + Avenir Next'], ['fraunces|instrument', 'Fraunces + Instrument Sans'], ['futura|baskerville', 'Futura + Baskerville'], ['georgia|verdana', 'Georgia + Verdana'], ['charter|system', 'Charter + System UI'], ['gill|iowan', 'Gill Sans + Iowan Old Style'], ['anton|georgia', 'Anton + Georgia'], ['rockwell|helvetica', 'Rockwell + Helvetica Neue'], ['jetbrains|system', 'JetBrains Mono + System UI'], ['optima|palatino', 'Optima + Palatino']];
  const stackOf = (k) => (STACKS.find((s) => s[0] === k) || STACKS[0])[2];
  // True when the first font in the stack is on this device (or is built into this site).
  function hasFont(stack) {
    const first = stack.split(',')[0].trim().replace(/["']/g, '');
    if (/^(system-ui|ui-|-apple-system|serif|sans-serif|monospace|cursive)/.test(first) || /^PW Own/.test(first)) return true;
    if (document.fonts && document.fonts.check && [...document.fonts].some((f) => f.family.replace(/["']/g, '') === first)) return true;
    const cv = document.createElement('canvas').getContext('2d'), t = 'mmmmmmmmmmlli1WQ@#';
    return ['monospace', 'serif'].some((base) => { cv.font = '40px ' + base; const a = cv.measureText(t).width; cv.font = '40px "' + first + '", ' + base; return cv.measureText(t).width !== a; });
  }
  async function loadOwnFont(name, file) {
    const ff = new FontFace(name, await file.arrayBuffer()); await ff.load(); document.fonts.add(ff); return ff;
  }

  /* ================================================================
   * Tool specs
   * ================================================================ */
  const TOOLS = {
    'color-converter': {
      defaults: { color: '#3b82f6' },
      controls: [col('color', 'Colour (hex, rgb, hsl, hwb, oklch or a name)')],
      mount(api) {
        const box = h('div'); api.out.appendChild(box);
        api.update = () => {
          PW.clear(box);
          const c = D.parseColor(api.opts.color); if (!c) { box.appendChild(errBox('That colour was not understood.')); return; }
          const hex = D.toHex(c), white = D.contrast(Object.assign({}, c), { r: 255, g: 255, b: 255, a: 1 }), black = D.contrast(Object.assign({}, c), { r: 0, g: 0, b: 0, a: 1 });
          const swatch = h('div', { class: 'dk-stage checker', style: 'min-height:150px;padding:0' }, h('div', { style: { position: 'absolute', inset: '0', background: D.formats(c)[1][1], display: 'grid', placeItems: 'center', color: D.textOn(c), font: '700 22px var(--mono)' } }, hex));
          const lch = D.rgbToOklch(c), steps = [0.95, 0.85, 0.75, 0.65, 0.55, 0.45, 0.35, 0.25, 0.15].map((L) => D.toHex(D.oklchToRgb(L, lch.C * (L > 0.85 || L < 0.2 ? 0.6 : 1), lch.H)));
          const sw = h('div', { class: 'dk-sw' }, ...steps.map((x) => { const p = D.parseColor(x); const b = h('button', { type: 'button', style: { background: x, color: D.textOn(p) }, title: 'Use ' + x }, x); b.addEventListener('click', () => api.set('color', x)); return b; }));
          const pick = window.EyeDropper ? btn('pipette', 'Pick from screen', async () => { try { const r = await new window.EyeDropper().open(); api.set('color', r.sRGBHex); } catch (e) { /* cancelled */ } }) : null;
          put(box, card(swatch, h('div', { class: 'dk-list' }, ...D.formats(c).map(([k, v]) => item(k, v))),
            h('p', { class: 'dk-meta' }, `Contrast with white ${white.toFixed(2)}:1, with black ${black.toFixed(2)}:1. CMYK here is a simple screen estimate; printers use colour profiles.`),
            h('div', { class: 'dk-row' }, btn('shuffle', 'Random', () => api.set('color', randomNice())), pick)),
            card(h('span', { class: 'dk-lab', style: 'margin-top:0' }, 'Lighter and darker (same hue). Tap one to use it.'), sw));
        };
      },
    },
    'palette-generator': {
      defaults: { base: '#3b82f6', scheme: 'shades', fmt: 'css', prefix: 'brand' },
      controls: [col('base', 'Base colour'), sel('scheme', 'Kind of palette', Object.entries({ shades: 'Shades 50 to 950', complementary: 'Complementary', analogous: 'Analogous', triadic: 'Triadic', split: 'Split complementary', tetradic: 'Square (four hues)', monochrome: 'Monochrome' })),
        sel('fmt', 'Export as', [['css', 'CSS variables'], ['scss', 'SCSS variables'], ['tailwind', 'Tailwind colours'], ['json', 'JSON'], ['hex', 'Hex list']]), txt('prefix', 'Name', 'brand')],
      note: 'Hues are turned in OKLCH, so colours keep a similar lightness and look balanced.',
      mount(api) {
        const sw = h('div', { class: 'dk-sw' }), code = codeBox('Palette', 'palette.txt');
        put(api.out, card(sw, h('div', { class: 'dk-row' }, btn('shuffle', 'Random base', () => api.set('base', randomNice()), true), btn('download', 'PNG', () => { const cv = document.createElement('canvas'), list = api.last; cv.width = list.length * 200; cv.height = 260; const ctx = cv.getContext('2d'); list.forEach((x, i) => { ctx.fillStyle = x.hex; ctx.fillRect(i * 200, 0, 200, 260); ctx.fillStyle = D.textOn(D.parseColor(x.hex)); ctx.font = '600 22px monospace'; ctx.fillText(x.hex, i * 200 + 16, 236); }); PW.encode(cv, 'png').then((b) => saveBlob(b, 'palette.png')); })), code.el));
        api.update = () => {
          const list = D.palette(api.opts.base, api.opts.scheme); api.last = list; PW.clear(sw);
          list.forEach((x) => { const b = h('button', { type: 'button', style: { background: x.hex, color: D.textOn(D.parseColor(x.hex)) }, title: 'Copy ' + x.hex }, x.hex, h('small', null, x.name)); b.addEventListener('click', () => copyText(x.hex)); sw.appendChild(b); });
          code.set(D.paletteExport(list, api.opts.fmt, (api.opts.prefix || 'brand').trim().replace(/[^\w-]/g, '-')));
        };
      },
    },
    'gradient-generator': cssMaker({
      defaults: { type: 'linear', angle: 135, shape: 'circle', at: 'center', count: 3, c1: '#7c3aed', c2: '#ec4899', c3: '#f59e0b', c4: '#10b981', c5: '#3b82f6', positions: false, p1: 0, p2: 50, p3: 100, p4: 75, p5: 100, repeat: false },
      controls: [sel('type', 'Kind', [['linear', 'Linear'], ['radial', 'Radial'], ['conic', 'Conic']]), n('angle', 'Angle', 0, 360, 360, { unit: 'degrees', when: (o) => o.type !== 'radial' }),
        sel('shape', 'Shape', [['circle', 'Circle'], ['ellipse', 'Ellipse']], (o) => o.type === 'radial'), sel('at', 'Centre', ['center', 'top', 'bottom', 'left', 'right', 'top left', 'top right', 'bottom left', 'bottom right'].map((x) => [x, x]), (o) => o.type !== 'linear'),
        sel('count', 'Colours', [[2, '2'], [3, '3'], [4, '4'], [5, '5']]), ...[1, 2, 3, 4, 5].map((i) => col('c' + i, 'Colour ' + i, (o) => o.count >= i)),
        chk('positions', 'Set where each colour sits'), ...[1, 2, 3, 4, 5].map((i) => n('p' + i, 'Colour ' + i + ' position', 0, 100, 100, { unit: '%', when: (o) => o.positions && o.count >= i })), chk('repeat', 'Repeat (stripes)', (o) => o.type === 'linear' && o.positions)],
      build(o) { const g = D.gradient(o); return { css: rule('.gradient', [['background', g]]), html: '<div class="gradient" style="width:min(100%,520px);height:240px;border-radius:16px"></div>' }; },
      actions(api, row) {
        put(row, btn('shuffle', 'Random colours', () => { const o = api.opts; for (let i = 1; i <= 5; i++) o['c' + i] = randomNice(); o.angle = Math.round(Math.random() * 360); api.set('angle', o.angle); }),
          btn('download', 'PNG 1920 × 1080', async () => { try { saveBlob(await PW.encode(gradientCanvas(api.opts, 1920, 1080), 'png'), 'gradient.png'); } catch (e) { PW.toast(e.message, 'error'); } }));
      },
    }),
    'box-shadow': cssMaker({
      defaults: { x: 0, y: 12, blur: 32, spread: -4, color: '#0f172a', opacity: 25, layers: 3, inset: false, box: '#ffffff', bg: '#eef1f5', radius: 18 },
      controls: [n('x', 'Across', -100, 100, 60, { rmin: -60, unit: 'px' }), n('y', 'Down', -100, 100, 60, { rmin: -60, unit: 'px' }), n('blur', 'Blur', 0, 200, 120, { unit: 'px' }), n('spread', 'Spread', -100, 100, 60, { rmin: -60, unit: 'px' }),
        col('color', 'Shadow colour'), n('opacity', 'Strength', 0, 100, 100, { unit: '%' }), n('layers', 'Layers (more is softer)', 1, 6, 6), chk('inset', 'Inner shadow'), col('box', 'Box colour'), col('bg', 'Background'), n('radius', 'Corner radius', 0, 200, 100, { unit: 'px' })],
      build(o) { const b = D.boxShadow(o); return { stageBg: o.bg, css: rule('.card', [['background', o.box], ['border-radius', o.radius + 'px'], ['box-shadow', b]]), html: '<div class="card" style="width:200px;height:140px"></div>' }; },
    }),
    'border-radius': cssMaker({
      defaults: { linked: false, tl: 32, tr: 32, br: 32, bl: 32, unit: 'px', fill: '#7c3aed' },
      controls: [chk('linked', 'Same for every corner'), n('tl', (o) => (o.linked ? 'All corners' : 'Top left'), 0, 500, 120), n('tr', 'Top right', 0, 500, 120, { when: (o) => !o.linked }), n('br', 'Bottom right', 0, 500, 120, { when: (o) => !o.linked }), n('bl', 'Bottom left', 0, 500, 120, { when: (o) => !o.linked }),
        sel('unit', 'Unit', [['px', 'px'], ['%', '%'], ['rem', 'rem']]), col('fill', 'Box colour')],
      note: 'Over 50% in every corner makes a circle or an oval.',
      build(o) { const r = D.borderRadius(o); return { stage: 'checker', css: rule('.box', [['border-radius', r]]), previewCss: rule('.box', [['border-radius', r], ['background', o.fill]]), html: '<div class="box" style="width:220px;height:220px"></div>' }; },
    }),
    'contrast-checker': {
      defaults: { fg: '#64748b', bg: '#ffffff' },
      controls: [col('fg', 'Text colour'), col('bg', 'Background colour')],
      note: 'Uses the WCAG 2 formula. A see-through text colour is mixed onto the background first.',
      mount(api) {
        const box = h('div'); api.out.appendChild(box);
        api.update = () => {
          PW.clear(box);
          const f = D.parseColor(api.opts.fg), b = D.parseColor(api.opts.bg);
          if (!f || !b) { box.appendChild(errBox('One of the colours was not understood.')); return; }
          b.a = 1; const r = D.contrast(f, b), g = D.grade(r), mark = (ok) => h('span', { class: ok ? 'dk-pass' : 'dk-fail' }, ok ? 'Pass' : 'Fail');
          const fix45 = D.fixContrast(f, b, 4.5), fix7 = D.fixContrast(f, b, 7), use = (x) => { const bb = btn('check', x, () => api.set('fg', x)); bb.style.fontFamily = 'var(--mono)'; return bb; };
          put(box, card(h('div', { class: 'dk-stage', style: { background: api.opts.bg, color: api.opts.fg, display: 'block', textAlign: 'left', minHeight: '0' } },
            h('div', { style: 'font-size:28px;font-weight:700;line-height:1.2' }, 'Large heading text'), h('p', { style: 'font-size:16px;margin:8px 0' }, 'Normal body text at 16 pixels. Can everyone read this comfortably?'), h('p', { style: 'font-size:13px;margin:0' }, 'Small print at 13 pixels.'),
            h('span', { style: { display: 'inline-block', marginTop: '12px', border: '2px solid ' + api.opts.fg, borderRadius: '10px', padding: '8px 14px', fontWeight: '600' } }, 'Button')),
            h('div', { class: 'dk-big', style: 'margin-top:12px' }, r.toFixed(2) + ':1'),
            table(['Check', 'Needs', 'Result'], [['Normal text, AA', '4.5:1', mark(g.aaNormal)], ['Large text, AA', '3:1', mark(g.aaLarge)], ['Normal text, AAA', '7:1', mark(g.aaaNormal)], ['Large text, AAA', '4.5:1', mark(g.aaaLarge)], ['Icons and borders', '3:1', mark(g.ui)]]),
            h('p', { class: 'dk-meta' }, 'Large text means 24px and up, or 18.7px and up in bold.'),
            !g.aaNormal && fix45 ? h('div', null, h('span', { class: 'dk-lab' }, 'Closest text colours that pass'), h('div', { class: 'dk-row', style: 'margin-top:0' }, use(fix45), fix7 && fix7 !== fix45 ? use(fix7) : null), h('p', { class: 'dk-meta' }, 'The first passes AA, the second AAA. Tap one to try it.')) : null,
            h('div', { class: 'dk-row' }, btn('arrow-left-right', 'Swap colours', () => { const t = api.opts.fg; api.opts.fg = api.opts.bg; api.set('bg', t); }))));
        };
      },
    },
    'type-scale': {
      defaults: { base: 16, ratio: 1.25, custom: 1.3, up: 5, down: 2, unit: 'rem', font: 'system', sample: 'The quick brown fox' },
      controls: [n('base', 'Base size', 8, 40, 32, { unit: 'px' }), sel('ratio', 'Ratio', [...D_RATIOS(), [0, 'Your own']]), n('custom', 'Your ratio', 1.01, 3, null, { step: 0.001, when: (o) => o.ratio === 0 }),
        n('up', 'Steps up', 0, 10, 10), n('down', 'Steps down', 0, 5, 5), sel('unit', 'Unit', [['rem', 'rem'], ['px', 'px']]), sel('font', 'Preview font', STACKS.slice(0, 24).map(([k, l]) => [k, l])), txt('sample', 'Sample text')],
      mount(api) {
        const list = h('div'), code = codeBox('CSS', 'type-scale.css', 'text/css');
        put(api.out, card(list), card(code.el));
        api.update = () => {
          const o = api.opts, ratio = o.ratio || o.custom, rows = D.typeScale(o.base, ratio, o.up, o.down), u = (v) => (o.unit === 'px' ? D.num(v, 2) + 'px' : D.num(v / 16, 4) + 'rem');
          PW.clear(list);
          rows.forEach((r) => list.appendChild(h('div', { style: 'display:flex;gap:12px;align-items:baseline;border-bottom:1px solid var(--line);padding:8px 0;overflow:hidden' }, h('code', { style: 'flex:none;width:86px;font-size:12px;color:var(--muted)' }, r.name + '\n' + D.num(r.size, 1) + 'px'), h('span', { style: { fontFamily: stackOf(o.font), fontSize: r.size + 'px', lineHeight: '1.15', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, o.sample || 'Sample'))));
          code.set(':root {\n' + rows.map((r) => `  --text-${r.name}: ${u(r.size)};`).join('\n') + '\n}\n\nh1 { font-size: var(--text-' + rows[0].name + '); }\nbody { font-size: var(--text-base); }');
        };
      },
    },
    'font-pairing': {
      defaults: { pair: '', head: 'fraunces', body: 'instrument', hw: 700, hs: 40, bs: 17, lh: 1.6, title: 'A clear headline that sets the tone', text: 'Good pairings mix two fonts that differ enough to tell apart but share a mood. Change the fonts, sizes and words to see how they work together on a real page.' },
      keep: ['pair'],
      controls: [sel('pair', 'Ready pairs', PAIRS), sel('head', 'Heading font', STACKS.map(([k, l]) => [k, l])), sel('body', 'Text font', STACKS.map(([k, l]) => [k, l])), sel('hw', 'Heading weight', [[400, 'Regular'], [500, 'Medium'], [600, 'Semibold'], [700, 'Bold'], [800, 'Extra bold'], [900, 'Black']]),
        n('hs', 'Heading size', 18, 96, 96, { unit: 'px' }), n('bs', 'Text size', 12, 28, 28, { unit: 'px' }), n('lh', 'Line height', 1, 2.2, 2.2, { step: 0.05, rmin: 1 }), txt('title', 'Heading words'), txt('text', 'Paragraph words')],
      note: 'Fonts marked "in this site" always work here. The others show only if this device has them; if not, the next font in the list is used.',
      mount(api) {
        const box = h('div'), code = codeBox('CSS', null);
        const own = (key, label) => btn('upload', label, async () => { const f = (await PW.ui.pickFiles({ accept: '.ttf,.otf,.woff,.woff2' }))[0]; if (!f) return; try { await loadOwnFont(key === 'head' ? 'PW Own Heading' : 'PW Own Body', f); api.ownNames = Object.assign(api.ownNames || {}, { [key]: f.name }); api.set(key, key === 'head' ? 'own1' : 'own2'); } catch (e) { PW.toast('That font could not be loaded.', 'error'); } });
        put(api.out, card(box, h('div', { class: 'dk-row' }, own('head', 'My heading font'), own('body', 'My text font'))), card(code.el));
        api.update = (key) => {
          const o = api.opts;
          if (key === 'pair' && o.pair) { const [a, b] = o.pair.split('|'); o.head = a; o.body = b; o.pair = ''; api.set('head', a); return; }
          const hsStack = stackOf(o.head), bsStack = stackOf(o.body), miss = [[o.head, hsStack], [o.body, bsStack]].filter(([, s]) => !hasFont(s)).map(([k]) => STACKS.find((s) => s[0] === k)[1]);
          PW.clear(box);
          put(box, h('div', { style: 'padding:8px 4px' }, h('h2', { style: { fontFamily: hsStack, fontWeight: String(o.hw), fontSize: o.hs + 'px', lineHeight: '1.1', margin: '0 0 14px', letterSpacing: '-0.01em' } }, o.title), h('p', { style: { fontFamily: bsStack, fontSize: o.bs + 'px', lineHeight: String(o.lh), margin: '0 0 12px' } }, o.text), h('p', { style: { fontFamily: bsStack, fontSize: o.bs + 'px', lineHeight: String(o.lh), margin: 0, opacity: 0.8 } }, 'ABCDEFGHIJKLM abcdefghijklm 0123456789 & ? !')),
            miss.length ? h('p', { class: 'dk-meta' }, 'Not on this device, so a stand-in shows: ' + miss.join(', ') + '.') : null);
          const fam = (s, k) => (k.startsWith('own') ? '"' + (api.ownNames && api.ownNames[k === 'own1' ? 'head' : 'body'] || 'Your font').replace(/\.[^.]+$/, '') + '", ' + s.split(',').slice(1).join(',').trim() : s);
          code.set(rule('h1, h2, h3', [['font-family', fam(hsStack, o.head)], ['font-weight', o.hw], ['line-height', '1.1']]) + '\n\n' + rule('body', [['font-family', fam(bsStack, o.body)], ['font-size', o.bs + 'px'], ['line-height', o.lh]]) + (/in this site|own/.test(o.head + o.body) || /"(Instrument|Fraunces|Anton|Caveat|JetBrains)/.test(hsStack + bsStack) ? '\n\n/* Web fonts need an @font-face rule (or a font service link) on your own site. */' : ''));
        };
      },
    },
    'svg-optimizer': svgTool(svgOptimizeView, SVG_OPT_CONTROLS, SVG_OPT_DEFAULTS),
    'svg-inspector': svgTool(svgInspectView, [], {}),
    'svg-studio': svgTool((api, box) => {
      const o = api.opts;
      box.appendChild(h('div', { style: 'margin-bottom:10px' }, seg([['export', 'Preview & export'], ['optimize', 'Optimize'], ['inspect', 'Inspect'], ['format', 'Tidy code']], o.view, (v) => api.set('view', v))));
      if (o.view === 'optimize') svgOptimizeView(api, box);
      else if (o.view === 'inspect') svgInspectView(api, box);
      else if (o.view === 'format') { const c = codeBox('Indented SVG', (api.fileName || 'image') + '.svg', 'image/svg+xml'); c.set(D.prettySvg(api.src)); box.appendChild(card(c.el)); }
      else svgExportView(api, box);
    }, [sel('view', 'Show', [['export', 'Preview & export'], ['optimize', 'Optimize'], ['inspect', 'Inspect'], ['format', 'Tidy code']]), n('scale', 'Download scale', 0.25, 16, 8, { step: 0.25, unit: '×', when: (o) => o.view === 'export', rmin: 0.25 }), chk('bg', 'Fill the background', (o) => o.view === 'export'), col('bgColor', 'Background colour', (o) => o.view === 'export' && o.bg), ...SVG_OPT_CONTROLS.map((c) => Object.assign({}, c, { when: (o) => o.view === 'optimize' }))],
    Object.assign({ view: 'export', scale: 2, bg: false, bgColor: '#ffffff' }, SVG_OPT_DEFAULTS)),
    'spacing-scale': {
      defaults: { base: 4, mode: 'tshirt', steps: 12, unit: 'rem', prefix: 'space' },
      controls: [n('base', 'Base unit', 1, 32, 16, { unit: 'px' }), sel('mode', 'How it grows', [['tshirt', 'Common steps (×0.25 to ×64)'], ['double', 'Doubling'], ['linear', 'Even steps'], ['fib', 'Fibonacci'], ['golden', 'Golden ratio']]), n('steps', 'Steps', 3, 16, 16), sel('unit', 'Unit', [['rem', 'rem'], ['px', 'px']]), txt('prefix', 'Name', 'space')],
      mount(api) {
        const list = h('div'), code = codeBox('CSS', 'spacing.css', 'text/css'), tw = codeBox('Tailwind theme', null);
        put(api.out, card(list), card(code.el, tw.el));
        api.update = () => {
          const o = api.opts, rows = D.spacing(o.base, o.mode, o.steps), u = (v) => (o.unit === 'px' ? D.num(v, 2) + 'px' : D.num(v / 16, 4) + 'rem'), p = (o.prefix || 'space').replace(/[^\w-]/g, '-'), mx = Math.max(...rows.map((r) => r.px));
          PW.clear(list);
          rows.forEach((r) => list.appendChild(h('div', { style: 'display:flex;gap:10px;align-items:center;padding:4px 0' }, h('code', { style: 'width:120px;flex:none;font-size:12.5px' }, r.name + ' · ' + D.num(r.px, 2) + 'px'), h('div', { class: 'dk-bar', style: { width: Math.max(2, r.px / mx * 100) + '%' } }))));
          code.set(':root {\n' + rows.map((r) => `  --${p}-${r.name}: ${u(r.px)};`).join('\n') + '\n}');
          tw.set('spacing: {\n' + rows.map((r) => `  '${r.name}': '${u(r.px)}',`).join('\n') + '\n}');
        };
      },
    },
    'text-shadow': cssMaker({
      html: true,
      defaults: { style: 'custom', text: 'Shadow', size: 72, x: 3, y: 4, blur: 8, color: '#7c3aed', opacity: 60, ink: '#1e1b4b', bg: '#f5f3ff', color2: '#0f172a' },
      controls: [sel('style', 'Style', Object.entries({ custom: 'Your settings', soft: 'Soft drop', neon: 'Neon glow', long: 'Long shadow', outline: 'Outline', retro: 'Retro 3D', lifted: 'Lifted' })), txt('text', 'Text'), n('size', 'Text size', 16, 160, 140, { unit: 'px' }),
        n('x', (o) => (o.style === 'outline' ? 'Outline width' : 'Across'), -50, 50, 30, { rmin: -30, unit: 'px', when: (o) => o.style === 'custom' || o.style === 'outline' }), n('y', 'Down', -50, 50, 30, { rmin: -30, unit: 'px', when: (o) => o.style === 'custom' }),
        n('blur', (o) => (o.style === 'long' ? 'Length' : 'Blur'), 0, 60, 60, { unit: 'px', when: (o) => o.style === 'custom' || o.style === 'long' }), col('color', 'Shadow colour'), n('opacity', 'Strength', 0, 100, 100, { unit: '%', when: (o) => o.style === 'custom' || o.style === 'long' }), col('color2', 'Second colour', (o) => o.style === 'retro'), col('ink', 'Text colour'), col('bg', 'Background')],
      build(o) { const ts = D.textShadow(o); return { stageBg: o.bg, css: rule('.title', [['color', o.ink], ['font-size', o.size + 'px'], ['font-weight', '800'], ['text-shadow', ts]]), html: '<h2 class="title" style="margin:0;line-height:1.1;text-align:center;word-break:break-word">' + esc(o.text || 'Shadow') + '</h2>', htmlOut: '<h2 class="title">' + esc(o.text || 'Shadow') + '</h2>' }; },
    }),
    'glassmorphism': cssMaker({
      html: true,
      defaults: { blur: 16, opacity: 22, saturate: 160, border: 35, shadow: 25, radius: 22, tint: '#ffffff' },
      controls: [n('blur', 'Blur', 0, 40, 40, { unit: 'px' }), n('opacity', 'See-through amount (lower is clearer)', 0, 100, 100, { unit: '%' }), n('saturate', 'Colour boost', 100, 250, 250, { unit: '%', rmin: 100 }), col('tint', 'Glass tint'), n('border', 'Edge highlight', 0, 100, 100, { unit: '%' }), n('shadow', 'Shadow', 0, 100, 100, { unit: '%' }), n('radius', 'Corner radius', 0, 60, 60, { unit: 'px' })],
      note: 'Safari on iPhone needs the -webkit- line, which is included.',
      build(o) { const d = D.glass(o); return { stage: 'colorful', css: rule('.glass', d), html: '<div class="glass" style="width:min(88%,340px);padding:24px;color:#fff;font:600 18px/1.4 system-ui,sans-serif">Frosted glass<div style="font-weight:400;font-size:14px;opacity:.9;margin-top:6px">The background blurs behind this card.</div></div>', htmlOut: '<div class="glass">…</div>' }; },
    }),
    'neumorphism': cssMaker({
      defaults: { color: '#e0e5ec', size: 200, radius: 40, distance: 18, blur: 36, intensity: 60, shape: 'flat', light: 'top-left' },
      controls: [col('color', 'Surface colour'), n('size', 'Size', 60, 360, 360, { unit: 'px' }), n('radius', 'Corner radius', 0, 180, 180, { unit: 'px' }), n('distance', 'Distance', 1, 60, 60, { unit: 'px' }), n('blur', 'Blur', 0, 120, 120, { unit: 'px' }), n('intensity', 'Strength', 5, 100, 100, { unit: '%' }),
        sel('shape', 'Shape', [['flat', 'Flat'], ['concave', 'Dished in'], ['convex', 'Domed'], ['pressed', 'Pressed']]), sel('light', 'Light comes from', [['top-left', 'Top left'], ['top-right', 'Top right'], ['bottom-left', 'Bottom left'], ['bottom-right', 'Bottom right']])],
      note: 'Soft shadows look best on mid-light colours. Add borders or labels so buttons stay easy to see.',
      build(o) { const r = D.neumorph(o); return { stageBg: o.color, css: rule('.soft', r.decls), html: `<div class="soft" style="width:${o.size}px;height:${o.size}px"></div>` }; },
    }),
    'neo-brutalism': cssMaker({
      html: true,
      defaults: { bg: '#ffde59', ink: '#111111', shadow: '#111111', border: 3, sx: 6, sy: 6, radius: 6, hover: true, page: '#fff7e6' },
      controls: [col('bg', 'Fill'), col('ink', 'Border and text'), col('shadow', 'Shadow'), n('border', 'Border', 1, 10, 10, { unit: 'px' }), n('sx', 'Shadow across', 0, 24, 24, { unit: 'px' }), n('sy', 'Shadow down', 0, 24, 24, { unit: 'px' }), n('radius', 'Corner radius', 0, 30, 30, { unit: 'px' }), chk('hover', 'Press-down effect on buttons'), col('page', 'Page colour')],
      build(o) {
        const base = D.brutal(o);
        const css = rule('.brutal', base) + '\n\n' + rule('.brutal-btn', base.concat([['padding', '12px 22px'], ['font-size', '16px'], ['cursor', 'pointer'], ['transition', 'transform .1s, box-shadow .1s']])) + (o.hover ? '\n\n' + rule('.brutal-btn:hover', [['transform', `translate(${Math.round(o.sx / 2)}px, ${Math.round(o.sy / 2)}px)`], ['box-shadow', `${Math.round(o.sx / 2)}px ${Math.round(o.sy / 2)}px 0 ${o.shadow}`]]) + '\n\n' + rule('.brutal-btn:active', [['transform', `translate(${o.sx}px, ${o.sy}px)`], ['box-shadow', 'none']]) : '');
        return { stageBg: o.page, css, html: '<div class="brutal" style="width:min(90%,320px);padding:20px;font-family:system-ui,sans-serif"><div style="font-size:22px;margin-bottom:6px">Bold and blocky</div><div style="font-weight:500;font-size:14px;margin-bottom:16px">Thick borders, flat colour and hard shadows.</div><button class="brutal-btn" type="button">Press me</button></div>', htmlOut: '<div class="brutal">\n  <button class="brutal-btn" type="button">Press me</button>\n</div>' };
      },
    }),
    'css-button': cssMaker({
      html: true,
      defaults: { label: 'Get started', bg: '#4f46e5', autoText: true, text: '#ffffff', px: 22, py: 12, size: 16, weight: 600, radius: 12, border: 0, borderColor: '#312e81', shadow: 14, gradient: false, lift: true, hoverBg: '' },
      controls: [txt('label', 'Button text'), col('bg', 'Colour'), chk('autoText', 'Pick a readable text colour for me'), col('text', 'Text colour', (o) => !o.autoText), n('px', 'Padding across', 4, 60, 60, { unit: 'px' }), n('py', 'Padding up and down', 2, 40, 40, { unit: 'px' }), n('size', 'Text size', 10, 32, 32, { unit: 'px' }),
        sel('weight', 'Weight', [[400, 'Regular'], [500, 'Medium'], [600, 'Semibold'], [700, 'Bold'], [800, 'Extra bold']]), n('radius', 'Corner radius', 0, 60, 60, { unit: 'px' }), n('border', 'Border', 0, 8, 8, { unit: 'px' }), col('borderColor', 'Border colour', (o) => o.border > 0), n('shadow', 'Shadow', 0, 40, 40, { unit: 'px' }), chk('gradient', 'Gradient fill'), chk('lift', 'Lift on hover')],
      build(o) {
        const b = D.button(Object.assign({}, o, { text: o.autoText ? 'auto' : o.text, hoverBg: o.hoverBg || null }));
        const css = rule('.button', b.base) + '\n\n' + rule('.button:hover', b.hover) + '\n\n' + rule('.button:active', b.active) + '\n\n' + rule('.button:focus-visible', b.focus);
        return { stage: 'checker', css, html: '<a class="button" href="#" onclick="return false">' + esc(o.label || 'Button') + '</a>', htmlOut: '<a class="button" href="#">' + esc(o.label || 'Button') + '</a>' };
      },
    }),
    'css-blob': cssMaker({
      defaults: { mode: 'svg', seed: 7, points: 6, randomness: 55, size: 320, c1: '#8b5cf6', c2: '#ec4899', grad: true, morph: false },
      controls: [sel('mode', 'Make it as', [['svg', 'SVG shape'], ['radius', 'CSS border-radius']]), n('points', 'Bumps', 3, 12, 12, { when: (o) => o.mode === 'svg' }), n('randomness', 'Wobble', 0, 100, 100, { unit: '%' }), n('size', 'Size', 80, 600, 600, { unit: 'px' }), col('c1', 'Colour'), chk('grad', 'Gradient'), col('c2', 'Second colour', (o) => o.grad), chk('morph', 'Gently change shape (animation)', (o) => o.mode === 'radius'), n('seed', 'Shape number', 1, 99999, null)],
      build(o) {
        const fill = o.grad ? `linear-gradient(135deg, ${o.c1}, ${o.c2})` : o.c1;
        if (o.mode === 'radius') {
          const r1 = D.blobRadius(o.seed, o.randomness), r2 = D.blobRadius(o.seed + 1, o.randomness);
          const css = rule('.blob', [['width', o.size + 'px'], ['height', o.size + 'px'], ['background', fill], ['border-radius', r1]].concat(o.morph ? [['animation', 'blob 8s ease-in-out infinite alternate']] : [])) + (o.morph ? `\n\n@keyframes blob {\n  to { border-radius: ${r2}; }\n}` : '');
          return { stage: 'checker', css, previewCss: rule('.blob', [['width', 'min(' + o.size + 'px, 70vw)'], ['height', 'min(' + o.size + 'px, 70vw)'], ['background', fill], ['border-radius', r1], ['transition', 'border-radius .3s']]), html: '<div class="blob"></div>' };
        }
        const d = D.blobPath(o.seed, o.points, o.randomness, 400);
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="${o.size}" height="${o.size}">${o.grad ? `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${o.c1}"/><stop offset="1" stop-color="${o.c2}"/></linearGradient></defs>` : ''}<path fill="${o.grad ? 'url(#g)' : o.c1}" d="${d}"/></svg>`;
        return { stage: 'checker', css: '/* Use the SVG below, or as a CSS background: */\n.blob {\n  width: ' + o.size + 'px;\n  aspect-ratio: 1;\n  background: ' + D.svgUrl(svg) + ' center / contain no-repeat;\n}', previewCss: '.x{}', html: svg.replace(`width="${o.size}" height="${o.size}"`, `width="${o.size}" height="${o.size}" style="max-width:70vw;height:auto"`), htmlOut: svg, svg };
      },
      html: true,
      actions(api, row) { put(row, btn('shuffle', 'New shape', () => api.set('seed', 1 + Math.floor(Math.random() * 99998)), true), btn('download', 'SVG', () => { const r = api.last; const svg = r.svg || `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><path fill="${api.opts.c1}" d="${D.blobPath(api.opts.seed, api.opts.points, api.opts.randomness, 400)}"/></svg>`; saveText(svg, 'blob.svg', 'image/svg+xml'); })); },
    }),
    'css-noise': cssMaker({
      defaults: { type: 'fractal', freq: 80, octaves: 3, opacity: 35, size: 200, mono: true, base: '#6d28d9', seed: 1 },
      controls: [sel('type', 'Kind', [['fractal', 'Fine grain'], ['turbulence', 'Swirly']]), n('freq', 'Grain size (higher is finer)', 1, 150, 150), n('octaves', 'Detail', 1, 6, 6), n('opacity', 'Strength', 0, 100, 100, { unit: '%' }), chk('mono', 'Grey grain (no colour specks)'), n('size', 'Tile size', 50, 600, 600, { unit: 'px' }), col('base', 'Colour underneath'), n('seed', 'Pattern number', 0, 999, 999)],
      note: 'The grain is an SVG filter inside the CSS, so it stays sharp at any size and adds no image file.',
      build(o) { const svg = D.noiseSvg(o); return { css: rule('.grain', [['background-color', o.base], ['background-image', D.svgUrl(svg)], ['background-size', o.size + 'px']]), html: '<div class="grain" style="width:min(100%,520px);height:260px;border-radius:16px"></div>', svg }; },
      actions(api, row) { put(row, btn('download', 'SVG tile', () => saveText(api.last.svg, 'noise.svg', 'image/svg+xml'))); },
    }),
    'clamp-generator': {
      defaults: { prop: 'font-size', min: 16, max: 32, minVw: 375, maxVw: 1440, unit: 'rem', root: 16, at: 800 },
      controls: [sel('prop', 'For', [['font-size', 'font-size'], ['padding', 'padding'], ['margin', 'margin'], ['gap', 'gap'], ['width', 'width'], ['border-radius', 'border-radius']]), n('min', 'Smallest value', 0, 1000, null, { unit: 'px', step: 0.5 }), n('max', 'Largest value', 0, 2000, null, { unit: 'px', step: 0.5 }),
        n('minVw', 'From screen width', 200, 3000, null, { unit: 'px' }), n('maxVw', 'To screen width', 300, 4000, null, { unit: 'px' }), sel('unit', 'Write it in', [['rem', 'rem'], ['px', 'px']]), n('root', 'Root font size', 8, 32, null, { unit: 'px', when: (o) => o.unit === 'rem' })],
      note: 'Between the two widths the value grows smoothly. Using rem keeps it working when people zoom or raise their text size.',
      mount(api) {
        const big = h('div', { class: 'dk-big' }), err = h('div'), meta = h('p', { class: 'dk-meta' }), slider = h('input', { type: 'range', min: 280, max: 1920, style: 'width:100%' }), live = h('div', { style: 'border:1px dashed var(--line);border-radius:10px;padding:10px;margin-top:8px;overflow:hidden' }), rows = h('div');
        api.err = err;
        put(api.out, card(big, err, h('div', { class: 'dk-row' }, copyBtn(() => api.opts.prop + ': ' + api.css + ';', 'Copy CSS')), meta), card(h('span', { class: 'dk-lab', style: 'margin-top:0' }, 'Try a screen width'), slider, live, rows));
        slider.addEventListener('input', () => { api.opts.at = +slider.value; drawLive(); });
        const drawLive = () => { const v = api.f.at(api.opts.at); PW.clear(live); put(live, h('div', { class: 'dk-meta', style: 'margin:0 0 6px' }, 'At ' + api.opts.at + 'px wide: ' + D.num(v, 2) + 'px'), api.opts.prop === 'font-size' ? h('div', { style: { fontSize: v + 'px', lineHeight: '1.2', fontWeight: '700' } }, 'Fluid text') : h('div', { class: 'dk-bar', style: { width: Math.min(100, v / Math.max(api.opts.max, api.opts.min, 1) * 100) + '%' } })); };
        api.update = () => {
          PW.clear(err); const o = api.opts; api.f = D.fluid(o.min, o.max, o.minVw, o.maxVw, o.root, o.unit); api.css = api.f.css;
          big.textContent = o.prop + ': ' + api.css + ';'; meta.textContent = `Grows by ${D.num(api.f.slope * 100, 3)}px for every 100px of screen width.`;
          slider.value = o.at; drawLive();
          PW.clear(rows); rows.appendChild(table(['Screen width', 'Value'], [320, 375, 768, 1024, 1280, 1440, 1920].map((w) => [w + 'px', D.num(api.f.at(w), 2) + 'px'])));
        };
      },
    },
    'responsive-font': {
      defaults: { min: 16, max: 22, minVw: 360, maxVw: 1280, root: 16, lhMin: 1.6, lhMax: 1.5, text: 'Readable text on every screen, from a small phone to a wide monitor.' },
      controls: [n('min', 'Size on phones', 8, 200, null, { unit: 'px', step: 0.5 }), n('max', 'Size on desktops', 8, 300, null, { unit: 'px', step: 0.5 }), n('minVw', 'Phone width', 200, 1200, null, { unit: 'px' }), n('maxVw', 'Desktop width', 600, 3840, null, { unit: 'px' }), n('root', 'Root font size', 8, 32, null, { unit: 'px' }), n('lhMin', 'Line height on phones', 0.8, 2.5, null, { step: 0.05 }), n('lhMax', 'Line height on desktops', 0.8, 2.5, null, { step: 0.05 }), txt('text', 'Sample text')],
      mount(api) {
        const err = h('div'), code = codeBox('Fluid CSS (all current browsers)', 'fluid-type.css', 'text/css'), mq = codeBox('Step-by-step version with media queries', null), tbl = h('div'), prev = h('div');
        api.err = err; put(api.out, card(err, code.el, mq.el), card(h('span', { class: 'dk-lab', style: 'margin-top:0' }, 'How it looks on common screens'), tbl, prev));
        api.update = () => {
          PW.clear(err); const o = api.opts, f = D.fluid(o.min, o.max, o.minVw, o.maxVw, o.root, 'rem'), lh = o.lhMin === o.lhMax ? D.num(o.lhMin, 3) : D.fluid(o.lhMin * 100, o.lhMax * 100, o.minVw, o.maxVw, 100, 'px');
          const lhCss = typeof lh === 'string' ? lh : lh.css.replace(/px/g, '').replace(/clamp\(([\d.]+), ([\d.-]+) ([+-]) ([\d.]+)vw, ([\d.]+)\)/, (m, a, b, s, c, d) => `clamp(${D.num(a / 100, 3)}, ${D.num(b / 100, 4)} ${s} ${D.num(c / 100, 5)}vw, ${D.num(d / 100, 3)})`);
          code.set(rule('body', [['font-size', f.css], ['line-height', lhCss]]));
          const bps = [o.minVw, Math.round((o.minVw * 2 + o.maxVw) / 3), Math.round((o.minVw + o.maxVw * 2) / 3), o.maxVw];
          mq.set(`body { font-size: ${D.num(o.min / o.root, 4)}rem; }\n` + bps.slice(1).map((w) => `@media (min-width: ${w}px) { body { font-size: ${D.num(f.at(w) / o.root, 4)}rem; } }`).join('\n'));
          PW.clear(tbl); tbl.appendChild(table(['Screen', 'Width', 'Text size'], [['Small phone', 320], ['Phone', 390], ['Tablet', 768], ['Laptop', 1280], ['Desktop', 1440], ['Wide', 1920]].map(([l, w]) => [l, w + 'px', D.num(f.at(w), 1) + 'px'])));
          PW.clear(prev); [o.minVw, o.maxVw].forEach((w) => prev.appendChild(h('div', { style: 'margin-top:10px' }, h('span', { class: 'dk-lab' }, 'At ' + w + 'px'), h('p', { style: { margin: 0, fontSize: f.at(w) + 'px', lineHeight: String(typeof lh === 'string' ? lh : lh.at(w) / 100) } }, o.text))));
        };
      },
    },
    'px-to-rem': {
      defaults: { root: 16, px: 24, keep: true },
      controls: [n('root', 'Root font size', 1, 64, null, { unit: 'px' }), n('px', 'Pixels to convert', -10000, 10000, null, { step: 0.5, unit: 'px' }), chk('keep', 'Leave 1px lines as px when converting CSS')],
      mount(api) {
        const res = h('div'), remIn = h('input', { type: 'number', class: 'input dk-in', step: 'any', inputmode: 'decimal', 'aria-label': 'rem' }), remOut = h('div', { class: 'dk-big' }), tbl = h('div');
        const ta = h('textarea', { class: 'input dk-in', rows: 6, spellcheck: 'false', placeholder: '.card { padding: 24px; margin: 16px 0; border: 1px solid; }' }), conv = codeBox('With rem', null);
        remIn.value = 1.5;
        put(api.out, card(res, h('span', { class: 'dk-lab' }, 'Or rem to pixels'), remIn, remOut), card(h('span', { class: 'dk-lab', style: 'margin-top:0' }, 'Change a whole stylesheet: paste CSS'), ta, conv.el), card(tbl));
        const doRem = () => { remOut.textContent = (+remIn.value || 0) + 'rem = ' + D.num((+remIn.value || 0) * api.opts.root, 3) + 'px'; };
        const doCss = () => conv.set(ta.value.trim() ? D.convertCssPx(ta.value, api.opts.root, api.opts.keep) : '');
        remIn.addEventListener('input', doRem); ta.addEventListener('input', PW.debounce(doCss, 200));
        api.update = () => {
          const o = api.opts, rem = D.num(D.pxToRem(o.px, o.root), 4) + 'rem';
          PW.clear(res); put(res, h('div', { class: 'dk-big' }, o.px + 'px = ' + rem), h('div', { class: 'dk-row' }, copyBtn(rem, 'Copy ' + rem)));
          doRem(); doCss();
          PW.clear(tbl); tbl.appendChild(table(['Pixels', 'rem', 'em (same base)'], [1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 80, 96, 128].map((p) => [p + 'px', D.num(p / o.root, 4) + 'rem', D.num(p / o.root, 4) + 'em'])));
        };
      },
    },
    'viewport-units': {
      defaults: { device: '1440x900', w: 1440, h: 900, px: 120 },
      controls: [sel('device', 'Screen', [['390x844', 'iPhone (390 × 844)'], ['430x932', 'Large iPhone (430 × 932)'], ['360x800', 'Android phone (360 × 800)'], ['820x1180', 'iPad (820 × 1180)'], ['1280x800', 'Laptop (1280 × 800)'], ['1440x900', 'Desktop (1440 × 900)'], ['1920x1080', 'Full HD (1920 × 1080)'], ['custom', 'Your own size']]),
        n('w', 'Screen width', 100, 8000, null, { unit: 'px', when: (o) => o.device === 'custom' }), n('h', 'Screen height', 100, 8000, null, { unit: 'px', when: (o) => o.device === 'custom' }), n('px', 'Value', -20000, 20000, null, { unit: 'px', step: 0.5 })],
      mount(api) {
        const box = h('div'), inv = h('input', { type: 'number', class: 'input dk-in', step: 'any', 'aria-label': 'Viewport units' }), invOut = h('div', { class: 'dk-meta' }), tbl = h('div');
        inv.value = 50; put(api.out, card(box), card(h('span', { class: 'dk-lab', style: 'margin-top:0' }, 'Or viewport units to pixels'), inv, invOut), card(tbl));
        const doInv = () => { const v = +inv.value || 0, [W, H] = api.size; invOut.textContent = `${v}vw = ${D.num(W * v / 100, 2)}px · ${v}vh = ${D.num(H * v / 100, 2)}px · ${v}vmin = ${D.num(Math.min(W, H) * v / 100, 2)}px · ${v}vmax = ${D.num(Math.max(W, H) * v / 100, 2)}px`; };
        inv.addEventListener('input', doInv);
        api.update = () => {
          const o = api.opts, [W, H] = o.device === 'custom' ? [o.w, o.h] : o.device.split('x').map(Number); api.size = [W, H];
          const u = [['vw', o.px / W * 100], ['vh', o.px / H * 100], ['vmin', o.px / Math.min(W, H) * 100], ['vmax', o.px / Math.max(W, H) * 100]];
          PW.clear(box); put(box, h('div', { class: 'dk-big' }, o.px + 'px on ' + W + ' × ' + H), h('div', { class: 'dk-list' }, ...u.map(([k, v]) => item(k, D.num(v, 4) + k))), h('p', { class: 'dk-meta' }, 'On phones, 100vh can be taller than what shows while the address bar is visible. Use svh (smallest) or dvh (changes as the bar moves) for full-screen sections.'));
          doInv();
          PW.clear(tbl); tbl.appendChild(table(['vw', 'Pixels wide', 'vh', 'Pixels tall'], [1, 5, 10, 25, 33.333, 50, 75, 100].map((v) => [v + 'vw', D.num(W * v / 100, 1) + 'px', v + 'vh', D.num(H * v / 100, 1) + 'px'])));
        };
      },
    },
    'grid-calculator': {
      defaults: { width: 1200, columns: 12, gutter: 24, margin: 24 },
      controls: [n('width', 'Container width', 200, 4000, null, { unit: 'px' }), n('columns', 'Columns', 1, 24, 24), n('gutter', 'Gutter (gap between columns)', 0, 200, 80, { unit: 'px' }), n('margin', 'Side margin', 0, 400, 120, { unit: 'px' })],
      mount(api) {
        const err = h('div'), box = h('div'), code = codeBox('CSS', 'grid.css', 'text/css'), tbl = h('div');
        api.err = err; put(api.out, card(err, box, code.el), card(tbl));
        api.update = () => {
          PW.clear(err); const o = api.opts, g = D.gridCalc(o);
          PW.clear(box);
          const vis = h('div', { style: { display: 'grid', gridTemplateColumns: `${o.margin / o.width * 100}% repeat(${o.columns}, 1fr) ${o.margin / o.width * 100}%`, columnGap: (o.gutter / o.width * 100) + '%', height: '90px', border: '1px solid var(--line)', borderRadius: '10px', overflow: 'hidden', marginBottom: '10px' } }, h('div'), ...Array.from({ length: o.columns }, () => h('div', { style: 'background:rgba(239,68,68,.18);border-inline:1px solid rgba(239,68,68,.35)' })), h('div'));
          put(box, vis, h('div', { class: 'dk-big' }, D.num(g.col, 2) + 'px per column'), h('p', { class: 'dk-meta' }, `Content area ${D.num(g.inner, 2)}px: ${o.columns} columns, ${o.columns - 1} gutters of ${o.gutter}px, and ${o.margin}px each side.${g.col % 1 ? ' The column width is not a whole number; browsers handle this fine with 1fr.' : ''}`));
          code.set(g.css);
          PW.clear(tbl); tbl.appendChild(table(['Span', 'Width', 'Share of content'], g.spans.map((s) => [s.span + ' col', D.num(s.px, 2) + 'px', D.num(s.pct, 3) + '%'])));
        };
      },
    },
    'golden-ratio': {
      defaults: { value: 960 },
      controls: [n('value', 'Size to work from', 0.01, 100000, null, { step: 'any' })],
      note: 'The golden ratio is about 1.618. Many layouts and type scales use it because the parts feel balanced.',
      mount(api) {
        const box = h('div'); api.out.appendChild(box);
        api.update = () => {
          const v = api.opts.value, P = D.PHI, a = v / P, b = v - a;
          PW.clear(box);
          const W = 300, H = W / P, split = W / P;
          const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" style="width:100%;max-width:420px;display:block;margin:0 auto"><rect width="${W}" height="${H}" fill="#fde68a"/><rect width="${split}" height="${H}" fill="#f59e0b"/><rect x="${split}" width="${W - split}" height="${H - (W - split)}" fill="#fbbf24"/><text x="${split / 2}" y="${H / 2}" text-anchor="middle" font-size="16" font-family="system-ui" fill="#3b2400">a</text><text x="${split + (W - split) / 2}" y="${(H - (W - split)) / 2 + 5}" text-anchor="middle" font-size="14" font-family="system-ui" fill="#3b2400">b</text></svg>`;
          put(box, card(h('div', { html: svg }), h('div', { class: 'dk-list' }, item('Larger part a', D.num(a, 3)), item('Smaller part b', D.num(b, 3)), item('× 1.618', D.num(v * P, 3)), item('÷ 1.618', D.num(v / P, 3)), item('Golden height', D.num(v / P, 3))),
            h('p', { class: 'dk-meta' }, `Split ${D.num(v, 3)} into a main area of ${D.num(a, 2)} and a side area of ${D.num(b, 2)}, like a ${D.num(a / v * 100, 2)}% / ${D.num(b / v * 100, 2)}% layout.`)),
          card(h('span', { class: 'dk-lab', style: 'margin-top:0' }, 'Golden type scale from ' + D.num(v > 200 ? 16 : v, 2) + 'px'), table(['Step', 'Size'], [-2, -1, 0, 1, 2, 3, 4].map((i) => [i === 0 ? 'base' : (i > 0 ? '+' : '') + i, D.num((v > 200 ? 16 : v) * Math.pow(P, i), 2) + 'px']))));
        };
      },
    },
    'css-formatter': {
      defaults: { mode: 'pretty', indent: '2', comments: true },
      controls: [sel('mode', 'Make it', [['pretty', 'Readable'], ['min', 'Small (minified)']]), sel('indent', 'Indent with', [['2', '2 spaces'], ['4', '4 spaces'], ['tab', 'Tabs']]), chk('comments', 'Keep comments (minified keeps only /*! notes)')],
      note: 'Only spacing changes. Rules, values and their order stay as they are.',
      mount(api) {
        const ex = '/* Card */\n.card,.card--wide{padding:16px 20px;border-radius:12px;background:url("data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\'/>") no-repeat}\n@media (min-width:768px){.card{padding:24px}.card > h2{font: 600 1.25rem/1.2 system-ui, sans-serif}}';
        const box = h('div', { style: 'margin-top:12px' });
        put(api.out, sourceInput(api, { label: 'Paste CSS or open a .css file', accept: '.css,text/css', example: ex }), box);
        api.update = () => {
          PW.clear(box); if (!api.src.trim()) return;
          try {
            const out = D.formatCss(api.src, { minify: api.opts.mode === 'min', indent: api.opts.indent, comments: api.opts.comments }), c = codeBox(PW.formatBytes(D.byteLen(api.src)) + ' → ' + PW.formatBytes(D.byteLen(out)), (api.fileName || 'styles') + (api.opts.mode === 'min' ? '.min.css' : '.css'), 'text/css');
            c.set(out); box.appendChild(card(c.el));
          } catch (e) { box.appendChild(errBox(e.message)); }
        };
      },
    },
    'css-playground': {
      defaults: { width: 'full', example: 'card' }, keep: ['example'],
      controls: [sel('width', 'Preview width', [['full', 'Fit this page'], ['390', 'Phone (390px)'], ['768', 'Tablet (768px)'], ['1280', 'Laptop (1280px)']]), sel('example', 'Start from', [['card', 'A card'], ['flex', 'Flexbox row'], ['grid', 'Responsive grid'], ['center', 'Centre anything'], ['blank', 'Blank page']])],
      note: 'The preview runs HTML and CSS only. Scripts are switched off for safety. What you type is not saved, so save it as a file before you leave.',
      mount(api) {
        const EX = {
          card: ['<article class="card">\n  <h2>Hello there</h2>\n  <p>Edit the HTML and CSS to see changes straight away.</p>\n  <a href="#">Read more</a>\n</article>', 'body { font-family: system-ui, sans-serif; background: #f1f5f9; padding: 40px; }\n.card { max-width: 360px; background: #fff; border-radius: 16px; padding: 24px; box-shadow: 0 10px 30px rgba(15, 23, 42, .12); }\n.card h2 { margin: 0 0 8px; }\n.card a { color: #4f46e5; font-weight: 600; }'],
          flex: ['<nav class="bar">\n  <strong>Logo</strong>\n  <a href="#">Home</a>\n  <a href="#">Work</a>\n  <a href="#">Contact</a>\n</nav>', 'body { margin: 0; font-family: system-ui, sans-serif; }\n.bar { display: flex; gap: 20px; align-items: center; padding: 16px 24px; background: #111827; color: #fff; }\n.bar strong { margin-right: auto; }\n.bar a { color: #cbd5e1; text-decoration: none; }'],
          grid: ['<div class="grid">\n  <div>1</div><div>2</div><div>3</div>\n  <div>4</div><div>5</div><div>6</div>\n</div>', 'body { font-family: system-ui, sans-serif; padding: 24px; }\n.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 12px; }\n.grid div { background: #e0e7ff; border-radius: 12px; padding: 40px 0; text-align: center; font-size: 24px; }'],
          center: ['<div class="wrap">\n  <div class="box">Centred</div>\n</div>', 'html, body { height: 100%; margin: 0; }\n.wrap { height: 100%; display: grid; place-items: center; background: #fdf2f8; }\n.box { padding: 20px 28px; background: #db2777; color: #fff; border-radius: 12px; font: 600 20px system-ui, sans-serif; }'],
          blank: ['', ''],
        };
        const html = h('textarea', { class: 'input dk-in', rows: 8, spellcheck: 'false', autocapitalize: 'off', 'aria-label': 'HTML' }), cssTa = h('textarea', { class: 'input dk-in', rows: 8, spellcheck: 'false', autocapitalize: 'off', 'aria-label': 'CSS' });
        const frame = h('iframe', { class: 'dk-frame', sandbox: '', title: 'Preview', referrerpolicy: 'no-referrer' });
        const doc = () => `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Playground</title>\n<style>\n${cssTa.value}\n</style>\n</head>\n<body>\n${html.value}\n</body>\n</html>\n`;
        const draw = () => { frame.srcdoc = doc(); const w = api.opts.width; frame.style.width = w === 'full' ? '100%' : w + 'px'; frame.style.maxWidth = 'none'; };
        const load = (k) => { const e = EX[k] || EX.card; html.value = e[0]; cssTa.value = e[1]; draw(); };
        [html, cssTa].forEach((t) => t.addEventListener('input', PW.debounce(draw, 300)));
        put(api.out, card(h('div', { class: 'dk-two' }, h('div', null, h('span', { class: 'dk-lab', style: 'margin-top:0' }, 'HTML'), html), h('div', null, h('span', { class: 'dk-lab', style: 'margin-top:0' }, 'CSS'), cssTa))),
          card(h('div', { class: 'dk-scroll' }, frame), h('div', { class: 'dk-row' }, btn('download', 'Save .html', () => saveText(doc(), 'playground.html', 'text/html'), true), copyBtn(() => cssTa.value, 'Copy CSS'), copyBtn(() => html.value, 'Copy HTML'))));
        let loaded = false;
        api.update = (key) => { if (!loaded || key === 'example') { load(api.opts.example); loaded = true; } else draw(); };
      },
    },
    'lorem-ipsum': {
      defaults: { unit: 'paragraphs', count: 3, format: 'text', classic: true, seed: 1 }, keep: ['seed'],
      controls: [sel('unit', 'Make', [['paragraphs', 'Paragraphs'], ['sentences', 'Sentences'], ['words', 'Words'], ['list', 'List items']]), n('count', 'How many', 1, 5000, 20), sel('format', 'As', [['text', 'Plain text'], ['html', 'HTML'], ['markdown', 'Markdown']]), chk('classic', 'Start with "Lorem ipsum dolor sit amet"')],
      mount(api) {
        const ta = h('textarea', { class: 'input dk-in', rows: 14, readonly: true }), meta = h('p', { class: 'dk-meta' });
        put(api.out, card(ta, meta, h('div', { class: 'dk-row' }, btn('refresh-cw', 'New text', () => { api.opts.seed = 1 + Math.floor(Math.random() * 1e9); api.update(); }, true), copyBtn(() => ta.value, 'Copy'), btn('download', 'Save', () => saveText(ta.value, 'lorem-ipsum.' + (api.opts.format === 'html' ? 'html' : api.opts.format === 'markdown' ? 'md' : 'txt'))))));
        api.update = () => { const t = D.lorem(api.opts); ta.value = t; const plain = t.replace(/<[^>]+>/g, ' '); meta.textContent = (plain.match(/[A-Za-z]+/g) || []).length + ' words, ' + plain.replace(/\s+/g, ' ').trim().length + ' characters.'; };
      },
    },
    'aspect-ratio': {
      defaults: { preset: '', w: 1920, h: 1080, nw: 1280, nh: 600 }, keep: ['preset'],
      controls: [sel('preset', 'Common sizes', [['', 'Pick one…'], ['1920x1080', 'Full HD video 16:9'], ['3840x2160', '4K video 16:9'], ['1080x1920', 'Phone story 9:16'], ['1080x1080', 'Square 1:1'], ['1080x1350', 'Portrait post 4:5'], ['1200x630', 'Link preview 1.91:1'], ['1500x500', 'Header 3:1'], ['4032x3024', 'Phone photo 4:3'], ['6000x4000', 'Camera photo 3:2'], ['2560x1080', 'Ultrawide 21:9']]),
        n('w', 'Width', 1, 100000, null), n('h', 'Height', 1, 100000, null), n('nw', 'New width (height worked out)', 1, 100000, null), n('nh', 'New height (width worked out)', 1, 100000, null)],
      mount(api) {
        const err = h('div'), box = h('div'); api.err = err; put(api.out, card(err, box));
        api.update = (key) => {
          const o = api.opts; PW.clear(err);
          if (key === 'preset' && o.preset) { const [w, hh] = o.preset.split('x').map(Number); o.preset = ''; o.w = w; o.h = hh; api.set('w', w); return; }
          const r = D.ratioOf(o.w, o.h); PW.clear(box);
          const scale = Math.min(260 / o.w, 160 / o.h);
          put(box, h('div', { class: 'dk-stage', style: 'min-height:200px' }, h('div', { style: { width: o.w * scale + 'px', height: o.h * scale + 'px', background: 'linear-gradient(135deg,#a78bfa,#f472b6)', borderRadius: '8px', display: 'grid', placeItems: 'center', color: '#fff', fontWeight: '700' } }, r.label)),
            h('div', { class: 'dk-big', style: 'margin-top:12px' }, r.label), h('p', { class: 'dk-meta' }, `${o.w} × ${o.h} · ${D.num(r.decimal, 4)} to 1${r.near ? ' · close to ' + r.near : ''}`),
            h('div', { class: 'dk-list' }, item('Width ' + o.nw, '→ height ' + D.num(o.nw * o.h / o.w, 2)), item('Height ' + o.nh, '→ width ' + D.num(o.nh * o.w / o.h, 2)), item('CSS', 'aspect-ratio: ' + r.w + ' / ' + r.h + ';'), item('Padding trick', 'padding-top: ' + D.num(o.h / o.w * 100, 4) + '%;')));
        };
      },
    },
    'dpi-calculator': {
      defaults: { mode: 'print', w: 3000, h: 2000, dpi: 300, sw: 2556, sh: 1179, diag: 6.1 },
      controls: [sel('mode', 'Work out', [['print', 'Print size from pixels'], ['screen', 'Screen pixel density (PPI)']]), n('w', 'Image width', 1, 100000, null, { unit: 'px', when: (o) => o.mode === 'print' }), n('h', 'Image height', 1, 100000, null, { unit: 'px', when: (o) => o.mode === 'print' }), n('dpi', 'Print resolution', 30, 2400, null, { unit: 'DPI', when: (o) => o.mode === 'print' }),
        n('sw', 'Screen width', 1, 20000, null, { unit: 'px', when: (o) => o.mode === 'screen' }), n('sh', 'Screen height', 1, 20000, null, { unit: 'px', when: (o) => o.mode === 'screen' }), n('diag', 'Screen size (diagonal)', 0.5, 300, null, { step: 0.1, unit: 'inches', when: (o) => o.mode === 'screen' })],
      mount(api) {
        const err = h('div'), box = h('div'); api.err = err; put(api.out, card(err, box));
        api.update = () => {
          const o = api.opts; PW.clear(err); PW.clear(box);
          if (o.mode === 'screen') {
            const r = D.screenPpi(o.sw, o.sh, o.diag);
            put(box, h('div', { class: 'dk-big' }, D.num(r.ppi, 1) + ' PPI'), table(null, [['Dot pitch', D.num(r.pitch, 4) + ' mm'], ['Screen width', D.num(r.widthIn, 2) + ' in (' + D.num(r.widthIn * 2.54, 1) + ' cm)'], ['Screen height', D.num(r.heightIn, 2) + ' in (' + D.num(r.heightIn * 2.54, 1) + ' cm)'], ['Pixels', D.num(r.megapixels, 2) + ' million'], ['Aspect ratio', D.ratioOf(o.sw, o.sh).label]]),
              h('p', { class: 'dk-meta' }, r.ppi >= 300 ? 'Sharp enough that most people cannot see single pixels at phone distance.' : r.ppi >= 150 ? 'Typical for laptops and monitors seen from arm’s length.' : 'Low density: pixels may show up close.'));
            return;
          }
          const win = o.w / o.dpi, hin = o.h / o.dpi;
          const sizes = [['4 × 6 in', 4, 6], ['5 × 7 in', 5, 7], ['8 × 10 in', 8, 10], ['A5', 5.83, 8.27], ['A4', 8.27, 11.69], ['Letter', 8.5, 11], ['A3', 11.69, 16.54], ['A2 poster', 16.54, 23.39]];
          const fit = (pw, ph) => { const land = o.w >= o.h, a = land ? Math.max(pw, ph) : Math.min(pw, ph), b = land ? Math.min(pw, ph) : Math.max(pw, ph); return Math.min(o.w / a, o.h / b); };
          const q = (d) => h('span', { class: d >= 300 ? 'dk-pass' : d >= 150 ? '' : 'dk-fail' }, d >= 300 ? 'Great' : d >= 200 ? 'Good' : d >= 150 ? 'Fine from a distance' : 'Too low');
          put(box, h('div', { class: 'dk-big' }, D.num(win, 2) + ' × ' + D.num(hin, 2) + ' in'), h('p', { class: 'dk-meta' }, `${D.num(win * 2.54, 2)} × ${D.num(hin * 2.54, 2)} cm at ${o.dpi} DPI. Changing DPI does not change the pixels, only how big each one prints.`),
            h('span', { class: 'dk-lab' }, 'Common print sizes with these pixels'), table(['Size', 'DPI you get', 'Quality'], sizes.map(([l, a, b]) => { const d = fit(a, b); return [l, Math.round(d) + ' DPI', q(d)]; })),
            h('span', { class: 'dk-lab' }, 'Pixels needed at ' + o.dpi + ' DPI'), table(['Size', 'Pixels'], sizes.slice(0, 6).map(([l, a, b]) => [l, Math.round(a * o.dpi) + ' × ' + Math.round(b * o.dpi)])));
        };
      },
    },
    'font-inspector': { kind: 'font' },
  };
  function D_RATIOS() { return (PW.designCore ? PW.designCore.RATIOS : [[1.25, 'Major third']]).map(([r, l]) => [r, l + ' (' + r + ')']); }

  /* ---------- font inspector (file based) ---------- */
  function mountFont(root) {
    css();
    const opts = Object.assign({ text: 'The quick brown fox jumps over the lazy dog 0123456789', size: 40 }, store.get('font-inspector', {}));
    let face = null, info = null, fam = null;
    const sh = PW.shell(root, { mode: 'file', stage: false, accept: '.ttf,.otf,.woff,.woff2,.ttc,font/ttf,font/otf,font/woff,font/woff2', title: 'Drop a font file here', hint: 'TTF, OTF, WOFF or WOFF2. It is read on this device.', icon: 'type', chooseLabel: 'Choose a font', sample: false, panelTitle: 'Preview',
      onReset() { if (face) { try { document.fonts.delete(face); } catch (e) { /* ignore */ } face = null; } },
      async onLoad(files, s) {
        const f = files[0]; PW.clear(s.main); PW.clear(s.panelBody);
        if (f.size > 60e6) { s.main.appendChild(errBox('That file is too big to be a font.')); return; }
        const buf = await f.arrayBuffer();
        try { info = await D.readFont(buf); } catch (e) { s.main.appendChild(errBox(e.message)); return; }
        fam = 'PW Inspect ' + Date.now();
        try { if (face) document.fonts.delete(face); face = new FontFace(fam, buf); await face.load(); document.fonts.add(face); } catch (e) { face = null; }
        const prev = h('div', { style: 'word-break:break-word;line-height:1.25' });
        const drawPrev = () => { prev.style.fontFamily = face ? '"' + fam + '", system-ui' : 'system-ui'; prev.style.fontSize = opts.size + 'px'; prev.textContent = opts.text; };
        const ti = h('textarea', { class: 'input dk-in', rows: 3, style: 'min-height:80px;font-family:inherit;font-size:15px' }); ti.value = opts.text;
        ti.addEventListener('input', () => { opts.text = ti.value; drawPrev(); });
        const sz = h('input', { type: 'range', min: 10, max: 160, value: opts.size, style: 'width:100%', 'aria-label': 'Preview size' });
        sz.addEventListener('input', () => { opts.size = +sz.value; drawPrev(); store.set('font-inspector', { size: opts.size }); });
        put(s.panelBody, h('span', { class: 'dk-lab' }, 'Preview text'), ti, h('span', { class: 'dk-lab' }, 'Size'), sz, h('p', { class: 'dk-meta' }, 'The font is only loaded into this page for the preview. It is not installed or uploaded.'));
        drawPrev();
        const N = info.names || {}, upm = info.unitsPerEm;
        const em = (v) => (v == null ? 'n/a' : v + (upm ? ' (' + D.num(v / upm, 3) + ' em)' : ''));
        const rows = [['File', f.name + ' · ' + PW.formatBytes(f.size)], ['Format', info.format + (info.flavor ? ', ' + info.flavor : '')]];
        ['Family', 'Style', 'Full name', 'Version', 'Typographic family', 'Typographic style', 'PostScript name', 'Designer', 'Maker', 'Designer website', 'Maker website', 'Copyright', 'Trademark', 'Licence', 'Licence link', 'Description'].forEach((k) => { if (N[k]) rows.push([k, N[k]]); });
        if (info.weight) rows.push(['Weight', info.weight + ' (' + D.weightName(info.weight) + ')']);
        if (info.italicAngle != null) rows.push(['Italic angle', D.num(info.italicAngle, 2) + '°']);
        if (info.monospace != null) rows.push(['Fixed width', info.monospace ? 'Yes' : 'No']);
        if (info.glyphs) rows.push(['Glyphs', info.glyphs.toLocaleString('en')]);
        if (info.chars != null) rows.push(['Characters mapped', info.chars.toLocaleString('en')]);
        if (info.embedding) rows.push(['Embedding', info.embedding]);
        if (info.vendor) rows.push(['Vendor code', info.vendor]);
        if (info.created) rows.push(['Created', info.created]);
        if (info.modified) rows.push(['Changed', info.modified]);
        const metrics = upm ? [['Units per em', upm], ['Ascender', em(info.ascender)], ['Descender', em(info.descender)], ['Line gap', em(info.lineGap)], ['Cap height', em(info.capHeight)], ['x-height', em(info.xHeight)], ['Typo ascender / descender', info.typoAscender != null ? info.typoAscender + ' / ' + info.typoDescender : 'n/a'], ['Win ascent / descent', info.winAscent != null ? info.winAscent + ' / ' + info.winDescent : 'n/a']] : [];
        const glyphs = face && info.ranges ? D.sampleChars(info, 300) : [];
        put(s.main, card(prev),
          info.limited ? card(h('p', { class: 'dk-meta', style: 'margin:0' }, `WOFF2 files are packed with Brotli, which this tool cannot unpack, so names and metrics are not shown. The preview works. Convert the font to TTF or WOFF to see everything. It has ${info.numTables} tables and unpacks to ${PW.formatBytes(info.sfntSize)}.`)) : null,
          card(table(null, rows)),
          metrics.length ? card(h('span', { class: 'dk-lab', style: 'margin-top:0' }, 'Vertical metrics'), table(null, metrics)) : null,
          info.axes && info.axes.length ? card(h('span', { class: 'dk-lab', style: 'margin-top:0' }, 'Variable font axes (' + info.instances + ' named styles)'), table(['Axis', 'From', 'Default', 'To'], info.axes.map((a) => [a.tag, D.num(a.min, 2), D.num(a.def, 2), D.num(a.max, 2)]))) : null,
          info.features && info.features.length ? card(h('span', { class: 'dk-lab', style: 'margin-top:0' }, 'OpenType features'), h('div', null, ...info.features.map((t) => h('span', { class: 'dk-tag' }, t))), h('p', { class: 'dk-meta' }, 'Turn one on in CSS with font-feature-settings, for example "' + info.features[0] + '" 1.')) : null,
          info.blocks && info.blocks.length ? card(h('span', { class: 'dk-lab', style: 'margin-top:0' }, 'Languages and symbols covered'), table(['Block', 'Characters'], info.blocks.map((b) => [b.name, b.have + ' of ' + b.total]))) : null,
          glyphs.length ? card(h('span', { class: 'dk-lab', style: 'margin-top:0' }, 'Characters' + (info.chars > glyphs.length ? ' (first ' + glyphs.length + ')' : '')), h('div', { class: 'dk-glyphs', style: { fontFamily: '"' + fam + '"' } }, ...glyphs.map((c) => h('span', { title: 'U+' + c.toString(16).toUpperCase().padStart(4, '0') }, String.fromCodePoint(c))))) : null,
          info.tables && info.tables.length ? card(h('span', { class: 'dk-lab', style: 'margin-top:0' }, 'Tables'), h('div', null, ...info.tables.map(([t, l]) => h('span', { class: 'dk-tag' }, t.trim() + ' ' + PW.formatBytes(l))))) : null);
      } });
    return sh;
  }

  function mount(root, id) {
    const spec = TOOLS[id];
    if (!spec) throw new Error('Unknown design tool ' + id);
    if (spec.kind === 'font') return mountFont(root);
    return mountTool(root, id, spec);
  }
  async function ready() { if (!PW.designCore) await PW.loadScript(CORE); D = PW.designCore; return PW.designKit; }
  PW.designKit = { mount, ready, TOOLS, STACKS, hasFont, scope };
})(window.PW);
