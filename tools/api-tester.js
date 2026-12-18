/* API Tester: send HTTP requests from the browser and check the answers.
 * Collections and folders, saved requests, tabs, history, environments and {{variables}},
 * auth (Bearer, Basic, API key, OAuth 2.0, AWS Signature), bodies (JSON, raw, form, URL-encoded,
 * file, GraphQL), pre-request and test scripts, a collection runner, code snippets, cURL and
 * collection import and export, and a response viewer with pretty JSON, headers, tests and timing.
 * Everything is saved in this browser only (localStorage). Request logic lives in tools/_api-kit.js. */
(function (PW) {
  'use strict';
  const h = PW.h;
  const I = (n, s) => PW.icon(n, s || 16);
  const KEY = 'pw:api-tester';
  const HKEY = 'pw:api-tester-history';
  const HIST_MAX = 150;

  const CSS = `
.at{--at-line:var(--line);display:flex;flex-direction:column;border:1px solid var(--line);border-radius:var(--r-lg);background:var(--surface);box-shadow:var(--sh-2);overflow:hidden;min-height:640px}
.at *{min-width:0}
.at-bar{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--line);background:var(--surface-2);flex-wrap:wrap}
.at-bar .grow{flex:1}
.at-env{display:flex;align-items:center;gap:6px}
.at-env .select{padding-top:6px;padding-bottom:6px;font-size:13.5px;max-width:220px}
.at-body{display:grid;grid-template-columns:270px 1fr;flex:1;min-height:0}
.at-side{border-right:1px solid var(--line);background:var(--surface-2);display:flex;flex-direction:column;min-height:0}
.at-side-tabs{display:flex;gap:4px;padding:10px 10px 6px}
.at-side-tabs button{flex:1;border:0;background:transparent;padding:7px 4px;border-radius:9px;font-size:12.5px;font-weight:600;color:var(--muted);cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:3px}
.at-side-tabs button.on{background:var(--surface);color:var(--ink);box-shadow:var(--sh-1)}
.at-side-tools{display:flex;gap:6px;padding:4px 10px 8px}
.at-side-tools .input{padding:6px 9px;font-size:13px}
.at-list{flex:1;overflow:auto;padding:0 6px 12px;max-height:72vh}
.at-node{display:flex;align-items:center;gap:6px;padding:5px 6px;border-radius:8px;cursor:pointer;font-size:13.5px;color:var(--ink-2);user-select:none}
.at-node:hover{background:var(--paper-2)}
.at-node.on{background:var(--surface);box-shadow:var(--sh-1);color:var(--ink)}
.at-node .nm{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.at-node .more{opacity:0;border:0;background:transparent;padding:2px 4px;border-radius:6px;cursor:pointer;color:var(--muted)}
.at-node:hover .more,.at-node .more:focus{opacity:1}
@media (hover:none){.at-node .more{opacity:1}}
.at-node .chev{transition:transform .15s;color:var(--faint);flex:none}
.at-node.open>.chev{transform:rotate(90deg)}
.at-kids{padding-left:14px;border-left:1px dashed var(--line);margin-left:13px}
.at-empty{padding:18px 12px;color:var(--muted);font-size:13.5px;text-align:center}
.mth{font-family:var(--mono);font-size:10.5px;font-weight:700;letter-spacing:.02em;flex:none;min-width:38px;color:var(--muted)}
.mth.GET{color:var(--pine)}.mth.POST{color:var(--ochre-ink)}.mth.PUT{color:var(--sky)}.mth.PATCH{color:var(--plum)}.mth.DELETE{color:var(--persimmon-ink)}
.at-main{display:flex;flex-direction:column;min-height:0;min-width:0}
.at-tabs{display:flex;align-items:stretch;border-bottom:1px solid var(--line);overflow-x:auto;scrollbar-width:thin;background:var(--surface-2)}
.at-tab{display:flex;align-items:center;gap:6px;padding:8px 8px 8px 12px;border-right:1px solid var(--line);font-size:13px;cursor:pointer;white-space:nowrap;max-width:220px;color:var(--ink-2);position:relative}
.at-tab .nm{overflow:hidden;text-overflow:ellipsis}
.at-tab.on{background:var(--surface);color:var(--ink)}
.at-tab.on::after{content:'';position:absolute;left:0;right:0;top:0;height:2px;background:var(--persimmon)}
.at-tab .x{border:0;background:transparent;border-radius:6px;padding:2px;cursor:pointer;color:var(--faint);display:grid;place-items:center}
.at-tab .x:hover{background:var(--paper-2);color:var(--ink)}
.at-tab .dot{width:7px;height:7px;border-radius:50%;background:var(--ochre)}
.at-newtab{border:0;background:transparent;padding:0 12px;cursor:pointer;color:var(--muted)}
.at-url{display:flex;gap:8px;padding:12px;align-items:stretch;flex-wrap:wrap}
.at-url .method{width:116px;font-family:var(--mono);font-weight:700;font-size:13.5px}
.at-url .url{flex:1 1 260px;font-family:var(--mono);font-size:13.5px}
.at-url .btn{padding-top:8px;padding-bottom:8px}
.at-name{display:flex;align-items:center;gap:8px;padding:10px 12px 0;font-size:13px;color:var(--muted)}
.at-name input{border:1px solid transparent;background:transparent;font-weight:600;color:var(--ink);font-size:15px;padding:3px 6px;border-radius:8px;flex:1;max-width:420px}
.at-name input:hover{border-color:var(--line)}.at-name input:focus{outline:none;border-color:var(--ink);background:#fff}
.at-resolved{padding:0 12px 6px;font-family:var(--mono);font-size:11.5px;color:var(--muted);word-break:break-all}
.at-resolved .miss{color:var(--persimmon-ink);font-family:var(--font);font-weight:600}
.at-split{display:grid;grid-template-columns:1fr;flex:1;min-height:0}
.at.side .at-split{grid-template-columns:1fr 1fr}
.at.side .at-res{border-left:1px solid var(--line);border-top:0}
.at-pane{padding:0 12px 14px;min-width:0}
.at-sub{display:flex;gap:2px;border-bottom:1px solid var(--line);margin:0 -12px 12px;padding:0 8px;overflow-x:auto;scrollbar-width:none}
.at-sub button{border:0;background:transparent;padding:9px 10px;font-size:13px;font-weight:600;color:var(--muted);cursor:pointer;white-space:nowrap;border-bottom:2px solid transparent;margin-bottom:-1px}
.at-sub button.on{color:var(--ink);border-bottom-color:var(--ink)}
.at-sub button sup{font-size:10px;color:var(--pine);margin-left:2px}
.at-kv{display:grid;gap:4px}
.at-kv-row{display:grid;grid-template-columns:22px 1fr 1.4fr 30px;gap:6px;align-items:center}
.at-kv.desc .at-kv-row{grid-template-columns:22px 1fr 1.4fr 1fr 30px}
.at-kv-row .input{padding:6px 8px;font-family:var(--mono);font-size:12.5px}
.at-kv-row.off .input{opacity:.5}
.at-kv-row.ghost .del,.at-kv-row.ghost input[type=checkbox]{visibility:hidden}
.at-kv-head{font-size:11.5px;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
.at-kv .del{border:0;background:transparent;color:var(--faint);cursor:pointer;border-radius:6px;padding:4px;display:grid;place-items:center}
.at-kv .del:hover{color:var(--persimmon-ink);background:var(--persimmon-soft)}
.at-kv .warn{color:var(--ochre-ink)}
.at-file{display:flex;gap:6px;align-items:center;font-size:12.5px}
.at-file .fn{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink-2)}
.at-code{width:100%;min-height:180px;font-family:var(--mono);font-size:12.5px;line-height:1.5;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:#fff;resize:vertical;tab-size:2;white-space:pre;overflow:auto}
.at-code:focus{outline:none;border-color:var(--ink)}
.at-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px}
.at-row .grow{flex:1}
.at-radio{display:flex;gap:4px;flex-wrap:wrap}
.at-radio label{display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border:1px solid var(--line);border-radius:999px;font-size:12.5px;cursor:pointer;background:#fff}
.at-radio input{accent-color:var(--ink);margin:0}
.at-radio label:has(input:checked){border-color:var(--ink);background:var(--paper-2)}
.at-note{font-size:12.5px;color:var(--muted);margin:6px 0 10px;line-height:1.5}
.at-note.warn{color:var(--ochre-ink);background:var(--ochre-soft);padding:8px 10px;border-radius:10px}
.at-note.bad{color:var(--persimmon-ink);background:var(--persimmon-soft);padding:8px 10px;border-radius:10px}
.at-grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.at-res{border-top:1px solid var(--line);background:var(--surface)}
.at-stat{display:flex;gap:14px;align-items:center;flex-wrap:wrap;font-size:12.5px;color:var(--muted);padding:10px 0 4px}
.at-stat b{color:var(--ink);font-family:var(--mono);font-weight:600}
.at-code-badge{font-family:var(--mono);font-weight:700;padding:3px 9px;border-radius:8px;font-size:12.5px}
.s2{background:var(--pine-soft);color:var(--pine-ink)}.s3{background:var(--sky-soft);color:var(--sky-ink)}.s4{background:var(--ochre-soft);color:var(--ochre-ink)}.s5,.s0{background:var(--persimmon-soft);color:var(--persimmon-ink)}
.at-out{position:relative;border:1px solid var(--line);border-radius:10px;background:#fff;max-height:62vh;overflow:auto}
.at-out pre{margin:0;padding:10px 12px;font-family:var(--mono);font-size:12.5px;line-height:1.5;white-space:pre;tab-size:2}
.at-out.wrap pre{white-space:pre-wrap;word-break:break-all}
.at-out iframe{width:100%;height:60vh;border:0;display:block;background:#fff}
.at-out img{max-width:100%;margin:12px auto}
.jk{color:var(--sky-ink)}.js{color:var(--pine)}.jn{color:var(--ochre-ink)}.jb{color:var(--plum)}.jl{color:var(--muted)}
.at-table{width:100%;border-collapse:collapse;font-size:12.5px}
.at-table td,.at-table th{padding:6px 8px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
.at-table th{font-size:11.5px;color:var(--muted);font-weight:600;text-transform:uppercase;letter-spacing:.04em}
.at-table td:first-child{font-family:var(--mono);font-weight:600;white-space:nowrap}
.at-table td{font-family:var(--mono);word-break:break-all}
.at-test{display:flex;gap:8px;align-items:flex-start;padding:7px 0;border-bottom:1px solid var(--line);font-size:13.5px}
.at-test .tag{font-size:11px;font-weight:700;padding:2px 7px;border-radius:6px;flex:none}
.at-test .err{color:var(--muted);font-family:var(--mono);font-size:12px;margin-top:2px}
.at-log{font-family:var(--mono);font-size:12px;padding:5px 0;border-bottom:1px dashed var(--line);white-space:pre-wrap;word-break:break-word}
.at-log.warn{color:var(--ochre-ink)}.at-log.error{color:var(--persimmon-ink)}.at-log.sys{color:var(--muted)}
.at-bars{display:grid;gap:6px;margin-top:8px}
.at-bars div{display:grid;grid-template-columns:110px 1fr 70px;gap:8px;align-items:center;font-size:12.5px}
.at-bars i{display:block;height:10px;border-radius:4px;background:var(--sky)}
.at-start{display:grid;place-items:center;text-align:center;padding:40px 16px;color:var(--ink-2)}
.at-start h3{font-family:var(--display);font-weight:520;font-size:24px;margin:0 0 6px;letter-spacing:-.015em}
.at-start p{margin:0 auto 18px;max-width:52ch;color:var(--muted)}
.at-start .at-row{justify-content:center}
.at-wait{display:flex;align-items:center;gap:10px;padding:28px 0;color:var(--muted)}
.at-modal-back{position:fixed;inset:0;background:rgba(31,28,24,.35);z-index:85;display:grid;place-items:center;padding:16px}
.at-modal{background:var(--surface);border-radius:var(--r-lg);box-shadow:var(--sh-3);width:min(720px,100%);max-height:calc(100vh - 32px);display:flex;flex-direction:column;overflow:hidden}
.at-modal.wide{width:min(980px,100%)}
.at-modal header{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid var(--line)}
.at-modal header h3{margin:0;font-size:16px;flex:1}
.at-modal .mb{padding:14px 16px;overflow:auto}
.at-modal footer{display:flex;gap:8px;justify-content:flex-end;padding:12px 16px;border-top:1px solid var(--line);flex-wrap:wrap}
.at-menu{position:fixed;z-index:88;background:var(--surface);border:1px solid var(--line);border-radius:12px;box-shadow:var(--sh-3);padding:5px;min-width:190px}
.at-menu button{display:flex;width:100%;align-items:center;gap:9px;border:0;background:transparent;padding:8px 10px;border-radius:8px;font-size:13.5px;cursor:pointer;text-align:left;color:var(--ink)}
.at-menu button:hover{background:var(--paper-2)}
.at-menu button.danger{color:var(--persimmon-ink)}
.at-menu hr{border:0;border-top:1px solid var(--line);margin:4px 0}
.at-hist-day{font-size:11.5px;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:.04em;padding:10px 8px 4px}
.at-st{font-family:var(--mono);font-size:11px;flex:none}
.at-st.ok{color:var(--pine)}.at-st.bad{color:var(--persimmon-ink)}
.at-run-row{display:grid;grid-template-columns:auto 1fr auto auto;gap:10px;align-items:center;padding:7px 0;border-bottom:1px solid var(--line);font-size:13px}
.at-sum{display:flex;gap:16px;flex-wrap:wrap;margin:6px 0 10px;font-size:13.5px}
.at-sum b{font-family:var(--mono)}
.at-iconbtn{border:1px solid var(--line);background:#fff;border-radius:10px;padding:7px;cursor:pointer;display:grid;place-items:center;color:var(--ink-2)}
.at-iconbtn:hover{border-color:var(--line-2);color:var(--ink)}
.at-drawer-btn{display:none}
.tool-page.at-page .tool-foot .how{display:none}
.tool-page.at-page .tool-foot{grid-template-columns:1fr}
@media (max-width:980px){.at.side .at-split{grid-template-columns:1fr}.at.side .at-res{border-left:0;border-top:1px solid var(--line)}}
@media (max-width:860px){
  .at-body{grid-template-columns:1fr}
  .at{position:relative}
  .at-body{position:relative}
  .at-side{position:absolute;left:0;top:0;bottom:0;width:min(320px,86%);z-index:30;transform:translateX(-102%);visibility:hidden;transition:transform .25s var(--ease),visibility .25s;box-shadow:var(--sh-3)}
  .at.drawer .at-side{transform:none;visibility:visible}
  .at-shade{position:absolute;inset:0;background:rgba(31,28,24,.3);z-index:29;display:none}
  .at.drawer .at-shade{display:block}
  .at-drawer-btn{display:grid}
  .at-list{max-height:none}
  .at input,.at select,.at textarea,.at-modal input,.at-modal select,.at-modal textarea{font-size:16px!important}
  .at-kv-row,.at-kv.desc .at-kv-row{grid-template-columns:22px 1fr 1fr 30px}
  .at-kv.desc .at-kv-row .d{display:none}
  .at-url .method{width:100px}
  .at-grid2{grid-template-columns:1fr}
  .at-layout-btn{display:none}
}`;

  /* ------------------------------------------------------------------ *
   * Small UI helpers
   * ------------------------------------------------------------------ */
  const el = (sel, root) => root.querySelector(sel);
  function button(label, icon, onClick, cls, title) {
    return h('button', { type: 'button', class: cls || 'btn btn-soft btn-sm', onClick, title: title || null, 'aria-label': !label ? title : null }, icon ? I(icon, 15) : null, label || null);
  }
  function iconBtn(icon, title, onClick) { return h('button', { type: 'button', class: 'at-iconbtn', title, 'aria-label': title, onClick }, I(icon, 16)); }
  function select(options, value, onChange, cls) {
    const s = h('select', { class: 'input select ' + (cls || '') }, options.map(([v, l]) => h('option', { value: v }, l)));
    s.value = value; s.addEventListener('change', () => onChange(s.value)); return s;
  }
  function field(label, control, hint) { return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), control, hint ? h('p', { class: 'field-hint' }, hint) : null); }
  function input(value, onInput, ph, type) { const i = h('input', { class: 'input', value: value == null ? '' : value, placeholder: ph || '', type: type || 'text', spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off' }); i.addEventListener('input', () => onInput(i.value)); return i; }
  function radios(name, options, value, onChange) {
    return h('div', { class: 'at-radio', role: 'radiogroup' }, options.map(([v, l]) => {
      const r = h('input', { type: 'radio', name, value: v, checked: v === value });
      r.addEventListener('change', () => { if (r.checked) onChange(v); });
      return h('label', null, r, l);
    }));
  }
  function codeArea(value, onInput, opts) {
    opts = opts || {};
    const t = h('textarea', { class: 'at-code', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', rows: opts.rows || 10, placeholder: opts.placeholder || '' });
    t.value = value || '';
    if (opts.min) t.style.minHeight = opts.min;
    t.addEventListener('input', () => onInput(t.value));
    t.addEventListener('keydown', (e) => {
      if (e.key === 'Tab' && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
        e.preventDefault(); const s = t.selectionStart, en = t.selectionEnd;
        t.value = t.value.slice(0, s) + '  ' + t.value.slice(en); t.selectionStart = t.selectionEnd = s + 2; onInput(t.value);
      }
    });
    return t;
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function hlJson(text) {
    return esc(text).replace(/("(\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g, (m) => {
      let c = 'n'; if (m[0] === '"' || m.startsWith('&quot;')) c = /:$/.test(m) ? 'k' : 's'; else if (m === 'true' || m === 'false') c = 'b'; else if (m === 'null') c = 'l';
      return '<span class="j' + c + '">' + m + '</span>';
    });
  }
  function prettyXml(x) {
    let pad = 0;
    return x.replace(/>\s*</g, '>\n<').split('\n').map((l) => {
      if (/^<\/\w/.test(l)) pad = Math.max(0, pad - 1);
      const out = '  '.repeat(pad) + l;
      if (/^<[\w:-][^>]*[^/]>$/.test(l) && !/^<(meta|link|br|img|input|hr|!)/i.test(l) && !/<\/[^>]+>$/.test(l)) pad++;
      return out;
    }).join('\n');
  }
  function modal(title, body, actions, opts) {
    opts = opts || {};
    const back = h('div', { class: 'at-modal-back' });
    const close = () => { back.remove(); document.removeEventListener('keydown', onKey); if (opts.onClose) opts.onClose(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const foot = actions && actions.length ? h('footer', null, actions.map((a) => (a instanceof Node ? a : button(a[0], a[2] || null, () => a[1](close), a[3] || 'btn btn-soft')))) : null;
    const box = h('div', { class: 'at-modal' + (opts.wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('header', null, h('h3', null, title), iconBtn('x', 'Close', close)), h('div', { class: 'mb' }, body), foot);
    back.appendChild(box);
    back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(back);
    if (PW.overlay) PW.overlay(back, close); // the phone's back button closes it
    const f = box.querySelector('.mb input, .mb textarea, .mb select'); if (f && !opts.noFocus) setTimeout(() => f.focus(), 30);
    return { close, box };
  }
  function ask(title, text, choices) {
    return new Promise((resolve) => {
      let picked = null;
      const m = modal(title, h('p', { style: { margin: 0 } }, text), choices.map(([label, val, cls]) => [label, (close) => { picked = val; close(); }, null, cls || 'btn btn-soft']), { onClose: () => resolve(picked), noFocus: true });
      const prim = m.box.querySelector('footer .btn-primary, footer .btn-accent'); if (prim) prim.focus();
    });
  }
  function promptText(title, value, label) {
    return new Promise((resolve) => {
      let out = null;
      const i = input(value || '', () => {}, '');
      i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { out = i.value.trim(); m.close(); } });
      const m = modal(title, field(label || 'Name', i), [['Cancel', (c) => c()], ['Save', (c) => { out = i.value.trim(); c(); }, null, 'btn btn-primary']], { onClose: () => resolve(out || null) });
      setTimeout(() => i.select(), 40);
    });
  }
  function menu(anchor, items) {
    document.querySelectorAll('.at-menu').forEach((m) => m.remove());
    const m = h('div', { class: 'at-menu', role: 'menu' }, items.filter(Boolean).map((it) => (it === '-' ? h('hr') : h('button', { type: 'button', role: 'menuitem', class: it[3] ? 'danger' : '', onClick: () => { m.remove(); it[2](); } }, it[1] ? I(it[1], 15) : null, it[0]))));
    document.body.appendChild(m);
    const r = anchor.getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(window.innerWidth - mw - 8, r.right - mw)) + 'px';
    m.style.top = (r.bottom + mh + 8 > window.innerHeight ? Math.max(8, r.top - mh - 4) : r.bottom + 4) + 'px';
    const off = (e) => { if (!m.contains(e.target)) { m.remove(); document.removeEventListener('mousedown', off, true); document.removeEventListener('touchstart', off, true); } };
    setTimeout(() => { document.addEventListener('mousedown', off, true); document.addEventListener('touchstart', off, true); }, 0);
    const first = m.querySelector('button'); if (first) first.focus();
    return m;
  }
  function pickFile(accept) {
    return new Promise((resolve) => {
      const i = h('input', { type: 'file', accept: accept || '', style: { display: 'none' } });
      i.addEventListener('change', () => { resolve(i.files[0] || null); i.remove(); });
      document.body.appendChild(i); i.click();
    });
  }
  function download(text, name, type) { PW.download(new Blob([text], { type: type || 'application/json' }), name); }
  const safeName = (s) => String(s || 'export').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'export';
  function parseCsv(text) {
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some((x) => x !== '')) rows.push(row); row = []; }
      else cur += c;
    }
    row.push(cur); if (row.some((x) => x !== '')) rows.push(row);
    if (!rows.length) return [];
    const head = rows.shift().map((x) => x.trim());
    return rows.map((r) => { const o = {}; head.forEach((k, i) => { o[k] = r[i] == null ? '' : r[i]; }); return o; });
  }

  /* ------------------------------------------------------------------ *
   * The app
   * ------------------------------------------------------------------ */
  function mount(root) {
    PW.addStyle('api-tester', CSS);
    const K = PW.apiKit;
    const page = root.closest('.tool-page'); if (page) page.classList.add('at-page');

    // ---------- state ----------
    let W = load();
    let HIST = loadHist();
    const mem = {}; // per-tab things that are not saved: files, response, running
    let filterText = '', histFilter = '', saveWarned = false;

    function blank() {
      return { v: 1, collections: [], environments: [], activeEnv: '', globals: [], tabs: [], activeTab: '', side: 'collections', layout: 'stack', open: {} };
    }
    function load() {
      let w = null;
      try { w = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { w = null; }
      w = Object.assign(blank(), w || {});
      w.collections = (w.collections || []).map(K.fixCollection);
      w.tabs = (w.tabs || []).filter((t) => t && t.draft).map((t) => Object.assign({ view: {} }, t, { draft: K.fixRequest(t.draft) }));
      if (!w.tabs.some((t) => t.id === w.activeTab)) w.activeTab = w.tabs.length ? w.tabs[0].id : '';
      return w;
    }
    function loadHist() { try { return JSON.parse(localStorage.getItem(HKEY) || '[]') || []; } catch (e) { return []; } }
    function writeNow() {
      try {
        localStorage.setItem(KEY, JSON.stringify(W));
        localStorage.setItem(HKEY, JSON.stringify(HIST));
      } catch (e) {
        if (!saveWarned) { saveWarned = true; PW.toast('This browser has no room left to save. Clear some history or export a backup.', 'error'); }
      }
    }
    const persist = PW.debounce ? PW.debounce(writeNow, 350) : writeNow;
    const tabOf = (id) => W.tabs.find((t) => t.id === id);
    const active = () => tabOf(W.activeTab);
    const memOf = (t) => (mem[t.id] = mem[t.id] || { files: { body: null, rows: {} }, res: null, err: null, running: null });
    const colById = (id) => W.collections.find((c) => c.id === id);
    const envById = (id) => W.environments.find((e) => e.id === id);
    function locate(ref) {
      if (!ref) return null;
      const c = colById(ref.colId); if (!c) return null;
      const path = K.findPath(c, ref.id); if (!path) return null;
      return { col: c, item: path[path.length - 1], parents: path.slice(0, -1) };
    }
    function scopesFor(t, extra) {
      const loc = t && locate(t.ref);
      const env = envById(W.activeEnv);
      return {
        local: (extra && extra.local) || {}, data: (extra && extra.data) || {},
        env: env ? K.varsToObj(env.vars) : {}, collection: loc ? K.varsToObj(loc.col.variables) : {}, global: K.varsToObj(W.globals),
      };
    }
    const scopeList = (S) => [S.local, S.data, S.env, S.collection, S.global];

    // ---------- skeleton ----------
    const envSel = h('select', { class: 'input select', 'aria-label': 'Environment' });
    envSel.addEventListener('change', () => { W.activeEnv = envSel.value; persist(); refreshResolved(); });
    const app = h('div', { class: 'at' + (W.layout === 'side' ? ' side' : '') });
    const shade = h('div', { class: 'at-shade', onClick: () => app.classList.remove('drawer') });
    const sideTabs = h('div', { class: 'at-side-tabs', role: 'tablist' });
    const sideTools = h('div', { class: 'at-side-tools' });
    const list = h('div', { class: 'at-list' });
    const side = h('aside', { class: 'at-side', 'aria-label': 'Collections, history and environments' }, sideTabs, sideTools, list);
    const tabsEl = h('div', { class: 'at-tabs', role: 'tablist', 'aria-label': 'Open requests' });
    const work = h('div', { class: 'at-work' });
    const main = h('section', { class: 'at-main' }, tabsEl, work);
    const layoutBtn = iconBtn('columns-2', 'Show the response beside the request', () => { W.layout = W.layout === 'side' ? 'stack' : 'side'; app.classList.toggle('side', W.layout === 'side'); layoutBtn.title = W.layout === 'side' ? 'Show the response below the request' : 'Show the response beside the request'; persist(); });
    layoutBtn.classList.add('at-layout-btn');
    const bar = h('div', { class: 'at-bar' },
      h('button', { type: 'button', class: 'at-iconbtn at-drawer-btn', 'aria-label': 'Show collections', onClick: () => openDrawer(!app.classList.contains('drawer')) }, I('menu', 16)),
      button('New', 'plus', () => newTab(), 'btn btn-primary btn-sm'),
      button('Import', 'upload', () => openImport()),
      button('Runner', 'play', () => openRunner()),
      h('span', { class: 'grow' }),
      h('div', { class: 'at-env' }, I('globe', 15), envSel, iconBtn('eye', 'See the variables in use', (e) => quickLook(e.currentTarget))),
      layoutBtn,
      iconBtn('info', 'Help and limits', () => openHelp()),
      iconBtn('menu', 'More', (e) => menu(e.currentTarget, [
        ['Back up everything', 'download', backupAll], ['Restore a backup', 'upload', () => openImport()], '-',
        ['Clear history', 'history', clearHistory], ['Reset this app', 'trash-2', resetAll, true],
      ])));
    app.append(bar, h('div', { class: 'at-body' }, side, main), shade);
    root.appendChild(app);
    // On narrow screens the sidebar slides over the app as a drawer, inside the app's own box.
    function openDrawer(on) {
      app.classList.toggle('drawer', on);
      if (!on) return;
      const hd = document.querySelector('.site-head');
      const headBottom = hd ? hd.getBoundingClientRect().bottom : 0;
      const top = side.getBoundingClientRect().top;
      if (top < headBottom || top > window.innerHeight * 0.6) window.scrollBy({ top: top - headBottom - 8, behavior: 'smooth' });
    }

    // ---------- environment select ----------
    function drawEnvSel() {
      PW.clear(envSel);
      envSel.appendChild(h('option', { value: '' }, 'No environment'));
      W.environments.forEach((e) => envSel.appendChild(h('option', { value: e.id }, e.name)));
      if (!envById(W.activeEnv)) W.activeEnv = '';
      envSel.value = W.activeEnv;
    }
    function quickLook(anchor) {
      const t = active(); const S = scopesFor(t);
      const rows = [];
      [['Environment', S.env], ['Collection', S.collection], ['Global', S.global]].forEach(([scope, o]) => Object.keys(o).forEach((k) => rows.push([k, o[k], scope])));
      const env = envById(W.activeEnv);
      const secretKeys = new Set([].concat(env ? env.vars : [], W.globals).filter((v) => v.secret).map((v) => v.key));
      modal('Variables in use', rows.length ? h('table', { class: 'at-table' }, h('tr', null, h('th', null, 'Name'), h('th', null, 'Value'), h('th', null, 'From')),
        rows.map(([k, v, s]) => h('tr', null, h('td', null, k), h('td', null, secretKeys.has(k) ? '••••••' : v), h('td', null, s))))
        : h('p', { class: 'at-note' }, 'No variables yet. Add them in an environment, a collection or Globals, then use them as {{name}} anywhere in a request.'),
      [['Edit environments', (c) => { c(); W.side = 'envs'; drawSide(); if (getComputedStyle(side).position === 'absolute') openDrawer(true); }]]);
    }

    /* ---------------- sidebar ---------------- */
    function drawSide() {
      PW.clear(sideTabs);
      [['collections', 'Collections', 'folder'], ['history', 'History', 'history'], ['envs', 'Variables', 'braces']].forEach(([id, label, icon]) => {
        sideTabs.appendChild(h('button', { type: 'button', role: 'tab', class: W.side === id ? 'on' : '', 'aria-selected': String(W.side === id), onClick: () => { W.side = id; persist(); drawSide(); } }, I(icon, 16), label));
      });
      PW.clear(sideTools); PW.clear(list);
      if (W.side === 'collections') drawCollections();
      else if (W.side === 'history') drawHistory();
      else drawEnvs();
    }
    function drawCollections() {
      const s = input(filterText, (v) => { filterText = v; drawTree(); }, 'Filter requests'); s.type = 'search';
      sideTools.append(s, iconBtn('plus', 'New collection', async () => { const n = await promptText('New collection', 'My collection'); if (!n) return; const c = K.newCollection(n); W.collections.push(c); W.open[c.id] = true; persist(); drawSide(); }));
      drawTree();
    }
    function matches(it) { if (!filterText) return true; const q = filterText.toLowerCase(); return (it.name + ' ' + (it.url || '') + ' ' + (it.method || '')).toLowerCase().includes(q) || (it.items || []).some(matches); }
    function drawTree() {
      PW.clear(list);
      if (!W.collections.length) {
        list.appendChild(h('div', { class: 'at-empty' }, h('p', null, 'No collections yet. Save a request, import a file, or start with a sample.'),
          h('div', { class: 'at-row', style: { justifyContent: 'center' } }, button('Add sample', 'sparkles', addSample), button('Import', 'upload', () => openImport()))));
        return;
      }
      const at = active();
      const node = (it, col, depth) => {
        if (!matches(it)) return null;
        if (it.type === 'request') {
          const on = at && at.ref && at.ref.id === it.id;
          return h('div', { class: 'at-node' + (on ? ' on' : ''), role: 'button', tabindex: '0', title: it.url, onClick: () => openSaved(col, it), onKeydown: (e) => { if (e.key === 'Enter') openSaved(col, it); } },
            h('span', { class: 'mth ' + it.method }, it.method.slice(0, 6)), h('span', { class: 'nm' }, it.name),
            h('button', { type: 'button', class: 'more', 'aria-label': 'Actions for ' + it.name, onClick: (e) => { e.stopPropagation(); requestMenu(e.currentTarget, col, it); } }, I('chevrons-up-down', 14)));
        }
        const open = !!W.open[it.id] || !!filterText;
        const head = h('div', { class: 'at-node' + (open ? ' open' : ''), role: 'button', tabindex: '0', 'aria-expanded': String(open), onClick: () => { W.open[it.id] = !W.open[it.id]; persist(); drawTree(); }, onKeydown: (e) => { if (e.key === 'Enter') { W.open[it.id] = !W.open[it.id]; drawTree(); } } },
          h('span', { class: 'chev' }, I('chevron-right', 14)), I(it.type === 'collection' ? 'boxes' : 'folder', 15), h('span', { class: 'nm', style: { fontWeight: it.type === 'collection' ? 650 : 500 } }, it.name),
          h('button', { type: 'button', class: 'more', 'aria-label': 'Actions for ' + it.name, onClick: (e) => { e.stopPropagation(); containerMenu(e.currentTarget, col, it); } }, I('chevrons-up-down', 14)));
        const kids = open ? h('div', { class: 'at-kids' }, (it.items || []).map((x) => node(x, col, depth + 1)), (it.items || []).length ? null : h('div', { class: 'at-empty', style: { padding: '6px', textAlign: 'left' } }, 'Empty')) : null;
        return h('div', null, head, kids);
      };
      W.collections.forEach((c) => { const n = node(c, c, 0); if (n) list.appendChild(n); });
    }
    function parentOf(col, id) { if (col.items.some((x) => x.id === id)) return col; let p = null; K.walk(col.items, (it) => { if (it.items && it.items.some((x) => x.id === id)) p = it; }); return p; }
    function containerMenu(anchor, col, it) {
      const isCol = it.type === 'collection';
      menu(anchor, [
        ['Add request', 'plus', () => { const r = K.newRequest(); it.items.push(r); W.open[it.id] = true; persist(); drawTree(); openSaved(col, r); }],
        ['Add folder', 'folder', async () => { const n = await promptText('New folder', 'New folder'); if (!n) return; const f = K.newFolder(n); it.items.push(f); W.open[it.id] = true; persist(); drawTree(); }],
        ['Run', 'play', () => openRunner(col.id, isCol ? '' : it.id)],
        ['Settings', 'sliders-horizontal', () => openContainerSettings(col, it)],
        '-',
        ['Rename', 'pencil', async () => { const n = await promptText('Rename', it.name); if (!n) return; it.name = n; persist(); drawTree(); }],
        ['Duplicate', 'copy', () => { const copy = renew(K.clone(it)); copy.name += ' copy'; if (isCol) W.collections.push(copy); else parentOf(col, it.id).items.push(copy); persist(); drawTree(); }],
        isCol ? ['Export', 'download', () => download(JSON.stringify(K.exportCollection(col), null, 2), safeName(col.name) + '.collection.json')] : null,
        !isCol ? ['Move to…', 'move', () => openMove(col, it)] : null,
        '-',
        ['Delete', 'trash-2', async () => {
          const n = []; K.walk(it.items, (x) => { if (x.type === 'request') n.push(x); });
          if (await ask('Delete ' + it.name + '?', 'This removes the ' + (isCol ? 'collection' : 'folder') + ' and its ' + n.length + ' saved request' + (n.length === 1 ? '' : 's') + ' from this browser. Open tabs stay open as unsaved copies.', [['Cancel', false], ['Delete', true, 'btn btn-accent']]) !== true) return;
          if (isCol) W.collections = W.collections.filter((c) => c !== col); else { const p = parentOf(col, it.id); p.items = p.items.filter((x) => x !== it); }
          detachTabs(); persist(); drawSide(); drawTabs();
        }, true],
      ]);
    }
    function requestMenu(anchor, col, it) {
      menu(anchor, [
        ['Open in a new tab', 'plus', () => openSaved(col, it, true)],
        ['Rename', 'pencil', async () => { const n = await promptText('Rename request', it.name); if (!n) return; it.name = n; W.tabs.forEach((t) => { if (t.ref && t.ref.id === it.id) t.draft.name = n; }); persist(); drawTree(); drawTabs(); drawWork(); }],
        ['Duplicate', 'copy', () => { const p = parentOf(col, it.id); const c = renew(K.clone(it)); c.name += ' copy'; p.items.splice(p.items.indexOf(it) + 1, 0, c); persist(); drawTree(); }],
        ['Move to…', 'move', () => openMove(col, it)],
        ['Copy as cURL', 'square-terminal', () => { const p = K.prepare(it, scopeList(scopesFor({ ref: { colId: col.id, id: it.id } })), { parents: K.findPath(col, it.id).slice(0, -1) }); PW.copyText(K.code('curl', p)); PW.toast('Copied as cURL'); }],
        '-',
        ['Delete', 'trash-2', async () => {
          if (await ask('Delete ' + it.name + '?', 'This removes the saved request from this browser.', [['Cancel', false], ['Delete', true, 'btn btn-accent']]) !== true) return;
          const p = parentOf(col, it.id); p.items = p.items.filter((x) => x !== it); detachTabs(); persist(); drawTree(); drawTabs();
        }, true],
      ]);
    }
    function renew(x) { x.id = K.uid(); (x.items || []).forEach(renew); return x; }
    function detachTabs() { W.tabs.forEach((t) => { if (t.ref && !locate(t.ref)) { t.ref = null; t.dirty = true; } }); }
    function destinations() {
      const out = [];
      W.collections.forEach((c) => { out.push([c.id + '|' + c.id, c.name]); K.walk(c.items, (it, ps) => { if (it.type === 'folder') out.push([c.id + '|' + it.id, c.name + ' / ' + ps.map((p) => p.name).concat(it.name).join(' / ')]); }); });
      return out;
    }
    function containerFor(key) { const [cid, id] = key.split('|'); const c = colById(cid); if (!c) return null; if (cid === id) return { col: c, box: c }; const p = K.findPath(c, id); return p ? { col: c, box: p[p.length - 1] } : null; }
    function openMove(col, it) {
      const opts = destinations().filter(([k]) => { const d = containerFor(k); if (!d) return false; if (d.box === it) return false; let inside = false; if (it.items) K.walk(it.items, (x) => { if (x === d.box) inside = true; }); return !inside; });
      const s = select(opts, opts[0] ? opts[0][0] : '', () => {});
      modal('Move ' + it.name, field('Move to', s), [['Cancel', (c) => c()], ['Move', (c) => {
        const d = containerFor(s.value); if (!d) return c();
        const p = parentOf(col, it.id); p.items = p.items.filter((x) => x !== it); d.box.items.push(it); W.open[d.box.id] = true;
        W.tabs.forEach((t) => { if (t.ref && t.ref.id === it.id) t.ref.colId = d.col.id; K.walk(it.items || [], (x) => { if (t.ref && t.ref.id === x.id) t.ref.colId = d.col.id; }); });
        persist(); drawTree(); c();
      }, null, 'btn btn-primary']]);
    }

    function drawHistory() {
      const s = input(histFilter, (v) => { histFilter = v; drawHistList(); }, 'Filter history'); s.type = 'search';
      sideTools.append(s, iconBtn('trash-2', 'Clear history', clearHistory));
      drawHistList();
    }
    function drawHistList() {
      PW.clear(list);
      const q = histFilter.toLowerCase();
      const items = HIST.filter((x) => !q || (x.req.method + ' ' + x.req.url + ' ' + x.status).toLowerCase().includes(q));
      if (!items.length) { list.appendChild(h('div', { class: 'at-empty' }, HIST.length ? 'Nothing matches.' : 'Requests you send show up here.')); return; }
      let day = '';
      items.forEach((x) => {
        const d = new Date(x.ts), label = d.toDateString() === new Date().toDateString() ? 'Today' : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
        if (label !== day) { day = label; list.appendChild(h('div', { class: 'at-hist-day' }, label)); }
        list.appendChild(h('div', { class: 'at-node', role: 'button', tabindex: '0', title: x.req.url + '\n' + d.toLocaleTimeString(), onClick: () => openFromHistory(x), onKeydown: (e) => { if (e.key === 'Enter') openFromHistory(x); } },
          h('span', { class: 'mth ' + x.req.method }, x.req.method.slice(0, 6)), h('span', { class: 'nm' }, x.req.url.replace(/^https?:\/\//, '') || '(no address)'),
          h('span', { class: 'at-st ' + (x.status >= 200 && x.status < 400 ? 'ok' : 'bad') }, x.status || 'ERR')));
      });
    }
    async function clearHistory() {
      if (!HIST.length) return;
      if (await ask('Clear history?', 'This removes all ' + HIST.length + ' requests from the history in this browser.', [['Cancel', false], ['Clear', true, 'btn btn-accent']]) !== true) return;
      HIST = []; persist(); drawSide();
    }

    function drawEnvs() {
      sideTools.append(button('New environment', 'plus', async () => { const n = await promptText('New environment', 'Development'); if (!n) return; const e = K.newEnvironment(n); W.environments.push(e); if (!W.activeEnv) W.activeEnv = e.id; persist(); drawEnvSel(); drawSide(); openEnv(e); }, 'btn btn-soft btn-sm btn-block'));
      const g = h('div', { class: 'at-node', role: 'button', tabindex: '0', onClick: () => openEnv(null) }, I('globe', 15), h('span', { class: 'nm' }, 'Globals'), h('span', { class: 'at-st' }, String(W.globals.length)));
      list.appendChild(g);
      list.appendChild(h('div', { class: 'at-hist-day' }, 'Environments'));
      if (!W.environments.length) list.appendChild(h('div', { class: 'at-empty' }, 'An environment is a set of variables, such as a base address and a token, that you can switch between.'));
      W.environments.forEach((e) => {
        const radio = h('input', { type: 'radio', name: 'at-env', checked: e.id === W.activeEnv, 'aria-label': 'Use ' + e.name, onClick: (ev) => ev.stopPropagation() });
        radio.addEventListener('change', () => { W.activeEnv = e.id; persist(); drawEnvSel(); refreshResolved(); });
        list.appendChild(h('div', { class: 'at-node' + (e.id === W.activeEnv ? ' on' : ''), role: 'button', tabindex: '0', onClick: () => openEnv(e) }, radio, h('span', { class: 'nm' }, e.name), h('span', { class: 'at-st' }, String(e.vars.length)),
          h('button', { type: 'button', class: 'more', 'aria-label': 'Actions for ' + e.name, onClick: (ev) => { ev.stopPropagation(); menu(ev.currentTarget, [
            ['Edit', 'pencil', () => openEnv(e)],
            ['Duplicate', 'copy', () => { const c = K.clone(e); c.id = K.uid(); c.name += ' copy'; W.environments.push(c); persist(); drawEnvSel(); drawSide(); }],
            ['Export', 'download', () => download(JSON.stringify(K.exportEnvironment(e), null, 2), safeName(e.name) + '.environment.json')],
            '-',
            ['Delete', 'trash-2', async () => { if (await ask('Delete ' + e.name + '?', 'Its variables are removed from this browser.', [['Cancel', false], ['Delete', true, 'btn btn-accent']]) !== true) return; W.environments = W.environments.filter((x) => x !== e); persist(); drawEnvSel(); drawSide(); }, true],
          ]); } }, I('chevrons-up-down', 14))));
      });
    }
    function varTable(vars, onChange) {
      return kvTable(vars, onChange, { secret: true, keyPh: 'Variable', valPh: 'Value' });
    }
    function openEnv(e) {
      const isG = !e;
      const vars = K.clone(isG ? W.globals : e.vars);
      const name = isG ? null : input(e.name, () => {}, 'Name');
      const body = h('div', null,
        name ? field('Name', name) : h('p', { class: 'at-note' }, 'Globals are available in every request, whichever environment is picked.'),
        h('div', { style: { height: '10px' } }),
        varTable(vars, () => {}),
        h('p', { class: 'at-note' }, 'Use a variable as {{name}} in the address, headers, body or auth. Tick the lock to hide a value on screen. Values stay in this browser only.'));
      modal(isG ? 'Globals' : 'Environment', body, [
        isG ? null : ['Export', () => download(JSON.stringify(K.exportEnvironment(Object.assign({}, e, { vars: vars.filter((v) => v.key) })), null, 2), safeName(e.name) + '.environment.json'), 'download'],
        ['Cancel', (c) => c()],
        ['Save', (c) => { const clean = vars.filter((v) => v.key.trim()); if (isG) W.globals = clean; else { e.vars = clean; e.name = name.value.trim() || e.name; } persist(); drawEnvSel(); drawSide(); refreshResolved(); c(); }, null, 'btn btn-primary'],
      ].filter(Boolean), { wide: true });
    }

    /* ---------------- key-value table ---------------- */
    function kvTable(rows, onChange, opts) {
      opts = opts || {};
      const wrap = h('div', { class: 'at-kv' + (opts.desc ? ' desc' : '') });
      const dl = opts.suggest ? h('datalist', { id: 'at-dl-' + K.uid() }, opts.suggest.map((s) => h('option', { value: s }))) : null;
      if (dl) wrap.appendChild(dl);
      wrap.appendChild(h('div', { class: 'at-kv-row at-kv-head' }, h('span'), h('span', null, opts.keyLabel || 'Key'), h('span', null, opts.valLabel || 'Value'), opts.desc ? h('span', { class: 'd' }, 'Note') : null, h('span')));
      const rowEl = (r) => {
        const ghost = !r;
        const data = r || K.row('', '', opts.files ? { type: 'text', fileName: '', id: K.uid() } : opts.secret ? { secret: false } : null);
        const chk = h('input', { type: 'checkbox', checked: data.enabled !== false, 'aria-label': 'Use this row' });
        const key = h('input', { class: 'input', value: data.key, placeholder: opts.keyPh || 'Key', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', list: dl ? dl.id : null, 'aria-label': opts.keyLabel || 'Key' });
        let val;
        const line = h('div', { class: 'at-kv-row' + (ghost ? ' ghost' : '') + (data.enabled === false ? ' off' : '') });
        const make = () => { if (line.classList.contains('ghost')) { line.classList.remove('ghost'); rows.push(data); wrap.appendChild(rowEl(null)); } };
        const drawVal = () => {
          if (opts.files && data.type === 'file') {
            const f = opts.files.rows[data.id];
            return h('div', { class: 'at-file' }, button(f ? 'Change' : 'Choose file', 'paperclip', async () => { const file = await pickFile(); if (!file) return; make(); opts.files.rows[data.id] = file; data.fileName = file.name; const nv = drawVal(); val.replaceWith(nv); val = nv; onChange(); }),
              h('span', { class: 'fn' }, f ? f.name : data.fileName ? data.fileName + ' (choose again)' : 'No file'));
          }
          const v = h('input', { class: 'input', value: data.value, placeholder: opts.valPh || 'Value', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', type: opts.secret && data.secret ? 'password' : 'text', 'aria-label': opts.valLabel || 'Value' });
          v.addEventListener('input', () => { make(); data.value = v.value; onChange(); });
          return v;
        };
        val = drawVal();
        chk.addEventListener('change', () => { data.enabled = chk.checked; line.classList.toggle('off', !chk.checked); onChange(); });
        key.addEventListener('input', () => { make(); data.key = key.value; warnCell(); onChange(); });
        const del = h('button', { type: 'button', class: 'del', 'aria-label': 'Remove row', title: 'Remove', onClick: () => { const i = rows.indexOf(data); if (i >= 0) rows.splice(i, 1); line.remove(); onChange(); } }, I('trash-2', 15));
        const extra = [];
        if (opts.files) {
          const ty = h('select', { class: 'input select', 'aria-label': 'Field type', style: { padding: '5px 26px 5px 6px', fontSize: '12px' } }, h('option', { value: 'text' }, 'Text'), h('option', { value: 'file' }, 'File'));
          ty.value = data.type || 'text';
          ty.addEventListener('change', () => { make(); data.type = ty.value; const nv = drawVal(); val.replaceWith(nv); val = nv; onChange(); });
          extra.push(ty);
        }
        if (opts.secret) {
          const lk = h('button', { type: 'button', class: 'del', title: 'Hide the value on screen', 'aria-pressed': String(!!data.secret), onClick: () => { make(); data.secret = !data.secret; lk.setAttribute('aria-pressed', String(data.secret)); PW.clear(lk).appendChild(I(data.secret ? 'lock' : 'lock-open', 15)); if (val.tagName === 'INPUT') val.type = data.secret ? 'password' : 'text'; onChange(); } }, I(data.secret ? 'lock' : 'lock-open', 15));
          extra.push(lk);
        }
        const keyCell = h('div', { style: { display: 'flex', gap: '4px', alignItems: 'center' } }, key);
        const warnCell = () => { const bad = opts.headerWarn && K.FORBIDDEN.test(key.value.trim()); key.title = bad ? 'Browsers do not let a page set this header, so it will not be sent.' : ''; key.classList.toggle('warn', !!bad); };
        warnCell();
        const valCell = h('div', { style: { display: 'flex', gap: '4px', alignItems: 'center' } }, extra.length && opts.files ? extra[0] : null, val, opts.secret ? extra[0] : null);
        line.append(chk, keyCell, valCell);
        if (opts.desc) { const d = h('input', { class: 'input d', value: data.desc || '', placeholder: 'Note', 'aria-label': 'Note' }); d.addEventListener('input', () => { make(); data.desc = d.value; onChange(); }); line.appendChild(d); }
        line.appendChild(del);
        // keep the value element reference live for replaceWith above
        Object.defineProperty(line, '_val', { get: () => val });
        return line;
      };
      rows.forEach((r) => wrap.appendChild(rowEl(r)));
      wrap.appendChild(rowEl(null));
      if (opts.bulk) {
        const bulkBtn = button('Bulk edit', 'text', () => {
          const t = codeArea(rows.map((r) => (r.enabled === false ? '// ' : '') + r.key + ': ' + r.value).join('\n'), () => {}, { rows: 12 });
          modal('Bulk edit', h('div', null, h('p', { class: 'at-note' }, 'One per line as key: value. Start a line with // to turn it off.'), t), [['Cancel', (c) => c()], ['Apply', (c) => {
            rows.length = 0;
            t.value.split('\n').forEach((l) => { if (!l.trim()) return; const off = /^\s*\/\//.test(l); l = l.replace(/^\s*\/\/\s*/, ''); const i = l.indexOf(':'); rows.push(K.row(i < 0 ? l.trim() : l.slice(0, i).trim(), i < 0 ? '' : l.slice(i + 1).trim(), { enabled: !off })); });
            onChange(); c(); if (opts.onBulk) opts.onBulk();
          }, null, 'btn btn-primary']]);
        }, 'btn btn-ghost btn-sm');
        return h('div', null, wrap, h('div', { class: 'at-row', style: { marginTop: '6px', marginBottom: 0 } }, bulkBtn));
      }
      return wrap;
    }

    /* ---------------- tabs ---------------- */
    function newTab(req, ref) {
      const t = { id: K.uid(), draft: K.fixRequest(req ? K.clone(req) : K.newRequest()), ref: ref || null, dirty: !ref && !!req, view: { req: 'params', res: 'body', body: 'pretty' } };
      W.tabs.push(t); W.activeTab = t.id; persist(); drawTabs(); drawWork(); drawSide();
      app.classList.remove('drawer');
      setTimeout(() => { const u = el('.at-url .url', work); if (u && !req) u.focus(); }, 30);
      return t;
    }
    function openSaved(col, it, forceNew) {
      const open = !forceNew && W.tabs.find((t) => t.ref && t.ref.id === it.id);
      if (open) { W.activeTab = open.id; persist(); drawTabs(); drawWork(); drawTree(); app.classList.remove('drawer'); return; }
      // reuse an empty untouched tab
      const cur = active();
      if (!forceNew && cur && !cur.ref && !cur.dirty && !cur.draft.url && !memOf(cur).res) { cur.draft = K.fixRequest(K.clone(it)); cur.ref = { colId: col.id, id: it.id }; persist(); drawTabs(); drawWork(); drawTree(); app.classList.remove('drawer'); return; }
      newTab(it, { colId: col.id, id: it.id });
    }
    function openFromHistory(x) {
      const t = newTab(x.req, null); t.dirty = false;
      if (x.res) memOf(t).res = Object.assign({}, x.res, { bytes: PW.apiKit.utf8(x.res.text || ''), fromHistory: true });
      drawTabs(); drawWork();
    }
    async function closeTab(t) {
      if (t.dirty && (t.ref || t.draft.url)) {
        const a = await ask('Save changes to ' + t.draft.name + '?', 'This tab has changes that are not saved in a collection.', [['Cancel', null], ["Don't save", 'drop'], ['Save', 'save', 'btn btn-primary']]);
        if (!a) return;
        if (a === 'save') { const ok = await saveTab(t); if (!ok) return; }
      }
      const i = W.tabs.indexOf(t); W.tabs.splice(i, 1); delete mem[t.id];
      if (W.activeTab === t.id) W.activeTab = W.tabs.length ? W.tabs[Math.max(0, i - 1)].id : '';
      persist(); drawTabs(); drawWork(); drawTree();
    }
    function drawTabs() {
      PW.clear(tabsEl);
      W.tabs.forEach((t) => {
        const on = t.id === W.activeTab;
        const tab = h('div', { class: 'at-tab' + (on ? ' on' : ''), role: 'tab', tabindex: '0', 'aria-selected': String(on), title: t.draft.url || t.draft.name,
          onClick: () => { W.activeTab = t.id; persist(); drawTabs(); drawWork(); drawTree(); }, onKeydown: (e) => { if (e.key === 'Enter') { W.activeTab = t.id; drawTabs(); drawWork(); } },
          onAuxclick: (e) => { if (e.button === 1) closeTab(t); } },
        h('span', { class: 'mth ' + t.draft.method }, t.draft.method.slice(0, 6)), h('span', { class: 'nm' }, t.draft.name),
        t.dirty ? h('span', { class: 'dot', title: 'Not saved' }) : null,
        h('button', { type: 'button', class: 'x', 'aria-label': 'Close ' + t.draft.name, onClick: (e) => { e.stopPropagation(); closeTab(t); } }, I('x', 13)));
        tabsEl.appendChild(tab);
        if (on) setTimeout(() => tab.scrollIntoView && tab.scrollIntoView({ block: 'nearest', inline: 'nearest' }), 0);
      });
      tabsEl.appendChild(h('button', { type: 'button', class: 'at-newtab', 'aria-label': 'New request', title: 'New request', onClick: () => newTab() }, I('plus', 16)));
    }
    function touch(t, redrawTabs) { if (!t.dirty) { t.dirty = true; redrawTabs = true; } persist(); if (redrawTabs) drawTabs(); }

    /* ---------------- request editor ---------------- */
    let resolvedEl = null, resEl = null;
    function drawWork() {
      PW.clear(work); resolvedEl = null; resEl = null;
      const t = active();
      if (!t) { work.appendChild(startScreen()); return; }
      const r = t.draft, m = memOf(t);
      const method = h('input', { class: 'input method', value: r.method, list: 'at-methods', 'aria-label': 'Method', spellcheck: 'false', autocapitalize: 'characters' });
      const methods = h('datalist', { id: 'at-methods' }, K.METHODS.map((x) => h('option', { value: x })));
      method.addEventListener('input', () => { r.method = method.value.toUpperCase().replace(/[^A-Z]/g, '') || 'GET'; method.className = 'input method mth ' + r.method; touch(t, true); });
      method.addEventListener('focus', () => method.select());
      method.className = 'input method mth ' + r.method;
      const url = h('input', { class: 'input url', value: r.url, placeholder: 'https://api.example.com/items or {{baseUrl}}/items', 'aria-label': 'Request address', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', inputmode: 'url' });
      url.addEventListener('input', () => {
        r.url = url.value;
        const sp = K.splitUrl(r.url);
        const off = r.params.filter((p) => p.enabled === false);
        r.params = sp.params.map((p) => { const old = r.params.find((o) => o.key === p.key && o.enabled !== false); return Object.assign(p, old ? { desc: old.desc } : {}); }).concat(off);
        if (t.view.req === 'params') drawReqPane(); refreshResolved(); touch(t);
      });
      url.addEventListener('paste', (e) => {
        const text = (e.clipboardData || window.clipboardData).getData('text');
        if (/^\s*curl(\.exe)?\s/i.test(text)) {
          e.preventDefault();
          try { const nr = K.parseCurl(text); Object.assign(r, nr, { id: r.id, name: r.name === 'New request' ? nr.name : r.name }); touch(t, true); drawWork(); PW.toast('Filled in from the cURL command'); }
          catch (err) { PW.toast(err.message, 'error'); }
        }
      });
      url.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(t); });
      const sendBtn = m.running ? button('Cancel', 'x', () => { m.running.abort(); }, 'btn btn-soft') : button('Send', 'arrow-right', () => send(t), 'btn btn-accent');
      sendBtn.title = 'Send (Ctrl or Cmd + Enter)';
      const name = h('input', { value: r.name, 'aria-label': 'Request name', spellcheck: 'false' });
      name.addEventListener('input', () => { r.name = name.value || 'Untitled'; touch(t, true); });
      const loc = locate(t.ref);
      const crumbs = loc ? [loc.col].concat(loc.parents.slice(1)).map((x) => x.name).join(' / ') : 'Not saved';
      work.append(
        methods,
        h('div', { class: 'at-name' }, I(loc ? 'folder' : 'file', 15), h('span', null, crumbs), h('span', null, '/'), name),
        h('div', { class: 'at-url' }, method, url, sendBtn,
          button('Save', 'download', () => saveTab(t), 'btn btn-soft', 'Save (Ctrl or Cmd + S)'),
          h('button', { type: 'button', class: 'at-iconbtn', 'aria-label': 'More actions', title: 'More actions', onClick: (e) => menu(e.currentTarget, [
            ['Code snippet', 'code-xml', () => openCode(t)],
            ['Copy as cURL', 'square-terminal', () => { PW.copyText(K.code('curl', prepareFor(t))); PW.toast('Copied as cURL'); }],
            ['Save as…', 'copy-plus', () => saveTab(t, true)],
            ['Duplicate tab', 'copy', () => { const c = newTab(t.draft, null); c.draft.id = K.uid(); c.draft.name = t.draft.name + ' copy'; c.dirty = true; drawTabs(); drawWork(); }],
            ['Paste cURL…', 'clipboard-paste', () => openImport('curl')],
          ]) }, I('chevrons-up-down', 16))),
      );
      resolvedEl = h('div', { class: 'at-resolved', 'aria-live': 'polite' });
      work.appendChild(resolvedEl); refreshResolved();
      const reqPane = h('div', { class: 'at-pane at-req' });
      resEl = h('div', { class: 'at-pane at-res' });
      work.appendChild(h('div', { class: 'at-split' }, reqPane, resEl));
      drawReqPane(); drawRes();

      function drawReqPane() {
        PW.clear(reqPane);
        const cnt = (l) => l.filter((x) => x.enabled !== false && x.key).length;
        const tabs = [['params', 'Params', cnt(r.params)], ['auth', 'Auth', r.auth.type !== 'inherit' && r.auth.type !== 'none' ? '•' : ''], ['headers', 'Headers', cnt(r.headers)], ['body', 'Body', r.body.mode !== 'none' ? '•' : ''],
          ['scripts', 'Scripts', (r.scripts.pre || r.scripts.test) ? '•' : ''], ['settings', 'Settings', ''], ['docs', 'Notes', r.desc ? '•' : '']];
        if (!t.view.req) t.view.req = 'params';
        const sub = h('div', { class: 'at-sub', role: 'tablist' }, tabs.map(([id, label, n]) => h('button', { type: 'button', role: 'tab', class: t.view.req === id ? 'on' : '', 'aria-selected': String(t.view.req === id), onClick: () => { t.view.req = id; persist(); drawReqPane(); } }, label, n ? h('sup', null, String(n)) : null)));
        reqPane.appendChild(sub);
        const v = t.view.req;
        if (v === 'params') {
          reqPane.appendChild(kvTable(r.params, () => { const sp = K.splitUrl(r.url); r.url = K.joinUrl(sp.base, r.params, sp.hash); url.value = r.url; refreshResolved(); touch(t); }, { desc: true, keyLabel: 'Query parameter', bulk: true, onBulk: () => { const sp = K.splitUrl(r.url); r.url = K.joinUrl(sp.base, r.params, sp.hash); url.value = r.url; drawReqPane(); } }));
          reqPane.appendChild(h('p', { class: 'at-note' }, 'Parameters stay in step with the address. Untick one to leave it out without deleting it.'));
        } else if (v === 'headers') {
          reqPane.appendChild(kvTable(r.headers, () => touch(t), { desc: true, suggest: K.COMMON_HEADERS, headerWarn: true, keyLabel: 'Header', bulk: true, onBulk: drawReqPane }));
          const p = prepareFor(t);
          const auto = p.headers.filter(([k]) => !r.headers.some((x) => x.enabled !== false && x.key.toLowerCase() === k.toLowerCase()));
          if (auto.length) reqPane.appendChild(h('p', { class: 'at-note' }, 'Also sent, from the body type and auth: ' + auto.map(([k]) => k).join(', ') + '.'));
          reqPane.appendChild(h('p', { class: 'at-note' }, 'Browsers add some headers themselves, such as User-Agent, Cookie, Host and Origin, and will not let a page change them. Those are marked in amber.'));
        } else if (v === 'auth') drawAuth(reqPane, r.auth, () => { touch(t); refreshResolved(); }, { parents: loc ? loc.parents : [], canInherit: true, redraw: drawReqPane });
        else if (v === 'body') drawBody(reqPane);
        else if (v === 'scripts') drawScripts(reqPane, r.scripts, () => touch(t));
        else if (v === 'settings') {
          const s = r.settings;
          reqPane.append(
            h('div', { class: 'at-grid2' },
              field('Timeout', h('div', { class: 'input-unit' }, input(s.timeout ? String(s.timeout) : '', (x) => { s.timeout = Math.max(0, parseInt(x, 10) || 0); touch(t); }, 'No limit', 'number'), h('span', { style: { padding: '0 10px', color: 'var(--muted)', fontSize: '13px' } }, 'ms'))),
              field('Redirects', select([['follow', 'Follow them'], ['manual', 'Do not follow'], ['error', 'Treat as an error']], s.redirect, (x) => { s.redirect = x; touch(t); })),
              field('Cookies and saved sign-ins', select([['omit', 'Do not send'], ['same-origin', 'Only to this site'], ['include', 'Send them']], s.credentials, (x) => { s.credentials = x; touch(t); }), 'Sends the cookies your browser already holds for that site. The API must allow it.')),
            h('p', { class: 'at-note' }, 'With "Do not follow", the browser hides where a redirect goes, so you will see status 0. Browsers never send a body with GET or HEAD.'));
        } else if (v === 'docs') {
          reqPane.append(codeArea(r.desc, (x) => { r.desc = x; touch(t); }, { rows: 8, placeholder: 'Notes about this request, for you or anyone you share the collection with.' }));
        }
      }
      function drawBody(pane) {
        const b = r.body;
        const modes = [['none', 'None'], ['raw', 'Raw'], ['urlencoded', 'URL-encoded form'], ['formdata', 'Multipart form'], ['binary', 'File'], ['graphql', 'GraphQL']];
        pane.appendChild(h('div', { class: 'at-row' }, radios('at-bm-' + t.id, modes, b.mode === 'json' ? 'raw' : b.mode, (x) => { b.mode = x; touch(t, false); drawReqPane(); })));
        if (/^(GET|HEAD)$/.test(r.method) && b.mode !== 'none') pane.appendChild(h('p', { class: 'at-note warn' }, 'Browsers do not send a body with ' + r.method + '. Change the method to POST, PUT or PATCH to send it.'));
        if (b.mode === 'none') pane.appendChild(h('p', { class: 'at-note' }, 'This request has no body.'));
        else if (b.mode === 'raw' || b.mode === 'json') {
          if (b.mode === 'json') { b.mode = 'raw'; b.lang = 'json'; }
          const state = h('span', { class: 'at-note', style: { margin: 0 } });
          const check = () => { if (b.lang !== 'json' || !b.raw.trim()) { state.textContent = ''; return; } try { JSON.parse(K.resolve(b.raw, [{}], null).replace(/\{\{[^{}]+\}\}/g, '0')); state.textContent = 'Valid JSON'; state.style.color = 'var(--pine)'; } catch (e) { state.textContent = 'Not valid JSON yet'; state.style.color = 'var(--ochre-ink)'; } };
          const area = codeArea(b.raw, (x) => { b.raw = x; check(); touch(t); }, { rows: 14, min: '220px', placeholder: b.lang === 'json' ? '{\n  "name": "PocketNimbus"\n}' : '' });
          pane.append(h('div', { class: 'at-row' }, select([['json', 'JSON'], ['text', 'Text'], ['xml', 'XML'], ['html', 'HTML'], ['javascript', 'JavaScript']], b.lang, (x) => { b.lang = x; check(); touch(t); }), state, h('span', { class: 'grow' }),
            button('Beautify', 'wand-sparkles', () => {
              if (b.lang === 'json') { try { b.raw = JSON.stringify(JSON.parse(b.raw), null, 2); area.value = b.raw; touch(t); } catch (e) { PW.toast('Fix the JSON first: ' + e.message, 'error'); } }
              else if (b.lang === 'xml' || b.lang === 'html') { b.raw = prettyXml(b.raw.trim()); area.value = b.raw; touch(t); }
            }, 'btn btn-ghost btn-sm')), area);
          check();
        } else if (b.mode === 'urlencoded') pane.appendChild(kvTable(b.urlencoded, () => touch(t), { bulk: true, onBulk: drawReqPane }));
        else if (b.mode === 'formdata') { pane.appendChild(kvTable(b.formdata, () => touch(t), { files: m.files })); pane.appendChild(h('p', { class: 'at-note' }, 'Chosen files stay in memory for this visit only. After a reload, pick them again.')); }
        else if (b.mode === 'binary') {
          const f = m.files.body;
          pane.appendChild(h('div', { class: 'at-file' }, button(f ? 'Change file' : 'Choose file', 'paperclip', async () => { const file = await pickFile(); if (!file) return; m.files.body = file; b.fileName = file.name; touch(t); drawReqPane(); }),
            h('span', { class: 'fn' }, f ? f.name + ' · ' + PW.formatBytes(f.size) : b.fileName ? b.fileName + ' (choose it again)' : 'No file chosen')));
          pane.appendChild(h('p', { class: 'at-note' }, 'The file is sent as the whole body. Add a Content-Type header if the API needs one.'));
        } else if (b.mode === 'graphql') {
          pane.append(field('Query', codeArea(b.graphql.query, (x) => { b.graphql.query = x; touch(t); }, { rows: 10, placeholder: 'query {\n  viewer { id name }\n}' })),
            h('div', { style: { height: '10px' } }), field('Variables (JSON)', codeArea(b.graphql.variables, (x) => { b.graphql.variables = x; touch(t); }, { rows: 5, placeholder: '{ "id": 1 }' })));
        }
      }
    }
    function prepareFor(t, extra, keepVars) {
      const loc = locate(t.ref);
      const S = scopesFor(t, extra);
      return K.prepare(t.draft, keepVars ? [] : scopeList(S), { parents: loc ? loc.parents : [] });
    }
    function refreshResolved() {
      const t = active(); if (!t || !resolvedEl) return;
      PW.clear(resolvedEl);
      if (!t.draft.url) return;
      let p; try { p = prepareFor(t); } catch (e) { return; }
      if (p.url !== K.withScheme(t.draft.url) || p.missing.length) resolvedEl.append(h('span', null, p.url));
      if (p.missing.length) resolvedEl.append(' ', h('span', { class: 'miss' }, 'Not set: ' + p.missing.map((x) => '{{' + x + '}}').join(', ')));
    }

    /* ---------------- auth editor (requests, folders, collections) ---------------- */
    function drawAuth(pane, a, changed, o) {
      const types = K.AUTH_TYPES.filter(([v]) => o.canInherit || v !== 'inherit');
      pane.appendChild(h('div', { class: 'at-row' }, h('span', { class: 'field-label' }, 'Type'), select(types, a.type || 'inherit', (x) => { Object.keys(a).forEach((k) => delete a[k]); a.type = x; changed(); o.redraw(); })));
      const f = (label, key, ph, type, hint) => field(label, input(a[key] || '', (x) => { a[key] = x; changed(); }, ph, type), hint);
      if (a.type === 'inherit') {
        const ea = K.effectiveAuth({ auth: a }, o.parents);
        pane.appendChild(h('p', { class: 'at-note' }, ea.from ? 'Uses ' + (K.AUTH_TYPES.find((x) => x[0] === ea.auth.type) || [0, ea.auth.type])[1] + ' from "' + ea.from.name + '".' : 'Nothing above this sets auth, so no auth is sent. Save the request in a collection with auth to share it.'));
      } else if (a.type === 'none') pane.appendChild(h('p', { class: 'at-note' }, 'No Authorization header is added.'));
      else if (a.type === 'bearer') pane.append(f('Token', 'token', 'Paste a token or use {{token}}'), h('p', { class: 'at-note' }, 'Sent as Authorization: Bearer <token>.'));
      else if (a.type === 'basic') pane.append(h('div', { class: 'at-grid2' }, f('Username', 'username', ''), f('Password', 'password', '', 'password')));
      else if (a.type === 'apikey') pane.append(h('div', { class: 'at-grid2' }, f('Key name', 'key', 'X-API-Key'), f('Value', 'value', '{{apiKey}}')), h('div', { style: { height: '8px' } }), field('Add to', select([['header', 'Header'], ['query', 'Query parameters']], a.in || 'header', (x) => { a.in = x; changed(); })));
      else if (a.type === 'awsv4') pane.append(h('div', { class: 'at-grid2' }, f('Access key', 'accessKey', ''), f('Secret key', 'secretKey', '', 'password'), f('Region', 'region', 'us-east-1'), f('Service', 'service', 'execute-api'), f('Session token', 'sessionToken', 'Optional')),
        h('p', { class: 'at-note' }, 'Signed with Signature Version 4 on this device when you send. Multipart bodies are signed as an unsigned payload.'));
      else if (a.type === 'oauth2') {
        pane.append(h('div', { class: 'at-grid2' }, f('Access token', 'accessToken', 'Paste one or get one below'), f('Header prefix', 'prefix', 'Bearer')),
          h('div', { style: { height: '8px' } }), field('Add token to', select([['header', 'Authorization header'], ['query', 'Query parameters']], a.addTo || 'header', (x) => { a.addTo = x; changed(); })),
          h('h4', { style: { margin: '16px 0 8px', fontSize: '14px' } }, 'Get a new token'),
          field('Grant type', select([['client_credentials', 'Client credentials'], ['password', 'Password']], a.grant || 'client_credentials', (x) => { a.grant = x; changed(); o.redraw(); })),
          h('div', { style: { height: '8px' } }),
          h('div', { class: 'at-grid2' }, f('Token address', 'tokenUrl', 'https://auth.example.com/oauth/token'), f('Client ID', 'clientId', ''), f('Client secret', 'clientSecret', '', 'password'), f('Scope', 'scope', 'Optional'), f('Audience', 'audience', 'Optional'),
            a.grant === 'password' ? f('Username', 'username', '') : null, a.grant === 'password' ? f('Password', 'password', '', 'password') : null,
            field('Send client details', select([['header', 'As Basic auth header'], ['body', 'In the request body']], a.clientAuth || 'header', (x) => { a.clientAuth = x; changed(); }))),
          h('div', { class: 'at-row', style: { marginTop: '10px' } }, button('Get token', 'key-round', async (e) => {
            const b = e.currentTarget; b.disabled = true;
            try { const t = active(); const R = (s) => K.resolve(s, scopeList(scopesFor(t)), null); const j = await K.fetchToken(a, R); a.accessToken = j.access_token; if (j.token_type && !a.prefix) a.prefix = j.token_type; changed(); o.redraw(); PW.toast('Got a new token' + (j.expires_in ? ', valid for ' + Math.round(j.expires_in / 60) + ' minutes' : '')); }
            catch (err) { PW.toast('No token: ' + (err.message === 'Failed to fetch' ? 'the token server did not allow this browser to call it.' : err.message), 'error'); }
            b.disabled = false;
          }, 'btn btn-primary btn-sm')),
          h('p', { class: 'at-note' }, 'Sign-in flows that open the provider\'s own page (authorization code) need a redirect back to this site, so paste a token from those instead.'));
      }
    }

    /* ---------------- scripts ---------------- */
    const SNIPPETS = {
      test: [
        ['Status code is 200', 'api.test("Status code is 200", () => {\n  api.response.to.have.status(200);\n});'],
        ['Response time under 500 ms', 'api.test("Responds within 500 ms", () => {\n  api.expect(api.response.responseTime).to.be.below(500);\n});'],
        ['Body is JSON with a field', 'api.test("Has an id", () => {\n  const data = api.response.json();\n  api.expect(data).to.have.property("id");\n});'],
        ['Check a JSON value', 'api.test("Name is right", () => {\n  api.expect(api.response.json().name).to.eql("Expected name");\n});'],
        ['Body contains text', 'api.test("Body mentions success", () => {\n  api.expect(api.response.text()).to.include("success");\n});'],
        ['Header is present', 'api.test("Has Content-Type", () => {\n  api.response.to.have.header("Content-Type");\n});'],
        ['Save a value for later', 'const data = api.response.json();\napi.environment.set("token", data.token);'],
      ],
      pre: [
        ['Set a variable', 'api.environment.set("timestamp", Date.now());'],
        ['Add a header', 'api.request.headers.upsert({ key: "X-Request-ID", value: crypto.randomUUID() });'],
        ['Send another request first', 'const res = await api.sendRequest("https://jsonplaceholder.typicode.com/todos/1");\nconsole.log(res.code, res.json());'],
        ['Log the request', 'console.log(api.request.method, api.request.url.toString());'],
      ],
    };
    function drawScripts(pane, sc, changed) {
      const box = h('div');
      let which = 'pre';
      const draw = () => {
        PW.clear(box);
        const area = codeArea(sc[which], (x) => { sc[which] = x; changed(); }, { rows: 14, min: '240px', placeholder: which === 'pre' ? '// Runs before the request is sent\napi.environment.set("now", Date.now());' : '// Runs after the response arrives\napi.test("Status is 200", () => api.response.to.have.status(200));' });
        const snip = h('select', { class: 'input select', 'aria-label': 'Insert a snippet', style: { maxWidth: '240px' } }, h('option', { value: '' }, 'Insert a snippet…'), SNIPPETS[which].map(([l], i) => h('option', { value: String(i) }, l)));
        snip.addEventListener('change', () => { const sn = SNIPPETS[which][+snip.value]; if (sn) { sc[which] = (sc[which] ? sc[which].replace(/\s*$/, '') + '\n\n' : '') + sn[1]; area.value = sc[which]; changed(); } snip.value = ''; });
        box.append(h('div', { class: 'at-row' }, radios('at-sc-' + K.uid(), [['pre', 'Before sending' + (sc.pre && sc.pre.trim() ? ' •' : '')], ['test', 'Tests after the response' + (sc.test && sc.test.trim() ? ' •' : '')]], which, (x) => { which = x; draw(); }), h('span', { class: 'grow' }), snip), area,
          h('p', { class: 'at-note' }, 'Scripts are JavaScript and run in a separate worker on this device. Use api.test, api.expect, api.response, api.request, api.environment, api.collectionVariables, api.globals, api.variables, api.sendRequest and console.log. Imported collection scripts usually run as they are. ', h('a', { href: '#', onClick: (e) => { e.preventDefault(); openHelp('scripts'); } }, 'Script reference')));
      };
      draw();
      pane.appendChild(box);
    }

    /* ---------------- sending ---------------- */
    async function runChain(kind, chain, ctx) {
      for (const node of chain) {
        const src = node.scripts && node.scripts[kind];
        if (!src || !src.trim()) continue;
        const out = await K.runScript({ script: src, scopes: ctx.S, request: ctx.request, response: ctx.response, info: { eventName: kind === 'pre' ? 'prerequest' : 'test', requestName: ctx.name, requestId: ctx.id, iteration: ctx.iteration || 0, iterationCount: ctx.iterations || 1 } });
        (out.logs || []).forEach((l) => ctx.logs.push(l));
        (out.tests || []).forEach((x) => ctx.tests.push(x));
        if (out.error) ctx.logs.push({ level: 'error', text: (kind === 'pre' ? 'Pre-request' : 'Test') + ' script in "' + node.name + '": ' + out.error });
        if (out.scopes) ctx.S = out.scopes;
        if (out.request) ctx.request = out.request;
        if (out.control) { if (out.control.skip) ctx.skip = true; if (out.control.next !== undefined) ctx.next = out.control.next; }
      }
    }
    /** Run one request with its scripts. Used by Send and by the runner. */
    async function execute(req, ref, files, opts) {
      opts = opts || {};
      const loc = locate(ref);
      const parents = loc ? loc.parents : [];
      const tmp = { ref, draft: req };
      const S = scopesFor(tmp, { data: opts.data || {}, local: {} });
      const chain = parents.concat(req);
      const ctx = { S, logs: [], tests: [], name: req.name, id: req.id, iteration: opts.iteration, iterations: opts.iterations, skip: false, next: undefined,
        request: { name: req.name, id: req.id, method: req.method, url: req.url, headers: req.headers.filter((x) => x.enabled !== false && x.key).map((x) => [x.key, x.value]), body: req.body, authType: req.auth.type } };
      const hasScripts = chain.some((n) => n.scripts && (n.scripts.pre || n.scripts.test));
      if (hasScripts && W.scriptsOff) ctx.logs.push({ level: 'sys', text: 'Scripts are turned off in Help.' });
      if (!W.scriptsOff) await runChain('pre', chain, ctx);
      if (ctx.skip) return { skipped: true, ctx };
      // apply script changes to a copy of the request
      const r2 = K.clone(req);
      if (ctx.request) {
        r2.method = ctx.request.method || r2.method;
        if (ctx.request.url !== req.url) { r2.url = ctx.request.url; r2.params = []; }
        r2.headers = (ctx.request.headers || []).map(([k, v]) => K.row(k, v));
      }
      const p = K.prepare(r2, scopeList(ctx.S), { parents });
      if (p.missing.length) ctx.logs.push({ level: 'warn', text: 'These variables have no value, so they were sent as written: ' + p.missing.map((x) => '{{' + x + '}}').join(', ') });
      let res = null, err = null;
      try {
        if (!/^https?:\/\//i.test(p.url)) throw Object.assign(new Error('bad url'), { kind: 'url' });
        try { new URL(p.url); } catch (e) { throw Object.assign(new Error('bad url'), { kind: 'url' }); }
        res = await K.send(p, files, req.settings, opts.signal);
        res.text = K.text(res.bytes);
        if (res.dropped.length) ctx.logs.push({ level: 'warn', text: 'The browser does not let a page send these headers, so they were left out: ' + res.dropped.join(', ') });
      } catch (e) { err = e; }
      if (res && !W.scriptsOff) {
        ctx.response = { status: res.status, statusText: res.statusText, headers: res.headers, text: res.text.length > 5e6 ? res.text.slice(0, 5e6) : res.text, time: res.time, size: res.size };
        await runChain('test', chain, ctx);
      }
      // keep variable changes
      const env = envById(W.activeEnv);
      if (env) env.vars = K.objToVars(ctx.S.env, env.vars);
      else if (Object.keys(ctx.S.env).length) ctx.logs.push({ level: 'warn', text: 'A script set environment variables, but no environment is picked, so they were not kept.' });
      if (loc) loc.col.variables = K.objToVars(ctx.S.collection, loc.col.variables).map((v) => K.row(v.key, v.value, { enabled: v.enabled !== false }));
      W.globals = K.objToVars(ctx.S.global, W.globals);
      return { res, err, ctx, prepared: p };
    }
    async function send(t) {
      const m = memOf(t);
      if (m.running) return;
      if (!t.draft.url.trim()) { PW.toast('Type an address first', 'error'); return; }
      const ctl = new AbortController();
      m.running = ctl; m.err = null;
      drawWork();
      let out;
      try { out = await execute(t.draft, t.ref, m.files, { signal: ctl.signal }); }
      catch (e) { out = { err: e, ctx: { logs: [], tests: [] } }; }
      m.running = null;
      m.res = out.res ? Object.assign(out.res, { logs: out.ctx.logs, tests: out.ctx.tests, prepared: out.prepared }) : null;
      m.err = out.skipped ? { kind: 'skipped' } : out.err ? { kind: out.err.kind || 'internal', message: out.err.message, prepared: out.prepared, logs: out.ctx.logs, tests: out.ctx.tests } : null;
      // history
      const snap = K.clone(t.draft);
      if (snap.body.raw && snap.body.raw.length > 50000) snap.body.raw = snap.body.raw.slice(0, 50000);
      const resText = out.res ? out.res.text : '';
      HIST.unshift({ id: K.uid(), ts: Date.now(), req: snap, status: out.res ? out.res.status : 0, time: out.res ? out.res.time : 0,
        res: out.res ? { status: out.res.status, statusText: out.res.statusText, headers: out.res.headers, text: resText.length > 100000 ? resText.slice(0, 100000) : resText, time: out.res.time, size: out.res.size, headerSize: out.res.headerSize, truncated: resText.length > 100000 } : null });
      if (HIST.length > HIST_MAX) HIST.length = HIST_MAX;
      persist();
      if (t.id === W.activeTab) { drawWork(); } if (W.side === 'history') drawHistList();
      drawEnvSel();
    }

    /* ---------------- response ---------------- */
    function drawRes() {
      const t = active(); if (!t || !resEl) return;
      const m = memOf(t);
      PW.clear(resEl);
      if (m.running) { resEl.appendChild(h('div', { class: 'at-wait' }, h('span', { class: 'spinner' }), 'Waiting for the response…')); return; }
      if (m.err) { resEl.appendChild(errorView(m.err)); if (m.err.logs && m.err.logs.length) resEl.appendChild(h('div', null, h('h4', { style: { margin: '14px 0 6px', fontSize: '13px' } }, 'Console'), logsView(m.err.logs))); return; }
      const res = m.res;
      if (!res) { resEl.appendChild(h('div', { class: 'at-empty', style: { padding: '30px 10px' } }, I('arrow-right', 22), h('p', null, 'Send the request to see the response here.'))); return; }
      const cls = 's' + String(res.status).charAt(0);
      const passed = (res.tests || []).filter((x) => x.ok && !x.skipped).length, total = (res.tests || []).filter((x) => !x.skipped).length;
      resEl.appendChild(h('div', { class: 'at-stat' },
        h('span', { class: 'at-code-badge ' + cls }, (res.status || 0) + ' ' + (res.statusText || (res.type === 'opaqueredirect' ? 'Redirect (hidden)' : ''))),
        h('span', null, 'Time ', h('b', null, res.time + ' ms')), h('span', null, 'Size ', h('b', null, PW.formatBytes(res.size))),
        total ? h('span', null, 'Tests ', h('b', { style: { color: passed === total ? 'var(--pine)' : 'var(--persimmon-ink)' } }, passed + '/' + total)) : null,
        res.redirected ? h('span', { title: res.url }, 'Redirected') : null,
        res.fromHistory ? h('span', null, 'From history') : null,
        h('span', { class: 'grow', style: { flex: 1 } }),
        iconBtn('copy', 'Copy the body', () => { PW.copyText(res.text); PW.toast('Copied the response body'); }),
        iconBtn('download', 'Save the body as a file', () => saveBody(res, t))));
      const ctype = K.headerValue(res.headers, 'content-type');
      const kind = K.kindOf(ctype, res.bytes);
      if (!t.view.res) t.view.res = 'body';
      const tabs = [['body', 'Body'], ['headers', 'Headers', res.headers.length], ['tests', 'Tests', total ? passed + '/' + total : ''], ['console', 'Console', (res.logs || []).length || ''], ['timing', 'Timing']];
      const sub = h('div', { class: 'at-sub', role: 'tablist' }, tabs.map(([id, label, n]) => h('button', { type: 'button', role: 'tab', class: t.view.res === id ? 'on' : '', 'aria-selected': String(t.view.res === id), onClick: () => { t.view.res = id; persist(); drawRes(); } }, label, n !== '' && n != null ? h('sup', null, String(n)) : null)));
      resEl.appendChild(sub);
      const v = t.view.res || 'body';
      if (v === 'body') resEl.appendChild(bodyView(res, kind, t));
      else if (v === 'headers') resEl.append(h('table', { class: 'at-table' }, h('tr', null, h('th', null, 'Header'), h('th', null, 'Value')), res.headers.map(([k, val]) => h('tr', null, h('td', null, k), h('td', null, val)))),
        h('p', { class: 'at-note' }, 'A browser only shows the headers the server chooses to share with web pages (Access-Control-Expose-Headers). Set-Cookie is never shown.'));
      else if (v === 'tests') resEl.appendChild(testsView(res.tests || []));
      else if (v === 'console') resEl.appendChild(logsView([{ level: 'sys', text: (res.prepared ? res.prepared.method + ' ' + res.prepared.url : '') }].concat((res.sentHeaders || []).map(([k, val]) => ({ level: 'sys', text: k + ': ' + (/^authorization$/i.test(k) ? val.slice(0, 12) + '…' : val) })), res.logs || [])));
      else if (v === 'timing') {
        const tm = res.timing;
        const rowsT = tm ? [['DNS lookup', tm.dns], ['Connect', tm.connect], ['Secure connection', tm.tls], ['Waiting for server', tm.wait], ['Download', tm.download]] : [];
        const max = Math.max(1, ...rowsT.map((x) => x[1]));
        resEl.append(h('div', { class: 'at-sum' }, h('span', null, 'Total ', h('b', null, res.time + ' ms')), res.ttfb ? h('span', null, 'First byte after ', h('b', null, res.ttfb + ' ms')) : null, h('span', null, 'Body ', h('b', null, PW.formatBytes(res.size))), h('span', null, 'Headers about ', h('b', null, PW.formatBytes(res.headerSize || 0)))),
          tm ? h('div', { class: 'at-bars' }, rowsT.map(([l, ms]) => h('div', null, h('span', null, l), h('i', { style: { width: Math.max(2, (ms / max) * 100) + '%' } }), h('span', { style: { fontFamily: 'var(--mono)' } }, ms.toFixed(1) + ' ms'))))
            : h('p', { class: 'at-note' }, 'A detailed breakdown is shown only when the server sends a Timing-Allow-Origin header, or when the request was served again from the same connection.'));
      }
    }
    function bodyView(res, kind, t) {
      const wrapPref = !!W.wrap;
      const views = [['pretty', 'Pretty'], ['raw', 'Raw']];
      if (kind === 'html' || kind === 'image' || kind === 'pdf') views.push(['preview', 'Preview']);
      if (!views.some((x) => x[0] === t.view.body)) t.view.body = kind === 'image' || kind === 'pdf' ? 'preview' : 'pretty';
      const out = h('div', { class: 'at-out' + (wrapPref ? ' wrap' : '') });
      const filter = h('input', { class: 'input', placeholder: 'Filter JSON, for example data.items[0].id', 'aria-label': 'Filter JSON', spellcheck: 'false', autocapitalize: 'off', style: { maxWidth: '320px', padding: '6px 9px', fontSize: '12.5px', fontFamily: 'var(--mono)' } });
      const top = h('div', { class: 'at-row' },
        radios('at-bv-' + t.id, views, t.view.body, (x) => { t.view.body = x; persist(); draw(); }),
        kind === 'json' ? filter : null,
        h('span', { class: 'grow' }),
        h('label', { class: 'at-note', style: { margin: 0, display: 'inline-flex', gap: '6px', alignItems: 'center' } }, (() => { const c = h('input', { type: 'checkbox', checked: wrapPref }); c.addEventListener('change', () => { W.wrap = c.checked; out.classList.toggle('wrap', c.checked); persist(); }); return c; })(), 'Wrap lines'));
      filter.addEventListener('input', PW.debounce ? PW.debounce(() => draw(), 200) : draw);
      function draw() {
        PW.clear(out);
        const mode = t.view.body;
        if (!res.bytes.length) { out.appendChild(h('pre', null, h('span', { class: 'jl' }, res.status === 204 ? '(No content)' : '(Empty body)'))); return; }
        if (mode === 'preview') {
          if (kind === 'html') out.appendChild(h('iframe', { sandbox: '', srcdoc: res.text, title: 'Response preview (scripts off)' }));
          else { const url = URL.createObjectURL(new Blob([res.bytes], { type: K.headerValue(res.headers, 'content-type') })); out.appendChild(kind === 'image' ? h('img', { src: url, alt: 'Response image' }) : h('iframe', { src: url, title: 'PDF preview' })); }
          return;
        }
        if (kind === 'binary' || kind === 'image' || kind === 'pdf') { out.appendChild(h('pre', null, 'Binary content, ' + PW.formatBytes(res.size) + '. Use Preview or save it as a file.')); return; }
        const big = res.text.length > 1500000;
        if (mode === 'raw') { out.appendChild(h('pre', null, big ? res.text.slice(0, 1500000) + '\n\n… cut here; save the body to see it all.' : res.text)); return; }
        if (kind === 'json') {
          let j; try { j = JSON.parse(res.text); } catch (e) { out.appendChild(h('pre', null, res.text)); return; }
          let shown = j;
          if (filter.value.trim()) { try { shown = K.jsonPath(j, filter.value); } catch (e) { shown = undefined; } }
          const s = shown === undefined ? 'Nothing at that path.' : JSON.stringify(shown, null, 2);
          out.appendChild(big ? h('pre', null, s) : h('pre', { html: hlJson(s) }));
          return;
        }
        if (kind === 'xml' || kind === 'html') { out.appendChild(h('pre', null, big ? res.text : prettyXml(res.text.trim()))); return; }
        out.appendChild(h('pre', null, big ? res.text.slice(0, 1500000) : res.text));
      }
      draw();
      return h('div', null, top, out, res.truncated ? h('p', { class: 'at-note' }, 'History keeps the first 100 KB of each response.') : null);
    }
    function testsView(tests) {
      if (!tests.length) return h('div', { class: 'at-empty' }, 'No tests ran. Add some under Scripts, then Tests after the response.');
      const bad = tests.filter((x) => !x.ok).length;
      return h('div', null, h('div', { class: 'at-sum' }, h('span', null, 'Passed ', h('b', { style: { color: 'var(--pine)' } }, String(tests.filter((x) => x.ok && !x.skipped).length))), h('span', null, 'Failed ', h('b', { style: { color: bad ? 'var(--persimmon-ink)' : 'inherit' } }, String(bad))), tests.some((x) => x.skipped) ? h('span', null, 'Skipped ', h('b', null, String(tests.filter((x) => x.skipped).length))) : null),
        tests.map((x) => h('div', { class: 'at-test' }, h('span', { class: 'tag ' + (x.skipped ? 's3' : x.ok ? 's2' : 's5') }, x.skipped ? 'SKIP' : x.ok ? 'PASS' : 'FAIL'), h('div', null, h('div', null, x.name), x.error ? h('div', { class: 'err' }, x.error) : null))));
    }
    function logsView(logs) {
      if (!logs.length) return h('div', { class: 'at-empty' }, 'Nothing logged. console.log in a script writes here.');
      return h('div', null, logs.map((l) => h('div', { class: 'at-log ' + l.level }, l.text)));
    }
    function errorView(e) {
      if (e.kind === 'skipped') return h('p', { class: 'at-note warn' }, 'A pre-request script skipped this request.');
      if (e.kind === 'aborted') return h('p', { class: 'at-note' }, 'You cancelled the request.');
      if (e.kind === 'timeout') return h('p', { class: 'at-note warn' }, 'No answer within the timeout set under Settings.');
      if (e.kind === 'internal') return h('p', { class: 'at-note bad' }, 'The request could not be prepared: ' + e.message);
      if (e.kind === 'url') return h('p', { class: 'at-note bad' }, 'That address is not complete. It needs to start with http:// or https:// and have a host name' + (e.prepared && e.prepared.missing.length ? ', and these variables have no value: ' + e.prepared.missing.join(', ') : '') + '.');
      const url = e.prepared ? e.prepared.url : '';
      const mixed = location.protocol === 'https:' && /^http:\/\//i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(url);
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      return h('div', null,
        h('p', { class: 'at-note bad' }, 'The request did not get a response the browser could show.'),
        h('p', { style: { margin: '0 0 6px', fontWeight: 600, fontSize: '14px' } }, 'Most likely reason'),
        offline ? h('p', { class: 'at-note' }, 'This device is offline.')
          : mixed ? h('p', { class: 'at-note' }, 'This page is on https, and the address is plain http. Browsers block that. Use the https address if the API has one, or run this app from http://localhost.')
            : h('div', { class: 'at-note' },
              h('p', { style: { margin: '0 0 6px' } }, 'The API does not allow web pages on other sites to call it (this is called CORS). Browsers enforce it, and the error is hidden from pages on purpose, so it looks like a network failure.'),
              h('p', { style: { margin: '0 0 6px' } }, 'Other possible reasons: the address or port is wrong, the server is down, or its security certificate is not trusted.'),
              h('p', { style: { margin: 0 } }, 'What lifts it: the API owner adds an Access-Control-Allow-Origin header for this site (or *), or you call it from your own computer with the cURL or code snippet. ', h('a', { href: '#', onClick: (ev) => { ev.preventDefault(); openHelp(); } }, 'More about this'))),
        h('div', { class: 'at-row' }, button('Copy as cURL', 'square-terminal', () => { const t = active(); if (t) { PW.copyText(K.code('curl', prepareFor(t))); PW.toast('Copied as cURL'); } }), button('Code snippet', 'code-xml', () => { const t = active(); if (t) openCode(t); })));
    }
    function saveBody(res, t) {
      const cd = K.headerValue(res.headers, 'content-disposition');
      let name = (cd.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i) || [])[1];
      if (!name) {
        let last = ''; try { last = new URL(res.url || t.draft.url).pathname.split('/').pop(); } catch (e) { last = ''; }
        const ext = { json: 'json', html: 'html', xml: 'xml', text: 'txt' }[K.kindOf(K.headerValue(res.headers, 'content-type'), res.bytes)] || '';
        name = (last || 'response') + (ext && !/\.\w+$/.test(last) ? '.' + ext : '');
      }
      PW.download(new Blob([res.bytes], { type: K.headerValue(res.headers, 'content-type') || 'application/octet-stream' }), decodeURIComponent(name));
    }

    /* ---------------- saving ---------------- */
    function saveTab(t, saveAs) {
      return new Promise((resolve) => {
        const loc = locate(t.ref);
        if (loc && !saveAs) {
          const p = parentOf(loc.col, loc.item.id);
          const copy = K.clone(t.draft); copy.id = loc.item.id;
          p.items[p.items.indexOf(loc.item)] = copy;
          t.dirty = false; persist(); drawTabs(); drawTree(); PW.toast('Saved'); resolve(true); return;
        }
        const name = input(saveAs ? t.draft.name + ' copy' : t.draft.name, () => {}, 'Request name');
        const dest = destinations();
        const NEW = '__new__';
        const sel = select(dest.concat([[NEW, 'New collection…']]), dest.length ? (loc ? loc.col.id + '|' + loc.parents[loc.parents.length - 1].id : dest[0][0]) : NEW, () => { newName.parentNode.hidden = sel.value !== NEW; });
        const newName = input('My collection', () => {}, 'Collection name');
        const box = h('div', null, field('Name', name), h('div', { style: { height: '10px' } }), field('Save to', sel), h('div', { style: { height: '10px' } }), field('New collection name', newName));
        newName.parentNode.hidden = sel.value !== NEW;
        let ok = false;
        modal(saveAs ? 'Save as' : 'Save request', box, [['Cancel', (c) => c()], ['Save', (c) => {
          let target;
          if (sel.value === NEW) { const col = K.newCollection(newName.value.trim() || 'My collection'); W.collections.push(col); target = { col, box: col }; }
          else target = containerFor(sel.value);
          if (!target) return c();
          const item = K.clone(t.draft); item.id = K.uid(); item.name = name.value.trim() || 'Untitled';
          target.box.items.push(item); W.open[target.col.id] = true; W.open[target.box.id] = true;
          t.draft = K.fixRequest(K.clone(item)); t.ref = { colId: target.col.id, id: item.id }; t.dirty = false;
          ok = true; persist(); drawTabs(); drawWork(); W.side = 'collections'; drawSide(); PW.toast('Saved to ' + target.col.name); c();
        }, null, 'btn btn-primary']], { onClose: () => resolve(ok) });
      });
    }

    /* ---------------- container settings (collection / folder) ---------------- */
    function openContainerSettings(col, it) {
      const isCol = it.type === 'collection';
      const work2 = K.clone({ auth: it.auth || { type: isCol ? 'none' : 'inherit' }, scripts: it.scripts || { pre: '', test: '' }, variables: it.variables || [], desc: it.desc || '', name: it.name });
      const pane = h('div');
      let view = 'auth';
      const tabs = h('div', { class: 'at-sub' });
      const parents = isCol ? [] : K.findPath(col, it.id).slice(0, -1);
      function draw() {
        PW.clear(tabs); PW.clear(pane);
        [['auth', 'Auth'], ['scripts', 'Scripts']].concat(isCol ? [['vars', 'Variables']] : []).concat([['about', 'About']]).forEach(([id, l]) => tabs.appendChild(h('button', { type: 'button', class: view === id ? 'on' : '', onClick: () => { view = id; draw(); } }, l)));
        if (view === 'auth') { drawAuth(pane, work2.auth, () => {}, { parents, canInherit: !isCol, redraw: draw }); pane.appendChild(h('p', { class: 'at-note' }, 'Requests inside that are set to "Inherit from parent" use this.')); }
        else if (view === 'scripts') { drawScripts(pane, work2.scripts, () => {}); pane.appendChild(h('p', { class: 'at-note' }, 'These run for every request inside, before the request\'s own scripts.')); }
        else if (view === 'vars') { pane.append(kvTable(work2.variables, () => {}, { keyPh: 'Variable' }), h('p', { class: 'at-note' }, 'Collection variables are shared by every request in the collection. An environment variable with the same name wins.')); }
        else { pane.append(field('Name', input(work2.name, (x) => { work2.name = x; })), h('div', { style: { height: '10px' } }), field('Description', codeArea(work2.desc, (x) => { work2.desc = x; }, { rows: 6 }))); }
      }
      draw();
      modal((isCol ? 'Collection' : 'Folder') + ' settings: ' + it.name, h('div', null, tabs, pane), [['Cancel', (c) => c()], ['Save', (c) => {
        it.auth = work2.auth; it.scripts = work2.scripts; it.desc = work2.desc; it.name = work2.name.trim() || it.name;
        if (isCol) it.variables = work2.variables.filter((v) => v.key);
        persist(); drawTree(); drawWork(); c();
      }, null, 'btn btn-primary']], { wide: true });
    }

    /* ---------------- code snippets ---------------- */
    function openCode(t) {
      let lang = W.codeLang || 'curl', keep = false;
      const pre = h('pre', { style: { margin: 0, padding: '12px', fontFamily: 'var(--mono)', fontSize: '12.5px', lineHeight: '1.5', whiteSpace: 'pre', overflow: 'auto', maxHeight: '55vh' } });
      const out = h('div', { class: 'at-out' }, pre);
      const draw = () => { const p = prepareFor(t, null, keep); pre.textContent = K.code(lang, p) + (p.aws ? '\n\n' + (lang === 'curl' ? '# ' : '// ') + 'AWS Signature is added when you send; sign it again in your own code.' : ''); };
      const keepBox = h('input', { type: 'checkbox' }); keepBox.addEventListener('change', () => { keep = keepBox.checked; draw(); });
      const sel = select(K.LANGS, lang, (x) => { lang = x; W.codeLang = x; persist(); draw(); });
      draw();
      modal('Code snippet', h('div', null, h('div', { class: 'at-row' }, sel, h('label', { class: 'at-note', style: { margin: 0, display: 'inline-flex', gap: '6px', alignItems: 'center' } }, keepBox, 'Keep {{variables}} as written')), out,
        h('p', { class: 'at-note' }, 'Values from the picked environment are filled in. Treat any tokens in the snippet like passwords.')),
      [['Copy', () => { PW.copyText(pre.textContent); PW.toast('Copied'); }, 'copy', 'btn btn-primary']], { wide: true });
    }

    /* ---------------- import / export ---------------- */
    function openImport(start) {
      let mode = start === 'curl' ? 'paste' : 'file';
      const body = h('div');
      const result = h('div');
      const tabs = h('div', { class: 'at-sub' });
      const ta = codeArea('', () => {}, { rows: 10, placeholder: "curl https://api.example.com/items -H 'Accept: application/json'\n\nor paste collection, environment or OpenAPI JSON" });
      function draw() {
        PW.clear(tabs); PW.clear(body);
        [['file', 'From a file'], ['paste', 'Paste text or cURL']].forEach(([id, l]) => tabs.appendChild(h('button', { type: 'button', class: mode === id ? 'on' : '', onClick: () => { mode = id; draw(); } }, l)));
        if (mode === 'file') {
          const dz = h('div', { class: 'at-empty', style: { border: '2px dashed var(--line-2)', borderRadius: '14px', padding: '28px 14px' } }, I('upload', 22), h('p', null, 'Drop a file here or choose one.'), button('Choose file', 'paperclip', async () => { const f = await pickFile('.json,.txt,.har,.sh,application/json,text/plain'); if (f) take(await f.text(), f.name); }, 'btn btn-primary btn-sm'));
          dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.style.borderColor = 'var(--ink)'; });
          dz.addEventListener('dragleave', () => { dz.style.borderColor = ''; });
          dz.addEventListener('drop', async (e) => { e.preventDefault(); dz.style.borderColor = ''; const f = e.dataTransfer.files[0]; if (f) take(await f.text(), f.name); });
          body.append(dz);
        } else body.append(ta, h('div', { class: 'at-row', style: { marginTop: '10px' } }, button('Import', 'arrow-right', () => take(ta.value, ''), 'btn btn-primary btn-sm')));
        body.append(h('p', { class: 'at-note' }, 'Reads collection files in the v2.0 and v2.1 JSON format that other API clients export, environment and globals files, OpenAPI 3 and Swagger 2 (JSON), HAR files, cURL commands and PocketNimbus backups.'), result);
      }
      function take(text, fileName) {
        PW.clear(result);
        let r;
        try { r = K.importText(text, fileName); } catch (e) { result.appendChild(h('p', { class: 'at-note bad' }, e.message)); return; }
        const isBackup = r.kind === 'PocketNimbus backup';
        const apply = (replace) => {
          if (replace) { W.collections = []; W.environments = []; W.tabs = []; W.activeTab = ''; }
          r.collections.forEach((c) => { if (!replace) renew(c); W.collections.push(c); W.open[c.id] = true; });
          r.environments.forEach((e) => { if (!replace) e.id = K.uid(); W.environments.push(e); });
          if (r.globals) W.globals = replace ? r.globals : W.globals.filter((g) => !r.globals.some((x) => x.key === g.key)).concat(r.globals);
          if (replace && r.history) HIST = r.history;
          if (!W.activeEnv && W.environments[0]) W.activeEnv = W.environments[0].id;
          persist(); drawEnvSel();
          r.requests.forEach((q) => newTab(q));
          W.side = r.collections.length ? 'collections' : r.environments.length || r.globals ? 'envs' : W.side;
          drawSide(); drawTabs(); drawWork(); m.close();
          let n = 0; r.collections.forEach((c) => K.walk(c.items, (x) => { if (x.type === 'request') n++; }));
          PW.toast('Imported ' + (r.collections.length ? r.collections.length + ' collection' + (r.collections.length > 1 ? 's' : '') + ' with ' + n + ' request' + (n === 1 ? '' : 's') : r.environments.length ? 'the environment' : r.globals ? 'globals' : 'the request'));
        };
        result.appendChild(h('p', { class: 'at-note' }, 'Found: ' + r.kind + '.'));
        r.warnings.forEach((w) => result.appendChild(h('p', { class: 'at-note warn' }, w)));
        const hasScripts = r.collections.some((c) => { let s = !!(c.scripts.pre || c.scripts.test); K.walk(c.items, (x) => { if (x.scripts && (x.scripts.pre || x.scripts.test)) s = true; }); return s; });
        if (hasScripts && !isBackup) result.appendChild(h('p', { class: 'at-note warn' }, 'This collection has scripts. They run each time you send one of its requests, in a separate worker that cannot read this page. Read them first if the file came from someone you do not know.'));
        if (isBackup) result.appendChild(h('div', { class: 'at-row' }, button('Add to what I have', 'plus', () => apply(false), 'btn btn-soft btn-sm'), button('Replace everything', 'refresh-cw', async () => { if (await ask('Replace everything?', 'Your current collections, environments and open tabs are removed and the backup takes their place.', [['Cancel', false], ['Replace', true, 'btn btn-accent']]) === true) apply(true); }, 'btn btn-accent btn-sm')));
        else apply(false);
      }
      const m = modal('Import', h('div', null, tabs, body), null, { wide: true, noFocus: mode === 'file' });
      draw();
    }
    function backupAll() {
      const data = { format: 'pocketnimbus-api', version: 1, exported: new Date().toISOString(), collections: W.collections, environments: W.environments, globals: W.globals, history: HIST };
      download(JSON.stringify(data, null, 2), 'pocketnimbus-api-backup-' + new Date().toISOString().slice(0, 10) + '.json');
      PW.toast('Backup saved. It includes tokens and passwords you entered, so keep it private.');
    }
    async function resetAll() {
      if (await ask('Reset the API Tester?', 'This removes every collection, environment, variable, tab and history entry saved in this browser. Make a backup first if you may want them later.', [['Cancel', false], ['Reset', true, 'btn btn-accent']]) !== true) return;
      W = blank(); HIST = []; Object.keys(mem).forEach((k) => delete mem[k]); writeNow(); drawAll();
    }

    /* ---------------- runner ---------------- */
    function openRunner(colId, folderId) {
      if (!W.collections.length) { PW.toast('Save or import a collection first', 'error'); return; }
      const st = { colId: colId || W.collections[0].id, folderId: folderId || '', iterations: 1, delay: 0, data: null, dataName: '', stopOnFail: false, running: null };
      const colSel = select(W.collections.map((c) => [c.id, c.name]), st.colId, (x) => { st.colId = x; st.folderId = ''; drawFolders(); });
      const folderBox = h('div');
      function drawFolders() {
        PW.clear(folderBox);
        const c = colById(st.colId); const opts = [['', 'Whole collection']];
        K.walk(c.items, (it, ps) => { if (it.type === 'folder') opts.push([it.id, ps.map((p) => p.name).concat(it.name).join(' / ')]); });
        folderBox.appendChild(field('Run', select(opts, st.folderId, (x) => { st.folderId = x; })));
      }
      drawFolders();
      const dataLabel = h('span', { class: 'at-note', style: { margin: 0 } }, 'None');
      const results = h('div');
      const runBtn = button('Run', 'play', () => (st.running ? st.running.abort() : run()), 'btn btn-primary');
      const body = h('div', null,
        h('div', { class: 'at-grid2' }, field('Collection', colSel), folderBox,
          field('Iterations', input('1', (x) => { st.iterations = Math.max(1, Math.min(1000, parseInt(x, 10) || 1)); }, '1', 'number')),
          field('Wait between requests', h('div', { class: 'input-unit' }, input('0', (x) => { st.delay = Math.max(0, parseInt(x, 10) || 0); }, '0', 'number'), h('span', { style: { padding: '0 10px', color: 'var(--muted)', fontSize: '13px' } }, 'ms'))),
          field('Data file (CSV or JSON)', h('div', { class: 'at-file' }, button('Choose', 'paperclip', async () => {
            const f = await pickFile('.csv,.json,text/csv,application/json'); if (!f) return;
            const txt = await f.text();
            try { const d = /\.json$/i.test(f.name) || /^\s*\[/.test(txt) ? JSON.parse(txt) : parseCsv(txt); if (!Array.isArray(d)) throw new Error('JSON data must be a list of objects.'); st.data = d; st.dataName = f.name; dataLabel.textContent = f.name + ' · ' + d.length + ' rows'; }
            catch (e) { PW.toast('Could not read the data file: ' + e.message, 'error'); }
          }), dataLabel), 'Each row is one iteration; use its columns as {{column}}.'),
          h('label', { class: 'at-note', style: { display: 'flex', gap: '8px', alignItems: 'center' } }, (() => { const c = h('input', { type: 'checkbox' }); c.addEventListener('change', () => { st.stopOnFail = c.checked; }); return c; })(), 'Stop at the first failed test or error')),
        results);
      const m = modal('Collection runner', body, [runBtn], { wide: true, onClose: () => { if (st.running) st.running.abort(); } });
      async function run() {
        const col = colById(st.colId); if (!col) return;
        const root2 = st.folderId ? K.findPath(col, st.folderId).pop() : col;
        const reqs = []; K.walk(root2.items, (it) => { if (it.type === 'request') reqs.push(it); });
        if (!reqs.length) { PW.toast('There are no requests to run there', 'error'); return; }
        const iterations = st.data ? Math.max(st.iterations === 1 ? st.data.length : st.iterations, 1) : st.iterations;
        const ctl = new AbortController(); st.running = ctl;
        PW.clear(runBtn).append(I('x', 15), 'Stop');
        PW.clear(results);
        const sum = h('div', { class: 'at-sum' }); const listEl = h('div');
        results.append(h('h4', { style: { margin: '16px 0 4px' } }, 'Results'), sum, listEl);
        const all = []; let stop = false; const t0 = performance.now();
        const drawSum = () => { const pass = all.reduce((n, x) => n + x.tests.filter((y) => y.ok && !y.skipped).length, 0), fail = all.reduce((n, x) => n + x.tests.filter((y) => !y.ok).length, 0), errs = all.filter((x) => x.error).length; PW.clear(sum).append(h('span', null, 'Requests ', h('b', null, String(all.length))), h('span', null, 'Tests passed ', h('b', { style: { color: 'var(--pine)' } }, String(pass))), h('span', null, 'Failed ', h('b', { style: { color: fail ? 'var(--persimmon-ink)' : 'inherit' } }, String(fail))), h('span', null, 'Errors ', h('b', { style: { color: errs ? 'var(--persimmon-ink)' : 'inherit' } }, String(errs))), h('span', null, 'Time ', h('b', null, Math.round(performance.now() - t0) + ' ms'))); };
        for (let it = 0; it < iterations && !stop; it++) {
          const data = st.data ? st.data[it % st.data.length] || {} : {};
          const dataStr = {}; Object.keys(data).forEach((k) => { dataStr[k] = typeof data[k] === 'object' ? JSON.stringify(data[k]) : String(data[k]); });
          if (iterations > 1) listEl.appendChild(h('div', { class: 'at-hist-day' }, 'Iteration ' + (it + 1)));
          let i = 0, guard = 0;
          while (i < reqs.length && !stop && guard++ < reqs.length * 50) {
            if (ctl.signal.aborted) { stop = true; break; }
            const rq = reqs[i];
            const out = await execute(rq, { colId: col.id, id: rq.id }, null, { data: dataStr, iteration: it, iterations, signal: ctl.signal });
            const rec = { name: rq.name, method: rq.method, iteration: it, status: out.res ? out.res.status : 0, time: out.res ? out.res.time : 0, tests: out.ctx.tests || [], error: out.err ? (out.err.kind === 'aborted' ? 'stopped' : out.err.kind === 'url' ? 'bad address' : out.err.kind ? 'no response (CORS or network)' : out.err.message) : null, skipped: !!out.skipped };
            all.push(rec);
            const failed = rec.tests.filter((x) => !x.ok);
            listEl.appendChild(h('div', { class: 'at-run-row' }, h('span', { class: 'mth ' + rq.method }, rq.method.slice(0, 6)),
              h('div', null, h('div', null, rq.name), failed.map((x) => h('div', { class: 'at-note', style: { margin: '2px 0 0', color: 'var(--persimmon-ink)' } }, 'Failed: ' + x.name + (x.error ? ', ' + x.error : ''))), rec.error ? h('div', { class: 'at-note', style: { margin: '2px 0 0', color: 'var(--persimmon-ink)' } }, rec.error) : null),
              h('span', { class: 'at-code-badge s' + (rec.skipped ? '3' : String(rec.status).charAt(0)) }, rec.skipped ? 'skipped' : String(rec.status || 'ERR')), h('span', { class: 'at-st' }, rec.time + ' ms')));
            drawSum();
            if (st.stopOnFail && (failed.length || rec.error)) { stop = true; break; }
            const next = out.ctx.next;
            if (next === null) break;
            if (typeof next === 'string') { const j = reqs.findIndex((x) => x.name === next || x.id === next); if (j >= 0) { i = j; } else i++; }
            else i++;
            if (st.delay) await PW.sleep(st.delay);
          }
        }
        st.running = null; persist(); drawEnvSel();
        PW.clear(runBtn).append(I('play', 15), 'Run again');
        results.appendChild(h('div', { class: 'at-row', style: { marginTop: '10px' } }, button('Save results', 'download', () => download(JSON.stringify({ collection: col.name, ranAt: new Date().toISOString(), results: all }, null, 2), safeName(col.name) + '-run.json'))));
      }
    }

    /* ---------------- help ---------------- */
    function openHelp(section) {
      const s = (title, ...kids) => h('section', { style: { marginBottom: '16px' } }, h('h4', { style: { margin: '0 0 6px', fontSize: '14.5px' } }, title), ...kids);
      const p = (t) => h('p', { style: { margin: '0 0 8px', color: 'var(--ink-2)', fontSize: '14px', lineHeight: 1.55 } }, t);
      const code = (t) => h('pre', { style: { margin: '0 0 8px', padding: '10px', background: 'var(--paper-2)', borderRadius: '10px', fontFamily: 'var(--mono)', fontSize: '12px', overflow: 'auto' } }, t);
      const scriptsToggle = h('input', { type: 'checkbox', checked: !W.scriptsOff }); scriptsToggle.addEventListener('change', () => { W.scriptsOff = !scriptsToggle.checked; persist(); });
      const body = h('div', null,
        s('What this can and cannot reach',
          p('This app sends requests straight from your browser. Nothing goes through a PocketNimbus server, so your requests, tokens and responses stay between this device and the API.'),
          p('Because of that, browser rules apply. A browser only lets a page read the answer from an API on another site when the API says that is allowed, with an Access-Control-Allow-Origin header (CORS). Many public APIs allow it. Many private and company APIs do not, and then the request fails with no details.'),
          p('What lifts the limit: the API owner allows this site or * in their CORS settings; you test your own API from localhost with CORS turned on; or you run the request outside the browser with the cURL or code snippet. A proxy server could also lift it, but it would see your data, so this app does not include one.'),
          p('Other browser rules: pages cannot set User-Agent, Cookie, Host, Origin, Referer or Content-Length; they cannot read Set-Cookie or headers the server does not expose; a GET or HEAD cannot carry a body; and an https page cannot call a plain http address except localhost.')),
        s('Variables',
          p('Write {{name}} anywhere: address, parameters, headers, body and auth. Values come from, in order of priority: script variables, runner data, the picked environment, the collection, then Globals.'),
          p('Built-in values: {{$guid}}, {{$timestamp}}, {{$isoTimestamp}}, {{$randomInt}}, {{$randomEmail}}, {{$randomFullName}}, {{$randomBoolean}} and more.')),
        h('div', { id: 'at-help-scripts' }, s('Scripts',
          p('Scripts run before a request is sent and after its response arrives, first the collection\'s, then each folder\'s, then the request\'s. They run in a separate worker with no access to this page or your saved data, and you can use await.'),
          code('api.test(name, fn)                 api.expect(value).to.equal(x)\napi.response.code / .status / .responseTime / .json() / .text()\napi.response.headers.get("Content-Type")\napi.response.to.have.status(200)   api.response.to.have.header("ETag")\napi.request.headers.upsert({ key, value })   api.request.url = "..."\napi.environment.get/set/unset       api.collectionVariables.get/set\napi.globals.get/set                 api.variables.get/set (this run only)\napi.iterationData.get("column")     api.info.requestName / .iteration\nawait api.sendRequest(urlOrOptions)\napi.execution.skipRequest()         api.execution.setNextRequest(name or null)\nconsole.log(...)'),
          p('expect supports equal, eql, include, property, lengthOf, a/an, above, below, within, match, oneOf, keys, ok, true, false, null, undefined, empty, exist and not.'),
          h('label', { style: { display: 'flex', gap: '8px', alignItems: 'center', fontSize: '14px' } }, scriptsToggle, 'Run scripts when sending'))),
        s('Keyboard',
          p('Ctrl or Cmd + Enter sends. Ctrl or Cmd + S saves. Pasting a cURL command into the address box fills in the whole request.')),
        s('Your data',
          p('Collections, environments, history and open tabs are saved in this browser only, on this device. Clearing the site\'s data in your browser removes them. Use More, then Back up everything, to keep a copy or move it to another device. The backup includes any tokens and passwords you entered.')));
      modal('Help', body, null, { wide: true, noFocus: true });
      if (section === 'scripts') setTimeout(() => { const x = document.getElementById('at-help-scripts'); if (x) x.scrollIntoView({ block: 'start' }); }, 50);
    }

    /* ---------------- start screen and sample ---------------- */
    function startScreen() {
      return h('div', { class: 'at-start' }, h('div', null,
        h('h3', null, 'Test any web API'),
        h('p', null, 'Send requests, keep them in collections, switch environments and check responses with tests. Everything stays on this device.'),
        h('div', { class: 'at-row' }, button('New request', 'plus', () => newTab(), 'btn btn-primary'), button('Import or paste cURL', 'upload', () => openImport()), button('Try a sample', 'sparkles', addSample)),
        h('p', { class: 'at-note', style: { maxWidth: '58ch', margin: '18px auto 0' } }, 'Requests go straight from your browser to the API. That works when the API allows calls from web pages (CORS); many public APIs do. ', h('a', { href: '#', onClick: (e) => { e.preventDefault(); openHelp(); } }, 'Why some requests fail'))));
    }
    function addSample() {
      const c = K.newCollection('Sample APIs');
      c.desc = 'A few requests to free public test APIs that allow calls from web pages.';
      c.variables = [K.row('postId', '1')];
      const posts = K.newFolder('Posts');
      posts.items.push(
        K.fixRequest({ name: 'List posts', method: 'GET', url: '{{baseUrl}}/posts?_limit=5', params: [K.row('_limit', '5')], scripts: { pre: '', test: 'api.test("Status is 200", () => {\n  api.response.to.have.status(200);\n});\n\napi.test("Returns five posts", () => {\n  api.expect(api.response.json()).to.have.lengthOf(5);\n});' } }),
        K.fixRequest({ name: 'Get one post', method: 'GET', url: '{{baseUrl}}/posts/{{postId}}', scripts: { pre: '', test: 'const post = api.response.json();\napi.test("Has a title", () => api.expect(post).to.have.property("title"));\nconsole.log("Post title:", post.title);' } }),
        K.fixRequest({ name: 'Create a post', method: 'POST', url: '{{baseUrl}}/posts', body: { mode: 'raw', lang: 'json', raw: '{\n  "title": "Hello from PocketNimbus",\n  "body": "Sent at {{$isoTimestamp}}",\n  "userId": 1\n}' },
          scripts: { pre: '', test: 'api.test("Created", () => api.response.to.have.status(201));\napi.collectionVariables.set("postId", api.response.json().id > 100 ? 1 : api.response.json().id);' } }));
      const echo = K.newFolder('Echo and auth');
      echo.items.push(
        K.fixRequest({ name: 'See what was sent', method: 'GET', url: 'https://httpbin.org/anything?search={{$randomWord}}', params: [K.row('search', '{{$randomWord}}')], headers: [K.row('X-Request-ID', '{{$guid}}')] }),
        K.fixRequest({ name: 'Basic auth check', method: 'GET', url: 'https://httpbin.org/basic-auth/demo/secret', auth: { type: 'basic', username: 'demo', password: 'secret' }, scripts: { pre: '', test: 'api.test("Signed in", () => api.expect(api.response.json().authenticated).to.be.true);' } }));
      c.items.push(posts, echo);
      W.collections.push(c); W.open[c.id] = true; W.open[posts.id] = true;
      if (!W.environments.some((e) => e.name === 'Sample environment')) { const e = K.newEnvironment('Sample environment'); e.vars = [{ key: 'baseUrl', value: 'https://jsonplaceholder.typicode.com', enabled: true, secret: false }]; W.environments.push(e); W.activeEnv = e.id; }
      W.side = 'collections'; persist(); drawEnvSel(); drawSide();
      openSaved(c, posts.items[0]);
      return c;
    }

    function drawAll() { app.classList.toggle('side', W.layout === 'side'); drawEnvSel(); drawSide(); drawTabs(); drawWork(); }

    // keyboard shortcuts while this tool is on screen
    const onKey = (e) => {
      if (!app.isConnected) { document.removeEventListener('keydown', onKey); return; }
      if (document.querySelector('.at-modal-back')) return;
      const mod = e.ctrlKey || e.metaKey;
      const t = active(); if (!t || !mod) return;
      if (e.key === 'Enter') { e.preventDefault(); send(t); }
      else if (e.key === 's' || e.key === 'S') { e.preventDefault(); saveTab(t); }
    };
    document.addEventListener('keydown', onKey);
    window.addEventListener('pagehide', writeNow);

    drawAll();

    // API for tests
    return {
      get state() { return W; }, get history() { return HIST; }, active, newTab, send, addSample, execute, drawAll, saveTab, mem,
      importText(text) { const r = K.importText(text); r.collections.forEach((c) => { renew(c); W.collections.push(c); }); r.environments.forEach((e) => W.environments.push(e)); r.requests.forEach((q) => newTab(q)); drawAll(); return r; },
      flush: writeNow,
    };
  }

  PW.define('api-tester', {
    mount(root) {
      const ready = PW.loadScript('tools/_api-kit.js');
      const holder = h('div', { class: 'tool-loading' }, h('span', { class: 'spinner' }), 'Loading…');
      root.appendChild(holder);
      const inst = { ready: ready.then(() => { holder.remove(); return mount(root); }) };
      inst.ready.catch((e) => { PW.clear(root).appendChild(PW.ui.error('The API Tester could not start: ' + e.message)); });
      return inst;
    },
    async selfTest(t) {
      const w = t.window, PWx = t.PW;
      await PWx.loadScript('tools/_api-kit.js');
      const K = PWx.apiKit;
      const out = [];
      const ok = (name, cond, info) => out.push({ name, ok: !!cond, info });
      // variables and URLs
      ok('variables resolve with priority', K.resolve('{{a}}-{{b}}-{{c}}', [{ a: '1' }, { a: '2', b: '3' }, {}], new Set()) === '1-3-{{c}}');
      ok('dynamic variables', /^[0-9a-f-]{36}$/.test(K.resolve('{{$guid}}', [])) && /^\d+$/.test(K.resolve('{{$timestamp}}', [])));
      const sp = K.splitUrl('{{base}}/x?a=1&b=two%20words&flag#top');
      ok('URL splits into params', sp.params.length === 3 && sp.params[1].value === 'two words' && sp.params[2].noEq && sp.hash === '#top');
      ok('URL joins back with variables kept', K.joinUrl('{{base}}/x', [K.row('q', '{{term}} x'), K.row('n', '1')]) === '{{base}}/x?q={{term}}+x&n=1');
      // prepare + auth
      const req = K.fixRequest({ method: 'POST', url: '{{base}}/items', headers: [K.row('X-Test', '{{v}}')], body: { mode: 'raw', lang: 'json', raw: '{"a":"{{v}}"}' }, auth: { type: 'inherit' } });
      const p = K.prepare(req, [{ base: 'https://api.example.com', v: 'hi' }], { parents: [{ name: 'Col', auth: { type: 'basic', username: 'u', password: 'p' } }] });
      ok('prepare resolves and adds headers', p.url === 'https://api.example.com/items' && p.body.text === '{"a":"hi"}' && K.hasHeader(p.headers, 'content-type') && p.headers.some(([k, v]) => k === 'Authorization' && v === 'Basic dTpw') && p.authFrom === 'Col');
      const pk = K.prepare(K.fixRequest({ url: 'example.com/a', auth: { type: 'apikey', key: 'key', value: 'abc', in: 'query' } }), []);
      ok('API key in query and scheme added', pk.url === 'https://example.com/a?key=abc');
      // cURL
      const c1 = K.parseCurl("curl -X POST 'https://api.example.com/v1/users?x=1' -H 'Content-Type: application/json' -H \"Authorization: Bearer abc\" --data-raw '{\"name\":\"Raj\"}'");
      ok('cURL with JSON body', c1.method === 'POST' && c1.headers.length === 2 && c1.body.mode === 'raw' && JSON.parse(c1.body.raw).name === 'Raj' && c1.params[0].key === 'x');
      const c2 = K.parseCurl('curl https://h.example/upload \\\n  -F "file=@photo.jpg" -F name=test -u user:pass');
      ok('cURL with form and user', c2.method === 'POST' && c2.body.mode === 'formdata' && c2.body.formdata[0].type === 'file' && c2.body.formdata[0].fileName === 'photo.jpg' && c2.auth.type === 'basic' && c2.auth.password === 'pass');
      const c3 = K.parseCurl("curl 'https://h.example/f' --data 'a=1&b=x%20y'");
      ok('cURL form-encoded', c3.body.mode === 'urlencoded' && c3.body.urlencoded[1].value === 'x y');
      ok('cURL round trip', (() => { const back = K.parseCurl(K.code('curl', p)); return back.method === 'POST' && back.url === p.url && back.headers.length === p.headers.length && back.body.raw.replace(/\s/g, '') === '{"a":"hi"}'; })());
      const langs = K.LANGS.map(([l]) => [l, K.code(l, p)]);
      ok('code snippets in ' + langs.length + ' languages', langs.every(([, c]) => c && c.includes('api.example.com/items')), langs.filter(([, c]) => !c || !c.includes('api.example.com')).map(([l]) => l).join(','));
      const pf = K.prepare(K.fixRequest({ method: 'POST', url: 'https://x.example/u', body: { mode: 'formdata', formdata: [K.row('f', '', { type: 'file', fileName: 'a.png' }), K.row('n', 'v')] } }), []);
      ok('multipart snippets', K.code('python', pf).includes("files = {") && K.code('curl', pf).includes("--form 'f=@a.png'"));
      // import / export
      const v21 = { info: { name: 'Shop', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' }, auth: { type: 'bearer', bearer: [{ key: 'token', value: '{{tok}}' }] }, variable: [{ key: 'base', value: 'https://shop.example' }],
        item: [{ name: 'Items', item: [{ name: 'List', request: { method: 'GET', header: [{ key: 'Accept', value: 'application/json' }], url: { raw: '{{base}}/items?page=2', host: ['{{base}}'], path: ['items'], query: [{ key: 'page', value: '2' }, { key: 'size', value: '9', disabled: true }] } }, event: [{ listen: 'test', script: { exec: ['pm.test("ok", function () {', '  pm.response.to.have.status(200);', '});'] } }] }] },
          { name: 'Create', request: { method: 'POST', url: '{{base}}/items', body: { mode: 'raw', raw: '{"a":1}', options: { raw: { language: 'json' } } } } }] };
      const im = K.importText(JSON.stringify(v21));
      const col = im.collections[0];
      ok('collection import keeps folders, auth, vars and scripts', col.items.length === 2 && col.items[0].type === 'folder' && col.items[0].items[0].params.length === 2 && col.items[0].items[0].params[1].enabled === false && col.auth.type === 'bearer' && col.auth.token === '{{tok}}' && col.variables[0].key === 'base' && /pm\.test/.test(col.items[0].items[0].scripts.test) && col.items[1].body.lang === 'json');
      const ex = K.exportCollection(col);
      const im2 = K.importText(JSON.stringify(ex));
      ok('export then import gives the same collection', JSON.stringify(im2.collections[0].items.map((x) => x.name)) === JSON.stringify(col.items.map((x) => x.name)) && im2.collections[0].items[0].items[0].url === col.items[0].items[0].url && ex.info.schema.includes('v2.1.0'));
      const envIm = K.importText(JSON.stringify({ name: 'Dev', values: [{ key: 'base', value: 'https://dev', enabled: true }, { key: 'tok', value: 's', type: 'secret' }], _postman_variable_scope: 'environment' }));
      ok('environment import', envIm.environments[0].name === 'Dev' && envIm.environments[0].vars[1].secret);
      const oa = K.importText(JSON.stringify({ openapi: '3.0.0', info: { title: 'Pets' }, servers: [{ url: 'https://pets.example/v1' }], components: { schemas: { Pet: { type: 'object', properties: { name: { type: 'string', example: 'Rex' }, age: { type: 'integer' } } } }, securitySchemes: { b: { type: 'http', scheme: 'bearer' } } }, security: [{ b: [] }],
        paths: { '/pets/{id}': { get: { summary: 'Get pet', tags: ['pets'], parameters: [{ name: 'id', in: 'path', example: 7 }, { name: 'q', in: 'query', required: true }] } }, '/pets': { post: { summary: 'Add pet', tags: ['pets'], requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Pet' } } } } } } } }));
      const pets = oa.collections[0];
      ok('OpenAPI import', pets.items[0].type === 'folder' && pets.items[0].items.length === 2 && pets.items[0].items[0].url.startsWith('{{baseUrl}}/pets/{{id}}') && JSON.parse(pets.items[0].items[1].body.raw).name === 'Rex' && pets.items[0].items[0].auth.type === 'bearer' && pets.variables.some((v) => v.key === 'id' && v.value === '7'));
      // JSON path
      ok('JSON filter', K.jsonPath({ data: { items: [{ id: 1 }, { id: 2 }] } }, 'data.items[1].id') === 2 && JSON.stringify(K.jsonPath({ a: [{ b: 1 }, { b: 2 }] }, '$.a[*].b')) === '[1,2]');
      // sandbox (runs inline under jsdom)
      const sres = await K.runScript({ script: 'api.test("status", () => api.response.to.have.status(200));\napi.test("json", () => api.expect(api.response.json().items).to.have.lengthOf(2));\napi.test("fails", () => api.expect(1).to.equal(2));\npm.environment.set("tok", api.response.json().token);\napi.collectionVariables.set("n", 5);\nconsole.log("hi", {a:1});\nif (tests) tests["legacy"] = responseCode.code === 200;',
        scopes: { local: {}, data: {}, env: {}, collection: {}, global: {} }, request: { method: 'GET', url: 'https://x', headers: [], body: {} },
        response: { status: 200, statusText: 'OK', headers: [['content-type', 'application/json']], text: '{"items":[1,2],"token":"T1"}', time: 12, size: 30 }, info: {} });
      ok('scripts: tests, variables and console', sres.tests.length === 4 && sres.tests[0].ok && sres.tests[1].ok && !sres.tests[2].ok && sres.tests[3].ok && sres.scopes.env.tok === 'T1' && sres.scopes.collection.n === '5' && sres.logs[0].text.startsWith('hi'), JSON.stringify(sres.tests.map((x) => x.ok)) + (sres.error || ''));
      const pre = await K.runScript({ script: 'api.request.headers.upsert({key:"X-A", value:"1"}); api.request.url = api.request.url + "?z=1"; api.variables.set("tmp", "x");', scopes: { local: {}, data: {}, env: {}, collection: {}, global: {} }, request: { method: 'GET', url: 'https://x/a', headers: [['X-A', '0']], body: {} }, info: {} });
      ok('pre-request script changes the request', pre.request.url === 'https://x/a?z=1' && pre.request.headers[0][1] === '1' && pre.scopes.local.tmp === 'x');
      const bad = await K.runScript({ script: 'this is not js', scopes: { local: {}, data: {}, env: {}, collection: {}, global: {} }, request: { method: 'GET', url: 'x', headers: [], body: {} }, info: {} });
      ok('script syntax error is reported', /syntax/i.test(bad.error || ''));
      // UI: mount, add sample, send with a stubbed fetch
      let store = null; try { store = w.localStorage; } catch (e) { store = null; }
      if (!store) {
        const mem = {};
        store = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
        Object.defineProperty(w, 'localStorage', { value: store, configurable: true });
      }
      store.removeItem('pw:api-tester'); store.removeItem('pw:api-tester-history');
      const host = t.document.createElement('div'); t.document.body.appendChild(host);
      const inst = this.mount(host); const api = await inst.ready;
      const sample = api.addSample();
      const realFetch = w.fetch;
      let sent = null;
      w.fetch = async (url, init) => {
        sent = { url, init };
        const body = K.utf8(JSON.stringify([{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }]));
        return { status: 200, statusText: 'OK', ok: true, type: 'cors', redirected: false, url, headers: { forEach: (fn) => fn('application/json; charset=utf-8', 'content-type') }, arrayBuffer: async () => body.buffer };
      };
      const tab = api.active();
      await api.send(tab);
      w.fetch = realFetch;
      const m = api.mem[tab.id];
      ok('sample opens and sends with the environment', !!sent && sent.url === 'https://jsonplaceholder.typicode.com/posts?_limit=5' && m.res && m.res.status === 200, (sent && sent.url) + ' ' + JSON.stringify(m.err));
      ok('tests ran on the response', m.res && m.res.tests.length === 2 && m.res.tests.every((x) => x.ok), m.res && JSON.stringify(m.res.tests));
      ok('history recorded', api.history.length === 1 && api.history[0].status === 200);
      ok('response shows pretty JSON', !!host.querySelector('.at-out pre .jk, .at-out pre .jn'));
      api.flush();
      const saved = JSON.parse(store.getItem('pw:api-tester'));
      ok('saved to this browser', saved && saved.collections.length === 1 && saved.collections[0].name === sample.name && saved.tabs.length === 1);
      // URL / params sync in the editor
      const urlIn = host.querySelector('.at-url .url');
      urlIn.value = 'https://a.example/x?one=1&two=2'; urlIn.dispatchEvent(new w.Event('input'));
      ok('editing the address updates params', tab.draft.params.length === 2 && tab.draft.params[1].key === 'two');
      host.remove();
      store.removeItem('pw:api-tester'); store.removeItem('pw:api-tester-history');
      return out;
    },
  });
})(window.PW);
