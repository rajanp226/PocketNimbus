/* Images to TIFF: turn JPG, PNG, WebP and other pictures into one multi-page TIFF, or a TIFF for each picture.
 * Pictures can be put in order. Compression, colours and the resolution stored in the file are yours to pick.
 * Uses tools/_tiff-kit.js. */
(function (PW) {
  'use strict';
  const h = (...a) => PW.h(...a);
  const DEFAULTS = { output: 'one', compression: 'auto', quality: 85, color: 'auto', threshold: 128, dpi: 300, filename: 'images' };

  PW.addStyle('images-to-tiff', `
    .itt-pages { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 12px; }
    .itt-pages figure { margin: 0; display: grid; gap: 6px; justify-items: center; }
    .itt-pages canvas { max-width: 100%; max-height: 160px; background: #fff; box-shadow: 0 1px 4px rgba(0,0,0,.16); }
    .itt-pages figcaption { font-size: 12px; color: var(--muted); font-family: var(--mono); text-align: center; word-break: break-all; }
  `);

  /** One TIFF from canvases. 'auto' tries LZW and Deflate and keeps the smaller. */
  async function build(canvases, o) {
    const K = PW.tiffKit;
    const base = { color: o.color, threshold: +o.threshold, dpi: +o.dpi || undefined, quality: (+o.quality || 85) / 100, background: '#ffffff' };
    if (o.compression !== 'auto') return K.encode(canvases, Object.assign({}, base, { compression: o.color === 'bw' && o.compression === 'jpeg' ? 'lzw' : o.compression }));
    const a = await K.encode(canvases, Object.assign({}, base, { compression: 'lzw' }));
    const b = await K.encode(canvases, Object.assign({}, base, { compression: 'deflate' }));
    return b.length < a.length ? b : a;
  }
  const clean = (s, d) => String(s || '').trim().replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\.tiff?$/i, '') || d;

  PW.define('images-to-tiff', {
    mount(root) {
      const o = Object.assign({}, DEFAULTS, PW.store.get('opts:images-to-tiff', {}));
      const save = PW.debounce(() => PW.store.set('opts:images-to-tiff', o), 300);
      let strip, pagesEl, info, progress, dlBtn, result;
      const thumbs = new Map();
      const kitP = PW.tiffKit ? Promise.resolve() : PW.loadScript('tools/_tiff-kit.js');

      const sh = PW.shell(root, {
        multiple: true, accept: 'image/*', title: 'Drop pictures to make a TIFF', icon: 'images', stage: false,
        hint: 'JPG, PNG, WebP, GIF, BMP and more. Make one multi-page TIFF, or one TIFF per picture.',
        onReady(s) {
          strip = PW.ui.fileStrip({
            reorder: true, accept: 'image/*',
            onAdd: (f) => s.load(f), onSelect: () => {},
            onRemove: (i) => { s.items.splice(i, 1); if (!s.items.length) { s.ws.reset.click(); return; } refresh(); },
            onReorder: (a, b) => { const [m] = s.items.splice(a, 1); s.items.splice(b, 0, m); refresh(); },
          });
          pagesEl = h('div', { class: 'itt-pages' });
          s.main.append(strip, h('div', { class: 'out-card', style: 'padding:16px' }, pagesEl));
          s.panelBody.appendChild(PW.ui.panel([
            { type: 'section', label: 'Output' },
            { type: 'seg', key: 'output', label: 'Make', options: [['one', 'One multi-page TIFF'], ['each', 'A TIFF per picture']] },
            { type: 'section', label: 'Compression' },
            { type: 'select', key: 'compression', label: 'Compression', options: [['auto', 'Smallest lossless (LZW or Deflate)'], ['lzw', 'LZW (lossless, opens everywhere)'], ['deflate', 'Deflate (lossless, often smaller)'], ['jpeg', 'JPEG (small, for photos)'], ['none', 'None (biggest)']] },
            { type: 'slider', key: 'quality', label: 'JPEG quality', min: 30, max: 100, unit: '%', when: (s2) => s2.compression === 'jpeg' && s2.color !== 'bw' },
            { type: 'select', key: 'color', label: 'Colours', options: [['auto', 'Keep (grey stays grey)'], ['rgb', 'Colour'], ['gray', 'Grey'], ['bw', 'Black and white (fax)']] },
            { type: 'slider', key: 'threshold', label: 'Black below', min: 10, max: 245, when: (s2) => s2.color === 'bw' },
            { type: 'note', when: (s2) => s2.color === 'bw' && s2.compression === 'jpeg', text: 'Black and white pages are stored with LZW, since JPEG cannot hold them.' },
            { type: 'select', key: 'dpi', label: 'Resolution stored in the file', options: [[300, '300 dpi'], [200, '200 dpi'], [150, '150 dpi'], [96, '96 dpi'], [72, '72 dpi']] },
            { type: 'note', text: 'The resolution only sets the printed size. Every pixel is kept.' },
            { type: 'text', key: 'filename', label: 'File name', placeholder: 'images', maxlength: 120, when: (s2) => s2.output === 'one' },
          ], o, () => { save(); refresh(); }));
          info = h('div', { class: 'pdf-info' });
          progress = PW.ui.progress();
          result = h('div', { class: 'pk-result' });
          dlBtn = h('button', { type: 'button', class: 'btn btn-primary btn-block btn-download', onClick: download }, PW.icon('download', 18), h('span', null, 'Download TIFF'));
          s.footer.appendChild(h('div', { class: 'export' }, h('div', { class: 'export-head' }, h('span', null, 'Export')), info, dlBtn, progress, result));
        },
        onLoad() { refresh(); },
        onReset() { thumbs.clear(); },
      });

      function thumbOf(src) {
        let t = thumbs.get(src);
        if (!t) { const f = PW.fit(src.width, src.height, 260, 260); t = PW.cloneCanvas(src.canvas, f.width, f.height); thumbs.set(src, t); }
        return t;
      }
      const refresh = PW.rafThrottle(() => {
        if (!pagesEl) return;
        strip.render(sh.items, -1);
        PW.clear(pagesEl);
        sh.items.forEach((src, i) => pagesEl.appendChild(h('figure', null, thumbOf(src), h('figcaption', null, (i + 1) + ' · ' + src.width + ' × ' + src.height))));
        const n = sh.items.length;
        PW.clear(info).append(h('b', null, n + (n === 1 ? ' picture' : ' pictures')), o.output === 'one' ? ' in one TIFF of ' + n + (n === 1 ? ' page' : ' pages') : ', ' + n + (n === 1 ? ' TIFF' : ' TIFFs') + (n > 1 ? ' in a ZIP' : ''));
        dlBtn.lastChild.textContent = o.output === 'one' || n === 1 ? 'Download TIFF' : 'Download ZIP';
      });

      async function download() {
        if (!sh.items.length) return null;
        dlBtn.disabled = true;
        try {
          await kitP;
          const list = sh.items, n = list.length;
          let blob, name;
          if (o.output === 'one' || n === 1) {
            progress.set(0.1, 'Making the TIFF…');
            const bytes = await build(list.map((s) => s.canvas), o);
            blob = PW.tiffKit.blob(bytes);
            name = (o.output === 'one' && n > 1 ? clean(o.filename, 'images') : clean(list[0].base, 'image')) + '.tif';
          } else {
            const files = [], used = new Set();
            for (let i = 0; i < n; i++) {
              progress.set(0.05 + 0.85 * i / n, 'Picture ' + (i + 1) + ' of ' + n + '…');
              let nm = clean(list[i].base, 'image-' + (i + 1)), k = 2;
              while (used.has(nm.toLowerCase())) nm = clean(list[i].base, 'image') + '-' + k++;
              used.add(nm.toLowerCase());
              files.push({ name: nm + '.tif', data: await build([list[i].canvas], o) });
              await PW.nextFrame();
            }
            blob = await PW.zip(files);
            name = clean(o.filename, 'images') + '-tiff.zip';
          }
          PW.download(blob, name);
          PW.clear(result).append('Saved ', h('b', null, name), ' · ' + PW.formatBytes(blob.size));
          progress.set(1, 'Done'); progress.done();
          return { blob, name };
        } catch (e) { PW.toast(e.message || String(e), 'error'); progress.done(); return null; }
        finally { dlBtn.disabled = false; }
      }

      return { load: sh.load, opts: o, shell: sh, download };
    },
    build,
  });
})(window.PW);
