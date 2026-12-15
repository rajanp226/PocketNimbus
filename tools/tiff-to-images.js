/* TIFF to Images: save the pages of a TIFF as PNG, JPG or WebP pictures. Pick the pages, the format,
 * the quality and the size. One page downloads as a picture, several come in a ZIP.
 * Uses tools/_tiff-ui.js and tools/_tiff-kit.js. */
(function (PW) {
  'use strict';
  const EXT = { png: 'png', jpeg: 'jpg', webp: 'webp' };

  /** Size of the saved picture for a page of w x h, by the scale or longest-side setting. */
  function outSize(w, h, o) {
    let s = 1;
    if (o.size === 'scale') s = Math.max(1, Math.min(400, +o.scale || 100)) / 100;
    else if (o.size === 'long') s = Math.min(1, (+o.longSide || 2000) / Math.max(w, h));
    return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
  }

  /** preset (optional): { id, format, title, hint } for the fixed-format tools TIFF to JPG and TIFF to PNG. */
  const spec = (K, T, preset) => ({
    id: preset ? preset.id : 'tiff-to-images', icon: 'images',
    title: preset ? preset.title : 'Drop a TIFF to save its pages as pictures', hint: preset ? preset.hint : 'PNG, JPG or WebP. Multi-page TIFFs give one picture per page.',
    grid: { select: 'keep', rotate: true },
    selWord: 'to save',
    defaults: { format: preset ? preset.format : 'png', quality: 90, size: 'full', scale: 50, longSide: 2000, background: '#ffffff', names: 'page' },
    fixed: preset ? { format: preset.format } : null,
    controls: [
      ...(preset ? [] : [{ type: 'seg', key: 'format', label: 'Save as', options: [['png', 'PNG'], ['jpeg', 'JPG'], ['webp', 'WebP']] },
        { type: 'note', text: 'PNG is exact and keeps transparency. JPG and WebP are smaller.' }]),
      { type: 'slider', key: 'quality', label: 'Quality', min: 40, max: 100, step: 1, unit: '%', when: (o) => o.format !== 'png' },
      { type: 'color', key: 'background', label: 'Fill transparent areas with', when: (o) => o.format === 'jpeg' },
      { type: 'select', key: 'size', label: 'Picture size', options: [['full', 'Full size'], ['scale', 'Scale by percent'], ['long', 'Longest side at most']] },
      { type: 'slider', key: 'scale', label: 'Scale', min: 5, max: 200, step: 5, unit: '%', when: (o) => o.size === 'scale' },
      { type: 'number', key: 'longSide', label: 'Longest side', min: 16, max: 20000, unit: 'px', when: (o) => o.size === 'long' },
      { type: 'seg', key: 'names', label: 'File names', options: [['page', 'name-page-01'], ['number', '01, 02, 03']] },
    ],
    summary: (c) => {
      const n = c.selected.length;
      if (!n) return 'Pick at least one page.';
      const p = c.pages[c.selected[0]], s = outSize(p.info.width, p.info.height, c.o);
      return T.plural(n, 'page') + ' as ' + EXT[c.o.format].toUpperCase() + '. First one: ' + s.w + ' × ' + s.h + ' pixels.';
    },
    actions: [{
      label: (c) => c.selected.length > 1 ? 'Download ' + c.selected.length + ' pictures (ZIP)' : 'Download picture',
      icon: 'download', primary: true, enabled: (c) => c.selected.length > 0,
      async run(c) {
        const o = c.o, out = [], idx = c.selected, total = c.pages.length;
        for (let n = 0; n < idx.length; n++) {
          const p = c.pages[idx[n]];
          T.step(c, n, idx.length);
          const pg = await c.page(p);
          let cv = pg.canvas;
          const s = outSize(cv.width, cv.height, o);
          if (s.w !== cv.width || s.h !== cv.height) {
            const r = PW.createCanvas(s.w, s.h), x = PW.ctx2d(r);
            x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, s.w, s.h); cv = r;
          }
          const blob = await PW.encode(cv, o.format, { quality: o.quality / 100, background: o.format === 'jpeg' ? o.background : undefined });
          const no = T.pad(p.n, total);
          const name = (o.names === 'number' ? no : T.safe(p.file.base) + '-page-' + no) + '.' + EXT[o.format];
          out.push({ name, blob });
          await PW.nextFrame();
        }
        return { files: out, name: T.safe(c.files[0].base) + '-pages.zip' };
      },
    }],
  });

  PW.define('tiff-to-images', {
    mountWait: 1500,
    mount(root) {
      const ready = PW.loadScript('tools/_tiff-ui.js').then(() => PW.tiffUi.ready()).then((T) => T.tool(spec(PW.tiffKit, T)).mount(root));
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    /** Mount the same tool with a fixed output format (TIFF to JPG, TIFF to PNG). */
    mountPreset(root, preset) {
      const ready = PW.loadScript('tools/_tiff-ui.js').then(() => PW.tiffUi.ready()).then((T) => T.tool(spec(PW.tiffKit, T, preset)).mount(root));
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    outSize,
  });
})(window.PW);
