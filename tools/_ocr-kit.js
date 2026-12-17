/* OCR kit: reads the text in pictures and scanned PDFs on this device, with Tesseract (tesseract.js).
 * Used by Image to Text (image-to-text) and OCR PDF (pdf-ocr). Nothing is uploaded: the engine, its
 * WebAssembly core and the language files all come from vendor/tesseract/ and are kept for offline use.
 *
 * PW.ocrKit.recognize(blob, { langs, psm, rotate, dpi, textOnly }) -> { text, paras, words, lines, conf, pdf }
 * PW.ocrKit.mount(root, preset) builds the tool page. preset = { id, title, hint, output: 'text' | 'pdf' }
 *
 * English is stored with the site's offline copy. Other languages are fetched the first time they are
 * picked and then kept (see scripts/build-sw.mjs, ON_DEMAND), so the offline copy stays small. */
(function (PW) {
  'use strict';
  if (PW.ocrKit) return;
  const h = PW.h;

  const LANGS = [['eng', 'English'], ['spa', 'Spanish'], ['fra', 'French'], ['deu', 'German'], ['por', 'Portuguese'], ['ita', 'Italian'], ['hin', 'Hindi']];
  const LANG_MB = { eng: 2.9, spa: 2.0, fra: 0.7, deu: 1.3, por: 1.4, ita: 1.6, hin: 1.4 };
  const LAYOUTS = [['3', 'Automatic (columns and blocks)'], ['4', 'One column'], ['6', 'One block of text'], ['11', 'Scattered text (receipts, signs)'], ['7', 'A single line']];
  const langName = (c) => (LANGS.find((l) => l[0] === c) || [c, c])[1];
  const abs = (p) => new URL(p, document.baseURI).href;

  /* ------------------------------------------------------------------ *
   * Engine
   * ------------------------------------------------------------------ */

  // The smallest WebAssembly module that uses SIMD: devices that accept it get the faster core.
  const SIMD_TEST = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
  const simd = () => { try { return typeof WebAssembly === 'object' && WebAssembly.validate(SIMD_TEST); } catch (e) { return false; } };
  const coreFile = () => 'vendor/tesseract/' + (simd() ? 'tesseract-core-simd-lstm.js' : 'tesseract-core-lstm.js');

  let workerP = null, workerKey = '', listener = null, queue = Promise.resolve();
  const engine = () => PW.loadScript('vendor/tesseract/tesseract.min.js').then(() => window.Tesseract);

  /** One worker, kept for the languages in use. Picking other languages starts a new one. */
  function worker(langs) {
    const key = langs.join('+');
    if (workerP && workerKey === key) return workerP;
    if (workerP) { const old = workerP; old.then((w) => w.terminate()).catch(() => {}); }
    workerKey = key;
    workerP = engine().then((T) => T.createWorker(langs, 1, {
      workerPath: abs('vendor/tesseract/worker.min.js'),
      corePath: abs(coreFile()),
      langPath: abs('vendor/tesseract/lang'),
      workerBlobURL: false, // a real script from this site, so the offline copy serves it
      cacheMethod: 'none', // the site's offline copy already keeps the language files
      gzip: true,
      logger: (m) => { if (listener) listener(m); },
    }));
    workerP.catch(() => { workerP = null; workerKey = ''; });
    return workerP;
  }

  /** Words, lines and paragraphs from Tesseract's block tree, with boxes in the picture's pixels. */
  function structure(blocks, scale) {
    const words = [], lines = [], paras = [];
    const box = (b) => ({ x: b.x0 / scale, y: b.y0 / scale, w: (b.x1 - b.x0) / scale, h: (b.y1 - b.y0) / scale });
    for (const bl of blocks || []) {
      for (const p of bl.paragraphs || []) {
        const pl = [];
        for (const l of p.lines || []) {
          const t = (l.text || '').replace(/\s+$/, '');
          if (!t.trim()) continue;
          pl.push(t.trim());
          lines.push({ text: t.trim(), box: box(l.bbox) });
          for (const w of l.words || []) if ((w.text || '').trim()) words.push({ text: w.text, conf: Math.round(w.confidence), box: box(w.bbox) });
        }
        if (pl.length) paras.push(pl);
      }
    }
    return { words, lines, paras };
  }

  /** Join the lines of each paragraph so the text flows when pasted; mend words broken over two lines. */
  function flow(paras) {
    return paras.map((pl) => pl.reduce((acc, l) => {
      if (!acc) return l;
      if (/[\p{L}]-$/u.test(acc) && /^\p{Ll}/u.test(l)) return acc.slice(0, -1) + l;
      return acc + ' ' + l;
    }, '')).join('\n\n');
  }

  /**
   * Read one picture. input: Blob (PNG or JPEG) of the picture to read.
   * o: { langs, psm, rotate (straighten tilted scans), dpi (for the PDF page size), pdf: 'full' | 'text' | false,
   *      scale (how much the picture was enlarged before reading), onProgress(0..1) }
   * Calls are queued, so pages are read one after another on the one worker.
   */
  function recognize(input, o) {
    const run = async () => {
      const w = await worker(o.langs && o.langs.length ? o.langs : ['eng']);
      await w.setParameters({ tessedit_pageseg_mode: String(o.psm || 3), user_defined_dpi: String(Math.round(o.dpi || 300)), preserve_interword_spaces: '1' });
      listener = (m) => { if (o.onProgress && m.status === 'recognizing text') o.onProgress(m.progress || 0); };
      try {
        const out = { text: true, blocks: true };
        if (o.pdf) out.pdf = true;
        const { data } = await w.recognize(input, { rotateAuto: !!o.rotate, pdfTitle: o.title || 'PocketNimbus OCR', pdfTextOnly: o.pdf === 'text' }, out);
        const s = structure(data.blocks, o.scale || 1);
        return {
          text: (data.text || '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(),
          flow: flow(s.paras), words: s.words, lines: s.lines, conf: Math.round(data.confidence || 0),
          pdf: data.pdf ? new Uint8Array(data.pdf) : null,
          rotated: data.rotateRadians ? Math.round((data.rotateRadians * 180) / Math.PI) : 0,
        };
      } finally { listener = null; }
    };
    const p = queue.then(run, run);
    queue = p.catch(() => {});
    return p;
  }

  /** Is this language file in the offline copy yet? (English always is, once the site is stored.) */
  async function langReady(code) {
    try {
      if (!window.caches) return false;
      return !!(await caches.match(abs('vendor/tesseract/lang/' + code + '.traineddata.gz'), { ignoreSearch: true }));
    } catch (e) { return false; }
  }

  /* ------------------------------------------------------------------ *
   * Preparing pictures
   * ------------------------------------------------------------------ */

  /** Tesseract reads best when letters are 20 to 40 pixels tall, so small pictures are enlarged first. */
  function enlargeFor(w, hgt) {
    const long = Math.max(w, hgt);
    if (long >= 1600) return 1;
    return Math.min(3, Math.max(1, Math.round((2400 / long) * 10) / 10));
  }

  /** Grey, with the darkest and lightest 1% stretched to black and white: helps faint or yellowed scans. */
  function cleanUp(canvas) {
    const c = PW.cloneCanvas(canvas), x = PW.ctx2d(c, true), img = x.getImageData(0, 0, c.width, c.height), d = img.data;
    const hist = new Uint32Array(256), n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) { const g = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 | 0; d[i] = g; hist[g]++; }
    let lo = 0, hi = 255, acc = 0;
    for (; lo < 255; lo++) { acc += hist[lo]; if (acc > n * 0.01) break; }
    acc = 0; for (; hi > 0; hi--) { acc += hist[hi]; if (acc > n * 0.01) break; }
    const span = Math.max(1, hi - lo);
    for (let i = 0; i < d.length; i += 4) { const v = PW.clamp(Math.round(((d[i] - lo) * 255) / span), 0, 255); d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
    x.putImageData(img, 0, 0);
    return c;
  }

  /** The picture to hand to Tesseract: enlarged when small, cleaned up if asked, on white. */
  async function prepare(canvas, o, jpeg) {
    const s = enlargeFor(canvas.width, canvas.height);
    let c = s === 1 ? canvas : PW.cloneCanvas(canvas, Math.round(canvas.width * s), Math.round(canvas.height * s));
    if (o.clean) c = cleanUp(c);
    const blob = await PW.encode(c, jpeg ? 'jpeg' : 'png', { quality: 0.9, background: '#ffffff' });
    return { blob, scale: s, width: c.width, height: c.height };
  }

  /* ------------------------------------------------------------------ *
   * Searchable PDF
   * ------------------------------------------------------------------ */

  /**
   * pages: [{ result: { pdf }, src: { kind: 'image' } | { kind: 'pdf', doc (pdf-lib document or null), index } }]
   * Pages from a PDF keep the original page, with the found text laid over it as invisible text.
   * Pictures (and pages of locked PDFs) become a page with the picture and the invisible text.
   */
  async function buildPdf(pages, title) {
    const L = await PW.lib('pdflib');
    const out = await L.PDFDocument.create();
    const keep = (pg) => pg.result && pg.result.pdf && pg.src.kind === 'pdf' && pg.src.doc && pg.result.textOnly;
    // copy each PDF's pages in one go, so pictures and fonts its pages share are stored once
    const copied = new Map();
    for (const doc of new Set(pages.filter(keep).map((pg) => pg.src.doc))) {
      const list = pages.filter((pg) => keep(pg) && pg.src.doc === doc).map((pg) => pg.src.index);
      const got = await out.copyPages(doc, list);
      list.forEach((ix, i) => copied.set(doc, (copied.get(doc) || new Map()).set(ix, got[i])));
    }
    for (const pg of pages) {
      const r = pg.result;
      if (!r || !r.pdf) continue;
      const piece = await L.PDFDocument.load(r.pdf);
      if (keep(pg)) {
        const page = copied.get(pg.src.doc).get(pg.src.index);
        out.addPage(page);
        const emb = await out.embedPage(piece.getPage(0));
        const b = page.getCropBox ? page.getCropBox() : page.getMediaBox();
        const rot = ((Math.round((page.getRotation().angle || 0) / 90) * 90) % 360 + 360) % 360;
        const side = rot % 180 !== 0, vw = side ? b.height : b.width, vh = side ? b.width : b.height;
        // place the text page as the page is shown: undo the page's own rotation
        const at = { 0: [b.x, b.y], 90: [b.x + b.width, b.y], 180: [b.x + b.width, b.y + b.height], 270: [b.x, b.y + b.height] }[rot];
        page.drawPage(emb, { x: at[0], y: at[1], width: vw, height: vh, rotate: L.degrees(rot) });
      } else {
        const [page] = await out.copyPages(piece, [0]);
        out.addPage(page);
      }
    }
    out.setTitle(title || 'Searchable PDF');
    out.setProducer('PocketNimbus OCR (Tesseract, pdf-lib)');
    return new Blob([await out.save({ useObjectStreams: true, addDefaultPage: false })], { type: 'application/pdf' });
  }

  /* ------------------------------------------------------------------ *
   * Sample
   * ------------------------------------------------------------------ */

  /** A photographed note: a few lines of text on slightly warm paper. */
  function sampleCanvas() {
    const c = PW.createCanvas(1400, 900), x = PW.ctx2d(c);
    x.fillStyle = '#fbf8f1'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#1d1a16';
    x.font = 'bold 64px Georgia, "Times New Roman", serif'; x.fillText('Meeting notes', 90, 130);
    x.font = '40px Georgia, "Times New Roman", serif';
    ['Pick up the printed flyers on Friday.', 'Book the hall for 12 people at 6:30 pm.', 'Budget so far: $480, with $120 left.', 'Send the photos to Maya by Monday.']
      .forEach((l, i) => x.fillText(l, 90, 260 + i * 120));
    x.font = 'italic 34px Georgia, serif'; x.fillStyle = '#5b544a'; x.fillText('Typed here, read on this device.', 90, 820);
    return c;
  }

  async function samplePdf() {
    const L = await PW.lib('pdflib');
    const doc = await L.PDFDocument.create();
    const jpg = await doc.embedJpg(new Uint8Array(await (await PW.encode(sampleCanvas(), 'jpeg', { quality: 0.85 })).arrayBuffer()));
    const page = doc.addPage([700, 450]);
    page.drawImage(jpg, { x: 0, y: 0, width: 700, height: 450 });
    return new File([await doc.save()], 'scanned-notes.pdf', { type: 'application/pdf' });
  }

  /* ------------------------------------------------------------------ *
   * Styles
   * ------------------------------------------------------------------ */

  PW.addStyle('ocr-kit', `
    .ocr-text { width: 100%; min-height: 300px; resize: vertical; font: 15px/1.55 ui-sans-serif, system-ui, sans-serif; padding: 12px 14px; border-radius: 10px; border: 1px solid var(--line); background: var(--card, #fff); color: inherit; box-sizing: border-box; }
    .ocr-stats { display: flex; gap: 14px; flex-wrap: wrap; font-size: 13px; color: var(--muted); margin: 8px 0 0; }
    .ocr-stats b { color: var(--ink); font-weight: 600; }
    .ocr-pages { display: flex; gap: 10px; overflow-x: auto; padding: 4px 2px 10px; }
    .ocr-page { flex: 0 0 auto; width: 104px; border: 1px solid var(--line); border-radius: 10px; background: var(--card, #fff); padding: 6px; cursor: pointer; text-align: left; font: inherit; color: inherit; }
    .ocr-page.on { border-color: var(--accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 30%, transparent); }
    .ocr-page canvas { display: block; width: 100%; height: 72px; object-fit: contain; background: var(--paper-2); border-radius: 6px; }
    .ocr-page span { display: block; font-size: 11.5px; margin-top: 5px; line-height: 1.3; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ocr-page span b { color: var(--ink); font-weight: 600; }
    .ocr-page .st-done { color: var(--good, #2f7a5b); }
    .ocr-page .st-low { color: var(--warn, #b26a00); }
    .ocr-page .st-err { color: var(--bad, #b3261e); }
    .ocr-legend { display: flex; gap: 12px; flex-wrap: wrap; font-size: 12.5px; color: var(--muted); margin-top: 6px; }
    .ocr-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 5px; vertical-align: -1px; }
    .ocr-pass { margin: 0 0 10px; padding: 10px 12px; border-radius: 10px; background: var(--paper-2); font-size: 14px; }
    .ocr-pass div { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 6px; }
    .ocr-pass input { max-width: 240px; }
  `);

  const DEFAULTS = { lang: 'eng', lang2: '', psm: '3', textAs: 'paragraphs', markers: true, rotate: true, clean: false, dpi: 300, range: '', boxes: true };
  const COLORS = { good: 'rgba(47,122,91,.28)', mid: 'rgba(214,150,20,.32)', low: 'rgba(200,50,40,.32)' };

  /* ------------------------------------------------------------------ *
   * The tool page
   * ------------------------------------------------------------------ */

  function mount(root, preset) {
    const K = PW.pdfKit;
    const storeKey = 'opts:' + preset.id;
    const o = Object.assign({}, DEFAULTS, PW.store.get(storeKey, {}));
    const save = PW.debounce(() => PW.store.set(storeKey, o), 300);
    const pages = [], docs = [];
    let sel = 0, gen = 0, running = false, stopAsked = false;
    let textArea, stats, pageRow, legend, progress, info, txtBtn, pdfBtn, copyBtn, stopBtn, passBox, panel, langNote;
    const api = { pages, password: null };

    const sh = PW.shell(root, {
      multiple: true, mode: 'file', icon: preset.icon || 'scan-text',
      accept: 'image/*,.heic,.heif,.tif,.tiff,.pdf,application/pdf',
      title: preset.title, hint: preset.hint,
      resetLabel: 'files',
      sampleLabel: 'or try a sample', onSample: () => sh.load(null, true),
      onReady: build,
      async onLoad(files) { await added(files); },
      onReset() { gen++; stopAsked = true; pages.length = 0; docs.forEach((d) => { try { d.view && d.view.destroy(); } catch (e) { /* gone */ } }); docs.length = 0; sel = 0; },
    });
    api.sh = sh;
    const baseLoad = sh.load;
    sh.load = async (files, sample) => {
      const list = files ? Array.from(files) : [];
      if (sample) {
        try {
          if (preset.output === 'pdf') list.push(await samplePdf());
          else list.push(new File([await PW.encode(sampleCanvas(), 'png')], 'meeting-notes.png', { type: 'image/png' }));
        } catch (err) { PW.toast(err.message || String(err), 'error'); }
      }
      if (list.length) await baseLoad(list, null);
    };

    function build(s) {
      textArea = h('textarea', { class: 'ocr-text', spellcheck: false, 'aria-label': 'Text found', placeholder: 'The text shows here as each page is read. You can edit it before you copy or save it.' });
      stats = h('div', { class: 'ocr-stats' });
      pageRow = h('div', { class: 'ocr-pages' });
      passBox = h('div', { class: 'ocr-pass', hidden: true });
      legend = h('div', { class: 'ocr-legend' },
        h('span', null, h('i', { style: 'background:' + COLORS.good }), 'Sure'),
        h('span', null, h('i', { style: 'background:' + COLORS.mid }), 'Fairly sure'),
        h('span', null, h('i', { style: 'background:' + COLORS.low }), 'Check these words'));
      s.main.appendChild(h('div', { class: 'out-card' }, h('h3', null, 'Pages'), passBox, pageRow, legend));
      s.main.appendChild(h('div', { class: 'out-card' }, h('h3', null, 'Text found'), textArea, stats));
      textArea.addEventListener('input', () => paintStats());

      langNote = h('p', { class: 'panel-note' });
      panel = PW.ui.panel([
        { type: 'section', label: 'Language' },
        { type: 'select', key: 'lang', label: 'Text is in', options: LANGS },
        { type: 'select', key: 'lang2', label: 'Also in (optional)', options: () => [['', 'No other language']].concat(LANGS.filter((l) => l[0] !== o.lang)) },
        { type: 'custom', render: () => langNote, sync: () => paintLang() },
        { type: 'section', label: 'Page layout' },
        { type: 'select', key: 'psm', label: 'Layout', options: LAYOUTS },
        { type: 'toggle', key: 'rotate', label: 'Straighten tilted scans' },
        { type: 'toggle', key: 'clean', label: 'Clean up faint or yellowed scans' },
        { type: 'section', label: 'PDF pages' },
        { type: 'text', key: 'range', label: 'Pages to read', placeholder: 'All pages, or for example 1-3, 5' },
        { type: 'seg', key: 'dpi', label: 'Reading detail', options: [[200, 'Fast'], [300, 'Standard'], [400, 'Small print']] },
        { type: 'section', label: 'Text' },
        { type: 'seg', key: 'textAs', label: 'Text as', options: [['paragraphs', 'Paragraphs'], ['lines', 'Lines as on the page']] },
        { type: 'toggle', key: 'markers', label: 'Show where each page starts' },
        { type: 'toggle', key: 'boxes', label: 'Mark the words found on the picture' },
      ], o, (key) => {
        save();
        if (key === 'lang' && o.lang2 === o.lang) o.lang2 = '';
        if (key === 'textAs' || key === 'markers') { paintText(); return; }
        if (key === 'boxes') { show(sel); return; }
        if (key === 'range') { scheduleRange(); return; }
        restart();
      });
      s.panelBody.appendChild(panel);
      paintLang();

      info = h('div', { class: 'pk-result' });
      progress = PW.ui.progress();
      const btn = (label, icon, primary, fn) => { const b = h('button', { type: 'button', class: 'btn btn-block ' + (primary ? 'btn-primary btn-download' : 'btn-soft') }, PW.icon(icon, primary ? 18 : 17), h('span', null, label)); b.addEventListener('click', fn); return b; };
      txtBtn = btn('Download .txt', 'download', preset.output !== 'pdf', () => downloadTxt());
      pdfBtn = btn('Download searchable PDF', 'file-text', preset.output === 'pdf', () => downloadPdf());
      copyBtn = btn('Copy text', 'copy', false, async () => { await PW.copyText(textArea.value); PW.toast('Text copied.'); });
      stopBtn = btn('Stop reading', 'square', false, () => { stopAsked = true; stopBtn.disabled = true; });
      stopBtn.hidden = true;
      const first = preset.output === 'pdf' ? [pdfBtn, txtBtn] : [txtBtn, pdfBtn];
      s.footer.appendChild(h('div', { class: 'export' }, h('div', { class: 'export-head' }, h('span', null, 'Export')), info,
        h('div', { class: 'pk-actions' }, first[0], copyBtn, first[1], stopBtn), progress));
      paintButtons();
    }

    async function paintLang() {
      if (!langNote) return;
      const codes = langs();
      const parts = [];
      for (const c of codes) {
        if (c === 'eng') continue;
        const ready = await langReady(c);
        parts.push(langName(c) + (ready ? ' is stored for offline use.' : ' downloads once (' + LANG_MB[c].toFixed(1) + ' MB), then works offline.'));
      }
      langNote.textContent = (parts.length ? parts.join(' ') + ' ' : '') + 'Reading two languages at once is slower; pick a second one only when the text mixes them.';
    }

    const langs = () => [o.lang].concat(o.lang2 && o.lang2 !== o.lang ? [o.lang2] : []);
    const keyOf = () => JSON.stringify([langs(), o.psm, o.rotate, o.clean, o.dpi]);

    /* ---------- opening files ---------- */

    function askPassword(name, wrong) {
      if (api.password != null) { const p = api.password; api.password = null; if (!wrong) return Promise.resolve(p); }
      return new Promise((resolve) => {
        const inp = h('input', { type: 'password', class: 'input', autocomplete: 'off', 'aria-label': 'Password' });
        const ok = h('button', { type: 'button', class: 'btn btn-primary btn-sm' }, 'Open');
        const no = h('button', { type: 'button', class: 'btn btn-ghost btn-sm' }, 'Skip this PDF');
        const done = (v) => { passBox.hidden = true; PW.clear(passBox); resolve(v); };
        ok.addEventListener('click', () => done(inp.value));
        no.addEventListener('click', () => done(null));
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(inp.value); });
        PW.clear(passBox).append(h('span', null, wrong ? 'That password did not work for ' + name + '. Try again.' : name + ' is locked. Type its password to read it. It stays on this device.'), h('div', null, inp, ok, no));
        passBox.hidden = false; inp.focus();
      });
    }

    async function added(files) {
      const my = gen;
      for (const f of files) {
        try {
          const head = new Uint8Array(await f.slice(0, 1024).arrayBuffer());
          if (K.isPdf(head)) await addPdf(f, my);
          else await addImage(f);
        } catch (err) { PW.toast((f.name || 'File') + ': ' + ((err && err.message) || err), 'error'); }
        if (my !== gen) return;
      }
      if (!pages.length) { if (sh.ws) sh.ws.reset.click(); return; }
      paintPages(); show(Math.min(sel, pages.length - 1));
      run();
    }

    async function addImage(f) {
      let list;
      const head = new Uint8Array(await f.slice(0, 64).arrayBuffer());
      if (/\.hei[cf]$/i.test(f.name || '') || /heic|heif/.test(f.type || '') || (PW.heic && PW.heic.isHeic(head))) {
        if (!PW.heic) await PW.loadScript('tools/_heic.js');
        const d = await PW.heic.decode(new Uint8Array(await f.arrayBuffer()));
        const im = d.images[d.primary];
        list = [{ canvas: im.canvas, width: im.width, height: im.height, name: f.name }];
      } else {
        list = (await PW.readImages(f, { maxPixels: 60e6 })).map((s) => ({ canvas: s.canvas, width: s.width, height: s.height, name: s.name }));
      }
      const base = PW.baseName(f.name || 'image');
      list.forEach((s, i) => pages.push({
        id: pages.length, kind: 'image', file: f, base, label: list.length > 1 ? base + ' · page ' + (i + 1) : (f.name || 'image'),
        canvas: s.canvas, width: s.width, height: s.height, src: { kind: 'image' }, results: {},
      }));
    }

    async function addPdf(f, my) {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const name = f.name || 'document.pdf';
      const view = await K.openView(bytes.slice(), (wrong) => askPassword(name, wrong));
      if (!view) throw new Error('was skipped.');
      if (my !== gen) { view.destroy(); return; }
      let doc = null;
      try { doc = await K.load(bytes); } catch (err) { doc = null; } // locked: pages become pictures with text
      const d = { view, doc, name, base: PW.baseName(name), count: view.numPages };
      docs.push(d);
      for (let n = 1; n <= view.numPages; n++) {
        const vp = (await view.getPage(n)).getViewport({ scale: 1 });
        pages.push({ id: pages.length, kind: 'pdf', file: f, base: d.base, label: d.base + ' · page ' + n, n, doc: d, width: vp.width, height: vp.height, src: { kind: 'pdf', doc, index: n - 1 }, results: {} });
      }
    }

    /** The pages that are read: every picture, and the PDF pages in the range. */
    let rangeSet = null;
    async function computeRange() {
      rangeSet = null;
      const t = String(o.range || '').trim();
      if (!t) return;
      const most = Math.max(0, ...docs.map((d) => d.count));
      const r = await K.parseRange(t, most);
      if (r.empty) return;
      rangeSet = new Set(r.pages);
      if (r.bad.length) PW.toast('Pages to read: skipped ' + r.bad.join(', ') + '. The longest PDF here has ' + K.plural(most, 'page') + '.');
    }
    const inRange = (p) => p.kind !== 'pdf' || !rangeSet || rangeSet.has(p.n);
    const scheduleRange = PW.debounce(async () => { await computeRange(); paintPages(); paintText(); run(); }, 500);

    /** Full-size canvas of a page (PDF pages are drawn at the reading detail). */
    async function pageCanvas(p) {
      if (p.kind === 'image') return p.canvas;
      const kit = await K.view(), page = await p.doc.view.getPage(p.n);
      return kit.renderPage(page, { scale: o.dpi / 72, background: '#ffffff' });
    }

    /* ---------- reading ---------- */

    function restart() { gen++; stopAsked = true; pages.forEach((p) => { p.error = null; }); paintPages(); paintText(); setTimeout(() => run(), 0); }

    async function run() {
      if (running) { stopAsked = true; setTimeout(run, 120); return; }
      running = true; stopAsked = false;
      const my = gen, key = keyOf();
      const todo = pages.filter((p) => inRange(p) && !p.results[key]);
      if (todo.length) { stopBtn.hidden = false; stopBtn.disabled = false; }
      try {
        for (let i = 0; i < todo.length; i++) {
          if (stopAsked || my !== gen) break;
          const p = todo[i];
          p.busy = 0; paintPages();
          const lead = 'Reading ' + (i + 1) + ' of ' + todo.length;
          progress.set(i / todo.length, lead + '…');
          try {
            const canvas = await pageCanvas(p);
            const pdfMode = p.kind === 'pdf' && p.src.doc ? 'text' : 'full';
            const prep = await prepare(canvas, o, pdfMode === 'full');
            // page size in the PDF: PDF pages keep theirs; pictures get about 11 inches on the long side
            const dpi = p.kind === 'pdf' ? o.dpi * prep.scale : Math.max(72, Math.max(canvas.width, canvas.height) / 11) * prep.scale;
            const r = await recognize(prep.blob, {
              langs: langs(), psm: o.psm, rotate: o.rotate, dpi, pdf: pdfMode, scale: prep.scale, title: p.base,
              onProgress: (v) => { p.busy = v; progress.set((i + v) / todo.length, lead + ' · ' + Math.round(v * 100) + '%'); paintBusy(p); },
            });
            r.textOnly = pdfMode === 'text';
            r.view = { w: canvas.width, h: canvas.height };
            if (my !== gen) break;
            p.results[key] = r; p.error = null;
            if (p.kind === 'pdf') p.preview = PW.cloneCanvas(canvas, ...Object.values(PW.fit(canvas.width, canvas.height, 1800, 1800)).slice(0, 2));
          } catch (err) {
            p.error = (err && err.message) || String(err);
            if (/fetch|network|load/i.test(p.error)) p.error = 'The reading engine or a language file could not load. Connect once to store it, then it works offline.';
          }
          p.busy = null;
          paintPages(); paintText();
          if (pages[sel] === p) show(sel);
        }
      } finally {
        running = false;
        stopBtn.hidden = true;
        progress.set(1, stopAsked && my === gen ? 'Stopped' : 'Done'); progress.done();
        paintButtons();
      }
    }

    /* ---------- painting ---------- */

    function paintBusy(p) {
      const el = pageRow && pageRow.children[pages.indexOf(p)];
      if (el && el.lastChild) el.lastChild.textContent = 'Reading ' + Math.round((p.busy || 0) * 100) + '%';
    }

    function statusOf(p) {
      const r = p.results[keyOf()];
      if (!inRange(p)) return h('span', null, 'Not in range');
      if (p.busy != null) return h('span', null, 'Reading ' + Math.round(p.busy * 100) + '%');
      if (p.error) return h('span', { class: 'st-err' }, 'Could not read');
      if (!r) return h('span', null, 'Waiting');
      if (!r.words.length) return h('span', { class: 'st-low' }, 'No text found');
      return h('span', { class: r.conf >= 80 ? 'st-done' : 'st-low' }, r.conf + '% sure');
    }

    function paintPages() {
      if (!pageRow) return;
      PW.clear(pageRow);
      pages.forEach((p, i) => {
        if (!p.thumb) {
          if (p.kind === 'image') p.thumb = PW.cloneCanvas(p.canvas, ...Object.values(PW.fit(p.width, p.height, 200, 140)).slice(0, 2));
          else { p.thumb = PW.createCanvas(10, 14); K.thumb(p.doc.view, p.n, 200).then((c) => { p.thumb = c; paintPages(); }).catch(() => {}); }
        }
        const b = h('button', { type: 'button', class: 'ocr-page' + (i === sel ? ' on' : ''), title: p.label }, p.thumb, h('span', null, h('b', null, p.label)), statusOf(p));
        b.addEventListener('click', () => show(i));
        pageRow.appendChild(b);
      });
    }

    async function show(i) {
      sel = PW.clamp(i, 0, pages.length - 1);
      [...(pageRow ? pageRow.children : [])].forEach((el, k) => el.classList.toggle('on', k === sel));
      const p = pages[sel]; if (!p || !sh.stage) return;
      let base = p.kind === 'image' ? p.canvas : p.preview;
      if (!base && p.kind === 'pdf') { try { base = await K.thumb(p.doc.view, p.n, 1400); } catch (e) { return; } if (pages[sel] !== p) return; }
      const r = p.results[keyOf()];
      const view = PW.cloneCanvas(base, ...Object.values(PW.fit(base.width, base.height, 1800, 1800)).slice(0, 2));
      if (r && o.boxes) {
        const x = PW.ctx2d(view), sx = view.width / r.view.w, sy = view.height / r.view.h;
        for (const w of r.words) {
          x.fillStyle = w.conf >= 80 ? COLORS.good : w.conf >= 60 ? COLORS.mid : COLORS.low;
          x.fillRect(w.box.x * sx, w.box.y * sy, w.box.w * sx, w.box.h * sy);
        }
      }
      sh.stage.show(view);
      sh.stage.caption(p.label + (r ? ' · ' + r.words.length + ' words · ' + r.conf + '% sure' + (r.rotated ? ' · straightened ' + r.rotated + '°' : '') : ''));
      legend.hidden = !(r && o.boxes && r.words.length);
    }

    /** All the text, page by page, as one string. */
    function fullText() {
      const key = keyOf(), done = pages.filter((p) => inRange(p) && p.results[key]);
      const many = done.length > 1;
      return done.map((p) => {
        const r = p.results[key], t = o.textAs === 'lines' ? r.text : r.flow;
        return (o.markers && many ? '--- ' + p.label + ' ---\n' : '') + (t || '');
      }).join('\n\n').trim();
    }

    function paintText() {
      if (!textArea) return;
      textArea.value = fullText();
      paintStats(); paintButtons();
    }

    function paintStats() {
      const key = keyOf(), done = pages.filter((p) => inRange(p) && p.results[key]);
      const t = textArea.value, words = (t.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;
      const conf = done.length ? Math.round(done.reduce((s, p) => s + p.results[key].conf, 0) / done.length) : 0;
      const empty = done.filter((p) => !p.results[key].words.length).length;
      PW.clear(stats).append(
        h('span', null, h('b', null, words.toLocaleString()), ' words'),
        h('span', null, h('b', null, t.replace(/\s/g, '').length.toLocaleString()), ' characters'),
        h('span', null, h('b', null, done.length + ' of ' + pages.filter(inRange).length), ' pages read'),
        done.length ? h('span', null, h('b', null, conf + '%'), ' sure on average') : null,
        empty ? h('span', null, h('b', null, empty), ' with no text found') : null);
    }

    function paintButtons() {
      if (!txtBtn) return;
      const key = keyOf(), done = pages.filter((p) => inRange(p) && p.results[key]);
      txtBtn.disabled = copyBtn.disabled = !textArea.value.trim();
      pdfBtn.disabled = !done.length;
      const wanted = pages.filter(inRange).length;
      info.textContent = !pages.length ? '' : done.length < wanted ? done.length + ' of ' + wanted + ' pages read so far.' : (wanted === 1 ? 'The page is read.' : 'All ' + wanted + ' pages are read.');
    }

    /* ---------- export ---------- */

    const outBase = () => (pages[0] ? pages[0].base : 'text') + (new Set(pages.map((p) => p.file)).size > 1 ? '-and-more' : '');

    function downloadTxt() {
      const t = textArea.value.replace(/\r?\n/g, '\r\n');
      PW.download(new Blob(['\ufeff' + t], { type: 'text/plain;charset=utf-8' }), outBase() + '.txt');
    }

    async function downloadPdf() {
      const key = keyOf(), done = pages.filter((p) => inRange(p) && p.results[key]);
      if (!done.length) return;
      pdfBtn.disabled = true;
      try {
        progress.set(0.5, 'Making the searchable PDF…');
        const blob = await buildPdf(done.map((p) => ({ result: p.results[key], src: p.src })), outBase());
        PW.download(blob, outBase() + '-searchable.pdf');
        progress.set(1, 'Done'); progress.done();
        const wanted = pages.filter(inRange).length;
        if (done.length < wanted) PW.toast('The PDF holds the ' + done.length + ' pages read so far, of ' + wanted + '.');
      } catch (err) { PW.toast('The PDF could not be made: ' + ((err && err.message) || err), 'error'); }
      pdfBtn.disabled = false;
    }

    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    /** For the self-test: resolves once every page in range has been read (or failed). */
    api.idle = async () => {
      await computeRange();
      for (;;) {
        await wait(150);
        if (running) continue;
        if (!pages.some((p) => inRange(p) && !p.results[keyOf()] && !p.error)) return;
        run();
      }
    };
    api.text = () => textArea.value;
    api.options = o;
    api.change = (k, v) => { o[k] = v; if (panel) panel.refresh(); if (k === 'textAs' || k === 'markers') paintText(); else if (k === 'range') { return computeRange().then(() => { paintPages(); paintText(); return run(); }); } else restart(); };
    api.makePdf = async () => { const key = keyOf(); return buildPdf(pages.filter((p) => inRange(p) && p.results[key]).map((p) => ({ result: p.results[key], src: p.src })), outBase()); };
    api.downloadTxt = downloadTxt;
    return { load: (files, sample) => sh.load(files, sample), api };
  }

  /* ------------------------------------------------------------------ *
   * Self-test (run by tests/tool-check.html in a real browser)
   * ------------------------------------------------------------------ */

  async function selfTest(t, preset) {
    const PW2 = t.PW, out = [];
    const add = (name, ok, info) => out.push({ name, ok: !!ok, info: info == null ? '' : String(info) });
    const L = await PW2.lib('pdflib');
    const textOfPdf = async (blob) => {
      const kit = await PW2.pdfKit.view(), v = await kit.openPdf(new Uint8Array(await blob.arrayBuffer()));
      const pages = [];
      for (let n = 1; n <= v.numPages; n++) { const pg = await v.getPage(n); const tc = await pg.getTextContent(); const vp = pg.getViewport({ scale: 1 }); pages.push({ text: tc.items.map((i) => i.str).join(' ').replace(/\s+/g, ' '), w: vp.width, h: vp.height }); }
      v.destroy();
      return pages;
    };
    try {
      const src = await PW2.readImage(t.files['ocr.png']);
      const prep = await prepare(src.canvas, {}, true);
      const r = await recognize(prep.blob, { langs: ['eng'], psm: 3, rotate: true, dpi: Math.max(src.width, src.height) / 11 * prep.scale, pdf: 'full', scale: prep.scale });
      add('reads the English sample, word for word', /PocketNimbus Receipt/.test(r.text) && /\$42\.50/.test(r.text) && /three blue notebooks/.test(r.text) && /Thank you for shopping with us today\./.test(r.text) && r.conf >= 85,
        r.conf + '% · ' + r.text.replace(/\n+/g, ' | ').slice(0, 90));
      const w0 = r.words[0] || { box: {} };
      add('word boxes line up with the picture', w0.text === 'PocketNimbus' && Math.abs(w0.box.x - 80) < 14 && Math.abs(w0.box.y - 70) < 16 && prep.scale > 1, w0.text + ' at ' + Math.round(w0.box.x) + ',' + Math.round(w0.box.y) + ' (enlarged ' + prep.scale + '×)');
      add('joins lines into paragraphs and mends words broken over lines', flow([['Reading text from pic-', 'tures works.', 'Second line'], ['Next paragraph']]) === 'Reading text from pictures works. Second line\n\nNext paragraph' && flow([['Total paid: $42.50 -', 'Thanks']]) === 'Total paid: $42.50 - Thanks');

      const small = PW2.cloneCanvas(src.canvas, Math.round(src.width * 0.45), Math.round(src.height * 0.45));
      const ps = await prepare(small, {}, false);
      const rs = await recognize(ps.blob, { langs: ['eng'], psm: 3, scale: ps.scale });
      add('small pictures are enlarged and still read', ps.scale >= 3 && /Total paid: \$42\.50/.test(rs.text), ps.scale + '× · ' + rs.text.split('\n').filter((l) => /Total/.test(l))[0]);

      const faint = PW2.cloneCanvas(src.canvas), fx = PW2.ctx2d(faint, true), fd = fx.getImageData(0, 0, faint.width, faint.height);
      for (let i = 0; i < fd.data.length; i += 4) { fd.data[i] = 150 + fd.data[i] * 0.4; fd.data[i + 1] = 140 + fd.data[i + 1] * 0.4; fd.data[i + 2] = 100 + fd.data[i + 2] * 0.35; }
      fx.putImageData(fd, 0, 0);
      const cl = cleanUp(faint), cs = t.stats(cl);
      const rc = await recognize((await prepare(faint, { clean: true }, false)).blob, { langs: ['eng'], psm: 3 });
      add('clean-up turns a faint yellowed scan into black on white, and it reads', cs.mean > 200 && /three blue notebooks/.test(rc.text), 'mean ' + cs.mean.toFixed(0) + ' · ' + rc.conf + '%');

      const pdfImg = await buildPdf([{ result: r, src: { kind: 'image' } }], 'test');
      const pi = await textOfPdf(pdfImg);
      add('searchable PDF from a picture: one page you can search', pi.length === 1 && /three blue notebooks/.test(pi[0].text) && Math.abs(Math.max(pi[0].w, pi[0].h) - 792) < 3, pi.length + ' page, ' + Math.round(pi[0].w) + '×' + Math.round(pi[0].h) + ' pt, ' + PW2.formatBytes(pdfImg.size));

      // a scanned PDF: page 1 upright, page 2 stored sideways and turned by the page's own rotation
      const doc = await L.PDFDocument.create();
      const jpg = await doc.embedJpg(new Uint8Array(await (await PW2.encode(src.canvas, 'jpeg', { quality: 0.85 })).arrayBuffer()));
      doc.addPage([620, 410]).drawImage(jpg, { x: 0, y: 0, width: 620, height: 410 });
      const p2 = doc.addPage([410, 620]); p2.setRotation(L.degrees(90));
      p2.drawImage(jpg, { x: 410, y: 0, width: 620, height: 410, rotate: L.degrees(90) });
      const scanBytes = await doc.save();
      const scan = new t.window.File([scanBytes], 'scan-test.pdf', { type: 'application/pdf' });
      const host = t.document.createElement('div'); t.document.body.appendChild(host);
      try {
        const m = mount(host, Object.assign({}, preset));
        await m.load([scan]);
        await m.api.idle();
        const txt = m.api.text();
        add('reads every page of a scanned PDF, including a turned page', m.api.pages.length === 2 && (txt.match(/three blue notebooks/g) || []).length === 2 && /--- scan-test · page 2 ---/.test(txt), (txt.match(/notebooks/g) || []).length + ' of 2 pages · ' + m.api.pages.length + ' pages');
        const made = await m.api.makePdf();
        const pp = await textOfPdf(made);
        add('searchable PDF keeps the original pages and adds text you can search', pp.length === 2 && pp.every((x) => /three blue notebooks/.test(x.text)) && Math.round(pp[0].w) === 620 && Math.round(pp[1].w) === 620 && Math.round(pp[1].h) === 410 && made.size < scanBytes.length + 40000,
          pp.map((x) => Math.round(x.w) + '×' + Math.round(x.h)).join(', ') + ' · ' + PW2.formatBytes(scanBytes.length) + ' → ' + PW2.formatBytes(made.size));
        await m.api.change('range', '2');
        await m.api.idle();
        add('page range reads only the pages asked for', !/--- scan-test · page 1 ---/.test(m.api.text()) && /three blue notebooks/.test(m.api.text()), m.api.text().slice(0, 50).replace(/\n/g, ' | '));
      } finally { host.remove(); }

      // picture page: text as lines, markers, the .txt download
      const host2 = t.document.createElement('div'); t.document.body.appendChild(host2);
      try {
        const m = mount(host2, Object.assign({}, preset));
        await m.load([t.files['ocr.png'], t.files['sample.heic']]);
        await m.api.idle();
        m.api.change('textAs', 'lines');
        const lines = m.api.text();
        add('opens pictures and HEIC photos; text as lines keeps each line', m.api.pages.length === 2 && /--- ocr\.png ---\nPocketNimbus Receipt\n\n?Reading text from pictures works offline\.\n\n?Order 2048: three blue notebooks\n/.test(lines) && !/offline\. Order/.test(lines), lines.slice(0, 80).replace(/\n/g, ' | '));
        const before = t.downloads.length;
        m.api.downloadTxt();
        const dl = t.downloads[before];
        const txt = dl ? await dl.blob.text() : '';
        add('downloads the text as a .txt file', dl && dl.name === 'ocr-and-more.txt' && /Thank you for shopping/.test(txt), dl ? dl.name + ' ' + PW2.formatBytes(dl.blob.size) : 'no download');
      } finally { host2.remove(); }

      // the sample button gives one sample, read once
      const host3 = t.document.createElement('div'); t.document.body.appendChild(host3);
      try {
        const m = mount(host3, Object.assign({}, preset));
        const btn = Array.from(host3.querySelectorAll('button')).find((b) => /try a sample/.test(b.textContent));
        if (btn) btn.click();
        for (let i = 0; i < 200 && !m.api.pages.length; i++) await new Promise((r) => setTimeout(r, 50));
        await new Promise((r) => setTimeout(r, 600));
        await m.api.idle();
        add('the sample button opens one sample and reads it once', !!btn && m.api.pages.length === 1 && (m.api.text().match(/Meeting notes/g) || []).length === 1, (btn ? btn.textContent.trim() : 'no button') + ' · ' + m.api.pages.length + ' page(s)');
      } finally { host3.remove(); }

      // another language: French, fetched the first time and then kept for offline use
      const fr = PW2.createCanvas(1500, 300), x = PW2.ctx2d(fr);
      x.fillStyle = '#fff'; x.fillRect(0, 0, fr.width, fr.height); x.fillStyle = '#111'; x.font = '56px Georgia, serif';
      x.fillText('Le château est très beau en été.', 60, 120); x.fillText('Où est la bibliothèque ?', 60, 220);
      const rf = await recognize((await prepare(fr, {}, false)).blob, { langs: ['fra'], psm: 3 });
      add('reads French with its accents', /château/.test(rf.text) && /très/.test(rf.text) && /bibliothèque/.test(rf.text), rf.conf + '% · ' + rf.text.replace(/\n/g, ' | '));
    } catch (err) {
      add('self-test ran', false, (err && err.stack) || String(err));
    }
    return out;
  }

  PW.ocrKit = { selfTest, LANGS, LAYOUTS, recognize, prepare, enlargeFor, cleanUp, buildPdf, flow, structure, langReady, sampleCanvas, samplePdf, mount, worker };
})(window.PW);
