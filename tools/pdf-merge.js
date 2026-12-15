/* Merge PDFs: joins several PDFs into one, in the order you set (drag, arrows or sort). Each file can give all
 * its pages or just a range, and can be turned. Pictures (JPG, PNG, WebP, GIF, BMP) can be added too: each
 * becomes an A4 page. After saving, the result can go straight on to Compress, Page numbers or Organize. Optional: a bookmark for each file, a blank page after files with an odd page count (for
 * two-sided printing) and a title for the new PDF. Uses tools/_pdf-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_pdf-kit.js';
  const h = PW.h;

  /**
   * entries: [{ bytes, name, pages: [1-based] | null, rotate: 0|90|180|270 }]
   * o: { bookmarks, blankOdd, title }
   */
  async function merge(entries, o, onProgress) {
    const K = PW.pdfKit, L = await K.lib();
    if (!entries.length) throw new Error('Add at least one PDF.');
    const out = await L.PDFDocument.create();
    const marks = [];
    for (let k = 0; k < entries.length; k++) {
      const e = entries[k], src = await K.load(e.bytes), n = src.getPageCount();
      const idx = (e.pages && e.pages.length ? e.pages : Array.from({ length: n }, (_, i) => i + 1)).filter((p) => p >= 1 && p <= n).map((p) => p - 1);
      if (!idx.length) throw new Error(e.name + ': none of the pages you typed are in this file.');
      const copied = await out.copyPages(src, idx);
      const turn = ((+e.rotate || 0) % 360 + 360) % 360;
      copied.forEach((p) => { if (turn) p.setRotation(L.degrees((p.getRotation().angle + turn) % 360)); out.addPage(p); });
      marks.push({ title: String(e.name || 'File ' + (k + 1)).replace(/\.pdf$/i, ''), page: copied[0] });
      if (o.blankOdd && copied.length % 2 === 1 && k < entries.length - 1) {
        const last = copied[copied.length - 1], s = last.getSize();
        const blank = out.addPage([s.width, s.height]);
        // an empty content stream: some readers stumble on a page that has none
        blank.node.set(L.PDFName.of('Contents'), out.context.register(out.context.stream(new Uint8Array(0))));
      }
      if (onProgress) { onProgress((k + 1) / entries.length); await PW.nextFrame(); }
    }
    if (o.bookmarks) addOutline(out, L, marks);
    if (o.title) out.setTitle(String(o.title));
    out.setProducer('PocketNimbus'); out.setCreator('PocketNimbus');
    return out;
  }

  /** JPEG orientation tag (1 when there is none). */
  function jpegOrientation(u) {
    if (u[0] !== 0xff || u[1] !== 0xd8) return 1;
    let i = 2;
    while (i + 4 < u.length && u[i] === 0xff) {
      const m = u[i + 1], len = (u[i + 2] << 8) | u[i + 3];
      if (m === 0xe1 && u[i + 4] === 0x45 && u[i + 5] === 0x78) {
        const t = i + 10, le = u[t] === 0x49, r16 = (o) => (le ? u[t + o] | (u[t + o + 1] << 8) : (u[t + o] << 8) | u[t + o + 1]);
        const r32 = (o) => (le ? (u[t + o] | (u[t + o + 1] << 8) | (u[t + o + 2] << 16)) + u[t + o + 3] * 16777216 : u[t + o] * 16777216 + ((u[t + o + 1] << 16) | (u[t + o + 2] << 8) | u[t + o + 3]));
        const ifd = r32(4), n = r16(ifd);
        for (let k = 0; k < n; k++) { const e = ifd + 2 + k * 12; if (r16(e) === 0x0112) return r16(e + 8) || 1; }
        return 1;
      }
      if (m === 0xda) break;
      i += 2 + len;
    }
    return 1;
  }

  /** A picture as a one-page PDF (A4, turned to suit the picture, picture centred with a small margin). */
  async function imageToPdf(file) {
    const K = PW.pdfKit, L = await K.lib();
    const raw = new Uint8Array(await file.arrayBuffer());
    const isJpg = raw[0] === 0xff && raw[1] === 0xd8, isPng = raw[0] === 0x89 && raw[1] === 0x50;
    const doc = await L.PDFDocument.create();
    let img;
    if (isJpg && jpegOrientation(raw) === 1) img = await doc.embedJpg(raw);
    else if (isPng) img = await doc.embedPng(raw);
    else {
      // other formats, and photos with a rotation tag: draw them the right way up first
      const el = await PW.loadImageElement(file);
      const c = PW.cloneCanvas(el, el.naturalWidth || el.width, el.naturalHeight || el.height);
      const blob = await new Promise((res) => c.toBlob(res, isJpg ? 'image/jpeg' : 'image/png', 0.92));
      if (!blob) throw new Error('could not be read as a picture.');
      const b = new Uint8Array(await blob.arrayBuffer());
      img = isJpg ? await doc.embedJpg(b) : await doc.embedPng(b);
    }
    const land = img.width > img.height, W = land ? 841.89 : 595.28, H = land ? 595.28 : 841.89, m = 18;
    const k = Math.min((W - 2 * m) / img.width, (H - 2 * m) / img.height, 1.5);
    const w = img.width * k, hh = img.height * k;
    doc.addPage([W, H]).drawImage(img, { x: (W - w) / 2, y: (H - hh) / 2, width: w, height: hh });
    doc.setTitle(file.name || 'Picture'); doc.setProducer('PocketNimbus');
    return doc.save();
  }
  /** A TIFF as a PDF with every page, each page sized from the scan's resolution (150 dpi if it has none).
   *  JPEG-compressed scans stay JPEG, everything else goes in losslessly. Returns { bytes, count }. */
  async function tiffToPdf(file) {
    if (!PW.tiffKit) await PW.loadScript('tools/_tiff-kit.js');
    const TK = PW.tiffKit, K = PW.pdfKit, L = await K.lib();
    const raw = new Uint8Array(await file.arrayBuffer());
    const info = await TK.info(raw), doc = await L.PDFDocument.create();
    for (let i = 0; i < info.count; i++) {
      const pg = await TK.page(raw, i, { maxPixels: 60e6 }), pi = pg.info || {};
      const jpeg = pi.compression === 7 || pi.compression === 6;
      const blob = await PW.encode(pg.canvas, jpeg ? 'jpeg' : 'png', { quality: 0.92 });
      const b = new Uint8Array(await blob.arrayBuffer());
      const img = jpeg ? await doc.embedJpg(b) : await doc.embedPng(b);
      const dpi = pi.dpi || 150, W = pg.canvas.width / dpi * 72, H = pg.canvas.height / dpi * 72;
      doc.addPage([W, H]).drawImage(img, { x: 0, y: 0, width: W, height: H });
      await PW.nextFrame();
    }
    doc.setTitle(file.name || 'TIFF'); doc.setProducer('PocketNimbus');
    return { bytes: await doc.save(), count: info.count };
  }
  const isTiff = (f) => /^image\/tiff$/i.test(f.type || '') || /\.tiff?$/i.test(f.name || '');
  const IMG_RE = /^image\/(jpeg|png|webp|gif|bmp|avif)$|\.(jpe?g|png|webp|gif|bmp|avif)$/i;
  const isImage = (f) => IMG_RE.test(f.type || '') || IMG_RE.test(f.name || '');

  /** A flat list of bookmarks, one per merged file, each opening its first page. */
  function addOutline(doc, L, marks) {
    const ctx = doc.context, root = ctx.nextRef(), refs = marks.map(() => ctx.nextRef());
    marks.forEach((m, i) => {
      const d = { Title: L.PDFHexString.fromText(m.title), Parent: root, Dest: ctx.obj([m.page.ref, L.PDFName.of('Fit')]) };
      if (i > 0) d.Prev = refs[i - 1];
      if (i < marks.length - 1) d.Next = refs[i + 1];
      ctx.assign(refs[i], ctx.obj(d));
    });
    ctx.assign(root, ctx.obj({ Type: 'Outlines', First: refs[0], Last: refs[refs.length - 1], Count: marks.length }));
    doc.catalog.set(L.PDFName.of('Outlines'), root);
    doc.catalog.set(L.PDFName.of('PageMode'), L.PDFName.of('UseOutlines'));
  }

  PW.addStyle('pdf-merge', `
    .pm-list { display: grid; gap: 8px; }
    .pm-row { display: grid; grid-template-columns: 22px 22px 54px 1fr auto; gap: 10px; align-items: center; padding: 8px 10px; border: 1px solid var(--line, #e6e0d6); border-radius: 12px; background: var(--card, #fff); }
    .pm-num { font-weight: 600; opacity: .6; text-align: right; }
    .pm-thumb { width: 54px; height: 70px; display: grid; place-items: center; background: var(--soft, #f4f0e8); border-radius: 6px; overflow: hidden; }
    .pm-thumb canvas { max-width: 100%; max-height: 100%; box-shadow: 0 1px 3px rgba(0,0,0,.15); transition: transform .15s; }
    .pm-grip { cursor: grab; touch-action: none; display: grid; place-items: center; opacity: .55; height: 100%; border: 0; background: none; color: inherit; padding: 0; }
    .pm-grip:hover, .pm-grip:focus-visible { opacity: 1; }
    .pm-row.pm-dragging { opacity: .85; box-shadow: 0 8px 24px rgba(0,0,0,.18); position: relative; z-index: 2; cursor: grabbing; }
    .pm-tag { display: inline-block; font-size: .75em; padding: 1px 6px; border-radius: 6px; background: var(--soft, #f4f0e8); margin-left: 6px; font-weight: 500; }
    .pm-next { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .pm-name { font-weight: 600; word-break: break-word; }
    .pm-meta { font-size: .85em; opacity: .7; margin: 2px 0 6px; }
    .pm-range { display: flex; gap: 6px; align-items: center; font-size: .9em; }
    .pm-range input { max-width: 180px; }
    .pm-bad { color: var(--danger, #c0392b); font-size: .85em; }
    .pm-btns { display: flex; gap: 4px; }
    .pm-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
    .pm-tools { display: flex; gap: 6px; flex-wrap: wrap; }
  `);

  const DEFAULTS = { bookmarks: true, blankOdd: false, title: '', filename: 'merged' };

  function mountMerge(root) {
    const K = PW.pdfKit;
    const o = Object.assign({}, DEFAULTS, PW.store.get('opts:pdf-merge', {}));
    const save = PW.debounce(() => PW.store.set('opts:pdf-merge', o), 300);
    let lastSample = 0, rows = [], listEl, headEl, info, progress, result, dlBtn, nextEl, busy = false;

    const sh = PW.shell(root, {
      mode: 'file', multiple: true, accept: '.pdf,application/pdf,image/jpeg,image/png,image/webp,image/gif,image/bmp,image/tiff,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff', stage: false, icon: 'files',
      title: 'Drop PDFs to merge', hint: 'Add two or more PDFs. Pictures (JPG, PNG, WebP) can go in too, each as a page, and TIFF scans with all their pages. Drag to set the order, pick pages, turn files.',
      chooseLabel: 'Choose PDFs or pictures',
      sample: { name: 'Two sample PDFs' },
      onReady(s) {
        if (s.ws && s.ws.reset && s.ws.reset.lastChild) s.ws.reset.lastChild.textContent = 'Start over';
        const picker = h('input', { type: 'file', accept: '.pdf,application/pdf,image/jpeg,image/png,image/webp,image/gif,image/bmp,image/tiff,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff', multiple: true, hidden: true });
        picker.addEventListener('change', () => { if (picker.files.length) s.load(Array.from(picker.files)); picker.value = ''; });
        const tb = (label, icon, fn) => h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => { fn(); render(); } }, PW.icon(icon, 15), label);
        const cmp = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
        headEl = h('h3');
        listEl = h('div', { class: 'pm-list' });
        s.main.appendChild(h('div', { class: 'out-card' },
          h('div', { class: 'pm-head' }, headEl, h('div', { class: 'pm-tools' },
            tb('A to Z', 'arrow-down-a-z', () => rows.sort(cmp)), tb('Z to A', 'arrow-up-z-a', () => rows.sort((a, b) => cmp(b, a))),
            tb('Reverse', 'arrow-down-up', () => rows.reverse()),
            h('button', { type: 'button', class: 'btn btn-soft btn-sm', onClick: () => picker.click() }, PW.icon('plus', 15), 'Add files'), picker)),
          listEl));
        const panel = PW.ui.panel([
          { type: 'section', label: 'Options' },
          { type: 'toggle', key: 'bookmarks', label: 'Add a bookmark for each file', hint: 'PDF readers show them in the side bar, so you can jump to each file.' },
          { type: 'toggle', key: 'blankOdd', label: 'Blank page after files with an odd page count', hint: 'For two-sided printing: each file then starts on the front of a sheet.' },
          { type: 'section', label: 'Document' },
          { type: 'text', key: 'title', label: 'PDF title', placeholder: 'Shown by PDF readers', maxlength: 200 },
          { type: 'text', key: 'filename', label: 'File name', placeholder: 'merged', maxlength: 120 },
        ], o, () => { save(); paintInfo(); });
        s.panelBody.appendChild(panel);
        info = h('div', { class: 'pk-result' });
        progress = PW.ui.progress();
        result = h('div', { class: 'pk-result' });
        dlBtn = h('button', { type: 'button', class: 'btn btn-primary btn-block btn-download' }, PW.icon('download', 18), h('span', null, 'Merge and download'));
        dlBtn.addEventListener('click', () => download());
        nextEl = h('div', { class: 'pm-next', hidden: true });
        s.footer.appendChild(h('div', { class: 'export' }, h('div', { class: 'export-head' }, h('span', null, 'Export')), info, dlBtn, progress, result, nextEl));
      },
      async onLoad(added) { await add(added); },
      onReset() { rows.forEach(drop); rows = []; },
    });

    const baseLoad = sh.load;
    sh.load = async (files, sample) => {
      if (sample) {
        if (Date.now() - lastSample < 3000) return;           // the drop zone asks once per sample picture
        lastSample = Date.now();
        try { files = [await K.samplePdf(3, 'sample-a.pdf'), await K.samplePdf(2, 'sample-b.pdf')]; } catch (e) { PW.toast(e.message, 'error'); return; }
      }
      return baseLoad(files, null);
    };

    async function add(files) {
      for (const f of files) {
        try {
          if (isTiff(f)) {
            const t = await tiffToPdf(f);
            rows.push({ id: Math.random().toString(36).slice(2), name: f.name || 'scan.tif', size: f.size, bytes: t.bytes, count: t.count, range: '', rotate: 0, thumb: null, tiff: true });
            continue;
          }
          if (isImage(f)) {
            const bytes = new Uint8Array(await imageToPdf(f));
            rows.push({ id: Math.random().toString(36).slice(2), name: f.name || 'picture', size: f.size, bytes, count: 1, range: '', rotate: 0, thumb: null, picture: true });
            continue;
          }
          const src = await K.readFile(f), d = await K.load(src.bytes);
          rows.push({ id: Math.random().toString(36).slice(2), name: src.name, size: src.size, bytes: src.bytes, count: d.getPageCount(), range: '', rotate: 0, thumb: null });
        } catch (e) { PW.toast((f.name || 'File') + ': ' + (e.message || 'could not be opened.'), 'error'); }
      }
      if (!rows.length && sh.ws) { sh.ws.reset.click(); return; }
      render();
    }

    /** Close a file's preview document once its thumbnail is drawn. */
    function drop(r) { if (r && r.thumbP) r.thumbP.then(() => setTimeout(() => { try { r.v && r.v.destroy(); } catch (e) { /* ignore */ } }, 0), () => {}); }
    function move(i, d) { const j = i + d; if (j < 0 || j >= rows.length) return; const [r] = rows.splice(i, 1); rows.splice(j, 0, r); render(); }
    function turn(i, d) { const r = rows[i]; r.rotate = ((r.rotate || 0) + d + 360) % 360; render(); }
    function remove(i) { const [gone] = rows.splice(i, 1); drop(gone); if (!rows.length) { sh.ws.reset.click(); return; } render(); }

    async function pagesOf(r) {
      if (!String(r.range || '').trim()) return { pages: null, bad: [] };
      const p = await K.parseRange(r.range, r.count);
      return { pages: p.pages, bad: p.bad || [] };
    }

    function render() {
      if (!listEl) return;
      PW.clear(listEl);
      rows.forEach((r, i) => {
        const thumb = h('div', { class: 'pm-thumb' });
        const spin = (c) => { c.style.transform = r.rotate ? 'rotate(' + r.rotate + 'deg)' : ''; return c; };
        if (r.thumb) thumb.appendChild(spin(r.thumb));
        else {
          r.thumbP = r.thumbP || K.openView(r.bytes).then((v) => { r.v = v; return K.thumb(v, 1, 140); });
          r.thumbP.then((c) => { r.thumb = c; if (thumb.isConnected) thumb.appendChild(spin(c)); }, () => { thumb.textContent = 'PDF'; });
        }
        const inp = h('input', { type: 'text', class: 'input', value: r.range, placeholder: 'All pages', 'aria-label': 'Pages from ' + r.name });
        const bad = h('div', { class: 'pm-bad' });
        inp.addEventListener('input', () => { r.range = inp.value; checkRow(r, bad); paintInfo(); });
        checkRow(r, bad);
        const ib = (icon, label, fn, dis) => h('button', { type: 'button', class: 'btn btn-ghost btn-icon btn-sm', title: label, 'aria-label': label, disabled: !!dis, onClick: fn }, PW.icon(icon, 16));
        const grip = h('button', { type: 'button', class: 'pm-grip', title: 'Drag to move. Arrow keys move it too.', 'aria-label': 'Move ' + r.name + ', position ' + (i + 1) + ' of ' + rows.length }, PW.icon('grip', 16));
        const row = h('div', { class: 'pm-row', 'data-id': r.id },
          grip, h('div', { class: 'pm-num' }, String(i + 1)), thumb,
          h('div', null, h('div', { class: 'pm-name' }, r.name, r.picture || r.tiff ? h('span', { class: 'pm-tag' }, r.tiff ? 'TIFF' : 'Picture') : null),
            h('div', { class: 'pm-meta' }, K.plural(r.count, 'page') + ' · ' + PW.formatBytes(r.size) + (r.rotate ? ' · turned ' + r.rotate + '°' : '')),
            r.picture ? null : h('label', { class: 'pm-range' }, h('span', null, 'Pages'), inp), bad),
          h('div', { class: 'pm-btns' }, ib('rotate-cw', 'Turn right', () => turn(i, 90)), ib('chevron-up', 'Move up', () => move(i, -1), i === 0), ib('chevron-down', 'Move down', () => move(i, 1), i === rows.length - 1), ib('x', 'Remove', () => remove(i))));
        grip.addEventListener('keydown', (e) => {
          const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
          if (!d) return; e.preventDefault(); move(i, d);
          const g = listEl.querySelector('[data-id="' + r.id + '"] .pm-grip'); if (g) g.focus();
        });
        grip.addEventListener('pointerdown', (e) => startDrag(e, row, r));
        listEl.appendChild(row);
      });
      headEl.textContent = 'Files · ' + rows.length;
      paintInfo();
    }

    /** Drag a row by its grip: the row follows the pointer, the others make room, the order is set on release. */
    function startDrag(e, row, r) {
      if (e.button != null && e.button !== 0) return;
      e.preventDefault();
      const els = Array.from(listEl.children), from = els.indexOf(row);
      const boxes = els.map((x) => x.getBoundingClientRect()), y0 = e.clientY;
      let to = from;
      row.classList.add('pm-dragging');
      try { e.target.setPointerCapture && e.target.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      const mv = (ev) => {
        const dy = ev.clientY - y0, mid = boxes[from].top + boxes[from].height / 2 + dy;
        to = 0; boxes.forEach((b, k) => { if (k !== from && mid > b.top + b.height / 2) to++; });
        row.style.transform = 'translateY(' + dy + 'px)';
        const step = boxes[from].height + 8;
        els.forEach((x, k) => { if (x === row) return; x.style.transform = from < to && k > from && k <= to ? 'translateY(' + -step + 'px)' : from > to && k >= to && k < from ? 'translateY(' + step + 'px)' : ''; });
      };
      const up = () => {
        document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
        els.forEach((x) => { x.style.transform = ''; }); row.classList.remove('pm-dragging');
        if (to !== from) { const [m] = rows.splice(from, 1); rows.splice(to, 0, m); render(); }
      };
      document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
    }

    async function checkRow(r, el) {
      const p = await pagesOf(r);
      el.textContent = p.bad.length ? 'Not understood or not in this file: ' + p.bad.join(', ') : (p.pages && !p.pages.length ? 'No pages picked.' : '');
    }

    async function paintInfo(keepNext) {
      if (!info) return;
      let total = 0;
      for (const r of rows) { const p = await pagesOf(r); total += p.pages ? p.pages.length : r.count; }
      if (nextEl && !keepNext) nextEl.hidden = true;
      info.textContent = rows.length < 2 ? 'Add one more file to merge.' : K.plural(rows.length, 'file') + ', ' + K.plural(total, 'page') + ' in ' + fileName() + '.';
      dlBtn.disabled = busy || !rows.length;
    }
    const fileName = () => K.fileName(String(o.filename || '').trim().replace(/\.pdf$/i, '') || 'merged');

    async function download() {
      if (!rows.length || busy) return null;
      busy = true; dlBtn.disabled = true; result.textContent = '';
      try {
        const entries = [];
        for (const r of rows) {
          const p = await pagesOf(r);
          if (p.pages && !p.pages.length) throw new Error(r.name + ': no pages picked.');
          entries.push({ bytes: r.bytes, name: r.name, pages: p.pages, rotate: r.rotate || 0 });
        }
        const d = await merge(entries, o, (x) => progress.set(x, 'Joining files ' + Math.round(x * 100) + '%'));
        const blob = await K.save(d, { objectStreams: true }), name = fileName();
        PW.download(blob, name);
        progress.done();
        PW.clear(result).append('Saved ', h('b', null, name), ' · ' + K.plural(d.getPageCount(), 'page') + ' · ' + PW.formatBytes(blob.size));
        // carry the merged PDF on to another tool, as the big PDF sites do
        const go = (id, label, icon) => h('button', { type: 'button', class: 'btn btn-soft btn-sm', onClick: () => { PW.handoff = [new File([blob], name, { type: 'application/pdf' })]; location.hash = '#/t/' + id; } }, PW.icon(icon, 15), label);
        PW.clear(nextEl).append(h('span', { class: 'pm-meta' }, 'Next, with this PDF:'), go('pdf-compress', 'Compress', 'file-down'), go('pdf-page-numbers', 'Add page numbers', 'list-ordered'), go('pdf-organize', 'Organize pages', 'layout-grid'));
        nextEl.hidden = false;
        return { blob, name };
      } catch (e) { progress.done(); PW.toast(e.message || String(e), 'error'); return null; } finally { busy = false; paintInfo(true); }
    }

    return { load: sh.load, opts: o, shell: sh, get rows() { return rows; }, render, move, remove, turn, download };
  }

  PW.define('pdf-merge', {
    testFiles: ['pages-10.pdf', 'report.pdf', 'locked.pdf'], mountWait: 1500,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => mountMerge(root));
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    merge, imageToPdf, jpegOrientation,

    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.pdfKit, out = [];
      const b = async (n) => new Uint8Array(await t.files[n].arrayBuffer());
      // (a fourth PDF made here: the test page cannot open the same LibreOffice file twice with pdf.js)
      const p10 = await b('pages-10.pdf'), rep = await b('report.pdf'), off = await K.bytesOf(await K.samplePdf(4, 'office.pdf'));

      let d = await merge([{ bytes: p10, name: 'pages-10.pdf' }, { bytes: rep, name: 'report.pdf' }, { bytes: off, name: 'office.pdf' }], { bookmarks: true, title: 'All together' });
      let r = await K.inspect(await K.save(d));
      out.push({ name: 'three PDFs joined in order: 10 + 3 + 4 pages', ok: r.count === 17 && /Marker P01/.test(r.texts[0]) && /Marker P10/.test(r.texts[9]) && r.texts[10] && !/Marker/.test(r.texts[10]), info: r.count + ' pages' });
      out.push({ name: 'title stored', ok: r.doc.getTitle() === 'All together', info: r.doc.getTitle() });
      const v = await K.openView(r.bytes), ol = await v.getOutline();
      let firstDest = -1;
      try { const dd = ol && ol[1] && (typeof ol[1].dest === 'string' ? await v.getDestination(ol[1].dest) : ol[1].dest); if (dd) firstDest = await v.getPageIndex(dd[0]); } catch (e) { firstDest = -2; }
      v.destroy();
      out.push({ name: 'one bookmark per file, the second opens page 11', ok: !!ol && ol.length === 3 && ol[0].title === 'pages-10' && ol[2].title === 'office' && firstDest === 10, info: ol ? ol.map((x) => x.title).join(', ') + ' -> ' + firstDest : 'none' });
      out.push({ name: 'page sizes kept (landscape page 10)', ok: Math.abs(r.frames[9].vw - 792) < 1 && Math.abs(r.frames[3].vh - 841.9) < 1, info: r.frames[9].vw.toFixed(1) });

      // ranges, then the same with a blank page after odd files (checked with pdf-lib: blank pages have no text to read)
      d = await merge([{ bytes: p10, name: 'a', pages: [2, 4, 6] }, { bytes: rep, name: 'b', pages: [3] }, { bytes: off, name: 'c' }], {});
      r = await K.inspect(await K.save(d));
      out.push({ name: 'page ranges taken from each file', ok: r.count === 8 && /Marker P02/.test(r.texts[0]) && /Marker P06/.test(r.texts[2]), info: r.count + ' pages' });
      d = await merge([{ bytes: p10, name: 'a', pages: [2, 4, 6] }, { bytes: rep, name: 'b', pages: [3] }, { bytes: off, name: 'c' }], { blankOdd: true });
      const L = await K.lib(), dl2 = await L.PDFDocument.load(await d.save());
      const emptyAt = dl2.getPages().map((pg) => { const c = pg.node.Contents(); const s = c && dl2.context.lookup(c); return !!s && s.getContents && s.getContents().length === 0; });
      out.push({ name: 'blank page after each file with an odd page count', ok: dl2.getPageCount() === 10 && emptyAt[3] && emptyAt[5] && emptyAt.filter(Boolean).length === 2, info: emptyAt.map((x) => (x ? 'B' : '.')).join('') });

      let msg = '';
      try { await merge([{ bytes: p10, name: 'x', pages: [40] }], {}); } catch (e) { msg = e.message; }
      out.push({ name: 'pages that do not exist are explained', ok: /none of the pages/.test(msg), info: msg });

      // UI: 3 files + a locked one, reorder, range, merge
      const host = t.document.createElement('div'); t.document.body.appendChild(host);
      const outer = this.mount(host), api = await outer.ready;
      await api.load([t.files['pages-10.pdf'], t.files['report.pdf'], t.files['locked.pdf'], await K.samplePdf(4, 'office.pdf')]);
      await t.sleep(50);
      const names = api.rows.map((x) => x.name).join(',');
      out.push({ name: 'UI: locked PDF is refused, others listed', ok: names === 'pages-10.pdf,report.pdf,office.pdf' && host.querySelectorAll('.pm-row').length === 3, info: names });
      api.move(2, -2);
      api.rows[1].range = '1-2';
      api.opts.filename = 'pack';
      const n0 = t.downloads.length;
      const res = await api.download();
      const dl = t.downloads[n0];
      const ru = dl ? await K.inspect(dl.blob) : null;
      out.push({ name: 'UI: new order and range used, file named pack.pdf', ok: !!res && dl.name === 'pack.pdf' && ru.count === 4 + 2 + 3 && /Marker P02/.test(ru.texts[5]), info: dl ? dl.name + ' ' + ru.count : 'no download' });
      await Promise.all(api.rows.map((x) => x.thumbP).filter(Boolean).map((q) => q.catch(() => null)));
      out.push({ name: 'UI: a thumbnail for each file', ok: host.querySelectorAll('.pm-thumb canvas').length === 3, info: String(host.querySelectorAll('.pm-thumb canvas').length) });
      host.remove();
      return out;
    },
  });
})(window.PW);
