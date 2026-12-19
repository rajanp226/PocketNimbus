/* Batch Compress: shrink many images with one quality setting.
 * Quality slider and presets, keep or change the format, max width and height, PNG colour reduction
 * (palette PNG), keep the original when it is already smaller, per-file savings, total, ZIP.
 * Uses tools/_batch-kit.js. */
(function (PW) {
  'use strict';

  const DEFAULTS = { format: 'keep', quality: 70, bg: '#ffffff', maxW: 0, maxH: 0, pngColors: 256, noBigger: true, suffix: '-compressed',
    goal: 'quality', targetKB: 200 };
  const LEVELS = [{ label: 'Light', value: 85 }, { label: 'Balanced', value: 70 }, { label: 'Strong', value: 50 }, { label: 'Tiny', value: 30 }];

  function box(it, o) {
    const mw = +o.maxW > 0 ? +o.maxW : Infinity, mh = +o.maxH > 0 ? +o.maxH : Infinity;
    const s = Math.min(1, mw / it.width, mh / it.height);
    return { w: Math.max(1, Math.round(it.width * s)), h: Math.max(1, Math.round(it.height * s)) };
  }

  /** GIF (animated or not) -> smaller GIF with every frame and its timing. Quality picks the colours and how
   *  much nearly-unchanged pixels are skipped between frames; a file size goal tries stronger steps until it fits. */
  const GIF_STEPS = [[256, 0], [192, 4], [128, 8], [96, 12], [64, 16], [48, 22], [32, 28], [16, 36]];
  async function gifOut(it, o) {
    await PW.loadScript('tools/_gif-kit.js');
    const G = PW.gifKit, gif = await G.decode(await it.file.arrayBuffer());
    const b = box({ width: gif.width, height: gif.height }, o);
    const t = G.transform(gif, Object.assign({}, G.DEFAULTS, b.w < gif.width ? { resize: true, resizeBy: 'size', rw: b.w, rh: b.h } : {}));
    const frames = t.frames, n = gif.frames.length;
    const run = async (st) => (await G.encode(frames, Object.assign({}, G.DEFAULTS, { colors: st[0], fuzz: st[1], optimize: true }), gif.loop)).blob;
    let blob, step;
    if (o.goal === 'size') {
      const goal = Math.max(1, +o.targetKB || 200) * 1024;
      for (step of GIF_STEPS) { blob = await run(step); if (blob.size <= goal) break; }
    } else {
      const q = +o.quality || 70;
      step = GIF_STEPS[PW.clamp(Math.round((100 - q) / 12), 0, GIF_STEPS.length - 1)];
      blob = await run(step);
    }
    return { blob, fmt: 'gif', w: frames[0].canvas.width, h: frames[0].canvas.height, note: (n > 1 ? n + ' frames, still animated, ' : '') + step[0] + ' colours' };
  }
  /** SVG -> tidied SVG (comments, editor data and extra digits removed), still a vector file. */
  async function svgOut(it) {
    await PW.loadScript('tools/_design-core.js');
    const text = await it.file.text();
    const r = PW.designCore.optimizeSvg(text, { comments: true, metadata: true, editor: true, titles: false, emptyGroups: true, unusedIds: true, precision: 3, xmlDecl: true, pretty: false });
    return { blob: new Blob([r.out], { type: 'image/svg+xml' }), fmt: 'svg', note: 'still a vector SVG' };
  }

  function spec(K, cfg) {
    cfg = cfg || {};
    // "Keep" keeps GIFs as GIFs (still animated) and SVGs as SVGs (still vector) instead of turning them into PNGs.
    const special = (it) => { const f = K.srcFormat(it); return f === 'gif' || f === 'svg' ? f : ''; };
    const fmtOf = (it, o) => (o.format === 'keep' ? special(it) || K.keepFormat(it) : o.format);
    const pngish = (s) => s.goal !== 'size' && (s.format === 'png' || s.format === 'keep');
    const byQ = (s) => s.goal !== 'size';
    return {
      id: cfg.id || 'batch-compress', title: cfg.title || 'Drop images to compress', icon: cfg.icon || 'file-archive', zipName: cfg.zipName || 'compressed-images',
      hint: cfg.hint || 'Add a whole folder of photos. They all get the same quality, and you see the saving for each.',
      defaults: DEFAULTS, previewMode: 'encoded', output: false, guessFormat: fmtOf,
      runLabel: (n) => 'Compress ' + n + (n === 1 ? ' image' : ' images'), runIcon: 'file-archive', runVerb: 'Compressing',
      controls: () => [
        { type: 'section', label: 'Compression' },
        { type: 'seg', key: 'goal', label: 'Compress by', options: [['quality', 'Quality'], ['size', 'File size']] },
        { type: 'chips', key: 'quality', label: 'Level', options: LEVELS, when: byQ },
        { type: 'slider', key: 'quality', label: 'Quality', min: 1, max: 100, unit: '%', reset: 70, when: byQ, hint: 'Applies to JPG, WebP and AVIF. 60 to 80 is a good range for photos.' },
        { type: 'number', key: 'targetKB', label: 'Largest file size', min: 5, unit: 'KB', when: (s) => s.goal === 'size' },
        { type: 'chips', key: 'targetKB', label: 'Quick sizes', when: (s) => s.goal === 'size', options: [20, 50, 100, 200, 500, 1000, 2000].map((v) => ({ label: v < 1000 ? v + ' KB' : v / 1000 + ' MB', value: v })) },
        { type: 'note', when: (s) => s.goal === 'size', text: 'Each image gets the best quality that fits. If even the lowest quality is too big, the image is made a little smaller until it fits.' },
        { type: 'seg', key: 'format', label: 'Format', options: K.formats(['keep', 'jpeg', 'webp', 'avif', 'png']).map((f) => [f, K.LABEL[f]]) },
        { type: 'note', when: (s) => s.format === 'keep', text: 'Each file keeps its format. GIFs stay animated GIFs and SVGs stay vector SVGs. PNG files use colour reduction below, since PNG has no quality setting.' },
        { type: 'select', key: 'pngColors', label: 'PNG colours', when: pngish,
          options: [[0, 'All colours (lossless)'], [256, '256 colours'], [128, '128 colours'], [64, '64 colours'], [32, '32 colours'], [16, '16 colours']] },
        { type: 'note', when: (s) => pngish(s) && s.pngColors > 0, text: 'Fewer colours make much smaller PNGs. Great for logos and screenshots, less so for photos.' },
        { type: 'color', key: 'bg', label: 'Fill for transparent areas', when: (s) => s.format === 'jpeg', hint: 'JPG cannot be see-through.', swatches: ['#ffffff', '#000000', '#f6f2eb'] },
        { type: 'section', label: 'Size' },
        { type: 'row', items: [
          { type: 'number', key: 'maxW', label: 'Max width', min: 0, unit: 'px' },
          { type: 'number', key: 'maxH', label: 'Max height', min: 0, unit: 'px' },
        ] },
        { type: 'chips', key: '__w', label: 'Quick widths', options: [0, 3840, 2560, 1920, 1280, 800].map((v) => ({ label: v ? v + '' : 'Any', value: v })),
          apply: (opt, s) => { s.maxW = opt.value; s.__w = opt.value; } },
        { type: 'note', text: 'Leave at 0 for no limit. No file ever comes out bigger: if compressing would not make it smaller, the original is kept.' },
      ],
      size: box,
      process(src, it, o, ctx) {
        const b = box(it, o);
        if (b.w === it.width && b.h === it.height) return src;
        return K.resample(src, 0, 0, src.width, src.height, b.w * ctx.k, b.h * ctx.k);
      },
      async encode(c, it, o) {
        const fmt = fmtOf(it, o);
        if (fmt === 'gif' && it.file) return K.notBigger(it, await gifOut(it, o), false);
        if (fmt === 'svg' && it.file) return K.notBigger(it, await svgOut(it), false);
        if (o.goal === 'size') {
          const goal = Math.max(1, +o.targetKB || 200) * 1024;
          const r = await K.fitTarget(c, fmt, goal, 0.92, o.bg);
          const note = (r.reached ? 'fits ' + PW.formatBytes(goal) : 'could not get under ' + PW.formatBytes(goal)) +
            (K.lossy(fmt) ? ' at quality ' + Math.round(r.q * 100) : '') + (r.scale < 1 ? ', made smaller to fit' : '');
          return K.notBigger(it, { blob: r.blob, fmt, w: r.canvas.width, h: r.canvas.height, note }, true);
        }
        let blob = fmt === 'png' && o.pngColors > 0 ? await K.pngIndexed(c, o.pngColors) : await K.encode(c, fmt, o.quality / 100, o.bg);
        let note = fmt === 'png' && o.pngColors > 0 ? o.pngColors + ' colours' : '';
        return K.notBigger(it, { blob, fmt, note }, true);
      },
    };
  }

  PW.compressSpec = spec;

  PW.define('batch-compress', {
    testFiles: ['photo.jpg', 'screenshot.png'],
    mount(root) {
      const ready = PW.loadScript('tools/_batch-kit.js').then(() => PW.batchKit.create(root, spec(PW.batchKit)));
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) {
      const host = t.document.createElement('div'); t.document.body.appendChild(host);
      const api = await this.mount(host).ready;
      await api.load([t.files['photo.jpg'], t.files['screenshot.png'], t.files['photo2.jpg']]);
      const [A, S] = api.items;
      const run = async (x) => { Object.assign(api.o, x); api.changed(); return api.processAll(); };
      const q40 = await run({ format: 'keep', quality: 40, maxW: 0, maxH: 0, pngColors: 64, noBigger: true });
      const q90 = await run({ quality: 90, pngColors: 0, noBigger: false });
      const sb = await t.blobBytes(q40[1].blob);
      const small = await run({ quality: 70, maxW: 800, maxH: 0 });
      const keep = await run({ quality: 100, maxW: 0, noBigger: true, pngColors: 0 });
      const kb = keep[0].kept ? await t.blobBytes(keep[0].blob) : new Uint8Array(4);
      const hasExif = (u) => { for (let i = 0; i < Math.min(u.length - 4, 4000); i++) if (u[i] === 0x45 && u[i + 1] === 0x78 && u[i + 2] === 0x69 && u[i + 3] === 0x66) return true; return false; };
      Object.assign(api.o, { quality: 60, naming: 'suffix', suffix: '-small' }); api.changed();
      const n0 = t.downloads.length;
      await api.zipAll(true);
      const fflate = await PW.lib('fflate');
      const names = Object.keys(fflate.unzipSync(await t.blobBytes(t.downloads[n0].blob))).sort();
      host.remove();
      return [
        { name: 'quality 40 is smaller than the original and than quality 90', ok: q40[0].blob.size < t.files['photo.jpg'].size && q40[0].blob.size < q90[0].blob.size, info: PW.formatBytes(q40[0].blob.size) + ' vs ' + PW.formatBytes(q90[0].blob.size) },
        { name: '64-colour PNG is a palette PNG and smaller than lossless', ok: sb[25] === 3 && q40[1].fmt === 'png' && q40[1].blob.size < q90[1].blob.size, info: PW.formatBytes(q40[1].blob.size) + ' vs ' + PW.formatBytes(q90[1].blob.size) },
        { name: 'max width 800 scales down and keeps the shape', ok: small[0].w === 800 && small[0].h === Math.round(800 * A.height / A.width) && small[1].w === Math.min(800, S.width) },
        { name: 'never bigger keeps the original without EXIF', ok: keep[0].kept && keep[0].blob.size <= t.files['photo.jpg'].size && !hasExif(kb) && kb[0] === 0xff, info: keep[0].note },
        { name: 'ZIP names use the suffix', ok: names.join(',') === 'photo-small.jpg,photo2-small.jpg,screenshot-small.png', info: names.join(',') },
      ];
    },
  });
})(window.PW);
