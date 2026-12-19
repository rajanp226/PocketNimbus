/* Data kit: the screens for the Data tools (CSV, JSON, YAML, statistics, SQL and test data).
 * The work itself is in tools/_data-core.js. Files are read in this browser and nothing is uploaded.
 * Only option choices are kept on this device (localStorage pw:data:*); your data is never saved. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', YAML = 'vendor/js-yaml/js-yaml.min.js';
  let D = PW.dataCore;
  const h = (...x) => PW.h(...x);
  const store = {
    get(k, d) { try { const v = localStorage.getItem('pw:data:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('pw:data:' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };
  const loadYaml = () => (window.jsyaml ? Promise.resolve() : PW.loadScript(YAML));

  function css() {
    if (document.getElementById('dk-css')) return;
    document.head.appendChild(h('style', { id: 'dk-css' }, `
    .dk-card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-lg); padding: 14px; box-shadow: var(--sh-1); margin-bottom: 12px; }
    .dk-lab { display: block; font-size: 12.5px; color: var(--muted); margin: 10px 0 4px; }
    .dk-card > .dk-lab:first-child, .dk-head .dk-lab { margin-top: 0; }
    .dk-head { display: flex; gap: 8px; align-items: center; justify-content: space-between; flex-wrap: wrap; margin-bottom: 6px; }
    .dk-ta { width: 100%; min-height: 160px; resize: vertical; font-family: var(--mono); font-size: 13.5px; line-height: 1.45; tab-size: 2; white-space: pre; overflow-wrap: normal; overflow-x: auto; }
    @media (max-width: 600px) { .dk-ta { font-size: 16px; } }
    .dk-ta.out { background: var(--paper-2, #f6f4ef); }
    .dk-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-top: 8px; }
    .dk-row .grow { flex: 1; min-width: 0; }
    .dk-btn-s { min-height: 36px; padding: 6px 12px; font-size: 14px; }
    .dk-meta { color: var(--muted); font-size: 12.5px; margin-top: 8px; line-height: 1.45; }
    .dk-scroll { overflow: auto; max-height: 60vh; border: 1px solid var(--line); border-radius: 10px; margin-top: 8px; -webkit-overflow-scrolling: touch; background: #fff; }
    .dk-tbl { border-collapse: collapse; font-size: 13px; min-width: 100%; }
    .dk-tbl th, .dk-tbl td { border-bottom: 1px solid var(--line); border-right: 1px solid var(--line); padding: 5px 8px; text-align: left; vertical-align: top; white-space: nowrap; max-width: 20em; overflow: hidden; text-overflow: ellipsis; }
    .dk-tbl th { position: sticky; top: 0; background: var(--surface-2, #f3f1ec); font-weight: 600; z-index: 1; }
    .dk-tbl td.n, .dk-tbl th.n { text-align: right; font-variant-numeric: tabular-nums; color: var(--muted); }
    .dk-tbl td.num { text-align: right; font-variant-numeric: tabular-nums; }
    .dk-tbl td.miss { background: #fff4d6; }
    .dk-tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 8px; margin-top: 4px; }
    .dk-tile { border: 1px solid var(--line); border-radius: 12px; padding: 8px 10px; background: #fff; min-width: 0; }
    .dk-tile span { display: block; font-size: 12px; color: var(--muted); }
    .dk-tile b { display: block; font-size: 18px; font-variant-numeric: tabular-nums; word-break: break-all; font-weight: 600; }
    .dk-tile.big b { font-size: 26px; }
    .dk-box { border-radius: var(--r); padding: 10px 12px; margin-top: 4px; font-size: 14px; border: 1px solid var(--line); display: flex; gap: 8px; align-items: flex-start; }
    .dk-box.good { background: #e8f5ee; border-color: #b6dcc6; } .dk-box.bad { background: #fdecea; border-color: #f3c1bb; } .dk-box.warn { background: #fff6e0; border-color: #f0d9a0; }
    .dk-list { list-style: none; padding: 0; margin: 8px 0 0; display: grid; gap: 4px; font-size: 13.5px; max-height: 50vh; overflow: auto; }
    .dk-list li { padding: 6px 8px; border-radius: 8px; background: var(--paper-2, #f6f4ef); word-break: break-word; }
    .dk-list code { font-family: var(--mono); font-size: 12.5px; }
    .dk-add { border-left: 3px solid #2f8f6b; } .dk-del { border-left: 3px solid #c0392b; } .dk-chg { border-left: 3px solid #d49a1f; }
    .dk-opts label.dk-chk { display: flex; gap: 8px; align-items: center; margin: 8px 0; font-size: 14px; }
    .dk-opts select, .dk-opts input[type=text], .dk-opts input[type=number] { width: 100%; font-size: 16px; min-height: 40px; }
    .dk-cols { display: grid; gap: 2px; max-height: 220px; overflow: auto; border: 1px solid var(--line); border-radius: 10px; padding: 4px 8px; }
    .dk-cols label { display: flex; gap: 8px; align-items: center; font-size: 14px; padding: 4px 0; }
    .dk-cols em { font-style: normal; color: var(--muted); font-size: 12px; margin-left: auto; }
    .dk-cond { display: grid; gap: 4px; padding: 8px; border: 1px solid var(--line); border-radius: 10px; margin-top: 6px; }
    .dk-tree { font-family: var(--mono); font-size: 13px; line-height: 1.6; overflow: auto; max-height: 65vh; padding: 6px 2px; }
    .dk-tree ul { list-style: none; margin: 0; padding-left: 16px; border-left: 1px dashed var(--line); }
    .dk-tree > ul { padding-left: 0; border: 0; }
    .dk-tree li { white-space: nowrap; }
    .dk-tree button.tg { border: 0; background: none; font: inherit; cursor: pointer; padding: 2px 4px; color: var(--ink); border-radius: 6px; min-height: 28px; }
    .dk-tree button.tg:hover { background: var(--surface-2); }
    .dk-tree .k { color: #8b3a8f; } .dk-tree .s { color: #1f6b4f; white-space: pre-wrap; word-break: break-word; } .dk-tree .nu { color: #1f5f9a; } .dk-tree .b { color: #b3541e; } .dk-tree .z { color: #888; } .dk-tree .c { color: var(--muted); font-size: 12px; }
    .dk-tree .hit { background: #ffe58a; border-radius: 3px; }
    .dk-tree .pth { opacity: 0; font-size: 11px; color: var(--muted); margin-left: 6px; } .dk-tree li:hover > .ln .pth { opacity: 1; }
    .dk-grid td[contenteditable] { outline: none; min-width: 4em; }
    .dk-grid td[contenteditable]:focus { background: #eef5ff; box-shadow: inset 0 0 0 2px #5b8def; white-space: pre-wrap; text-overflow: clip; min-width: 10em; }
    .dk-grid td.n { white-space: nowrap; }
    .dk-grid th button { border: 0; background: none; font: inherit; font-weight: 600; cursor: pointer; padding: 0; color: inherit; text-align: left; }
    .dk-grid tr.sel td { background: #eef5ff; }
    .dk-pager { display: flex; gap: 8px; align-items: center; justify-content: flex-end; margin-top: 8px; font-size: 13px; color: var(--muted); }
    .dk-field { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr) auto; gap: 6px; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--line); }
    .dk-field .ex { grid-column: 1 / -1; display: flex; gap: 6px; flex-wrap: wrap; }
    .dk-field .ex input { flex: 1; min-width: 80px; }
    .dk-field input, .dk-field select { font-size: 16px; min-height: 38px; width: 100%; }
    .dk-chart { width: 100%; height: auto; display: block; background: #fff; border-radius: 10px; }
    .dk-seg { display: inline-flex; border: 1px solid var(--line); border-radius: 999px; padding: 3px; gap: 2px; background: var(--surface-2); flex-wrap: wrap; }
    .dk-seg button { border: 0; background: none; padding: 7px 12px; border-radius: 999px; font: inherit; font-size: 14px; cursor: pointer; color: var(--ink-2); min-height: 36px; }
    .dk-seg button.on { background: var(--ink); color: var(--paper, #fff); }
    `));
  }

  /* ---------- small helpers ---------- */
  async function copyText(t) {
    if (!t) return;
    const fallback = () => { const ta = h('textarea', { style: 'position:fixed;top:0;left:0;opacity:0' }); ta.value = t; document.body.appendChild(ta); ta.focus(); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ } ta.remove(); return ok; };
    try { await navigator.clipboard.writeText(t); PW.toast('Copied'); } catch (e) { if (fallback()) PW.toast('Copied'); else PW.toast('Could not copy. Select the text and copy it.', 'error'); }
  }
  const btn = (icon, label, onClick, cls) => { const b = h('button', { type: 'button', class: 'btn dk-btn-s' + (cls ? ' ' + cls : '') }, icon ? PW.icon(icon, 16) : null, label || ''); if (!label) b.setAttribute('aria-label', icon); b.addEventListener('click', onClick); return b; };
  const errBox = (msg, hint) => h('div', { class: 'dk-box bad', role: 'alert' }, PW.icon('circle-alert', 18), h('div', null, h('div', null, msg), hint ? h('div', { class: 'dk-meta', style: 'margin-top:2px' }, hint) : null));
  const okBox = (msg, tone) => h('div', { class: 'dk-box ' + (tone || 'good') }, PW.icon(tone === 'warn' ? 'circle-alert' : 'circle-check', 18), h('div', null, msg));
  const saveBlob = (text, name, type) => PW.download(new Blob([text], { type: (type || 'text/plain') + ';charset=utf-8' }), name);
  const tiles = (list, big) => h('div', { class: 'dk-tiles' }, ...list.filter(Boolean).map(([l, v]) => h('div', { class: 'dk-tile' + (big ? ' big' : '') }, h('span', null, l), h('b', null, String(v)))));
  const plural = (n, a, b) => n.toLocaleString('en') + ' ' + (n === 1 ? a : b || a + 's');
  const MAX_SHOW = 2e6;

  function readFile(file) {
    if (file.size > 300 * 1048576) return Promise.reject(new Error('That file is over 300 MB, which is more than a browser tab can work with comfortably.'));
    return file.text();
  }

  // A file picked on the home page's "drop any file" card comes along in PW.handoff.
  function takeHandoff(inp, then) {
    const hf = PW.handoff; if (!hf || !hf.length) return false;
    PW.handoff = null;
    readFile(hf[0]).then((t) => { inp.set(t, hf[0].name + ' · ' + PW.formatBytes(hf[0].size)); if (then) then(hf[0]); }).catch((e) => PW.toast(e.message, 'error'));
    return true;
  }

  // The open button names the file this tool reads: Open a CSV file, Open a JSON file, ...
  function openLabel(id, spec) {
    const t = (id + ' ' + (spec.inputLabel || '')).toLowerCase();
    if (/numbers|statistic|deviation|percentile/.test(t)) return 'Open a CSV or text file';
    if (/^(json-to|json-)|json/.test(t.split(' ')[0]) && !/^(csv|tsv)-/.test(t)) return /yaml/.test(t) ? 'Open a YAML or JSON file' : 'Open a JSON file';
    if (/yaml/.test(t)) return 'Open a YAML or JSON file';
    if (/csv|tsv/.test(t)) return 'Open a CSV file';
    return 'Open a file';
  }
  // A text box with Open, Paste, Example and Clear.
  function inputBox(o) {
    const id = 'dk-in-' + Math.random().toString(36).slice(2, 8);
    const ta = h('textarea', { class: 'input dk-ta', id, placeholder: o.placeholder || 'Paste here, or open a file', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', wrap: 'off', rows: o.rows || 10 });
    ta.setAttribute('autocorrect', 'off');
    const file = h('input', { type: 'file', accept: o.accept || '.csv,.tsv,.txt,.json,.yaml,.yml,text/*,application/json', hidden: true });
    const name = h('span', { class: 'dk-meta', style: 'margin:0' });
    const set = (t, label) => { ta.value = t; name.textContent = label || ''; o.onChange(); };
    file.addEventListener('change', async () => { const f = file.files[0]; file.value = ''; if (!f) return; try { const t = await readFile(f); set(t, f.name + ' · ' + PW.formatBytes(f.size)); if (o.onFile) o.onFile(f); } catch (e) { PW.toast(e.message, 'error'); } });
    ta.addEventListener('input', () => { name.textContent = ''; o.onChange(); });
    ta.addEventListener('dragover', (e) => { e.preventDefault(); });
    ta.addEventListener('drop', async (e) => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (!f) return; e.preventDefault(); e.stopPropagation(); try { set(await readFile(f), f.name + ' · ' + PW.formatBytes(f.size)); } catch (er) { PW.toast(er.message, 'error'); } });
    ta.addEventListener('keydown', (e) => { if (e.key === 'Tab' && !e.shiftKey && o.tabs !== false) { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText(o.tabText || '  ', s, ta.selectionEnd, 'end'); o.onChange(); } });
    const paste = btn('clipboard-paste', 'Paste', async () => { try { set(await navigator.clipboard.readText()); } catch (e) { PW.toast('Paste into the box with a long press, or Ctrl+V.', 'error'); ta.focus(); } });
    const el = h('div', { class: 'dk-card' },
      h('div', { class: 'dk-head' }, h('label', { class: 'dk-lab', for: id }, o.label || 'Your data'), name),
      ta, file,
      h('div', { class: 'dk-row' }, btn('upload', o.openLabel || 'Open file', () => file.click(), 'btn-primary'), paste, o.sample != null ? btn('sparkles', 'Example', () => set(o.sample, 'Example')) : null, btn('x', 'Clear', () => { set(''); ta.focus(); })));
    return { el, ta, get: () => ta.value, set };
  }

  // A read-only result with Copy and Save.
  function outputBox(label) {
    const ta = h('textarea', { class: 'input dk-ta out', readonly: true, spellcheck: 'false', wrap: 'off', rows: 12, 'aria-label': label || 'Result' });
    const note = h('p', { class: 'dk-meta', hidden: true });
    let text = '', name = 'data.txt', mime = 'text/plain';
    const copy = btn('copy', 'Copy', () => copyText(text), 'btn-primary'), save = btn('download', 'Save', () => saveBlob(text, name, mime));
    const el = h('div', { class: 'dk-card' }, h('span', { class: 'dk-lab' }, label || 'Result'), ta, note, h('div', { class: 'dk-row' }, copy, save));
    return {
      el,
      set(t, n, m) { text = t == null ? '' : t; if (n) name = n; if (m) mime = m; el.hidden = false; ta.value = text.length > MAX_SHOW ? text.slice(0, MAX_SHOW) : text; note.hidden = text.length <= MAX_SHOW; note.textContent = 'Showing the first ' + PW.formatBytes(MAX_SHOW) + ' of ' + PW.formatBytes(text.length) + '. Save gets all of it.'; save.lastChild.textContent = 'Save ' + (name.match(/\.\w+$/) || ['.txt'])[0]; },
      hide() { el.hidden = true; text = ''; },
      get: () => text,
    };
  }

  function tablePreview(head, body, o) {
    o = o || {};
    const max = o.max || 100, rows = body.slice(0, max);
    const isNum = head.map((_, i) => rows.length && rows.every((r) => r[i] === '' || r[i] == null || D.isNumText(r[i])));
    const nulls = o.missing;
    const t = h('table', { class: 'dk-tbl' },
      h('thead', null, h('tr', null, h('th', { class: 'n' }, '#'), ...head.map((x) => h('th', null, String(x))))),
      h('tbody', null, ...rows.map((r, k) => h('tr', null, h('td', { class: 'n' }, String(k + 1)), ...head.map((_, i) => { const v = r[i] == null ? '' : String(r[i]); return h('td', { class: (isNum[i] ? 'num' : '') + (nulls && nulls(v) ? ' miss' : '') }, v.length > 300 ? v.slice(0, 300) + '…' : v); })))));
    return h('div', null, h('div', { class: 'dk-scroll' }, t), body.length > max ? h('p', { class: 'dk-meta' }, 'Showing the first ' + max + ' of ' + body.length.toLocaleString('en') + ' rows. Save or copy gets them all.') : null);
  }

  /* ---------- side-panel controls ---------- */
  const DELIM_OPT = { type: 'select', key: 'delim', label: 'Delimiter in your data', options: [['auto', 'Detect it'], [',', 'Comma (,)'], [';', 'Semicolon (;)'], ['tab', 'Tab'], ['|', 'Pipe (|)']] };
  const HEADER_OPT = { type: 'check', key: 'header', label: 'First row is the header' };
  const OUT_DELIM = { type: 'select', key: 'outDelim', label: 'Delimiter in the result', options: [['same', 'Same as the input'], [',', 'Comma (,)'], [';', 'Semicolon (;)'], ['tab', 'Tab'], ['|', 'Pipe (|)']] };
  const INDENT_OPT = { type: 'select', key: 'indent', label: 'Indent', options: [[2, '2 spaces'], [4, '4 spaces'], ['tab', 'Tabs'], [0, 'None (one line)']] };
  const FILTER_OPS = [['contains', 'contains'], ['not-contains', 'does not contain'], ['equals', 'is'], ['not-equals', 'is not'], ['starts', 'starts with'], ['ends', 'ends with'], ['gt', 'is more than'], ['gte', 'is at least'], ['lt', 'is less than'], ['lte', 'is at most'], ['empty', 'is empty'], ['not-empty', 'is not empty'], ['regex', 'matches pattern']];

  function buildPanel(panel, spec, opts, ctx, onChange) {
    const wrap = h('div', { class: 'dk-opts' });
    const head = ctx.head || [];
    for (const c of spec.controls || []) {
      if (c.when && !c.when(opts)) continue;
      const lab = (t) => h('span', { class: 'dk-lab' }, t);
      if (c.type === 'check') {
        const el = h('input', { type: 'checkbox' }); el.checked = !!opts[c.key];
        el.addEventListener('change', () => { opts[c.key] = el.checked; onChange(true); });
        wrap.appendChild(h('label', { class: 'dk-chk' }, el, c.label));
      } else if (c.type === 'select') {
        const el = h('select', { class: 'input', 'aria-label': c.label }, ...c.options.map(([v, l]) => h('option', { value: String(v) }, l)));
        el.value = String(opts[c.key]);
        el.addEventListener('change', () => { opts[c.key] = typeof c.options.find((x) => String(x[0]) === el.value)[0] === 'number' ? Number(el.value) : el.value; onChange(true); });
        wrap.appendChild(h('div', null, lab(c.label), el));
      } else if (c.type === 'number' || c.type === 'text') {
        const el = h('input', { type: c.type, class: 'input', placeholder: c.placeholder || '', 'aria-label': c.label, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
        if (c.type === 'number') { el.min = c.min; el.max = c.max; el.step = c.step || 1; el.inputMode = 'decimal'; }
        el.value = opts[c.key] == null ? '' : opts[c.key];
        el.addEventListener('input', PW.debounce(() => { opts[c.key] = c.type === 'number' ? (el.value === '' ? '' : Math.max(c.min == null ? -Infinity : c.min, Math.min(c.max == null ? Infinity : c.max, Number(el.value)))) : el.value; onChange(false); }, 250));
        wrap.appendChild(h('div', null, lab(c.label), el));
      } else if (c.type === 'column') {
        if (!head.length) continue;
        if (!head.includes(opts[c.key])) opts[c.key] = head[c.pick === 'last' ? head.length - 1 : Math.min(c.pick || 0, head.length - 1)];
        const el = h('select', { class: 'input', 'aria-label': c.label }, ...(c.none ? [h('option', { value: '' }, c.none)] : []), ...head.map((x) => h('option', { value: x }, x)));
        el.value = opts[c.key] || '';
        el.addEventListener('change', () => { opts[c.key] = el.value; onChange(true); });
        wrap.appendChild(h('div', null, lab(c.label), el));
      } else if (c.type === 'columns') {
        if (!head.length) continue;
        let sel = (opts[c.key] || []).filter((x) => head.includes(x));
        if (!sel.length && c.defaultAll) sel = head.slice();
        if (!sel.length && c.defaultFirst) sel = head.slice(0, c.defaultFirst);
        opts[c.key] = sel;
        const box = h('div', { class: 'dk-cols' });
        const draw = () => { PW.clear(box); for (const x of head) { const el = h('input', { type: 'checkbox' }); el.checked = sel.includes(x); el.addEventListener('change', () => { sel = el.checked ? sel.concat([x]) : sel.filter((y) => y !== x); opts[c.key] = sel; onChange(false); draw(); }); const n = sel.indexOf(x); box.appendChild(h('label', null, el, x, c.ordered && n >= 0 ? h('em', null, '#' + (n + 1)) : null)); } };
        draw();
        const all = h('button', { type: 'button', class: 'btn dk-btn-s' }, 'All'), none = h('button', { type: 'button', class: 'btn dk-btn-s' }, 'None');
        all.addEventListener('click', () => { sel = head.slice(); opts[c.key] = sel; onChange(false); draw(); });
        none.addEventListener('click', () => { sel = []; opts[c.key] = sel; onChange(false); draw(); });
        wrap.appendChild(h('div', null, lab(c.label), box, h('div', { class: 'dk-row' }, all, none)));
      } else if (c.type === 'filters' || c.type === 'sorts') {
        if (!head.length) continue;
        const n = c.type === 'filters' ? 3 : 2;
        const list = (opts[c.key] || []).slice(0, n); while (list.length < n) list.push(c.type === 'filters' ? { col: '', op: 'contains', value: '' } : { col: '', desc: false });
        opts[c.key] = list;
        wrap.appendChild(lab(c.label));
        list.forEach((f, k) => {
          const col = h('select', { class: 'input', 'aria-label': (c.type === 'filters' ? 'Filter ' : 'Sort ') + (k + 1) + ' column' }, h('option', { value: '' }, c.type === 'filters' ? '(no filter)' : k ? '(then by nothing)' : '(no sorting)'), ...head.map((x) => h('option', { value: x }, x)));
          col.value = head.includes(f.col) ? f.col : '';
          col.addEventListener('change', () => { f.col = col.value; onChange(false); });
          if (c.type === 'filters') {
            const op = h('select', { class: 'input', 'aria-label': 'Condition' }, ...FILTER_OPS.map(([v, l]) => h('option', { value: v }, l))); op.value = f.op;
            const val = h('input', { type: 'text', class: 'input', placeholder: 'value', 'aria-label': 'Value', autocapitalize: 'off' }); val.value = f.value || '';
            op.addEventListener('change', () => { f.op = op.value; onChange(false); });
            val.addEventListener('input', PW.debounce(() => { f.value = val.value; onChange(false); }, 250));
            wrap.appendChild(h('div', { class: 'dk-cond' }, col, op, val));
          } else {
            const dir = h('select', { class: 'input', 'aria-label': 'Order' }, h('option', { value: 'a' }, 'A to Z, small to large'), h('option', { value: 'd' }, 'Z to A, large to small')); dir.value = f.desc ? 'd' : 'a';
            dir.addEventListener('change', () => { f.desc = dir.value === 'd'; onChange(false); });
            wrap.appendChild(h('div', { class: 'dk-cond' }, col, dir));
          }
        });
      }
    }
    if (spec.note) wrap.appendChild(h('p', { class: 'dk-meta' }, spec.note));
    wrap.appendChild(h('p', { class: 'dk-meta' }, 'Runs in your browser. Your data stays on this device and is not saved.'));
    panel.appendChild(wrap);
  }

  /* ---------- the common tool: input(s) → options → result ---------- */
  function mountTool(root, id, spec) {
    css();
    const opts = Object.assign({}, spec.defaults || {}, store.get(id, {}));
    const ctx = { head: [] };
    let s, inputs = [], view, out, lastHead = '';
    const redrawPanel = () => { PW.clear(s.panelBody); buildPanel(s.panelBody, spec, opts, ctx, (structural) => { store.set(id, opts); if (structural && (spec.controls || []).some((c) => c.when)) redrawPanel(); run(); }); };
    let timer = 0;
    const run = () => { clearTimeout(timer); const size = inputs.reduce((a, i) => a + i.get().length, 0); timer = setTimeout(go, size > 1e6 ? 700 : size > 1e5 ? 300 : 120); };
    async function go() {
      PW.clear(view);
      const texts = inputs.map((i) => i.get());
      if (spec.needYaml) await loadYaml();
      if (!spec.noInput && texts.every((t) => !t.trim())) { out && out.hide(); view.appendChild(h('p', { class: 'dk-meta', style: 'margin:0' }, spec.emptyText || 'Paste your data above, open a file, or tap Example.')); return; }
      let t = null;
      try {
        if (spec.csv) {
          t = D.table(texts[0], { delim: opts.delim, header: opts.header !== false });
          ctx.head = t.head; ctx.delim = t.delim;
          const sig = JSON.stringify(t.head);
          if (sig !== lastHead) { lastHead = sig; redrawPanel(); }
        }
        const r = spec.run(texts, opts, t, ctx) || {};
        if (r.view) [].concat(r.view).filter(Boolean).forEach((n) => view.appendChild(n));
        if (r.rows) {
          const od = !opts.outDelim || opts.outDelim === 'same' ? (t ? t.delim : ',') : opts.outDelim;
          const text = D.toCSV((r.noHeader ? [] : [r.rows.head]).concat(r.rows.body), { delim: od, eol: opts.eol, bom: opts.bom });
          if (!r.hidePreview) view.appendChild(tablePreview(r.rows.head, r.rows.body, { missing: r.missing }));
          if (r.meta) view.appendChild(h('p', { class: 'dk-meta' }, r.meta));
          out && out.set(text, r.name || id.replace(/^csv-/, '') + (od === '\t' || od === 'tab' ? '.tsv' : '.csv'), od === '\t' || od === 'tab' ? 'text/tab-separated-values' : 'text/csv');
        } else if (r.text != null) {
          if (r.meta) view.appendChild(h('p', { class: 'dk-meta', style: 'margin-top:0' }, r.meta));
          out && out.set(r.text, r.name, r.mime);
        } else { out && out.hide(); if (r.meta) view.appendChild(h('p', { class: 'dk-meta' }, r.meta)); }
        if (!view.childNodes.length) view.hidden = true; else view.hidden = false;
      } catch (e) {
        view.hidden = false; out && out.hide();
        view.appendChild(errBox(e.message, e.hint));
        if (e.line && inputs[e.inputIndex || 0]) { const ta = inputs[e.inputIndex || 0].ta; const at = e.index; view.appendChild(h('div', { class: 'dk-row' }, btn('crosshair', 'Show me where', () => { ta.focus(); ta.setSelectionRange(at, Math.min(ta.value.length, at + 1)); const lh = parseFloat(getComputedStyle(ta).lineHeight) || 18; ta.scrollTop = Math.max(0, (e.line - 3) * lh); }))); }
      }
    }
    s = PW.shell(root, { start: true, stage: false, mode: 'file', wide: spec.wide, panelTitle: 'Options', onReady(sh) {
      s = sh;
      inputs = (spec.noInput ? [] : spec.inputs || [{}]).map((io) => inputBox(Object.assign({ label: spec.inputLabel, sample: spec.sample, placeholder: spec.placeholder, accept: spec.accept, openLabel: openLabel(id, spec) }, io, { onChange: run })));
      inputs.forEach((i) => sh.main.appendChild(i.el));
      view = h('div', { class: 'dk-card', 'aria-live': 'polite' });
      sh.main.appendChild(view);
      if (spec.output !== false) { out = outputBox(spec.outputLabel); out.hide(); sh.main.appendChild(out.el); }
      redrawPanel();
      if (spec.noInput) run();
      else if (spec.startWithSample !== false) inputs.forEach((i, k) => { const smp = (spec.inputs && spec.inputs[k] && spec.inputs[k].sample != null) ? spec.inputs[k].sample : spec.sample; if (smp != null) i.set(smp, 'Example'); });
      if (inputs[0]) takeHandoff(inputs[0]);
    } });
    return { run, opts, inputs: () => inputs, view: () => view, out: () => out };
  }

  /* ---------- samples ---------- */
  const CSV_SAMPLE = 'order_id,customer,email,city,product,qty,price,date\n1001,Ana Silva,ana.silva@example.com,Toronto,Desk Lamp,2,34.50,2026-01-04\n1002, Ben Okafor ,ben@example.com,Lagos,Notebook,5,4.25,2026-01-05\n1003,Chen Wei,,Vancouver,Backpack,1,59.00,2026-01-05\n1004,Dana Kim,dana.kim@example.com,Seoul,Coffee Mug,3,12.00,\n1005,Ana Silva,ana.silva@example.com,Toronto,Water Bottle,1,18.75,2026-01-07\n1003,Chen Wei,,Vancouver,Backpack,1,59.00,2026-01-05\n1006,Eli Haddad,eli@example.com,Beirut,Headphones,1,129.99,2026-01-09\n1007,Farah Khan,farah@example.com,Mumbai,Notebook,10,4.25,2026-01-10\n1008,gus murphy,gus@example.com,Dublin,Desk Lamp,1,34.50,2026-01-11\n1009,Hana Tanaka,hana@example.com,Tokyo,Yoga Mat,2,27.00,2026-01-12\n';
  const JSON_SAMPLE = JSON.stringify({ shop: 'Maple Corner', updated: '2026-01-12T09:30:00Z', open: true, owner: { name: 'Ana Silva', email: 'ana.silva@example.com' }, products: [{ id: 1, name: 'Desk Lamp', price: 34.5, tags: ['home', 'light'], stock: 12 }, { id: 2, name: 'Notebook', price: 4.25, tags: ['paper'], stock: 140 }, { id: 3, name: 'Backpack', price: 59, tags: [], stock: 0, discontinued: true }], ratings: { average: 4.6, count: 218 } }, null, 2);
  const JSON_ROWS = JSON.stringify([{ id: 1, name: 'Ana Silva', email: 'ana.silva@example.com', address: { city: 'Toronto', country: 'Canada' }, tags: ['vip', 'newsletter'], active: true }, { id: 2, name: 'Ben Okafor', email: 'ben@example.com', address: { city: 'Lagos', country: 'Nigeria' }, tags: [], active: false }, { id: 3, name: 'Chen Wei', email: null, address: { city: 'Vancouver', country: 'Canada' }, tags: ['new'], active: true, note: 'Prefers email' }], null, 2);
  const BAD_JSON = '{\n  "name": "Maple Corner",\n  "open": true,\n  "products": [\n    { "id": 1, "name": "Desk Lamp", "price": 34.5 },\n    { "id": 2, "name": "Notebook" "price": 4.25 },\n  ]\n}\n';
  const NUM_SAMPLE = '12, 15, 15, 18, 20, 22, 22, 22, 25, 27, 30, 31, 35, 41, 58';
  const YAML_SAMPLE = '# Shop settings\nshop: Maple Corner\nopen: true\nhours:\n  weekdays: "9:00-18:00"\n  weekend: closed\nproducts:\n  - id: 1\n    name: Desk Lamp\n    price: 34.5\n    tags: [home, light]\n  - id: 2\n    name: Notebook\n    price: 4.25\nnotes: |\n  Free delivery over $50.\n  Returns within 30 days.\n';

  // Big numbers are kept exactly: parse swaps them for markers (after the text is known to be valid) and
  // jsonOut / exact() write the original digits back.
  let bigNums = [];
  const parse = (text, k) => { bigNums = []; try { return D.parseJSON(text).value; } catch (e) { if (k) e.inputIndex = k; throw e; } };
  // Only for tools that write the JSON straight back out (formatter, minifier, sort keys).
  const parseExact = (text) => {
    let v = parse(text);
    const kept = D.keepNumbers(text);
    if (kept.nums.length) { try { v = JSON.parse(kept.text.charCodeAt(0) === 0xfeff ? kept.text.slice(1) : kept.text); bigNums = kept.nums; } catch (e) { /* keep the plain value */ } }
    return v;
  };
  const exact = (s) => D.restoreNumbers(s, bigNums);
  const jsonOut = (v, o, name) => ({ text: exact(D.stringify(v, o.indent == null ? 2 : o.indent)) + '\n', name: name || 'data.json', mime: 'application/json' });
  const sizeNote = (a, b) => PW.formatBytes(a) + ' → ' + PW.formatBytes(b) + (a ? ' (' + (b <= a ? Math.round((1 - b / a) * 100) + '% smaller' : Math.round((b / a - 1) * 100) + '% larger') + ')' : '');
  const bytes = (s) => new Blob([s]).size;
  const nullTest = (o) => { const set = new Set((o.tokens != null ? String(o.tokens).split(',') : D.NULLS).map((x) => x.trim().toLowerCase()).concat([''])); return (v) => set.has(String(v).trim().toLowerCase()); };

  /* ---------- JSON tree ---------- */
  function tree(value, o) {
    o = o || {};
    const wrap = h('div', { class: 'dk-tree' });
    const q = (o.search || '').toLowerCase();
    const hits = new Set(); let hitCount = 0;
    const PATH = (p, k) => p + (typeof k === 'number' ? '[' + k + ']' : /^[A-Za-z_$][\w$]*$/.test(k) ? '.' + k : '[' + JSON.stringify(k) + ']');
    if (q) {
      const walk = (v, p, anc) => {
        if (hitCount > 2000) return false;
        let found = false;
        if (v && typeof v === 'object') { for (const k of Object.keys(v)) { const cp = PATH(p, Array.isArray(v) ? +k : k); const keyHit = !Array.isArray(v) && k.toLowerCase().includes(q); if (keyHit) { hitCount++; found = true; } if (walk(v[k], cp, anc) || keyHit) { found = true; hits.add(p); } } }
        else if (String(v).toLowerCase().includes(q)) { hitCount++; found = true; }
        if (found) hits.add(p);
        return found;
      };
      walk(value, '$');
    }
    const mark = (text, cls) => { if (!q || !text.toLowerCase().includes(q)) return h('span', { class: cls }, text); const i = text.toLowerCase().indexOf(q); return h('span', { class: cls }, text.slice(0, i), h('span', { class: 'hit' }, text.slice(i, i + q.length)), text.slice(i + q.length)); };
    const prim = (v) => v === null ? h('span', { class: 'z' }, 'null') : typeof v === 'string' ? mark(JSON.stringify(v), 's') : typeof v === 'number' ? mark(String(v), 'nu') : mark(String(v), 'b');
    function node(k, v, p, open) {
      const li = h('li');
      const keyEl = k == null ? null : typeof k === 'number' ? h('span', { class: 'c' }, k + ': ') : h('span', null, mark(JSON.stringify(k), 'k'), ': ');
      if (v && typeof v === 'object') {
        const arr = Array.isArray(v), n = arr ? v.length : Object.keys(v).length;
        const tg = h('button', { type: 'button', class: 'tg', 'aria-expanded': 'false' });
        const line = h('div', { class: 'ln' }, tg, h('span', { class: 'pth' }, p));
        const label = () => { PW.clear(tg); tg.append(PW.icon(tg.getAttribute('aria-expanded') === 'true' ? 'chevron-down' : 'chevron-right', 14), keyEl ? keyEl.cloneNode(true) : '', arr ? '[' : '{', h('span', { class: 'c' }, ' ' + plural(n, arr ? 'item' : 'key') + ' '), arr ? ']' : '}'); };
        let ul = null;
        const openIt = (yes) => {
          tg.setAttribute('aria-expanded', yes ? 'true' : 'false'); label();
          if (yes && !ul) { ul = h('ul'); const keys = Object.keys(v); const lim = 500; keys.slice(0, lim).forEach((kk) => { const ck = arr ? +kk : kk, cp = PATH(p, ck); ul.appendChild(node(ck, v[kk], cp, q ? hits.has(cp) : false)); }); if (keys.length > lim) { const more = h('li', null, h('button', { type: 'button', class: 'tg c' }, 'Show ' + (keys.length - lim) + ' more')); more.firstChild.addEventListener('click', () => { more.remove(); keys.slice(lim).forEach((kk) => { const ck = arr ? +kk : kk; ul.appendChild(node(ck, v[kk], PATH(p, ck), false)); }); }); ul.appendChild(more); } li.appendChild(ul); }
          if (ul) ul.hidden = !yes;
        };
        tg.addEventListener('click', () => openIt(tg.getAttribute('aria-expanded') !== 'true'));
        li.appendChild(line); openIt(!!open);
      } else {
        const cp = h('button', { type: 'button', class: 'tg', title: 'Copy value' }, keyEl || '', prim(v));
        cp.addEventListener('click', () => copyText(typeof v === 'string' ? v : JSON.stringify(v)));
        li.appendChild(h('div', { class: 'ln' }, cp, h('span', { class: 'pth' }, p)));
      }
      return li;
    }
    wrap.appendChild(h('ul', null, node(null, value, '$', true)));
    const api = { el: wrap, hits: hitCount };
    api.expandAll = () => { let guard = 0; const step = () => { const closed = wrap.querySelectorAll('button.tg[aria-expanded="false"]'); if (!closed.length || guard++ > 30) return; closed.forEach((b) => b.click()); step(); }; step(); };
    api.collapseAll = () => { wrap.querySelectorAll('ul ul').forEach((u) => { u.hidden = true; }); wrap.querySelectorAll('button.tg[aria-expanded="true"]').forEach((b, i) => { if (i) { b.setAttribute('aria-expanded', 'false'); b.firstChild.replaceWith(PW.icon('chevron-right', 14)); } }); };
    return api;
  }
  function jsonStats(v) { let keys = 0, depth = 0, values = 0; const go = (x, d) => { depth = Math.max(depth, d); if (x && typeof x === 'object') { if (!Array.isArray(x)) keys += Object.keys(x).length; Object.keys(x).forEach((k) => go(x[k], d + 1)); } else values++; }; go(v, 0); return { keys, depth, values }; }

  /* ---------- tool specs (text tools) ---------- */
  const T = {};
  T['csv-to-json'] = {
    csv: true, sample: CSV_SAMPLE, defaults: { delim: 'auto', header: true, shape: 'objects', types: true, nest: false, indent: 2 },
    controls: [DELIM_OPT, HEADER_OPT, { type: 'select', key: 'shape', label: 'Shape', options: [['objects', 'List of objects'], ['arrays', 'List of rows (arrays)'], ['keyed', 'Object keyed by the first column']] }, { type: 'check', key: 'types', label: 'Turn numbers, true/false and empty cells into real values' }, { type: 'check', key: 'nest', label: 'Make nested objects from headers like address.city' }, INDENT_OPT],
    note: 'Numbers with leading zeros (like 007 or ZIP codes) stay as text.',
    run([t], o) { const r = D.csvToJSON(t, o); return Object.assign(jsonOut(r.data, o, 'data.json'), { meta: plural(r.rows, 'row') + ', ' + plural(r.cols, 'column') + ' · delimiter: ' + D.delimName(r.delim) }); },
  };
  T['json-to-csv'] = {
    sample: JSON_ROWS, defaults: { outDelim: ',', flatten: true, arrays: 'join', header: true, eol: 'lf', bom: false },
    controls: [{ type: 'select', key: 'outDelim', label: 'Delimiter', options: [[',', 'Comma (,)'], [';', 'Semicolon (;) for Excel in many countries'], ['tab', 'Tab'], ['|', 'Pipe (|)']] }, { type: 'check', key: 'flatten', label: 'Flatten nested objects into columns (address.city)' }, { type: 'select', key: 'arrays', label: 'Lists inside a record', options: [['join', 'Join with ; in one cell'], ['index', 'One column per item (tags.0, tags.1)'], ['json', 'Keep as JSON text']] }, { type: 'check', key: 'header', label: 'Include a header row' }, { type: 'select', key: 'eol', label: 'Line endings', options: [['lf', 'Unix and Mac (LF)'], ['crlf', 'Windows (CRLF)']] }, { type: 'check', key: 'bom', label: 'Add a BOM so Excel reads accents correctly' }],
    note: 'Takes a list of objects. If you give an object, its first list of objects is used, or the object becomes one row.',
    run([t], o) { const r = D.jsonToRows(parse(t), o); return { rows: r, noHeader: !o.header, meta: plural(r.body.length, 'row') + ', ' + plural(r.head.length, 'column'), name: 'data.csv' }; },
  };
  T['json-formatter'] = {
    sample: JSON_SAMPLE, defaults: { indent: 2, sort: false },
    controls: [INDENT_OPT, { type: 'check', key: 'sort', label: 'Sort keys A to Z' }],
    note: 'Errors show the exact line and column, with a hint about what to fix.',
    run([t], o) { let v = parseExact(t); if (o.sort) v = D.sortKeys(v); const r = jsonOut(v, o, 'formatted.json'); const st = jsonStats(v); r.meta = 'Valid JSON · ' + plural(st.keys, 'key') + ' · ' + st.depth + ' levels deep · ' + sizeNote(bytes(t), bytes(r.text)); return r; },
  };
  T['json-minifier'] = {
    sample: JSON_SAMPLE, defaults: {},
    run([t]) { const v = parseExact(t); let s = exact(JSON.stringify(v)); if (bytes(s) >= bytes(t)) s = t; return { text: s, name: 'minified.json', mime: 'application/json', meta: sizeNote(bytes(t), bytes(s)) }; },
    note: 'Removes spaces and line breaks outside text values. The data stays exactly the same.',
  };
  T['json-validator'] = {
    sample: BAD_JSON, defaults: {}, output: false,
    run([t]) {
      let r;
      try { r = D.parseJSONStrict(t); } catch (e) { throw e; }
      const st = jsonStats(r.value), view = [okBox('Valid JSON. The top level is ' + (Array.isArray(r.value) ? 'a list of ' + plural(r.value.length, 'item') : D.typeOf(r.value) === 'object' ? 'an object with ' + plural(Object.keys(r.value).length, 'key') : 'a ' + D.typeOf(r.value)) + '.')];
      if (r.warnings.length) view.push(h('ul', { class: 'dk-list' }, ...r.warnings.slice(0, 100).map((w) => h('li', { class: 'dk-chg' }, 'Line ' + w.line + ': ' + w.text))));
      view.push(tiles([['Keys', st.keys], ['Values', st.values], ['Levels deep', st.depth], ['Size', PW.formatBytes(bytes(t))]]));
      return { view };
    },
    note: 'Checks strict JSON (RFC 8259): double quotes, no comments, no trailing commas. Repeated keys are flagged too.',
  };
  T['json-sort-keys'] = {
    sample: JSON_SAMPLE, defaults: { desc: false, natural: true, indent: 2 },
    controls: [{ type: 'select', key: 'desc', label: 'Order', options: [['', 'A to Z'], ['1', 'Z to A']] }, { type: 'check', key: 'natural', label: 'Natural order (item2 before item10), ignoring capitals' }, INDENT_OPT],
    note: 'Sorts the keys of every object, at every level. Lists keep their order.',
    run([t], o) { return jsonOut(D.sortKeys(parseExact(t), { desc: !!o.desc, natural: o.natural }), o, 'sorted.json'); },
  };
  T['json-flatten'] = {
    sample: JSON_SAMPLE, defaults: { sep: '.', arrays: 'dot', indent: 2 },
    controls: [{ type: 'select', key: 'sep', label: 'Between keys', options: [['.', 'Dot (a.b)'], ['_', 'Underscore (a_b)'], ['/', 'Slash (a/b)'], ['__', 'Double underscore (a__b)']] }, { type: 'select', key: 'arrays', label: 'List items', options: [['dot', 'tags.0, tags.1'], ['bracket', 'tags[0], tags[1]'], ['keep', 'Keep lists as they are']] }, INDENT_OPT],
    run([t], o) { const f = D.flatten(parse(t), { sep: o.sep, arrays: o.arrays }); return Object.assign(jsonOut(f, o, 'flat.json'), { meta: plural(Object.keys(f).length, 'key') }); },
  };
  T['json-unflatten'] = {
    sample: JSON.stringify({ 'shop': 'Maple Corner', 'owner.name': 'Ana Silva', 'owner.email': 'ana.silva@example.com', 'products.0.name': 'Desk Lamp', 'products.0.price': 34.5, 'products[1].name': 'Notebook', 'products[1].price': 4.25 }, null, 2),
    defaults: { sep: '.', numbers: true, indent: 2 },
    controls: [{ type: 'select', key: 'sep', label: 'Between keys', options: [['.', 'Dot (a.b)'], ['_', 'Underscore (a_b)'], ['/', 'Slash (a/b)'], ['__', 'Double underscore (a__b)']] }, { type: 'check', key: 'numbers', label: 'Number parts (tags.0) make lists' }, INDENT_OPT],
    note: 'Bracket indexes like items[0].name always make lists.',
    run([t], o) { return jsonOut(D.unflatten(parse(t), { sep: o.sep, numbers: o.numbers }), o, 'nested.json'); },
  };
  T['json-escape'] = {
    sample: 'She said "hello"\nand left.\tC:\\Users\\ana', inputLabel: 'Text to put inside a JSON string', placeholder: 'Paste any text', defaults: { quotes: true, ascii: false, slash: false, html: false },
    controls: [{ type: 'check', key: 'quotes', label: 'Wrap in double quotes' }, { type: 'check', key: 'ascii', label: 'Write non-English letters and emoji as \\u codes' }, { type: 'check', key: 'html', label: 'Escape < > & (safe inside a <script>)' }, { type: 'check', key: 'slash', label: 'Escape / as \\/' }],
    run([t], o) { return { text: D.escapeJSON(t, o), name: 'escaped.txt' }; },
  };
  T['json-unescape'] = {
    sample: '"She said \\"hello\\"\\nand left.\\tC:\\\\Users\\\\ana \\u2705"', inputLabel: 'Escaped JSON string', placeholder: 'With or without the outer quotes', defaults: {},
    run([t]) { return { text: D.unescapeJSON(t), name: 'text.txt' }; },
    note: 'Turns \\n, \\t, \\" and \\u codes back into the real characters.',
  };
  T['json-to-typescript'] = {
    sample: JSON_SAMPLE, defaults: { name: 'Shop', kind: 'interface', readonly: false, nullOptional: false, exportAll: true },
    controls: [{ type: 'text', key: 'name', label: 'Name of the top type', placeholder: 'Root' }, { type: 'select', key: 'kind', label: 'Write as', options: [['interface', 'interface'], ['type', 'type alias']] }, { type: 'check', key: 'exportAll', label: 'Export every type' }, { type: 'check', key: 'readonly', label: 'Make fields readonly' }, { type: 'check', key: 'nullOptional', label: 'Fields that are always null are optional' }],
    note: 'Keys missing from some items in a list become optional (?). Objects with the same shape share one type.',
    run([t], o) { return { text: D.toTypeScript(parse(t), o), name: (o.name || 'types').replace(/\W+/g, '') + '.ts', mime: 'text/plain' }; },
  };
  T['json-path'] = {
    sample: JSON_SAMPLE, defaults: { path: '$.products[?(@.price < 50)].name', show: 'values', indent: 2 },
    controls: [{ type: 'text', key: 'path', label: 'JSONPath', placeholder: '$.products[*].name' }, { type: 'select', key: 'show', label: 'Show', options: [['values', 'Values'], ['paths', 'Paths'], ['both', 'Paths and values']] }, INDENT_OPT],
    note: 'Examples: $.products[0].name · $..price · $.products[*].tags · $.products[?(@.stock > 0 && @.price < 50)] · $.products[-1:] · $..[?(@.name =~ /lamp/i)]',
    run([t], o) {
      const res = D.jsonPath(parse(t), o.path);
      const v = o.show === 'paths' ? res.map((r) => r.path) : o.show === 'both' ? res.map((r) => ({ path: r.path, value: r.value })) : res.map((r) => r.value);
      return Object.assign(jsonOut(v, o, 'matches.json'), { meta: res.length ? plural(res.length, 'match', 'matches') : 'No matches. Check the key names and capitals.' });
    },
  };
  T['json-diff'] = {
    inputs: [{ label: 'First JSON (before)', sample: JSON_SAMPLE }, { label: 'Second JSON (after)', sample: JSON_SAMPLE.replace('"price": 34.5', '"price": 29.99').replace('"stock": 0,\n      "discontinued": true', '"stock": 8').replace('"count": 218', '"count": 231,\n    "five_star": 160') }],
    defaults: { unordered: false, caseless: false }, output: true, outputLabel: 'Differences as JSON',
    controls: [{ type: 'check', key: 'unordered', label: 'Ignore the order of items in lists' }, { type: 'check', key: 'caseless', label: 'Ignore capitals in text values' }],
    run([a, b], o) {
      const x = parse(a, 0), y = parse(b, 1);
      const d = D.diffJSON(x, y, o);
      const show = (v) => { const s = JSON.stringify(v); return s === undefined ? '' : s.length > 120 ? s.slice(0, 117) + '…' : s; };
      const n = (k) => d.filter((z) => z.kind === k).length;
      const view = [d.length ? tiles([['Added', n('added')], ['Removed', n('removed')], ['Changed', n('changed')]]) : okBox('The two are the same.'),
        d.length ? h('ul', { class: 'dk-list' }, ...d.slice(0, 500).map((z) => h('li', { class: z.kind === 'added' ? 'dk-add' : z.kind === 'removed' ? 'dk-del' : 'dk-chg' }, h('code', null, z.path), ' ', z.kind === 'added' ? h('span', null, 'added: ', h('code', null, show(z.b))) : z.kind === 'removed' ? h('span', null, 'removed: ', h('code', null, show(z.a))) : h('span', null, h('code', null, show(z.a)), ' → ', h('code', null, show(z.b)))))) : null,
        d.length > 500 ? h('p', { class: 'dk-meta' }, 'Showing 500 of ' + d.length + '. The saved file has all of them.') : null];
      return { view, text: JSON.stringify(d.map((z) => Object.assign({ path: z.path, change: z.kind }, 'a' in z ? { before: z.a } : {}, 'b' in z ? { after: z.b } : {})), null, 2) + '\n', name: 'differences.json', mime: 'application/json' };
    },
  };
  T['json-schema'] = {
    inputs: [{ label: 'Your JSON data', sample: JSON_ROWS }, { label: 'Schema (leave empty to make one from the data)', sample: '' }],
    defaults: { required: true, formats: true, strict: false, samples: false, title: 'Customer list' }, outputLabel: 'Schema',
    controls: [{ type: 'text', key: 'title', label: 'Title for a new schema' }, { type: 'check', key: 'required', label: 'Mark keys found in every item as required' }, { type: 'check', key: 'formats', label: 'Spot formats (email, date-time, uuid, uri)' }, { type: 'check', key: 'strict', label: 'No extra keys allowed' }, { type: 'check', key: 'samples', label: 'The data is a list of examples of one item' }],
    note: 'With a schema in the second box, your data is checked against it (draft 2020-12 and draft 7 keywords, $ref inside the schema).',
    run([a, b], o) {
      const data = parse(a, 0);
      if (b.trim()) {
        const schema = parse(b, 1);
        const errs = D.validateSchema(data, schema);
        return { view: [errs.length ? errBox(plural(errs.length, 'problem') + ' found.') : okBox('The data matches the schema.'), errs.length ? h('ul', { class: 'dk-list' }, ...errs.slice(0, 300).map((e) => h('li', { class: 'dk-del' }, h('code', null, e.path), ' ', e.text))) : null] };
      }
      const sc = D.makeSchema(data, o);
      return { text: JSON.stringify(sc, null, 2) + '\n', name: 'schema.json', mime: 'application/schema+json', meta: 'Made from your data. Paste it into the second box to check other data against it.' };
    },
  };
  T['yaml-json'] = {
    needYaml: true, sample: YAML_SAMPLE, accept: '.yaml,.yml,.json,text/*,application/json', defaults: { dir: 'auto', indent: 2, sortKeys: false, multi: false },
    inputLabel: 'YAML or JSON',
    controls: [{ type: 'select', key: 'dir', label: 'Convert', options: [['auto', 'Detect the direction'], ['y2j', 'YAML to JSON'], ['j2y', 'JSON to YAML']] }, { type: 'select', key: 'indent', label: 'Indent', options: [[2, '2 spaces'], [4, '4 spaces']] }, { type: 'check', key: 'sortKeys', label: 'Sort keys A to Z' }, { type: 'check', key: 'multi', label: 'Read several YAML documents (---) into a list' }],
    note: 'Dates in YAML stay as text so nothing shifts by time zone. Comments are not kept, because JSON has no comments.',
    run([t], o) {
      const Y = window.jsyaml;
      let dir = o.dir;
      if (dir === 'auto') { const s = t.trim(); dir = (s[0] === '{' || s[0] === '[') && (() => { try { JSON.parse(s); return true; } catch (e) { return false; } })() ? 'j2y' : 'y2j'; }
      if (dir === 'j2y') { let v = parse(t); if (o.sortKeys) v = D.sortKeys(v); return { text: Y.dump(v, { indent: o.indent, lineWidth: -1, noRefs: true }), name: 'data.yaml', mime: 'application/yaml', meta: 'JSON to YAML' }; }
      let v;
      try { v = o.multi ? Y.loadAll(t, null, { schema: Y.CORE_SCHEMA }) : Y.load(t, { schema: Y.CORE_SCHEMA }); }
      catch (e) { const m = e.mark; const err = new Error((m ? 'Line ' + (m.line + 1) + ', column ' + (m.column + 1) + ': ' : '') + String(e.reason || e.message).replace(/^./, (c) => c.toUpperCase()) + '.'); if (m) { err.line = m.line + 1; err.index = m.position; } if (/several documents|expected a single document/i.test(e.message)) err.hint = 'Turn on "Read several YAML documents".'; throw err; }
      if (o.sortKeys) v = D.sortKeys(v);
      return Object.assign(jsonOut(v === undefined ? null : v, o, 'data.json'), { meta: 'YAML to JSON' });
    },
  };

  /* ---------- CSV tools ---------- */
  const EOL_OPT = { type: 'select', key: 'eol', label: 'Line endings', options: [['lf', 'Unix and Mac (LF)'], ['crlf', 'Windows (CRLF)']] };
  T['csv-to-tsv'] = {
    csv: true, sample: CSV_SAMPLE, defaults: { delim: 'auto', header: true, tabs: 'quote', eol: 'lf' },
    controls: [DELIM_OPT, { type: 'select', key: 'tabs', label: 'Tabs or line breaks inside a value', options: [['quote', 'Keep them, in quotes'], ['space', 'Change them to spaces']] }, EOL_OPT],
    run([t], o) { const p = D.parseCSV(t, { delim: o.delim }); const rows = p.rows.filter((r) => !(r.length === 1 && r[0] === '')); return { text: D.toCSV(rows, { delim: '\t', eol: o.eol, tabSafe: o.tabs === 'space' }), name: 'data.tsv', mime: 'text/tab-separated-values', meta: plural(rows.length, 'row') + ' · from ' + D.delimName(p.delim) + ' to tab', view: tablePreview(rows[0] || [], rows.slice(1)) }; },
  };
  T['tsv-to-csv'] = {
    csv: false, sample: CSV_SAMPLE.replace(/,/g, '\t'), defaults: { delim: 'tab', outDelim: ',', quote: 'minimal', eol: 'lf', bom: false },
    controls: [{ type: 'select', key: 'delim', label: 'Input', options: [['tab', 'Tab-separated'], ['auto', 'Detect it']] }, { type: 'select', key: 'outDelim', label: 'Delimiter in the result', options: [[',', 'Comma (,)'], [';', 'Semicolon (;)']] }, { type: 'select', key: 'quote', label: 'Quotes', options: [['minimal', 'Only where needed'], ['all', 'Around every value'], ['text', 'Around text, not numbers']] }, EOL_OPT, { type: 'check', key: 'bom', label: 'Add a BOM for Excel' }],
    note: 'Values with commas, quotes or line breaks are put in quotes so the CSV opens correctly.',
    run([t], o) { const p = D.parseCSV(t, { delim: o.delim }); const rows = p.rows.filter((r) => !(r.length === 1 && r[0] === '')); return { text: D.toCSV(rows, { delim: o.outDelim, quote: o.quote, eol: o.eol, bom: o.bom }), name: 'data.csv', mime: 'text/csv', meta: plural(rows.length, 'row'), view: tablePreview(rows[0] || [], rows.slice(1)) }; },
  };
  T['csv-delimiter'] = {
    sample: CSV_SAMPLE, defaults: { delim: 'auto', to: ';', custom: '', quote: 'minimal', eol: 'lf' },
    controls: [DELIM_OPT, { type: 'select', key: 'to', label: 'Change it to', options: [[',', 'Comma (,)'], [';', 'Semicolon (;)'], ['tab', 'Tab'], ['|', 'Pipe (|)'], ['custom', 'Something else']] }, { type: 'text', key: 'custom', label: 'Your delimiter', placeholder: '^', when: (o) => o.to === 'custom' }, { type: 'select', key: 'quote', label: 'Quotes', options: [['minimal', 'Only where needed'], ['all', 'Around every value']] }, EOL_OPT],
    note: 'Values in quotes are read whole, so commas inside an address stay put.',
    run([t], o) { const p = D.parseCSV(t, { delim: o.delim }); const rows = p.rows.filter((r) => !(r.length === 1 && r[0] === '')); const to = o.to === 'custom' ? (o.custom || ',') : o.to; return { text: D.toCSV(rows, { delim: to, quote: o.quote, eol: o.eol }), name: to === 'tab' ? 'data.tsv' : 'data.csv', mime: 'text/csv', meta: 'From ' + D.delimName(p.delim) + ' to ' + D.delimName(to === 'tab' ? '\t' : to) + ' · ' + plural(rows.length, 'row') }; },
  };
  T['csv-formatter'] = {
    sample: 'name , city ,  amount\n"Ana Silva",Toronto , 34.50\r\nBen Okafor ,"Lagos",4.25\nChen Wei,  Vancouver,59\n', defaults: { delim: 'auto', outDelim: 'same', quote: 'minimal', eol: 'lf', trim: true, bom: false, finalNewline: true, pad: true },
    controls: [DELIM_OPT, OUT_DELIM, { type: 'select', key: 'quote', label: 'Quotes', options: [['minimal', 'Only where needed'], ['all', 'Around every value'], ['text', 'Around text, not numbers']] }, { type: 'check', key: 'trim', label: 'Trim spaces around values' }, { type: 'check', key: 'pad', label: 'Give every row the same number of values' }, EOL_OPT, { type: 'check', key: 'finalNewline', label: 'End with a line break' }, { type: 'check', key: 'bom', label: 'Add a BOM for Excel' }],
    run([t], o) { const p = D.parseCSV(t, { delim: o.delim }); let rows = p.rows.filter((r) => !(r.length === 1 && r[0] === '')); if (o.trim) rows = rows.map((r) => r.map((v) => v.trim())); if (o.pad) { const w = Math.max(0, ...rows.map((r) => r.length)); rows = rows.map((r) => r.concat(Array(w - r.length).fill(''))); } const d = o.outDelim === 'same' ? p.delim : o.outDelim; return { text: D.toCSV(rows, { delim: d, quote: o.quote, eol: o.eol, bom: o.bom, finalNewline: o.finalNewline }), name: 'formatted.csv', mime: 'text/csv', meta: plural(rows.length, 'row') + ' · ' + (o.eol === 'crlf' ? 'CRLF' : 'LF') + ' line endings' }; },
  };
  T['csv-validator'] = {
    sample: 'id,name,email,email\n1,Ana Silva,ana@example.com\n2,"Ben Okafor,ben@example.com,\n\n3,Chen Wei,chen@example.com,,extra\n', defaults: { delim: 'auto', header: true }, output: false,
    controls: [DELIM_OPT, HEADER_OPT],
    run([t], o) {
      const r = D.validateCSV(t, o);
      return { view: [r.issues.length ? errBox(plural(r.issues.length, 'problem') + ' found.') : okBox('No problems found. Every row has ' + plural(r.cols, 'value') + '.'), r.issues.length ? h('ul', { class: 'dk-list' }, ...r.issues.map((x) => h('li', { class: 'dk-del' }, x.text))) : null, h('ul', { class: 'dk-list' }, ...r.info.map((x) => h('li', null, x)))] };
    },
  };
  T['csv-analyzer'] = {
    csv: true, sample: CSV_SAMPLE, defaults: { delim: 'auto', header: true }, outputLabel: 'Column report (CSV)',
    controls: [DELIM_OPT, HEADER_OPT],
    run([t], o, tb) {
      const pr = D.profile(tb.head, tb.body, { nulls: D.NULLS });
      const empties = pr.reduce((a, c) => a + c.empty, 0);
      const dups = tb.body.length - new Set(tb.body.map((r) => JSON.stringify(r))).size;
      const f = (x) => x == null ? '' : typeof x === 'number' ? D.fmt(x, 4) : String(x);
      const head = ['Column', 'Type', 'Filled', 'Empty', 'Distinct', 'Min', 'Max', 'Mean', 'Median', 'Most common'];
      const body = pr.map((c) => [c.name, c.type, String(c.filled), String(c.empty), String(c.distinct), f(c.min) + (c.numeric || c.min == null ? '' : ' chars'), f(c.max) + (c.numeric || c.max == null ? '' : ' chars'), f(c.mean), f(c.median), c.top.map(([v, n]) => (String(v).length > 24 ? String(v).slice(0, 22) + '…' : v) + ' (' + n + ')').join(', ')]);
      return { view: [tiles([['Rows', tb.body.length.toLocaleString('en')], ['Columns', tb.head.length], ['Empty cells', empties.toLocaleString('en')], ['Duplicate rows', dups]]), tablePreview(head, body, { max: 500 })], text: D.toCSV([head].concat(body)), name: 'column-report.csv', mime: 'text/csv' };
    },
    note: 'Empty, null, N/A, NA and - count as empty. Min and max are lengths for text columns.',
  };
  T['csv-cleaner'] = {
    csv: true, sample: CSV_SAMPLE, defaults: { delim: 'auto', header: true, outDelim: 'same', trim: true, collapse: true, blankRows: true, blankCols: true, invisible: true, nbsp: true, newlines: false, quotes: false, caseMode: 'none', caseWhere: 'values', snakeHead: false, dedupe: false },
    controls: [DELIM_OPT, HEADER_OPT, { type: 'check', key: 'trim', label: 'Trim spaces at the start and end' }, { type: 'check', key: 'collapse', label: 'Turn double spaces into one' }, { type: 'check', key: 'blankRows', label: 'Remove empty rows' }, { type: 'check', key: 'blankCols', label: 'Remove empty columns' }, { type: 'check', key: 'invisible', label: 'Remove invisible characters' }, { type: 'check', key: 'nbsp', label: 'Change non-breaking spaces to normal ones' }, { type: 'check', key: 'newlines', label: 'Put multi-line values on one line' }, { type: 'check', key: 'quotes', label: 'Curly quotes to straight quotes' }, { type: 'select', key: 'caseMode', label: 'Capitals', options: [['none', 'Leave as they are'], ['lower', 'lowercase'], ['upper', 'UPPERCASE'], ['title', 'Title Case'], ['sentence', 'Sentence case']] }, { type: 'select', key: 'caseWhere', label: 'Change capitals in', options: [['values', 'Values only'], ['header', 'Header only'], ['all', 'Header and values']], when: (o) => o.caseMode !== 'none' }, { type: 'check', key: 'snakeHead', label: 'Header names in snake_case' }, { type: 'check', key: 'dedupe', label: 'Remove exact duplicate rows' }, OUT_DELIM],
    run([t], o, tb) { const r = D.cleanTable(tb.head, tb.body, o); const st = r.stat; return { rows: r, name: 'cleaned.csv', meta: [st.changed && plural(st.changed, 'value') + ' changed', st.blankRows && plural(st.blankRows, 'empty row') + ' removed', st.blankCols && plural(st.blankCols, 'empty column') + ' removed', st.dupRows && plural(st.dupRows, 'duplicate row') + ' removed'].filter(Boolean).join(' · ') || 'Nothing needed cleaning.' }; },
  };
  T['csv-duplicates'] = {
    csv: true, sample: CSV_SAMPLE, defaults: { delim: 'auto', header: true, outDelim: 'same', cols: [], mode: 'remove', keep: 'first', caseless: true, trim: true },
    controls: [DELIM_OPT, HEADER_OPT, { type: 'columns', key: 'cols', label: 'Rows are the same when these match', defaultAll: true }, { type: 'select', key: 'mode', label: 'Then', options: [['remove', 'Remove the duplicates'], ['show', 'Show only rows that repeat'], ['mark', 'Add a "Times seen" column'], ['count', 'Count each value']] }, { type: 'select', key: 'keep', label: 'Keep', options: [['first', 'The first one'], ['last', 'The last one']], when: (o) => o.mode === 'remove' }, { type: 'check', key: 'caseless', label: 'Ignore capitals' }, { type: 'check', key: 'trim', label: 'Ignore extra spaces' }, OUT_DELIM],
    run([t], o, tb) { const r = D.dedupeRows(tb.head, tb.body, o); return { rows: r, name: 'deduplicated.csv', meta: r.groups ? plural(r.groups, 'value', 'values') + ' repeat, ' + plural(r.extra, 'extra row') + (o.mode === 'remove' ? ' removed' : '') + ' · ' + plural(r.body.length, 'row') + ' in the result' : 'No duplicates found.' }; },
  };
  T['csv-missing'] = {
    csv: true, sample: CSV_SAMPLE, defaults: { delim: 'auto', header: true, outDelim: 'same', cols: [], action: 'report', value: 'Unknown', tokens: D ? D.NULLS.filter(Boolean).join(', ') : 'null, na, n/a, nan, none, -', pct: 50 },
    controls: [DELIM_OPT, HEADER_OPT, { type: 'columns', key: 'cols', label: 'Columns to check', defaultAll: true }, { type: 'select', key: 'action', label: 'What to do', options: [['report', 'Just show where they are'], ['only', 'Keep only rows with gaps'], ['value', 'Fill with a value'], ['previous', 'Fill with the value above'], ['next', 'Fill with the value below'], ['mean', 'Fill with the column average'], ['median', 'Fill with the column median'], ['mode', 'Fill with the most common value'], ['drop-rows', 'Remove rows with gaps'], ['drop-cols', 'Remove mostly empty columns']] }, { type: 'text', key: 'value', label: 'Fill with', when: (o) => o.action === 'value' }, { type: 'number', key: 'pct', label: 'Remove columns at least this % empty', min: 1, max: 100, when: (o) => o.action === 'drop-cols' }, { type: 'text', key: 'tokens', label: 'Also count these as empty (comma-separated)' }, OUT_DELIM],
    run([t], o, tb) {
      const r = D.fillMissing(tb.head, tb.body, o);
      const view = tiles([['Empty cells', r.total], ['Rows with gaps', r.rowsWith], ['Rows', tb.body.length]]);
      const per = h('p', { class: 'dk-meta' }, r.target.filter((i) => r.perCol[i]).map((i) => tb.head[i] + ': ' + r.perCol[i]).join(' · ') || 'No gaps in the chosen columns.');
      return { view: [view, per], rows: r, name: 'filled.csv', missing: o.action === 'report' || o.action === 'only' ? nullTest(o) : null, meta: o.action === 'report' || o.action === 'only' ? 'Gaps are shaded.' : r.filled ? plural(r.filled, 'cell') + ' filled' : r.dropped ? plural(r.dropped, o.action === 'drop-cols' ? 'column' : 'row') + ' removed' : 'Nothing to change.' };
    },
  };
  T['csv-split-column'] = {
    csv: true, sample: 'id,full_name,location\n1,Ana Silva,"Toronto, Canada"\n2,Ben Okafor,"Lagos, Nigeria"\n3,Chen Wei Ling,"Vancouver, Canada"\n', defaults: { delim: 'auto', header: true, outDelim: 'same', col: '', mode: 'text', sep: ',', max: 0, names: '', keep: false, trim: true },
    controls: [DELIM_OPT, HEADER_OPT, { type: 'column', key: 'col', label: 'Column to split', pick: 'last' }, { type: 'select', key: 'mode', label: 'Split at', options: [['text', 'This text'], ['space', 'Spaces'], ['regex', 'A pattern (regular expression)']] }, { type: 'text', key: 'sep', label: 'Split at', placeholder: ', or ; or -', when: (o) => o.mode !== 'space' }, { type: 'number', key: 'max', label: 'At most this many parts (0 = all)', min: 0, max: 100 }, { type: 'text', key: 'names', label: 'New column names (comma-separated)', placeholder: 'city, country' }, { type: 'check', key: 'trim', label: 'Trim spaces from the parts' }, { type: 'check', key: 'keep', label: 'Keep the original column' }, OUT_DELIM],
    run([t], o, tb) { const r = D.splitColumn(tb.head, tb.body, o); return { rows: r, name: 'split.csv', meta: 'Split into ' + plural(r.width, 'column') }; },
  };
  T['csv-merge-columns'] = {
    csv: true, sample: 'id,first_name,last_name,street,city,postcode\n1,Ana,Silva,12 Maple Street,Toronto,M5V 2T6\n2,Ben,Okafor,4 Lake Road,Lagos,\n3,Chen,Wei,88 Pine Avenue,Vancouver,V6B 1A1\n', defaults: { delim: 'auto', header: true, outDelim: 'same', cols: [], sep: ' ', name: '', skipEmpty: true, keep: false, where: 'first' },
    controls: [DELIM_OPT, HEADER_OPT, { type: 'columns', key: 'cols', label: 'Columns to join, in the order you tick them', ordered: true }, { type: 'text', key: 'sep', label: 'Put between them', placeholder: 'a space, , or -' }, { type: 'text', key: 'name', label: 'New column name', placeholder: 'full_name' }, { type: 'check', key: 'skipEmpty', label: 'Skip empty values' }, { type: 'check', key: 'keep', label: 'Keep the original columns' }, { type: 'select', key: 'where', label: 'Put the new column', options: [['first', 'Where the first one was'], ['end', 'At the end']] }, OUT_DELIM],
    note: 'Type \\t for a tab or \\n for a new line between them.',
    run([t], o, tb) { if ((o.cols || []).length < 2) return { meta: 'Tick two or more columns in the options to join them.', view: tablePreview(tb.head, tb.body, { max: 20 }) }; const r = D.mergeColumns(tb.head, tb.body, o); return { rows: r, name: 'merged.csv' }; },
  };
  T['csv-sort-filter'] = {
    csv: true, sample: CSV_SAMPLE, defaults: { delim: 'auto', header: true, outDelim: 'same', filters: [{ col: 'price', op: 'lt', value: '50' }], sorts: [{ col: 'qty', desc: true }], any: false, search: '' },
    controls: [DELIM_OPT, HEADER_OPT, { type: 'text', key: 'search', label: 'Search every column', placeholder: 'Type to search' }, { type: 'filters', key: 'filters', label: 'Keep rows where' }, { type: 'select', key: 'any', label: 'With several filters, keep rows that match', options: [['', 'All of them'], ['1', 'Any of them']] }, { type: 'sorts', key: 'sorts', label: 'Sort by' }, OUT_DELIM],
    note: 'Numbers sort as numbers, and text sorts with item2 before item10. Empty cells go last.',
    run([t], o, tb) { const r = D.sortFilter(tb.head, tb.body, Object.assign({}, o, { any: !!o.any })); return { rows: r, name: 'sorted.csv', meta: plural(r.body.length, 'row') + ' of ' + tb.body.length.toLocaleString('en') }; },
  };
  const SQL_OPTS = [{ type: 'select', key: 'dialect', label: 'Database', options: [['postgres', 'PostgreSQL'], ['mysql', 'MySQL or MariaDB'], ['sqlite', 'SQLite'], ['sqlserver', 'SQL Server']] }, { type: 'text', key: 'table', label: 'Table name', placeholder: 'my_table' }, { type: 'check', key: 'create', label: 'Include CREATE TABLE' }, { type: 'check', key: 'drop', label: 'Drop the table first if it exists' }, { type: 'number', key: 'batch', label: 'Rows per INSERT', min: 1, max: 5000 }, { type: 'check', key: 'emptyNull', label: 'Empty text becomes NULL' }, { type: 'check', key: 'textOnly', label: 'Use TEXT for every text column' }];
  const sqlMeta = (r, n) => plural(n, 'row') + ' · ' + r.cols.map((c) => c.name + ' ' + ({ int: 'integer', big: 'big integer', dec: 'decimal', bool: 'true/false', date: 'date', ts: 'date and time', text: 'text', json: 'JSON' })[c.kind]).join(', ');
  T['csv-to-sql'] = {
    csv: true, sample: CSV_SAMPLE, defaults: { delim: 'auto', header: true, dialect: 'postgres', table: 'orders', create: true, drop: false, batch: 100, pk: '', emptyNull: true, textOnly: false },
    controls: [DELIM_OPT, HEADER_OPT].concat(SQL_OPTS, [{ type: 'column', key: 'pk', label: 'Primary key', none: '(none)' }]),
    note: 'Column types are worked out from the values: integer, decimal, true/false, date, date and time, or text. Check them before you run it on real data.',
    run([t], o, tb) { const r = D.toSQL(tb.head, tb.body, Object.assign({}, o, { pk: o.pk ? tb.head.indexOf(o.pk) : -1 })); return { text: r.sql, name: (o.table || 'data') + '.sql', mime: 'application/sql', meta: sqlMeta(r, tb.body.length) }; },
  };
  T['json-to-sql'] = {
    sample: JSON_ROWS, defaults: { dialect: 'postgres', table: 'customers', create: true, drop: false, batch: 100, flat: true, pkFirst: false, emptyNull: true, textOnly: false },
    controls: SQL_OPTS.concat([{ type: 'check', key: 'flat', label: 'Flatten nested objects into columns' }, { type: 'check', key: 'pkFirst', label: 'First key is the primary key' }]),
    note: 'Takes a list of objects. Nested lists are stored as JSON text (or JSON columns in PostgreSQL and MySQL).',
    run([t], o) {
      const recs = D.recordsOf(parse(t)).filter(D.isObj);
      if (!recs.length) throw new Error('Give a list of objects, like [{"id": 1, "name": "Ana"}].');
      const keys = [], seen = new Set();
      const flat = recs.map((r) => { const f = o.flat ? D.flatten(r, { arrays: 'keep' }) : r; Object.keys(f).forEach((k) => { if (!seen.has(k)) { seen.add(k); keys.push(k); } }); return f; });
      const body = flat.map((f) => keys.map((k) => (Object.prototype.hasOwnProperty.call(f, k) ? (f[k] === null ? null : typeof f[k] === 'object' ? f[k] : String(f[k])) : null)));
      const r = D.toSQL(keys, body, Object.assign({}, o, { pk: o.pkFirst ? 0 : -1 }));
      return { text: r.sql, name: (o.table || 'data') + '.sql', mime: 'application/sql', meta: sqlMeta(r, body.length) };
    },
  };

  /* ---------- statistics ---------- */
  const NUM_OPTS = [{ type: 'check', key: 'thousands', label: 'Commas are thousands separators (1,234)' }];
  const numsOf = (t, o) => { const p = D.parseNumbers(t, o); if (!p.nums.length) throw new Error('No numbers found. Put them on separate lines, or separate them with commas or spaces.'); return p; };
  const skippedNote = (p) => (p.skipped.length ? h('p', { class: 'dk-meta' }, 'Skipped ' + plural(p.skipped.length, 'entry', 'entries') + ' that are not numbers: ' + p.skipped.slice(0, 8).join(', ') + (p.skipped.length > 8 ? '…' : '')) : null);
  T['statistics-calculator'] = {
    sample: NUM_SAMPLE, inputLabel: 'Numbers', placeholder: 'One per line, or separated by commas or spaces', defaults: { thousands: false, method: 'inclusive', dp: 4 },
    controls: NUM_OPTS.concat([{ type: 'select', key: 'method', label: 'Quartiles', options: [['inclusive', 'Inclusive (Excel QUARTILE.INC)'], ['exclusive', 'Exclusive (Excel QUARTILE.EXC)']] }, { type: 'select', key: 'dp', label: 'Decimal places', options: [[2, '2'], [4, '4'], [6, '6'], [10, '10']] }]),
    outputLabel: 'Summary',
    run([t], o) {
      const p = numsOf(t, o), s = D.stats(p.nums, o), f = (x) => D.fmt(x, o.dp);
      const rows = [['Count', s.count], ['Sum', f(s.sum)], ['Mean (average)', f(s.mean)], ['Median', f(s.median)], ['Mode', s.mode.length ? s.mode.map(f).join(', ') + ' (' + s.modeCount + '×)' : 'none, every value is different'], ['Minimum', f(s.min)], ['Maximum', f(s.max)], ['Range', f(s.range)], ['First quartile (Q1)', f(s.q1)], ['Third quartile (Q3)', f(s.q3)], ['Interquartile range', f(s.iqr)], ['Sample variance', f(s.sampleVariance)], ['Population variance', f(s.populationVariance)], ['Sample standard deviation', f(s.sampleSD)], ['Population standard deviation', f(s.populationSD)], ['Standard error of the mean', f(s.sem)], ['Coefficient of variation', f(s.cv) + '%'], ['Skewness', f(s.skewness)], ['Excess kurtosis', f(s.kurtosis)], ['Geometric mean', s.geometricMean == null ? 'needs all values above 0' : f(s.geometricMean)], ['Harmonic mean', s.harmonicMean == null ? 'needs all values above 0' : f(s.harmonicMean)], ['Outliers (beyond 1.5 × IQR)', s.outliers.length ? s.outliers.map(f).join(', ') : 'none']];
      return { view: [tiles([['Mean', f(s.mean)], ['Median', f(s.median)], ['Std deviation (sample)', f(s.sampleSD)], ['Count', s.count]], true), h('div', { class: 'dk-scroll' }, h('table', { class: 'dk-tbl' }, h('tbody', null, ...rows.map(([k, v]) => h('tr', null, h('th', { scope: 'row' }, k), h('td', { class: 'num' }, String(v))))))), skippedNote(p)], text: rows.map(([k, v]) => k + ': ' + v).join('\n') + '\nSorted: ' + s.sorted.map(f).join(', ') + '\n', name: 'statistics.txt' };
    },
  };
  T['standard-deviation'] = {
    sample: '2, 4, 4, 4, 5, 5, 7, 9', inputLabel: 'Numbers', placeholder: 'One per line, or separated by commas or spaces', defaults: { thousands: false, kind: 'sample', dp: 4, steps: true },
    controls: NUM_OPTS.concat([{ type: 'select', key: 'kind', label: 'Your numbers are', options: [['sample', 'A sample (divide by n − 1)'], ['population', 'The whole population (divide by n)']] }, { type: 'select', key: 'dp', label: 'Decimal places', options: [[2, '2'], [4, '4'], [6, '6'], [10, '10']] }, { type: 'check', key: 'steps', label: 'Show the working' }]),
    note: 'Use sample when the numbers are some of a bigger group (most surveys and tests). Use population when you have every value.',
    outputLabel: 'Working',
    run([t], o) {
      const p = numsOf(t, o), s = D.stats(p.nums), f = (x) => D.fmt(x, o.dp), pop = o.kind === 'population';
      const sd = pop ? s.populationSD : s.sampleSD, v = pop ? s.populationVariance : s.sampleVariance;
      const lines = ['n = ' + s.count, 'Mean = ' + f(s.sum) + ' ÷ ' + s.count + ' = ' + f(s.mean), 'Sum of squared differences from the mean = ' + f(s.sumSquares), 'Variance = ' + f(s.sumSquares) + ' ÷ ' + (pop ? s.count : s.count - 1) + ' = ' + f(v), 'Standard deviation = √' + f(v) + ' = ' + f(sd)];
      if (o.steps && s.count <= 200) lines.splice(2, 0, ...p.nums.map((x) => '  (' + f(x) + ' − ' + f(s.mean) + ')² = ' + f((x - s.mean) * (x - s.mean))));
      return { view: [tiles([[pop ? 'Population SD (σ)' : 'Sample SD (s)', f(sd)], ['Variance', f(v)], ['Mean', f(s.mean)], ['Count', s.count]], true), h('p', { class: 'dk-meta' }, (pop ? 'Sample' : 'Population') + ' standard deviation would be ' + f(pop ? s.sampleSD : s.populationSD) + '. About 68% of normally spread values fall between ' + f(s.mean - sd) + ' and ' + f(s.mean + sd) + '.'), skippedNote(p)], text: lines.join('\n') + '\n', name: 'standard-deviation.txt' };
    },
  };
  T['percentile-calculator'] = {
    sample: NUM_SAMPLE, inputLabel: 'Numbers', placeholder: 'One per line, or separated by commas or spaces', defaults: { thousands: false, p: 90, value: '', method: 'inclusive', dp: 4 },
    controls: NUM_OPTS.concat([{ type: 'number', key: 'p', label: 'Percentile to find (0 to 100)', min: 0, max: 100, step: 'any' }, { type: 'text', key: 'value', label: 'Find the percentile rank of this value', placeholder: 'for example 30' }, { type: 'select', key: 'method', label: 'Method', options: [['inclusive', 'Inclusive (Excel PERCENTILE.INC)'], ['exclusive', 'Exclusive (Excel PERCENTILE.EXC)'], ['nearest', 'Nearest rank']] }, { type: 'select', key: 'dp', label: 'Decimal places', options: [[2, '2'], [4, '4'], [6, '6']] }]),
    outputLabel: 'Percentile table',
    run([t], o) {
      const p = numsOf(t, o), a = p.nums.slice().sort((x, y) => x - y), f = (x) => D.fmt(x, o.dp);
      const pv = D.percentile(a, Number(o.p) || 0, o.method);
      const view = [tiles([['P' + (o.p || 0), isNaN(pv) ? 'not defined' : f(pv)], ['Q1 (25th)', f(D.percentile(a, 25, o.method))], ['Median (50th)', f(D.percentile(a, 50, o.method))], ['Q3 (75th)', f(D.percentile(a, 75, o.method))]], true)];
      if (isNaN(pv) && o.method === 'exclusive') view.push(h('p', { class: 'dk-meta' }, 'The exclusive method needs more values for a percentile this close to 0 or 100.'));
      if (String(o.value).trim() !== '') { const x = Number(o.value); if (Number.isFinite(x)) { const r = D.percentRank(a, x); view.push(okBox(f(x) + ' is at the ' + D.fmt(r.mid, 1) + 'th percentile: ' + r.count.below + ' values are below it, ' + r.count.equal + ' equal and ' + r.count.above + ' above.' + (r.inc != null ? ' Excel PERCENTRANK.INC gives ' + D.fmt(r.inc / 100, 4) + '.' : ''), 'good')); } }
      const steps = [1, 5, 10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90, 95, 99];
      view.push(skippedNote(p));
      return { view, text: 'Percentile,Value\n' + steps.map((s) => s + ',' + f(D.percentile(a, s, o.method))).join('\n') + '\n', name: 'percentiles.csv', mime: 'text/csv' };
    },
  };

  /* ======================================================================
   * Custom screens
   * ====================================================================== */
  function mountViewer(root) {
    css();
    const opts = Object.assign({ search: '' }, store.get('json-viewer', {}));
    let inp, view, current;
    PW.shell(root, { start: true, stage: false, mode: 'file', panelTitle: 'Options', onReady(s) {
      inp = inputBox({ label: 'JSON', sample: JSON_SAMPLE, accept: '.json,application/json,text/*', openLabel: 'Open a JSON file', onChange: () => draw() });
      view = h('div', { class: 'dk-card' });
      s.main.appendChild(inp.el); s.main.appendChild(view);
      const q = h('input', { type: 'search', class: 'input', placeholder: 'Find a key or value', 'aria-label': 'Search', autocapitalize: 'off', spellcheck: 'false' });
      q.addEventListener('input', PW.debounce(() => { opts.search = q.value; render(); }, 200));
      s.panelBody.appendChild(h('div', { class: 'dk-opts' }, h('span', { class: 'dk-lab' }, 'Search'), q, h('p', { class: 'dk-meta' }, 'Tap ▸ to open a level, tap a value to copy it. Paths show when you point at a line.'), h('p', { class: 'dk-meta' }, 'Runs in your browser. Your data stays on this device.')));
      inp.set(JSON_SAMPLE, 'Example'); takeHandoff(inp);
    } });
    function draw() { PW.clear(view); const t = inp.get(); if (!t.trim()) { view.appendChild(h('p', { class: 'dk-meta', style: 'margin:0' }, 'Paste JSON above or open a .json file.')); current = undefined; return; } try { current = D.parseJSON(t).value; render(); } catch (e) { current = undefined; view.appendChild(errBox(e.message, e.hint)); } }
    function render() {
      if (current === undefined) return; PW.clear(view);
      const tr = tree(current, { search: opts.search });
      view.appendChild(h('div', { class: 'dk-row', style: 'margin-top:0' }, btn('chevrons-up-down', 'Open all', () => tr.expandAll()), btn('minus', 'Close all', () => tr.collapseAll()), opts.search ? h('span', { class: 'dk-meta', style: 'margin:0' }, plural(tr.hits, 'match', 'matches')) : null));
      view.appendChild(tr.el);
    }
  }

  function mountJsonStudio(root) {
    css();
    let s, ta, status, treeBox, pathIn, pathOut, timer;
    const run = () => { clearTimeout(timer); timer = setTimeout(check, ta.value.length > 1e6 ? 600 : 150); };
    let value, valid = false;
    function check() {
      PW.clear(status); PW.clear(treeBox);
      const t = ta.value;
      if (!t.trim()) { valid = false; status.appendChild(h('p', { class: 'dk-meta', style: 'margin:0' }, 'Paste or type JSON, or open a file.')); return; }
      try {
        const r = D.parseJSONStrict(t); value = r.value; valid = true;
        const st = jsonStats(value);
        status.appendChild(okBox('Valid JSON · ' + plural(st.keys, 'key') + ' · ' + st.depth + ' levels deep · ' + PW.formatBytes(bytes(t))));
        if (r.warnings.length) status.appendChild(h('ul', { class: 'dk-list' }, ...r.warnings.slice(0, 20).map((w) => h('li', { class: 'dk-chg' }, 'Line ' + w.line + ': ' + w.text))));
        const tr = tree(value, { search: '' }); treeBox.appendChild(tr.el);
        runPath();
      } catch (e) {
        valid = false;
        status.appendChild(errBox(e.message, e.hint));
        if (e.index != null) status.appendChild(h('div', { class: 'dk-row' }, btn('crosshair', 'Show me where', () => { ta.focus(); ta.setSelectionRange(e.index, Math.min(ta.value.length, e.index + 1)); const lh = parseFloat(getComputedStyle(ta).lineHeight) || 18; ta.scrollTop = Math.max(0, (e.line - 3) * lh); })));
      }
    }
    function runPath() {
      PW.clear(pathOut); if (!valid || !pathIn.value.trim()) return;
      try { const r = D.jsonPath(value, pathIn.value); const pre = h('pre', { class: 'dk-ta out', style: 'min-height:0;max-height:40vh;overflow:auto;margin:6px 0 0;padding:8px' }); pre.textContent = JSON.stringify(r.map((x) => x.value), null, 2); pathOut.append(h('p', { class: 'dk-meta' }, plural(r.length, 'match', 'matches')), pre); } catch (e) { pathOut.appendChild(errBox(e.message)); }
    }
    const act = (fn) => () => { if (!valid) { PW.toast('Fix the JSON first. The message shows where the problem is.', 'error'); return; } ta.value = fn(value); run(); };
    s = PW.shell(root, { start: true, stage: false, mode: 'file', panelTitle: 'Tools', onReady(sh) {
      const inp = inputBox({ label: 'JSON', sample: JSON_SAMPLE, accept: '.json,application/json,text/*', openLabel: 'Open a JSON file', rows: 16, onChange: run });
      ta = inp.ta; status = h('div'); treeBox = h('div');
      sh.main.appendChild(inp.el);
      sh.main.appendChild(h('div', { class: 'dk-card' }, h('div', { class: 'dk-row', style: 'margin-top:0' },
        btn('indent', 'Format', act((v) => JSON.stringify(v, null, 2) + '\n'), 'btn-primary'), btn('minimize', 'Minify', act((v) => JSON.stringify(v))), btn('arrow-down-a-z', 'Sort keys', act((v) => JSON.stringify(D.sortKeys(v, { natural: true }), null, 2) + '\n')),
        btn('copy', 'Copy', () => copyText(ta.value)), btn('download', 'Save .json', () => saveBlob(ta.value, 'data.json', 'application/json'))), h('div', { style: 'margin-top:10px' }, status)));
      pathIn = h('input', { type: 'text', class: 'input', placeholder: '$.products[*].name', 'aria-label': 'JSONPath', autocapitalize: 'off', spellcheck: 'false', style: 'width:100%;font-size:16px;font-family:var(--mono)' });
      pathIn.addEventListener('input', PW.debounce(runPath, 200));
      pathOut = h('div');
      sh.main.appendChild(h('div', { class: 'dk-card' }, h('span', { class: 'dk-lab' }, 'Tree (tap a value to copy it)'), treeBox));
      sh.main.appendChild(h('div', { class: 'dk-card' }, h('span', { class: 'dk-lab' }, 'Query with JSONPath'), pathIn, pathOut));
      const conv = (label, fn) => btn('download', label, () => { if (!valid) { PW.toast('Fix the JSON first.', 'error'); return; } Promise.resolve(fn()).catch((e) => PW.toast(e.message, 'error')); });
      sh.panelBody.appendChild(h('div', { class: 'dk-opts' },
        h('span', { class: 'dk-lab' }, 'Save as'),
        h('div', { class: 'dk-row' }, conv('CSV', () => { const r = D.jsonToRows(value); saveBlob(D.toCSV([r.head].concat(r.body)), 'data.csv', 'text/csv'); }), conv('YAML', () => loadYaml().then(() => saveBlob(window.jsyaml.dump(value, { lineWidth: -1, noRefs: true }), 'data.yaml', 'application/yaml'))), conv('TypeScript', () => saveBlob(D.toTypeScript(value, { name: 'Root' }), 'types.ts')), conv('Schema', () => saveBlob(JSON.stringify(D.makeSchema(value), null, 2), 'schema.json', 'application/json')), conv('Flat JSON', () => saveBlob(JSON.stringify(D.flatten(value), null, 2), 'flat.json', 'application/json'))),
        h('p', { class: 'dk-meta' }, 'Checks as you type and shows the exact line of any error. Format, minify and sort change the text in the box.'),
        h('p', { class: 'dk-meta' }, 'Runs in your browser. Your data stays on this device and is not saved.')));
      inp.set(JSON_SAMPLE, 'Example'); takeHandoff(inp);
    } });
    return { set: (t) => { ta.value = t; check(); }, isValid: () => valid };
  }

  /* ---------- CSV Studio: a grid you can edit ---------- */
  function mountCsvStudio(root) {
    css();
    const S = { head: [], body: [], delim: ',', name: 'data.csv', sort: null, q: '', page: 0, sel: new Set(), undo: [] };
    const PAGE = 100;
    let s, gridBox, info, loadCard, colSel, renameIn;
    const snap = () => { S.undo.push(JSON.stringify([S.head, S.body])); if (S.undo.length > 30) S.undo.shift(); };
    const visible = () => {
      let idx = S.body.map((_, i) => i);
      if (S.q) { const q = S.q.toLowerCase(); idx = idx.filter((i) => S.body[i].some((v) => String(v).toLowerCase().includes(q))); }
      if (S.sort) { const c = S.sort.col, d = S.sort.desc ? -1 : 1; idx.sort((a, b) => { const x = S.body[a][c] || '', y = S.body[b][c] || ''; if (x === '' && y !== '') return 1; if (y === '' && x !== '') return -1; return D.cmpVal(x, y) * d || a - b; }); }
      return idx;
    };
    function load(text, name) {
      const t = D.table(text, { delim: 'auto' });
      S.head = t.head; S.body = t.body; S.delim = t.delim; S.name = (name || 'data.csv').replace(/\.\w+$/, '') + '.csv'; S.sort = null; S.page = 0; S.sel.clear(); S.undo = [];
      loadCard.hidden = true; draw(); panel();
    }
    function draw() {
      PW.clear(gridBox);
      const idx = visible(), pages = Math.max(1, Math.ceil(idx.length / PAGE)); S.page = Math.min(S.page, pages - 1);
      const view = idx.slice(S.page * PAGE, S.page * PAGE + PAGE);
      info.textContent = plural(S.body.length, 'row') + ' · ' + plural(S.head.length, 'column') + (S.q ? ' · ' + idx.length + ' match' : '') + (S.sel.size ? ' · ' + S.sel.size + ' selected' : '');
      const thead = h('tr', null, h('th', { class: 'n' }, ''), ...S.head.map((name, c) => { const b = h('button', { type: 'button', title: 'Sort by ' + name }, name, S.sort && S.sort.col === c ? (S.sort.desc ? ' ▼' : ' ▲') : ''); b.addEventListener('click', () => { S.sort = S.sort && S.sort.col === c ? (S.sort.desc ? null : { col: c, desc: true }) : { col: c, desc: false }; draw(); }); return h('th', null, b); }));
      const rows = view.map((ri) => {
        const ck = h('input', { type: 'checkbox', 'aria-label': 'Select row ' + (ri + 1) }); ck.checked = S.sel.has(ri);
        ck.addEventListener('change', () => { if (ck.checked) S.sel.add(ri); else S.sel.delete(ri); tr.classList.toggle('sel', ck.checked); info.textContent = plural(S.body.length, 'row') + ' · ' + plural(S.head.length, 'column') + (S.sel.size ? ' · ' + S.sel.size + ' selected' : ''); });
        const tr = h('tr', { class: S.sel.has(ri) ? 'sel' : '' }, h('td', { class: 'n' }, ck, ' ' + (ri + 1)), ...S.head.map((_, c) => {
          const td = h('td', { contenteditable: 'true', spellcheck: 'false' }); td.textContent = S.body[ri][c] == null ? '' : S.body[ri][c];
          let before = null;
          td.addEventListener('focus', () => { before = td.textContent; });
          td.addEventListener('blur', () => { if (td.textContent !== before) { snap(); S.body[ri][c] = td.textContent; } });
          td.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); td.blur(); } if (e.key === 'Escape') { td.textContent = before; td.blur(); } });
          return td;
        }));
        return tr;
      });
      gridBox.appendChild(h('div', { class: 'dk-scroll dk-grid' }, h('table', { class: 'dk-tbl' }, h('thead', null, thead), h('tbody', null, ...rows))));
      if (pages > 1) { const prev = btn('chevron-left', '', () => { S.page--; draw(); }), next = btn('chevron-right', '', () => { S.page++; draw(); }); prev.disabled = S.page === 0; next.disabled = S.page >= pages - 1; gridBox.appendChild(h('div', { class: 'dk-pager' }, prev, 'Page ' + (S.page + 1) + ' of ' + pages, next)); }
    }
    const change = (fn) => () => { if (document.activeElement && document.activeElement.isContentEditable) document.activeElement.blur(); snap(); fn(); draw(); panel(); };
    function panel() {
      PW.clear(s.panelBody);
      const colIdx = () => Math.max(0, S.head.indexOf(colSel.value));
      colSel = h('select', { class: 'input', 'aria-label': 'Column' }, ...S.head.map((x) => h('option', { value: x }, x)));
      renameIn = h('input', { type: 'text', class: 'input', placeholder: 'New name', 'aria-label': 'New column name', autocapitalize: 'off' });
      const q = h('input', { type: 'search', class: 'input', placeholder: 'Search all columns', value: S.q, 'aria-label': 'Search' });
      q.addEventListener('input', PW.debounce(() => { S.q = q.value; S.page = 0; draw(); }, 200));
      const sec = (t) => h('span', { class: 'dk-lab' }, t);
      s.panelBody.appendChild(h('div', { class: 'dk-opts' },
        sec('Find'), q,
        sec('Rows'), h('div', { class: 'dk-row' }, btn('plus', 'Add row', change(() => { S.body.push(S.head.map(() => '')); S.page = 1e9; S.q = ''; S.sort = null; })), btn('trash-2', 'Delete selected', change(() => { S.body = S.body.filter((_, i) => !S.sel.has(i)); S.sel.clear(); }))),
        sec('Columns'), colSel, h('div', { class: 'dk-row' }, renameIn, btn('pencil', 'Rename', change(() => { const n = renameIn.value.trim(); if (n) S.head[colIdx()] = n; }))),
        h('div', { class: 'dk-row' }, btn('plus', 'Add column', change(() => { let n = 'New column', k = 2; while (S.head.includes(n)) n = 'New column ' + k++; S.head.push(n); S.body.forEach((r) => r.push('')); })), btn('trash-2', 'Delete column', change(() => { const i = colIdx(); S.head.splice(i, 1); S.body.forEach((r) => r.splice(i, 1)); if (S.sort && S.sort.col === i) S.sort = null; }))),
        sec('Clean up'), h('div', { class: 'dk-row' }, btn('remove-formatting', 'Trim spaces', change(() => { S.body = S.body.map((r) => r.map((v) => String(v).trim().replace(/\s{2,}/g, ' '))); S.head = S.head.map((x) => x.trim()); })), btn('rows', 'Remove empty rows', change(() => { S.body = S.body.filter((r) => r.some((v) => String(v).trim() !== '')); S.sel.clear(); })), btn('copy-check', 'Remove duplicates', change(() => { const seen = new Set(); S.body = S.body.filter((r) => { const k = JSON.stringify(r); if (seen.has(k)) return false; seen.add(k); return true; }); S.sel.clear(); }))),
        h('div', { class: 'dk-row' }, btn('arrow-down-a-z', 'Keep this sort order', change(() => { const idx = visible(); S.body = idx.map((i) => S.body[i]).concat(S.body.filter((_, i) => !idx.includes(i))); S.sort = null; S.sel.clear(); })), btn('undo-2', 'Undo', () => { if (!S.undo.length) { PW.toast('Nothing to undo.'); return; } const [hd, bd] = JSON.parse(S.undo.pop()); S.head = hd; S.body = bd; S.sel.clear(); draw(); panel(); })),
        sec('Save'), h('div', { class: 'dk-row' }, btn('download', 'CSV', () => saveBlob(D.toCSV([S.head].concat(S.body), { delim: S.delim === '\t' ? ',' : S.delim }), S.name, 'text/csv'), 'btn-primary'), btn('download', 'TSV', () => saveBlob(D.toCSV([S.head].concat(S.body), { delim: '\t' }), S.name.replace(/\.csv$/, '.tsv'), 'text/tab-separated-values')), btn('download', 'JSON', () => { const objs = S.body.map((r) => { const o = {}; S.head.forEach((k, i) => D.setKey(o, k, D.typed(r[i] == null ? '' : r[i]))); return o; }); saveBlob(JSON.stringify(objs, null, 2), S.name.replace(/\.csv$/, '.json'), 'application/json'); }), btn('copy', 'Copy', () => copyText(D.toCSV([S.head].concat(S.body))))),
        sec('Open another'), h('div', { class: 'dk-row' }, btn('upload', 'Open or paste', () => { loadCard.hidden = false; loadCard.scrollIntoView({ block: 'nearest' }); })),
        h('p', { class: 'dk-meta' }, 'Tap a cell to edit it. Tap a column name to sort; tap again to reverse. Sorting and search only change the view until you tap "Keep this sort order".'),
        h('p', { class: 'dk-meta' }, 'Runs in your browser. Your data stays on this device and is not saved.')));
    }
    s = PW.shell(root, { start: true, stage: false, mode: 'file', wide: true, panelTitle: 'Edit', onReady(sh) {
      s = sh;
      const inp = inputBox({ label: 'Open a CSV or paste one', sample: CSV_SAMPLE, rows: 6, accept: '.csv,.tsv,.txt,text/*', openLabel: 'Open a CSV file', onChange: () => {}, onFile: (f) => load(inp.get(), f.name) });
      const go = btn('table', 'Open in the grid', () => { if (!inp.get().trim()) { PW.toast('Paste a CSV or open a file first.', 'error'); return; } load(inp.get(), inp.el.querySelector('.dk-meta').textContent.split(' · ')[0] || 'data.csv'); }, 'btn-primary');
      const blank = btn('plus', 'Start an empty table', () => load('Column 1,Column 2,Column 3\n,,\n', 'data.csv'));
      inp.el.appendChild(h('div', { class: 'dk-row' }, go, blank));
      loadCard = inp.el;
      info = h('p', { class: 'dk-meta', style: 'margin:0' });
      gridBox = h('div');
      sh.main.appendChild(loadCard);
      sh.main.appendChild(h('div', { class: 'dk-card' }, info, gridBox));
      load(CSV_SAMPLE, 'example.csv');
      loadCard.hidden = false;
      takeHandoff(inp, (f) => load(inp.get(), f.name));
    } });
    return { state: S, load };
  }

  /* ---------- CSV Chart ---------- */
  const PALETTE = ['#2f6fdf', '#e0742b', '#2f8f6b', '#c0392b', '#7d4fc4', '#d49a1f', '#1f8fa0', '#b3418d'];
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function niceTicks(min, max, n) {
    if (min === max) { min -= 1; max += 1; }
    const span = max - min, step0 = span / (n || 5), mag = Math.pow(10, Math.floor(Math.log10(step0))), norm = step0 / mag;
    const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
    const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, out = [];
    for (let v = lo; v <= hi + step / 2; v += step) out.push(Number(v.toPrecision(12)));
    return out;
  }
  const short = (v) => { const a = Math.abs(v); return a >= 1e9 ? D.fmt(v / 1e9, 2) + 'B' : a >= 1e6 ? D.fmt(v / 1e6, 2) + 'M' : a >= 1e4 ? D.fmt(v / 1e3, 1) + 'k' : D.fmt(v, 4); };
  function chartSVG(head, body, o) {
    const W = 720, H = 460, F = 'font-family="Helvetica, Arial, sans-serif"';
    const xi = head.indexOf(o.x); let ys = (o.y || []).map((c) => head.indexOf(c)).filter((i) => i >= 0).slice(0, 8);
    if (!ys.length) { const first = head.findIndex((_, i) => i !== xi && body.length && body.slice(0, 50).filter((r) => D.isNumText(String(r[i] == null ? '' : r[i]).trim())).length >= Math.min(50, body.length) * 0.8); if (first >= 0) ys = [first]; }
    if (xi < 0) throw new Error('Pick the column for the labels or X axis.');
    if (!ys.length && o.agg !== 'count') throw new Error('Tick at least one column of numbers to plot.');
    const num = (v) => { const t = String(v == null ? '' : v).trim().replace(/^[$€£¥₹]/, '').replace(/,(?=\d{3}\b)/g, '').replace(/%$/, ''); return t !== '' && D.isNumText(t) ? Number(t) : null; };
    let labels, series;
    const type = o.type;
    if (type === 'scatter') {
      const pts = ys.map((yi) => body.map((r) => [num(r[xi]), num(r[yi])]).filter((p) => p[0] != null && p[1] != null));
      if (!pts.some((p) => p.length)) throw new Error('A scatter chart needs numbers in both the X column and the Y columns.');
      series = ys.map((yi, k) => ({ name: head[yi], pts: pts[k] }));
    } else {
      const useYs = o.agg === 'count' ? [-1] : ys;
      if (o.agg && o.agg !== 'none') {
        const groups = new Map();
        body.forEach((r) => { const k = String(r[xi] == null ? '' : r[xi]).trim() || '(empty)'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
        labels = [...groups.keys()];
        series = useYs.map((yi) => ({ name: yi < 0 ? 'Count' : head[yi], vals: labels.map((l) => { const rs = groups.get(l); if (o.agg === 'count') return rs.length; const v = rs.map((r) => num(r[yi])).filter((x) => x != null); if (!v.length) return 0; const s = v.reduce((a, b) => a + b, 0); return o.agg === 'avg' ? s / v.length : o.agg === 'max' ? Math.max(...v) : o.agg === 'min' ? Math.min(...v) : s; }) }));
      } else {
        labels = body.map((r) => String(r[xi] == null ? '' : r[xi]));
        series = useYs.map((yi) => ({ name: head[yi], vals: body.map((r) => num(r[yi]) || 0) }));
      }
      if (o.sortVals && series.length) { const ord = labels.map((_, i) => i).sort((a, b) => series[0].vals[b] - series[0].vals[a]); labels = ord.map((i) => labels[i]); series.forEach((s) => { s.vals = ord.map((i) => s.vals[i]); }); }
      const lim = type === 'pie' ? 12 : 200;
      if (labels.length > lim) { labels = labels.slice(0, lim); series.forEach((s) => { s.vals = s.vals.slice(0, lim); }); }
    }
    const title = o.title ? '<text x="' + W / 2 + '" y="34" text-anchor="middle" font-size="22" font-weight="600" fill="#222" ' + F + '>' + esc(o.title) + '</text>' : '';
    const legend = (names) => names.length > 1 || type === 'pie' ? names.map((n, k) => { const col = Math.floor(k / 1); return '<g transform="translate(' + (W - 210) + ',' + (70 + col * 24) + ')"><rect width="14" height="14" rx="3" fill="' + PALETTE[k % PALETTE.length] + '"/><text x="22" y="12" font-size="16" fill="#333" ' + F + '>' + esc(n.length > 22 ? n.slice(0, 21) + '…' : n) + '</text></g>'; }).join('') : '';
    let svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '"><rect width="100%" height="100%" fill="#fff"/>' + title;
    if (type === 'pie') {
      const vals = series[0].vals.map((v) => Math.max(0, v)), total = vals.reduce((a, b) => a + b, 0);
      if (!total) throw new Error('The values add up to 0, so there is nothing to draw.');
      const cx = 250, cy = o.title ? 255 : 235, R = 175; let a0 = -Math.PI / 2;
      vals.forEach((v, k) => {
        const a1 = a0 + (v / total) * Math.PI * 2, large = a1 - a0 > Math.PI ? 1 : 0, col = PALETTE[k % PALETTE.length];
        if (vals.filter((x) => x > 0).length === 1 && v > 0) svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + R + '" fill="' + col + '"/>';
        else if (v > 0) svg += '<path d="M' + cx + ',' + cy + ' L' + (cx + R * Math.cos(a0)).toFixed(2) + ',' + (cy + R * Math.sin(a0)).toFixed(2) + ' A' + R + ',' + R + ' 0 ' + large + ' 1 ' + (cx + R * Math.cos(a1)).toFixed(2) + ',' + (cy + R * Math.sin(a1)).toFixed(2) + ' Z" fill="' + col + '" stroke="#fff" stroke-width="2"/>';
        const mid = (a0 + a1) / 2, pct = v / total * 100;
        if (pct >= 4) svg += '<text x="' + (cx + R * 0.65 * Math.cos(mid)).toFixed(1) + '" y="' + (cy + R * 0.65 * Math.sin(mid) + 5).toFixed(1) + '" text-anchor="middle" font-size="17" font-weight="600" fill="#fff" ' + F + '>' + Math.round(pct) + '%</text>';
        a0 = a1;
      });
      svg += legend(labels.map((l, k) => l + ' (' + short(vals[k]) + ')'));
      return svg + '</svg>';
    }
    const L = 70, R = series.length > 1 ? 220 : 24, Tp = o.title ? 60 : 24, B = 90, pw = W - L - R, ph = H - Tp - B;
    let xmin, xmax, ymin, ymax;
    if (type === 'scatter') { const all = [].concat(...series.map((s) => s.pts)); xmin = Math.min(...all.map((p) => p[0])); xmax = Math.max(...all.map((p) => p[0])); ymin = Math.min(...all.map((p) => p[1])); ymax = Math.max(...all.map((p) => p[1])); }
    else { const all = [].concat(...series.map((s) => s.vals)); ymin = Math.min(0, ...all); ymax = Math.max(0, ...all); }
    const yt = niceTicks(ymin, ymax, 6); ymin = yt[0]; ymax = yt[yt.length - 1];
    const Y = (v) => Tp + ph - ((v - ymin) / (ymax - ymin || 1)) * ph;
    yt.forEach((t) => { svg += '<line x1="' + L + '" x2="' + (L + pw) + '" y1="' + Y(t).toFixed(1) + '" y2="' + Y(t).toFixed(1) + '" stroke="' + (t === 0 ? '#999' : '#e6e6e6') + '"/><text x="' + (L - 10) + '" y="' + (Y(t) + 5).toFixed(1) + '" text-anchor="end" font-size="16" fill="#555" ' + F + '>' + short(t) + '</text>'; });
    if (type === 'scatter') {
      const xt = niceTicks(xmin, xmax, 6); xmin = xt[0]; xmax = xt[xt.length - 1];
      const X = (v) => L + ((v - xmin) / (xmax - xmin || 1)) * pw;
      xt.forEach((t) => { svg += '<line y1="' + Tp + '" y2="' + (Tp + ph) + '" x1="' + X(t).toFixed(1) + '" x2="' + X(t).toFixed(1) + '" stroke="#f0f0f0"/><text x="' + X(t).toFixed(1) + '" y="' + (Tp + ph + 22) + '" text-anchor="middle" font-size="16" fill="#555" ' + F + '>' + short(t) + '</text>'; });
      series.forEach((s, k) => s.pts.forEach((p) => { svg += '<circle cx="' + X(p[0]).toFixed(1) + '" cy="' + Y(p[1]).toFixed(1) + '" r="4.5" fill="' + PALETTE[k % PALETTE.length] + '" fill-opacity=".75"/>'; }));
      svg += '<text x="' + (L + pw / 2) + '" y="' + (H - 30) + '" text-anchor="middle" font-size="16" fill="#333" ' + F + '>' + esc(o.x) + '</text>';
    } else {
      const n = labels.length, band = pw / Math.max(1, n);
      const every = Math.ceil(n / Math.floor(pw / 34));
      labels.forEach((l, i) => { if (i % every) return; const x = L + band * (i + 0.5); const t = l.length > 14 ? l.slice(0, 13) + '…' : l; svg += '<text transform="translate(' + x.toFixed(1) + ',' + (Tp + ph + 16) + ') rotate(' + (n > 8 ? -40 : 0) + ')" text-anchor="' + (n > 8 ? 'end' : 'middle') + '" font-size="16" fill="#555" ' + F + '>' + esc(t) + '</text>'; });
      if (type === 'bar') {
        const gw = band * 0.8, bw = gw / series.length;
        series.forEach((s, k) => s.vals.forEach((v, i) => { const x = L + band * i + band * 0.1 + bw * k, y0 = Y(0), y1 = Y(v); svg += '<rect x="' + x.toFixed(1) + '" y="' + Math.min(y0, y1).toFixed(1) + '" width="' + Math.max(1, bw - 1).toFixed(1) + '" height="' + Math.abs(y1 - y0).toFixed(1) + '" rx="2" fill="' + PALETTE[k % PALETTE.length] + '"/>'; }));
      } else {
        series.forEach((s, k) => { const d = s.vals.map((v, i) => (i ? 'L' : 'M') + (L + band * (i + 0.5)).toFixed(1) + ',' + Y(v).toFixed(1)).join(' '); svg += '<path d="' + d + '" fill="none" stroke="' + PALETTE[k % PALETTE.length] + '" stroke-width="2.5" stroke-linejoin="round"/>'; if (n <= 60) s.vals.forEach((v, i) => { svg += '<circle cx="' + (L + band * (i + 0.5)).toFixed(1) + '" cy="' + Y(v).toFixed(1) + '" r="3.5" fill="' + PALETTE[k % PALETTE.length] + '"/>'; }); });
      }
    }
    svg += legend(series.map((s) => s.name));
    return svg + '</svg>';
  }
  async function svgToPng(svg, scale) {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    try { await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('Could not draw the chart as a picture.')); img.src = url; }); const c = document.createElement('canvas'); c.width = 720 * scale; c.height = 460 * scale; const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height); return await PW.encode(c, 'png'); }
    finally { URL.revokeObjectURL(url); }
  }
  T['csv-chart'] = {
    csv: true, sample: CSV_SAMPLE, output: false, defaults: { delim: 'auto', header: true, type: 'bar', x: 'product', y: ['qty'], agg: 'sum', title: '', sortVals: false },
    controls: [DELIM_OPT, HEADER_OPT, { type: 'select', key: 'type', label: 'Chart', options: [['bar', 'Bar'], ['line', 'Line'], ['scatter', 'Scatter'], ['pie', 'Pie']] }, { type: 'column', key: 'x', label: 'Labels (X axis)' }, { type: 'columns', key: 'y', label: 'Values to plot', defaultFirst: 0 }, { type: 'select', key: 'agg', label: 'When a label repeats', options: [['sum', 'Add them up'], ['avg', 'Average'], ['count', 'Count rows'], ['max', 'Largest'], ['min', 'Smallest'], ['none', 'Plot every row']], when: (o) => o.type !== 'scatter' }, { type: 'check', key: 'sortVals', label: 'Largest first', when: (o) => o.type === 'bar' || o.type === 'pie' }, { type: 'text', key: 'title', label: 'Title', placeholder: 'Sales by product' }],
    note: 'A pie chart uses the first ticked column and shows up to 12 slices. Save as PNG for documents or SVG for sharp printing.',
    run([t], o, tb) {
      const svg = chartSVG(tb.head, tb.body, o);
      const holder = h('div'); holder.innerHTML = svg; const el = holder.firstChild; el.setAttribute('class', 'dk-chart'); el.removeAttribute('width'); el.removeAttribute('height'); el.setAttribute('role', 'img'); el.setAttribute('aria-label', (o.title || 'Chart') + ' of ' + (o.agg === 'count' ? 'row counts' : (o.y || []).join(', ')) + ' by ' + o.x);
      const png = btn('download', 'Save PNG', async () => { try { PW.download(await svgToPng(svg, 2), 'chart.png'); } catch (e) { PW.toast(e.message, 'error'); } }, 'btn-primary');
      return { view: [el, h('div', { class: 'dk-row' }, png, btn('download', 'Save SVG', () => saveBlob(svg, 'chart.svg', 'image/svg+xml')))] };
    },
  };

  /* ---------- Mock data ---------- */
  const DEFAULT_FIELDS = [{ name: 'id', type: 'id' }, { name: 'name', type: 'fullName' }, { name: 'email', type: 'email' }, { name: 'company', type: 'company' }, { name: 'city', type: 'city' }, { name: 'country', type: 'country' }, { name: 'signed_up', type: 'date' }, { name: 'active', type: 'bool' }];
  const CSV_FIELDS = [{ name: 'order_id', type: 'id', min: 1001 }, { name: 'customer', type: 'fullName' }, { name: 'product', type: 'product' }, { name: 'qty', type: 'int', min: 1, max: 5 }, { name: 'price', type: 'price', min: 3, max: 150 }, { name: 'status', type: 'list', values: 'paid, shipped, refunded' }, { name: 'ordered_at', type: 'datetime' }];
  function mountMock(root, id) {
    css();
    const csvOnly = id === 'mock-csv';
    const opts = Object.assign({ rows: csvOnly ? 100 : 25, format: csvOnly ? 'csv' : 'json', seed: '', dialect: 'postgres', table: 'test_data', delim: ',', fields: csvOnly ? CSV_FIELDS : DEFAULT_FIELDS }, store.get(id, {}));
    let s, list, out, view;
    const save = () => store.set(id, opts);
    const typeSel = (f, redraw) => { const el = h('select', { class: 'input', 'aria-label': 'Type' }, ...D.MOCK_TYPES.map(([v, l]) => h('option', { value: v }, l))); el.value = f.type; el.addEventListener('change', () => { f.type = el.value; save(); redraw(); gen(); }); return el; };
    function drawFields() {
      PW.clear(list);
      opts.fields.forEach((f, k) => {
        const name = h('input', { type: 'text', class: 'input', value: f.name || '', 'aria-label': 'Column name', autocapitalize: 'off', spellcheck: 'false' });
        name.addEventListener('input', PW.debounce(() => { f.name = name.value.trim(); save(); gen(); }, 250));
        const rm = btn('x', '', () => { opts.fields.splice(k, 1); save(); drawFields(); gen(); }); rm.setAttribute('aria-label', 'Remove ' + (f.name || 'column'));
        const ex = h('div', { class: 'ex' });
        const extra = (key, ph) => { const i = h('input', { type: 'text', class: 'input', placeholder: ph, 'aria-label': ph, value: f[key] == null ? '' : f[key], autocapitalize: 'off' }); i.addEventListener('input', PW.debounce(() => { f[key] = i.value; save(); gen(); }, 300)); return i; };
        if (['int', 'decimal', 'price'].includes(f.type)) ex.append(extra('min', 'min'), extra('max', 'max'));
        if (f.type === 'id') ex.append(extra('min', 'start at (1)'));
        if (f.type === 'list') ex.append(extra('values', 'values, separated, by commas'));
        ex.append(extra('blank', '% left empty (0)'));
        list.appendChild(h('div', { class: 'dk-field' }, name, typeSel(f, drawFields), rm, ex));
      });
    }
    function gen() {
      PW.clear(view);
      const fields = opts.fields.map((f) => Object.assign({}, f, { blank: Number(f.blank) || 0 }));
      if (!fields.length) { out.hide(); view.appendChild(h('p', { class: 'dk-meta', style: 'margin:0' }, 'Add a column to start.')); return; }
      const n = Math.max(1, Math.min(100000, opts.rows | 0 || 1));
      const rows = D.mockRows(fields, { rows: n, seed: opts.seed });
      const fmtType = csvOnly ? (opts.delim === 'tab' ? 'tsv' : 'csv') : opts.format;
      const text = D.mockOutput(fields, rows, { format: fmtType, delim: opts.delim, dialect: opts.dialect, table: opts.table });
      const ext = { json: '.json', ndjson: '.ndjson', csv: '.csv', tsv: '.tsv', sql: '.sql' }[fmtType];
      view.appendChild(tablePreview(fields.map((f) => f.name || f.type), rows.map((r) => r.map((v) => (v == null ? '' : String(v)))), { max: 20 }));
      view.appendChild(h('p', { class: 'dk-meta' }, plural(n, 'row') + ' made up from scratch. Emails, phone numbers, websites and IP addresses use ranges kept for examples, so they never reach a real person.'));
      out.set(text, (csvOnly ? 'mock' : 'mock-data') + ext, fmtType === 'json' ? 'application/json' : fmtType === 'sql' ? 'application/sql' : 'text/csv');
    }
    s = PW.shell(root, { start: true, stage: false, mode: 'file', panelTitle: 'Options', onReady(sh) {
      list = h('div');
      const add = btn('plus', 'Add column', () => { opts.fields.push({ name: 'column_' + (opts.fields.length + 1), type: 'word' }); save(); drawFields(); gen(); });
      sh.main.appendChild(h('div', { class: 'dk-card' }, h('span', { class: 'dk-lab' }, 'Columns'), list, h('div', { class: 'dk-row' }, add, btn('refresh-cw', 'Make new data', () => gen(), 'btn-primary'))));
      view = h('div', { class: 'dk-card' }); sh.main.appendChild(view);
      out = outputBox('Result'); sh.main.appendChild(out.el);
      const spec = { controls: [{ type: 'number', key: 'rows', label: 'Rows (up to 100,000)', min: 1, max: 100000 }].concat(csvOnly ? [{ type: 'select', key: 'delim', label: 'Delimiter', options: [[',', 'Comma (,)'], [';', 'Semicolon (;)'], ['tab', 'Tab'], ['|', 'Pipe (|)']] }] : [{ type: 'select', key: 'format', label: 'Format', options: [['json', 'JSON'], ['ndjson', 'JSON Lines (one per line)'], ['csv', 'CSV'], ['sql', 'SQL inserts']] }, { type: 'select', key: 'dialect', label: 'Database', options: [['postgres', 'PostgreSQL'], ['mysql', 'MySQL'], ['sqlite', 'SQLite'], ['sqlserver', 'SQL Server']], when: (o) => o.format === 'sql' }, { type: 'text', key: 'table', label: 'Table name', when: (o) => o.format === 'sql' }], [{ type: 'text', key: 'seed', label: 'Seed (the same seed makes the same data)', placeholder: 'leave empty for new data each time' }]), note: 'All values are made up. Names come from a short list of common first and last names, so some repeat.' };
      const redraw = () => { PW.clear(sh.panelBody); buildPanel(sh.panelBody, spec, opts, {}, (structural) => { save(); if (structural) redraw(); gen(); }); };
      redraw(); drawFields(); gen();
    } });
    return { gen, opts };
  }

  /* ---------- mount ---------- */
  const CUSTOM = { 'json-viewer': mountViewer, 'json-studio': mountJsonStudio, 'csv-studio': mountCsvStudio, 'mock-data': mountMock, 'mock-csv': mountMock };
  function mount(root, id) {
    D = PW.dataCore;
    if (CUSTOM[id]) return CUSTOM[id](root, id);
    const spec = T[id];
    if (!spec) throw new Error('Unknown data tool ' + id);
    if (id === 'csv-missing') spec.defaults.tokens = D.NULLS.filter(Boolean).join(', ');
    return mountTool(root, id, spec);
  }
  PW.dataKit = { mount, TOOLS: T, CUSTOM, chartSVG, tree, loadYaml, samples: { CSV_SAMPLE, JSON_SAMPLE, JSON_ROWS, BAD_JSON, YAML_SAMPLE, NUM_SAMPLE } };
})(window.PW);
