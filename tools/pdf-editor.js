/* PDF Editor: a full-screen editor for PDFs, in the browser, offline.
 * Text: add text, change the PDF's own text, find and replace. Forms: fill any form, add text boxes,
 * check boxes, radio buttons, drop-downs, lists and signature boxes, change or remove fields.
 * Pictures: add, move, resize, remove pictures already in the PDF, stamps. Sign: type, draw or upload.
 * Whiteout, highlight, underline, strike out, freehand, comments, shapes (rectangle, ellipse, line, arrow),
 * links (web, email, phone, page), ticks and crosses, attachments, pages (move, turn, add, copy, delete, crop,
 * add pages from other PDFs or pictures), black out for good (redact), framed text, an eraser for freehand,
 * bring to front and send to back, undo and redo, zoom, and unsaved edits kept on this device.
 * Saving lives in tools/_pdf-edit-core.js; the PDF is shown by pdf.js and written by pdf-lib. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_pdf-edit-core.js';
  const h = (...a) => PW.h(...a);
  const SVGNS = 'http://www.w3.org/2000/svg';
  const CSSFONT = { helv: 'Helvetica, Arial, "Liberation Sans", sans-serif', times: '"Times New Roman", Times, "Liberation Serif", serif', cour: '"Courier New", Courier, "Liberation Mono", monospace' };
  const FONT_NAMES = [['helv', 'Helvetica / Arial'], ['times', 'Times'], ['cour', 'Courier']];
  const SIZES = [6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 64, 72];
  const SWATCHES = ['#000000', '#1f3a93', '#0b7285', '#2b8a3e', '#c92a2a', '#e8590c', '#862e9c', '#495057', '#ffffff'];
  const SIG_STYLES = [
    ['Caveat', '"Caveat", cursive', '600'],
    ['Script', '"Snell Roundhand", "Segoe Script", "Brush Script MT", "Apple Chancery", cursive', '400'],
    ['Brush', '"Brush Script MT", "Savoye LET", "Lucida Handwriting", cursive', '400'],
    ['Hand', '"Bradley Hand", "Segoe Print", "Noteworthy", "Comic Sans MS", cursive', '400'],
    ['Elegant', '"Fraunces", Georgia, serif', 'italic 300'],
    ['Plain', '"Helvetica Neue", Arial, sans-serif', 'italic 400'],
  ];
  const STAMPS = ['Approved', 'Rejected', 'Draft', 'Confidential', 'Final', 'Received', 'Paid', 'Reviewed', 'Void', 'For comment', 'Not approved', 'Copy'];
  const STAMP_COLOURS = { Approved: '#2b8a3e', Paid: '#2b8a3e', Final: '#2b8a3e', Received: '#1c7ed6', Reviewed: '#1c7ed6', 'For comment': '#1c7ed6', Draft: '#e8590c', Copy: '#495057' };
  const DB = 'pw-pdf-editor', STORE = 'session';
  const SIG_KEY = 'pw:pdfedit:sigs', AUTHOR_KEY = 'pw:pdfedit:author';
  const SNAP = ['pages', 'objs', 'fields', 'fieldEdits', 'delAnnots', 'annotEdits', 'delImages', 'attachments', 'info'];
  const DRAG_TOOLS = new Set(['whiteout', 'rect', 'ellipse', 'line', 'arrow', 'link', 'highlight', 'underline', 'strike', 'ink', 'redact', 'crop']);
  const FIELD_TOOLS = { 'f-text': 'text', 'f-multiline': 'multiline', 'f-checkbox': 'checkbox', 'f-radio': 'radio', 'f-dropdown': 'dropdown', 'f-list': 'list', 'f-signature': 'signature' };
  const FIELD_SIZE = { text: [180, 22], multiline: [220, 60], checkbox: [16, 16], radio: [16, 16], dropdown: [160, 22], list: [160, 60], signature: [180, 50] };
  const FIELD_WORD = { text: 'text box', multiline: 'text box', checkbox: 'check box', radio: 'radio button', dropdown: 'drop-down list', list: 'list box', signature: 'signature box' };

  PW.addStyle('pdf-editor', `
    .pe-intro .pe-feats { display: flex; flex-wrap: wrap; gap: 6px; margin: 14px 0 0; padding: 0; list-style: none; font-size: 13px; color: var(--muted); }
    .pe-intro .pe-feats li { background: var(--surface); border: 1px solid var(--line); border-radius: 999px; padding: 4px 10px; }
    .pe-restore { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; background: #fbefd5; border-radius: 12px; padding: 10px 14px; margin-bottom: 12px; font-size: 14px; }
    .pe-restore span { flex: 1 1 220px; }
    body.pe-open { overflow: hidden; }
    .pe-app { position: fixed; inset: 0; z-index: 900; display: flex; flex-direction: column; background: #e9e6e1; color: var(--ink); font-family: var(--font, system-ui, sans-serif); }
    .pe-app button { font: inherit; color: inherit; }
    .pe-top { display: flex; align-items: center; gap: 4px; padding: 6px 10px; background: var(--surface, #fff); border-bottom: 1px solid var(--line); min-height: 48px; }
    .pe-name { font-weight: 600; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; flex: 1 1 auto; }
    .pe-ib { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-width: 36px; height: 36px; padding: 0 8px; border: 0; border-radius: 9px; background: transparent; cursor: pointer; white-space: nowrap; font-size: 13.5px; flex: none; }
    .pe-ib:hover { background: rgba(0,0,0,.06); }
    .pe-ib:disabled { opacity: .35; cursor: default; background: transparent; }
    .pe-ib.on { background: var(--ink); color: #fff; }
    .pe-zoom { font-size: 12.5px; min-width: 42px; text-align: center; font-variant-numeric: tabular-nums; }
    .pe-tools { display: flex; gap: 2px; padding: 4px 8px; background: var(--surface, #fff); border-bottom: 1px solid var(--line); overflow-x: auto; scrollbar-width: thin; }
    .pe-tools .pe-ib { flex-direction: column; height: 50px; min-width: 58px; gap: 2px; font-size: 11.5px; padding: 0 6px; }
    .pe-menu { position: fixed; z-index: 960; background: var(--surface, #fff); border: 1px solid var(--line); border-radius: 12px; box-shadow: 0 12px 32px rgba(0,0,0,.18); padding: 6px; min-width: 210px; max-height: 70vh; overflow: auto; }
    .pe-menu button { display: flex; width: 100%; align-items: center; gap: 10px; padding: 9px 10px; border: 0; background: transparent; border-radius: 8px; cursor: pointer; text-align: left; font-size: 14px; color: var(--ink); }
    .pe-menu button:hover, .pe-menu button.on { background: rgba(0,0,0,.06); }
    .pe-menu hr { border: 0; border-top: 1px solid var(--line); margin: 4px 0; }
    .pe-opts { display: flex; gap: 6px; align-items: center; padding: 6px 10px; background: #fbfaf7; border-bottom: 1px solid var(--line); overflow-x: auto; min-height: 44px; font-size: 13px; }
    .pe-opts:empty { display: none; }
    .pe-opts > * { flex: none; }
    .pe-opts .pe-lbl { color: var(--muted); white-space: nowrap; }
    .pe-opts select, .pe-opts input[type=text] { height: 32px; border: 1px solid var(--line); border-radius: 8px; background: #fff; padding: 0 6px; font-size: 13px; color: var(--ink); }
    .pe-opts input[type=color] { width: 32px; height: 32px; padding: 2px; border: 1px solid var(--line); border-radius: 8px; background: #fff; }
    .pe-opts input[type=range] { width: 90px; }
    .pe-opts .pe-sep { width: 1px; align-self: stretch; background: var(--line); margin: 0 4px; }
    .pe-opts .pe-warn { color: #b23d1b; white-space: nowrap; }
    .pe-body { flex: 1; display: flex; min-height: 0; position: relative; }
    .pe-thumbs { width: 150px; flex: none; overflow-y: auto; background: #f3f0ea; border-right: 1px solid var(--line); padding: 10px 8px; }
    .pe-app.no-thumbs .pe-thumbs { display: none; }
    .pe-th { position: relative; margin: 0 auto 12px; width: 120px; cursor: pointer; text-align: center; font-size: 12px; color: var(--muted); touch-action: none; user-select: none; }
    .pe-th .pe-thc { display: block; margin: 0 auto 4px; background: #fff; box-shadow: 0 1px 4px rgba(0,0,0,.18); outline: 2px solid transparent; border-radius: 2px; }
    .pe-th.cur .pe-thc { outline-color: var(--persimmon, #e0552e); }
    .pe-th.drag { opacity: .4; }
    .pe-th.drop-before::before { content: ''; position: absolute; left: 0; right: 0; top: -7px; height: 3px; background: var(--persimmon, #e0552e); border-radius: 2px; }
    .pe-th .pe-tha { position: absolute; top: 2px; right: 2px; display: none; }
    .pe-th:hover .pe-tha, .pe-th.cur .pe-tha { display: block; }
    .pe-th .pe-tha button { width: 26px; height: 26px; border: 0; border-radius: 7px; background: rgba(255,255,255,.95); box-shadow: 0 1px 3px rgba(0,0,0,.2); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; margin: 1px; }
    .pe-scroll { flex: 1; overflow: auto; position: relative; -webkit-overflow-scrolling: touch; }
    .pe-pages { padding: 18px 12px 60px; display: flex; flex-direction: column; align-items: center; min-width: min-content; }
    .pe-slot { position: relative; flex: none; }
    .pe-page { position: absolute; left: 50%; top: 50%; background: #fff; box-shadow: 0 2px 10px rgba(0,0,0,.16); transform-origin: center center; }
    .pe-page > canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
    .pe-layer { position: absolute; inset: 0; }
    .pe-hit { touch-action: pan-x pan-y; }
    .pe-app:not([data-tool=select]):not([data-tool=edittext]):not([data-tool=delimage]) .pe-hit { cursor: crosshair; }
    .pe-app[data-tool=text] .pe-hit { cursor: text; }
    .pe-app.pe-drawing .pe-hit { touch-action: none; }
    .pe-app.pe-drawing .pe-objs *, .pe-app.pe-drawing .pe-forms *, .pe-app.pe-drawing .pe-runs * { pointer-events: none !important; }
    .pe-runs, .pe-objs, .pe-forms { pointer-events: none; }
    .pe-forms .pe-fw { pointer-events: auto; }
    .pe-run { position: absolute; border-radius: 2px; cursor: text; }
    .pe-run:hover { outline: 1.5px dashed #1c7ed6; background: rgba(28,126,214,.08); }
    .pe-run.found { background: rgba(255, 212, 0, .45); }
    .pe-run.found.cur { background: rgba(255, 140, 0, .6); }
    .pe-imgbox { position: absolute; cursor: pointer; outline: 1.5px dashed #c92a2a; background: rgba(201,42,42,.06); pointer-events: auto; }
    .pe-imgbox:hover { background: rgba(201,42,42,.18); }
    .pe-imgbox.gone { background: repeating-linear-gradient(45deg, rgba(201,42,42,.3) 0 6px, rgba(255,255,255,.9) 6px 12px); }
    .pe-forms .pe-fw { position: absolute; box-sizing: border-box; border: 0; margin: 0; padding: 0 2px; background: rgba(28,126,214,.12); color: #000; font-family: Helvetica, Arial, sans-serif; outline: none; border-radius: 0; }
    .pe-forms .pe-fw:focus { background: rgba(28,126,214,.2); box-shadow: 0 0 0 1.5px #1c7ed6; }
    .pe-forms textarea.pe-fw { resize: none; line-height: 1.15; padding-top: 2px; }
    .pe-forms .pe-fw.pe-cb { display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; font-weight: 700; line-height: 1; }
    .pe-forms .pe-fw.pe-cb.round { border-radius: 50%; }
    .pe-forms .pe-fw.pe-sig { display: flex; align-items: center; justify-content: center; cursor: pointer; color: #1c7ed6; font-size: 11px; }
    .pe-forms .pe-fw.removed { display: none; }
    .pe-app.formedit .pe-forms .pe-fw { cursor: pointer; outline: 1.5px dashed #862e9c; background: rgba(134,46,156,.1); }
    .pe-app.formedit .pe-forms .pe-fw.removed { display: block; opacity: .5; background: repeating-linear-gradient(45deg, rgba(134,46,156,.25) 0 5px, transparent 5px 10px); }
    .pe-forms .pe-fw[disabled] { background: rgba(0,0,0,.04); }
    .pe-obj { position: absolute; box-sizing: border-box; touch-action: none; pointer-events: auto; }
    .pe-obj.sel { outline: 1.5px solid #1c7ed6; outline-offset: 1px; }
    .pe-obj.pass { pointer-events: none; }
    .pe-obj.pass svg * { pointer-events: none; }
    .pe-obj.pass svg .hitline { pointer-events: stroke; }
    .pe-obj.pass svg .hitfill { pointer-events: all; }
    .pe-txt { white-space: pre; line-height: 1.2; cursor: move; outline: none; min-width: 4px; }
    .pe-txt.wrap { white-space: pre-wrap; overflow-wrap: break-word; }
    .pe-txt[contenteditable=true] { cursor: text; outline: 1.5px dashed #1c7ed6; outline-offset: 1px; -webkit-user-select: text; user-select: text; }
    .pe-txt:empty::before { content: attr(data-ph); color: #9aa0a6; }
    .pe-obj img { width: 100%; height: 100%; display: block; pointer-events: none; user-select: none; -webkit-user-drag: none; }
    .pe-obj svg { position: absolute; overflow: visible; }
    .pe-hl { position: absolute; pointer-events: auto; }
    .pe-link { border: 1.5px dashed #1c7ed6; background: rgba(28,126,214,.08); }
    .pe-app:not([data-tool=link]) .pe-link.old { border-color: transparent; background: transparent; pointer-events: none; }
    .pe-note { cursor: pointer; }
    .pe-redact { background: #000; box-shadow: 0 0 0 1.5px #e03131; }
    .pe-redact.white { background: #fff; }
    .pe-cropwrap { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
    .pe-cropdraft { position: absolute; outline: 2px dashed #e0552e; box-shadow: 0 0 0 9999px rgba(40,30,20,.35); pointer-events: none; }
    .pe-txt.boxed { z-index: 0; }
    .pe-txt.boxed::after { content: ''; position: absolute; z-index: -1; inset: calc(-1 * var(--pad)); border: var(--bw) solid var(--bc); background: var(--bf); pointer-events: none; }
    .pe-nf { border: 1px dashed #862e9c; background: rgba(134,46,156,.08); color: #862e9c; font-size: 10px; display: flex; align-items: center; justify-content: center; overflow: hidden; white-space: nowrap; }
    .pe-stamp { display: flex; flex-direction: column; align-items: center; justify-content: center; border-style: solid; border-radius: 8px; font-family: Helvetica, Arial, sans-serif; font-weight: 700; text-transform: uppercase; line-height: 1.05; overflow: hidden; }
    .pe-stamp small { font-weight: 400; text-transform: none; }
    .pe-h { position: absolute; width: 14px; height: 14px; margin: -7px 0 0 -7px; background: #fff; border: 2px solid #1c7ed6; border-radius: 50%; z-index: 3; touch-action: none; pointer-events: auto; box-sizing: border-box; }
    .pe-ins { height: 24px; display: flex; align-items: center; justify-content: center; }
    .pe-ins button { opacity: 0; font-size: 12px; border: 1px dashed #999; background: rgba(255,255,255,.8); border-radius: 999px; padding: 1px 10px; cursor: pointer; }
    .pe-ins:hover button, .pe-ins button:focus { opacity: 1; }
    @media (hover: none) { .pe-ins button { opacity: .7; } }
    .pe-side { width: 300px; flex: none; background: var(--surface, #fff); border-left: 1px solid var(--line); overflow-y: auto; padding: 12px; font-size: 14px; }
    .pe-side h3 { margin: 0 0 10px; font-size: 15px; display: flex; align-items: center; justify-content: space-between; }
    .pe-side input[type=text], .pe-side textarea { width: 100%; box-sizing: border-box; border: 1px solid var(--line); border-radius: 8px; padding: 7px 8px; font: inherit; font-size: 14px; margin-bottom: 8px; }
    .pe-side label.pe-chk { display: flex; gap: 6px; align-items: center; margin: 4px 0 8px; font-size: 13px; }
    .pe-side .pe-row { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 8px; }
    .pe-side .pe-item { border: 1px solid var(--line); border-radius: 10px; padding: 8px 10px; margin-bottom: 8px; cursor: pointer; }
    .pe-side .pe-item small { color: var(--muted); display: block; }
    .pe-empty { color: var(--muted); font-size: 13px; }
    .pe-dlg-back { position: fixed; inset: 0; z-index: 980; background: rgba(20,18,15,.45); display: flex; align-items: center; justify-content: center; padding: 12px; }
    .pe-dlg { background: var(--surface, #fff); color: var(--ink); border-radius: 16px; box-shadow: 0 20px 50px rgba(0,0,0,.3); width: min(520px, 100%); max-height: calc(100vh - 24px); overflow: auto; padding: 16px; box-sizing: border-box; }
    .pe-dlg h2 { margin: 0 0 12px; font-size: 18px; }
    .pe-dlg label { display: block; font-size: 13px; color: var(--muted); margin: 8px 0 4px; }
    .pe-dlg label.pe-chk { display: flex; gap: 8px; align-items: center; color: var(--ink); font-size: 14px; }
    .pe-dlg input[type=text], .pe-dlg input[type=number], .pe-dlg select, .pe-dlg textarea { width: 100%; box-sizing: border-box; border: 1px solid var(--line); border-radius: 9px; padding: 8px 10px; font: inherit; font-size: 15px; background: #fff; color: var(--ink); }
    .pe-dlg .pe-btns { display: flex; gap: 8px; justify-content: flex-end; margin-top: 16px; flex-wrap: wrap; }
    .pe-tabs { display: flex; gap: 4px; margin-bottom: 12px; background: rgba(0,0,0,.06); padding: 4px; border-radius: 10px; }
    .pe-tabs button { flex: 1; border: 0; background: transparent; padding: 8px; border-radius: 8px; cursor: pointer; font-weight: 600; color: var(--ink); }
    .pe-tabs button.on { background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.12); }
    .pe-sigs { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
    .pe-sigs button { height: 64px; border: 1px solid var(--line); border-radius: 10px; background: #fff; cursor: pointer; overflow: hidden; white-space: nowrap; padding: 0 8px; }
    .pe-sigs button.on { border-color: #1c7ed6; box-shadow: 0 0 0 2px #1c7ed6 inset; }
    .pe-pad { display: block; width: 100%; aspect-ratio: 3 / 1; border: 1.5px dashed #bbb; border-radius: 10px; background: #fff; touch-action: none; cursor: crosshair; box-sizing: border-box; }
    .pe-saved { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
    .pe-saved > div { position: relative; }
    .pe-saved button.pe-use { height: 56px; width: 130px; border: 1px solid var(--line); border-radius: 10px; background: #fff; cursor: pointer; padding: 4px; }
    .pe-saved img { max-width: 100%; max-height: 100%; }
    .pe-saved .pe-x { position: absolute; top: -6px; right: -6px; width: 22px; height: 22px; border-radius: 50%; border: 0; background: #444; color: #fff; cursor: pointer; font-size: 12px; line-height: 22px; padding: 0; }
    .pe-swatches { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
    .pe-swatches button { width: 26px; height: 26px; border-radius: 50%; border: 2px solid #fff; box-shadow: 0 0 0 1px #bbb; cursor: pointer; padding: 0; }
    .pe-swatches button.on { box-shadow: 0 0 0 2px #1c7ed6; }
    .pe-stamp-prev { display: flex; justify-content: center; padding: 14px; background: #f7f7f5; border-radius: 10px; margin-top: 10px; }
    .pe-busy { position: absolute; inset: 0; z-index: 970; background: rgba(255,255,255,.7); display: flex; align-items: center; justify-content: center; gap: 10px; font-weight: 600; }
    .pe-popup { position: absolute; z-index: 5; width: 220px; background: #fff8c5; border: 1px solid #e0c97a; border-radius: 8px; box-shadow: 0 6px 18px rgba(0,0,0,.2); padding: 6px; pointer-events: auto; }
    .pe-popup textarea { width: 100%; box-sizing: border-box; height: 80px; border: 0; background: transparent; font: inherit; font-size: 13px; resize: vertical; outline: none; color: #222; }
    .pe-popup .pe-row { display: flex; justify-content: space-between; align-items: center; gap: 4px; font-size: 11px; color: #7a6a2a; }
    @media (max-width: 899px) { .pe-side { position: absolute; right: 0; top: 0; bottom: 0; z-index: 20; box-shadow: -8px 0 24px rgba(0,0,0,.15); width: min(320px, 92vw); } .pe-thumbs { position: absolute; left: 0; top: 0; bottom: 0; z-index: 20; box-shadow: 8px 0 24px rgba(0,0,0,.15); } .pe-hide-sm { display: none; } }
  `);

  /* ------------------------------------------------------------------ *
   * Small helpers
   * ------------------------------------------------------------------ */
  const uid = (() => { let n = 0; return (p) => (p || 'o') + Date.now().toString(36) + (++n).toString(36); })();
  const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
  const svg = (tag, attrs, kids) => { const e = document.createElementNS(SVGNS, tag); for (const k in attrs || {}) if (attrs[k] != null) e.setAttribute(k, attrs[k]); (kids || []).forEach((c) => e.appendChild(c)); return e; };
  const btn = (icon, label, onClick, o) => { o = o || {}; return h('button', { type: 'button', class: 'pe-ib' + (o.cls ? ' ' + o.cls : ''), title: o.title || label, 'aria-label': o.title || label, onClick }, icon ? PW.icon(icon, o.size || 18) : null, label && !o.iconOnly ? h('span', null, label) : null); };
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage full or blocked */ } };
  const todayStr = (fmt) => {
    const d = new Date(), p = (n) => String(n).padStart(2, '0'), mon = d.toLocaleString('en', { month: 'short' });
    switch (fmt) {
      case 'iso': return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
      case 'us': return p(d.getMonth() + 1) + '/' + p(d.getDate()) + '/' + d.getFullYear();
      case 'time': return d.getDate() + ' ' + mon + ' ' + d.getFullYear() + ', ' + p(d.getHours()) + ':' + p(d.getMinutes());
      case 'none': return '';
      default: return d.getDate() + ' ' + mon + ' ' + d.getFullYear();
    }
  };
  async function canvasBytes(c, type) { const b = await PW.encode(c, type === 'image/jpeg' ? 'jpeg' : 'png', { quality: 0.9 }); return new Uint8Array(await b.arrayBuffer()); }
  function trimCanvas(c) {
    const W = c.width, H = c.height, d = PW.ctx2d(c, true).getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    const pad = 4; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
    const out = PW.createCanvas(x1 - x0 + 1, y1 - y0 + 1); PW.ctx2d(out).drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    return out;
  }
  /** Picture file -> { bytes, mime, w, h } that pdf-lib can embed (PNG or JPEG), at most 2400 px a side. */
  async function imageAsset(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const isPng = bytes[0] === 0x89 && bytes[1] === 0x50, isJpg = bytes[0] === 0xff && bytes[1] === 0xd8;
    const img = await PW.loadImageElement(file);
    const w = img.naturalWidth || img.width, hh = img.naturalHeight || img.height;
    if (!w || !hh) throw new Error('This picture could not be read.');
    // a JPEG with EXIF may be turned by its camera; redraw it so it shows as the browser shows it
    const exif = isJpg && /Exif/.test(String.fromCharCode.apply(null, bytes.subarray(0, 64)));
    if ((isPng || isJpg) && !exif && Math.max(w, hh) <= 2400 && bytes.length < 6e6) return { bytes, mime: isPng ? 'image/png' : 'image/jpeg', w, h: hh };
    const s = Math.min(1, 2400 / Math.max(w, hh)), c = PW.createCanvas(Math.round(w * s), Math.round(hh * s)); PW.ctx2d(c).drawImage(img, 0, 0, c.width, c.height);
    const alpha = isPng || /png|gif|webp|svg|tiff/i.test(file.type || '') || /\.tiff?$/i.test(file.name || '');
    return { bytes: await canvasBytes(c, alpha ? 'image/png' : 'image/jpeg'), mime: alpha ? 'image/png' : 'image/jpeg', w: c.width, h: c.height };
  }

  /* ------------------------------------------------------------------ *
   * Saved session (IndexedDB), so unsaved edits come back after a closed tab
   * ------------------------------------------------------------------ */
  const idb = {
    open() { return new Promise((res, rej) => { if (!window.indexedDB) return rej(new Error('no db')); const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
    async get() { try { const db = await this.open(); return await new Promise((res) => { const t = db.transaction(STORE).objectStore(STORE).get('last'); t.onsuccess = () => res(t.result || null); t.onerror = () => res(null); }); } catch (e) { return null; } },
    async put(v) { try { const db = await this.open(); await new Promise((res) => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(v, 'last'); t.oncomplete = res; t.onerror = res; }); } catch (e) { /* private mode */ } },
    async clear() { try { const db = await this.open(); await new Promise((res) => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).delete('last'); t.oncomplete = res; t.onerror = res; }); } catch (e) { /* ignore */ } },
  };

  /* ------------------------------------------------------------------ *
   * Dialogs
   * ------------------------------------------------------------------ */
  /** buttons: [[label, value or function returning a value (undefined keeps it open), primary]]. ctl.close(v) closes it from outside. */
  function dialog(title, body, buttons, ctl) {
    return new Promise((resolve) => {
      let done = false;
      const close = (v) => { if (done) return; done = true; back.remove(); document.removeEventListener('keydown', key, true); resolve(v); };
      const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(null); } };
      const dlg = h('div', { class: 'pe-dlg', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('h2', null, title), body,
        h('div', { class: 'pe-btns' }, (buttons || [['Cancel', null], ['OK', true, true]]).map(([label, val, primary]) =>
          h('button', { type: 'button', class: 'btn ' + (primary ? 'btn-primary' : 'btn-ghost'), onClick: async () => { const v = typeof val === 'function' ? await val() : val; if (v !== undefined) close(v); } }, label))));
      const back = h('div', { class: 'pe-dlg-back', onClick: (e) => { if (e.target === back) close(null); } }, dlg);
      if (ctl) ctl.close = close;
      document.addEventListener('keydown', key, true);
      document.body.appendChild(back);
      if (PW.overlay) PW.overlay(back, () => close(null)); // the phone's back button cancels it
      const first = dlg.querySelector('input[type=text], textarea'); if (first) setTimeout(() => first.focus(), 30);
    });
  }
  const field = (label, input) => [h('label', null, label), input];
  const swatchPicker = (value, onPick) => {
    const wrap = h('div', { class: 'pe-swatches' });
    const paint = (v) => { PW.clear(wrap); SWATCHES.forEach((c) => wrap.appendChild(h('button', { type: 'button', class: c === v ? 'on' : '', style: { background: c }, title: c, onClick: () => { onPick(c); paint(c); } }))); const ci = h('input', { type: 'color', value: v, title: 'Other colour', onInput: () => onPick(ci.value) }); wrap.appendChild(ci); };
    paint(value); return wrap;
  };

  /** Signature dialog: type, draw or upload. Resolves with { bytes, mime, w, h } of a trimmed PNG, or null. */
  async function signatureDialog() {
    const st = { tab: 'type', name: '', style: 0, colour: '#10238a', mode: 'transparent' };
    let saved = []; try { saved = JSON.parse(lsGet(SIG_KEY, '[]')); } catch (e) { saved = []; }
    try { await Promise.all([document.fonts.load('600 40px "Caveat"'), document.fonts.load('italic 300 40px "Fraunces"')]); } catch (e) { /* fonts optional */ }
    let upImg = null, strokes = [], drawing = null, picked = null;
    const ctl = {};
    const body = h('div');
    const pad = h('canvas', { class: 'pe-pad', width: 900, height: 300 });
    const padPaint = () => { const x = PW.ctx2d(pad); x.clearRect(0, 0, pad.width, pad.height); x.strokeStyle = st.colour; x.lineWidth = 6; x.lineCap = 'round'; x.lineJoin = 'round'; strokes.forEach((s) => { x.beginPath(); s.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); if (s.length === 1) x.lineTo(s[0][0] + 0.1, s[0][1]); x.stroke(); }); };
    const padPt = (e) => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * pad.width / r.width, (e.clientY - r.top) * pad.height / r.height]; };
    pad.addEventListener('pointerdown', (e) => { e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch (_) {} drawing = [padPt(e)]; strokes.push(drawing); padPaint(); });
    pad.addEventListener('pointermove', (e) => { if (!drawing) return; drawing.push(padPt(e)); padPaint(); });
    const endDraw = () => { drawing = null; }; pad.addEventListener('pointerup', endDraw); pad.addEventListener('pointercancel', endDraw);
    const sigCanvas = () => {
      if (st.tab === 'type') {
        const s = SIG_STYLES[st.style], text = st.name.trim(); if (!text) return null;
        const c = PW.createCanvas(1400, 320), x = PW.ctx2d(c); x.fillStyle = st.colour; x.textBaseline = 'middle';
        let size = 150; x.font = s[2] + ' ' + size + 'px ' + s[1];
        while (x.measureText(text).width > 1340 && size > 30) { size -= 6; x.font = s[2] + ' ' + size + 'px ' + s[1]; }
        x.fillText(text, 20, 165); return trimCanvas(c);
      }
      if (st.tab === 'draw') { if (!strokes.length) return null; padPaint(); return trimCanvas(pad); }
      if (st.tab === 'upload' && upImg) {
        const s = Math.min(1, 1600 / Math.max(upImg.naturalWidth, upImg.naturalHeight)), c = PW.createCanvas(Math.round(upImg.naturalWidth * s), Math.round(upImg.naturalHeight * s)), x = PW.ctx2d(c, true);
        x.drawImage(upImg, 0, 0, c.width, c.height);
        if (st.mode === 'original') return c;
        const id = x.getImageData(0, 0, c.width, c.height), d = id.data, cut = st.mode === 'strong' ? 170 : 215;
        for (let i = 0; i < d.length; i += 4) { const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; if (l > cut) d[i + 3] = 0; else if (l > cut - 40) d[i + 3] = Math.round(d[i + 3] * (cut - l) / 40); }
        x.putImageData(id, 0, 0);
        return trimCanvas(c);
      }
      return null;
    };
    const paint = () => {
      PW.clear(body);
      if (saved.length) body.appendChild(h('div', null, h('label', null, 'Your saved signatures'), h('div', { class: 'pe-saved' }, saved.map((s, i) => h('div', null,
        h('button', { type: 'button', class: 'pe-use', title: 'Use this signature', onClick: () => { picked = s; ctl.close('saved'); } }, h('img', { src: s, alt: 'Saved signature ' + (i + 1) })),
        h('button', { type: 'button', class: 'pe-x', title: 'Forget this signature', onClick: () => { saved.splice(i, 1); lsSet(SIG_KEY, JSON.stringify(saved)); paint(); } }, '×'))))));
      body.appendChild(h('div', { class: 'pe-tabs' }, [['type', 'Type'], ['draw', 'Draw'], ['upload', 'Upload']].map(([k, l]) => h('button', { type: 'button', class: st.tab === k ? 'on' : '', onClick: () => { st.tab = k; paint(); } }, l))));
      if (st.tab === 'type') {
        const grid = h('div', { class: 'pe-sigs' }, SIG_STYLES.map((s, i) => h('button', { type: 'button', class: i === st.style ? 'on' : '', style: { font: s[2] + ' 28px ' + s[1], color: st.colour }, title: s[0], onClick: () => { st.style = i; paint(); } }, st.name || 'Your name')));
        const inp = h('input', { type: 'text', value: st.name, placeholder: 'Type your name', onInput: () => { st.name = inp.value; grid.querySelectorAll('button').forEach((b) => { b.textContent = st.name || 'Your name'; }); } });
        body.append(...field('Your name', inp), h('label', null, 'Style'), grid);
        setTimeout(() => { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }, 30);
      } else if (st.tab === 'draw') {
        body.append(h('label', null, 'Draw with your finger, pen or mouse'), pad, h('div', { style: { marginTop: '8px' } }, h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => { strokes = []; padPaint(); } }, PW.icon('eraser', 16), 'Clear')));
        padPaint();
      } else {
        const prev = h('div', { style: { minHeight: '80px', background: 'repeating-conic-gradient(#eee 0 25%, #fff 0 50%) 0 0 / 14px 14px', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: '8px', padding: '6px' } });
        const showPrev = () => { PW.clear(prev); const c = sigCanvas(); if (c) { c.style.maxWidth = '100%'; c.style.maxHeight = '120px'; prev.appendChild(c); } else prev.appendChild(h('span', { class: 'pe-empty' }, upImg ? 'Nothing was left after removing the background. Try keeping the picture as it is.' : 'Choose a photo or scan of your signature.')); };
        body.append(
          h('button', { type: 'button', class: 'btn btn-soft', onClick: async () => { const [f] = await PW.ui.pickFiles({ accept: 'image/*' }); if (!f) return; try { upImg = await PW.loadImageElement(f); showPrev(); } catch (e) { PW.toast('This picture could not be read.', 'error'); } } }, PW.icon('upload', 16), 'Choose a picture'),
          h('label', null, 'Background'),
          h('select', { onChange: (e) => { st.mode = e.target.value; showPrev(); } }, [['transparent', 'Remove white background'], ['strong', 'Remove background (stronger)'], ['original', 'Keep the picture as it is']].map(([v, l]) => h('option', { value: v, selected: st.mode === v }, l))),
          prev);
        showPrev();
      }
      if (st.tab !== 'upload') body.append(h('label', null, 'Colour'), swatchPicker(st.colour, (c) => { st.colour = c; if (st.tab === 'draw') padPaint(); else paint(); }));
      body.append(h('label', { class: 'pe-chk' }, h('input', { type: 'checkbox', class: 'pe-keep', checked: true }), 'Keep it on this device for next time'));
    };
    paint();
    let made = null;
    const v = await dialog('Your signature', body, [['Cancel', null], ['Use signature', () => {
      made = sigCanvas();
      if (!made) { PW.toast(st.tab === 'type' ? 'Type your name first.' : st.tab === 'draw' ? 'Draw your signature first.' : 'Choose a picture first.', 'error'); return undefined; }
      return 'new';
    }, true]], ctl);
    if (!v) return null;
    let c = made;
    if (v === 'saved') { const img = await PW.loadImageElement(picked); c = PW.createCanvas(img.naturalWidth, img.naturalHeight); PW.ctx2d(c).drawImage(img, 0, 0); }
    else {
      const keep = body.querySelector('.pe-keep');
      if (keep && keep.checked) {
        const s = Math.min(1, 600 / c.width), small = PW.createCanvas(Math.max(1, Math.round(c.width * s)), Math.max(1, Math.round(c.height * s))); PW.ctx2d(small).drawImage(c, 0, 0, small.width, small.height);
        const url = small.toDataURL('image/png');
        saved = [url].concat(saved.filter((x) => x !== url)).slice(0, 4);
        lsSet(SIG_KEY, JSON.stringify(saved));
      }
    }
    return { bytes: await canvasBytes(c, 'image/png'), mime: 'image/png', w: c.width, h: c.height };
  }

  /* ------------------------------------------------------------------ *
   * The editor
   * ------------------------------------------------------------------ */
  async function openEditor(src, opts) {
    opts = opts || {};
    const E = PW.pdfEdit, L = await PW.lib('pdflib'), lib = await PW.lib('pdfjs');
    if (!PW.tools['pdf-to-images']) await PW.loadScript('tools/pdf-to-images.js');
    const view = PW.tools['pdf-to-images'].kit;
    let vdoc;
    try { vdoc = await view.openPdf(src.bytes, { askPassword: opts.askPassword }); }
    catch (e) { if (e && (e.cancelled || e.name === 'PasswordException' || /password/i.test(e.message || ''))) throw new Error('This PDF needs its password, so it cannot be opened here.'); throw e; }
    let ldoc;
    try { ldoc = await L.PDFDocument.load(src.bytes, { updateMetadata: false }); }
    catch (e) { try { vdoc.destroy(); } catch (e2) { /* ignore */ } throw new Error(/encrypt/i.test(String(e && e.message)) ? 'This PDF is locked against changes. Unlock it first with Unlock PDF.' : 'This PDF could not be read for editing. It may be damaged.'); }

    const S = {
      name: src.name, base: src.base, bytes: src.bytes,
      pages: [], objs: [], fields: {}, fieldEdits: {}, delAnnots: [], annotEdits: {}, delImages: {}, attachments: [], info: {},
      assets: {}, tool: 'select', sel: null, editing: null, zoom: 1, undo: [], redo: [], showAnnots: true, side: null, formEdit: false,
      text: { font: 'helv', size: 12, color: '#000000', bold: false, italic: false, underline: false, align: 'left' },
      shape: { stroke: '#c92a2a', fill: '', lw: 2, opacity: 1 },
      ink: { color: '#1c7ed6', lw: 2, opacity: 1 }, hlColor: '#ffd400', lineColor: '#c92a2a',
      mark: { kind: 'check', size: 14, color: '#000000' }, whiteColor: '#ffffff', redactFill: '#000000', cropDraft: null, pendingPlace: null,
      srcSize: [], runs: {}, images: {}, find: { q: '', rep: '', mc: false, hits: [], cur: -1 },
    };
    for (let i = 0; i < vdoc.numPages; i++) {
      const p = await vdoc.getPage(i + 1), vp = p.getViewport({ scale: 1 });
      S.srcSize.push([vp.width, vp.height]);
      S.pages.push({ key: 'p' + i, src: i, rot: 0 });
    }
    S.fieldsInfo = E.readFields(L, ldoc);
    S.annotsInfo = E.readAnnots(L, ldoc);
    S.fieldsInfo.forEach((f) => { if (['text', 'checkbox', 'radio', 'dropdown', 'list'].includes(f.type)) S.fields[f.name] = clone(f.value == null ? '' : f.value); });
    S.initialFields = clone(S.fields);
    // existing links become objects you can change; a changed or deleted one replaces the original
    S.annotsInfo.filter((a) => a.kind === 'link').forEach((a) => S.objs.push({ id: uid('l'), page: 'p' + a.page, type: 'link', x: a.x, y: a.y, w: a.w, h: a.h, kind: a.url ? (/^mailto:/i.test(a.url) ? 'email' : /^tel:/i.test(a.url) ? 'phone' : 'url') : 'page', value: a.url ? a.url.replace(/^(mailto|tel):/i, '') : (a.dest != null ? a.dest + 1 : ''), target: a.dest != null ? 'p' + a.dest : null, orig: a.ref }));
    if (opts.restore) { SNAP.forEach((k) => { if (opts.restore.state[k] !== undefined) S[k] = opts.restore.state[k]; }); S.assets = opts.restore.assets || {}; }

    /* ---------------- layout ---------------- */
    const pagesEl = h('div', { class: 'pe-pages' });
    const scroll = h('div', { class: 'pe-scroll' }, pagesEl);
    const thumbs = h('div', { class: 'pe-thumbs', 'aria-label': 'Pages' });
    const side = h('div', { class: 'pe-side', hidden: true });
    const optsBar = h('div', { class: 'pe-opts' });
    const toolsBar = h('div', { class: 'pe-tools', role: 'toolbar', 'aria-label': 'Editing tools' });
    const undoB = btn('undo-2', 'Undo', () => undo(), { iconOnly: true, title: 'Undo (Ctrl+Z)' });
    const redoB = btn('redo-2', 'Redo', () => redo(), { iconOnly: true, title: 'Redo (Ctrl+Y)' });
    const zoomLbl = h('span', { class: 'pe-zoom' }, '100%');
    const saveB = h('button', { type: 'button', class: 'btn btn-primary btn-sm', onClick: () => save() }, PW.icon('download', 16), h('span', null, 'Download'));
    const top = h('div', { class: 'pe-top' },
      btn('x', 'Close', () => close(), { iconOnly: true, title: 'Close the editor' }),
      btn('panels-top-left', 'Pages', () => { app.classList.toggle('no-thumbs'); if (!app.classList.contains('no-thumbs')) paintThumbs(); }, { iconOnly: true, title: 'Show or hide pages' }),
      h('span', { class: 'pe-name', title: S.name }, S.name),
      undoB, redoB,
      btn('zoom-out', 'Zoom out', () => setZoom(S.zoom / 1.2), { iconOnly: true }), zoomLbl, btn('zoom-in', 'Zoom in', () => setZoom(S.zoom * 1.2), { iconOnly: true }),
      btn('maximize', 'Fit width', () => setZoom(fitZoom()), { iconOnly: true, cls: 'pe-hide-sm' }),
      saveB);
    const app = h('div', { class: 'pe-app', 'data-tool': 'select' }, top, toolsBar, optsBar, h('div', { class: 'pe-body' }, thumbs, scroll, side));
    if (window.innerWidth < 900) app.classList.add('no-thumbs');
    document.body.appendChild(app); document.body.classList.add('pe-open');

    /* ---------------- toolbar ---------------- */
    let menuEl = null;
    const closeMenu = () => { if (menuEl) { menuEl.remove(); menuEl = null; } };
    const menu = (anchor, items) => {
      closeMenu();
      menuEl = h('div', { class: 'pe-menu', role: 'menu' }, items.map((it) => it === '-' ? h('hr') : h('button', { type: 'button', role: 'menuitem', class: it.on ? 'on' : '', onClick: () => { closeMenu(); it.run(); } }, PW.icon(it.icon, 18), it.label)));
      document.body.appendChild(menuEl);
      const r = anchor.getBoundingClientRect(), mw = menuEl.offsetWidth;
      menuEl.style.left = Math.max(6, Math.min(window.innerWidth - mw - 6, r.left)) + 'px'; menuEl.style.top = (r.bottom + 4) + 'px';
      const m = menuEl;
      setTimeout(() => document.addEventListener('pointerdown', function off(e) { if (menuEl === m && !m.contains(e.target)) closeMenu(); document.removeEventListener('pointerdown', off, true); }, true), 0);
    };
    const T = (icon, label, items) => {
      const b = btn(icon, label, null);
      b.addEventListener('click', () => { const r = items(); if (Array.isArray(r)) menu(b, r); });
      b.dataset.group = label; toolsBar.appendChild(b); return b;
    };
    const tool = (id, label, icon) => ({ icon, label, on: S.tool === id, run: () => setTool(id) });
    const stopFormEdit = () => { S.formEdit = false; app.classList.remove('formedit'); };
    T('type', 'Text', () => [tool('text', 'Add text', 'type'), tool('edittext', 'Change the PDF’s text', 'text-cursor-input'), '-', { icon: 'replace', label: 'Find and replace', run: () => openSide('find') }]);
    T('link', 'Links', () => { setTool('link'); });
    T('form', 'Forms', () => [
      { icon: 'pen', label: 'Fill in the form', on: S.tool === 'select' && !S.formEdit, run: () => { stopFormEdit(); setTool('select'); } },
      '-', tool('f-text', 'Text box', 'text-cursor-input'), tool('f-multiline', 'Text box with many lines', 'align-left'), tool('f-checkbox', 'Check box', 'square'), tool('f-radio', 'Radio button', 'circle-dot'), tool('f-dropdown', 'Drop-down list', 'chevron-down'), tool('f-list', 'List box', 'list'), tool('f-signature', 'Signature box', 'signature'),
      '-', { icon: 'sliders-horizontal', label: S.formEdit ? 'Stop changing fields' : 'Change or remove fields', on: S.formEdit, run: () => { const on = !S.formEdit; setTool('select'); S.formEdit = on; app.classList.toggle('formedit', on); paintAllLayers(); paintOpts(); if (on) PW.toast('Tap a field to change or remove it.'); } },
      { icon: 'list-ordered', label: 'List of form fields', run: () => openSide('fields') }]);
    T('image', 'Images', () => [{ icon: 'image-plus', label: 'Add a picture', run: () => pickImage() }, tool('delimage', 'Remove a picture in the PDF', 'image-off'), '-', { icon: 'stamp', label: 'Stamp', run: () => stampDialog() }]);
    T('signature', 'Sign', () => { signNow(); });
    T('square', 'Whiteout', () => { setTool('whiteout'); });
    T('eye-off', 'Redact', () => [tool('redact', 'Black out an area for good', 'square'), { icon: 'search', label: 'Black out every match of a word', run: () => { S.side = null; openSide('find'); } }]);
    T('highlighter', 'Annotate', () => [tool('highlight', 'Highlight', 'highlighter'), tool('strike', 'Strike out', 'strikethrough'), tool('underline', 'Underline', 'underline'), tool('ink', 'Freehand', 'pen-tool'), tool('eraser', 'Eraser for freehand', 'eraser'), tool('note', 'Comment', 'message-square-plus'), tool('mark', 'Tick, cross or dot', 'check'), '-',
      { icon: 'quote', label: 'All comments', run: () => openSide('comments') },
      { icon: S.showAnnots ? 'eye-off' : 'eye', label: S.showAnnots ? 'Hide the PDF’s own notes' : 'Show the PDF’s own notes', run: () => { S.showAnnots = !S.showAnnots; rerenderAll(); } }]);
    T('shapes', 'Shapes', () => [tool('rect', 'Rectangle', 'square'), tool('ellipse', 'Ellipse', 'circle'), tool('line', 'Line', 'minus'), tool('arrow', 'Arrow', 'arrow-up-right')]);
    T('files', 'Pages', () => {
      const k = curKey(), at = S.pages.findIndex((p) => p.key === k), e = S.pages[at];
      return [{ icon: 'between-horizontal-start', label: 'Add a blank page before this one', run: () => insertBlank(at) },
        { icon: 'between-horizontal-end', label: 'Add a blank page after this one', run: () => insertBlank(at + 1) },
        { icon: 'file-plus', label: 'Add a blank page at the end', run: () => insertBlank(S.pages.length) },
        { icon: 'files', label: 'Add pages from a PDF or pictures…', run: () => pickInsert(at + 1) }, '-',
        tool('crop', 'Crop pages', 'crop'), e && e.crop ? { icon: 'x', label: 'Remove the crop on this page', run: () => setCrop([k], null) } : null,
        S.pages.some((p) => p.crop) ? { icon: 'x', label: 'Remove every crop', run: () => setCrop(S.pages.map((p) => p.key), null) } : null, '-',
        { icon: 'rotate-cw', label: 'Turn this page', run: () => turnPage(k, 90) }, { icon: 'copy', label: 'Copy this page', run: () => dupPage(k) }, { icon: 'trash-2', label: 'Delete this page', run: () => delPage(k) }, '-',
        { icon: 'panels-top-left', label: 'Show pages to move them', run: () => { app.classList.remove('no-thumbs'); paintThumbs(); } }].filter(Boolean);
    });
    T('paperclip', 'More', () => [{ icon: 'paperclip', label: 'Attach a file', run: () => attachFile() }, { icon: 'files', label: 'Attachments', run: () => openSide('attach') }, { icon: 'file-text', label: 'Title and author', run: () => infoDialog() }]);
    T('mouse-pointer-2', 'Select', () => { stopFormEdit(); setTool('select'); });

    const groupOf = (t) => ({ text: 'Text', edittext: 'Text', link: 'Links', delimage: 'Images', whiteout: 'Whiteout', redact: 'Redact', crop: 'Pages', eraser: 'Annotate', highlight: 'Annotate', strike: 'Annotate', underline: 'Annotate', ink: 'Annotate', note: 'Annotate', mark: 'Annotate', rect: 'Shapes', ellipse: 'Shapes', line: 'Shapes', arrow: 'Shapes', select: S.formEdit ? 'Forms' : 'Select', place: 'Images' }[t] || (FIELD_TOOLS[t] ? 'Forms' : ''));
    function setTool(t) {
      if (S.editing) stopEditing();
      if (t !== 'place') S.pendingPlace = null;
      if (t !== 'crop' && S.cropDraft) S.cropDraft = null;
      S.tool = t; if (t !== 'select') { select(null); stopFormEdit(); }
      app.dataset.tool = t;
      app.classList.toggle('pe-drawing', DRAG_TOOLS.has(t) || !!FIELD_TOOLS[t] || ['note', 'mark', 'place', 'eraser'].includes(t));
      if (t === 'edittext' || t === 'highlight' || t === 'underline' || t === 'strike') loadAllRuns();
      if (t === 'delimage') loadAllImages();
      toolsBar.querySelectorAll('.pe-ib').forEach((b) => b.classList.toggle('on', b.dataset.group === groupOf(t)));
      paintOpts(); paintAllLayers();
    }

    /* ---------------- history ---------------- */
    const snap = () => JSON.stringify(SNAP.reduce((o, k) => { o[k] = S[k]; return o; }, {}));
    let lastSnap = null;
    function before() { lastSnap = snap(); }
    function commit() { const s = snap(); if (lastSnap && s !== lastSnap) { S.undo.push(lastSnap); if (S.undo.length > 200) S.undo.shift(); S.redo = []; } lastSnap = null; }
    function change(fn) { before(); fn(); commit(); afterChange(); }
    function restoreSnap(s) { const o = JSON.parse(s); SNAP.forEach((k) => { S[k] = o[k]; }); }
    function undo() { if (S.editing) stopEditing(); if (!S.undo.length) return; S.redo.push(snap()); restoreSnap(S.undo.pop()); S.sel = null; afterChange(); }
    function redo() { if (S.editing) stopEditing(); if (!S.redo.length) return; S.undo.push(snap()); restoreSnap(S.redo.pop()); S.sel = null; afterChange(); }
    let saveTimer = null;
    function afterChange() {
      undoB.disabled = !S.undo.length; redoB.disabled = !S.redo.length;
      syncPages(); paintAllLayers(); if (!app.classList.contains('no-thumbs')) paintThumbs(); paintOpts(); if (S.side) paintSide();
      clearTimeout(saveTimer); saveTimer = setTimeout(autosave, 1200);
    }
    const dirty = () => S.undo.length > 0 || JSON.stringify(S.fields) !== JSON.stringify(S.initialFields);
    async function autosave() {
      if (!dirty()) return;
      const assets = {}; for (const k in S.assets) assets[k] = { bytes: S.assets[k].bytes, mime: S.assets[k].mime };
      await idb.put({ name: S.name, base: S.base, bytes: S.bytes, when: Date.now(), state: JSON.parse(snap()), assets });
    }

    /* ---------------- pages ---------------- */
    const pvs = new Map();
    const sizeOf = (entry) => { const s = entry.src != null ? S.srcSize[entry.src] : [entry.w || 595.28, entry.h || 841.89]; return { vw: s[0], vh: s[1] }; };
    const io = 'IntersectionObserver' in window ? new IntersectionObserver((ents) => ents.forEach((en) => { const pv = en.target._pv; if (pv) { pv.visible = en.isIntersecting; if (en.isIntersecting) renderPv(pv); } }), { root: scroll, rootMargin: '600px 0px' }) : null;
    function makePv(entry) {
      const pv = { entry, key: entry.key, token: 0, rz: 0 };
      pv.canvas = h('canvas');
      pv.hit = h('div', { class: 'pe-layer pe-hit' });
      pv.runs = h('div', { class: 'pe-layer pe-runs' });
      pv.forms = h('div', { class: 'pe-layer pe-forms' });
      pv.objsEl = h('div', { class: 'pe-layer pe-objs' });
      pv.page = h('div', { class: 'pe-page' }, pv.canvas, pv.hit, pv.runs, pv.forms, pv.objsEl);
      pv.slot = h('div', { class: 'pe-slot', 'data-key': entry.key }, pv.page);
      pv.slot._pv = pv;
      pv.ins = h('div', { class: 'pe-ins' }, h('button', { type: 'button', onClick: () => insertBlank(S.pages.findIndex((p) => p.key === pv.key) + 1) }, '+ Insert page here'));
      bindPage(pv);
      if (io) io.observe(pv.slot); else pv.visible = true;
      return pv;
    }
    function layoutPv(pv) {
      const { vw, vh } = sizeOf(pv.entry), z = S.zoom, rot = pv.entry.rot || 0, sideways = rot % 180 !== 0;
      pv.vw = vw; pv.vh = vh;
      pv.page.style.width = vw * z + 'px'; pv.page.style.height = vh * z + 'px';
      pv.page.style.transform = 'translate(-50%, -50%) rotate(' + rot + 'deg)';
      const c = pv.entry.crop; // a cropped page shows only the part it keeps
      pv.page.style.clipPath = c ? 'inset(' + [c.y, vw - c.x - c.w, vh - c.y - c.h, c.x].map((v) => Math.max(0, v) * z + 'px').join(' ') + ')' : '';
      pv.slot.style.width = (sideways ? vh : vw) * z + 'px'; pv.slot.style.height = (sideways ? vw : vh) * z + 'px';
    }
    function syncPages() {
      const keys = new Set(S.pages.map((p) => p.key));
      for (const [k, pv] of pvs) if (!keys.has(k)) { if (io) io.unobserve(pv.slot); pv.slot.remove(); pv.ins.remove(); pvs.delete(k); }
      let prev = null;
      S.pages.forEach((entry) => {
        let pv = pvs.get(entry.key);
        if (!pv) { pv = makePv(entry); pvs.set(entry.key, pv); }
        pv.entry = entry; layoutPv(pv);
        const want = prev ? prev.ins.nextSibling : pagesEl.firstChild;
        if (want !== pv.slot) pagesEl.insertBefore(pv.slot, want);
        if (pv.slot.nextSibling !== pv.ins) pagesEl.insertBefore(pv.ins, pv.slot.nextSibling);
        prev = pv;
      });
      if (!io) pvs.forEach(renderPv);
    }
    async function renderPv(pv) {
      if (!pv.visible) return;
      const z = S.zoom, mode = S.showAnnots ? 'on' : 'off';
      if (pv.rz === z && pv.rmode === mode && pv.rsrc === pv.entry.src) return;
      const token = ++pv.token; pv.rz = z; pv.rmode = mode; pv.rsrc = pv.entry.src;
      if (pv.entry.src == null) return;
      try {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const page = await vdoc.getPage(pv.entry.src + 1);
        let scale = z * dpr; const vp0 = page.getViewport({ scale });
        scale *= Math.min(1, Math.sqrt(16e6 / (vp0.width * vp0.height)));
        const vp = page.getViewport({ scale });
        const c = PW.createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
        await page.render({ canvasContext: PW.ctx2d(c), viewport: vp, background: '#ffffff', annotationMode: S.showAnnots ? lib.AnnotationMode.ENABLE_FORMS : lib.AnnotationMode.DISABLE }).promise;
        if (token !== pv.token) return;
        pv.page.replaceChild(c, pv.canvas); pv.canvas = c; pv.rendered = true;
      } catch (e) { if (token === pv.token) { pv.rz = 0; console.warn('page render', e); } }
    }
    function rerenderAll() { pvs.forEach((pv) => { pv.rz = 0; renderPv(pv); }); }
    const fitZoom = () => { const w = Math.max(200, scroll.clientWidth - 32); const maxW = Math.max(...S.pages.map((p) => { const s = sizeOf(p); return p.rot % 180 ? s.vh : s.vw; })); return PW.clamp(w / maxW, 0.25, 1.6); };
    function setZoom(z) {
      z = PW.clamp(z, 0.25, 4); if (Math.abs(z - S.zoom) < 0.001) return;
      const ratio = scroll.scrollTop / Math.max(1, scroll.scrollHeight);
      S.zoom = z; zoomLbl.textContent = Math.round(z * 100) + '%';
      closePopup();
      pvs.forEach((pv) => { layoutPv(pv); paintLayers(pv); });
      scroll.scrollTop = ratio * scroll.scrollHeight;
      clearTimeout(setZoom.t); setZoom.t = setTimeout(() => pvs.forEach(renderPv), 120);
    }
    function curKey() {
      const top0 = scroll.getBoundingClientRect().top, mid = top0 + scroll.clientHeight / 3; let best = S.pages[0] && S.pages[0].key, bd = Infinity;
      pvs.forEach((pv) => { const r = pv.slot.getBoundingClientRect(); const d = r.top <= mid && r.bottom >= mid ? 0 : Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid)); if (d < bd) { bd = d; best = pv.key; } });
      return best;
    }
    const pvOf = (key) => pvs.get(key);
    function insertBlank(at) {
      change(() => { const ref = S.pages[Math.max(0, at - 1)] || S.pages[0]; const s = ref ? sizeOf(ref) : { vw: 595.28, vh: 841.89 }; const turned = ref && ref.rot % 180; S.pages.splice(at, 0, { key: uid('b'), src: null, rot: 0, w: turned ? s.vh : s.vw, h: turned ? s.vw : s.vh }); });
      PW.toast('Blank page added.');
    }
    function turnPage(key, deg) { change(() => { const p = S.pages.find((x) => x.key === key); if (p) p.rot = E.norm((p.rot || 0) + deg); }); }
    function dupPage(key) {
      change(() => {
        const i = S.pages.findIndex((x) => x.key === key); if (i < 0) return;
        const nk = uid('d'); S.pages.splice(i + 1, 0, Object.assign(clone(S.pages[i]), { key: nk }));
        S.objs.filter((o) => o.page === key && o.type !== 'link' && o.type !== 'field').forEach((o) => S.objs.push(Object.assign(clone(o), { id: uid(), page: nk, orig: undefined })));
        if (S.delImages[key]) S.delImages[nk] = S.delImages[key].slice();
      });
      PW.toast('Page copied. Form boxes and links stay on the first copy.');
    }
    function delPage(key) {
      if (S.pages.length <= 1) { PW.toast('A PDF needs at least one page.', 'error'); return; }
      change(() => {
        S.pages = S.pages.filter((p) => p.key !== key);
        S.objs.filter((o) => o.page === key && o.orig).forEach((o) => { if (!S.delAnnots.includes(o.orig)) S.delAnnots.push(o.orig); });
        S.objs = S.objs.filter((o) => o.page !== key);
      });
    }
    /** Crop the listed pages to a box (visual points), or take the crop off (box null). */
    function setCrop(keys, box) {
      change(() => keys.forEach((k) => {
        const p = S.pages.find((x) => x.key === k); if (!p) return;
        if (!box) { delete p.crop; return; }
        const { vw, vh } = sizeOf(p), x = PW.clamp(box.x, 0, vw), y = PW.clamp(box.y, 0, vh);
        const w = Math.min(box.w, vw - x), hh = Math.min(box.h, vh - y);
        if (w > 4 && hh > 4) p.crop = { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, w: Math.round(w * 100) / 100, h: Math.round(hh * 100) / 100 };
      }));
      S.cropDraft = null; paintAllLayers(); paintOpts();
    }
    async function pickInsert(at) {
      const files = await PW.ui.pickFiles({ accept: 'application/pdf,.pdf,image/*,.tif,.tiff,.heic', multiple: true });
      if (files && files.length) return insertFiles(files, at);
      return 0;
    }
    /** Pictures in a file as editor pictures: one for most files, one per page of a TIFF. */
    async function pictureAssets(f) {
      if (!(PW.isTiffFile(f) || await PW.looksLikeTiff(f))) return [await imageAsset(f)];
      const srcs = await PW.readImages(f), out = [];
      for (const s0 of srcs) {
        const sc = Math.min(1, 2400 / Math.max(s0.width, s0.height)), c = PW.createCanvas(Math.max(1, Math.round(s0.width * sc)), Math.max(1, Math.round(s0.height * sc)));
        PW.ctx2d(c).drawImage(s0.canvas, 0, 0, c.width, c.height);
        out.push({ bytes: await canvasBytes(c, 'image/png'), mime: 'image/png', w: c.width, h: c.height });
      }
      return out;
    }
    /** Add the pages of other PDFs, and pictures as pages, at a place in the page list. */
    async function insertFiles(files, at) {
      at = PW.clamp(at == null ? S.pages.length : at, 0, S.pages.length);
      const busy = h('div', { class: 'pe-busy' }, h('span', { class: 'spinner' }), 'Adding pages…'); app.appendChild(busy);
      const made = []; // [{ entry, obj }] in the order of the files
      try {
        const isPdf = async (f) => /pdf/i.test(f.type || '') || /\.pdf$/i.test(f.name || '') || new TextDecoder('latin1').decode(new Uint8Array(await f.slice(0, 1024).arrayBuffer())).includes('%PDF');
        const pdfs = []; for (const f of files) if (await isPdf(f)) pdfs.push(f);
        let base = null, newSrc = {};
        if (pdfs.length) {
          base = await L.PDFDocument.load(S.bytes, { updateMetadata: false });
          for (const f of pdfs) {
            let ext;
            try { ext = await L.PDFDocument.load(new Uint8Array(await f.arrayBuffer()), { updateMetadata: false }); }
            catch (e) { throw new Error((f.name || 'This PDF') + (/encrypt/i.test(String(e && e.message)) ? ' is locked. Unlock it first with Unlock PDF, then add it.' : ' could not be read.')); }
            try { ext.getForm().flatten(); } catch (e) { /* no form */ }
            // links inside the added file that jump to its own pages would point nowhere here, so they go
            ext.getPages().forEach((pg) => {
              const an = pg.node.Annots && pg.node.Annots(); if (!an) return;
              for (let i = an.size() - 1; i >= 0; i--) { const d = ext.context.lookup(an.get(i)); if (!(d instanceof L.PDFDict)) continue; const act = d.lookup(L.PDFName.of('A')); const s0 = act instanceof L.PDFDict ? String(act.lookup(L.PDFName.of('S'))) : ''; if (d.has(L.PDFName.of('Dest')) || s0 === '/GoTo' || String(d.lookup(L.PDFName.of('Subtype'))) === '/Popup') an.remove(i); else d.delete(L.PDFName.of('P')); }
            });
            const first = base.getPageCount(), copied = await base.copyPages(ext, ext.getPageIndices());
            copied.forEach((pg) => base.addPage(pg));
            newSrc[files.indexOf(f)] = copied.map((_, i) => first + i);
          }
          const nb = await base.save({ updateFieldAppearances: false });
          const v2 = await view.openPdf(nb), l2 = await L.PDFDocument.load(nb, { updateMetadata: false });
          for (let i = S.srcSize.length; i < v2.numPages; i++) { const vp = (await v2.getPage(i + 1)).getViewport({ scale: 1 }); S.srcSize.push([vp.width, vp.height]); }
          try { vdoc.destroy(); } catch (e) { /* ignore */ }
          vdoc = v2; ldoc = l2; S.bytes = nb;
        }
        const ref = S.pages[Math.max(0, at - 1)] || S.pages[0], rs = ref ? sizeOf(ref) : { vw: 595.28, vh: 841.89 };
        const short = Math.min(rs.vw, rs.vh), long = Math.max(rs.vw, rs.vh);
        for (let fi = 0; fi < files.length; fi++) {
          if (newSrc[fi]) { newSrc[fi].forEach((src) => made.push({ entry: { key: uid('x'), src, rot: 0 } })); continue; }
          let pics;
          try { pics = await pictureAssets(files[fi]); } catch (e) { throw new Error((files[fi].name || 'A file') + ' is not a PDF or a picture this browser can open.'); }
          for (const a of pics) {
            const tall = a.h >= a.w, pw = tall ? short : long, ph = tall ? long : short, sc = Math.min(pw / a.w, ph / a.h);
            const entry = { key: uid('i'), src: null, rot: 0, w: pw, h: ph }, w = a.w * sc, hh = a.h * sc;
            made.push({ entry, obj: { id: uid(), page: entry.key, type: 'image', asset: addAsset(a), x: (pw - w) / 2, y: (ph - hh) / 2, w, h: hh } });
          }
        }
        change(() => { S.pages.splice(at, 0, ...made.map((m) => m.entry)); made.forEach((m) => { if (m.obj) S.objs.push(m.obj); }); });
        const n = made.length;
        PW.toast(n === 1 ? '1 page added.' : n + ' pages added.');
        const pv = made[0] && pvOf(made[0].entry.key); if (pv) pv.slot.scrollIntoView({ block: 'start' });
        return n;
      } catch (e) { console.error(e); PW.toast(e.message || 'Those pages could not be added.', 'error'); return 0; }
      finally { busy.remove(); }
    }
    function movePage(key, to) { change(() => { const from = S.pages.findIndex((p) => p.key === key); const [p] = S.pages.splice(from, 1); S.pages.splice(PW.clamp(to, 0, S.pages.length), 0, p); }); }

    /* ---------------- thumbnails ---------------- */
    const thumbCache = new Map();
    function paintThumbs() {
      PW.clear(thumbs);
      const cur = curKey();
      S.pages.forEach((entry, i) => {
        const { vw, vh } = sizeOf(entry), sideways = entry.rot % 180 !== 0, scale = 110 / Math.max(sideways ? vh : vw, (sideways ? vw : vh) * 0.75);
        const c = h('canvas', { class: 'pe-thc', width: Math.round((sideways ? vh : vw) * scale), height: Math.round((sideways ? vw : vh) * scale) });
        c.style.width = c.width + 'px'; c.style.height = c.height + 'px';
        const draw = (srcC) => {
          const x = PW.ctx2d(c), w = vw * scale, hh = vh * scale, cr = entry.crop;
          x.clearRect(0, 0, c.width, c.height); x.save(); x.translate(c.width / 2, c.height / 2); x.rotate(entry.rot * Math.PI / 180); x.translate(-w / 2, -hh / 2);
          if (cr) { x.beginPath(); x.rect(cr.x * scale, cr.y * scale, cr.w * scale, cr.h * scale); x.clip(); }
          x.fillStyle = '#fff'; x.fillRect(0, 0, w, hh); if (srcC) x.drawImage(srcC, 0, 0, w, hh); x.restore();
        };
        if (entry.src == null) draw(null);
        else if (thumbCache.has(entry.src)) draw(thumbCache.get(entry.src));
        else { draw(null); vdoc.getPage(entry.src + 1).then((p) => view.renderPage(p, { scale: 220 / Math.max(vw, vh), background: '#ffffff' })).then((cv) => { thumbCache.set(entry.src, cv); draw(cv); }).catch(() => {}); }
        const stop = (fn) => (e) => { e.stopPropagation(); fn(); };
        const el = h('div', { class: 'pe-th' + (entry.key === cur ? ' cur' : ''), 'data-key': entry.key }, c, h('span', null, String(i + 1)),
          h('div', { class: 'pe-tha' },
            h('button', { type: 'button', title: 'Turn left', onClick: stop(() => turnPage(entry.key, -90)) }, PW.icon('rotate-ccw', 14)),
            h('button', { type: 'button', title: 'Turn right', onClick: stop(() => turnPage(entry.key, 90)) }, PW.icon('rotate-cw', 14)), h('br'),
            h('button', { type: 'button', title: 'Copy page', onClick: stop(() => dupPage(entry.key)) }, PW.icon('copy', 14)),
            h('button', { type: 'button', title: 'Delete page', onClick: stop(() => delPage(entry.key)) }, PW.icon('trash-2', 14))));
        thumbDrag(el, entry.key);
        thumbs.appendChild(el);
      });
    }
    function thumbDrag(el, key) {
      let start = null, moved = false, over = null;
      el.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; start = [e.clientX, e.clientY]; moved = false; try { el.setPointerCapture(e.pointerId); } catch (_) {} });
      el.addEventListener('pointermove', (e) => {
        if (!start) return;
        if (!moved && Math.hypot(e.clientX - start[0], e.clientY - start[1]) < 8) return;
        moved = true; el.classList.add('drag');
        const t = document.elementsFromPoint(e.clientX, e.clientY).map((n) => n.closest && n.closest('.pe-th')).find((n) => n && n !== el);
        thumbs.querySelectorAll('.drop-before').forEach((n) => n.classList.remove('drop-before'));
        over = t || null; if (over) over.classList.add('drop-before');
        const r = thumbs.getBoundingClientRect(); if (e.clientY < r.top + 30) thumbs.scrollTop -= 12; else if (e.clientY > r.bottom - 30) thumbs.scrollTop += 12;
      });
      el.addEventListener('pointerup', () => {
        if (!start) return; start = null; el.classList.remove('drag');
        thumbs.querySelectorAll('.drop-before').forEach((n) => n.classList.remove('drop-before'));
        if (!moved) { const pv = pvOf(key); if (pv) pv.slot.scrollIntoView({ block: 'start' }); thumbs.querySelectorAll('.cur').forEach((n) => n.classList.remove('cur')); el.classList.add('cur'); if (window.innerWidth < 900) app.classList.add('no-thumbs'); return; }
        if (!over) return;
        const toKey = over.dataset.key; over = null;
        change(() => { const from = S.pages.findIndex((p) => p.key === key); const [p] = S.pages.splice(from, 1); const to = S.pages.findIndex((x) => x.key === toKey); S.pages.splice(to, 0, p); });
      });
      el.addEventListener('pointercancel', () => { start = null; el.classList.remove('drag'); });
    }

    /* ---------------- coordinates and drawing on a page ---------------- */
    function local(pv, e) {
      const r = pv.slot.getBoundingClientRect(), z = S.zoom;
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const a = -(pv.entry.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      return { x: (dx * c - dy * s + pv.vw * z / 2) / z, y: (dx * s + dy * c + pv.vh * z / 2) / z };
    }
    const clampPt = (pv, p) => ({ x: PW.clamp(p.x, 0, pv.vw), y: PW.clamp(p.y, 0, pv.vh) });
    const boxOf = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
    function bindPage(pv) {
      let g = null;
      pv.hit.addEventListener('pointerdown', (e) => {
        if (e.button > 0) return;
        const t = S.tool, p = clampPt(pv, local(pv, e));
        if (S.editing) stopEditing();
        if (popup) closePopup();
        if (t === 'select' || t === 'edittext' || t === 'delimage') { select(null); return; }
        if (t === 'eraser') { e.preventDefault(); try { pv.hit.setPointerCapture(e.pointerId); } catch (_) {} before(); g = { t, hit: 0 }; g.hit += eraseAt(pv, p); return; }
        if (DRAG_TOOLS.has(t) || FIELD_TOOLS[t] || ['note', 'mark', 'place'].includes(t)) e.preventDefault();
        try { pv.hit.setPointerCapture(e.pointerId); } catch (_) {}
        g = { start: p, cur: p, t, pts: [p.x, p.y], el: null };
        if ((DRAG_TOOLS.has(t) && t !== 'ink') || FIELD_TOOLS[t]) { g.el = h('div', { class: 'pe-obj', style: { outline: '1.5px dashed ' + (t === 'crop' ? '#e0552e' : '#1c7ed6'), background: t === 'whiteout' ? S.whiteColor : t === 'redact' ? S.redactFill : 'rgba(28,126,214,.06)', pointerEvents: 'none' } }); pv.objsEl.appendChild(g.el); }
        if (t === 'ink') { g.svg = svg('svg', { style: 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none', viewBox: '0 0 ' + pv.vw + ' ' + pv.vh, preserveAspectRatio: 'none' }); g.path = svg('polyline', { fill: 'none', stroke: S.ink.color, 'stroke-width': S.ink.lw, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-opacity': S.ink.opacity }); g.svg.appendChild(g.path); pv.objsEl.appendChild(g.svg); }
      });
      pv.hit.addEventListener('pointermove', (e) => {
        if (!g) return;
        const p = clampPt(pv, local(pv, e)); g.cur = p;
        if (g.t === 'eraser') { g.hit += eraseAt(pv, p); return; }
        if (g.t === 'ink') { g.pts.push(Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10); g.path.setAttribute('points', g.pts.join(' ')); return; }
        if (g.el) { const r = boxOf(g.start, p); Object.assign(g.el.style, { left: r.x * S.zoom + 'px', top: r.y * S.zoom + 'px', width: r.w * S.zoom + 'px', height: r.h * S.zoom + 'px' }); }
      });
      const end = (cancel) => {
        if (!g) return;
        const G = g; g = null;
        if (G.t === 'eraser') { if (G.hit && !cancel) { commit(); afterChange(); } else { if (G.hit) restoreSnap(lastSnap); lastSnap = null; pvs.forEach(paintObjs); } return; }
        if (G.el) G.el.remove(); if (G.svg) G.svg.remove();
        if (cancel) return;
        const r = boxOf(G.start, G.cur);
        finishGesture(pv, G, r, r.w < 3 && r.h < 3).catch((err) => { console.error(err); PW.toast('Sorry, that did not work: ' + (err.message || err), 'error'); });
      };
      pv.hit.addEventListener('pointerup', () => end(false)); pv.hit.addEventListener('pointercancel', () => end(true));
    }

    async function finishGesture(pv, G, r, click) {
      const t = G.t, key = pv.key;
      if (t === 'text') {
        const o = Object.assign({ id: uid(), page: key, type: 'text', x: G.start.x, y: Math.max(0, G.start.y - S.text.size * 0.6), w: 0, text: '' }, clone(S.text));
        change(() => S.objs.push(o)); startEditing(o.id); return o;
      }
      if (t === 'note') { const o = { id: uid(), page: key, type: 'note', x: G.start.x - 10, y: G.start.y - 10, text: '', author: lsGet(AUTHOR_KEY, ''), color: '#f5c518' }; change(() => S.objs.push(o)); setTool('select'); select(o.id); openNote(o.id, true); return o; }
      if (t === 'mark') { const s = S.mark.size; const o = { id: uid(), page: key, type: 'mark', kind: S.mark.kind, x: G.start.x - s / 2, y: G.start.y - s / 2, size: s, color: S.mark.color }; change(() => S.objs.push(o)); return o; }
      if (t === 'place') { // a signature or stamp waiting for its spot
        const pi = S.pendingPlace; if (!pi) return null;
        const o = Object.assign({ id: uid(), page: key }, pi.obj); o.x = PW.clamp(G.start.x - o.w / 2, 0, Math.max(0, pv.vw - o.w)); o.y = PW.clamp(G.start.y - o.h / 2, 0, Math.max(0, pv.vh - o.h));
        S.pendingPlace = null; change(() => S.objs.push(o)); setTool('select'); select(o.id); return o;
      }
      if (t === 'ink') {
        if (G.pts.length < 2) return null;
        const pts = G.pts.length === 2 ? [G.pts[0], G.pts[1], G.pts[0] + 0.5, G.pts[1]] : G.pts;
        const o = { id: uid(), page: key, type: 'ink', strokes: [pts], color: S.ink.color, lw: S.ink.lw, opacity: S.ink.opacity }; change(() => S.objs.push(o)); return o;
      }
      if (t === 'highlight' || t === 'underline' || t === 'strike') {
        if (click) return null;
        const rects = await runsIn(pv, r);
        const o = { id: uid(), page: key, type: t, rects: rects.length ? rects : [r], color: t === 'highlight' ? S.hlColor : S.lineColor };
        if (t === 'highlight') o.opacity = 0.45;
        change(() => S.objs.push(o)); return o;
      }
      if (FIELD_TOOLS[t]) {
        const ft = FIELD_TOOLS[t], sz = FIELD_SIZE[ft];
        const box = click || r.w < 6 || r.h < 6 ? { x: PW.clamp(G.start.x, 0, pv.vw - sz[0]), y: PW.clamp(G.start.y - sz[1] / 2, 0, pv.vh - sz[1]), w: sz[0], h: sz[1] } : r;
        const base = { text: 'Text', multiline: 'Notes', checkbox: 'Check', radio: 'Choice', dropdown: 'Dropdown', list: 'List', signature: 'Signature' }[ft];
        const o = { id: uid(), page: key, type: 'field', ftype: ft, x: box.x, y: box.y, w: box.w, h: box.h, value: '', fontSize: 0 };
        if (ft === 'dropdown' || ft === 'list') { o.options = ['Option 1', 'Option 2', 'Option 3']; o.value = []; }
        if (ft === 'radio') {
          const last = S.objs.filter((x) => x.type === 'field' && x.ftype === 'radio').pop();
          o.group = last ? last.group : uniqueName('Choice 1');
          o.value = 'Option ' + (S.objs.filter((x) => x.ftype === 'radio' && x.group === o.group).length + 1);
        } else o.name = uniqueName(base + ' 1');
        change(() => S.objs.push(o)); select(o.id); return o;
      }
      if (click) { if (t === 'link') linkAt(pv, G.start); return null; }
      if (t === 'redact') { const o = { id: uid(), page: key, type: 'redact', x: r.x, y: r.y, w: r.w, h: r.h, fill: S.redactFill }; change(() => S.objs.push(o)); return o; }
      if (t === 'crop') { S.cropDraft = { key, r }; pvs.forEach(paintObjs); paintOpts(); return S.cropDraft; }
      if (t === 'whiteout') { const o = { id: uid(), page: key, type: 'whiteout', x: r.x, y: r.y, w: r.w, h: r.h, fill: S.whiteColor }; change(() => S.objs.push(o)); return o; }
      if (t === 'rect' || t === 'ellipse') { const o = Object.assign({ id: uid(), page: key, type: t, x: r.x, y: r.y, w: r.w, h: r.h }, clone(S.shape)); change(() => S.objs.push(o)); return o; }
      if (t === 'line' || t === 'arrow') { const o = { id: uid(), page: key, type: t, x1: G.start.x, y1: G.start.y, x2: G.cur.x, y2: G.cur.y, stroke: S.shape.stroke, lw: S.shape.lw, opacity: S.shape.opacity }; change(() => S.objs.push(o)); return o; }
      if (t === 'link') { const o = { id: uid(), page: key, type: 'link', x: r.x, y: r.y, w: r.w, h: r.h, kind: 'url', value: '' }; if (G.link) Object.assign(o, G.link); else if (!(await linkDialog(o))) return null; change(() => S.objs.push(o)); return o; }
      return null;
    }
    /** Rub out freehand lines under a point: a whole line goes, the rest of the drawing stays. */
    function eraseAt(pv, p) {
      const r = Math.max(4, 10 / S.zoom); let n = 0;
      const near = (st, lw) => {
        const lim = r + (lw || 2) / 2;
        for (let i = 0; i + 1 < st.length; i += 2) {
          const x1 = st[i], y1 = st[i + 1], x2 = i + 3 < st.length ? st[i + 2] : x1, y2 = i + 3 < st.length ? st[i + 3] : y1;
          const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy, t0 = L2 ? PW.clamp(((p.x - x1) * dx + (p.y - y1) * dy) / L2, 0, 1) : 0;
          if (Math.hypot(p.x - (x1 + t0 * dx), p.y - (y1 + t0 * dy)) <= lim) return true;
        }
        return false;
      };
      S.objs.filter((o) => o.page === pv.key && o.type === 'ink').forEach((o) => {
        const keep = o.strokes.filter((st) => !near(st, o.lw));
        if (keep.length === o.strokes.length) return;
        n += o.strokes.length - keep.length;
        if (keep.length) o.strokes = keep; else S.objs = S.objs.filter((x) => x !== o);
      });
      if (n) paintObjs(pv);
      return n;
    }
    /** Move the chosen item above or below the others on its page. */
    function setOrder(id, where) {
      const o = objById(id); if (!o) return;
      change(() => { const i = S.objs.indexOf(o); S.objs.splice(i, 1); if (where === 'front') S.objs.push(o); else { const j = S.objs.findIndex((x) => x.page === o.page); S.objs.splice(j < 0 ? 0 : j, 0, o); } });
    }
    function uniqueName(base) {
      const taken = new Set(S.fieldsInfo.map((f) => (S.fieldEdits[f.name] && S.fieldEdits[f.name].rename) || f.name).concat(S.objs.filter((o) => o.type === 'field').map((o) => o.name || o.group)));
      let n = base; const stem = base.replace(/ \d+$/, ''); let i = 2;
      while (taken.has(n)) n = stem + ' ' + i++;
      return n;
    }
    function linkAt(pv, p) { const o = S.objs.find((x) => x.page === pv.key && x.type === 'link' && p.x >= x.x && p.x <= x.x + x.w && p.y >= x.y && p.y <= x.y + x.h); if (o) { editLink(o.id); return true; } return false; }

    /* ---------------- the PDF's own text (change text, find, snapping highlights) ---------------- */
    async function runsFor(src) {
      if (S.runs[src]) return S.runs[src];
      const page = await vdoc.getPage(src + 1), vp = page.getViewport({ scale: 1 }), tc = await page.getTextContent();
      const items = [];
      for (const it of tc.items) {
        if (!it.str || !it.transform) continue;
        const m = lib.Util.transform(vp.transform, it.transform);
        const size = Math.hypot(m[2], m[3]);
        if (!(size > 0.5) || Math.abs(m[1]) > size * 0.02 || m[0] <= 0) continue; // level text only, as shown
        const st = tc.styles[it.fontName] || {};
        items.push({ x: m[4], base: m[5], size, w: it.width * vp.scale, str: it.str, font: it.fontName, asc: st.ascent || 0.88, desc: st.descent || -0.22, family: st.fontFamily || '' });
      }
      items.sort((a, b) => (Math.abs(a.base - b.base) > Math.min(a.size, b.size) * 0.3 ? a.base - b.base : a.x - b.x));
      const runs = [];
      for (const it of items) {
        const last = runs[runs.length - 1];
        const gap = last ? it.x - (last.x + last.w) : 0;
        if (last && Math.abs(last.base - it.base) < it.size * 0.3 && Math.abs(last.size - it.size) < it.size * 0.15 && gap > -it.size * 0.3 && gap < it.size * 1.2) {
          if (gap > it.size * 0.18 && !/\s$/.test(last.text) && !/^\s/.test(it.str)) last.text += ' ';
          last.text += it.str; last.w = Math.max(last.w, it.x + it.w - last.x);
          continue;
        }
        if (!it.str.trim()) continue;
        runs.push({ id: 'r' + src + '_' + runs.length, src, x: it.x, base: it.base, size: it.size, w: it.w, text: it.str, font: it.font, asc: it.asc, desc: it.desc, family: it.family });
      }
      for (const r of runs) {
        r.text = r.text.replace(/\s+$/, '').replace(/^\s+/, ''); r.y = r.base - r.asc * r.size; r.h = (r.asc - r.desc) * r.size;
        let name = '';
        try { if (page.commonObjs.has(r.font)) name = page.commonObjs.get(r.font).name || ''; } catch (e) { name = ''; }
        const n = (name + ' ' + r.family).toLowerCase();
        r.fam = /courier|mono|consol/.test(n) ? 'cour' : (/times|serif|roman|georgia|garamond|minion|cambria|book/.test(n) && !/sans/.test(n)) ? 'times' : 'helv';
        r.bold = /bold|black|heavy|semibold|demi/.test(n); r.italic = /italic|oblique/.test(n);
      }
      return (S.runs[src] = runs);
    }
    async function loadAllRuns() { for (const pv of pvs.values()) if (pv.entry.src != null) { await runsFor(pv.entry.src); paintRuns(pv); } }
    async function runsIn(pv, r) {
      if (pv.entry.src == null) return [];
      const runs = await runsFor(pv.entry.src), out = [];
      for (const ru of runs) {
        const ix = Math.max(ru.x, r.x), iy = Math.max(ru.y, r.y), ax = Math.min(ru.x + ru.w, r.x + r.w), ay = Math.min(ru.y + ru.h, r.y + r.h);
        if (ax <= ix || ay <= iy || (ay - iy) < ru.h * 0.3) continue;
        const cw = ru.w / Math.max(1, ru.text.length); // the part of the line inside the drag, letters spread evenly
        const x0 = r.x <= ru.x + 1 ? ru.x : ru.x + Math.floor((r.x - ru.x) / cw) * cw, x1 = r.x + r.w >= ru.x + ru.w - 1 ? ru.x + ru.w : ru.x + Math.ceil((r.x + r.w - ru.x) / cw) * cw;
        out.push({ x: x0, y: ru.y, w: Math.max(1, x1 - x0), h: ru.h });
      }
      return out;
    }
    function sampleColours(pv, box) {
      try {
        const c = pv.canvas, sx = c.width / pv.vw, sy = c.height / pv.vh;
        if (!pv.rendered || c.width < 4) return { bg: '#ffffff', fg: '#000000' }; // page not drawn yet
        const x0 = Math.max(0, Math.floor(box.x * sx)), y0 = Math.max(0, Math.floor(box.y * sy)), w = Math.max(1, Math.min(c.width - x0, Math.ceil(box.w * sx))), hh = Math.max(1, Math.min(c.height - y0, Math.ceil(box.h * sy)));
        const d = PW.ctx2d(c, true).getImageData(x0, y0, w, hh).data;
        const count = new Map();
        for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) if (y === 0 || x === 0 || y === hh - 1 || x === w - 1) { const i = (y * w + x) * 4, k = (d[i] >> 3) + ',' + (d[i + 1] >> 3) + ',' + (d[i + 2] >> 3); count.set(k, (count.get(k) || 0) + 1); }
        let bk = null, bn = -1; count.forEach((n, k) => { if (n > bn) { bn = n; bk = k; } });
        const bg = bk ? bk.split(',').map((v) => Math.min(255, (+v << 3) + 4)) : [255, 255, 255];
        let ink = []; for (let i = 0; i < d.length; i += 4) { const dist = Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]); if (dist > 120) ink.push([dist, d[i], d[i + 1], d[i + 2]]); }
        ink.sort((a, b) => b[0] - a[0]); ink = ink.slice(0, Math.max(1, Math.round(ink.length * 0.4)));
        const fg = ink.length ? [1, 2, 3].map((k) => Math.round(ink.reduce((s, p) => s + p[k], 0) / ink.length)) : [0, 0, 0];
        const hex = (a) => '#' + a.map((v) => PW.clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
        return { bg: (bg[0] > 244 && bg[1] > 244 && bg[2] > 244) ? '#ffffff' : hex(bg), fg: (fg[0] < 40 && fg[1] < 40 && fg[2] < 40) ? '#000000' : hex(fg) };
      } catch (e) { return { bg: '#ffffff', fg: '#000000' }; }
    }
    function runObj(pv, run, text) {
      const col = sampleColours(pv, { x: run.x, y: run.y, w: run.w, h: run.h }), size = Math.round(run.size * 10) / 10;
      return { id: uid(), page: pv.key, type: 'text', run: run.id, x: run.x, y: run.base - E.BASELINE[run.fam] * size, w: 0, text, font: run.fam, size, color: col.fg, bold: run.bold, italic: run.italic, underline: false, align: 'left', cover: { x: run.x - 1, y: run.y - 1, w: run.w + 2, h: run.h + 2 }, bg: col.bg };
    }
    function editRun(pv, run) {
      const ex = S.objs.find((o) => o.page === pv.key && o.run === run.id);
      if (ex) { startEditing(ex.id); return ex; }
      const o = runObj(pv, run, run.text);
      change(() => S.objs.push(o)); startEditing(o.id, true);
      return o;
    }
    function paintRuns(pv) {
      PW.clear(pv.runs);
      const z = S.zoom;
      if (pv.entry.src != null && S.runs[pv.entry.src] && (S.tool === 'edittext' || S.find.hits.length)) {
        const edited = new Set(S.objs.filter((o) => o.page === pv.key && o.run).map((o) => o.run));
        S.runs[pv.entry.src].forEach((run) => {
          if (edited.has(run.id)) return;
          const hit = S.find.hits.findIndex((x) => x.key === pv.key && x.run === run.id);
          if (S.tool !== 'edittext' && hit < 0) return;
          const el = h('div', { class: 'pe-run' + (hit >= 0 ? ' found' + (hit === S.find.cur ? ' cur' : '') : ''), title: S.tool === 'edittext' ? 'Click to change this text' : '', style: { left: run.x * z + 'px', top: run.y * z + 'px', width: run.w * z + 'px', height: run.h * z + 'px', pointerEvents: S.tool === 'edittext' ? 'auto' : 'none' } });
          el.addEventListener('pointerdown', (e) => { if (S.tool !== 'edittext') return; e.preventDefault(); e.stopPropagation(); if (S.editing) stopEditing(); editRun(pv, run); });
          pv.runs.appendChild(el);
        });
      }
      if (S.tool === 'delimage' && pv.entry.src != null && S.images[pv.entry.src]) {
        const gone = new Set(S.delImages[pv.key] || []);
        S.images[pv.entry.src].forEach((im) => {
          const el = h('div', { class: 'pe-imgbox' + (gone.has(im.name) ? ' gone' : ''), title: gone.has(im.name) ? 'Tap to keep this picture' : 'Tap to remove this picture', style: { left: im.x * z + 'px', top: im.y * z + 'px', width: im.w * z + 'px', height: im.h * z + 'px' } });
          el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); toggleImage(pv.key, im.name); });
          pv.runs.appendChild(el);
        });
      }
    }
    function toggleImage(key, name) { change(() => { const l = S.delImages[key] = (S.delImages[key] || []).slice(); const i = l.indexOf(name); if (i >= 0) l.splice(i, 1); else l.push(name); if (!l.length) delete S.delImages[key]; }); }
    function loadAllImages() {
      let n = 0;
      for (const pv of pvs.values()) {
        const s = pv.entry.src; if (s == null) continue;
        if (!S.images[s]) { try { S.images[s] = E.pageImages(L, ldoc.getPage(s)); } catch (e) { S.images[s] = []; } }
        n += S.images[s].length; paintRuns(pv);
      }
      if (!n) PW.toast('No pictures were found that can be removed. You can cover one with Whiteout instead.');
      return n;
    }

    /* ---------------- painting ---------------- */
    function paintAllLayers() { pvs.forEach(paintLayers); }
    function paintLayers(pv) { paintRuns(pv); paintForms(pv); paintObjs(pv); }
    function paintForms(pv) {
      const a = document.activeElement;
      if (pv.forms.contains(a) && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) { if (!pv.formsStale) { pv.formsStale = true; a.addEventListener('blur', () => { pv.formsStale = false; setTimeout(() => paintForms(pv), 0); }, { once: true }); } return; }
      PW.clear(pv.forms);
      if (pv.entry.src == null) return;
      if (S.pages.find((p) => p.src === pv.entry.src) !== pv.entry) return; // copies of a page do not keep its form boxes
      const z = S.zoom;
      S.fieldsInfo.forEach((f) => {
        const ed = S.fieldEdits[f.name] || {};
        f.widgets.forEach((w) => {
          if (w.page !== pv.entry.src) return;
          const st = { left: w.x * z + 'px', top: w.y * z + 'px', width: w.w * z + 'px', height: w.h * z + 'px' };
          const fs = Math.max(6, Math.min(w.h * 0.62, 14)) * z;
          const val = S.fields[f.name];
          const set = (v) => { before(); S.fields[f.name] = v; commit(); undoB.disabled = !S.undo.length; pvs.forEach(syncForms); clearTimeout(saveTimer); saveTimer = setTimeout(autosave, 1200); if (S.side === 'fields') paintSide(); };
          let el;
          if (f.type === 'text') {
            el = h(f.multiline ? 'textarea' : 'input', { class: 'pe-fw', type: f.multiline ? null : 'text', maxLength: f.maxLength || undefined, title: f.name, 'aria-label': f.name, style: Object.assign({ fontSize: fs + 'px', letterSpacing: f.comb && f.maxLength ? Math.max(0, (w.w / f.maxLength - fs / z * 0.6)) * z + 'px' : '' }, st) });
            el.value = val || '';
            el.addEventListener('change', () => set(el.value));
          } else if (f.type === 'checkbox') {
            el = h('button', { type: 'button', class: 'pe-fw pe-cb', title: f.name, 'aria-label': f.name, 'aria-pressed': String(!!val), style: Object.assign({ fontSize: w.h * z * 0.8 + 'px' }, st), onClick: () => { if (!S.formEdit) set(!S.fields[f.name]); } }, val ? '✓' : '');
          } else if (f.type === 'radio') {
            const on = val !== '' && val != null && val === w.on;
            el = h('button', { type: 'button', class: 'pe-fw pe-cb round', title: f.name + ': ' + w.on, 'aria-label': f.name + ': ' + w.on, 'aria-pressed': String(on), style: Object.assign({ fontSize: w.h * z * 0.7 + 'px' }, st), onClick: () => { if (!S.formEdit) set(S.fields[f.name] === w.on ? '' : w.on); } }, on ? '●' : '');
          } else if (f.type === 'dropdown' || f.type === 'list') {
            const cur = Array.isArray(val) ? val : [val];
            const opts2 = ed.options || f.options || [];
            el = h('select', { class: 'pe-fw', title: f.name, 'aria-label': f.name, multiple: f.type === 'list' && f.multi, size: f.type === 'list' ? Math.max(2, Math.floor(w.h / 12)) : undefined, style: Object.assign({ fontSize: fs + 'px' }, st) },
              f.type === 'dropdown' ? h('option', { value: '' }, '') : null, opts2.map((o) => h('option', { value: o, selected: cur.includes(o) }, o)));
            el.addEventListener('change', () => set(Array.from(el.selectedOptions).map((o) => o.value).filter(Boolean)));
          } else if (f.type === 'signature') {
            el = h('button', { type: 'button', class: 'pe-fw pe-sig', title: 'Sign here', style: st, onClick: () => { if (!S.formEdit) signInto(pv.key, w); } }, 'Sign here');
          } else return;
          if (f.readOnly && f.type !== 'signature' && !S.formEdit) el.disabled = true;
          if (ed.remove) el.classList.add('removed');
          el.dataset.field = f.name; el.dataset.kind = f.type; if (f.type === 'radio') el.dataset.on = w.on;
          if (S.formEdit) { el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fieldEditDialog(f); }, true); el.tabIndex = -1; }
          pv.forms.appendChild(el);
        });
      });
    }

    // Show new field values on the boxes already there. Rebuilding them here would swallow the click
    // that moved focus out of a text box, and would lose the focus that Tab just moved.
    function syncForms(pv) {
      pv.forms.querySelectorAll('[data-field]').forEach((el) => {
        const v = S.fields[el.dataset.field], k = el.dataset.kind;
        if (k === 'text') { if (el !== document.activeElement && el.value !== (v || '')) el.value = v || ''; }
        else if (k === 'checkbox') { el.setAttribute('aria-pressed', String(!!v)); el.textContent = v ? '\u2713' : ''; }
        else if (k === 'radio') { const on = v !== '' && v != null && v === el.dataset.on; el.setAttribute('aria-pressed', String(on)); el.textContent = on ? '\u25cf' : ''; }
        else if (k === 'dropdown' || k === 'list') { const cur = Array.isArray(v) ? v : [v]; Array.from(el.options).forEach((o) => { o.selected = o.value ? cur.includes(o.value) : !cur.filter(Boolean).length && k === 'dropdown'; }); }
      });
    }

    function paintObjs(pv) {
      const keep = S.editing ? pv.objsEl.querySelector('[data-id="' + S.editing + '"]') : null;
      Array.from(pv.objsEl.children).forEach((c) => { if (c !== keep && c !== popup) c.remove(); });
      const z = S.zoom;
      S.objs.filter((o) => o.page === pv.key).forEach((o) => {
        if (keep && o.id === S.editing) { placeText(keep, o); return; }
        const el = objEl(o, z); if (!el) return;
        el.dataset.id = o.id;
        if (o.id === S.sel) el.classList.add('sel');
        bindObj(pv, el, o);
        pv.objsEl.insertBefore(el, popup && popup.parentNode === pv.objsEl ? popup : null);
      });
      const so = S.sel && objById(S.sel);
      if (so && so.page === pv.key && !S.editing) handles(pv, pv.objsEl.querySelector('[data-id="' + so.id + '"]'), so);
      if (S.cropDraft && S.cropDraft.key === pv.key) { const r = S.cropDraft.r; pv.objsEl.appendChild(h('div', { class: 'pe-cropwrap' }, pos(h('div', { class: 'pe-cropdraft' }), r.x, r.y, r.w, r.h))); }
    }
    const pos = (el, x, y, w, hh) => { const z = S.zoom; el.style.left = x * z + 'px'; el.style.top = y * z + 'px'; if (w != null) el.style.width = w * z + 'px'; if (hh != null) el.style.height = hh * z + 'px'; return el; };
    function placeText(el, o) {
      const z = S.zoom, txt = el.classList.contains('pe-txt') ? el : el.querySelector('.pe-txt');
      if (o.cover) { pos(el, o.cover.x, o.cover.y, o.cover.w, o.cover.h); el.style.background = o.bg || '#fff'; txt.style.position = 'absolute'; pos(txt, o.x - o.cover.x, o.y - o.cover.y, o.w > 0 ? o.w : null); }
      else pos(el, o.x, o.y, o.w > 0 ? o.w : null);
      if (!(o.w > 0)) txt.style.width = '';
      Object.assign(txt.style, { fontFamily: CSSFONT[o.font] || CSSFONT.helv, fontSize: o.size * z + 'px', color: o.color, fontWeight: o.bold ? '700' : '400', fontStyle: o.italic ? 'italic' : 'normal', textDecoration: o.underline ? 'underline' : 'none', textAlign: o.align || 'left', opacity: o.opacity == null ? 1 : o.opacity });
      txt.classList.toggle('wrap', o.w > 0);
      const boxed = !o.cover && !!(o.boxFill || o.boxStroke);
      txt.classList.toggle('boxed', boxed);
      if (boxed) { txt.style.setProperty('--pad', E.BOX_PAD * z + 'px'); txt.style.setProperty('--bw', (o.boxStroke ? (o.boxLw || 1) * z : 0) + 'px'); txt.style.setProperty('--bc', o.boxStroke || 'transparent'); txt.style.setProperty('--bf', o.boxFill || 'transparent'); }
    }
    function objEl(o, z) {
      const op = o.opacity == null ? 1 : o.opacity;
      const lineOf = (x1, y1, x2, y2, extra) => svg('line', Object.assign({ x1, y1, x2, y2 }, extra));
      const boxSvg = (w, hh) => svg('svg', { style: 'left:0;top:0;overflow:visible', width: Math.max(1, w * z), height: Math.max(1, hh * z), viewBox: [0, 0, Math.max(0.01, w), Math.max(0.01, hh)].join(' ') });
      switch (o.type) {
        case 'text': {
          const txt = h('div', { class: 'pe-txt', 'data-ph': 'Type your text' }); txt.textContent = o.text;
          const el = o.cover ? h('div', { class: 'pe-obj pe-cover' }, txt) : (txt.classList.add('pe-obj'), txt);
          placeText(el, o); return el;
        }
        case 'image': { const a = S.assets[o.asset]; const el = pos(h('div', { class: 'pe-obj' }), o.x, o.y, o.w, o.h); el.style.opacity = op; if (a) { if (!a.url) a.url = URL.createObjectURL(new Blob([a.bytes], { type: a.mime })); el.appendChild(h('img', { src: a.url, alt: '' })); } return el; }
        case 'whiteout': return pos(h('div', { class: 'pe-obj', style: { background: o.fill || '#fff', boxShadow: '0 0 0 1px rgba(0,0,0,.08)' } }), o.x, o.y, o.w, o.h);
        case 'redact': return pos(h('div', { class: 'pe-obj pe-redact' + (o.fill === '#ffffff' ? ' white' : ''), title: 'Blacked out: what is under this box is removed for good when you download' }), o.x, o.y, o.w, o.h);
        case 'rect': case 'ellipse': {
          const el = pos(h('div', { class: 'pe-obj pass' }), o.x, o.y, o.w, o.h), lw = o.stroke ? (o.lw || 2) : 0;
          const s = svg('svg', { viewBox: '0 0 ' + Math.max(0.01, o.w) + ' ' + Math.max(0.01, o.h), preserveAspectRatio: 'none', style: 'left:0;top:0;width:100%;height:100%' });
          const shape = (attrs) => (o.type === 'rect' ? svg('rect', Object.assign({ x: 0, y: 0, width: o.w, height: o.h }, attrs)) : svg('ellipse', Object.assign({ cx: o.w / 2, cy: o.h / 2, rx: o.w / 2, ry: o.h / 2 }, attrs)));
          s.append(shape({ fill: o.fill || 'none', stroke: o.stroke || 'none', 'stroke-width': lw * z, opacity: op, 'vector-effect': 'non-scaling-stroke' }),
            shape({ fill: 'transparent', stroke: 'transparent', 'stroke-width': 14, class: o.fill ? 'hitfill' : 'hitline', 'vector-effect': 'non-scaling-stroke' }));
          el.appendChild(s); return el;
        }
        case 'line': case 'arrow': {
          const x = Math.min(o.x1, o.x2), y = Math.min(o.y1, o.y2), w = Math.abs(o.x2 - o.x1), hh = Math.abs(o.y2 - o.y1);
          const el = pos(h('div', { class: 'pe-obj pass' }), x, y, w, hh), s = boxSvg(w, hh);
          const lx1 = o.x1 - x, ly1 = o.y1 - y, lx2 = o.x2 - x, ly2 = o.y2 - y, lw = o.lw || 2;
          s.appendChild(lineOf(lx1, ly1, lx2, ly2, { stroke: o.stroke, 'stroke-width': lw, 'stroke-linecap': 'round', opacity: op }));
          if (o.type === 'arrow') { const ang = Math.atan2(ly2 - ly1, lx2 - lx1), head = Math.max(8, lw * 4), a1 = ang + Math.PI - 0.45, a2 = ang + Math.PI + 0.45; s.appendChild(svg('path', { d: 'M' + lx2 + ' ' + ly2 + ' L' + (lx2 + Math.cos(a1) * head) + ' ' + (ly2 + Math.sin(a1) * head) + ' L' + (lx2 + Math.cos(a2) * head) + ' ' + (ly2 + Math.sin(a2) * head) + 'Z', fill: o.stroke, opacity: op })); }
          s.appendChild(lineOf(lx1, ly1, lx2, ly2, { stroke: 'transparent', 'stroke-width': Math.max(14 / z, lw), class: 'hitline' }));
          el.appendChild(s); return el;
        }
        case 'ink': {
          const b = bbox(o), el = pos(h('div', { class: 'pe-obj pass' }), b.x, b.y, b.w, b.h), s = boxSvg(b.w, b.h);
          o.strokes.forEach((st) => { const pts = []; for (let i = 0; i + 1 < st.length; i += 2) pts.push((st[i] - b.x) + ',' + (st[i + 1] - b.y)); const p = pts.join(' '); s.appendChild(svg('polyline', { points: p, fill: 'none', stroke: o.color, 'stroke-width': o.lw || 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: op })); s.appendChild(svg('polyline', { points: p, fill: 'none', stroke: 'transparent', 'stroke-width': Math.max(12 / z, o.lw || 2), class: 'hitline' })); });
          el.appendChild(s); return el;
        }
        case 'highlight': case 'underline': case 'strike': {
          const b = bbox(o), el = pos(h('div', { class: 'pe-obj pass' }), b.x, b.y, b.w, b.h);
          o.rects.forEach((r) => {
            const d = pos(h('div', { class: 'pe-hl' }), r.x - b.x, r.y - b.y, r.w, r.h);
            if (o.type === 'highlight') Object.assign(d.style, { background: o.color, opacity: o.opacity == null ? 0.45 : o.opacity, mixBlendMode: 'multiply' });
            else { const lw = Math.max(0.8, r.h / 14) * z; Object.assign(d.style, { backgroundImage: 'linear-gradient(' + o.color + ',' + o.color + ')', backgroundRepeat: 'no-repeat', backgroundSize: '100% ' + lw + 'px', backgroundPosition: '0 ' + ((o.type === 'underline' ? r.h * 0.92 : r.h * 0.55) * z - lw / 2) + 'px' }); }
            el.appendChild(d);
          });
          return el;
        }
        case 'note': { const el = pos(h('div', { class: 'pe-obj pe-note', title: o.text || 'Comment' }), o.x, o.y, 20, 20); el.innerHTML = '<svg viewBox="0 0 20 20" width="100%" height="100%" style="left:0;top:0"><path d="M1 1H14L19 6V19H1Z" fill="' + (/^#[0-9a-f]{6}$/i.test(o.color || '') ? o.color : '#f5c518') + '" stroke="#40381f" stroke-width=".8"/><path d="M5 7H15M5 11H15M5 15H12" stroke="#40381f" stroke-width=".8"/></svg>'; return el; }
        case 'link': return pos(h('div', { class: 'pe-obj pe-link' + (o.orig ? ' old' : ''), title: (o.kind === 'page' ? 'Go to page ' + o.value : o.value) || 'Link' }), o.x, o.y, o.w, o.h);
        case 'field': {
          const el = pos(h('div', { class: 'pe-obj pe-nf', title: (o.name || o.group) + (o.ftype === 'radio' ? ': ' + o.value : '') }), o.x, o.y, o.w, o.h);
          if (o.ftype === 'radio' || o.ftype === 'checkbox') { el.style.borderRadius = o.ftype === 'radio' ? '50%' : ''; el.style.fontSize = o.h * z * 0.7 + 'px'; el.textContent = o.checked ? (o.ftype === 'radio' ? '●' : '✓') : ''; }
          else { el.style.fontSize = Math.min(o.h * 0.6, 11) * z + 'px'; el.textContent = o.ftype === 'signature' ? 'Signature box' : (o.value && !Array.isArray(o.value) ? o.value : o.name) + (o.ftype === 'dropdown' ? ' ▾' : ''); }
          return el;
        }
        case 'stamp': {
          const el = pos(h('div', { class: 'pe-obj pe-stamp' }), o.x, o.y, o.w, o.h);
          Object.assign(el.style, { color: o.color, borderColor: o.color, borderWidth: Math.max(1.5, o.h / 22) * z + 'px', fontSize: Math.min(o.h * (o.sub ? 0.42 : 0.55), o.w / Math.max(4, o.label.length * 0.72)) * z + 'px', opacity: op });
          el.append(h('span', null, o.label)); if (o.sub) el.append(h('small', { style: { fontSize: Math.min(o.h * 0.2, o.w / Math.max(6, o.sub.length * 0.55)) * z + 'px' } }, o.sub));
          return el;
        }
        case 'mark': {
          const el = pos(h('div', { class: 'pe-obj pass' }), o.x, o.y, o.size, o.size), s = o.size;
          const sv = svg('svg', { viewBox: '0 0 ' + s + ' ' + s, style: 'left:0;top:0;width:100%;height:100%' });
          const st = { stroke: o.color, 'stroke-width': Math.max(1.2, s / 9), 'stroke-linecap': 'round', fill: 'none' };
          if (o.kind === 'dot') sv.appendChild(svg('circle', { cx: s / 2, cy: s / 2, r: s * 0.3, fill: o.color }));
          else if (o.kind === 'cross') sv.append(lineOf(s * 0.1, s * 0.1, s * 0.9, s * 0.9, st), lineOf(s * 0.1, s * 0.9, s * 0.9, s * 0.1, st));
          else sv.append(svg('polyline', Object.assign({ points: [s * 0.08, s * 0.52, s * 0.4, s * 0.88, s * 0.95, s * 0.1].join(' ') }, st)));
          sv.appendChild(svg('rect', { x: 0, y: 0, width: s, height: s, fill: 'transparent', class: 'hitfill' }));
          el.appendChild(sv); return el;
        }
      }
      return null;
    }

    /* ---------------- selecting, moving, resizing ---------------- */
    const objById = (id) => S.objs.find((o) => o.id === id);
    function select(id) { if (S.sel === id) return; S.sel = id; closePopup(); pvs.forEach(paintObjs); paintOpts(); }
    function bbox(o) {
      if (o.type === 'line' || o.type === 'arrow') return { x: Math.min(o.x1, o.x2), y: Math.min(o.y1, o.y2), w: Math.abs(o.x2 - o.x1), h: Math.abs(o.y2 - o.y1) };
      if (o.type === 'note') return { x: o.x, y: o.y, w: 20, h: 20 };
      if (o.type === 'mark') return { x: o.x, y: o.y, w: o.size, h: o.size };
      if (o.type === 'ink') { const all = [].concat(...o.strokes), xs = all.filter((_, i) => i % 2 === 0), ys = all.filter((_, i) => i % 2 === 1); const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; }
      if (o.rects) { const x = Math.min(...o.rects.map((r) => r.x)), y = Math.min(...o.rects.map((r) => r.y)); return { x, y, w: Math.max(...o.rects.map((r) => r.x + r.w)) - x, h: Math.max(...o.rects.map((r) => r.y + r.h)) - y }; }
      if (o.cover) return o.cover;
      return { x: o.x, y: o.y, w: o.w || 0, h: o.h || 0 };
    }
    function bindObj(pv, el, o) {
      el.addEventListener('pointerdown', (e) => {
        if (S.tool !== 'select' && S.tool !== 'text') return;
        if (S.editing === o.id) return; // typing: let the caret move
        if (e.button > 0) return;
        e.stopPropagation(); e.preventDefault();
        if (S.editing) stopEditing();
        select(o.id);
        const start = local(pv, e), orig = clone(o); let moved = false;
        before();
        const move = (ev) => {
          const p = local(pv, ev), dx = p.x - start.x, dy = p.y - start.y;
          if (!moved && Math.hypot(dx * S.zoom, dy * S.zoom) < 4) return;
          moved = true;
          const b = bbox(orig), ddx = PW.clamp(dx, -b.x, pv.vw - b.x - b.w), ddy = PW.clamp(dy, -b.y, pv.vh - b.y - b.h);
          moveObj(o, orig, ddx, ddy); paintObjs(pv);
        };
        const up = () => {
          document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
          if (moved) { commit(); afterChange(); return; }
          lastSnap = null;
          if (o.type === 'text') startEditing(o.id);
          else if (o.type === 'note') openNote(o.id);
          else if (o.type === 'link') editLink(o.id);
          else if (o.type === 'field') fieldDialog(o.id);
        };
        document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
      });
    }
    function moveObj(o, orig, dx, dy) {
      if (o.type === 'line' || o.type === 'arrow') { o.x1 = orig.x1 + dx; o.y1 = orig.y1 + dy; o.x2 = orig.x2 + dx; o.y2 = orig.y2 + dy; }
      else if (o.type === 'ink') o.strokes = orig.strokes.map((s) => s.map((v, i) => v + (i % 2 ? dy : dx)));
      else if (o.rects) o.rects = orig.rects.map((r) => Object.assign({}, r, { x: r.x + dx, y: r.y + dy }));
      else { o.x = orig.x + dx; o.y = orig.y + dy; if (o.cover) o.cover = Object.assign({}, orig.cover, { x: orig.cover.x + dx, y: orig.cover.y + dy }); }
    }
    function dragHandle(pv, cx, cy, cursor, onDrag) {
      const z = S.zoom;
      const hd = h('div', { class: 'pe-h', style: { left: cx * z + 'px', top: cy * z + 'px', cursor } });
      hd.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        const start = local(pv, e); before();
        const mv = (ev) => { const p = clampPt(pv, local(pv, ev)); onDrag(p.x - start.x, p.y - start.y, p); paintObjs(pv); };
        const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up); commit(); afterChange(); };
        document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
      });
      pv.objsEl.appendChild(hd);
    }
    function handles(pv, el, o) {
      if (!el) return;
      const or = clone(o);
      if (o.type === 'line' || o.type === 'arrow') {
        dragHandle(pv, o.x1, o.y1, 'move', (dx, dy, p) => { o.x1 = p.x; o.y1 = p.y; });
        dragHandle(pv, o.x2, o.y2, 'move', (dx, dy, p) => { o.x2 = p.x; o.y2 = p.y; });
        return;
      }
      if (o.type === 'text') {
        const txt = el.classList.contains('pe-txt') ? el : el.querySelector('.pe-txt');
        const w0 = o.w > 0 ? o.w : txt.offsetWidth / S.zoom, h0 = txt.offsetHeight / S.zoom;
        dragHandle(pv, o.x + w0, o.y + h0 / 2, 'ew-resize', (dx) => { o.w = Math.max(o.size, w0 + dx); });
        return;
      }
      if (['ink', 'highlight', 'underline', 'strike', 'note'].includes(o.type)) return;
      if (o.type === 'mark') { dragHandle(pv, o.x + o.size, o.y + o.size, 'nwse-resize', (dx, dy) => { o.size = Math.max(6, or.size + Math.max(dx, dy)); }); return; }
      const keepRatio = o.type === 'image' || o.type === 'stamp';
      [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([cx, cy]) => dragHandle(pv, o.x + cx * o.w, o.y + cy * o.h, (cx ^ cy) ? 'nesw-resize' : 'nwse-resize', (dx, dy) => {
        let x0 = or.x, y0 = or.y, x1 = or.x + or.w, y1 = or.y + or.h;
        if (cx) x1 += dx; else x0 += dx; if (cy) y1 += dy; else y0 += dy;
        let w = Math.max(4, x1 - x0), hh = Math.max(4, y1 - y0);
        if (keepRatio) { const r = or.w / or.h; if (w / hh > r) w = hh * r; else hh = w / r; }
        o.w = w; o.h = hh; o.x = cx ? or.x : or.x + or.w - w; o.y = cy ? or.y : or.y + or.h - hh;
      }));
    }
    function deleteSel() {
      const o = objById(S.sel); if (!o) return;
      S.sel = null;
      change(() => { S.objs = S.objs.filter((x) => x !== o); if (o.orig && !S.delAnnots.includes(o.orig)) S.delAnnots.push(o.orig); });
    }
    function duplicateSel() {
      const o = objById(S.sel); if (!o) return null;
      const c = Object.assign(clone(o), { id: uid(), orig: undefined, run: undefined });
      if (c.cover) { delete c.cover; delete c.bg; }
      if (c.type === 'field' && c.ftype !== 'radio') c.name = uniqueName(o.name);
      if (c.type === 'field' && c.ftype === 'radio') { c.value = 'Option ' + (S.objs.filter((x) => x.ftype === 'radio' && x.group === o.group).length + 1); c.checked = false; }
      moveObj(c, clone(c), 12, 12);
      change(() => S.objs.push(c)); select(c.id);
      return c;
    }

    /* ---------------- typing text ---------------- */
    function startEditing(id, selectAll) {
      const o = objById(id); if (!o || o.type !== 'text') return;
      const pv = pvOf(o.page); if (!pv) return;
      if (S.editing && S.editing !== id) stopEditing();
      S.sel = id; S.editing = id; pvs.forEach(paintObjs); paintOpts();
      const el = pv.objsEl.querySelector('[data-id="' + id + '"]'); if (!el) return;
      const txt = el.classList.contains('pe-txt') ? el : el.querySelector('.pe-txt');
      txt.contentEditable = 'true'; txt.spellcheck = true;
      S.editSnap = snap();
      txt.addEventListener('input', () => { o.text = txt.innerText.replace(/ /g, ' ').replace(/\n$/, ''); paintOpts(true); });
      txt.addEventListener('paste', (e) => { e.preventDefault(); const t = (e.clipboardData || window.clipboardData).getData('text/plain'); document.execCommand('insertText', false, t); });
      txt.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); stopEditing(); } e.stopPropagation(); });
      txt.addEventListener('blur', () => setTimeout(() => { if (S.editing === id && !optsBar.contains(document.activeElement) && document.activeElement !== txt) stopEditing(); }, 200));
      txt.focus();
      const sel = window.getSelection(), range = document.createRange(); range.selectNodeContents(txt); if (!selectAll) range.collapse(false); sel.removeAllRanges(); sel.addRange(range);
    }
    function stopEditing() {
      const id = S.editing; if (!id) return;
      S.editing = null;
      const o = objById(id), before0 = S.editSnap; S.editSnap = null;
      if (o && !String(o.text).trim() && !o.cover) {
        S.objs = S.objs.filter((x) => x !== o); if (S.sel === id) S.sel = null;
        if (S.undo.length && S.undo[S.undo.length - 1] === snap()) S.undo.pop(); // the empty box was never used
      } else if (before0 && snap() !== before0) { S.undo.push(before0); S.redo = []; }
      afterChange();
    }
    function refocusEditing() {
      if (!S.editing) return; const o = objById(S.editing), pv = o && pvOf(o.page); if (!pv) return;
      const el = pv.objsEl.querySelector('[data-id="' + o.id + '"]'); if (!el) return; placeText(el, o);
      const txt = el.classList.contains('pe-txt') ? el : el.querySelector('.pe-txt'); if (document.activeElement !== txt) txt.focus();
    }

    /* ---------------- options bar ---------------- */
    function paintOpts(soft) {
      if (soft) { const w = optsBar.querySelector('.pe-warn'); const o = objById(S.sel); if (w && o) w.textContent = warnText(o); return; }
      PW.clear(optsBar);
      const o = objById(S.sel), t = S.tool;
      const set = (fn) => { if (o) { if (S.editing === o.id) fn(o); else change(() => fn(o)); } else fn(null); paintOpts(); if (S.editing) refocusEditing(); };
      const sep = () => h('span', { class: 'pe-sep' });
      const lbl = (s) => h('span', { class: 'pe-lbl' }, s);
      const colour = (title, val, cb) => { const i = h('input', { type: 'color', value: val || '#000000', title, 'aria-label': title }); i.addEventListener('change', () => cb(i.value)); return i; };
      const sel2 = (title, val, list, cb) => h('select', { title, 'aria-label': title, onChange: (e) => cb(e.target.value) }, list.map(([v, l]) => h('option', { value: v, selected: String(v) === String(val) }, l)));
      const toggle = (icon, title, on, cb) => { const b = btn(icon, title, () => cb(!on), { iconOnly: true, cls: on ? 'on' : '' }); b.setAttribute('aria-pressed', String(on)); b.addEventListener('pointerdown', (e) => e.preventDefault()); return b; };
      const add = (...els) => els.forEach((e) => e && optsBar.appendChild(e));
      const objActions = () => [sep(), btn('bring-to-front', 'Bring to front', () => setOrder(o.id, 'front'), { iconOnly: true }), btn('send-to-back', 'Send to back', () => setOrder(o.id, 'back'), { iconOnly: true }),
        btn('copy', 'Copy', () => duplicateSel(), { iconOnly: true, title: 'Make a copy' }), btn('trash-2', 'Delete', () => deleteSel(), { iconOnly: true, title: 'Delete (Del)' })];
      const widths = [[1, '1 pt'], [2, '2 pt'], [3, '3 pt'], [4, '4 pt'], [6, '6 pt'], [8, '8 pt']];
      const textCtl = (src) => {
        const upd = (k) => (v) => set((x) => {
          const s = x || S.text;
          if (x && x.cover && (k === 'size' || k === 'font')) { const base = x.y + E.BASELINE[x.font] * x.size; s[k] = k === 'size' ? +v : v; x.y = base - E.BASELINE[x.font] * x.size; }
          else s[k] = k === 'size' ? +v : v;
        });
        add(sel2('Font', src.font, FONT_NAMES, upd('font')),
          sel2('Size', src.size, Array.from(new Set(SIZES.concat([Math.round(src.size * 10) / 10]))).sort((a, b) => a - b).map((s) => [s, s + ' pt']), upd('size')),
          toggle('bold', 'Bold', !!src.bold, upd('bold')), toggle('italic', 'Italic', !!src.italic, upd('italic')), toggle('underline', 'Underline', !!src.underline, upd('underline')),
          colour('Text colour', src.color, upd('color')),
          toggle('align-left', 'Align left', (src.align || 'left') === 'left', () => upd('align')('left')), toggle('align-center', 'Centre', src.align === 'center', () => upd('align')('center')), toggle('align-right', 'Align right', src.align === 'right', () => upd('align')('right')));
        if (o && o.cover) add(sep(), lbl('Behind'), colour('Colour behind the text', o.bg, (v) => set((x) => { x.bg = v; })));
        else {
          const kind = src.boxStroke && src.boxFill ? 'both' : src.boxStroke ? 'line' : src.boxFill ? 'fill' : '';
          const setKind = (v) => set((x) => { const s0 = x || S.text; s0.boxStroke = v === 'line' || v === 'both' ? (s0.boxStroke || '#1f3a93') : ''; s0.boxFill = v === 'fill' || v === 'both' ? (s0.boxFill || '#fff3bf') : ''; if (s0.boxStroke && !s0.boxLw) s0.boxLw = 1; });
          add(sep(), sel2('Frame', kind, [['', 'No frame'], ['line', 'Frame'], ['fill', 'Coloured box'], ['both', 'Frame and box']], setKind));
          if (src.boxStroke) add(colour('Frame colour', src.boxStroke, (v) => set((x) => { (x || S.text).boxStroke = v; })), sel2('Frame width', src.boxLw || 1, widths, (v) => set((x) => { (x || S.text).boxLw = +v; })));
          if (src.boxFill) add(colour('Box colour', src.boxFill, (v) => set((x) => { (x || S.text).boxFill = v; })));
        }
        add(h('span', { class: 'pe-warn' }, o ? warnText(o) : ''));
      };
      if (o) {
        if (o.type === 'text') { textCtl(o); add(...objActions()); }
        else if (o.type === 'rect' || o.type === 'ellipse') add(lbl('Border'), colour('Border colour', o.stroke || '#000000', (v) => set((x) => { x.stroke = v; })), btn('x', 'No border', () => set((x) => { x.stroke = ''; }), { iconOnly: true }), sel2('Border width', o.lw || 2, widths, (v) => set((x) => { x.lw = +v; })), sep(), lbl('Fill'), colour('Fill colour', o.fill || '#ffffff', (v) => set((x) => { x.fill = v; })), btn('x', 'No fill', () => set((x) => { x.fill = ''; }), { iconOnly: true }), sep(), opacityCtl(o, set), ...objActions());
        else if (o.type === 'line' || o.type === 'arrow') add(lbl('Colour'), colour('Colour', o.stroke, (v) => set((x) => { x.stroke = v; })), sel2('Width', o.lw || 2, widths, (v) => set((x) => { x.lw = +v; })), sep(), opacityCtl(o, set), ...objActions());
        else if (o.type === 'redact') add(lbl('Blacked out for good when you download'), sel2('Colour', o.fill || '#000000', [['#000000', 'Black'], ['#ffffff', 'White']], (v) => set((x) => { x.fill = v; })), ...objActions());
        else if (o.type === 'whiteout') add(lbl('Whiteout colour'), colour('Colour', o.fill || '#ffffff', (v) => set((x) => { x.fill = v; })), ...objActions());
        else if (o.type === 'image') add(lbl(o.sig ? 'Signature' : 'Picture'), opacityCtl(o, set), ...objActions());
        else if (o.type === 'stamp') add(lbl('Stamp'), colour('Colour', o.color, (v) => set((x) => { x.color = v; })), btn('pencil', 'Change', () => stampDialog(o), { title: 'Change the stamp' }), ...objActions());
        else if (o.type === 'ink') add(lbl('Freehand'), colour('Colour', o.color, (v) => set((x) => { x.color = v; })), sel2('Width', o.lw, [[1, '1 pt'], [2, '2 pt'], [3, '3 pt'], [5, '5 pt'], [8, '8 pt'], [12, '12 pt']], (v) => set((x) => { x.lw = +v; })), opacityCtl(o, set), ...objActions());
        else if (['highlight', 'underline', 'strike'].includes(o.type)) add(lbl({ highlight: 'Highlight', underline: 'Underline', strike: 'Strike out' }[o.type]), colour('Colour', o.color, (v) => set((x) => { x.color = v; })), ...objActions());
        else if (o.type === 'note') add(lbl('Comment'), btn('pencil', 'Edit', () => openNote(o.id)), ...objActions());
        else if (o.type === 'link') add(lbl('Link to ' + (o.kind === 'page' ? 'page ' + o.value : o.value)), btn('pencil', 'Edit', () => editLink(o.id)), ...objActions());
        else if (o.type === 'field') add(lbl((o.name || o.group) + ', ' + FIELD_WORD[o.ftype]), btn('sliders-horizontal', 'Properties', () => fieldDialog(o.id)), ...objActions());
        else if (o.type === 'mark') add(sel2('Mark', o.kind, [['check', 'Tick'], ['cross', 'Cross'], ['dot', 'Dot']], (v) => set((x) => { x.kind = v; })), colour('Colour', o.color, (v) => set((x) => { x.color = v; })), ...objActions());
        return;
      }
      if (t === 'text') { add(lbl('Click where the text should go.')); textCtl(S.text); }
      else if (t === 'edittext') add(lbl('Click a line of the PDF’s text to change it.'), btn('replace', 'Find and replace', () => openSide('find')));
      else if (t === 'whiteout') add(lbl('Drag over what you want to hide.'), colour('Colour', S.whiteColor, (v) => { S.whiteColor = v; }));
      else if (t === 'redact') add(lbl('Drag over what must go for good. Text, pictures and links under the box are removed when you download.'), sel2('Colour', S.redactFill, [['#000000', 'Black'], ['#ffffff', 'White']], (v) => { S.redactFill = v; }));
      else if (t === 'eraser') add(lbl('Drag over freehand lines to rub them out.'));
      else if (t === 'crop') {
        const k = S.cropDraft ? S.cropDraft.key : curKey(), e = S.pages.find((p) => p.key === k);
        if (S.cropDraft) add(lbl('Keep the part in the box?'), btn('crop', 'Crop this page', () => setCrop([S.cropDraft.key], S.cropDraft.r)), btn('files', 'Crop every page', () => setCrop(S.pages.map((p) => p.key), S.cropDraft.r)), btn('x', 'Cancel', () => { S.cropDraft = null; pvs.forEach(paintObjs); paintOpts(); }));
        else add(lbl('Drag over the part of the page to keep.'), e && e.crop ? btn('x', 'Remove the crop on this page', () => setCrop([k], null)) : null, S.pages.some((p) => p.crop) ? btn('x', 'Remove every crop', () => setCrop(S.pages.map((p) => p.key), null)) : null);
      }
      else if (t === 'rect' || t === 'ellipse' || t === 'line' || t === 'arrow') add(lbl('Drag on the page.'), lbl('Colour'), colour('Colour', S.shape.stroke, (v) => { S.shape.stroke = v; }), sel2('Width', S.shape.lw, widths, (v) => { S.shape.lw = +v; }), t === 'rect' || t === 'ellipse' ? lbl('Fill') : null, t === 'rect' || t === 'ellipse' ? sel2('Fill', S.shape.fill, [['', 'None'], ['#ffffff', 'White'], ['#fff3bf', 'Yellow'], ['#d0ebff', 'Blue'], ['#d3f9d8', 'Green'], ['#ffe3e3', 'Red'], ['#000000', 'Black']], (v) => { S.shape.fill = v; }) : null);
      else if (t === 'ink') add(lbl('Draw on the page.'), colour('Colour', S.ink.color, (v) => { S.ink.color = v; }), sel2('Width', S.ink.lw, [[1, '1 pt'], [2, '2 pt'], [3, '3 pt'], [5, '5 pt'], [8, '8 pt'], [12, '12 pt (marker)']], (v) => { S.ink.lw = +v; S.ink.opacity = +v >= 12 ? 0.4 : 1; }));
      else if (t === 'highlight') add(lbl('Drag across the text.'), sel2('Colour', S.hlColor, [['#ffd400', 'Yellow'], ['#69db7c', 'Green'], ['#74c0fc', 'Blue'], ['#faa2c1', 'Pink'], ['#ffa94d', 'Orange']], (v) => { S.hlColor = v; }));
      else if (t === 'underline' || t === 'strike') add(lbl('Drag across the text.'), colour('Colour', S.lineColor, (v) => { S.lineColor = v; }));
      else if (t === 'note') add(lbl('Click where the comment should go.'));
      else if (t === 'mark') add(lbl('Click to place.'), sel2('Mark', S.mark.kind, [['check', 'Tick'], ['cross', 'Cross'], ['dot', 'Dot']], (v) => { S.mark.kind = v; }), sel2('Size', S.mark.size, [[10, 'Small'], [14, 'Medium'], [20, 'Large'], [28, 'Extra large']], (v) => { S.mark.size = +v; }), colour('Colour', S.mark.color, (v) => { S.mark.color = v; }));
      else if (t === 'link') add(lbl('Drag over the area to link, or click a link to change it.'));
      else if (t === 'delimage') add(lbl('Tap a picture to remove it. Tap again to keep it.'));
      else if (t === 'place') add(lbl('Click on the page to place it.'), btn('x', 'Cancel', () => setTool('select')));
      else if (FIELD_TOOLS[t]) add(lbl('Click or drag on the page to add a ' + FIELD_WORD[FIELD_TOOLS[t]] + '.'));
      else if (S.formEdit) add(lbl('Tap a field to change or remove it.'), btn('check', 'Done', () => { stopFormEdit(); paintAllLayers(); paintOpts(); }));
    }
    const warnText = (o) => { if (o.type !== 'text') return ''; const bad = E.unsupported(o.text); return bad.length ? 'These letters will show as ? in the PDF: ' + bad.slice(0, 8).join(' ') : ''; };
    function opacityCtl(o, set) { const r = h('input', { type: 'range', min: 10, max: 100, step: 5, value: Math.round((o.opacity == null ? 1 : o.opacity) * 100), title: 'See-through', 'aria-label': 'See-through' }); r.addEventListener('change', () => set((x) => { x.opacity = +r.value / 100; })); return h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '4px' } }, PW.icon('blend', 16), r); }

    /* ---------------- comments ---------------- */
    let popup = null;
    function closePopup() { if (popup) { const p = popup; popup = null; if (p._done) p._done(); p.remove(); } }
    function openNote(id, fresh) {
      const o = objById(id); if (!o) return; const pv = pvOf(o.page); if (!pv) return;
      closePopup(); const z = S.zoom;
      const ta = h('textarea', { placeholder: 'Write a comment', 'aria-label': 'Comment' }); ta.value = o.text || '';
      const au = h('input', { type: 'text', value: o.author || '', placeholder: 'Your name', 'aria-label': 'Your name', style: { width: '100px', border: '0', background: 'transparent', fontSize: '11px' } });
      const p = h('div', { class: 'pe-popup', style: { left: Math.max(0, Math.min(o.x * z + 24, pv.vw * z - 230)) + 'px', top: o.y * z + 'px' } }, ta,
        h('div', { class: 'pe-row' }, au, h('span', null, h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => { p._done = null; closePopup(); S.sel = o.id; deleteSel(); } }, 'Delete'), h('button', { type: 'button', class: 'btn btn-primary btn-sm', onClick: () => closePopup() }, 'Done'))));
      p._done = () => {
        const v = ta.value, a = au.value.trim(); lsSet(AUTHOR_KEY, a);
        if (!v.trim()) { if (fresh) { S.objs = S.objs.filter((x) => x !== o); if (S.undo.length && S.undo[S.undo.length - 1] === snap()) S.undo.pop(); afterChange(); } return; }
        if (v !== o.text || a !== o.author) change(() => { o.text = v; o.author = a; });
      };
      p.addEventListener('pointerdown', (e) => e.stopPropagation());
      popup = p; pv.objsEl.appendChild(p); setTimeout(() => ta.focus(), 30);
    }

    /* ---------------- links ---------------- */
    async function linkDialog(o) {
      const kind = h('select', null, [['url', 'Web address'], ['email', 'Email address'], ['phone', 'Phone number'], ['page', 'Page in this PDF']].map(([v, l]) => h('option', { value: v, selected: o.kind === v }, l)));
      const val = h('input', { type: 'text', value: o.kind === 'page' ? '' : o.value || '' });
      const pageSel = h('select', null, S.pages.map((p, i) => h('option', { value: p.key, selected: o.target === p.key }, 'Page ' + (i + 1))));
      const valLbl = h('label', null, 'Web address'), valRow = h('div', null, valLbl, val), pageRow = h('div', null, h('label', null, 'Go to'), pageSel);
      const sync = () => { const k = kind.value; valRow.hidden = k === 'page'; pageRow.hidden = k !== 'page'; val.placeholder = k === 'email' ? 'name@example.com' : k === 'phone' ? '+1 416 555 0100' : 'https://example.com'; valLbl.textContent = { email: 'Email address', phone: 'Phone number' }[k] || 'Web address'; };
      kind.addEventListener('change', sync); sync();
      const res = await dialog(o.orig || o.value ? 'Change link' : 'Add a link', h('div', null, ...field('Link to', kind), valRow, pageRow), [['Cancel', null], ['Save link', () => {
        if (kind.value !== 'page' && !val.value.trim()) { PW.toast('Type where the link should go.', 'error'); return undefined; }
        return true;
      }, true]]);
      if (!res) return false;
      o.kind = kind.value;
      if (o.kind === 'page') { o.target = pageSel.value; o.value = S.pages.findIndex((p) => p.key === o.target) + 1; } else { o.value = val.value.trim(); o.target = null; }
      return true;
    }
    function setLink(o, data) { change(() => { Object.assign(o, data); if (o.orig) { if (!S.delAnnots.includes(o.orig)) S.delAnnots.push(o.orig); o.orig = undefined; } }); }
    async function editLink(id) { const o = objById(id); if (!o) return; const copy = clone(o); if (await linkDialog(copy)) setLink(o, { kind: copy.kind, value: copy.value, target: copy.target }); }

    /* ---------------- form fields ---------------- */
    async function fieldDialog(id) {
      const o = objById(id); if (!o) return;
      const ft = o.ftype, body = h('div');
      const name = h('input', { type: 'text', value: ft === 'radio' ? o.group : o.name || '' });
      body.append(...field(ft === 'radio' ? 'Group name (buttons with the same group work together)' : 'Field name (each field needs its own)', name));
      let def, opts2, multi, maxLen, comb, size, radioVal, checked;
      if (ft === 'radio') { radioVal = h('input', { type: 'text', value: o.value || '' }); body.append(...field('This button’s value', radioVal)); checked = h('input', { type: 'checkbox', checked: !!o.checked }); body.append(h('label', { class: 'pe-chk' }, checked, 'Chosen at the start')); const n = S.objs.filter((x) => x.type === 'field' && x.ftype === 'radio' && x.group === o.group).length; body.append(h('p', { class: 'pe-empty' }, 'This group has ' + n + ' button' + (n === 1 ? '' : 's') + '. Add more with Forms, then Radio button.')); }
      if (ft === 'checkbox') { checked = h('input', { type: 'checkbox', checked: !!o.checked }); body.append(h('label', { class: 'pe-chk' }, checked, 'Ticked at the start')); }
      if (ft === 'text' || ft === 'multiline') { def = h('input', { type: 'text', value: o.value || '' }); body.append(...field('Starting text (optional)', def)); }
      if (ft === 'dropdown' || ft === 'list') {
        opts2 = h('textarea', { rows: 5 }); opts2.value = (o.options || []).join('\n'); body.append(...field('Options, one per line', opts2));
        def = h('input', { type: 'text', value: Array.isArray(o.value) ? o.value.join(', ') : o.value || '' }); body.append(...field('Chosen at the start (optional)', def));
        multi = h('input', { type: 'checkbox', checked: !!o.multi }); if (ft === 'list') body.append(h('label', { class: 'pe-chk' }, multi, 'Allow more than one choice'));
      }
      if (ft === 'text') {
        maxLen = h('input', { type: 'number', min: 0, max: 500, value: o.maxLength || '' }); body.append(...field('Most letters allowed (optional)', maxLen));
        comb = h('input', { type: 'checkbox', checked: !!o.comb }); body.append(h('label', { class: 'pe-chk' }, comb, 'One letter per box (needs the most letters set)'));
      }
      if (ft !== 'checkbox' && ft !== 'radio' && ft !== 'signature') { size = h('select', null, [[0, 'Auto'], [8, '8 pt'], [10, '10 pt'], [12, '12 pt'], [14, '14 pt'], [18, '18 pt']].map(([v, l]) => h('option', { value: v, selected: (o.fontSize || 0) === v }, l))); body.append(...field('Text size', size)); }
      const req = h('input', { type: 'checkbox', checked: !!o.required }); body.append(h('label', { class: 'pe-chk' }, req, 'Must be filled in'));
      const ro = h('input', { type: 'checkbox', checked: !!o.readOnly }); if (ft !== 'signature') body.append(h('label', { class: 'pe-chk' }, ro, 'Read only'));
      const all = h('input', { type: 'checkbox', checked: !!o.allPages }); if (ft !== 'radio') body.append(h('label', { class: 'pe-chk' }, all, 'Repeat on every page'));
      const res = await dialog('Field properties', body, [['Delete field', 'delete'], ['Cancel', null], ['Save', () => {
        const nm = name.value.trim(); if (!nm) { PW.toast('Give the field a name.', 'error'); return undefined; }
        if (ft !== 'radio' && nm !== o.name && uniqueName(nm) !== nm) { PW.toast('Another field already has this name.', 'error'); return undefined; }
        return true;
      }, true]]);
      if (res === 'delete') { S.sel = o.id; deleteSel(); return; }
      if (!res) return;
      change(() => {
        if (ft === 'radio') {
          const g = name.value.trim(); o.group = g; o.value = radioVal.value.trim() || o.value;
          if (checked.checked) S.objs.forEach((x) => { if (x.type === 'field' && x.ftype === 'radio' && x.group === g) x.checked = false; });
          o.checked = checked.checked;
        } else o.name = name.value.trim();
        if (ft === 'checkbox') o.checked = checked.checked;
        if (def) o.value = (ft === 'dropdown' || ft === 'list') ? def.value.split(',').map((s) => s.trim()).filter(Boolean) : def.value;
        if (opts2) o.options = opts2.value.split('\n').map((s) => s.trim()).filter(Boolean);
        if (multi) o.multi = multi.checked;
        if (maxLen) o.maxLength = +maxLen.value || 0;
        if (comb) o.comb = comb.checked && !!o.maxLength;
        if (size) o.fontSize = +size.value;
        o.required = req.checked; o.readOnly = ro.checked; o.allPages = ft !== 'radio' && all.checked;
      });
    }
    async function fieldEditDialog(f) {
      const ed = S.fieldEdits[f.name] || {};
      const name = h('input', { type: 'text', value: ed.rename || f.name });
      const req = h('input', { type: 'checkbox', checked: ed.required != null ? ed.required : !!f.required });
      const ro = h('input', { type: 'checkbox', checked: ed.readOnly != null ? ed.readOnly : !!f.readOnly });
      const body = h('div', null, h('p', { class: 'pe-empty' }, 'A ' + (FIELD_WORD[f.type] || 'field') + ' that is already in this PDF.'), ...field('Field name', name),
        h('label', { class: 'pe-chk' }, req, 'Must be filled in'), h('label', { class: 'pe-chk' }, ro, 'Read only'));
      let opts2 = null;
      if (f.type === 'dropdown' || f.type === 'list') { opts2 = h('textarea', { rows: 5 }); opts2.value = (ed.options || f.options || []).join('\n'); body.append(...field('Options, one per line', opts2)); }
      const res = await dialog('Change field', body, [[ed.remove ? 'Keep this field' : 'Remove this field', 'remove'], ['Cancel', null], ['Save', true, true]]);
      if (!res) return;
      change(() => {
        const e2 = S.fieldEdits[f.name] = Object.assign({}, S.fieldEdits[f.name]);
        if (res === 'remove') { if (e2.remove) delete e2.remove; else e2.remove = true; }
        else {
          const nm = name.value.trim(); if (nm && nm !== f.name) e2.rename = nm; else delete e2.rename;
          if (req.checked !== !!f.required) e2.required = req.checked; else delete e2.required;
          if (ro.checked !== !!f.readOnly) e2.readOnly = ro.checked; else delete e2.readOnly;
          if (opts2) { const list = opts2.value.split('\n').map((s) => s.trim()).filter(Boolean); if (list.join('\n') !== (f.options || []).join('\n')) e2.options = list; else delete e2.options; }
        }
        if (!Object.keys(e2).length) delete S.fieldEdits[f.name];
      });
    }

    /* ---------------- pictures, signatures, stamps ---------------- */
    function visibleSpot() {
      const pv = pvOf(curKey()), r = scroll.getBoundingClientRect(), pr = pv.slot.getBoundingClientRect();
      const cy = PW.clamp((r.top + r.height / 2 - pr.top) / Math.max(1, pr.height), 0.15, 0.85);
      return { pv, x: pv.vw / 2, y: pv.vh * cy };
    }
    function placeObj(obj) { // drop in the middle of the page in view; then it can be dragged
      const { pv, x, y } = visibleSpot();
      const o = Object.assign({ id: uid(), page: pv.key }, obj); o.x = PW.clamp(x - o.w / 2, 0, Math.max(0, pv.vw - o.w)); o.y = PW.clamp(y - o.h / 2, 0, Math.max(0, pv.vh - o.h));
      change(() => S.objs.push(o)); setTool('select'); select(o.id);
      return o;
    }
    function addAsset(a) { const id = uid('a'); S.assets[id] = { bytes: a.bytes, mime: a.mime }; return id; }
    async function addImageFile(f) {
      const a = await imageAsset(f), id = addAsset(a);
      const { pv } = visibleSpot(); const w = Math.min(pv.vw * 0.5, a.w * 0.75), hh = w * a.h / a.w;
      return placeObj({ type: 'image', asset: id, w, h: hh });
    }
    async function pickImage() {
      const [f] = await PW.ui.pickFiles({ accept: 'image/*' }); if (!f) return;
      try { await addImageFile(f); PW.toast('Picture added. Drag it into place.'); } catch (e) { PW.toast(e.message || 'This picture could not be added.', 'error'); }
    }
    function sigObj(a, maxW, maxH) { const s = Math.min(maxW / a.w, maxH / a.h); return { type: 'image', asset: addAsset(a), w: a.w * s, h: a.h * s, sig: true }; }
    function waitToPlace(obj, msg) { setTool('place'); S.pendingPlace = { obj }; PW.toast(msg); }
    async function signNow() { const a = await signatureDialog(); if (a) waitToPlace(sigObj(a, 160, 70), 'Click where your signature should go.'); }
    async function signInto(key, w) {
      const a = await signatureDialog(); if (!a) return;
      const o = Object.assign({ id: uid(), page: key }, sigObj(a, w.w, w.h)); o.x = w.x + (w.w - o.w) / 2; o.y = w.y + (w.h - o.h) / 2;
      change(() => S.objs.push(o));
      return o;
    }
    async function stampDialog(existing) {
      const st = existing ? { label: STAMPS.includes(existing.label) ? existing.label : 'Approved', author: existing.author || '', fmt: existing.fmt || 'long', color: existing.color, custom: STAMPS.includes(existing.label) ? '' : existing.label } : { label: 'Approved', author: lsGet(AUTHOR_KEY, ''), fmt: 'long', color: STAMP_COLOURS.Approved, custom: '' };
      const prev = h('div', { class: 'pe-stamp-prev' });
      const sub = () => [st.author ? 'By ' + st.author : '', todayStr(st.fmt)].filter(Boolean).join(', ');
      const paintPrev = () => { PW.clear(prev); const label = st.custom || st.label; prev.appendChild(h('div', { class: 'pe-stamp', style: { width: '240px', height: '80px', color: st.color, border: '3px solid ' + st.color, fontSize: Math.min(32, 240 / Math.max(4, label.length * 0.72)) + 'px' } }, h('span', null, label), sub() ? h('small', { style: { fontSize: '13px' } }, sub()) : null)); };
      const custom = h('input', { type: 'text', value: st.custom, placeholder: 'Or type your own words', 'aria-label': 'Your own words', onInput: () => { st.custom = custom.value.trim(); paintPrev(); } });
      const swWrap = h('div'); const paintSw = () => { PW.clear(swWrap); swWrap.appendChild(swatchPicker(st.color, (c) => { st.color = c; paintPrev(); })); };
      const labelSel = h('select', { onChange: () => { st.label = labelSel.value; st.custom = ''; custom.value = ''; st.color = STAMP_COLOURS[st.label] || '#c92a2a'; paintSw(); paintPrev(); } }, STAMPS.map((s) => h('option', { value: s, selected: s === st.label }, s)));
      const author = h('input', { type: 'text', value: st.author, placeholder: 'Name (optional)', onInput: () => { st.author = author.value.trim(); paintPrev(); } });
      const fmt = h('select', { onChange: () => { st.fmt = fmt.value; paintPrev(); } }, [['long', todayStr('long')], ['iso', todayStr('iso')], ['us', todayStr('us')], ['time', todayStr('time')], ['none', 'No date']].map(([v, l]) => h('option', { value: v, selected: st.fmt === v }, l)));
      paintSw(); paintPrev();
      const ok = await dialog(existing ? 'Change stamp' : 'Add a stamp', h('div', null, ...field('Stamp', labelSel), custom, ...field('Name on the stamp', author), ...field('Date', fmt), h('label', null, 'Colour'), swWrap, prev), [['Cancel', null], [existing ? 'Save' : 'Place stamp', true, true]]);
      if (!ok) return;
      if (st.author) lsSet(AUTHOR_KEY, st.author);
      const data = { label: st.custom || st.label, sub: sub(), author: st.author, fmt: st.fmt, color: st.color };
      if (existing) { change(() => Object.assign(existing, data)); return; }
      waitToPlace(Object.assign({ type: 'stamp', w: 180, h: 60 }, data), 'Click where the stamp should go.');
    }

    /* ---------------- side panels: find, comments, fields, attachments ---------------- */
    function openSide(kind) { S.side = S.side === kind ? null : kind; if (S.side === 'find') loadAllRuns(); paintSide(); }
    function paintSide() {
      side.hidden = !S.side; PW.clear(side);
      if (S.side !== 'find' && S.find.hits.length) { S.find.hits = []; paintAllLayers(); }
      if (!S.side) return;
      const head = (t) => h('h3', null, t, btn('x', 'Close', () => { S.side = null; paintSide(); }, { iconOnly: true }));
      if (S.side === 'find') {
        const q = h('input', { type: 'text', value: S.find.q, placeholder: 'Find', 'aria-label': 'Find', onKeydown: (e) => { if (e.key === 'Enter') doFind(); } });
        const rep = h('input', { type: 'text', value: S.find.rep, placeholder: 'Replace with', 'aria-label': 'Replace with' });
        const mc = h('input', { type: 'checkbox', checked: S.find.mc });
        const info = h('p', { class: 'pe-empty pe-findinfo' }, S.find.hits.length ? (S.find.cur + 1) + ' of ' + S.find.hits.length + ' matches' : S.find.q ? 'No matches.' : 'Finds words in the PDF and in text you added.');
        const doFind = async () => { S.find.q = q.value; S.find.mc = mc.checked; S.find.rep = rep.value; await findAll(); paintSide(); goHit(0); };
        side.append(head('Find and replace'), q, rep, h('label', { class: 'pe-chk' }, mc, 'Match case'),
          h('div', { class: 'pe-row' }, h('button', { type: 'button', class: 'btn btn-soft btn-sm', onClick: doFind }, 'Find'), h('button', { type: 'button', class: 'btn btn-ghost btn-sm', disabled: !S.find.hits.length, onClick: () => goHit(S.find.cur + 1) }, 'Next'),
            h('button', { type: 'button', class: 'btn btn-soft btn-sm', disabled: !S.find.hits.length, onClick: async () => { S.find.rep = rep.value; const keep = S.find.cur; replaceHits([S.find.hits[S.find.cur]]); await findAll(); paintSide(); goHit(Math.min(keep, S.find.hits.length - 1)); } }, 'Replace'),
            h('button', { type: 'button', class: 'btn btn-primary btn-sm', disabled: !S.find.hits.length, onClick: async () => { S.find.rep = rep.value; const n = S.find.hits.length; replaceHits(S.find.hits); await findAll(); paintSide(); PW.toast('Replaced ' + n + (n === 1 ? ' match.' : ' matches.')); } }, 'Replace all')), info,
          h('button', { type: 'button', class: 'btn btn-soft btn-sm', disabled: !S.find.hits.length, onClick: () => { const n = redactHits(S.find.hits); PW.toast(n ? 'Blacked out ' + n + (n === 1 ? ' match' : ' matches') + '. They are removed for good when you download.' : 'Nothing to black out.'); } }, PW.icon('eye-off', 16), 'Black out all matches'),
          h('p', { class: 'pe-empty' }, 'Replaced words in the PDF are written over the old line in a similar font.'));
        return;
      }
      if (S.side === 'comments') {
        side.appendChild(head('Comments'));
        const list = S.annotsInfo.filter((a) => a.kind === 'comment' && !S.delAnnots.includes(a.ref)).map((a) => ({ old: a })).concat(S.objs.filter((o) => o.type === 'note').map((o) => ({ o })));
        if (!list.length) side.appendChild(h('p', { class: 'pe-empty' }, 'No comments yet. Use Annotate, then Comment, to add one.'));
        list.forEach((it) => {
          if (it.o) { const pi = S.pages.findIndex((p) => p.key === it.o.page); side.appendChild(h('div', { class: 'pe-item', onClick: () => { pvOf(it.o.page).slot.scrollIntoView({ block: 'center' }); select(it.o.id); openNote(it.o.id); } }, h('small', null, 'Page ' + (pi + 1) + (it.o.author ? ', ' + it.o.author : '')), it.o.text || '(empty)')); return; }
          const a = it.old, pentry = S.pages.find((p) => p.src === a.page), pi = S.pages.indexOf(pentry);
          const text = (S.annotEdits[a.ref] && S.annotEdits[a.ref].contents != null) ? S.annotEdits[a.ref].contents : a.text;
          const ta = h('textarea', { rows: 3, 'aria-label': 'Comment text' }); ta.value = text || '';
          side.appendChild(h('div', { class: 'pe-item' }, h('small', null, (pi >= 0 ? 'Page ' + (pi + 1) : 'On a deleted page') + (a.author ? ', ' + a.author : '')), ta,
            h('div', { class: 'pe-row' }, h('button', { type: 'button', class: 'btn btn-soft btn-sm', onClick: () => change(() => { S.annotEdits[a.ref] = { contents: ta.value }; }) }, 'Save'), h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => change(() => { S.delAnnots.push(a.ref); }) }, 'Delete'),
              pentry ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => pvOf(pentry.key).slot.scrollIntoView({ block: 'center' }) }, 'Show') : null)));
        });
        return;
      }
      if (S.side === 'fields') {
        side.appendChild(head('Form fields'));
        const rows = S.fieldsInfo.filter((f) => f.widgets.length).map((f) => ({ f })).concat(S.objs.filter((o) => o.type === 'field').map((o) => ({ o })));
        if (!rows.length) side.appendChild(h('p', { class: 'pe-empty' }, 'This PDF has no form fields yet. Use Forms to add some.'));
        rows.forEach((r) => {
          if (r.f) {
            const f = r.f, ed = S.fieldEdits[f.name] || {}, v = S.fields[f.name];
            side.appendChild(h('div', { class: 'pe-item', onClick: () => fieldEditDialog(f) }, h('small', null, (FIELD_WORD[f.type] || f.type) + (ed.remove ? ', will be removed' : '') + ((ed.required != null ? ed.required : f.required) ? ', must be filled in' : '')), ed.rename || f.name,
              f.type !== 'signature' ? h('small', null, Array.isArray(v) ? v.join(', ') : v === true ? 'Ticked' : v === false ? 'Not ticked' : String(v || '')) : null));
          } else { const o = r.o; side.appendChild(h('div', { class: 'pe-item', onClick: () => { pvOf(o.page).slot.scrollIntoView({ block: 'center' }); select(o.id); fieldDialog(o.id); } }, h('small', null, 'New ' + FIELD_WORD[o.ftype]), o.ftype === 'radio' ? o.group + ': ' + o.value : o.name)); }
        });
        return;
      }
      if (S.side === 'attach') {
        side.appendChild(head('Attachments'));
        if (!S.attachments.length) side.appendChild(h('p', { class: 'pe-empty' }, 'Files you attach are kept inside the PDF.'));
        S.attachments.forEach((a, i) => side.appendChild(h('div', { class: 'pe-item' }, a.name, h('small', null, PW.formatBytes(S.assets[a.asset] ? S.assets[a.asset].bytes.length : 0)), h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => change(() => S.attachments.splice(i, 1)) }, 'Remove'))));
        side.appendChild(h('button', { type: 'button', class: 'btn btn-soft btn-sm', onClick: () => attachFile() }, PW.icon('paperclip', 16), 'Attach a file'));
      }
    }
    async function findAll() {
      const q = S.find.q; S.find.hits = [];
      if (!q) { S.find.cur = -1; paintAllLayers(); return []; }
      const norm = (s) => (S.find.mc ? s : s.toLowerCase()), nq = norm(q);
      for (const entry of S.pages) {
        if (entry.src != null && S.pages.find((p) => p.src === entry.src) === entry) {
          const runs = await runsFor(entry.src), edited = new Set(S.objs.filter((o) => o.page === entry.key && o.run).map((o) => o.run));
          runs.forEach((r) => { if (!edited.has(r.id) && norm(r.text).includes(nq)) S.find.hits.push({ key: entry.key, run: r.id, src: entry.src }); });
        }
        S.objs.filter((o) => o.page === entry.key && o.type === 'text' && norm(o.text).includes(nq)).forEach((o) => S.find.hits.push({ key: entry.key, obj: o.id }));
      }
      S.find.cur = S.find.hits.length ? 0 : -1;
      paintAllLayers();
      return S.find.hits;
    }
    function goHit(i) {
      if (!S.find.hits.length) return; S.find.cur = ((i % S.find.hits.length) + S.find.hits.length) % S.find.hits.length;
      const hit = S.find.hits[S.find.cur], pv = pvOf(hit.key); if (!pv) return;
      paintAllLayers();
      const el = hit.obj ? pv.objsEl.querySelector('[data-id="' + hit.obj + '"]') : pv.runs.querySelector('.pe-run.cur');
      (el || pv.slot).scrollIntoView({ block: 'center' });
      if (hit.obj) select(hit.obj);
      const info = side.querySelector('.pe-findinfo'); if (info) info.textContent = (S.find.cur + 1) + ' of ' + S.find.hits.length + ' matches';
    }
    /** A black box over each match: over the words themselves in the PDF's text, over the whole box of added text. */
    function redactHits(hits) {
      const re = new RegExp(S.find.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), S.find.mc ? 'g' : 'gi'), boxes = [];
      for (const hit of hits) {
        if (!hit) continue;
        if (hit.obj) { const o = objById(hit.obj); if (o) { const el = pvOf(o.page) && pvOf(o.page).objsEl.querySelector('[data-id="' + o.id + '"]'); const b = bbox(o); boxes.push({ page: o.page, x: b.x, y: b.y, w: b.w || (el ? el.offsetWidth / S.zoom : 50), h: b.h || (el ? el.offsetHeight / S.zoom : o.size * 1.2) }); } continue; }
        const run = (S.runs[hit.src] || []).find((r) => r.id === hit.run); if (!run) continue;
        const cw = run.w / Math.max(1, run.text.length); let m; re.lastIndex = 0;
        while ((m = re.exec(run.text))) { // letters spread evenly; a little extra on each side so no edge of a letter is left
          const x0 = run.x + m.index * cw - cw * 0.35, x1 = run.x + (m.index + m[0].length) * cw + cw * 0.35;
          boxes.push({ page: hit.key, x: Math.max(0, x0), y: run.y - run.size * 0.08, w: x1 - Math.max(0, x0), h: run.h + run.size * 0.16 });
          if (!m[0].length) re.lastIndex++;
        }
      }
      if (boxes.length) change(() => boxes.forEach((b) => S.objs.push(Object.assign({ id: uid(), type: 'redact', fill: S.redactFill }, b))));
      return boxes.length;
    }
    function replaceHits(hits) {
      const re = new RegExp(S.find.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), S.find.mc ? 'g' : 'gi'), rep = S.find.rep;
      change(() => {
        for (const hit of hits) {
          if (!hit) continue;
          if (hit.obj) { const o = objById(hit.obj); if (o) o.text = o.text.replace(re, () => rep); continue; }
          const pv = pvOf(hit.key), run = (S.runs[hit.src] || []).find((r) => r.id === hit.run); if (!pv || !run) continue;
          if (S.objs.some((o) => o.page === pv.key && o.run === run.id)) continue;
          S.objs.push(runObj(pv, run, run.text.replace(re, () => rep)));
        }
      });
    }

    /* ---------------- attachments, title ---------------- */
    async function addAttachments(files) {
      const items = [];
      for (const f of files) { if (f.size > 50e6) { PW.toast(f.name + ' is over 50 MB, so it was left out.', 'error'); continue; } const id = uid('f'); S.assets[id] = { bytes: new Uint8Array(await f.arrayBuffer()), mime: f.type || 'application/octet-stream' }; items.push({ asset: id, name: f.name, mime: f.type || 'application/octet-stream' }); }
      if (items.length) change(() => S.attachments.push(...items));
      return items.length;
    }
    async function attachFile() {
      const files = await PW.ui.pickFiles({ accept: '*/*', multiple: true }); if (!files.length) return;
      const n = await addAttachments(files);
      if (n) { PW.toast(n + (n === 1 ? ' file attached.' : ' files attached.')); if (S.side !== 'attach') openSide('attach'); }
    }
    async function infoDialog() {
      let t0 = '', a0 = ''; try { t0 = ldoc.getTitle() || ''; a0 = ldoc.getAuthor() || ''; } catch (e) { /* none */ }
      const title = h('input', { type: 'text', value: S.info.title != null ? S.info.title : t0 }), author = h('input', { type: 'text', value: S.info.author != null ? S.info.author : a0 });
      const ok = await dialog('Title and author', h('div', null, ...field('Title', title), ...field('Author', author)), [['Cancel', null], ['Save', true, true]]);
      if (ok) change(() => { S.info = { title: title.value, author: author.value }; });
    }

    /* ---------------- saving and closing ---------------- */
    function changedFields() { const out = {}; for (const k in S.fields) if (JSON.stringify(S.fields[k]) !== JSON.stringify(S.initialFields[k])) out[k] = S.fields[k]; return out; }
    function model() {
      const keys = new Set(S.pages.map((p) => p.key));
      const objs = S.objs.filter((o) => {
        if (!keys.has(o.page)) return false;
        if (o.type === 'text' && !String(o.text).trim() && !o.cover) return false;
        if (o.orig) return false; // an untouched link stays as it is in the PDF
        if (o.type === 'link' && o.kind === 'page' && o.target && !keys.has(o.target)) return false;
        return true;
      });
      return { pages: S.pages, objs, fields: changedFields(), fieldEdits: S.fieldEdits, delAnnots: S.delAnnots, annotEdits: S.annotEdits, delImages: S.delImages, attachments: S.attachments, info: Object.keys(S.info).length ? S.info : null };
    }
    /** Save; pages with black-out boxes are then drawn as pictures, so what was under a box is gone for good. */
    async function build(onStep) {
      if (S.editing) stopEditing();
      const first = await E.export(L, S.bytes, model(), S.assets);
      if (!first.report.redact.length) return first;
      if (onStep) onStep('Blacking out ' + first.report.redact.length + (first.report.redact.length === 1 ? ' page…' : ' pages…'));
      const d = await view.openPdf(first.bytes), items = [];
      try {
        for (const it of first.report.redact) {
          const page = await d.getPage(it.index + 1), vp = page.getViewport({ scale: 1 });
          const c = await view.renderPage(page, { scale: Math.min(200 / 72, Math.sqrt(30e6 / (vp.width * vp.height))), background: '#ffffff', annotations: false });
          items.push({ index: it.index, rects: it.rects, image: { bytes: await canvasBytes(c, 'image/jpeg'), mime: 'image/jpeg' } });
          c.width = c.height = 0;
        }
      } finally { d.destroy(); }
      const second = await E.applyRedactions(L, first.bytes, items);
      first.report.redacted = second.report;
      first.report.warnings.push(second.report.pages === 1 ? 'The blacked-out page is now a picture, so its words can no longer be picked or searched.' : 'The ' + second.report.pages + ' blacked-out pages are now pictures, so their words can no longer be picked or searched.');
      return { bytes: second.bytes, report: first.report };
    }
    async function save() {
      const busy = h('div', { class: 'pe-busy' }, h('span', { class: 'spinner' }), 'Saving your PDF…'); app.appendChild(busy);
      try {
        const { bytes, report } = await build((t) => { busy.lastChild.textContent = t; });
        PW.download(new Blob([bytes], { type: 'application/pdf' }), PW.baseName(S.name) + '-edited.pdf');
        const warn = report.warnings.filter((w) => !/blacked-out page/.test(w));
        PW.toast(warn.length ? warn[0] : report.redacted ? 'Your edited PDF is downloading. ' + report.warnings[report.warnings.length - 1] : 'Your edited PDF is downloading.', warn.length ? 'error' : undefined);
        S.savedAt = snap() + JSON.stringify(S.fields);
        return bytes;
      } catch (e) { console.error(e); PW.toast('Sorry, the PDF could not be saved: ' + (e.message || e), 'error'); return null; }
      finally { busy.remove(); }
    }
    async function close() {
      if (S.editing) stopEditing();
      if (dirty() && S.savedAt !== snap() + JSON.stringify(S.fields)) {
        await autosave();
        const r = await dialog('Close the editor?', h('p', null, 'Your changes are not downloaded yet. They are kept on this device, so you can pick them up next time you open the PDF Editor.'), [['Keep editing', null], ['Close', true, true]]);
        if (!r) return;
      } else await idb.clear();
      teardown(); if (opts.onClose) opts.onClose();
    }
    const onKey = (e) => {
      if (!document.body.contains(app) || document.querySelector('.pe-dlg-back')) return;
      const tag = (e.target && e.target.tagName) || '', typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);
      const k = (e.key || '').toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 's') { e.preventDefault(); save(); return; }
      if (typing) return;
      if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && S.sel) { e.preventDefault(); deleteSel(); }
      else if (e.key === 'Escape') { if (S.sel) select(null); else if (S.tool !== 'select') setTool('select'); }
      else if (S.sel && e.key.startsWith('Arrow')) { const o = objById(S.sel), d = e.shiftKey ? 10 : 1; e.preventDefault(); change(() => moveObj(o, clone(o), e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0, e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0)); }
    };
    const onHash = () => { if (document.body.contains(app)) { autosave(); teardown(); } };
    const onHide = () => { if (dirty()) autosave(); };
    document.addEventListener('keydown', onKey);
    window.addEventListener('hashchange', onHash);
    window.addEventListener('pagehide', onHide);
    let scrollT = null;
    scroll.addEventListener('scroll', () => { clearTimeout(scrollT); scrollT = setTimeout(() => { if (!app.classList.contains('no-thumbs')) { const k = curKey(); thumbs.querySelectorAll('.pe-th').forEach((n) => n.classList.toggle('cur', n.dataset.key === k)); } }, 120); }, { passive: true });
    function teardown() {
      document.removeEventListener('keydown', onKey); window.removeEventListener('hashchange', onHash); window.removeEventListener('pagehide', onHide);
      clearTimeout(saveTimer);
      if (io) io.disconnect(); closeMenu(); app.remove(); document.body.classList.remove('pe-open');
      Object.values(S.assets).forEach((a) => { if (a.url) { URL.revokeObjectURL(a.url); delete a.url; } });
      try { vdoc.destroy(); } catch (e) { /* ignore */ }
    }

    /* ---------------- start ---------------- */
    syncPages(); S.zoom = 0; setZoom(fitZoom());
    paintAllLayers(); if (!app.classList.contains('no-thumbs')) paintThumbs(); paintOpts();
    undoB.disabled = true; redoB.disabled = true;
    if (opts.restore) { S.undo.push(JSON.stringify(Object.assign(JSON.parse(snap()), { objs: S.objs.filter((o) => o.orig), fields: clone(S.initialFields) }))); undoB.disabled = false; PW.toast('Your unsaved edits are back.'); }
    else if (S.fieldsInfo.some((f) => f.widgets.length && f.type !== 'button' && f.type !== 'other')) PW.toast('This PDF has a form. Tap a field to fill it in.');
    // handles for the self-test and for checks in a real browser
    return { S, E, L, app, setTool, change, build, save, close: teardown, model, pvs, pvOf, setCrop, insertFiles, eraseAt, setOrder, redactHits, paintThumbs, editRun, runsFor, runsIn, findAll, replaceHits, select, deleteSel, duplicateSel, undo, redo, insertBlank, turnPage, dupPage, delPage, movePage, finishGesture, paintAllLayers, startEditing, stopEditing, setZoom, loadAllImages, toggleImage, addImageFile, addAttachments, setLink, signInto, objById, uniqueName };
  }

  /* ------------------------------------------------------------------ *
   * A sample PDF with text, a picture, a form and a link, to try the editor
   * ------------------------------------------------------------------ */
  async function samplePdf() {
    const L = await PW.lib('pdflib');
    const doc = await L.PDFDocument.create();
    doc.setTitle('PocketNimbus sample form'); doc.setAuthor('PocketNimbus');
    const font = await doc.embedFont(L.StandardFonts.Helvetica), bold = await doc.embedFont(L.StandardFonts.HelveticaBold), serif = await doc.embedFont(L.StandardFonts.TimesRoman);
    const ink = L.rgb(0.12, 0.11, 0.09), soft = L.rgb(0.42, 0.4, 0.36), blue = L.rgb(0.1, 0.33, 0.7);
    const p = doc.addPage([595.28, 841.89]);
    p.drawRectangle({ x: 0, y: 771.89, width: 595.28, height: 70, color: L.rgb(0.18, 0.36, 0.33) });
    p.drawText('Membership form', { x: 48, y: 796, size: 26, font: bold, color: L.rgb(1, 1, 1) });
    p.drawText('Riverside Community Centre', { x: 48, y: 740, size: 14, font: bold, color: ink });
    p.drawText('Please fill in this form and sign it at the bottom. The yearly fee is $40.', { x: 48, y: 718, size: 11, font, color: ink });
    p.drawText('Classes start on Monday, 4 January 2027.', { x: 48, y: 702, size: 11, font, color: ink });
    const si = PW.sampleImage(480, 320, 1), c = si.canvas || si;
    const png = await doc.embedPng(new Uint8Array(await (await PW.encode(c, 'png')).arrayBuffer()));
    p.drawImage(png, { x: 400, y: 600, width: 150, height: 100 });
    const form = doc.getForm();
    const lab = (t, y) => p.drawText(t, { x: 48, y, size: 11, font: bold, color: ink });
    lab('Full name', 660); form.createTextField('Full name').addToPage(p, { x: 48, y: 632, width: 300, height: 22, font });
    lab('Email', 612); form.createTextField('Email').addToPage(p, { x: 48, y: 584, width: 300, height: 22, font });
    lab('Membership', 562); const g = form.createRadioGroup('Membership');
    ['Adult', 'Student', 'Senior'].forEach((v, i) => { g.addOptionToPage(v, p, { x: 48 + i * 110, y: 538, width: 14, height: 14 }); p.drawText(v, { x: 68 + i * 110, y: 541, size: 11, font, color: ink }); });
    lab('Class', 512); const dd = form.createDropdown('Class'); dd.addOptions(['Yoga', 'Pottery', 'Painting', 'Swimming']); dd.addToPage(p, { x: 48, y: 484, width: 200, height: 22, font });
    form.createCheckBox('Newsletter').addToPage(p, { x: 48, y: 452, width: 14, height: 14 }); p.drawText('Send me the monthly newsletter', { x: 70, y: 455, size: 11, font, color: ink });
    p.drawText('Visit our website for the timetable.', { x: 48, y: 410, size: 11, font, color: blue });
    const ctx = doc.context;
    p.node.addAnnot(ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: [48, 406, 230, 422], Border: [0, 0, 0], A: { S: 'URI', URI: L.PDFString.of('https://example.com/timetable') } })));
    p.drawText('Signature', { x: 48, y: 150, size: 11, font: bold, color: ink });
    p.drawLine({ start: { x: 48, y: 110 }, end: { x: 300, y: 110 }, thickness: 0.8, color: soft });
    p.drawText('Date', { x: 340, y: 150, size: 11, font: bold, color: ink });
    p.drawLine({ start: { x: 340, y: 110 }, end: { x: 547, y: 110 }, thickness: 0.8, color: soft });
    const p2 = doc.addPage([595.28, 841.89]);
    p2.drawText('Centre rules', { x: 48, y: 780, size: 22, font: bold, color: ink });
    ['Members must show their card at the front desk.', 'The pool is closed on public holidays.', 'Classes cost $10 each for members.', 'Please tidy the room after your class.', 'Lost property is kept for 30 days.']
      .forEach((r, i) => p2.drawText((i + 1) + '. ' + r, { x: 48, y: 740 - i * 24, size: 12, font: serif, color: ink }));
    return new File([await doc.save()], 'sample-form.pdf', { type: 'application/pdf' });
  }

  /* ------------------------------------------------------------------ *
   * Tool page
   * ------------------------------------------------------------------ */
  PW.define('pdf-editor', {
    mount(root) {
      const ready = PW.loadScript(CORE);
      let current = null;
      const status = h('p', { class: 'pe-empty', 'aria-live': 'polite' });
      const restoreBox = h('div');
      const open = async (file, restore) => {
        try {
          await ready;
          let srcInfo;
          if (restore) srcInfo = { bytes: restore.bytes, name: restore.name, base: restore.base };
          else {
            const bytes = new Uint8Array(await file.arrayBuffer());
            let isPdf = false; for (let i = 0; i < Math.min(bytes.length - 4, 1024); i++) if (bytes[i] === 0x25 && bytes[i + 1] === 0x50 && bytes[i + 2] === 0x44 && bytes[i + 3] === 0x46) { isPdf = true; break; }
            if (!isPdf) throw new Error((file.name || 'This file') + ' is not a PDF.');
            srcInfo = { bytes, name: file.name || 'document.pdf', base: PW.baseName(file.name || 'document') };
            await idb.clear();
          }
          status.textContent = 'Opening…';
          current = await openEditor(srcInfo, { restore, onClose: () => { current = null; paintRestore(); }, askPassword: async () => window.prompt('This PDF has a password. Type it to open the PDF.') });
          status.textContent = '';
          return current;
        } catch (e) { console.error(e); status.textContent = ''; PW.toast(e.message || 'This PDF could not be opened.', 'error'); return null; }
      };
      const paintRestore = async () => {
        PW.clear(restoreBox);
        const saved = await idb.get(); if (!saved) return;
        restoreBox.appendChild(h('div', { class: 'pe-restore' }, PW.icon('history', 18), h('span', null, 'You have unsaved edits on ', h('b', null, saved.name), ' from ' + new Date(saved.when).toLocaleString() + '.'),
          h('button', { type: 'button', class: 'btn btn-primary btn-sm', onClick: () => open(null, saved) }, 'Pick up where you left off'),
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: async () => { await idb.clear(); paintRestore(); } }, 'Discard')));
      };
      const zone = PW.ui.dropzone({ accept: 'application/pdf,.pdf', title: 'Drop a PDF here to edit it', hint: 'Change text, fill in forms, add pictures, sign, highlight and more. Everything happens on this device.', icon: 'file-pen-line', chooseLabel: 'Choose a PDF', sampleLabel: 'or try a sample form', onSample: async () => { try { await open(await samplePdf()); } catch (e) { console.error(e); PW.toast('The sample could not be made: ' + (e.message || e), 'error'); } }, onFiles: (files) => files && files[0] && open(files[0]) });
      root.appendChild(h('div', { class: 'pe-intro' }, restoreBox, zone, status,
        h('ul', { class: 'pe-feats' }, ['Change text', 'Add text', 'Find and replace', 'Fill in forms', 'Make forms', 'Pictures', 'Sign', 'Stamps', 'Whiteout', 'Highlight', 'Freehand', 'Comments', 'Shapes', 'Links', 'Black out for good', 'Crop pages', 'Add pages from other PDFs or pictures', 'Move, turn and add pages', 'Attachments', 'Undo'].map((t) => h('li', null, t)))));
      paintRestore();
      PW.pdfEditor = { open, samplePdf, get editor() { return current; } };
      return { load: (f) => open(f), ready };
    },
    samplePdf, openEditor,
    async selfTest() {
      await PW.loadScript(CORE);
      const out = [], L = await PW.lib('pdflib');
      const f = await samplePdf(), bytes = new Uint8Array(await f.arrayBuffer());
      const ed = await openEditor({ bytes, name: 'sample-form.pdf', base: 'sample-form' });
      try {
        Object.assign(ed.S.fields, { 'Full name': 'Rajan Patel', Membership: 'Student', Newsletter: true, Class: ['Pottery'] });
        ed.change(() => ed.S.objs.push({ id: 't1', page: 'p0', type: 'text', x: 60, y: 300, w: 0, text: 'Signed today', font: 'helv', size: 14, color: '#c00000', bold: true }));
        const runs = await ed.runsFor(0), run = runs.find((r) => /yearly fee/.test(r.text));
        out.push({ name: 'reads the PDF’s own text lines', ok: !!run && Math.abs(run.size - 11) < 0.2, info: run ? run.text : runs.map((r) => r.text).join(' | ') });
        ed.S.find.q = '$40'; await ed.findAll(); ed.S.find.rep = '$45'; ed.replaceHits(ed.S.find.hits);
        const { bytes: outBytes, report } = await ed.build();
        const form = (await L.PDFDocument.load(outBytes)).getForm();
        out.push({ name: 'form values are saved', ok: form.getTextField('Full name').getText() === 'Rajan Patel' && form.getRadioGroup('Membership').getSelected() === 'Student' && form.getCheckBox('Newsletter').isChecked() && form.getDropdown('Class').getSelected()[0] === 'Pottery', info: report.warnings.join('; ') });
        const v = await PW.tools['pdf-to-images'].kit.openPdf(outBytes), tc = await (await v.getPage(1)).getTextContent(), text = tc.items.map((i) => i.str).join(' ');
        out.push({ name: 'added and replaced text is real text', ok: /Signed today/.test(text) && /\$45/.test(text), info: text.slice(0, 160) });
        v.destroy();
      } finally { ed.close(); }
      return out;
    },
  });
})(window.PW);
