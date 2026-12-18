/* Markdown kit: screens for the Markdown tools in Developer tools. Logic lives in tools/_md-core.js; the
 * Markdown reader and the text screen come from tools/_text-kit.js. Everything runs in the browser on this
 * device. Nothing is sent anywhere. Your last text and options are kept in localStorage (pw:txt:* and pw:md:*). */
(function (PW) {
  'use strict';
  const CORE = 'tools/_md-core.js', TEXT = 'tools/_text-kit.js', YAML = 'vendor/js-yaml/js-yaml.min.js', WORD = 'tools/word-editor.js';
  const h = (...x) => PW.h(...x);
  let M = PW.mdCore, K = PW.textKit;
  const store = {
    get(k, d) { try { const v = localStorage.getItem('pw:md:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('pw:md:' + k, JSON.stringify(v)); } catch (e) { /* full or private mode */ } },
  };

  /* ---------- small helpers ---------- */
  const btn = (icon, label, fn, primary, cls) => { const b = h('button', { type: 'button', class: 'btn' + (primary ? ' btn-primary' : '') + (cls ? ' ' + cls : '') }, PW.icon(icon, 16), label); b.addEventListener('click', fn); return b; };
  const iconBtn = (icon, label, fn, dis) => { const b = h('button', { type: 'button', class: 'btn btn-ghost btn-icon btn-sm', 'aria-label': label, title: label, disabled: !!dis }, PW.icon(icon, 16)); b.addEventListener('click', fn); return b; };
  const save = (text, name, type) => PW.download(new Blob([text], { type: (type || 'text/plain') + ';charset=utf-8' }), name);
  const copyB = (get, label, primary) => btn('copy', label || 'Copy', () => { const t = get(); if (t) PW.copyText(t); else PW.toast('Nothing to copy yet', 'error'); }, primary !== false);
  const acts = (...b) => h('div', { class: 'tk-actions' }, ...b.filter(Boolean));
  function textOut(out, text, o) {
    o = o || {};
    out.appendChild(h('div', { class: 'tk-out' + (o.mono !== false ? ' mono' : '') }, text || h('span', { class: 'tk-meta' }, o.empty || 'Nothing yet.')));
    const a = acts(copyB(() => text, o.copyLabel));
    if (o.file !== false) a.appendChild(btn('download', 'Download', () => save(text, o.file || 'document.md', o.type || 'text/markdown')));
    (o.more || []).forEach((b) => a.appendChild(b));
    out.appendChild(a);
  }
  const meta = (out, s) => out.appendChild(h('p', { class: 'tk-meta' }, s));
  const errOut = (out, s) => out.appendChild(h('p', { class: 'tk-err' }, s));
  const tiles = (out, list) => out.appendChild(h('div', { class: 'tk-tiles' }, ...list.map(([l, v]) => h('div', { class: 'tk-tile' }, h('span', null, l), h('b', null, String(v))))));
  function table(out, head, rows, cls) {
    out.appendChild(h('div', { class: 'tk-tbl-wrap' }, h('table', { class: 'tk-tbl' }, head ? h('thead', null, h('tr', null, ...head.map((x) => h('th', null, x)))) : null,
      h('tbody', null, ...rows.map((r) => h('tr', null, ...r.map((c, i) => h('td', { class: (cls && cls[i]) || '' }, c == null ? '' : c))))))));
  }
  const nf = (x, d) => Number(x).toLocaleString(undefined, { maximumFractionDigits: d == null ? 0 : d });
  const plural = (k, one, many) => nf(k) + ' ' + (k === 1 ? one : many || one + 's');
  const preview = (md, images) => { const d = h('div', { class: 'tk-md' }); d.innerHTML = K.mdToHtml(md, { images: !!images }); return d; };
  const firstHeading = (md) => { const x = K.headings(md)[0]; return x ? x.text : ''; };
  const slug = (s, d) => (K.slugify(s || '') || d || 'document').slice(0, 60);
  const PAGE_CSS = 'body{font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem;color:#1f2328}h1,h2{border-bottom:1px solid #d8dee4;padding-bottom:.3em}pre{background:#f6f8fa;padding:1em;overflow:auto;border-radius:6px}code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.9em}:not(pre)>code{background:#eff1f3;padding:.15em .35em;border-radius:4px}blockquote{margin:0;padding:0 1em;border-left:4px solid #d0d7de;color:#59636e}table{border-collapse:collapse}th,td{border:1px solid #d0d7de;padding:.4em .8em}img{max-width:100%}li.tk-task{list-style:none;margin-left:-1.3em}kbd{font-family:ui-monospace,Menlo,monospace;font-size:.85em;border:1px solid #d0d7de;border-bottom-width:2px;border-radius:4px;padding:0 .35em}details{border:1px solid #d0d7de;border-radius:6px;padding:.3em .8em;margin:.6em 0}summary{cursor:pointer;font-weight:600}.tk-alert{border-left:4px solid #0969da;padding:.1em 1em;margin:1em 0}.tk-alert-t{font-weight:600}.tk-alert-tip{border-color:#1a7f37}.tk-alert-important{border-color:#8250df}.tk-alert-warning{border-color:#9a6700}.tk-alert-caution{border-color:#cf222e}.tk-fn{font-size:.9em;color:#59636e}.tk-img-off{border:1px dashed #d0d7de;border-radius:4px;padding:0 .4em;color:#59636e}@media print{body{margin:0;max-width:none}pre,blockquote,table,img{break-inside:avoid}h1,h2,h3{break-after:avoid}}';
  const fullHtml = (body, title) => '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>' + K.esc(title || 'Document') + '</title>\n<style>' + PAGE_CSS + '</style>\n</head>\n<body>\n' + body + '\n</body>\n</html>\n';
  const go = (id) => { location.hash = '#/t/' + id; };
  /** Hands Markdown to the MD to PDF tool and opens it. */
  function toPdf(md, name) {
    if (!String(md).trim()) { PW.toast('Add some Markdown first', 'error'); return; }
    PW.store.set('text:markdown-to-pdf', String(md).slice(0, 200000));
    const o = PW.store.get('opts:markdown-to-pdf', {}) || {};
    if (name) { o.filename = slug(name); PW.store.set('opts:markdown-to-pdf', o); }
    go('markdown-to-pdf');
  }
  /** Hands Markdown to the Markdown Builder (as sections) and opens it. */
  function toBuilder(sections, fm) { store.set('builder', { sections, fm: fm || '', v: 1 }); go('markdown-builder'); }

  /* Pane with two tabs: Preview and Markdown. */
  function previewPane(getMd, o) {
    o = o || {};
    let tab = store.get((o.key || 'pane') + ':tab', 'preview');
    const body = h('div', { class: 'mk-pane-body' });
    const tabs = h('div', { class: 'mk-tabs', role: 'tablist' });
    const mk = (id, label) => { const b = h('button', { type: 'button', role: 'tab', class: 'mk-tab', 'aria-selected': String(tab === id) }, label); b.addEventListener('click', () => { tab = id; store.set((o.key || 'pane') + ':tab', id); draw(); }); return b; };
    const tP = mk('preview', 'Preview'), tM = mk('markdown', 'Markdown');
    tabs.append(tP, tM);
    function draw() {
      tP.setAttribute('aria-selected', String(tab === 'preview')); tM.setAttribute('aria-selected', String(tab === 'markdown'));
      const md = getMd();
      PW.clear(body);
      if (tab === 'preview') body.appendChild(md.trim() ? preview(md, o.images && o.images()) : h('p', { class: 'tk-meta' }, 'Your page shows here.'));
      else body.appendChild(h('pre', { class: 'tk-out mono mk-src' }, md));
    }
    const name = () => (o.name ? o.name() : slug(firstHeading(getMd()))) ;
    const bar = acts(
      copyB(() => getMd(), 'Copy Markdown'),
      btn('download', 'Save .md', () => save(getMd(), (o.fileName ? o.fileName() : name() + '.md'), 'text/markdown')),
      btn('file-code', 'Save .html', () => { const md = getMd(); save(fullHtml(K.mdToHtml(md, { images: true }), firstHeading(md)), name() + '.html', 'text/html'); }),
      o.pdf === false ? null : btn('file-text', 'Make a PDF', () => toPdf(getMd(), name())),
      ...(o.more || []));
    const el = h('div', { class: 'out-card mk-pane' }, h('div', { class: 'mk-pane-head' }, h('h3', null, o.title || 'Result'), tabs), body, bar);
    return { el, draw };
  }

  function css() {
    if (document.getElementById('mk-css')) return;
    document.head.appendChild(h('style', { id: 'mk-css' }, `
    .mk .tk-lab { display: block; font-size: 12.5px; color: var(--muted); margin: 10px 0 4px; }
    .mk .tk-out { white-space: pre-wrap; word-break: break-word; background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; margin: 10px 0 0; font-size: 14px; line-height: 1.45; min-height: 44px; max-height: 60vh; overflow: auto; }
    .mk .mono, .mk-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-variant-ligatures: none; font-size: 14px; }
    .mk .tk-meta { color: var(--muted); font-size: 12.5px; margin: 8px 0 0; } .mk .tk-err { color: #b3261e; font-size: 13.5px; margin: 8px 0 0; }
    .mk .tk-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .mk .tk-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; margin-top: 12px; }
    .mk .tk-tile { border: 1px solid var(--line); border-radius: 12px; padding: 8px 10px; background: #fff; } .mk .tk-tile span { display: block; font-size: 12px; color: var(--muted); } .mk .tk-tile b { font-size: 20px; }
    .mk .tk-tbl-wrap { overflow: auto; max-height: 60vh; margin-top: 8px; border: 1px solid var(--line); border-radius: 12px; background: #fff; }
    .mk .tk-tbl { border-collapse: collapse; width: 100%; font-size: 13.5px; } .mk .tk-tbl th, .mk .tk-tbl td { text-align: left; padding: 6px 10px; border-bottom: 1px solid var(--line); vertical-align: top; }
    .mk .tk-tbl th { position: sticky; top: 0; background: #fafaf7; font-size: 12.5px; } .mk .tk-tbl td.c { font-family: ui-monospace, Menlo, Consolas, monospace; } .mk .tk-tbl td.w { word-break: break-all; } .mk .tk-tbl td.n { text-align: right; font-variant-numeric: tabular-nums; }
    .mk .tk-field { margin: 8px 0; } .mk .tk-field .input, .mk select.input, .mk input.input { font-size: 16px; width: 100%; }
    .mk label.mk-chk { display: flex; gap: 8px; align-items: center; margin: 6px 0; }
    .mk textarea.input { width: 100%; resize: vertical; font-size: 16px; line-height: 1.45; }
    .mk .tk-md { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 4px 16px; margin-top: 10px; overflow: auto; line-height: 1.55; font-size: 15.5px; word-wrap: break-word; }
    .mk .tk-md h1, .mk .tk-md h2 { border-bottom: 1px solid var(--line); padding-bottom: .2em; } .mk .tk-md h1 { font-size: 1.7em; } .mk .tk-md h2 { font-size: 1.35em; } .mk .tk-md h3 { font-size: 1.15em; }
    .mk .tk-md code { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: .9em; background: #f3f2ee; padding: .1em .3em; border-radius: 4px; }
    .mk .tk-md pre { background: #f3f2ee; padding: 10px 12px; border-radius: 8px; overflow: auto; } .mk .tk-md pre code { background: none; padding: 0; }
    .mk .tk-md blockquote { margin: 0; padding: 0 1em; border-left: 3px solid var(--line); color: var(--muted); }
    .mk .tk-md table { border-collapse: collapse; display: block; overflow: auto; } .mk .tk-md th, .mk .tk-md td { border: 1px solid var(--line); padding: 5px 10px; }
    .mk .tk-md img { max-width: 100%; } .mk .tk-md li.tk-task { list-style: none; margin-left: -1.2em; } .mk .tk-md mark { background: #fff1a8; }
    .mk .tk-md kbd { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: .85em; border: 1px solid var(--line); border-bottom-width: 2px; border-radius: 4px; padding: 0 .35em; background: #fafaf7; }
    .mk .tk-md details { border: 1px solid var(--line); border-radius: 8px; padding: 4px 10px; margin: .6em 0; } .mk .tk-md summary { cursor: pointer; font-weight: 600; }
    .mk .tk-alert { border-left: 4px solid #1a73e8; padding: 2px 12px; margin: .8em 0; border-radius: 0 8px 8px 0; background: #f3f8ff; } .mk .tk-alert > p.tk-alert-t { font-weight: 600; margin: .4em 0; }
    .mk .tk-alert-tip { border-color: #1e8e3e; background: #f2faf4; } .mk .tk-alert-important { border-color: #8430ce; background: #f8f2fd; } .mk .tk-alert-warning { border-color: #e37400; background: #fff8ef; } .mk .tk-alert-caution { border-color: #c5221f; background: #fdf2f1; }
    .mk .tk-fn { font-size: .9em; color: var(--muted); } .mk .tk-img-off { display: inline-block; border: 1px dashed var(--line); border-radius: 6px; padding: 2px 8px; font-size: .9em; color: var(--muted); }
    .mk-pane-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; } .mk-pane-head h3 { margin: 0; font-size: 15px; }
    .mk-tabs { display: inline-flex; border: 1px solid var(--line); border-radius: 999px; padding: 2px; background: #fafaf7; }
    .mk-tab { border: 0; background: none; padding: 5px 14px; border-radius: 999px; font: inherit; font-size: 13.5px; cursor: pointer; color: var(--muted); min-height: 34px; }
    .mk-tab[aria-selected="true"] { background: #fff; color: inherit; box-shadow: 0 1px 2px rgba(0,0,0,.12); font-weight: 600; }
    .mk-pane-body .tk-md { max-height: 70vh; } .mk-src { max-height: 70vh; }
    .mk-add { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 6px; margin-top: 8px; }
    .mk-add button { display: flex; align-items: center; gap: 6px; justify-content: flex-start; border: 1px solid var(--line); background: #fff; border-radius: 10px; padding: 8px 10px; font: inherit; font-size: 13.5px; cursor: pointer; min-height: 40px; text-align: left; }
    .mk-add button:hover { border-color: #1a73e8; }
    .mk-sec { border: 1px solid var(--line); border-radius: 12px; background: #fff; margin-top: 10px; }
    .mk-sec.on { border-color: #1a73e8; box-shadow: 0 0 0 1px #1a73e8; }
    .mk-sec-head { display: flex; align-items: center; gap: 4px; padding: 4px 4px 4px 10px; border-bottom: 1px solid var(--line); background: #fafaf7; border-radius: 12px 12px 0 0; }
    .mk-sec-head .mk-sec-name { flex: 1; font-size: 13px; font-weight: 600; display: flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .mk-sec-body { padding: 8px 10px 10px; }
    .mk-row { display: flex; gap: 8px; align-items: flex-end; } .mk-row > * { flex: 1; min-width: 0; } .mk-row > .mk-narrow { flex: 0 0 96px; }
    .mk-fmt { display: flex; gap: 4px; flex-wrap: wrap; margin-bottom: 4px; }
    .mk-fmt button { border: 1px solid var(--line); background: #fff; border-radius: 8px; min-width: 36px; min-height: 34px; font: inherit; font-size: 13px; cursor: pointer; }
    .mk-grid-wrap { overflow: auto; border: 1px solid var(--line); border-radius: 10px; }
    .mk-grid { border-collapse: collapse; } .mk-grid td { border: 1px solid var(--line); padding: 0; min-width: 110px; }
    .mk-grid td input { border: 0; width: 100%; min-width: 110px; padding: 8px; font: inherit; font-size: 15px; background: transparent; }
    .mk-grid tr:first-child td input { font-weight: 600; background: #fafaf7; }
    .mk-grid td.mk-al { padding: 2px; background: #fafaf7; } .mk-grid td.mk-al select { width: 100%; font-size: 13px; border: 0; background: transparent; padding: 4px; }
    .mk-empty { text-align: center; color: var(--muted); padding: 18px 10px; border: 1px dashed var(--line); border-radius: 12px; margin-top: 10px; font-size: 14px; }
    .mk-badge-prev { display: flex; align-items: center; justify-content: center; min-height: 80px; background: #fff; border: 1px solid var(--line); border-radius: 12px; margin-top: 10px; padding: 12px; }
    .mk-badge-prev img { max-width: 100%; height: auto; }
    .mk-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; } .mk-chips button { border: 1px solid var(--line); background: #fff; border-radius: 999px; padding: 4px 12px; font: inherit; font-size: 13px; cursor: pointer; min-height: 32px; }
    .mk-slides { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; margin-top: 10px; }
    .mk-slide { position: relative; aspect-ratio: 16 / 9; overflow: hidden; border: 1px solid var(--line); border-radius: 10px; background: #fff; cursor: pointer; }
    .mk-slide.r43 { aspect-ratio: 4 / 3; } .mk-slide.dark { background: #1d1f24; color: #eee; border-color: #1d1f24; }
    .mk-slide .mk-slide-in { position: absolute; left: 0; top: 0; width: 960px; height: 540px; padding: 40px 56px; box-sizing: border-box; transform-origin: 0 0; font-size: 28px; line-height: 1.4; overflow: hidden; }
    .mk-slide.r43 .mk-slide-in { height: 720px; }
    .mk-slide .mk-slide-n { position: absolute; right: 6px; bottom: 4px; font-size: 11px; color: var(--muted); background: rgba(255,255,255,.8); border-radius: 6px; padding: 0 5px; }
    .mk-slide-in h1 { font-size: 64px; margin: 0 0 20px; } .mk-slide-in h2 { font-size: 48px; margin: 0 0 18px; } .mk-slide-in pre { font-size: 22px; background: rgba(127,127,127,.12); padding: 14px; border-radius: 10px; } .mk-slide-in img { max-width: 100%; max-height: 380px; }
    .mk-slide-in table { border-collapse: collapse; } .mk-slide-in th, .mk-slide-in td { border: 1px solid rgba(127,127,127,.4); padding: 6px 12px; }
    .mk-show { position: fixed; inset: 0; z-index: 9999; background: #000; display: flex; align-items: center; justify-content: center; touch-action: pan-y; }
    .mk-show-stage { position: relative; background: #fff; color: #1f2328; overflow: hidden; box-shadow: 0 0 40px rgba(0,0,0,.5); }
    .mk-show-stage.dark { background: #1d1f24; color: #eee; }
    .mk-show-bar { position: fixed; left: 0; right: 0; bottom: 0; display: flex; justify-content: center; align-items: center; gap: 10px; padding: 8px; color: #fff; font-size: 14px; opacity: .85; }
    .mk-show-bar button { background: rgba(255,255,255,.15); color: #fff; border: 0; border-radius: 999px; min-width: 44px; min-height: 44px; font-size: 18px; cursor: pointer; }
    .mk-files { list-style: none; padding: 0; margin: 8px 0 0; } .mk-files li { display: flex; align-items: center; gap: 4px; border: 1px solid var(--line); border-radius: 10px; padding: 4px 4px 4px 10px; margin-top: 6px; background: #fff; }
    .mk-files li span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; } .mk-files li small { color: var(--muted); margin-right: 4px; white-space: nowrap; }
    .mk-cheat { display: grid; gap: 10px; margin-top: 10px; }
    .mk-cheat-row { border: 1px solid var(--line); border-radius: 12px; background: #fff; overflow: hidden; }
    .mk-cheat-row h4 { margin: 0; padding: 8px 12px; font-size: 14px; background: #fafaf7; border-bottom: 1px solid var(--line); display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .mk-cheat-row .mk-cheat-two { display: grid; gap: 0; } .mk-cheat-row pre { margin: 0; padding: 10px 12px; white-space: pre-wrap; word-break: break-word; font-size: 13.5px; border-bottom: 1px solid var(--line); }
    .mk-cheat-row .tk-md { border: 0; border-radius: 0; margin: 0; padding: 2px 12px; font-size: 15px; }
    @media (min-width: 760px) { .mk-cheat-row .mk-cheat-two { grid-template-columns: 1fr 1fr; } .mk-cheat-row pre { border-bottom: 0; border-right: 1px solid var(--line); } }
    @media (min-width: 1000px) { .mk-two-col { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; align-items: start; } .mk-two-col > .mk-pane { position: sticky; top: 70px; margin-top: 0; } }
    `));
  }

  /* ---------- a simple form screen (fields on top, result below) ---------- */
  function control(c, opts, changed) {
    if (c.type === 'check') { const el = h('input', { type: 'checkbox' }); el.checked = !!opts[c.key]; el.addEventListener('change', () => { opts[c.key] = el.checked; changed(c.key, true); }); return h('label', { class: 'mk-chk' }, el, c.label); }
    if (c.type === 'select') {
      const el = h('select', { class: 'input', 'aria-label': c.label }, ...c.options.map(([v, l], i) => h('option', { value: String(i) }, l)));
      el.value = String(Math.max(0, c.options.findIndex(([v]) => v === opts[c.key])));
      el.addEventListener('change', () => { opts[c.key] = c.options[+el.value][0]; changed(c.key, true); });
      return h('div', { class: 'tk-field' }, h('span', { class: 'tk-lab' }, c.label), el);
    }
    const el = c.type === 'area' ? h('textarea', { class: 'input' + (c.mono ? ' mono' : ''), 'aria-label': c.label, placeholder: c.placeholder || '', spellcheck: c.mono ? 'false' : 'true', autocapitalize: c.mono ? 'off' : 'sentences', rows: c.rows || 3 })
      : h('input', { type: c.type === 'number' ? 'number' : c.type === 'color' ? 'color' : 'text', class: 'input' + (c.mono ? ' mono' : ''), 'aria-label': c.label, placeholder: c.placeholder || '', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', inputmode: c.inputmode || null });
    el.value = opts[c.key] == null ? '' : opts[c.key];
    el.addEventListener('input', () => { opts[c.key] = c.type === 'number' ? Number(el.value) : el.value; changed(c.key, false); });
    return h('div', { class: 'tk-field' + (c.cls ? ' ' + c.cls : '') }, h('span', { class: 'tk-lab' }, c.label), el);
  }

  /* ---------- the table grid editor (used by the builder and the table generator) ---------- */
  function gridEditor(state, changed, o) {
    o = o || {};
    const wrap = h('div');
    const fix = () => {
      if (!state.rows || !state.rows.length) state.rows = [['', ''], ['', '']];
      const cols = Math.max(1, ...state.rows.map((r) => r.length));
      state.rows = state.rows.map((r) => Array.from({ length: cols }, (_, i) => r[i] == null ? '' : String(r[i])));
      state.align = Array.from({ length: cols }, (_, i) => (state.align || [])[i] || '');
    };
    function draw(focus) {
      fix(); PW.clear(wrap);
      const cols = state.rows[0].length;
      const tb = h('table', { class: 'mk-grid' });
      const alRow = h('tr', null, ...state.align.map((a, ci) => {
        const sel = h('select', { 'aria-label': 'Column ' + (ci + 1) + ' alignment' }, ...[['', 'Align: auto'], ['left', 'Left'], ['center', 'Centre'], ['right', 'Right']].map(([v, l]) => h('option', { value: v }, l)));
        sel.value = a; sel.addEventListener('change', () => { state.align[ci] = sel.value; changed(); });
        return h('td', { class: 'mk-al' }, sel);
      }));
      tb.appendChild(alRow);
      state.rows.forEach((r, ri) => {
        tb.appendChild(h('tr', null, ...r.map((c, ci) => {
          const inp = h('input', { type: 'text', value: c, 'aria-label': (ri ? 'Row ' + ri : 'Header') + ', column ' + (ci + 1), placeholder: ri ? '' : 'Heading ' + (ci + 1), spellcheck: 'true', 'data-r': ri, 'data-c': ci });
          inp.addEventListener('input', () => { state.rows[ri][ci] = inp.value; changed(); });
          inp.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); if (ri === state.rows.length - 1) { state.rows.push(Array(cols).fill('')); changed(); draw([ri + 1, ci]); } else { const n = wrap.querySelector('input[data-r="' + (ri + 1) + '"][data-c="' + ci + '"]'); if (n) n.focus(); } }
          });
          inp.addEventListener('paste', (e) => {
            const t = (e.clipboardData || window.clipboardData).getData('text');
            if (!/[\t\n]/.test(t.trim())) return;
            e.preventDefault();
            const data = M.parseDelimited(t, /\t/.test(t) ? '\t' : 'auto');
            data.forEach((row, dr) => row.forEach((v, dc) => { const R = ri + dr, C = ci + dc; while (state.rows.length <= R) state.rows.push([]); state.rows[R][C] = v; }));
            changed(); draw([ri, ci]);
          });
          return h('td', null, inp);
        })));
      });
      wrap.appendChild(h('div', { class: 'mk-grid-wrap' }, tb));
      const addRow = () => { state.rows.push(Array(cols).fill('')); changed(); draw([state.rows.length - 1, 0]); };
      const addCol = () => { state.rows.forEach((r, i) => r.push(i ? '' : '')); state.align.push(''); changed(); draw([0, cols]); };
      const delRow = () => { if (state.rows.length > 1) { state.rows.pop(); changed(); draw(); } };
      const delCol = () => { if (cols > 1) { state.rows.forEach((r) => r.pop()); state.align.pop(); changed(); draw(); } };
      wrap.appendChild(acts(btn('plus', 'Row', addRow, false, 'btn-sm'), btn('plus', 'Column', addCol, false, 'btn-sm'), btn('minus', 'Row', delRow, false, 'btn-sm'), btn('minus', 'Column', delCol, false, 'btn-sm'),
        o.paste === false ? null : btn('clipboard-paste', 'Paste cells', async () => {
          try { const t = await navigator.clipboard.readText(); if (!t.trim()) return; state.rows = M.parseDelimited(t, 'auto'); state.align = []; changed(); draw(); } catch (e) { PW.toast('Long-press a cell and paste, or press Ctrl+V in a cell.', 'error'); }
        }, false, 'btn-sm')));
      if (focus) { const n = wrap.querySelector('input[data-r="' + focus[0] + '"][data-c="' + focus[1] + '"]'); if (n) n.focus(); }
    }
    draw();
    return { el: wrap, draw };
  }

  /* ================= Markdown Builder ================= */
  const LANGS = ['bash', 'js', 'ts', 'json', 'html', 'css', 'python', 'java', 'c', 'cpp', 'csharp', 'go', 'rust', 'php', 'ruby', 'swift', 'kotlin', 'sql', 'yaml', 'xml', 'diff', 'text', 'mermaid'];
  function wrapSel(ta, before, after, ph) {
    const s = ta.selectionStart, e = ta.selectionEnd, v = ta.value, sel = v.slice(s, e) || ph || '';
    ta.value = v.slice(0, s) + before + sel + after + v.slice(e);
    ta.focus(); ta.setSelectionRange(s + before.length, s + before.length + sel.length);
    ta.dispatchEvent(new Event('input'));
  }
  function fmtBar(ta) {
    const b = (label, title, fn) => { const x = h('button', { type: 'button', title, 'aria-label': title }, label); x.addEventListener('click', fn); return x; };
    return h('div', { class: 'mk-fmt' },
      b(h('b', null, 'B'), 'Bold', () => wrapSel(ta, '**', '**', 'bold')),
      b(h('i', null, 'I'), 'Italic', () => wrapSel(ta, '*', '*', 'italic')),
      b(h('s', null, 'S'), 'Strikethrough', () => wrapSel(ta, '~~', '~~', 'text')),
      b('</>', 'Code', () => wrapSel(ta, '`', '`', 'code')),
      b(PW.icon('link', 15), 'Link', () => wrapSel(ta, '[', '](https://)', 'link text')),
      b('⌨', 'Keyboard key', () => wrapSel(ta, '<kbd>', '</kbd>', 'Ctrl')),
      b('[^1]', 'Footnote mark', () => wrapSel(ta, '', '[^1]', '')));
  }
  function sectionFields(s, changed, redraw) {
    const f = [];
    const inp = (key, label, o) => { const c = control(Object.assign({ key, label, type: 'text' }, o || {}), s, () => changed()); return c; };
    const area = (key, label, o) => { const el = control(Object.assign({ key, label, type: 'area', rows: 3 }, o || {}), s, () => changed()); return el; };
    const withFmt = (el) => { const ta = el.querySelector('textarea'); el.insertBefore(fmtBar(ta), ta); return el; };
    switch (s.type) {
      case 'heading': f.push(h('div', { class: 'mk-row' }, h('div', { class: 'mk-narrow' }, control({ type: 'select', key: 'level', label: 'Size', options: [[1, 'H1 (title)'], [2, 'H2'], [3, 'H3'], [4, 'H4'], [5, 'H5'], [6, 'H6']] }, s, () => changed())), inp('text', 'Heading text'))); break;
      case 'paragraph': f.push(withFmt(area('text', 'Text (Markdown works here)', { rows: 4 }))); break;
      case 'bullets': f.push(withFmt(area('items', 'One item per line. Start a line with two spaces for a sub-item.', { rows: 4 }))); break;
      case 'numbers': f.push(withFmt(area('items', 'One step per line. Start a line with two spaces for a sub-step.', { rows: 4 }))); break;
      case 'tasks': f.push(area('items', 'One task per line. Start with [x] for a done task.', { rows: 4 })); break;
      case 'table': f.push(gridEditor(s, changed).el); break;
      case 'code': {
        const lang = h('input', { type: 'text', class: 'input mono', list: 'mk-langs', value: s.lang || '', 'aria-label': 'Language', placeholder: 'js, bash, python…', autocapitalize: 'off', spellcheck: 'false' });
        lang.addEventListener('input', () => { s.lang = lang.value.trim(); changed(); });
        f.push(h('div', { class: 'tk-field' }, h('span', { class: 'tk-lab' }, 'Language (for colours)'), lang), area('code', 'Code', { mono: true, rows: 5 }));
        break;
      }
      case 'quote': f.push(withFmt(area('text', 'Quote')), inp('by', 'Who said it (optional)')); break;
      case 'alert': f.push(control({ type: 'select', key: 'kind', label: 'Kind of box', options: [['NOTE', 'ℹ️ Note'], ['TIP', '💡 Tip'], ['IMPORTANT', '❗ Important'], ['WARNING', '⚠️ Warning'], ['CAUTION', '🛑 Caution']] }, s, () => changed()), withFmt(area('text', 'Text'))); break;
      case 'image': f.push(inp('url', 'Picture address or file path', { mono: true, placeholder: 'images/photo.png or https://…' }), inp('alt', 'Description (for screen readers)'), h('div', { class: 'mk-row' }, inp('title', 'Hover text (optional)'), h('div', { class: 'mk-narrow' }, inp('width', 'Width px', { inputmode: 'numeric' })))); break;
      case 'links': f.push(area('items', 'One link per line: text | address', { rows: 3, mono: true })); break;
      case 'badges': f.push(area('items', 'One badge per line: label | value | colour | link (optional)', { rows: 3, mono: true }), h('p', { class: 'tk-meta' }, 'Badges are pictures from shields.io, which the page loads when someone reads it. Colours: brightgreen, green, yellow, orange, red, blue, lightgrey, or a hex code like 1a73e8.')); break;
      case 'details': f.push(inp('summary', 'What the reader taps'), withFmt(area('text', 'Hidden text', { rows: 3 }))); break;
      case 'toc': f.push(h('div', { class: 'mk-row' }, control({ type: 'select', key: 'min', label: 'From', options: [[1, 'H1'], [2, 'H2'], [3, 'H3']] }, s, () => changed()), control({ type: 'select', key: 'max', label: 'To', options: [[2, 'H2'], [3, 'H3'], [4, 'H4'], [6, 'H6']] }, s, () => changed())), h('p', { class: 'tk-meta' }, 'Lists the headings of this page with links. It updates by itself.')); break;
      case 'math': f.push(area('tex', 'Formula in LaTeX (GitHub and many sites draw it)', { mono: true })); break;
      case 'footnote': f.push(h('div', { class: 'mk-row' }, h('div', { class: 'mk-narrow' }, inp('id', 'Mark')), inp('text', 'Footnote text')), h('p', { class: 'tk-meta' }, 'Put [^' + (s.id || '1') + '] in your text where the footnote mark goes.')); break;
      case 'hr': f.push(h('p', { class: 'tk-meta' }, 'A line across the page.')); break;
      case 'html': f.push(area('text', 'Anything you type here goes in as it is', { mono: true, rows: 4 })); break;
      default: break;
    }
    return f;
  }
  function mountBuilder(root) {
    css(); root.classList.add('mk');
    const saved = store.get('builder', null);
    const st = saved && Array.isArray(saved.sections) ? saved : { sections: M.TEMPLATES.readme.sections(), fm: '' };
    const opt = Object.assign({ images: false, fmOn: false }, store.get('builder:o', {}));
    if (st.fm) opt.fmOn = true;
    let sel = -1, list, pane, armed = null;
    const md = () => M.buildMd(st.sections, opt.fmOn ? st.fm : '');
    const keep = PW.debounce(() => { store.set('builder', st); store.set('builder:o', opt); }, 300);
    const refresh = PW.debounce(() => pane.draw(), 250);
    const changed = () => { keep(); refresh(); };
    const nameOf = (s) => {
      const def = M.SECTIONS[s.type] || { name: s.type };
      const t = s.type === 'heading' ? '#'.repeat(+s.level || 2) + ' ' + (s.text || '') : s.type === 'alert' ? def.name + ': ' + (s.kind || '') : s.type === 'code' && s.lang ? def.name + ' (' + s.lang + ')' : def.name;
      return t;
    };
    function drawList(focusIndex) {
      PW.clear(list);
      if (!st.sections.length) list.appendChild(h('div', { class: 'mk-empty' }, 'Your page is empty. Add a section below, or pick a template.'));
      st.sections.forEach((s, i) => {
        const def = M.SECTIONS[s.type] || { name: s.type, icon: 'square' };
        const card = h('div', { class: 'mk-sec' + (i === sel ? ' on' : ''), 'data-i': i });
        const move = (d) => { const j = i + d; if (j < 0 || j >= st.sections.length) return; const x = st.sections.splice(i, 1)[0]; st.sections.splice(j, 0, x); sel = j; changed(); drawList(j); };
        card.appendChild(h('div', { class: 'mk-sec-head' }, h('span', { class: 'mk-sec-name' }, PW.icon(def.icon || 'square', 15), h('span', null, nameOf(s))),
          iconBtn('arrow-up', 'Move up', () => move(-1), i === 0), iconBtn('arrow-down', 'Move down', () => move(1), i === st.sections.length - 1),
          iconBtn('copy', 'Duplicate', () => { st.sections.splice(i + 1, 0, JSON.parse(JSON.stringify(s))); sel = i + 1; changed(); drawList(i + 1); }),
          iconBtn('trash-2', 'Delete', () => { st.sections.splice(i, 1); sel = Math.min(i, st.sections.length - 1); changed(); drawList(); PW.toast('Section deleted'); })));
        const body = h('div', { class: 'mk-sec-body' }, ...sectionFields(s, () => { changed(); const nm = card.querySelector('.mk-sec-name > span'); if (nm) nm.textContent = nameOf(s); }, () => drawList(i)));
        card.appendChild(body);
        card.addEventListener('focusin', () => { if (sel !== i) { const old = list.querySelector('.mk-sec.on'); if (old) old.classList.remove('on'); sel = i; card.classList.add('on'); } });
        list.appendChild(card);
      });
      if (focusIndex != null) {
        const c = list.querySelector('.mk-sec[data-i="' + focusIndex + '"]');
        if (c) { c.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); const f = c.querySelector('input,textarea'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 50); }
      }
    }
    function add(type) {
      const s = Object.assign({ type }, M.SECTIONS[type].make());
      const at = sel >= 0 && sel < st.sections.length ? sel + 1 : st.sections.length;
      st.sections.splice(at, 0, s); sel = at; changed(); drawList(at);
    }
    PW.shell(root, { start: true, stage: false, mode: 'file', panelTitle: 'Page', onReady(sh) {
      list = h('div');
      const dl = h('datalist', { id: 'mk-langs' }, ...LANGS.map((l) => h('option', { value: l })));
      const addGrid = h('div', { class: 'mk-add' }, ...Object.entries(M.SECTIONS).map(([k, d]) => { const b = h('button', { type: 'button' }, PW.icon(d.icon, 16), d.name); b.addEventListener('click', () => add(k)); return b; }));
      const picker = h('input', { type: 'file', accept: '.md,.markdown,.txt,text/markdown,text/plain', hidden: true });
      picker.addEventListener('change', async () => {
        const f = picker.files && picker.files[0]; picker.value = ''; if (!f) return;
        if (f.size > 5 * 1048576) { PW.toast('That file is over 5 MB.', 'error'); return; }
        const r = M.importMd(await f.text()); st.sections = r.sections; st.fm = r.fm; opt.fmOn = !!r.fm; sel = -1; changed(); drawList(); drawPanel(); PW.toast('Opened ' + f.name + ' as ' + plural(r.sections.length, 'section'));
      });
      pane = previewPane(md, { key: 'builder', title: 'Your page', images: () => opt.images, more: [btn('file-plus', 'Open a .md file', () => picker.click())] });
      const editCard = h('div', { class: 'out-card' }, dl, picker, h('div', { class: 'mk-pane-head' }, h('h3', null, 'Sections'), h('span', { class: 'tk-meta', style: 'margin:0' }, 'New sections go after the one you are editing.')), list,
        h('h3', { style: 'font-size:15px;margin:16px 0 0' }, 'Add a section'), addGrid);
      sh.main.appendChild(h('div', { class: 'mk-two-col' }, editCard, pane.el));
      drawPanel();
      function drawPanel() {
        PW.clear(sh.panelBody);
        const tplSel = h('select', { class: 'input', 'aria-label': 'Template' }, ...Object.entries(M.TEMPLATES).map(([k, t]) => h('option', { value: k }, t.name)));
        tplSel.value = store.get('builder:tpl', 'readme');
        const useBtn = btn('layout', 'Use this template', () => {
          if (st.sections.length && armed !== tplSel.value) { armed = tplSel.value; useBtn.lastChild.textContent = 'Tap again to replace your page'; setTimeout(() => { armed = null; useBtn.lastChild.textContent = 'Use this template'; }, 4000); return; }
          armed = null; store.set('builder:tpl', tplSel.value);
          st.sections = M.TEMPLATES[tplSel.value].sections(); sel = -1; changed(); drawList(); useBtn.lastChild.textContent = 'Use this template';
        }, true);
        const fmChk = h('input', { type: 'checkbox' }); fmChk.checked = !!opt.fmOn;
        const fmArea = h('textarea', { class: 'input mono', rows: 4, 'aria-label': 'Front matter', placeholder: 'title: My post\ndate: 2026-12-18\ntags: [notes, ideas]', spellcheck: 'false', autocapitalize: 'off', hidden: !opt.fmOn });
        fmArea.value = st.fm || '';
        fmChk.addEventListener('change', () => { opt.fmOn = fmChk.checked; fmArea.hidden = !opt.fmOn; changed(); });
        fmArea.addEventListener('input', () => { st.fm = fmArea.value; changed(); });
        const imgChk = h('input', { type: 'checkbox' }); imgChk.checked = !!opt.images;
        imgChk.addEventListener('change', () => { opt.images = imgChk.checked; changed(); });
        const clearBtn = btn('eraser', 'Start with an empty page', () => { if (armed !== 'clear') { armed = 'clear'; clearBtn.lastChild.textContent = 'Tap again to clear everything'; setTimeout(() => { armed = null; clearBtn.lastChild.textContent = 'Start with an empty page'; }, 4000); return; } armed = null; st.sections = []; sel = -1; changed(); drawList(); clearBtn.lastChild.textContent = 'Start with an empty page'; });
        sh.panelBody.appendChild(h('div', { class: 'mk' },
          h('div', { class: 'tk-field' }, h('span', { class: 'tk-lab' }, 'Start from a template'), tplSel), acts(useBtn),
          h('label', { class: 'mk-chk', style: 'margin-top:14px' }, fmChk, 'Front matter (YAML at the top, for blogs and static sites)'), fmArea,
          h('label', { class: 'mk-chk' }, imgChk, 'Show web pictures in the preview'),
          h('p', { class: 'tk-meta' }, 'Web pictures and badges load from their sites only when this is on. Everything else stays on this device, and your page is kept here between visits.'),
          acts(clearBtn)));
      }
      drawList(); pane.draw();
    } });
  }

  /* ================= README Generator ================= */
  const README_FIELDS = [
    { key: 'name', label: 'Project name' },
    { key: 'tagline', label: 'What it does, in a sentence or two', type: 'area', rows: 2 },
    { key: 'repo', label: 'GitHub repository (user/name), for badges and links', mono: true, placeholder: 'octocat/hello-world' },
    { key: 'features', label: 'Features, one per line', type: 'area', rows: 3 },
    { key: 'install', label: 'How to install (commands)', type: 'area', rows: 3, mono: true, placeholder: 'npm install my-project' },
    { key: 'usage', label: 'How to use it (commands or code)', type: 'area', rows: 3, mono: true },
    { key: 'tests', label: 'How to run the tests (optional)', type: 'area', rows: 2, mono: true, placeholder: 'npm test' },
    { key: 'faq', label: 'Questions, one per line: question | answer (optional)', type: 'area', rows: 2 },
  ];
  const README_DEFAULTS = { name: 'Weather Now', tagline: 'A tiny app that shows the weather where you are. No account and no tracking.', repo: '', features: 'Today and the next 7 days\nWorks offline after the first visit\nLight and dark themes', install: 'git clone https://github.com/you/weather-now.git\ncd weather-now\nnpm install', usage: 'npm start', tests: '', faq: '', screenshot: '', demo: '', author: '', license: 'MIT', lang: 'bash', badges: true, toc: true, contributing: true, emoji: false };
  function mountReadme(root) {
    css(); root.classList.add('mk');
    const o = Object.assign({}, README_DEFAULTS, store.get('readme:o', {}));
    let pane;
    const md = () => M.buildMd(M.readme(o));
    const keep = PW.debounce(() => store.set('readme:o', o), 300);
    const changed = (k, now) => { keep(); if (now) pane.draw(); else redraw(); };
    const redraw = PW.debounce(() => pane.draw(), 250);
    PW.shell(root, { start: true, stage: false, mode: 'file', panelTitle: 'Sections', onReady(sh) {
      pane = previewPane(md, { key: 'readme', title: 'README.md', fileName: () => 'README.md', more: [btn('blocks', 'Edit in Markdown Builder', () => toBuilder(M.readme(o)))] });
      sh.main.appendChild(h('div', { class: 'mk-two-col' }, h('div', { class: 'out-card' }, ...README_FIELDS.map((c) => control(c, o, changed))), pane.el));
      sh.panelBody.appendChild(h('div', { class: 'mk' },
        control({ type: 'select', key: 'license', label: 'License', options: M.LICENSES }, o, changed),
        control({ key: 'author', label: 'Your name (for the license line)' }, o, changed),
        control({ key: 'demo', label: 'Live demo address (optional)', mono: true, placeholder: 'https://…' }, o, changed),
        control({ key: 'screenshot', label: 'Screenshot path (optional)', mono: true, placeholder: 'docs/screenshot.png' }, o, changed),
        control({ type: 'select', key: 'lang', label: 'Code blocks are', options: [['bash', 'Shell commands'], ['js', 'JavaScript'], ['python', 'Python'], ['text', 'Plain text']] }, o, changed),
        control({ type: 'check', key: 'badges', label: 'Badges at the top' }, o, changed),
        control({ type: 'check', key: 'toc', label: 'Table of contents' }, o, changed),
        control({ type: 'check', key: 'contributing', label: 'How to contribute' }, o, changed),
        control({ type: 'check', key: 'emoji', label: 'Emoji in headings' }, o, changed),
        h('p', { class: 'tk-meta' }, 'Empty boxes leave their section out. "Edit in Markdown Builder" opens this README as sections you can move, add to and change.')));
      pane.draw();
    } });
  }

  /* ================= Table Generator ================= */
  function mountTableGen(root) {
    css(); root.classList.add('mk');
    const st = Object.assign({ rows: [['Name', 'Role', 'Joined'], ['Sam Lee', 'Designer', '2024'], ['Ana Ruiz', 'Developer', '2025']], align: ['', '', 'right'] }, store.get('table', {}));
    const o = Object.assign({ pretty: true, header: true }, store.get('table:o', {}));
    let outBox, prevBox;
    const md = () => M.makeTable(st.rows, { align: st.align, pretty: o.pretty, header: o.header });
    const draw = () => { const t = md(); outBox.textContent = t; PW.clear(prevBox).appendChild(preview(t)); };
    const keep = PW.debounce(() => { store.set('table', st); store.set('table:o', o); }, 300);
    const later = PW.debounce(draw, 150);
    const changed = () => { keep(); later(); };
    PW.shell(root, { start: true, stage: false, mode: 'file', onReady(sh) {
      const g = gridEditor(st, changed);
      const imp = h('textarea', { class: 'input mono', rows: 3, placeholder: 'Paste CSV, TSV, cells from Excel or Google Sheets, or a Markdown table', 'aria-label': 'Paste data to import', spellcheck: 'false', autocapitalize: 'off' });
      const doImport = () => {
        const t = imp.value; if (!t.trim()) { PW.toast('Paste something first', 'error'); return; }
        const tabs = M.findTables(t);
        if (tabs.length) { st.rows = [tabs[0].head].concat(tabs[0].rows).map((r) => r.map(M.unescCell)); st.align = tabs[0].align; } else { st.rows = M.parseDelimited(t, 'auto'); st.align = []; }
        imp.value = ''; changed(); g.draw();
      };
      outBox = h('pre', { class: 'tk-out mono' }); prevBox = h('div');
      sh.main.appendChild(h('div', { class: 'out-card' }, h('span', { class: 'tk-lab' }, 'Type in the cells. Enter goes down a row. Paste cells from a spreadsheet straight into a cell.'), g.el,
        h('span', { class: 'tk-lab', style: 'margin-top:16px' }, 'Or paste data to start from'), imp, acts(btn('table', 'Make a table from this', doImport, false))));
      sh.main.appendChild(h('div', { class: 'out-card' }, h('h3', { style: 'margin:0;font-size:15px' }, 'Markdown'), outBox, acts(copyB(() => md(), 'Copy Markdown'), btn('download', 'Download .md', () => save(md() + '\n', 'table.md', 'text/markdown')), btn('file-spreadsheet', 'Download CSV', () => save(M.toDelimited(st.rows, ','), 'table.csv', 'text/csv'))), prevBox));
      const ctl = (c) => control(c, o, () => { keep(); draw(); });
      sh.panelBody.appendChild(h('div', { class: 'mk' }, ctl({ type: 'check', key: 'pretty', label: 'Line up the columns' }), ctl({ type: 'check', key: 'header', label: 'First row is the heading' }),
        h('p', { class: 'tk-meta' }, 'Pipes (|) in cells are escaped and line breaks become <br>, so the table never breaks. Pick each column\'s alignment above its first cell.')));
      draw();
    } });
  }

  /* ================= Badge Generator ================= */
  const BADGE_PRESETS = [
    ['License MIT', { label: 'license', message: 'MIT', color: 'blue' }], ['Build passing', { label: 'build', message: 'passing', color: 'brightgreen' }],
    ['Version', { label: 'version', message: '1.0.0', color: 'orange' }], ['PRs welcome', { label: 'PRs', message: 'welcome', color: 'brightgreen' }],
    ['Made with love', { label: 'made with', message: '❤', color: 'red' }], ['Coverage', { label: 'coverage', message: '92%', color: 'green' }],
    ['Status: beta', { label: 'status', message: 'beta', color: 'yellow' }], ['Docs', { label: 'docs', message: 'read', color: 'informational' }],
  ];
  function mountBadges(root) {
    css(); root.classList.add('mk');
    const o = Object.assign({ label: 'build', message: 'passing', color: 'brightgreen', custom: '', style: 'flat', logo: '', link: '', labelColor: '#555' }, store.get('badge:o', {}));
    let prev, outMd, outHtml, list = store.get('badge:list', []), listBox;
    const col = () => o.color === 'custom' ? (o.custom || '1a73e8') : o.color;
    const cur = () => ({ label: o.label, message: o.message, color: col(), style: o.style, logo: o.logo, link: o.link, labelColor: o.labelColor });
    const svgUrl = (b) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(M.badgeSvg(b.label, b.message, b.color, { style: b.style, labelColor: b.labelColor }));
    const htmlOf = (b) => { const img = '<img alt="' + K.esc((b.label ? b.label + ': ' : '') + b.message) + '" src="' + K.esc(M.shieldsUrl(b.label, b.message, b.color, b)) + '">'; return b.link ? '<a href="' + K.esc(b.link) + '">' + img + '</a>' : img; };
    function draw() {
      const b = cur();
      PW.clear(prev).appendChild(h('img', { src: svgUrl(b), alt: (b.label ? b.label + ': ' : '') + b.message }));
      outMd.textContent = M.badgeMd(b); outHtml.textContent = htmlOf(b);
      PW.clear(listBox);
      if (list.length) {
        listBox.appendChild(h('h3', { style: 'margin:14px 0 4px;font-size:15px' }, 'Your badges'));
        const row = h('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;align-items:center' }, ...list.map((x, i) => { const im = h('img', { src: svgUrl(x), alt: x.label + ': ' + x.message, title: 'Tap to remove', style: 'cursor:pointer' }); im.addEventListener('click', () => { list.splice(i, 1); store.set('badge:list', list); draw(); }); return im; }));
        listBox.append(row, h('pre', { class: 'tk-out mono' }, list.map((x) => M.badgeMd(x)).join(' ')), acts(copyB(() => list.map((x) => M.badgeMd(x)).join(' '), 'Copy all as Markdown'), btn('trash-2', 'Clear the list', () => { list = []; store.set('badge:list', list); draw(); })));
      }
    }
    const keep = PW.debounce(() => store.set('badge:o', o), 300);
    const later = PW.debounce(draw, 120);
    const changed = (k, now) => { keep(); if (now) draw(); else later(); };
    PW.shell(root, { start: true, stage: false, mode: 'file', onReady(sh) {
      prev = h('div', { class: 'mk-badge-prev' }); outMd = h('pre', { class: 'tk-out mono' }); outHtml = h('pre', { class: 'tk-out mono' }); listBox = h('div');
      const colors = Object.keys(M.BADGE_COLORS).filter((c) => !/^(success|important|critical|informational|inactive)$/.test(c)).map((c) => [c, c]).concat([['custom', 'Your own colour (hex)']]);
      const fieldsBox = h('div', { class: 'out-card' });
      const drawFields = () => {
        PW.clear(fieldsBox).append(
          h('div', { class: 'mk-row' }, control({ key: 'label', label: 'Left text' }, o, changed), control({ key: 'message', label: 'Right text' }, o, changed)),
          h('div', { class: 'mk-row' }, control({ type: 'select', key: 'color', label: 'Colour', options: colors }, o, changed), control({ key: 'custom', label: 'Hex colour', mono: true, placeholder: '1a73e8' }, o, (k, now) => { if (o.custom && o.color !== 'custom') { o.color = 'custom'; drawFields(); } changed(k, now); })),
          h('span', { class: 'tk-lab' }, 'Quick start'), h('div', { class: 'mk-chips' }, ...BADGE_PRESETS.map(([n, v]) => { const b = h('button', { type: 'button' }, n); b.addEventListener('click', () => { Object.assign(o, v); keep(); drawFields(); draw(); }); return b; })),
          prev, acts(btn('plus', 'Add to my list', () => { list.push(cur()); store.set('badge:list', list); draw(); }, false), btn('download', 'Download SVG', () => save(M.badgeSvg(o.label, o.message, col(), { style: o.style, labelColor: o.labelColor }), slug(o.label + '-' + o.message, 'badge') + '.svg', 'image/svg+xml'), false)));
      };
      drawFields();
      const outs = h('div', { class: 'out-card' }, h('span', { class: 'tk-lab' }, 'Markdown (shields.io picture)'), outMd, acts(copyB(() => outMd.textContent, 'Copy Markdown')),
        h('span', { class: 'tk-lab' }, 'HTML'), outHtml, acts(copyB(() => outHtml.textContent, 'Copy HTML', false)), listBox,
        h('p', { class: 'tk-meta' }, 'The preview is drawn on this device. The Markdown points to img.shields.io, which draws the same badge when someone opens your README. To keep it off other sites, download the SVG and link to the file instead.'));
      sh.main.append(fieldsBox, outs);
      sh.panelBody.appendChild(h('div', { class: 'mk' },
        control({ type: 'select', key: 'style', label: 'Style', options: [['flat', 'Flat'], ['flat-square', 'Flat square'], ['for-the-badge', 'For the badge (big)'], ['plastic', 'Plastic'], ['social', 'Social']] }, o, changed),
        control({ key: 'labelColor', label: 'Left colour', mono: true, placeholder: '#555' }, o, changed),
        control({ key: 'logo', label: 'Logo name on shields.io (optional)', mono: true, placeholder: 'github, npm, python…' }, o, changed),
        control({ key: 'link', label: 'Link when clicked (optional)', mono: true, placeholder: 'https://…' }, o, changed),
        h('p', { class: 'tk-meta' }, 'Logos and the plastic and social styles show on shields.io; the preview here draws flat badges.')));
      draw();
    } });
  }

  /* ================= Merge Markdown Files ================= */
  function mountMerger(root) {
    css(); root.classList.add('mk');
    const o = Object.assign({ toc: false, titles: false, demote: false, sep: 'blank' }, store.get('merge:o', {}));
    const docs = [];
    let listEl, outBox, prevBox, metaEl;
    const merged = () => docs.length ? M.mergeDocs(docs, o) : '';
    function draw() {
      PW.clear(listEl);
      docs.forEach((d, i) => listEl.appendChild(h('li', null, PW.icon('file-text', 16), h('span', null, d.name), h('small', null, plural(K.words(d.text).length, 'word')),
        iconBtn('arrow-up', 'Move up', () => { docs.splice(i - 1, 0, docs.splice(i, 1)[0]); draw(); }, i === 0),
        iconBtn('arrow-down', 'Move down', () => { docs.splice(i + 1, 0, docs.splice(i, 1)[0]); draw(); }, i === docs.length - 1),
        iconBtn('x', 'Remove', () => { docs.splice(i, 1); draw(); }))));
      const t = merged();
      outBox.textContent = t || 'Add two or more files.';
      PW.clear(prevBox); if (t) prevBox.appendChild(preview(t));
      metaEl.textContent = docs.length ? plural(docs.length, 'file') + ' · ' + plural(K.words(t).length, 'word') : '';
    }
    const sh = PW.shell(root, { mode: 'file', multiple: true, accept: '.md,.markdown,.txt,text/markdown,text/plain', title: 'Drop Markdown files here', hint: 'Two or more .md or .txt files. They are joined in the order you choose.', icon: 'files', start: false,
      sampleLabel: 'or try with example files', onSample: () => sh.load(MERGE_EXAMPLES.map(([n, t]) => new File([t], n, { type: 'text/markdown' }))),
      onReady(s) {
        listEl = h('ul', { class: 'mk-files' }); outBox = h('pre', { class: 'tk-out mono' }); prevBox = h('div'); metaEl = h('p', { class: 'tk-meta' });
        const more = h('input', { type: 'file', multiple: true, accept: '.md,.markdown,.txt,text/markdown,text/plain', hidden: true });
        more.addEventListener('change', () => { if (more.files.length) sh.load(Array.from(more.files)); more.value = ''; });
        s.main.appendChild(h('div', { class: 'out-card mk' }, more, h('h3', { style: 'margin:0;font-size:15px' }, 'Files, in order'), listEl, acts(btn('file-plus', 'Add more files', () => more.click(), false))));
        s.main.appendChild(h('div', { class: 'out-card mk' }, h('h3', { style: 'margin:0;font-size:15px' }, 'Joined Markdown'), metaEl, outBox,
          acts(copyB(() => merged(), 'Copy'), btn('download', 'Download merged.md', () => save(merged(), 'merged.md', 'text/markdown')), btn('file-text', 'Make a PDF', () => toPdf(merged(), 'merged'))), prevBox));
        const ctl = (c) => control(c, o, () => { store.set('merge:o', o); draw(); });
        s.panelBody.appendChild(h('div', { class: 'mk' }, ctl({ type: 'check', key: 'toc', label: 'Table of contents at the top' }), ctl({ type: 'check', key: 'titles', label: 'Each file\'s name as a heading' }), ctl({ type: 'check', key: 'demote', label: 'Move every heading down one level' }),
          ctl({ type: 'select', key: 'sep', label: 'Between files', options: [['blank', 'A blank line'], ['rule', 'A line across (---)'], ['page', 'A page break (for printing)']] }),
          h('p', { class: 'tk-meta' }, 'Front matter (--- blocks at the top of a file) is left out of the joined file.')));
      },
      async onLoad(files) {
        for (const f of files) {
          if (f.size > 10 * 1048576) { PW.toast(f.name + ' is over 10 MB', 'error'); continue; }
          const t = await f.text();
          if (/\u0000/.test(t.slice(0, 2000))) { PW.toast(f.name + ' is not a text file', 'error'); continue; }
          docs.push({ name: f.name, text: t });
        }
        draw();
      },
      onReset() { docs.length = 0; },
    });
    return { load: (files) => sh.load(files && files.length ? files : MERGE_EXAMPLES.map(([n, t]) => new File([t], n, { type: 'text/markdown' }))) };
  }
  const MERGE_EXAMPLES = [
    ['1-introduction.md', '---\ntitle: Introduction\n---\n# Introduction\n\nThis guide shows how the parts fit together.\n\n## Who it is for\n\nAnyone setting it up for the first time.\n'],
    ['2-setup.md', '# Setup\n\n1. Download the files.\n2. Open **index.html**.\n3. Pick your settings.\n'],
    ['3-questions.md', '# Questions\n\n## Does it work offline?\n\nYes, once the page has loaded.\n'],
  ];
  const WORD_EXAMPLE = '# Trip plan\n\nA short example document, made here so you can see how a Word file comes across.\n\n## Packing\n\n- Passport\n- **Charger** and cables\n- A good book\n\n## Days\n\n| Day | Plan |\n| --- | --- |\n| Friday | Train at 9 |\n| Saturday | Museum and dinner |\n\n> Remember to book the table.\n';

  /* ================= Word to Markdown ================= */
  function mountWordToMd(root) {
    css(); root.classList.add('mk');
    let md = '', name = 'document', box, prevBox, metaEl;
    const example = async () => new File([await mdToDocx(WORD_EXAMPLE)], 'trip-plan.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    const sh = PW.shell(root, { mode: 'file', accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document', title: 'Drop a Word file here', hint: 'A .docx file. It is read on this device.', icon: 'file-text', start: false,
      sampleLabel: 'or try an example file', onSample: async () => sh.load([await example()]),
      onReady(s) {
        box = h('pre', { class: 'tk-out mono' }); prevBox = h('div'); metaEl = h('p', { class: 'tk-meta' });
        s.main.appendChild(h('div', { class: 'out-card mk' }, h('h3', { style: 'margin:0;font-size:15px' }, 'Markdown'), metaEl, box,
          acts(copyB(() => md, 'Copy Markdown'), btn('download', 'Download .md', () => save(md, name + '.md', 'text/markdown')), btn('blocks', 'Edit in Markdown Builder', () => { const r = M.importMd(md); toBuilder(r.sections, r.fm); })), prevBox));
        s.panelBody.appendChild(h('div', { class: 'mk' }, h('p', { class: 'tk-meta' }, 'Headings, bold, italic, links, lists, tables, quotes and code come across. Pictures are left out, so add them back with their file names. Old .doc files need to be saved as .docx first.')));
      },
      async onLoad(files) {
        const f = files[0];
        if (!/\.docx$/i.test(f.name)) { PW.toast('Open a .docx file. Save old .doc files as .docx first.', 'error'); return; }
        try {
          await PW.loadScript(WORD);
          const model = await PW.tools['word-editor'].readDocx(new Uint8Array(await f.arrayBuffer()));
          const div = document.createElement('div'); div.innerHTML = model.html;
          div.querySelectorAll('img').forEach((im) => im.replaceWith(document.createTextNode(im.alt ? '[Picture: ' + im.alt + ']' : '')));
          md = K.htmlToMd(div.innerHTML).replace(/\n{3,}/g, '\n\n').trim() + '\n';
          name = f.name.replace(/\.docx$/i, '');
          box.textContent = md; PW.clear(prevBox).appendChild(preview(md));
          metaEl.textContent = f.name + ' · ' + plural(K.words(md).length, 'word') + ' · ' + plural(K.headings(md).length, 'heading');
        } catch (e) { PW.toast('Could not read ' + f.name + ': ' + (e.message || e), 'error'); }
      },
    });
    return { load: async (files) => sh.load(files && files.length ? files : [await example()]) };
  }

  /* ================= Cheat Sheet ================= */
  const CHEATS = [
    ['Headings', '# Title\n## Section\n### Smaller section'],
    ['Bold, italic and more', '**bold**, *italic*, ***both***\n~~struck through~~, `code`\n<kbd>Ctrl</kbd> + <kbd>C</kbd>, H<sub>2</sub>O, x<sup>2</sup>'],
    ['Line breaks and paragraphs', 'End a line with two spaces  \nor a backslash\\\nto break it.\n\nA blank line starts a new paragraph.'],
    ['Links', '[A link](https://example.com)\n[With hover text](https://example.com "Hello")\n<https://example.com>\n[A heading on this page](#headings)'],
    ['Reference links', 'Read the [guide][1] and the [FAQ][faq].\n\n[1]: https://example.com/guide\n[faq]: https://example.com/faq'],
    ['Pictures', '![Description of the picture](images/photo.png)\n<img src="images/photo.png" alt="Smaller" width="200">'],
    ['Bullet lists', '- Apples\n- Pears\n  - Green\n  - Red\n- Plums'],
    ['Numbered lists', '1. First\n2. Second\n   1. A sub-step\n3. Third'],
    ['Task lists', '- [x] Book the room\n- [ ] Send the invite\n- [ ] Order lunch'],
    ['Quotes', '> Simplicity is the soul of efficiency.\n>\n> — Austin Freeman'],
    ['Note and warning boxes (GitHub)', '> [!NOTE]\n> Useful to know.\n\n> [!WARNING]\n> Check this before you go on.'],
    ['Code', 'Inline `const x = 1;`\n\n```js\nfunction hello(name) {\n  return `Hi ${name}`;\n}\n```'],
    ['Tables', '| Item  | Qty | Price |\n| :---- | :-: | ----: |\n| Tea   |  2  | $3.00 |\n| Scone |  1  | $2.50 |'],
    ['Fold-out sections', '<details>\n<summary>Show the answer</summary>\n\nIt was the butler.\n\n</details>'],
    ['Footnotes', 'Water boils at 100 °C at sea level.[^1]\n\n[^1]: At 1 atmosphere of pressure.'],
    ['Lines across', 'Above\n\n---\n\nBelow'],
    ['Escaping', '\\*not italic\\* and \\# not a heading\nUse \\ before * _ ` # [ ] | to show them as they are.'],
    ['Emoji', 'GitHub shortcodes: :tada: :rocket: :white_check_mark:\nOr type the emoji itself: 🎉 🚀 ✅'],
    ['Maths (GitHub and many sites)', 'Inline $E = mc^2$ and a block:\n\n$$\n\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}\n$$'],
    ['Comments (hidden)', 'You can see this.\n\n<!-- But not this. -->'],
  ];
  function mountCheat(root) {
    css(); root.classList.add('mk');
    PW.shell(root, { start: true, stage: false, mode: 'file', onReady(sh) {
      const q = h('input', { type: 'search', class: 'input', placeholder: 'Search: table, link, bold…', 'aria-label': 'Search the cheat sheet' });
      const grid = h('div', { class: 'mk-cheat' });
      const rows = CHEATS.map(([title, src]) => {
        const r = h('div', { class: 'mk-cheat-row' }, h('h4', null, h('span', null, title), iconBtn('copy', 'Copy ' + title, () => PW.copyText(src))), h('div', { class: 'mk-cheat-two' }, h('pre', { class: 'mono' }, src), preview(src)));
        r.dataset.k = (title + ' ' + src).toLowerCase();
        grid.appendChild(r); return r;
      });
      q.addEventListener('input', () => { const t = q.value.toLowerCase().trim(); rows.forEach((r) => { r.hidden = !!t && !r.dataset.k.includes(t); }); });
      sh.main.appendChild(h('div', { class: 'out-card' }, q, grid));
      sh.panelBody.appendChild(h('div', { class: 'mk' }, h('p', { class: 'tk-meta' }, 'Left: what you type. Right: how it looks. Tap the copy button on any example. Boxes, fold-outs, footnotes, maths and emoji shortcodes are GitHub extras; most other sites show the rest the same way.'),
        acts(btn('blocks', 'Open the Markdown Builder', () => go('markdown-builder'), false), btn('pencil', 'Open the Markdown Editor', () => go('markdown-editor'), false))));
    } });
  }

  /* ================= Slides: present full screen ================= */
  function present(slides, o, start) {
    let i = Math.max(0, Math.min(start || 0, slides.length - 1));
    const stage = h('div', { class: 'mk-show-stage tk-md' + (o.theme === 'dark' ? ' dark' : ''), style: 'border:0;border-radius:0;margin:0;padding:0' });
    const inner = h('div', { class: 'mk-slide-in' });
    stage.appendChild(inner);
    const count = h('span');
    const bar = h('div', { class: 'mk-show-bar' });
    const ov = h('div', { class: 'mk-show', role: 'dialog', 'aria-label': 'Slide show' }, stage, bar);
    const W = 960, H = o.ratio === '4:3' ? 720 : 540;
    const fit = () => { const s = Math.min(window.innerWidth / W, (window.innerHeight - 60) / H); stage.style.width = W * s + 'px'; stage.style.height = H * s + 'px'; inner.style.transform = 'scale(' + s + ')'; inner.style.height = H + 'px'; };
    const show = () => { inner.innerHTML = K.mdToHtml(slides[i].md, { images: o.images }); count.textContent = (i + 1) + ' / ' + slides.length; };
    const close = () => { document.removeEventListener('keydown', key); window.removeEventListener('resize', fit); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); ov.remove(); };
    const step = (d) => { const j = i + d; if (j >= 0 && j < slides.length) { i = j; show(); } };
    const key = (e) => { if (e.key === 'Escape') close(); else if (/^(ArrowRight|ArrowDown|PageDown| |Enter)$/.test(e.key)) { e.preventDefault(); step(1); } else if (/^(ArrowLeft|ArrowUp|PageUp|Backspace)$/.test(e.key)) { e.preventDefault(); step(-1); } else if (e.key === 'Home') { i = 0; show(); } else if (e.key === 'End') { i = slides.length - 1; show(); } };
    const b = (t, label, fn) => { const x = h('button', { type: 'button', 'aria-label': label }, t); x.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); return x; };
    bar.append(b('‹', 'Previous slide', () => step(-1)), count, b('›', 'Next slide', () => step(1)), b('✕', 'Close', close));
    stage.addEventListener('click', (e) => { if (e.target.closest('a,summary')) return; const r = stage.getBoundingClientRect(); step(e.clientX < r.left + r.width / 3 ? -1 : 1); });
    let x0 = null;
    ov.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    ov.addEventListener('touchend', (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1); x0 = null; });
    document.body.appendChild(ov);
    document.addEventListener('keydown', key); window.addEventListener('resize', fit);
    if (ov.requestFullscreen) ov.requestFullscreen().catch(() => {});
    fit(); show();
  }
  function deckHtml(slides, o, title) {
    const W = 960, H = o.ratio === '4:3' ? 720 : 540, dark = o.theme === 'dark';
    const body = slides.map((s, i) => '<section class="s" id="s' + (i + 1) + '"' + (i ? ' hidden' : '') + '>' + K.mdToHtml(s.md, { images: true }) + (s.notes ? '<aside class="notes">' + K.esc(s.notes) + '</aside>' : '') + '</section>').join('\n');
    return '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>' + K.esc(title || 'Slides') + '</title>\n<style>' +
      'html,body{margin:0;height:100%;background:#000;overflow:hidden}#st{position:absolute;left:50%;top:50%;width:' + W + 'px;height:' + H + 'px;transform-origin:center;background:' + (dark ? '#1d1f24' : '#fff') + ';color:' + (dark ? '#eee' : '#1f2328') + ';font:28px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
      '.s{position:absolute;inset:0;padding:40px 56px;box-sizing:border-box;overflow:hidden}.s h1{font-size:64px;margin:0 0 20px}.s h2{font-size:48px;margin:0 0 18px}pre{font-size:22px;background:rgba(127,127,127,.12);padding:14px;border-radius:10px;overflow:auto}code{font-family:ui-monospace,Menlo,Consolas,monospace}img{max-width:100%;max-height:380px}table{border-collapse:collapse}th,td{border:1px solid rgba(127,127,127,.4);padding:6px 12px}blockquote{margin:0;padding:0 1em;border-left:5px solid rgba(127,127,127,.4)}li.tk-task{list-style:none}.notes{display:none}#n{position:fixed;right:12px;bottom:8px;color:#888;font:14px system-ui}' +
      '@media print{html,body{overflow:visible;background:#fff;height:auto}#st{position:static;transform:none!important}.s{position:relative;height:' + H + 'px;break-after:page;display:block!important}#n{display:none}}' +
      '</style>\n</head>\n<body>\n<div id="st">\n' + body + '\n</div>\n<div id="n"></div>\n<script>\n' +
      '(function(){var s=document.querySelectorAll(".s"),i=0,st=document.getElementById("st"),n=document.getElementById("n");' +
      'function fit(){var k=Math.min(innerWidth/' + W + ',innerHeight/' + H + ');st.style.transform="translate(-50%,-50%) scale("+k+")"}' +
      'function go(j){if(j<0||j>=s.length)return;s[i].hidden=true;i=j;s[i].hidden=false;n.textContent=(i+1)+" / "+s.length;history.replaceState(null,"","#"+(i+1))}' +
      'var h=parseInt(location.hash.slice(1),10);if(h>0)go(Math.min(h,s.length)-1);else go(0);' +
      'addEventListener("keydown",function(e){if(/^(ArrowRight|ArrowDown|PageDown| |Enter)$/.test(e.key)){e.preventDefault();go(i+1)}else if(/^(ArrowLeft|ArrowUp|PageUp|Backspace)$/.test(e.key)){e.preventDefault();go(i-1)}else if(e.key==="Home")go(0);else if(e.key==="End")go(s.length-1);else if(e.key==="f"&&document.documentElement.requestFullscreen)document.documentElement.requestFullscreen()});' +
      'addEventListener("click",function(e){if(e.target.closest("a,summary"))return;go(e.clientX<innerWidth/3?i-1:i+1)});var x0=null;addEventListener("touchstart",function(e){x0=e.touches[0].clientX},{passive:true});addEventListener("touchend",function(e){if(x0==null)return;var d=e.changedTouches[0].clientX-x0;if(Math.abs(d)>50)go(d<0?i+1:i-1);x0=null});' +
      'addEventListener("resize",fit);fit()})();\n</script>\n</body>\n</html>\n';
  }
  function slideThumbs(out, slides, o) {
    const grid = h('div', { class: 'mk-slides' });
    slides.forEach((s, i) => {
      const inner = h('div', { class: 'mk-slide-in tk-md', style: 'border:0;border-radius:0;margin:0;background:none;max-height:none;color:inherit' });
      inner.innerHTML = K.mdToHtml(s.md, { images: o.images });
      const card = h('div', { class: 'mk-slide' + (o.ratio === '4:3' ? ' r43' : '') + (o.theme === 'dark' ? ' dark' : ''), role: 'button', tabindex: '0', 'aria-label': 'Present from slide ' + (i + 1) }, inner, h('span', { class: 'mk-slide-n' }, String(i + 1)));
      card.addEventListener('click', () => present(slides, o, i));
      card.addEventListener('keydown', (e) => { if (e.key === 'Enter') present(slides, o, i); });
      grid.appendChild(card);
    });
    out.appendChild(grid);
    const scale = () => grid.querySelectorAll('.mk-slide').forEach((c) => { const k = c.clientWidth / 960; c.firstChild.style.transform = 'scale(' + k + ')'; });
    requestAnimationFrame(scale);
    if (window.ResizeObserver) new ResizeObserver(scale).observe(grid);
  }

  /* ================= Markdown to Word ================= */
  async function mdToDocx(md) {
    await PW.loadScript(WORD);
    const div = document.createElement('div');
    div.innerHTML = K.mdToHtml(md, { images: false });
    div.querySelectorAll('.tk-img-off, img').forEach((x) => { const i = document.createElement('i'); i.textContent = '[Picture: ' + (x.getAttribute('alt') || x.textContent.replace(/^🖼\s*/, '') || 'picture') + ']'; x.replaceWith(i); });
    div.querySelectorAll('li.tk-task input').forEach((x) => x.replaceWith(document.createTextNode(x.checked ? '☑ ' : '☐ ')));
    div.querySelectorAll('pre').forEach((pre) => {
      const lines = pre.textContent.replace(/\n$/, '').split('\n'), frag = document.createDocumentFragment();
      lines.forEach((l) => { const p = document.createElement('pre'); p.textContent = l || '\u00A0'; frag.appendChild(p); });
      pre.replaceWith(frag);
    });
    div.querySelectorAll('details').forEach((d) => { const box = document.createElement('div'); const sum = d.querySelector('summary'); if (sum) { const p = document.createElement('p'); const b = document.createElement('b'); b.textContent = sum.textContent; p.appendChild(b); box.appendChild(p); sum.remove(); } while (d.firstChild) box.appendChild(d.firstChild); if (!box.querySelector('p,div,ul,ol,table')) box.appendChild(document.createElement('p')); d.replaceWith(box); });
    div.querySelectorAll('.tk-alert').forEach((a) => { const q = document.createElement('blockquote'); while (a.firstChild) q.appendChild(a.firstChild); a.replaceWith(q); });
    div.querySelectorAll('sup.tk-fnref').forEach((s) => s.replaceWith(document.createTextNode('[' + s.textContent + ']')));
    return PW.tools['word-editor'].writeDocx(div, null);
  }

  /* ================= text tools (they use the Text kit's screen) ================= */
  const TABLE_MD = '# Team\n\n| Name | Role | Joined |\n|---|---|--:|\n| Sam Lee | Designer | 2024 |\n| Ana Ruiz | Developer, mobile | 2025 |\n| Kai | Support \\| docs | 2026 |\n\nSome text between tables.\n\n|Item|Price|\n|:--|--:|\n|Tea|3.00|\n|Scone|2.50|\n';
  const DOC = '---\ntitle: Weekend plan\ndate: 2026-12-18\ntags: [home, plans]\ndraft: false\n---\n\n# Weekend plan\n\nA short **Markdown** note with *emphasis*, `code` and a [link](https://example.com). :sunny:\n\n## Saturday\n\n- Market at 9\n- Lunch with Sam\n  - bring the book\n- [x] Book the car\n- [ ] Buy flowers\n\n## Sunday\n\n1. Long walk\n2. Call home\n\n> Rest is part of the plan.\n\n| Task | Time |\n|------|-----:|\n| Walk | 2 h |\n| Read | 1 h |\n\n```js\nconsole.log("hello");\n```\n';
  const BODY = DOC.replace(/^---[\s\S]*?---\n\n/, '');
  const MESSY = 'Intro line without a heading\n#Getting started\n### Install\nRun this:  \n```\nnpm install\n```\nSee https://example.com for more.\n\n\n\n* one\n+ two\n![](logo.png)\n[Jump](#usage)\n## Getting started\n| a | b |\n|---|---|\n| 1 |';
  const TEXT_TOOLS = {
    'csv-to-markdown': {
      mono: true, inputLabel: 'CSV, TSV or cells copied from a spreadsheet', placeholder: 'Paste CSV or spreadsheet cells here', accept: '.csv,.tsv,.txt,text/csv,text/plain', openLabel: 'Open a CSV file',
      sample: 'Name,Role,Joined\nSam Lee,Designer,2024\n"Ruiz, Ana",Developer,2025\nKai,Support | docs,2026',
      defaults: { delim: 'auto', header: true, align: '', pretty: true, preview: true },
      controls: [{ type: 'select', key: 'delim', label: 'Columns are split by', options: [['auto', 'Find out by itself'], [',', 'Commas'], [';', 'Semicolons'], ['\t', 'Tabs (spreadsheet cells)'], ['|', 'Pipes']] },
        { type: 'check', key: 'header', label: 'First row is the heading' }, { type: 'select', key: 'align', label: 'Align every column', options: [['', 'Default'], ['left', 'Left'], ['center', 'Centre'], ['right', 'Right'], ['auto', 'Numbers right, text left']] },
        { type: 'check', key: 'pretty', label: 'Line up the columns' }, { type: 'check', key: 'preview', label: 'Show a preview' }],
      note: 'Quoted values with commas or line breaks are read correctly. Pipes in cells are escaped so the table does not break.',
      render(t, o, out) {
        const rows = M.parseDelimited(t, o.delim);
        if (!rows.length) { meta(out, 'Paste some rows above.'); return; }
        const cols = Math.max(...rows.map((r) => r.length));
        const align = Array.from({ length: cols }, (_, i) => o.align === 'auto' ? (rows.slice(o.header ? 1 : 0).every((r) => !r[i] || /^[-+]?[$€£¥]?\d[\d,.]*%?$/.test(r[i])) ? 'right' : '') : o.align);
        const md = M.makeTable(rows, { align, pretty: o.pretty, header: o.header });
        textOut(out, md, { file: 'table.md' });
        meta(out, plural(rows.length - (o.header ? 1 : 0), 'row') + ' · ' + plural(cols, 'column'));
        if (o.preview) out.appendChild(preview(md));
      },
    },
    'markdown-table-to-csv': {
      mono: true, inputLabel: 'Markdown with one or more tables', sample: TABLE_MD,
      defaults: { fmt: 'csv', which: 'all', strip: true },
      controls: [{ type: 'select', key: 'fmt', label: 'Make', options: [['csv', 'CSV (commas)'], ['tsv', 'TSV (tabs, pastes into spreadsheets)'], ['json', 'JSON (a list of rows)'], ['html', 'HTML table']] },
        { type: 'select', key: 'which', label: 'Tables', options: [['all', 'Every table'], ['first', 'Only the first']] }, { type: 'check', key: 'strip', label: 'Remove Markdown marks from cells (**bold**, links)' }],
      render(t, o, out) {
        let tabs = M.findTables(t);
        if (!tabs.length) { meta(out, 'No Markdown tables found. A table needs a heading row and a line like |---|---| under it.'); return; }
        if (o.which === 'first') tabs = tabs.slice(0, 1);
        const cell = (c) => { c = M.unescCell(c); return o.strip ? M.plainOf(M.inlineNodes(c), { links: false }) : c; };
        const conv = (tb) => {
          const rows = [tb.head].concat(tb.rows).map((r) => tb.head.map((_, i) => cell(r[i] || '')));
          if (o.fmt === 'json') return JSON.stringify(rows.slice(1).map((r) => Object.fromEntries(rows[0].map((k, i) => [k || 'column' + (i + 1), r[i]]))), null, 2);
          if (o.fmt === 'html') return '<table>\n  <thead>\n    <tr>' + rows[0].map((c, i) => '<th' + (tb.align[i] ? ' style="text-align:' + tb.align[i] + '"' : '') + '>' + K.esc(c) + '</th>').join('') + '</tr>\n  </thead>\n  <tbody>\n' + rows.slice(1).map((r) => '    <tr>' + r.map((c, i) => '<td' + (tb.align[i] ? ' style="text-align:' + tb.align[i] + '"' : '') + '>' + K.esc(c) + '</td>').join('') + '</tr>').join('\n') + '\n  </tbody>\n</table>';
          return M.toDelimited(rows, o.fmt === 'tsv' ? '\t' : ',');
        };
        const ext = { csv: 'csv', tsv: 'tsv', json: 'json', html: 'html' }[o.fmt], type = { csv: 'text/csv', tsv: 'text/tab-separated-values', json: 'application/json', html: 'text/html' }[o.fmt];
        tabs.forEach((tb, k) => {
          if (tabs.length > 1) out.appendChild(h('h3', { class: 'tk-h', style: 'font-size:14px;margin:16px 0 0' }, 'Table ' + (k + 1) + ' · line ' + (tb.start + 1) + ' · ' + plural(tb.rows.length, 'row')));
          textOut(out, conv(tb), { file: 'table' + (tabs.length > 1 ? '-' + (k + 1) : '') + '.' + ext, type });
        });
        if (tabs.length > 1) meta(out, plural(tabs.length, 'table') + ' found.');
      },
    },
    'json-to-markdown': {
      mono: true, inputLabel: 'JSON', openLabel: 'Open a JSON file', accept: '.json,.txt,application/json,text/plain',
      sample: '[\n  { "name": "Sam Lee", "role": "Designer", "joined": 2024, "remote": true },\n  { "name": "Ana Ruiz", "role": "Developer", "joined": 2025, "remote": false },\n  { "name": "Kai", "role": "Support", "joined": 2026 }\n]',
      defaults: { pretty: true, nested: 'json', preview: true },
      controls: [{ type: 'check', key: 'pretty', label: 'Line up the columns' }, { type: 'select', key: 'nested', label: 'A single object becomes', options: [['json', 'A Key / Value table'], ['list', 'A nested bullet list']] }, { type: 'check', key: 'preview', label: 'Show a preview' }],
      note: 'A list of objects becomes a table with a column for every key. Numbers are lined up on the right. Nested values are written as JSON inside the cell.',
      render(t, o, out) {
        if (!t.trim()) { meta(out, 'Paste JSON above.'); return; }
        let v; try { v = JSON.parse(t); } catch (e) { errOut(out, 'This is not valid JSON: ' + e.message); return; }
        const md = M.jsonToMd(v, o);
        textOut(out, md, { file: 'data.md' });
        if (o.preview && md) out.appendChild(preview(md));
      },
    },
    'markdown-table-formatter': {
      mono: true, inputLabel: 'Markdown with tables', sample: TABLE_MD,
      defaults: { pretty: true, align: '' },
      controls: [{ type: 'select', key: 'pretty', label: 'Make tables', options: [[true, 'Lined up (easy to read as text)'], [false, 'Compact (smallest)']] }, { type: 'select', key: 'align', label: 'Alignment', options: [['', 'Keep each table\'s own'], ['left', 'All left'], ['center', 'All centre'], ['right', 'All right']] }],
      note: 'Only the tables change. Missing cells are added, so every row has as many cells as the heading. Text outside tables and code blocks are left alone.',
      render(t, o, out) {
        // even out the cells first
        const L = M.nl(t).split('\n');
        M.findTables(t).forEach((tb) => { tb.rows.forEach((r, k) => { const n = tb.head.length; if (r.length < n) L[tb.start + 2 + k] = '| ' + r.concat(Array(n - r.length).fill('')).join(' | ') + ' |'; }); });
        const r = M.formatTables(L.join('\n'), { pretty: o.pretty, align: o.align || null });
        textOut(out, r.text, { file: 'document.md' });
        meta(out, r.count ? plural(r.count, 'table') + ' tidied.' : 'No tables found.');
      },
    },
    'markdown-to-text': {
      inputLabel: 'Markdown', sample: BODY,
      defaults: { links: true, bullets: '•', headings: 'plain', code: true, tables: 'tabs' },
      controls: [{ type: 'check', key: 'links', label: 'Keep link addresses in brackets' }, { type: 'select', key: 'bullets', label: 'List bullets', options: [['•', '• Round bullets'], ['-', '- Dashes'], ['', 'None']] },
        { type: 'select', key: 'headings', label: 'Headings', options: [['plain', 'Plain lines'], ['upper', 'CAPITALS'], ['underline', 'Underlined with = and -']] }, { type: 'check', key: 'code', label: 'Keep code blocks' },
        { type: 'select', key: 'tables', label: 'Tables', options: [['tabs', 'Cells split by tabs'], ['pipes', 'Cells split by | ']] }],
      note: 'Removes the Markdown marks and keeps the words, for emails, texts and forms that do not show Markdown.',
      render(t, o, out) { const r = M.mdToText(t, o); textOut(out, r, { file: 'text.txt', type: 'text/plain', mono: false }); if (t) meta(out, plural(K.words(r).length, 'word')); },
    },
    'markdown-linter': {
      mono: true, inputLabel: 'Markdown to check', sample: MESSY,
      defaults: { maxLine: 0, firstHeading: true, punctuation: true, language: true, bullet: '-' },
      controls: [{ type: 'check', key: 'firstHeading', label: 'The file should start with a heading' }, { type: 'check', key: 'language', label: 'Code blocks should name their language' }, { type: 'check', key: 'punctuation', label: 'No full stops or colons at the end of headings' },
        { type: 'select', key: 'maxLine', label: 'Long lines', options: [[0, 'Any length is fine'], [80, 'Warn past 80 characters'], [100, 'Warn past 100'], [120, 'Warn past 120']] }, { type: 'select', key: 'bullet', label: 'Bullets in the fixed copy', options: [['-', '- Dashes'], ['*', '* Stars']] }],
      note: 'Checks common problems that break Markdown on GitHub and other sites. The fixed copy sorts out spacing, tabs, bullets, blank lines, heading spaces and tables; anything else is listed for you to fix.',
      render(t, o, out) {
        const issues = M.lint(t, o);
        if (!t.trim()) { meta(out, 'Paste Markdown above.'); return; }
        tiles(out, [['Problems', issues.length], ['Lines', M.nl(t).split('\n').length], ['Headings', K.headings(t).length]]);
        if (issues.length) table(out, ['Line', 'Problem'], issues.map((x) => [String(x.line), x.msg]), ['n', '']);
        else out.appendChild(h('p', { class: 'tk-meta', style: 'color:#1e8e3e;font-size:14px' }, '✓ No problems found.'));
        const fixed = M.lintFix(t, o);
        if (fixed !== M.nl(t)) {
          const left = M.lint(fixed, o).length;
          out.appendChild(h('h3', { class: 'tk-h', style: 'font-size:14px;margin:16px 0 0' }, 'Fixed copy' + (issues.length ? ' (' + plural(left, 'problem') + ' left to fix by hand)' : '')));
          textOut(out, fixed, { file: 'fixed.md' });
        }
      },
    },
    'markdown-stats': {
      inputLabel: 'Markdown', sample: BODY, defaults: {},
      note: 'Words and reading time count only the text a reader sees, not the Markdown marks, link addresses or code.',
      render(t, o, out) {
        if (!t.trim()) { meta(out, 'Paste Markdown above.'); return; }
        const r = M.mdStats(t);
        tiles(out, [['Words', nf(r.words)], ['Reading time', K.fmtTime(r.readSec)], ['Speaking time', K.fmtTime(r.speakSec)], ['Characters', nf(r.chars)], ['Sentences', nf(r.sentences)], ['Paragraphs', nf(r.paragraphs)],
          ['Headings', nf(r.headings.reduce((a, b) => a + b, 0))], ['Links', nf(r.links)], ['Pictures', nf(r.images)], ['List items', nf(r.listItems)], ['Tasks done', r.tasks ? r.tasksDone + ' of ' + r.tasks : '0'], ['Tables', nf(r.tables)],
          ['Code blocks', nf(r.codeBlocks)], ['Code lines', nf(r.codeLines)], ['Quotes', nf(r.quotes)], ['File size', PW.formatBytes(r.bytes)]]);
        const langs = Object.entries(r.langs);
        if (langs.length) meta(out, 'Code: ' + langs.map(([k, v]) => k + ' ×' + v).join(', '));
        const hs = K.headings(t);
        if (hs.length) { out.appendChild(h('h3', { class: 'tk-h', style: 'font-size:14px;margin:16px 0 0' }, 'Outline')); table(out, ['Level', 'Heading'], hs.map((x) => ['H' + x.level, '\u2003'.repeat(x.level - 1) + x.text]), ['c', '']); }
      },
    },
    'markdown-heading-tools': {
      mono: true, inputLabel: 'Markdown', sample: '# Guide\n\n## Getting started\n\n### Install\n\n### First run\n\n## Settings\n\n### Themes\n\n```\n## this is code, not a heading\n```\n\n## Help',
      defaults: { shift: 0, number: false, unnumber: false, from: 2, to: 4, style: 'keep' },
      mainControls: [{ type: 'select', key: 'shift', label: 'Move headings', options: [[0, 'Keep their level'], [1, 'Down one level (# becomes ##)'], [-1, 'Up one level (## becomes #)'], [2, 'Down two levels']] }],
      controls: [{ type: 'check', key: 'number', label: 'Number the headings (1., 1.1, 1.2 …)' }, { type: 'check', key: 'unnumber', label: 'Remove numbers from headings' },
        { type: 'select', key: 'from', label: 'Number from', options: [[1, 'H1'], [2, 'H2'], [3, 'H3']] }, { type: 'select', key: 'to', label: 'Number down to', options: [[2, 'H2'], [3, 'H3'], [4, 'H4'], [6, 'H6']] },
        { type: 'select', key: 'style', label: 'Capitals', options: [['keep', 'Keep as typed'], ['title', 'Title Case'], ['sentence', 'Sentence case']] }],
      note: 'Headings inside code blocks are left alone. Moving down is handy before pasting one file inside another.',
      render(t, o, out) { const r = M.headingTool(t, { shift: +o.shift, number: o.number, unnumber: o.unnumber, from: +o.from, to: +o.to, style: o.style }); textOut(out, r.text, { file: 'document.md' }); if (t) meta(out, plural(r.changed, 'heading') + ' changed'); },
    },
    'markdown-escape': {
      inputLabel: 'Text', sample: '# This is not a heading\n2. Not a list either\nPrices: *special* $5 [today] only | 50% off <b>now</b>',
      defaults: { dir: 'enc', all: false },
      mainControls: [{ type: 'select', key: 'dir', label: 'Direction', options: [['enc', 'Escape (show the text exactly as typed)'], ['dec', 'Unescape (remove the backslashes)']] }],
      controls: [{ type: 'check', key: 'all', label: 'Escape every special character, not only the ones that matter' }],
      note: 'Puts a \\ before characters Markdown would read as formatting, like * _ # [ ] | and a number with a full stop at the start of a line.',
      render(t, o, out) { textOut(out, o.dir === 'dec' ? M.mdUnescape(t) : M.mdEscape(t, o), { file: 'text.md' }); },
    },
    'markdown-emoji': {
      inputLabel: 'Markdown', sample: 'Release day :tada: :rocket:\n\n- :white_check_mark: Tests pass\n- :warning: Docs are late\n- :bug: One known bug\n\nThanks :heart: :+1:',
      defaults: { dir: 'to' },
      mainControls: [{ type: 'select', key: 'dir', label: 'Change', options: [['to', ':shortcodes: into emoji 🎉'], ['from', 'Emoji into :shortcodes:']] }],
      note: 'Uses GitHub\'s shortcode names. Shortcodes inside code are left alone. Search the list below to find a name.',
      render(t, o, out) {
        const r = o.dir === 'from' ? M.toShortcodes(t) : M.toEmoji(t);
        textOut(out, r.text, { file: 'document.md', mono: false });
        meta(out, plural(r.count, o.dir === 'from' ? 'emoji' : 'shortcode', o.dir === 'from' ? 'emoji' : 'shortcodes') + ' changed');
        const q = h('input', { type: 'search', class: 'input', placeholder: 'Find an emoji: rocket, heart, check…', 'aria-label': 'Find an emoji', style: 'margin-top:14px' });
        const grid = h('div', { class: 'mk-chips', style: 'max-height:260px;overflow:auto' });
        const all = Object.entries(M.EMOJI);
        const draw = () => { const s = q.value.trim().toLowerCase().replace(/:/g, ''); PW.clear(grid); all.filter(([k]) => !s || k.includes(s)).slice(0, 120).forEach(([k, v]) => { const b = h('button', { type: 'button', title: 'Copy :' + k + ':' }, v + ' :' + k + ':'); b.addEventListener('click', () => PW.copyText(':' + k + ':')); grid.appendChild(b); }); };
        q.addEventListener('input', draw); draw();
        out.append(q, grid);
      },
    },
    'markdown-front-matter': {
      mono: true, inputLabel: 'Markdown with front matter', sample: DOC,
      defaults: { mode: 'read' },
      mainControls: [{ type: 'select', key: 'mode', label: 'Do', options: [['read', 'Show the fields'], ['json', 'Turn the front matter into JSON'], ['yaml', 'Rewrite it as YAML (---)'], ['toml', 'Rewrite it as TOML (+++, for Hugo)'], ['strip', 'Remove it and keep the text']] }],
      note: 'Front matter is the block of settings at the top of a file, between --- lines (YAML) or +++ lines (TOML). Blogs and static site builders like Jekyll, Hugo and Astro read it.',
      render(t, o, out) {
        const fm = M.splitFrontMatter(t);
        if (!fm.format) { meta(out, 'No front matter found. It goes at the very top, between --- lines.'); if (o.mode === 'strip') textOut(out, t, { file: 'document.md' }); return; }
        let data;
        try { data = fm.format === 'yaml' ? (window.jsyaml ? window.jsyaml.load(fm.raw) : null) : fm.format === 'toml' ? M.parseToml(fm.raw) : JSON.parse('{' + fm.raw.replace(/^\s*\{|\}\s*$/g, '') + '}'); } catch (e) { errOut(out, 'The front matter has a mistake: ' + (e.reason || e.message)); return; }
        if (data == null || typeof data !== 'object') data = {};
        const show = (v) => typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v);
        const fixDates = (v) => v instanceof Date ? (/T00:00:00\.000Z$/.test(v.toISOString()) ? v.toISOString().slice(0, 10) : v.toISOString()) : Array.isArray(v) ? v.map(fixDates) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fixDates(x)])) : v;
        const clean = fixDates(data);
        if (o.mode === 'read') {
          meta(out, fm.format.toUpperCase() + ' front matter · ' + plural(Object.keys(data).length, 'field') + ' · ' + plural(K.words(fm.body).length, 'word') + ' after it');
          table(out, ['Field', 'Value'], Object.entries(clean).map(([k, v]) => [k, show(v)]), ['c', 'w']);
        } else if (o.mode === 'json') textOut(out, JSON.stringify(clean, null, 2), { file: 'front-matter.json', type: 'application/json' });
        else if (o.mode === 'yaml') textOut(out, '---\n' + (window.jsyaml ? window.jsyaml.dump(clean, { lineWidth: -1 }).replace(/: '(\d{4}-\d{2}-\d{2}(?:T[\d:.]+Z)?)'$/gm, ': $1') : '') + '---\n' + (fm.body.startsWith('\n') ? '' : '\n') + fm.body, { file: 'document.md' });
        else if (o.mode === 'toml') textOut(out, '+++\n' + M.toToml(clean) + '+++\n' + (fm.body.startsWith('\n') ? '' : '\n') + fm.body, { file: 'document.md' });
        else textOut(out, fm.body.replace(/^\n+/, ''), { file: 'document.md' });
      },
    },
    'markdown-converter': {
      mono: true, inputLabel: 'Markdown', sample: BODY,
      defaults: { to: 'bbcode' },
      mainControls: [{ type: 'select', key: 'to', label: 'Convert to', options: [["bbcode","BBCode (forums)"],["jira","Jira and Confluence wiki"],["slack","Slack"],["mediawiki","MediaWiki (Wikipedia)"],["rst","reStructuredText"],["asciidoc","AsciiDoc"],["textile","Textile"],["org","Org mode"]] }],
      note: 'Headings, bold, italic, links, pictures, lists (nested), quotes, tables and code are converted. Task boxes become ☐ and ☑. For HTML, use Markdown to HTML.',
      render(t, o, out) { const ext = { bbcode: 'txt', jira: 'txt', slack: 'txt', mediawiki: 'wiki', rst: 'rst', asciidoc: 'adoc', textile: 'textile', org: 'org' }[o.to] || 'txt'; textOut(out, M.convertMarkup(t, o.to), { file: 'document.' + ext, type: 'text/plain' }); },
    },
    'markdown-list-maker': {
      inputLabel: 'One item per line (indent with spaces for sub-items)', sample: 'Groceries\n  Milk\n  Bread\nHardware store\n  Light bulbs\nCall the bank',
      defaults: { style: 'bullet', bullet: '-', nest: true, skipBlank: true, done: false },
      mainControls: [{ type: 'select', key: 'style', label: 'Make a', options: [['bullet', 'Bullet list'], ['number', 'Numbered list'], ['task', 'Task list (checkboxes)']] }],
      controls: [{ type: 'select', key: 'bullet', label: 'Bullet', options: [['-', '- Dash'], ['*', '* Star'], ['+', '+ Plus']] }, { type: 'check', key: 'nest', label: 'Indented lines become sub-items' }, { type: 'check', key: 'skipBlank', label: 'Skip empty lines' }, { type: 'check', key: 'done', label: 'Tick every task' }],
      note: 'Bullets, numbers and checkboxes already at the start of lines are replaced, so you can switch a list from one kind to another.',
      render(t, o, out) { const r = M.makeList(t, o); textOut(out, r, { file: 'list.md' }); if (r) out.appendChild(preview(r)); },
    },
    'markdown-splitter': {
      mono: true, inputLabel: 'A long Markdown file', sample: '# Handbook\n\nWelcome to the team.\n\n## Your first day\n\nMeet your buddy at 9.\n\n## Tools\n\nYou get a laptop and a phone.\n\n### Accounts\n\nIT sets these up.\n\n## Time off\n\nAsk two weeks ahead.',
      defaults: { level: 2, intro: true, number: true },
      mainControls: [{ type: 'select', key: 'level', label: 'Start a new file at each', options: [[1, '# heading (H1)'], [2, '## heading (H2) or bigger'], [3, '### heading (H3) or bigger']] }],
      controls: [{ type: 'check', key: 'intro', label: 'Keep the text before the first split as its own file' }, { type: 'check', key: 'number', label: 'Number the file names (01-, 02- …)' }],
      note: 'Files are named after their heading. Code blocks are never split. Download them all in one ZIP.',
      render(t, o, out) {
        const parts = M.splitByHeading(t, { level: +o.level, intro: o.intro, number: o.number });
        if (!parts.length) { meta(out, 'Paste Markdown above.'); return; }
        table(out, ['File', 'Starts with', 'Words'], parts.map((p) => [p.name, p.title, nf(K.words(p.text).length)]), ['c', '', 'n']);
        out.appendChild(acts(btn('download', 'Download ' + plural(parts.length, 'file') + ' (ZIP)', async () => { const z = await PW.zip(parts.map((p) => ({ name: p.name, data: p.text }))); PW.download(z, 'markdown-files.zip'); }, true)));
      },
    },
    'markdown-to-word': {
      inputLabel: 'Markdown', sample: BODY, split: true,
      defaults: {},
      note: 'Headings, bold, italic, links, lists, task boxes, quotes, tables, code and note boxes come across as real Word formatting. Pictures are written as [Picture: description], since the file is made without loading them.',
      render(t, o, out) {
        const name = slug(firstHeading(t), 'document') + '.docx';
        const go2 = btn('file-text', 'Download Word file', async () => {
          if (!t.trim()) { PW.toast('Add some Markdown first', 'error'); return; }
          go2.disabled = true;
          try { PW.download(await mdToDocx(t), name); } catch (e) { PW.toast('Could not make the Word file: ' + (e.message || e), 'error'); } finally { go2.disabled = false; }
        }, true);
        out.appendChild(acts(go2, btn('file-text', 'Make a PDF instead', () => toPdf(t, firstHeading(t)))));
        meta(out, 'Saves as ' + name + '. Opens in Word, Google Docs, Pages and LibreOffice.');
        if (t.trim()) out.appendChild(preview(t));
      },
    },
    'markdown-slides': {
      inputLabel: 'Markdown. Put --- on its own line between slides.', sample: '# Quarterly update\n\nDecember 2026\n\n---\n\n## What went well\n\n- Sign-ups up **24%**\n- New help centre\n- Faster pages\n\n---\n\n## Numbers\n\n| Month | Users |\n|---|--:|\n| Oct | 1,200 |\n| Nov | 1,480 |\n| Dec | 1,750 |\n\n---\n\n## Next quarter\n\n1. Mobile app beta\n2. Team of 6\n\nNotes:\nThank the support team.\n\n---\n\n# Questions?',
      split: true, defaults: { by: 'rule', theme: 'light', ratio: '16:9', images: false },
      controls: [{ type: 'select', key: 'by', label: 'New slide at', options: [['rule', 'Each --- line'], ['heading', 'Each # or ## heading']] }, { type: 'select', key: 'theme', label: 'Look', options: [['light', 'Light'], ['dark', 'Dark']] }, { type: 'select', key: 'ratio', label: 'Shape', options: [['16:9', 'Wide (16:9)'], ['4:3', 'Standard (4:3)']] }, { type: 'check', key: 'images', label: 'Show web pictures' }],
      note: 'Present opens full screen: tap the right side or swipe for the next slide, and press Esc to close. A line that says Notes: starts speaker notes, which stay off the slides. The downloaded deck is one HTML file that works offline and prints one slide per page.',
      render(t, o, out) {
        const slides = M.splitSlides(t, { by: o.by });
        if (!slides.length) { meta(out, 'Write some Markdown, with --- between slides.'); return; }
        out.appendChild(acts(btn('play', 'Present', () => present(slides, o, 0), true), btn('download', 'Download slides (.html)', () => save(deckHtml(slides, o, firstHeading(t)), slug(firstHeading(t), 'slides') + '.html', 'text/html'))));
        meta(out, plural(slides.length, 'slide') + (slides.some((s) => s.notes) ? ' · with speaker notes' : '') + ' · tap a slide to present from it');
        slideThumbs(out, slides, o);
      },
    },
  };

  /* Custom screens */
  const SCREENS = { 'markdown-builder': mountBuilder, 'readme-generator': mountReadme, 'markdown-table-generator': mountTableGen, 'markdown-badge-generator': mountBadges, 'markdown-merger': mountMerger, 'word-to-markdown': mountWordToMd, 'markdown-cheat-sheet': mountCheat };

  async function init() {
    await PW.loadScript(TEXT); await PW.loadScript(CORE);
    M = PW.mdCore; K = PW.textKit;
  }
  let registered = false;
  async function mount(root, id) {
    await init();
    if (SCREENS[id]) return SCREENS[id](root);
    if (id === 'markdown-front-matter' && !window.jsyaml) await PW.loadScript(YAML);
    if (!registered || !K.TOOLS[id]) { for (const k in TEXT_TOOLS) K.TOOLS[k] = TEXT_TOOLS[k]; registered = true; }
    css(); root.classList.add('mk');
    return K.mount(root, id);
  }
  /* Self-test: render the tool's example into a loose element and check it worked. */
  async function selfTest(id, check) {
    await init();
    if (id === 'markdown-front-matter' && !window.jsyaml) await PW.loadScript(YAML);
    const res = [];
    if (check) { let c = false; try { c = !!check(M, K); } catch (e) { c = false; } res.push({ name: 'core', ok: c }); }
    const t = TEXT_TOOLS[id];
    if (t) {
      const out = document.createElement('div'); let ok = true;
      try { t.render(t.sample || '', Object.assign({}, t.defaults), out, '', {}); } catch (e) { ok = false; }
      res.push({ name: 'example works', ok: ok && !out.querySelector('.tk-err') && !!out.textContent.trim() });
    }
    res.push({ name: 'has a screen', ok: !!(t || SCREENS[id]) });
    return res;
  }
  /** A wrapper for tools/<id>.js: PW.mdKit.define('markdown-stats', (M) => check). */
  PW.mdKit = { mount, selfTest, init, TEXT_TOOLS, SCREENS, store, mdToDocx, deckHtml, toPdf, toBuilder, fullHtml };
})(window.PW);
