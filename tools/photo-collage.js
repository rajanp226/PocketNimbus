/* Photo Collage Maker: put 2 to 16 photos into a collage layout. Layouts for the number of photos
 * (grid, rows, columns, one big photo with the rest beside or under it, mosaic), sizes for posts,
 * stories, banners and prints, spacing, outer margin, rounded corners, a colour or see-through
 * background, fill or fit for each photo, and where to keep faces when a photo is cropped.
 * Reorder photos in the strip to move them between spots. */
(function (PW) {
  'use strict';

  const CANVAS = {
    square: { label: 'Square 1:1', w: 2160, h: 2160 }, portrait: { label: 'Portrait 4:5', w: 2160, h: 2700 },
    story: { label: 'Story 9:16', w: 1440, h: 2560 }, wide: { label: 'Wide 16:9', w: 3840, h: 2160 },
    print46: { label: '6 × 4 in print', w: 1800, h: 1200 }, print46p: { label: '4 × 6 in print', w: 1200, h: 1800 },
    a4: { label: 'A4 page', w: 2480, h: 3508 }, custom: { label: 'Custom', w: 2000, h: 2000 },
  };

  /* ---------- layouts: lists of [x, y, w, h] in 0..1 ---------- */
  function rowsOf(counts) { const out = []; counts.forEach((c, r) => { for (let i = 0; i < c; i++) out.push([i / c, r / counts.length, 1 / c, 1 / counts.length]); }); return out; }
  function colsOf(counts) { return rowsOf(counts).map(([x, y, w, h]) => [y, x, h, w]); }
  function split(n, parts) { const base = Math.floor(n / parts), extra = n % parts; return Array.from({ length: parts }, (_, i) => base + (i < extra ? 1 : 0)); }
  function gridOf(n, aspect) {
    let best = null;
    for (let c = 1; c <= n; c++) { const r = Math.ceil(n / c); const cell = (aspect / c) / (1 / r); const score = Math.abs(Math.log(cell)) + (r * c - n) * 0.35; if (!best || score < best.s) best = { c, r, s: score }; }
    const counts = Array(best.r).fill(best.c); counts[best.r - 1] = n - best.c * (best.r - 1);
    return rowsOf(counts.filter((x) => x > 0));
  }
  function featured(n, side, aspect) {
    if (n < 2) return [[0, 0, 1, 1]];
    const rest = n - 1, big = side === 'left' ? [0, 0, 0.6, 1] : [0, 0, 1, 0.6];
    const sub = gridOf(rest, side === 'left' ? aspect * 0.4 : aspect / 0.4);
    return [big].concat(sub.map(([x, y, w, h]) => (side === 'left' ? [0.6 + x * 0.4, y, w * 0.4, h] : [x, 0.6 + y * 0.4, w, h * 0.4])));
  }
  function mosaic(n) {
    // one big photo over a 3 × 3 grid (2 × 2 cells), the rest around it and below
    if (n === 5) return [[0, 0, 2 / 3, 2 / 3], [2 / 3, 0, 1 / 3, 1 / 3], [2 / 3, 1 / 3, 1 / 3, 1 / 3], [0, 2 / 3, 0.5, 1 / 3], [0.5, 2 / 3, 0.5, 1 / 3]];
    if (n === 6) return [[0, 0, 2 / 3, 2 / 3], [2 / 3, 0, 1 / 3, 1 / 3], [2 / 3, 1 / 3, 1 / 3, 1 / 3], [0, 2 / 3, 1 / 3, 1 / 3], [1 / 3, 2 / 3, 1 / 3, 1 / 3], [2 / 3, 2 / 3, 1 / 3, 1 / 3]];
    if (n === 7) return [[0.25, 0.25, 0.5, 0.5], [0, 0, 0.5, 0.25], [0.5, 0, 0.5, 0.25], [0, 0.25, 0.25, 0.5], [0.75, 0.25, 0.25, 0.5], [0, 0.75, 0.5, 0.25], [0.5, 0.75, 0.5, 0.25]];
    if (n === 4) return [[0, 0, 0.6, 0.6], [0.6, 0, 0.4, 0.6], [0, 0.6, 0.4, 0.4], [0.4, 0.6, 0.6, 0.4]];
    if (n === 3) return [[0, 0, 1, 0.6], [0, 0.6, 0.4, 0.4], [0.4, 0.6, 0.6, 0.4]];
    if (n === 8) return [[0.25, 0, 0.5, 0.5], [0, 0, 0.25, 0.25], [0, 0.25, 0.25, 0.25], [0.75, 0, 0.25, 0.25], [0.75, 0.25, 0.25, 0.25], [0, 0.5, 1 / 3, 0.5], [1 / 3, 0.5, 1 / 3, 0.5], [2 / 3, 0.5, 1 / 3, 0.5]];
    return null;
  }
  function layoutsFor(n, aspect) {
    const L = [['grid', 'Grid', gridOf(n, aspect)]];
    if (n >= 2) { L.push(['rows', 'Rows', rowsOf(n <= 3 ? Array(n).fill(1) : split(n, Math.round(Math.sqrt(n / aspect)) || 1))]); L.push(['cols', 'Columns', colsOf(n <= 3 ? Array(n).fill(1) : split(n, Math.round(Math.sqrt(n * aspect)) || 1))]); }
    if (n >= 3) { L.push(['left', 'Big left', featured(n, 'left', aspect)]); L.push(['top', 'Big top', featured(n, 'top', aspect)]); }
    const m = mosaic(n); if (m) L.push(['mosaic', 'Mosaic', m]);
    return L;
  }

  function sizeOf(o) { const c = CANVAS[o.canvas] || CANVAS.square; return o.canvas === 'custom' ? { w: PW.clamp(Math.round(+o.w || 2000), 64, 10000), h: PW.clamp(Math.round(+o.h || 2000), 64, 10000) } : c; }

  function roundRect(x, X, Y, W, H, r) {
    r = Math.min(r, W / 2, H / 2);
    x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath();
  }

  function render(imgs, o, W, H) {
    const c = PW.createCanvas(W, H), x = c.getContext('2d'), n = imgs.length;
    if (!o.transparent) { x.fillStyle = o.bg; x.fillRect(0, 0, W, H); }
    const L = layoutsFor(n, W / H), lay = (L.find((l) => l[0] === o.layout) || L[0])[2];
    const short = Math.min(W, H), g = (+o.spacing || 0) / 100 * short, m = (+o.margin || 0) / 100 * short, r = (+o.radius || 0) / 100 * short;
    const ax = m - g / 2, ay = m - g / 2, aw = W - 2 * m + g, ah = H - 2 * m + g;
    const fy = o.focus === 'top' ? 0.25 : o.focus === 'bottom' ? 0.75 : 0.5;
    x.imageSmoothingQuality = 'high';
    lay.forEach(([lx, ly, lw, lh], i) => {
      const img = imgs[i]; if (!img) return;
      const X = Math.round(ax + lx * aw + g / 2), Y = Math.round(ay + ly * ah + g / 2);
      const CW = Math.round(ax + (lx + lw) * aw - g / 2) - X, CH = Math.round(ay + (ly + lh) * ah - g / 2) - Y;
      if (CW < 1 || CH < 1) return;
      x.save(); roundRect(x, X, Y, CW, CH, r); x.clip();
      const iw = img.width, ih = img.height;
      if (o.fit === 'fit') {
        const k = Math.min(CW / iw, CH / ih), dw = iw * k, dh = ih * k;
        x.drawImage(img, X + (CW - dw) / 2, Y + (CH - dh) / 2, dw, dh);
      } else {
        const k = Math.max(CW / iw, CH / ih), sw = CW / k, sh = CH / k;
        x.drawImage(img, (iw - sw) / 2, (ih - sh) * fy, sw, sh, X, Y, CW, CH);
      }
      x.restore();
      if (o.border > 0) { x.save(); x.lineWidth = (+o.border) / 100 * short; x.strokeStyle = o.borderColor; roundRect(x, X + x.lineWidth / 2, Y + x.lineWidth / 2, CW - x.lineWidth, CH - x.lineWidth, Math.max(0, r - x.lineWidth / 2)); x.stroke(); x.restore(); }
    });
    return c;
  }

  PW.addStyle('photo-collage', '.collage-layouts .chip-thumb{padding:4px 10px 4px 4px}.collage-thumb{display:block;border-radius:4px;background:var(--paper-2,#f3efe8);color:var(--ink,#1f1c18)}');

  const tool = PW.simpleTool({
    title: 'Drop photos for a collage',
    hint: 'Add 2 to 16 photos. Drag them in the strip to change their places.',
    multiple: true,
    reorder: true,
    combined: true,
    resetLabel: 'set of photos',
    compare: false,
    suffix: '-collage',
    formats: ['jpeg', 'png', 'webp', 'avif'],
    format: 'jpeg',
    quality: 90,
    defaults: { layout: 'grid', canvas: 'square', w: 2000, h: 2000, spacing: 1.2, margin: 1.2, radius: 0, bg: '#ffffff', transparent: false, fit: 'fill', focus: 'center', border: 0, borderColor: '#ffffff' },
    controls: [
      { type: 'custom', render: (st, set) => {
        const wrap = PW.h('div', { class: 'chips collage-layouts' });
        const el = PW.h('div', { class: 'field' }, PW.h('span', { class: 'field-label' }, PW.h('span', { class: 'field-label-text' }, 'Layout')), wrap);
        el._wrap = wrap; el._set = set; return el;
      }, sync: (el, st) => {
        const n = Math.min(16, Math.max(1, st.__n || 4)), z = sizeOf(st), key = n + ':' + z.w + 'x' + z.h;
        if (el._key !== key) {
          el._key = key; PW.clear(el._wrap);
          layoutsFor(n, z.w / z.h).forEach(([v, label, lay]) => {
            const c = PW.createCanvas(40, Math.round(40 * Math.min(1.8, Math.max(0.55, z.h / z.w)))), x = c.getContext('2d');
            x.fillStyle = '#3a342d'; x.globalAlpha = 0.8;
            lay.forEach(([a, b, w, h]) => x.fillRect(a * c.width + 1, b * c.height + 1, w * c.width - 2, h * c.height - 2));
            c.className = 'collage-thumb';
            const btn = PW.h('button', { type: 'button', class: 'chip chip-thumb', title: label }, c, PW.h('span', null, label));
            btn._v = v; btn.addEventListener('click', () => el._set('layout', v));
            el._wrap.appendChild(btn);
          });
        }
        const have = layoutsFor(n, z.w / z.h).some((l) => l[0] === st.layout);
        Array.from(el._wrap.children).forEach((b) => b.classList.toggle('on', b._v === st.layout || (!have && b._v === 'grid')));
      } },
      { type: 'select', key: 'canvas', label: 'Size', options: Object.keys(CANVAS).map((k) => [k, CANVAS[k].label + (k === 'custom' ? '' : ' · ' + CANVAS[k].w + ' × ' + CANVAS[k].h)]) },
      { type: 'row', when: (s) => s.canvas === 'custom', items: [
        { type: 'number', key: 'w', label: 'Width', min: 64, max: 10000, unit: 'px' },
        { type: 'number', key: 'h', label: 'Height', min: 64, max: 10000, unit: 'px' },
      ] },
      { type: 'section', label: 'Spacing' },
      { type: 'slider', key: 'spacing', label: 'Between photos', min: 0, max: 8, step: 0.1, unit: '%', reset: 1.2 },
      { type: 'slider', key: 'margin', label: 'Outer margin', min: 0, max: 12, step: 0.1, unit: '%', reset: 1.2 },
      { type: 'slider', key: 'radius', label: 'Rounded corners', min: 0, max: 20, step: 0.2, unit: '%', reset: 0 },
      { type: 'section', label: 'Look' },
      { type: 'toggle', key: 'transparent', label: 'See-through background', hint: 'Saves as PNG, WebP or AVIF. JPG fills it with white.' },
      { type: 'color', key: 'bg', label: 'Background', when: (s) => !s.transparent, swatches: ['#ffffff', '#000000', '#f6f2eb', '#1f1c18', '#f4d6cc', '#cfe3f0'] },
      { type: 'seg', key: 'fit', label: 'Each photo', options: [['fill', 'Fill its spot'], ['fit', 'Show it whole']] },
      { type: 'seg', key: 'focus', label: 'Keep in view when cropping', when: (s) => s.fit === 'fill', options: [['top', 'Top'], ['center', 'Middle'], ['bottom', 'Bottom']] },
      { type: 'slider', key: 'border', label: 'Photo border', min: 0, max: 4, step: 0.1, unit: '%', reset: 0 },
      { type: 'color', key: 'borderColor', label: 'Border colour', when: (s) => s.border > 0, swatches: ['#ffffff', '#000000', '#e2725b'] },
    ],
    onLoad(api) { api.opts.__n = api.sources.length; if (api.panel) api.panel.refresh(); },
    afterRender(api) { if (api.panel) api.panel.refresh(); },
    process(src, o, ctx) {
      const list = (ctx.sources && ctx.sources.length ? ctx.sources : [src]).slice(0, 16);
      o.__n = list.length;
      const z = sizeOf(o);
      let W = z.w, H = z.h;
      if (!ctx.final) { const k = Math.min(1, 1400 / Math.max(W, H)); W = Math.round(W * k); H = Math.round(H * k); }
      return render(list.map((s) => (s.full || s).canvas), o, W, H);
    },
    caption(src, out, o) {
      const z = sizeOf(o);
      return (o.__n || 1) + ' photos · ' + z.w + ' × ' + z.h + ' px';
    },
    selfTest(t) {
      const PW = t.PW, srcs = [t.small('photo.jpg'), t.small('portrait.jpg'), t.small('photo2.jpg'), t.small('screenshot.png'), t.small('logo.png')];
      const run = (x, n) => PW.runProcess(this, srcs[0], Object.assign({}, this.defaults, x), { scale: 1, final: true, sources: srcs.slice(0, n) });
      return (async () => {
        const res = [];
        for (let n = 1; n <= 9; n++) {
          const L = layoutsFor(n, 1);
          const ok = L.every(([, , lay]) => lay.length === n && lay.every(([a, b, w, h]) => a >= -1e-9 && b >= -1e-9 && a + w <= 1 + 1e-9 && b + h <= 1 + 1e-9));
          const area = L.every(([, , lay]) => Math.abs(lay.reduce((s, r) => s + r[2] * r[3], 0) - 1) < 1e-6);
          if (!ok || !area) res.push({ name: n + ' photos: every layout fills the page with ' + n + ' spots', ok: false });
        }
        res.push({ name: 'every layout for 1 to 9 photos has the right spots and no gaps or overlaps', ok: !res.length });
        const sq = await run({}, 4), st = await run({ canvas: 'story', layout: 'left' }, 5);
        const cu = await run({ canvas: 'custom', w: 640, h: 480, transparent: true, margin: 5 }, 3);
        const cd = PW.getData(cu).data;
        const gapPx = await run({ spacing: 4, margin: 0, bg: '#ff0000' }, 2), gd = PW.getData(gapPx).data, mid = (1080 * 2160 + 1080) * 4;
        res.push({ name: 'square is 2160 × 2160', ok: sq.width === 2160 && sq.height === 2160 });
        res.push({ name: 'story is 1440 × 2560', ok: st.width === 1440 && st.height === 2560 });
        res.push({ name: 'transparent margin stays see-through', ok: cu.width === 640 && cd[3] === 0 });
        res.push({ name: 'the gap between two photos shows the background', ok: gd[mid] === 255 && gd[mid + 1] === 0 && gd[mid + 2] === 0, info: Array.from(gd.slice(mid, mid + 4)).join(',') });
        return res;
      })();
    },
  });
  tool.layoutsFor = layoutsFor;
  PW.define('photo-collage', tool);
})(window.PW);
