/* TIFF Compressor: make a TIFF smaller, page by page, and never bigger.
 * Lossless: tries LZW and Deflate and keeps whichever is smallest. JPEG: much smaller for photos and colour scans.
 * You can also turn pages grey or black and white and lower the resolution. Any page that would not shrink is
 * copied exactly as it was, and if the whole file would not shrink, your original is kept.
 * Uses tools/_tiff-ui.js and tools/_tiff-kit.js. */
(function (PW) {
  'use strict';

  /** Bytes a page's picture data takes in the file now (strips or tiles). */
  function storedSize(raw, index) {
    if (!raw || !raw.pages[index]) return 0;
    const E = raw.pages[index].entries, e = E.get(279) || E.get(325);
    return e ? raw.nums(e).reduce((a, b) => a + b, 0) : 0;
  }

  /** Grey or black-and-white copy of a canvas, and/or smaller, by the options. */
  function prepare(cv, dpi, o) {
    let out = cv, changed = false;
    const max = +o.maxDpi || 0;
    if (max && dpi && dpi > max) {
      const s = max / dpi, r = PW.createCanvas(Math.max(1, Math.round(cv.width * s)), Math.max(1, Math.round(cv.height * s))), x = PW.ctx2d(r);
      x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, r.width, r.height); out = r; dpi = max; changed = true;
    }
    if (o.colour === 'gray') {
      const c = out === cv ? PW.createCanvas(cv.width, cv.height) : out, x = PW.ctx2d(c);
      if (c !== out) x.drawImage(out, 0, 0);
      const id = x.getImageData(0, 0, c.width, c.height), d = id.data;
      for (let i = 0; i < d.length; i += 4) { const v = Math.round(d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114); d[i] = d[i + 1] = d[i + 2] = v; }
      x.putImageData(id, 0, 0); out = c; changed = true;
    }
    return { canvas: out, dpi, changed: changed || o.colour === 'bw' };
  }

  /** The encodings to try for one page. */
  function tries(o, info) {
    const colour = o.colour === 'bw' ? 'bw' : o.colour === 'gray' ? 'gray' : 'auto';
    if (o.method === 'jpeg' && colour !== 'bw' && !(info && info.alpha)) return [{ compression: 'jpeg', quality: (+o.quality || 80) / 100 }];
    if (o.method === 'lzw') return [{ compression: 'lzw', color: colour }];
    if (o.method === 'deflate') return [{ compression: 'deflate', color: colour }];
    return [{ compression: 'lzw', color: colour }, { compression: 'deflate', color: colour }];
  }

  const spec = (K, T) => ({
    id: 'tiff-compress', icon: 'file-down',
    title: 'Drop a TIFF to make it smaller', hint: 'Lossless or JPEG, grey or black and white, lower resolution. Never bigger than your file.',
    grid: {},
    defaults: { method: 'auto', quality: 80, colour: 'keep', threshold: 160, maxDpi: 0 },
    controls: [
      { type: 'select', key: 'method', label: 'Compression', options: [['auto', 'Lossless, smallest of LZW and Deflate'], ['jpeg', 'JPEG (much smaller for photos)'], ['lzw', 'LZW (lossless)'], ['deflate', 'Deflate / ZIP (lossless)']] },
      { type: 'slider', key: 'quality', label: 'JPEG quality', min: 30, max: 95, step: 1, unit: '%', when: (o) => o.method === 'jpeg' },
      { type: 'note', text: 'JPEG suits photos and colour scans. Black-and-white pages and pages with transparency always stay lossless.', when: (o) => o.method === 'jpeg' },
      { type: 'select', key: 'colour', label: 'Colours', options: [['keep', 'Keep the colours'], ['gray', 'Grey'], ['bw', 'Black and white (1 bit, smallest for text)']] },
      { type: 'slider', key: 'threshold', label: 'Black-and-white cut-off', min: 40, max: 230, step: 1, when: (o) => o.colour === 'bw' },
      { type: 'select', key: 'maxDpi', label: 'Resolution', options: [[0, 'Keep it'], [300, 'At most 300 dpi'], [200, 'At most 200 dpi'], [150, 'At most 150 dpi'], [100, 'At most 100 dpi'], [72, 'At most 72 dpi']] },
      { type: 'note', text: 'Pages that would not get smaller are copied exactly as they were. If the whole file would not shrink, you get your original back.' },
    ],
    summary: (c) => T.plural(c.numPages, 'page') + ', ' + PW.formatBytes(c.files[0].size) + ' now.',
    next: [['tiff-to-pdf', 'TIFF to PDF'], ['tiff-split', 'Split TIFF'], ['tiff-viewer', 'View TIFF']],
    actions: [{
      label: 'Compress and download', icon: 'download', primary: true,
      async run(c) {
        const o = c.o, f = c.files[0], parts = [];
        let smaller = 0, kept = 0;
        for (let n = 0; n < c.pages.length; n++) {
          const p = c.pages[n];
          T.step(c, n, c.pages.length);
          const was = storedSize(f.raw, p.index);
          const pg = await c.page(p);
          const prep = prepare(pg.canvas, pg.dpi, o);
          let best = null;
          for (const t of tries(o, p.info)) {
            try {
              const bytes = await K.encode([prep.canvas], { compression: t.compression, color: t.color, quality: t.quality, threshold: o.threshold, dpi: prep.dpi || undefined });
              if (!best || bytes.length < best.length) best = bytes;
            } catch (e) { /* this encoding is not available here; try the next */ }
          }
          const bestData = best ? storedSize(K.parse(best), 0) : Infinity;
          if (f.raw && K.canCopy(f.raw, p.index) && (!best || bestData >= was)) { parts.push({ tif: f.raw, index: p.index }); kept++; }
          else if (best) { parts.push({ tif: K.parse(best), index: 0 }); smaller++; }
          else { parts.push(await T.part(p)); kept++; }
          await PW.nextFrame();
        }
        c.progress.set(0.95, 'Saving…');
        const out = K.blob(await K.assemble(parts));
        const r = PW.notBigger(out, f.file);
        const name = T.safe(f.base) + (r.kept ? '' : '-compressed') + '.tif';
        if (r.kept) return { blob: r.blob, name, note: PW.KEPT_NOTE };
        const pct = Math.round((1 - r.blob.size / f.size) * 100);
        return { blob: r.blob, name, note: 'was ' + PW.formatBytes(f.size) + ', now ' + pct + '% smaller' + (kept ? '. ' + smaller + ' of ' + c.pages.length + ' pages shrank, the rest were already smallest as they were' : '') };
      },
    }],
  });

  PW.define('tiff-compress', {
    mountWait: 1500,
    mount(root) {
      const ready = PW.loadScript('tools/_tiff-ui.js').then(() => PW.tiffUi.ready()).then((T) => T.tool(spec(PW.tiffKit, T)).mount(root));
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    storedSize, prepare, tries,
  });
})(window.PW);
