/* PDF to TIFF: turn PDF pages into a TIFF: one multi-page TIFF (the usual kind for scans, faxes and archives)
 * or one TIFF per page. Pick the pages, the resolution, colour or grey or black and white, and the compression.
 * Pages are drawn by pdf.js through the PDF kit, and written by tools/_tiff-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_pdf-kit.js', TK = 'tools/_tiff-kit.js';
  const both = () => PW.loadScript(KIT).then(() => PW.loadScript(TK)).then(() => PW.tiffKit.lib());

  const sizeAt = (wPt, hPt, dpi) => ({ width: Math.max(1, Math.round(wPt * dpi / 72)), height: Math.max(1, Math.round(hPt * dpi / 72)) });
  /** Fax and document scans are black and white at 200-300 dpi; this picks safe pairs. */
  const COLOUR_NOTE = { auto: 'Colour pages stay colour, grey pages are saved as grey.', rgb: 'Every page in full colour.', gray: 'Grey pages are about a third the size of colour.', bw: 'Black and white, 1 bit: the smallest, best for text, forms and faxes.' };

  function spec(K) {
    const T = PW.tiffKit;
    return {
      id: 'pdf-to-tiff', title: 'Drop a PDF to turn it into a TIFF', icon: 'images',
      hint: 'One multi-page TIFF or one TIFF per page, in colour, grey or black and white.',
      grid: { select: 'keep', selectDefault: true, rangeLabel: 'Pages to include' }, selWord: 'chosen',
      defaults: { dpi: 200, colour: 'auto', compression: 'lzw', quality: 85, threshold: 160, output: 'one', annotations: true },
      controls: [
        { type: 'section', label: 'Resolution' },
        { type: 'seg', key: 'dpi', options: [[100, '100'], [150, '150'], [200, '200'], [300, '300'], [400, '400'], [600, '600']] },
        { type: 'note', text: 'DPI. 200 suits faxes and most scans, 300 is for printing and archives. Higher means bigger files.' },
        { type: 'section', label: 'Colours' },
        { type: 'select', key: 'colour', options: [['auto', 'Automatic'], ['rgb', 'Colour'], ['gray', 'Grey'], ['bw', 'Black and white']] },
        { type: 'note', text: COLOUR_NOTE.auto, when: (o) => o.colour === 'auto' },
        { type: 'note', text: COLOUR_NOTE.gray, when: (o) => o.colour === 'gray' },
        { type: 'note', text: COLOUR_NOTE.bw, when: (o) => o.colour === 'bw' },
        { type: 'slider', key: 'threshold', label: 'Black-and-white cut-off', min: 40, max: 230, step: 1, when: (o) => o.colour === 'bw' },
        { type: 'section', label: 'File' },
        { type: 'select', key: 'compression', label: 'Compression', options: [['lzw', 'LZW (lossless, works everywhere)'], ['deflate', 'Deflate / ZIP (lossless, often smaller)'], ['jpeg', 'JPEG (smallest for photos)'], ['none', 'None (largest)']] },
        { type: 'slider', key: 'quality', label: 'JPEG quality', min: 30, max: 95, unit: '%', when: (o) => o.compression === 'jpeg' && o.colour !== 'bw' },
        { type: 'note', text: 'Black-and-white pages always use lossless compression.', when: (o) => o.compression === 'jpeg' && o.colour === 'bw' },
        { type: 'seg', key: 'output', label: 'Make', options: [['one', 'One multi-page TIFF'], ['each', 'One TIFF per page']] },
        { type: 'toggle', key: 'annotations', label: 'Include notes and form fields', hint: 'Shows comments, stamps and filled-in fields as they look in a PDF reader.' },
      ],
      badge: (c, p) => { const s = sizeAt(p.w || 595, p.h || 842, c.o.dpi); return s.width + '×' + s.height; },
      onLoad: (c) => { c.pages.forEach((p) => { const f = K.frame(c.doc.getPage(p.index)); p.w = f.vw; p.h = f.vh; }); },
      summary: (c) => K.plural(c.selected.length, 'page') + ' at ' + c.o.dpi + ' DPI, ' + (c.o.output === 'one' || c.selected.length < 2 ? 'in one TIFF.' : 'one TIFF each, in a ZIP.'),
      actions: [{
        label: (c) => (c.o.output === 'each' && c.selected.length > 1 ? 'Download ' + c.selected.length + ' TIFFs' : 'Download TIFF'), icon: 'download', primary: true,
        enabled: (c) => c.selected.length > 0,
        async run(c) {
          const o = c.o, kit = await K.view(), nos = c.selected.slice().sort((a, b) => a - b).map((i) => i + 1);
          const comp = o.compression === 'jpeg' && o.colour === 'bw' ? 'lzw' : o.compression;
          const color = o.colour === 'auto' ? 'auto' : o.colour;
          const pages = [], each = [];
          for (let i = 0; i < nos.length; i++) {
            c.progress.set(0.05 + 0.8 * i / nos.length, 'Drawing page ' + (i + 1) + ' of ' + nos.length + '…');
            const page = await c.vdoc.getPage(nos[i]);
            let canvas = await kit.renderPage(page, { scale: o.dpi / 72, background: '#ffffff', annotations: o.annotations });
            if (comp === 'jpeg' && color === 'gray') {
              const x = PW.ctx2d(canvas), id = x.getImageData(0, 0, canvas.width, canvas.height), d = id.data;
              for (let k = 0; k < d.length; k += 4) { const v = Math.round(d[k] * 0.299 + d[k + 1] * 0.587 + d[k + 2] * 0.114); d[k] = d[k + 1] = d[k + 2] = v; }
              x.putImageData(id, 0, 0);
            }
            // each page is compressed straight away, so long PDFs never hold every picture at once
            const bytes = await T.encode([canvas], { compression: comp, color, threshold: o.threshold, dpi: o.dpi, quality: o.quality / 100 });
            canvas = null;
            if (o.output === 'each' && nos.length > 1) each.push({ name: K.fileName(c.src.base, '-page-' + K.pad(nos[i], c.numPages), 'tif'), blob: T.blob(bytes) });
            else pages.push({ tif: T.parse(bytes), index: 0 });
            await PW.nextFrame();
          }
          if (each.length) return { files: each, name: K.fileName(c.src.base, '-tiff', 'zip') };
          c.progress.set(0.92, 'Saving the TIFF…');
          const bytes = await T.assemble(pages);
          return { blob: T.blob(bytes), name: K.fileName(c.src.base, '', 'tif'), note: K.plural(pages.length, 'page') };
        },
      }],
    };
  }

  PW.define('pdf-to-tiff', {
    testFiles: ['pages-10.pdf'], mountWait: 1500,
    mount(root) {
      const ready = both().then(() => PW.pdfKit.tool(spec(PW.pdfKit)).mount(root));
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    sizeAt,
  });
})(window.PW);
