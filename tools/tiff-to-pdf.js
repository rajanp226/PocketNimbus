/* TIFF to PDF: turn one or more TIFFs (every page of a multi-page scan) into one PDF, or one PDF per TIFF.
 * Pages can be put in order, turned or left out. Page size can follow the scan's own size and resolution,
 * or a paper size with margins. Pictures go in lossless (PNG) or as JPEG at the quality you choose.
 * Uses tools/_tiff-ui.js, tools/_tiff-kit.js and pdf-lib. */
(function (PW) {
  'use strict';
  const MM = 72 / 25.4;
  const PAPER = { a4: [210, 297], letter: [215.9, 279.4], legal: [215.9, 355.6], a3: [297, 420], a5: [148, 210] };
  const MARGIN = { none: 0, small: 6, medium: 12, large: 20 };

  /** Page box (points) and where the picture goes, for a picture of w x h pixels at dpi. */
  function place(w, hh, dpi, o) {
    const res = dpi || 150, iw = w / res * 72, ih = hh / res * 72, m = (MARGIN[o.margin] || 0) * MM;
    if (o.pageSize === 'auto') return { W: iw + 2 * m, H: ih + 2 * m, x: m, y: m, dw: iw, dh: ih };
    const [pw, ph] = PAPER[o.pageSize] || PAPER.a4;
    const land = o.orient === 'landscape' || (o.orient === 'auto' && w > hh);
    const W = (land ? ph : pw) * MM, H = (land ? pw : ph) * MM;
    const bw = W - 2 * m, bh = H - 2 * m;
    let s = Math.min(bw / iw, bh / ih);
    if (o.fit === 'shrink') s = Math.min(1, s);
    const dw = iw * s, dh = ih * s;
    return { W, H, x: (W - dw) / 2, y: (H - dh) / 2, dw, dh };
  }

  /** Which way a page's picture goes into the PDF. */
  function encodingFor(info, o) {
    if (o.quality === 'lossless') return 'png';
    if (o.quality === 'high' || o.quality === 'small') return 'jpeg';
    return info && (info.compression === 7 || info.compression === 6) ? 'jpeg' : 'png';
  }

  async function build(c, list, L) {
    const o = c.o, doc = await L.PDFDocument.create();
    if (o.title) doc.setTitle(o.title);
    doc.setCreator('PocketNimbus'); doc.setProducer('PocketNimbus');
    for (let n = 0; n < list.length; n++) {
      const p = list[n];
      PW.tiffUi.step(c, n, list.length);
      const pg = await c.page(p, { maxPixels: 60e6 });
      const cv = pg.canvas;
      const enc = encodingFor(p.info, o);
      const blob = await PW.encode(cv, enc === 'png' ? 'png' : 'jpeg', { quality: o.quality === 'small' ? 0.75 : 0.92 });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const img = enc === 'png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
      const dpi = pg.dpi || 0;
      const b = place(cv.width, cv.height, dpi, o);
      const page = doc.addPage([b.W, b.H]);
      if (o.pageColor && o.pageColor !== '#ffffff' && o.margin !== 'none') {
        const col = PW.hexToRgb(o.pageColor);
        page.drawRectangle({ x: 0, y: 0, width: b.W, height: b.H, color: L.rgb(col.r / 255, col.g / 255, col.b / 255) });
      }
      page.drawImage(img, { x: b.x, y: b.H - b.y - b.dh, width: b.dw, height: b.dh });
      await PW.nextFrame();
    }
    const bytes = await doc.save({ useObjectStreams: true });
    return new Blob([bytes], { type: 'application/pdf' });
  }

  const spec = (K, T) => ({
    id: 'tiff-to-pdf', icon: 'file-text', multiple: true,
    title: 'Drop TIFFs to turn into a PDF', hint: 'Every page of a multi-page TIFF becomes a PDF page. Add several TIFFs to join them.',
    grid: { reorder: true, rotate: true, remove: true },
    gridTitle: (c) => 'Pages · ' + c.numPages + (c.files.length > 1 ? ' from ' + c.files.length + ' TIFFs' : ''),
    defaults: { pageSize: 'auto', orient: 'auto', margin: 'none', fit: 'fit', quality: 'auto', pageColor: '#ffffff', output: 'one', title: '' },
    controls: [
      { type: 'select', key: 'pageSize', label: 'Page size', options: [['auto', 'Same as the scan (uses its resolution)'], ['a4', 'A4'], ['letter', 'US Letter'], ['legal', 'US Legal'], ['a3', 'A3'], ['a5', 'A5']] },
      { type: 'seg', key: 'orient', label: 'Orientation', options: [['auto', 'Auto'], ['portrait', 'Portrait'], ['landscape', 'Landscape']], when: (o) => o.pageSize !== 'auto' },
      { type: 'seg', key: 'fit', label: 'Picture on the page', options: [['fit', 'Fit the page'], ['shrink', 'Only shrink']], when: (o) => o.pageSize !== 'auto' },
      { type: 'select', key: 'margin', label: 'Margins', options: [['none', 'None'], ['small', 'Small (6 mm)'], ['medium', 'Medium (12 mm)'], ['large', 'Large (20 mm)']] },
      { type: 'color', key: 'pageColor', label: 'Margin colour', when: (o) => o.margin !== 'none' },
      { type: 'select', key: 'quality', label: 'Picture quality', options: [['auto', 'Best for each page'], ['lossless', 'Lossless (exact, larger)'], ['high', 'High (JPEG, smaller)'], ['small', 'Smallest (JPEG 75%)']] },
      { type: 'note', text: 'Best for each page keeps scans and black-and-white pages exact, and keeps JPEG photos as JPEG so the PDF does not grow.' },
      { type: 'seg', key: 'output', label: 'Make', options: [['one', 'One PDF'], ['each', 'One PDF per TIFF']] },
      { type: 'text', key: 'title', label: 'PDF title (optional)', placeholder: 'Shown in PDF readers' },
    ],
    summary: (c) => c.numPages + ' pages' + (c.o.output === 'each' && c.files.length > 1 ? ' into ' + c.files.length + ' PDFs' : ' into one PDF') + '.',
    next: [['pdf-compress', 'Compress PDF'], ['pdf-merge', 'Merge PDF'], ['pdf-page-numbers', 'Add page numbers']],
    actions: [{
      label: (c) => c.o.output === 'each' && c.files.length > 1 ? 'Download ' + c.files.length + ' PDFs' : 'Download PDF',
      icon: 'download', primary: true,
      async run(c) {
        const L = await PW.lib('pdflib');
        if (c.o.output === 'each' && c.files.length > 1) {
          const out = [];
          for (const f of c.files) {
            const list = c.pages.filter((p) => p.file === f);
            if (!list.length) continue;
            out.push({ name: T.safe(f.base) + '.pdf', blob: await build(c, list, L) });
          }
          return { files: out, name: 'tiff-to-pdf.zip', forceZip: true };
        }
        const blob = await build(c, c.pages, L);
        const base = c.files.length > 1 ? 'tiffs-combined' : T.safe(c.files[0].base);
        return { blob, name: base + '.pdf', note: T.plural(c.pages.length, 'page') };
      },
    }],
  });

  PW.define('tiff-to-pdf', {
    mountWait: 1500,
    mount(root) {
      const ready = PW.loadScript('tools/_tiff-ui.js').then(() => PW.tiffUi.ready()).then((T) => T.tool(spec(PW.tiffKit, T)).mount(root));
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    place, encodingFor,
  });
})(window.PW);
