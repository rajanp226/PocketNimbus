/* Universal File Viewer: drop any file and see it.
 * The file's first bytes (not only its name) decide how it is shown. Each kind opens in the best viewer on the
 * site, right here: PDF, TIFF, pictures (HEIC too), Word, Excel and CSV, PowerPoint, ZIP, TAR and GZ archives,
 * DICOM scans and DWG or DXF drawings. Video and sound play in the page; text and code, Markdown, web pages (shown
 * safely, with scripts and outside requests blocked), JSON, CSV tables and fonts have views of their own.
 * tools/_uv-formats.js adds about 60 more kinds: ebooks (EPUB, MOBI/AZW, FB2, CBZ comics), OpenDocument, RTF, old
 * Word and PowerPoint, Apple iWork previews, Jupyter notebooks, emails (EML, MHT, Outlook MSG, MBOX), contacts,
 * calendars, subtitles, GPS and map files, SQLite databases, torrents, property lists, HAR logs, diffs, RAR file
 * lists, 3D models (STL, OBJ, PLY, OFF, glTF/GLB, 3MF) and pictures the browser cannot show itself (Photoshop,
 * camera RAW previews, TGA, QOI, Netpbm, SVGZ), which are turned into PNG for the Image Viewer.
 * Anything else opens as hex bytes with the file's details. A "Show as" menu switches views by hand.
 * Uses tools/_file-kit.js for detection. Nothing is uploaded. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_file-kit.js', FMT = 'tools/_uv-formats.js', h = (...a) => PW.h(...a);
  const loadFormats = async () => { if (!PW.uvFormats) await PW.loadScript(FMT); Object.keys(PW.uvFormats.VIEWS).forEach((k) => { if (!VIEWS[k]) VIEWS[k] = PW.uvFormats.VIEWS[k]; }); return PW.uvFormats; };

  /* Views. tool: an existing tool shown inside this page. Otherwise a view built here. */
  const VIEWS = {
    pdf: { label: 'PDF viewer', tool: 'pdf-viewer' },
    tiff: { label: 'TIFF viewer', tool: 'tiff-viewer' },
    image: { label: 'Image viewer', tool: 'image-viewer' },
    heic: { label: 'Image viewer', tool: 'image-viewer', heic: true },
    word: { label: 'Word viewer', tool: 'word-viewer' },
    excel: { label: 'Excel viewer', tool: 'excel-viewer' },
    powerpoint: { label: 'PowerPoint viewer', tool: 'powerpoint-viewer' },
    archive: { label: 'Archive browser', tool: 'zip-browser' },
    dicom: { label: 'DICOM viewer', tool: 'dicom-viewer' },
    dwg: { label: 'DWG viewer', tool: 'dwg-viewer' },
    video: { label: 'Video player' },
    audio: { label: 'Sound player' },
    font: { label: 'Font preview' },
    markdown: { label: 'Formatted Markdown' },
    html: { label: 'Web page (safe view)' },
    json: { label: 'JSON, tidied' },
    csv: { label: 'Table' },
    text: { label: 'Text' },
    hex: { label: 'Hex bytes', tool: 'hex-viewer' },
  };
  const IMG = ['jpg', 'png', 'gif', 'webp', 'avif', 'bmp', 'ico', 'cur', 'svg', 'apng', 'jxl'];
  const ARCH = ['zip', 'jar', 'apk', 'ipa', 'epub', 'odt', 'odp', 'gz', 'tar'];
  const TEXT_EXT = /^(txt|log|ini|cfg|conf|env|js|mjs|cjs|ts|tsx|jsx|css|scss|less|py|rb|php|java|kt|c|h|cpp|hpp|cs|go|rs|swift|sh|bash|zsh|ps1|bat|sql|xml|yaml|yml|toml|ics|vcf|srt|vtt|tex|r|lua|pl|dart|vue|svelte|gradle|properties|gitignore|dockerfile|makefile|md|markdown|html?|json|csv|tsv)$/i;

  /** Decide the best view for a file and what else it can be shown as. */
  async function classify(K, file) {
    const name = file.name || '', ext = K.extOf(name);
    if (!file.size) return { view: 'text', alts: ['text'], label: 'Empty file', empty: true };
    const u8 = await K.head(file, 4096);
    const asc = (a, b) => String.fromCharCode(...u8.subarray(a, b));
    if (u8.length >= 132 && asc(128, 132) === 'DICM') return { view: 'dicom', alts: ['dicom', 'hex'], label: 'DICOM medical image' };
    if (/^AC10\d\d/.test(asc(0, 6)) || /^AC1\.[2-5]/.test(asc(0, 6))) return { view: 'dwg', alts: ['dwg', 'hex'], label: 'AutoCAD drawing (DWG)' };
    const head = new TextDecoder('latin1').decode(u8.subarray(0, 600));
    if (ext === 'dxf' || /^\s*0\s*\r?\n\s*SECTION\s*\r?\n/.test(head) || /^AutoCAD Binary DXF/.test(head)) return { view: 'dwg', alts: ['dwg', 'text', 'hex'], label: 'AutoCAD drawing (DXF)' };
    if (['dcm', 'dicom', 'dic', 'ima'].includes(ext)) {
      await PW.loadScript('tools/_dicom.js');
      if (PW.dicom.sniff(u8)) return { view: 'dicom', alts: ['dicom', 'hex'], label: 'DICOM medical image' };
    }
    const d = await K.detectFile(file);
    const out = (view, alts, label) => ({ view, alts: Array.from(new Set([view].concat(alts || [], ['hex']))), label: label || d.label, d });
    const e = d.ext;
    const X = await (await loadFormats()).classify(K, file, u8, head, ext, d);
    if (X) return out(X.view, X.alts, X.label);
    if (e === 'pdf') return out('pdf');
    if (e === 'tif') return out('tiff', ['image']);
    if (e === 'heic' || e === 'heif') return out('heic');
    if (e === 'svg') return out('image', ['text']);
    if (IMG.includes(e)) return out('image');
    if (e === 'docx') return out('word', ['archive']);
    if (e === 'xlsx' || e === 'ods' || (e === 'doc' && ext === 'xls')) return out('excel', e === 'doc' ? [] : ['archive']);
    if (e === 'pptx') return out('powerpoint', ['archive']);
    if (ARCH.includes(e)) return out('archive');
    if (d.group === 'Video') return out('video', e === 'mp4' || e === 'mov' ? ['audio'] : []);
    if (d.group === 'Audio') return out('audio');
    if (d.group === 'Fonts') return out('font');
    if (e === 'json' || ext === 'json') return out('json', ['text']);
    const textish = e === 'txt' || d.group === 'Text and code' || (d.encoding && TEXT_EXT.test(ext));
    if (textish || TEXT_EXT.test(ext)) {
      const t = K.textInfo(u8);
      if (t.text) {
        if (/^(md|markdown|mdown|mkd)$/i.test(ext) || e === 'md') return out('markdown', ['text']);
        if (/^html?$/i.test(ext) || e === 'html' || /^\s*<(!doctype html|html[\s>])/i.test(head)) return out('html', ['text']);
        if (/^(csv|tsv)$/i.test(ext) || e === 'csv' || e === 'tsv') return out('csv', ['excel', 'text']);
        return out('text');
      }
    }
    if (e === 'doc' || e === 'xls' || e === 'ppt') return out('hex', ['text'], d.label + ' (its contents could not be read, so it is shown as bytes)');
    if (K.textInfo(u8).text) return out('text');
    return out('hex', [], d.unknown ? 'Unknown kind of file' : d.label);
  }

  PW.addStyle('universal-viewer', `
    .uv-ws { grid-template-columns: minmax(0, 1fr) !important; }
    .uv-ws > .ws-panel { display: none; }
    .uv-top { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 10px 12px; }
    .uv-top .uv-name { font-weight: 600; word-break: break-all; }
    .uv-top .uv-kind { color: var(--ink-2, #555); font-size: 13px; }
    .uv-top .uv-grow { flex: 1; }
    .uv-top label { font-size: 13px; display: inline-flex; gap: 6px; align-items: center; }
    .uv-top select { max-width: 220px; }
    .uv-details { padding: 0 12px 10px; font-size: 13px; }
    .uv-details summary { cursor: pointer; color: var(--ink-2, #555); padding: 4px 0; }
    .uv-details td { word-break: break-all; }
    .uv-embed .ws-panel-head .link-btn { display: none; }
    .uv-embed > .dropzone { min-height: 0; }
    .uv-box { position: relative; }
    .uv-pre { margin: 0; padding: 12px 12px 12px 0; font: 12.5px/1.5 ui-monospace, Menlo, Consolas, monospace; overflow: auto; max-height: 75vh; counter-reset: ln; tab-size: 4; }
    .uv-pre.wrap { white-space: pre-wrap; word-break: break-word; }
    .uv-pre span { display: block; padding-left: 4.2em; text-indent: -3.4em; }
    .uv-pre span::before { counter-increment: ln; content: counter(ln); display: inline-block; width: 2.8em; margin-right: .6em; text-align: right; color: var(--ink-3, #999); user-select: none; text-indent: 0; }
    .uv-frame { width: 100%; height: 75vh; border: 0; background: #fff; display: block; border-radius: 0 0 14px 14px; }
    .uv-bar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: 8px 10px; border-bottom: 1px solid var(--line); font-size: 13px; }
    .uv-seg { display: inline-flex; border: 1px solid var(--line); border-radius: 10px; overflow: hidden; }
    .uv-seg button { border: 0; background: transparent; padding: 5px 11px; font: inherit; cursor: pointer; color: var(--ink); }
    .uv-seg button.on { background: var(--accent, #c2410c); color: #fff; }
    .uv-note { padding: 8px 12px; font-size: 12.5px; color: var(--ink-2, #555); }
    .uv-media { display: grid; place-items: center; padding: 14px; background: #111; border-radius: 0 0 14px 14px; }
    .uv-media video { max-width: 100%; max-height: 72vh; }
    .uv-media audio { width: min(640px, 100%); }
    .uv-media.snd { background: transparent; }
    .uv-tablewrap { overflow: auto; max-height: 72vh; }
    .uv-table { border-collapse: collapse; font-size: 12.5px; min-width: 100%; }
    .uv-table th, .uv-table td { border: 1px solid var(--line); padding: 4px 8px; text-align: left; vertical-align: top; white-space: nowrap; max-width: 360px; overflow: hidden; text-overflow: ellipsis; }
    .uv-table thead th { position: sticky; top: 0; background: var(--surface, #fff); }
    .uv-table td.n { color: var(--ink-3, #999); text-align: right; }
    .uv-font { padding: 16px; overflow: hidden; }
    .uv-font div { margin: 6px 0; line-height: 1.25; word-break: break-word; }
    .uv-empty { padding: 30px; text-align: center; color: var(--ink-2, #555); }
  `);

  const CSP = "default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data:; media-src data: blob:";
  function safeDoc(body, css) {
    return '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + CSP + '"><meta name="viewport" content="width=device-width,initial-scale=1"><base target="_blank">'
      + (css ? '<style>' + css + '</style>' : '') + '</head><body>' + body + '</body></html>';
  }
  const MD_CSS = 'body{font:16px/1.6 system-ui,-apple-system,Segoe UI,sans-serif;max-width:820px;margin:0 auto;padding:18px 20px;color:#1f2328}img{max-width:100%}pre{background:#f6f8fa;padding:12px;border-radius:8px;overflow:auto}code{background:#f6f8fa;padding:.1em .3em;border-radius:4px;font-size:.9em}pre code{background:none;padding:0}table{border-collapse:collapse}td,th{border:1px solid #d0d7de;padding:4px 10px}blockquote{margin:0;padding-left:14px;border-left:4px solid #d0d7de;color:#57606a}a{color:#0969da}h1,h2{border-bottom:1px solid #eaecef;padding-bottom:.25em}';

  /** A small CSV/TSV reader that handles quotes. Stops after `max` rows. */
  function parseCsv(text, delim, max) {
    const rows = []; let row = [], cell = '', q = false, i = 0;
    const n = text.length;
    while (i < n && rows.length < max) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"' && cell === '') q = true;
      else if (c === delim) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
      i++;
    }
    if ((cell !== '' || row.length) && rows.length < max) { row.push(cell); rows.push(row); }
    return { rows, more: i < n };
  }
  function guessDelim(text, ext) {
    if (ext === 'tsv') return '\t';
    const line = text.slice(0, 4000).split(/\r?\n/)[0] || '';
    const cand = [',', ';', '\t', '|'].map((d) => [d, line.split(d).length]).sort((a, b) => b[1] - a[1]);
    return cand[0][1] > 1 ? cand[0][0] : ',';
  }

  function mountTool(root) {
    const K = PW.fileKit;
    const o = Object.assign({ wrap: false }, PW.store.get('opts:universal-viewer', {}));
    const save = () => PW.store.set('opts:universal-viewer', o);
    let file = null, info = null, view = null, gen = 0, embedApi = null, urls = [], decoded = null;
    let topName, topKind, select, openBtn, details, detBody, box, wsRoot;

    const revoke = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; };
    const url = (b) => { const u = URL.createObjectURL(b); urls.push(u); return u; };
    async function readText(max) {
      const part = file.size > max ? file.slice(0, max) : file;
      const u8 = new Uint8Array(await part.arrayBuffer());
      const t = K.textInfo(u8);
      return { text: t.text ? t.sample : new TextDecoder('utf-8').decode(u8), cut: file.size > max, enc: t.encoding || '' };
    }
    const card = (...kids) => h('div', { class: 'out-card', style: 'padding:0;overflow:hidden', 'data-output': 'view' }, ...kids);
    const seg = (items, cur, fn) => h('div', { class: 'uv-seg', role: 'group' }, items.map(([k, label]) => h('button', { type: 'button', class: k === cur ? 'on' : '', onClick: (e) => { Array.from(e.target.parentNode.children).forEach((b) => b.classList.toggle('on', b === e.target)); fn(k); } }, label)));

    function teardown() {
      if (embedApi && embedApi.destroy) { try { embedApi.destroy(); } catch (e) { /* ignore */ } }
      embedApi = null; revoke(); PW.clear(box);
    }

    async function show(v) {
      const my = ++gen;
      view = v; select.value = v;
      teardown();
      const V = VIEWS[v];
      openBtn.hidden = !V.tool; decoded = null;
      if (V.tool) openBtn.lastChild.textContent = ' Open ' + ((PW.toolMeta(V.tool) || {}).name || V.label) + ' page';
      try {
        if (V.tool) await embed(V, my);
        else if (BUILT[v]) await BUILT[v](my);
        else await (await loadFormats()).render[v](ctx, my);
      } catch (e) {
        if (my !== gen) return;
        PW.clear(box).appendChild(card(h('div', { class: 'uv-empty' }, (e.message || String(e)) + ' Try "Show as" Hex bytes or Text.')));
      }
    }

    async function embed(V, my) {
      let f = file, extra = null;
      if (V.decode) {
        box.appendChild(card(h('div', { class: 'uv-empty' }, 'Reading the picture…')));
        const r = await (await loadFormats()).decode[V.decode](file);
        if (my !== gen) return;
        f = decoded = r.file; extra = r.note;
        PW.clear(box);
      }
      if (V.heic) {
        box.appendChild(card(h('div', { class: 'uv-empty' }, 'Reading the HEIC picture…')));
        await PW.loadScript('tools/_heic.js');
        const r = await PW.heic.decode(new Uint8Array(await file.arrayBuffer()));
        const im = r.images[r.primary];
        const b = await PW.encode(im.canvas, 'png');
        f = new File([b], (file.name || 'photo').replace(/\.[^.]+$/, '') + '.png', { type: 'image/png' });
        if (my !== gen) return;
        PW.clear(box);
      }
      const FILE_OF = { 'word-viewer': 'word-editor', 'excel-viewer': 'excel-editor', 'powerpoint-viewer': 'powerpoint-editor' };
      if (!PW.tools[V.tool]) await PW.loadScript('tools/' + (FILE_OF[V.tool] || V.tool) + '.js');
      if (my !== gen) return;
      const holder = h('div', { class: 'uv-embed', 'data-tool': V.tool });
      box.appendChild(holder);
      const api = PW.tools[V.tool].mount(holder, { meta: (PW.toolMeta && PW.toolMeta(V.tool)) || { id: V.tool } });
      embedApi = api;
      const a = api && api.ready ? await api.ready : api;
      if (my !== gen) return;
      const load = (api && api.load) || (a && a.load);
      if (!load) throw new Error('This viewer could not take the file.');
      await load([f]);
      if (extra && my === gen) box.appendChild(h('div', { class: 'uv-note' }, extra));
    }

    const BUILT = {
      async text(my) {
        const max = 5 * 1048576, r = await readText(max);
        if (my !== gen) return;
        if (!file.size) { box.appendChild(card(h('div', { class: 'uv-empty' }, 'This file is empty (0 bytes).'))); return; }
        const pre = h('pre', { class: 'uv-pre' + (o.wrap ? ' wrap' : '') });
        const lines = r.text.split(/\r\n|\r|\n/);
        if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
        const LIM = 50000, frag = document.createDocumentFragment();
        for (const ln of lines.slice(0, LIM)) frag.appendChild(h('span', null, ln || ' '));
        pre.appendChild(frag);
        const wrapBtn = h('label', null, h('input', { type: 'checkbox', checked: o.wrap, onChange: (e) => { o.wrap = e.target.checked; save(); pre.classList.toggle('wrap', o.wrap); } }), 'Wrap long lines');
        const copy = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => K.copy(r.text) }, 'Copy text');
        const notes = [lines.length.toLocaleString() + ' line' + (lines.length === 1 ? '' : 's'), r.enc].filter(Boolean).join(' · ');
        box.appendChild(card(h('div', { class: 'uv-bar' }, h('span', null, notes), h('span', { style: 'flex:1' }), wrapBtn, copy), pre,
          r.cut || lines.length > LIM ? h('div', { class: 'uv-note' }, 'This is a big file, so only the first ' + (lines.length > LIM ? LIM.toLocaleString() + ' lines' : '5 MB') + ' are shown. Hex bytes shows all of it.') : null));
      },
      async markdown(my) {
        const r = await readText(5 * 1048576);
        await PW.loadScript('tools/_text-kit.js');
        if (my !== gen) return;
        const html = PW.textKit.mdToHtml(r.text, {});
        twoWay(safeDoc(html, MD_CSS), r.text, 'Formatted');
      },
      async html(my) {
        const r = await readText(5 * 1048576);
        if (my !== gen) return;
        // the page's own head is dropped into the body, with our CSP first: no scripts, no requests to other sites
        twoWay(safeDoc(r.text.replace(/<meta[^>]+http-equiv[^>]*>/gi, '')), r.text, 'Page', 'Scripts, forms and anything the page would fetch from the internet are blocked in this view.');
      },
      async json(my) {
        const r = await readText(20 * 1048576);
        if (my !== gen) return;
        let out = r.text, msg = '';
        try { out = JSON.stringify(JSON.parse(r.text.replace(/^\uFEFF/, '')), null, 2); } catch (e) { msg = 'This JSON has an error, so it is shown as it is: ' + e.message; }
        const pre = h('pre', { class: 'uv-pre wrap' });
        const lines = out.split('\n'), frag = document.createDocumentFragment();
        for (const ln of lines.slice(0, 50000)) frag.appendChild(h('span', null, ln || ' '));
        pre.appendChild(frag);
        box.appendChild(card(h('div', { class: 'uv-bar' }, h('span', null, msg || 'Tidied with 2-space indents · ' + lines.length.toLocaleString() + ' lines'), h('span', { style: 'flex:1' }),
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => K.copy(out) }, 'Copy'),
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => { location.hash = '#/t/json-viewer'; } }, 'JSON Viewer (tree)')), pre));
      },
      async csv(my) {
        const r = await readText(10 * 1048576);
        if (my !== gen) return;
        const delim = guessDelim(r.text, K.extOf(file.name || ''));
        const { rows, more } = parseCsv(r.text, delim, 2001);
        const head = rows[0] || [], body = rows.slice(1);
        const cols = Math.max(...rows.map((x) => x.length), 0);
        const tb = h('tbody');
        const frag = document.createDocumentFragment();
        body.forEach((rw, k) => frag.appendChild(h('tr', null, h('td', { class: 'n' }, String(k + 1)), Array.from({ length: cols }, (_, c) => h('td', { title: rw[c] || '' }, rw[c] || '')))));
        tb.appendChild(frag);
        const table = h('table', { class: 'uv-table' }, h('thead', null, h('tr', null, h('th', null, '#'), Array.from({ length: cols }, (_, c) => h('th', null, head[c] || '')))), tb);
        const dn = { ',': 'commas', ';': 'semicolons', '\t': 'tabs', '|': 'bars' }[delim];
        box.appendChild(card(h('div', { class: 'uv-bar' }, h('span', null, body.length.toLocaleString() + (more || r.cut ? '+' : '') + ' rows · ' + cols + ' columns · split by ' + dn)),
          h('div', { class: 'uv-tablewrap' }, table),
          more || r.cut ? h('div', { class: 'uv-note' }, 'The first 2,000 rows are shown. "Show as" Excel viewer, or CSV Studio, works with all of them.') : null));
      },
      async video(my) {
        const v = h('video', { controls: true, playsinline: true, preload: 'metadata', src: url(file) });
        const note = h('div', { class: 'uv-note' });
        v.addEventListener('loadedmetadata', () => { note.textContent = (v.videoWidth ? v.videoWidth + ' × ' + v.videoHeight + ' · ' : '') + fmtTime(v.duration); });
        v.addEventListener('error', () => { note.textContent = 'This browser cannot play this video. Video Inspector can still read its details.'; });
        if (my !== gen) return;
        box.appendChild(card(h('div', { class: 'uv-media' }, v), note));
      },
      async audio(my) {
        const a = h('audio', { controls: true, preload: 'metadata', src: url(file) });
        const note = h('div', { class: 'uv-note' });
        a.addEventListener('loadedmetadata', () => { note.textContent = 'Length ' + fmtTime(a.duration); });
        a.addEventListener('error', () => { note.textContent = 'This browser cannot play this sound file. Audio Inspector can still read its details.'; });
        if (my !== gen) return;
        box.appendChild(card(h('div', { class: 'uv-media snd' }, a), note));
      },
      async font(my) {
        const fam = 'uvfont' + Date.now();
        const ff = new FontFace(fam, await file.arrayBuffer());
        await ff.load();
        if (my !== gen) return;
        document.fonts.add(ff);
        const st = 'font-family:"' + fam + '"';
        const s = (px, t) => h('div', { style: st + ';font-size:' + px + 'px' }, t);
        box.appendChild(card(h('div', { class: 'uv-font' }, s(44, 'The quick brown fox jumps over the lazy dog'), s(28, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), s(28, 'abcdefghijklmnopqrstuvwxyz'),
          s(24, '0123456789 !?&@#%()[]{}'), s(16, 'Pack my box with five dozen liquor jugs. Sphinx of black quartz, judge my vow.'), s(12, 'Small text: how vexingly quick daft zebras jump.')),
        h('div', { class: 'uv-note' }, 'Font Inspector shows its names, sizes, features and every character.')));
      },
    };
    function twoWay(doc, source, label, note) {
      const frame = h('iframe', { class: 'uv-frame', sandbox: 'allow-popups allow-popups-to-escape-sandbox', referrerpolicy: 'no-referrer', title: 'Preview of ' + (file.name || 'the file'), srcdoc: doc });
      const pre = h('pre', { class: 'uv-pre wrap', hidden: true });
      const frag = document.createDocumentFragment(); for (const ln of source.split(/\r\n|\r|\n/).slice(0, 50000)) frag.appendChild(h('span', null, ln || ' ')); pre.appendChild(frag);
      box.appendChild(card(h('div', { class: 'uv-bar' }, seg([['f', label], ['s', 'Source']], 'f', (k) => { frame.hidden = k !== 'f'; pre.hidden = k === 'f'; }), h('span', { style: 'flex:1' }),
        h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => K.copy(source) }, 'Copy source')), frame, pre, note ? h('div', { class: 'uv-note' }, note) : null));
    }
    /* what the extra views in tools/_uv-formats.js may use */
    const ctx = { K, h, card, seg, url, safeDoc, MD_CSS, twoWay, readText, save, o, fmtTime: (s) => fmtTime(s),
      get file() { return file; }, get box() { return box; }, alive: (my) => my === gen, open: (f) => open(f) };
    const fmtTime = (s) => { if (!isFinite(s)) return ''; s = Math.round(s); const m = Math.floor(s / 60), hh = Math.floor(m / 60); return (hh ? hh + ':' + String(m % 60).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };

    async function paintDetails() {
      const rows = [['Name', file.name || '(no name)'], ['Size', K.exact(file.size) + ' (' + PW.formatBytes(file.size) + ')'], ['Kind', info.label]];
      if (info.d) {
        rows.push(['Type the browser reports', info.d.reported || '(none)']);
        if (info.d.extName) rows.push(['Extension', '.' + info.d.extName + (info.d.match === false ? ' (does not match the contents' + (info.d.goodExt ? ', expected .' + info.d.goodExt : '') + ')' : '')]);
      }
      if (file.lastModified) rows.push(['Last changed', K.fmtDate(new Date(file.lastModified))]);
      const first = await K.head(file, 65536);
      rows.push(['First 16 bytes', K.toHex(first.subarray(0, 16), ' ') || '(empty)']);
      if (first.length) { const e = K.entropy(first); rows.push(['Randomness', e.toFixed(2) + ' of 8 bits per byte' + (e > 7.5 ? ' (looks compressed or encrypted)' : '')]); }
      const shaRow = ['SHA-256', file.size > 300 * 1048576 ? 'Not worked out for files over 300 MB' : 'Working it out…'];
      rows.push(shaRow);
      const draw = () => PW.clear(detBody).appendChild(h('tbody', null, rows.map(([k, v]) => h('tr', null, h('th', { style: 'width:36%' }, k), h('td', null, v)))));
      draw();
      if (file.size <= 300 * 1048576) { const my = file; try { shaRow[1] = await K.sha256(file); } catch (e) { shaRow[1] = e.message; } if (my === file) draw(); }
    }

    async function open(f) {
      file = f;
      topName.textContent = f.name || 'File';
      topKind.textContent = 'Working out what it is…';
      info = await classify(K, f);
      if (file !== f) return;
      topKind.textContent = info.label + ' · ' + PW.formatBytes(f.size);
      PW.clear(select);
      for (const k of info.alts) select.appendChild(h('option', { value: k }, (k === info.view ? 'Best: ' : '') + VIEWS[k].label));
      details.open = info.view === 'hex';
      paintDetails();
      await show(info.view);
    }

    const sh = PW.shell(root, {
      mode: 'file', accept: '*/*', stage: false, icon: 'eye', wide: true, resetLabel: 'file',
      title: 'Drop any file to view it', chooseLabel: 'Choose a file',
      hint: 'PDF, Office and OpenDocument, ebooks, emails, pictures (Photoshop and RAW too), video, sound, text and code, archives, 3D models, maps, databases, DICOM scans, DWG drawings or anything else. Nothing is uploaded.',
      onReady(s) {
        wsRoot = s.ws.root; wsRoot.classList.add('uv-ws');
        topName = h('span', { class: 'uv-name' });
        topKind = h('span', { class: 'uv-kind' });
        select = h('select', { class: 'input', 'aria-label': 'Show as', onChange: () => show(select.value) });
        openBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => { const V = VIEWS[view]; if (!V || !V.tool) return; PW.handoff = [decoded || file]; location.hash = '#/t/' + V.tool; } }, PW.icon('arrow-up-right', 15), ' Open page');
        const again = h('button', { type: 'button', class: 'btn btn-soft btn-sm', onClick: () => s.ws.reset.click() }, PW.icon('rotate-ccw', 15), ' New file');
        detBody = h('table', { class: 'kv' });
        details = h('details', { class: 'uv-details' }, h('summary', null, 'File details'), detBody);
        s.main.appendChild(h('div', { class: 'out-card', style: 'padding:0' },
          h('div', { class: 'uv-top' }, h('div', null, topName, h('div', { class: 'uv-kind' }, topKind)), h('span', { class: 'uv-grow' }),
            h('label', null, 'Show as', select), openBtn, again), details));
        box = h('div', { class: 'uv-box' });
        s.main.appendChild(box);
      },
      async onLoad(files) { await open(files[0]); },
      onReset() { gen++; teardown(); file = null; },
    });
    return { load: (f, s) => sh.load(f, s), show, classify: (f) => classify(K, f), get view() { return view; }, get info() { return info; }, get box() { return box; }, get embed() { return embedApi; } };
  }

  PW.define('universal-viewer', {
    mountWait: 2500,
    accept: '*/*',
    classify: async (f) => { await PW.loadScript(KIT); return classify(PW.fileKit, f); },
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => mountTool(root));
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.fileKit, out = [];
      const F = (parts, name, type) => new File(parts, name, { type: type || '' });
      const c = PW.createCanvas(40, 30); c.getContext('2d').fillStyle = '#c33'; c.getContext('2d').fillRect(0, 0, 40, 30);
      const png = F([await PW.encode(c, 'png')], 'red.png');
      await PW.loadScript('tools/_dicom.js'); await PW.dicom.ready();
      const dcm = PW.dicom.sampleSeries(1, 64)[0];
      const noExt = F([await dcm.arrayBuffer()], 'IM0001');
      const cases = [
        [png, 'image'], [F(['hello\nworld\n'], 'notes.txt'), 'text'], [F(['# Title\n\nSome *text*.'], 'readme.md'), 'markdown'],
        [F(['{"a":[1,2,{"b":true}]}'], 'data.json'), 'json'], [F(['name,age\n"Lee, A",34\nKim,29\n'], 'people.csv'), 'csv'],
        [F(['<!doctype html><title>x</title><h1>Hi</h1>'], 'page.html'), 'html'], [F(['%PDF-1.4\n%âãÏÓ\n1 0 obj\n<<>>\nendobj\n'], 'a.pdf'), 'pdf'],
        [noExt, 'dicom'], [F(['  0\nSECTION\n  2\nENTITIES\n  0\nENDSEC\n  0\nEOF\n'], 'plan.dxf'), 'dwg'],
        [F([new Uint8Array([0x41, 0x43, 0x31, 0x30, 0x31, 0x35, 0, 0, 0, 0, 0, 0])], 'part.dwg'), 'dwg'],
        [F([new Uint8Array(512).map((_, i) => (i * 37 + 11) & 255)], 'mystery.bin'), 'hex'], [F([''], 'empty.txt'), 'text'],
      ];
      for (const [f, want] of cases) { const r = await classify(K, f); out.push({ name: f.name + ' is shown as ' + want, ok: r.view === want, info: r.view + ' · ' + r.label }); }
      const root = h('div', { style: 'width:1000px' }); document.body.appendChild(root);
      try {
        const api = await this.mount(root).ready;
        await api.load([F(['line one\nline two\nline three\n'], 'notes.txt')]);
        out.push({ name: 'text opens with line numbers', ok: api.box.querySelectorAll('.uv-pre span').length === 3 });
        await api.load([F(['<h1 id="t">Hi</h1><script>parent.__uvRan = 1</script><img src="https://example.com/x.png">'], 'page.html')]);
        const fr = api.box.querySelector('iframe');
        await t.sleep(300);
        out.push({ name: 'web pages show in a sealed frame with scripts blocked', ok: !!fr && fr.getAttribute('sandbox').indexOf('allow-scripts') < 0 && /Content-Security-Policy/.test(fr.srcdoc) && !window.__uvRan });
        await api.load([F(['# Hello\n\n- one\n- two\n'], 'readme.md')]);
        const md = api.box.querySelector('iframe');
        out.push({ name: 'Markdown is formatted', ok: !!md && /<h1[^>]*>Hello<\/h1>/.test(md.srcdoc) && /<li>one<\/li>/.test(md.srcdoc) });
        await api.load([F(['a;b\n1;2\n3;4\n'], 'x.csv')]);
        out.push({ name: 'CSV with semicolons becomes a table', ok: api.box.querySelectorAll('.uv-table tbody tr').length === 2 && /split by semicolons/.test(api.box.textContent) });
        await api.load([png]);
        await t.sleep(400);
        out.push({ name: 'a picture opens in the Image Viewer, right here', ok: api.view === 'image' && !!api.box.querySelector('.uv-embed[data-tool="image-viewer"] canvas') });
        await api.load([F([new Uint8Array(300).map((_, i) => (i * 73 + 5) & 255)], 'mystery.bin')]);
        await t.sleep(400);
        out.push({ name: 'an unknown file opens as hex bytes', ok: api.view === 'hex' && !!api.box.querySelector('.uv-embed[data-tool="hex-viewer"]') && /0[0-9a-f]/i.test(api.box.textContent) });
        await api.load([noExt]);
        await t.sleep(600);
        out.push({ name: 'a DICOM file with no extension opens in the DICOM viewer with its data table', ok: api.view === 'dicom' && /Patient's Name/.test(api.box.textContent) });
        // the extra kinds from tools/_uv-formats.js, each from a small sample file
        const FMTS = {
          'book.epub': ['ebook', 'iframe', /Test Book/], 'book.fb2': ['fb2', 'iframe'], 'd.doc': ['olddoc', 'iframe', /words/], 'd.odt': ['odtext', 'iframe'], 'd.rtf': ['rtf', 'iframe'],
          'p.odp': ['odslides', 'iframe', /slides?/], 't.cbz': ['comic', '.uv-comic img'], 't.mobi': ['mobi', 'iframe'], 't.ipynb': ['notebook', 'iframe', /cells/],
          't.eml': ['email', '.uv-mail-head'], 't.msg': ['email', '.uv-mail-head'], 't.mbox': ['mbox', '.uv-table tbody tr', /2 messages/], 't.vcf': ['contacts', '.uv-doc-cards .c'],
          't.ics': ['calendar', '.uv-table tbody tr'], 't.srt': ['subtitles', '.uv-table tbody tr'], 't.vtt': ['subtitles', '.uv-table tbody tr'], 't.ass': ['subtitles', '.uv-table tbody tr'],
          't.gpx': ['geo', 'canvas.uv-geo', /Length/], 't.kml': ['geo', 'canvas.uv-geo'], 't.kmz': ['geo', 'canvas.uv-geo'], 't.geojson': ['geo', 'canvas.uv-geo'],
          't.sqlite': ['sqlite', '.uv-table tbody tr', /1,500 rows/], 't.torrent': ['torrent', '.uv-kv', /Info hash/], 't.plist': ['plist', '.uv-pre span'], 't.har': ['har', '.uv-table tbody tr'],
          't.diff': ['diff', '.uv-pre span.add'], 't.rar': ['rarlist', '.uv-table tbody tr', /RAR 5/],
          't.stl': ['model', 'canvas.uv-canvas', /triangles/], 't.obj': ['model', 'canvas.uv-canvas'], 't.ply': ['model', 'canvas.uv-canvas'], 't.off': ['model', 'canvas.uv-canvas'],
          't.glb': ['model', 'canvas.uv-canvas'], 't.3mf': ['model', 'canvas.uv-canvas'],
          't.psd': ['psd', '.uv-embed[data-tool="image-viewer"] canvas', /Photoshop/], 't.nef': ['raw', '.uv-embed[data-tool="image-viewer"] canvas', /preview picture/], 't.tga': ['tga', '.uv-embed[data-tool="image-viewer"] canvas'],
          't.qoi': ['qoi', '.uv-embed[data-tool="image-viewer"] canvas'], 't.ppm': ['pnm', '.uv-embed[data-tool="image-viewer"] canvas'],
        };
        const bad = [], wrong = [];
        for (const [n, [want, sel, re]] of Object.entries(FMTS)) {
          let f; try { const r = await fetch('tests/samples/formats/' + n); if (!r.ok) throw new Error(r.status); f = F([await r.blob()], n); } catch (e) { bad.push(n + ' (sample missing)'); continue; }
          const c2 = await classify(K, f); if (c2.view !== want) { wrong.push(n + ' → ' + c2.view); continue; }
          await api.load([f]); await t.sleep(want === 'model' || VIEWS[want].decode ? 500 : 150);
          const txt = api.box.textContent;
          if (/Try "Show as"/.test(txt) || !api.box.querySelector(sel) || (re && !re.test(txt))) bad.push(n + ': ' + txt.replace(/\s+/g, ' ').slice(0, 120));
        }
        out.push({ name: Object.keys(FMTS).length + ' more kinds are recognised (ebooks, emails, maps, 3D models, databases …)', ok: !wrong.length, info: wrong.join('; ') });
        out.push({ name: 'each of them opens in its own view', ok: !bad.length, info: bad.join(' | ') });
      } finally { root.remove(); }
      return out;
    },
  });
})(window.PW);
