/* Passport Photo Maker: crop a photo to passport and visa sizes (2 × 2 in, 35 × 45 mm, 50 × 70 mm
 * or any size), line the head up with a guide, make a plain wall behind you pure white or light
 * grey, and save one photo at print resolution or a print sheet (4 × 6 in, A4, Letter) with cut
 * lines, as JPG or PNG with the right DPI written in, or as a PDF at the exact paper size. */
(function (PW) {
  'use strict';

  const MM = 25.4;
  // head = chin to top of hair, from the published rules. Always check the current rules before printing.
  const SIZES = {
    us: { label: '2 × 2 in · US passport and visa', w: 50.8, h: 50.8, head: [25.4, 34.9] },
    eu: { label: '35 × 45 mm · EU, Schengen, Australia', w: 35, h: 45, head: [32, 36] },
    uk: { label: '35 × 45 mm · UK', w: 35, h: 45, head: [29, 34] },
    ca: { label: '50 × 70 mm · Canada passport', w: 50, h: 70, head: [31, 36] },
    custom: { label: 'Other size', w: 35, h: 45, head: [30, 35] },
  };
  const SHEETS = { '4x6': { label: '4 × 6 in (10 × 15 cm)', w: 152.4, h: 101.6 }, a4: { label: 'A4', w: 210, h: 297 }, letter: { label: 'US Letter', w: 215.9, h: 279.4 } };
  const BGS = [['keep', 'Keep'], ['#ffffff', 'White'], ['#f2f2f2', 'Off-white'], ['#dcdcdc', 'Light grey'], ['#d6e6f5', 'Light blue']];

  function sizeOf(o) {
    const s = SIZES[o.size] || SIZES.us;
    if (o.size !== 'custom') return s;
    const w = PW.clamp(+o.wMM || 35, 10, 150), h = PW.clamp(+o.hMM || 45, 10, 150);
    const hp = PW.clamp(+o.headPct || 75, 20, 95) / 100;
    return { label: 'Other', w, h, head: [h * hp - 2, h * hp + 2] };
  }

  /* ---------- the photo inside the frame ---------- */
  function drawPhoto(img, o, W, H) {
    const c = PW.createCanvas(W, H), x = c.getContext('2d');
    x.fillStyle = o.bg === 'keep' ? '#ffffff' : o.bg; x.fillRect(0, 0, W, H);
    const iw = img.width, ih = img.height, a = W / H;
    let cw = iw, ch = iw / a; if (ch > ih) { ch = ih; cw = ih * a; }
    const z = PW.clamp(+o.zoom || 100, 20, 800) / 100; cw /= z; ch /= z;
    const cx = iw / 2 + (+o.moveX || 0) / 100 * iw, cy = ih / 2 + (+o.moveY || 0) / 100 * ih;
    x.save();
    x.translate(W / 2, H / 2); x.rotate((+o.tilt || 0) * Math.PI / 180); x.scale(W / cw, H / ch); x.translate(-cx, -cy);
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, 0, 0);
    x.restore();
    if (o.bg !== 'keep') plainBackground(c, o.bg, +o.tol || 28);
    return c;
  }

  /** Make the wall behind the person one plain colour: flood fill from the top and side edges. */
  function plainBackground(c, colour, tol) {
    const W = c.width, H = c.height, d = PW.getData(c), p = d.data, n = W * H;
    // the wall colour: median of the top row
    const tops = []; for (let x = 0; x < W; x += Math.max(1, W >> 6)) tops.push([p[x * 4], p[x * 4 + 1], p[x * 4 + 2]]);
    const med = [0, 1, 2].map((k) => tops.map((t) => t[k]).sort((a, b) => a - b)[tops.length >> 1]);
    const t2 = tol * tol * 3;
    const near = (i) => { const r = p[i * 4] - med[0], g = p[i * 4 + 1] - med[1], b = p[i * 4 + 2] - med[2]; return r * r + g * g + b * b <= t2; };
    const mask = new Uint8Array(n), stack = [];
    const seed = (i) => { if (!mask[i] && near(i)) { mask[i] = 1; stack.push(i); } };
    for (let x = 0; x < W; x++) seed(x);
    for (let y = 0; y < Math.round(H * 0.7); y++) { seed(y * W); seed(y * W + W - 1); }
    while (stack.length) {
      const i = stack.pop(), x = i % W, y = (i / W) | 0;
      if (x > 0) seed(i - 1); if (x < W - 1) seed(i + 1); if (y > 0) seed(i - W); if (y < H - 1) seed(i + W);
    }
    // soft edge: blur the mask a little and blend
    const m = new Float32Array(n); for (let i = 0; i < n; i++) m[i] = mask[i];
    const r = Math.max(1, Math.round(Math.min(W, H) / 400)), tmp = new Float32Array(n);
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < H; y++) { let acc = 0; const row = y * W; for (let x = -r; x <= r; x++) acc += m[row + PW.clamp(x, 0, W - 1)];
        for (let x = 0; x < W; x++) { tmp[row + x] = acc / (2 * r + 1); acc += m[row + Math.min(x + r + 1, W - 1)] - m[row + Math.max(x - r, 0)]; } }
      for (let x = 0; x < W; x++) { let acc = 0; for (let y = -r; y <= r; y++) acc += tmp[PW.clamp(y, 0, H - 1) * W + x];
        for (let y = 0; y < H; y++) { m[y * W + x] = acc / (2 * r + 1); acc += tmp[Math.min(y + r + 1, H - 1) * W + x] - tmp[Math.max(y - r, 0) * W + x]; } }
    }
    const rgb = PW.hexToRgb ? PW.hexToRgb(colour) : { r: parseInt(colour.slice(1, 3), 16), g: parseInt(colour.slice(3, 5), 16), b: parseInt(colour.slice(5, 7), 16) };
    for (let i = 0; i < n; i++) {
      const k = mask[i] ? 1 : m[i] * 0.9; if (k <= 0) continue;
      p[i * 4] += (rgb.r - p[i * 4]) * k; p[i * 4 + 1] += (rgb.g - p[i * 4 + 1]) * k; p[i * 4 + 2] += (rgb.b - p[i * 4 + 2]) * k;
    }
    PW.putData(d, c);
  }

  /** Where the top of the head and the chin should be, in pixels from the top. */
  function headLines(s, H) {
    const head = (s.head[0] + s.head[1]) / 2, k = H / s.h;
    const top = (s.h - head) * 0.42;
    return { top: top * k, chin: (top + head) * k, min: s.head[0] * k, max: s.head[1] * k };
  }
  function drawGuide(c, s) {
    const x = c.getContext('2d'), W = c.width, H = c.height, g = headLines(s, H);
    x.save();
    x.strokeStyle = 'rgba(214,60,40,0.9)'; x.lineWidth = Math.max(1.5, W / 250); x.setLineDash([W / 40, W / 60]);
    [g.top, g.chin].forEach((y) => { x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); });
    x.setLineDash([]);
    x.strokeStyle = 'rgba(214,60,40,0.55)';
    const hh = g.chin - g.top;
    x.beginPath(); x.ellipse(W / 2, g.top + hh / 2, hh * 0.36, hh / 2, 0, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.moveTo(W / 2, 0); x.lineTo(W / 2, H); x.globalAlpha = 0.35; x.stroke();
    x.globalAlpha = 1; x.fillStyle = 'rgba(214,60,40,0.95)'; x.font = '600 ' + Math.round(W / 26) + 'px system-ui, sans-serif';
    x.fillText('Top of head', W * 0.03, g.top - W / 70); x.fillText('Chin', W * 0.03, g.chin - W / 70);
    x.restore();
  }

  /* ---------- print sheets ---------- */
  function sheetPlan(s, o) {
    const sh = SHEETS[o.layout]; if (!sh) return null;
    const pw = sh.w, ph = sh.h, g = PW.clamp(+o.gap || 0, 0, 10);
    // the most photos that fit, then the roomiest margin and gap that still fit that many
    const tries = [[4, g], [2, Math.min(g, 1)], [1, Math.min(g, 0.5)], [0, 0]].map(([m, gap]) => {
      const cols = Math.max(0, Math.floor((pw - 2 * m + gap) / (s.w + gap))), rows = Math.max(0, Math.floor((ph - 2 * m + gap) / (s.h + gap)));
      return { m, gap, cols, rows, n: cols * rows };
    });
    const most = Math.max(...tries.map((t) => t.n));
    const t = tries.find((x) => x.n === most);
    if (!most) return { pw, ph, cols: 0, rows: 0, gap: 0, n: 0, ox: 0, oy: 0 };
    return { pw, ph, cols: t.cols, rows: t.rows, gap: t.gap, n: most, ox: (pw - t.cols * s.w - (t.cols - 1) * t.gap) / 2, oy: (ph - t.rows * s.h - (t.rows - 1) * t.gap) / 2 };
  }
  function drawSheet(photo, s, plan, dpi, cut) {
    const k = dpi / MM, W = Math.round(plan.pw * k), H = Math.round(plan.ph * k);
    const c = PW.createCanvas(W, H), x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H);
    for (let r = 0; r < plan.rows; r++) for (let q = 0; q < plan.cols; q++) {
      const px = Math.round((plan.ox + q * (s.w + plan.gap)) * k), py = Math.round((plan.oy + r * (s.h + plan.gap)) * k);
      x.drawImage(photo, px, py, Math.round(s.w * k), Math.round(s.h * k));
      if (cut) { x.strokeStyle = '#9a9a9a'; x.lineWidth = Math.max(1, dpi / 300); x.strokeRect(px - 0.5, py - 0.5, Math.round(s.w * k) + 1, Math.round(s.h * k) + 1); }
    }
    return c;
  }

  /* ---------- writing the DPI into the file ---------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  function withDpi(u, fmt, dpi) {
    if (fmt === 'jpeg' && u[0] === 0xff && u[1] === 0xd8) {
      if (u[2] === 0xff && u[3] === 0xe0 && u[6] === 0x4a && u[7] === 0x46 && u[8] === 0x49 && u[9] === 0x46) {
        const o = new Uint8Array(u); o[13] = 1; o[14] = dpi >> 8; o[15] = dpi & 255; o[16] = dpi >> 8; o[17] = dpi & 255; return o;
      }
      const app0 = [0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 1, dpi >> 8, dpi & 255, dpi >> 8, dpi & 255, 0, 0];
      const o = new Uint8Array(u.length + app0.length); o.set(u.subarray(0, 2)); o.set(app0, 2); o.set(u.subarray(2), 2 + app0.length); return o;
    }
    if (fmt === 'png' && u[1] === 0x50) {
      const ppm = Math.round(dpi / 0.0254), chunk = new Uint8Array(21), dv = new DataView(chunk.buffer);
      dv.setUint32(0, 9); chunk.set([0x70, 0x48, 0x59, 0x73], 4); dv.setUint32(8, ppm); dv.setUint32(12, ppm); chunk[16] = 1;
      dv.setUint32(17, crc32(chunk.subarray(4, 17)));
      const at = 8 + 25; // after the signature and IHDR
      const o = new Uint8Array(u.length + 21); o.set(u.subarray(0, at)); o.set(chunk, at); o.set(u.subarray(at), at + 21); return o;
    }
    return u;
  }

  async function makePdf(canvas, wMM, hMM, q) {
    const L = await PW.lib('pdflib'), doc = await L.PDFDocument.create();
    const jpg = await PW.encode(canvas, 'jpeg', { quality: Math.max(0.85, q) });
    const img = await doc.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
    const page = doc.addPage([wMM / MM * 72, hMM / MM * 72]);
    page.drawImage(img, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
    doc.setTitle('Passport photos'); doc.setProducer('PocketNimbus');
    return new Blob([await doc.save()], { type: 'application/pdf' });
  }

  const tool = PW.simpleTool({
    title: 'Drop a photo for your passport',
    hint: 'A clear, straight-on photo against a plain light wall works best.',
    compare: false,
    previewMax: 2400,
    suffix: '-passport',
    formats: ['jpeg', 'png', 'pdf'],
    format: 'jpeg',
    quality: 95,
    defaults: { size: 'us', wMM: 35, hMM: 45, headPct: 75, zoom: 100, moveX: 0, moveY: 0, tilt: 0, guide: true, bg: 'keep', tol: 28,
      layout: 'single', dpi: 300, gap: 2, cut: true },
    controls: [
      { type: 'select', key: 'size', label: 'Photo size', options: Object.keys(SIZES).map((k) => [k, SIZES[k].label]) },
      { type: 'row', when: (s) => s.size === 'custom', items: [
        { type: 'number', key: 'wMM', label: 'Width', min: 10, max: 150, unit: 'mm' },
        { type: 'number', key: 'hMM', label: 'Height', min: 10, max: 150, unit: 'mm' },
      ] },
      { type: 'slider', key: 'headPct', label: 'Head height', min: 20, max: 95, unit: '%', reset: 75, when: (s) => s.size === 'custom', hint: 'Chin to the top of the hair, as a share of the photo height.' },
      { type: 'note', text: (s) => { const z = sizeOf(s); return 'Head from chin to top of hair: ' + z.head[0].toFixed(0) + ' to ' + z.head[1].toFixed(0) + ' mm. Rules change, so check your country\'s current rules before you print.'; } },
      { type: 'section', label: 'Line up your face' },
      { type: 'slider', key: 'zoom', label: 'Zoom', min: 20, max: 800, unit: '%', reset: 100 },
      { type: 'slider', key: 'moveX', label: 'Move left or right', min: -50, max: 50, step: 0.2, unit: '%', reset: 0 },
      { type: 'slider', key: 'moveY', label: 'Move up or down', min: -50, max: 50, step: 0.2, unit: '%', reset: 0 },
      { type: 'slider', key: 'tilt', label: 'Straighten', min: -15, max: 15, step: 0.1, unit: '°', reset: 0 },
      { type: 'toggle', key: 'guide', label: 'Show the head guide', hint: 'Put the top of the hair on the top line and the chin on the lower line. The guide is never saved.' },
      { type: 'section', label: 'Background' },
      { type: 'chips', key: 'bg', label: 'Behind you', options: BGS.map(([v, l]) => ({ value: v, label: l, swatch: v === 'keep' ? null : v })) },
      { type: 'slider', key: 'tol', label: 'How much of the wall to change', min: 5, max: 80, reset: 28, when: (s) => s.bg !== 'keep', hint: 'Raise it if patches of wall are left, lower it if your hair or face changes colour.' },
      { type: 'section', label: 'Print' },
      { type: 'chips', key: 'layout', label: 'Save', options: [['single', 'One photo'], ['4x6', 'Sheet 4 × 6 in'], ['a4', 'Sheet A4'], ['letter', 'Sheet Letter']].map(([v, l]) => ({ value: v, label: l })) },
      { type: 'seg', key: 'dpi', label: 'Resolution', options: [[300, '300 DPI'], [600, '600 DPI']] },
      { type: 'slider', key: 'gap', label: 'Space between photos', min: 0, max: 10, step: 0.5, unit: 'mm', reset: 2, when: (s) => s.layout !== 'single' },
      { type: 'toggle', key: 'cut', label: 'Cut lines', when: (s) => s.layout !== 'single' },
      { type: 'note', text: 'Print at 100% or "actual size", not "fit to page", so the photos come out the right size. PDF keeps the exact paper size.' },
    ],
    process(src, o, ctx) {
      const s = sizeOf(o), full = src.full || src;
      if (!ctx.final) {
        const H = 720, W = Math.round(H * s.w / s.h);
        const ph = drawPhoto(src.canvas, o, W, H);
        if (o.layout === 'single') { if (o.guide) drawGuide(ph, s); return ph; }
        const plan = sheetPlan(s, o); const k = 1400 / Math.max(plan.pw, plan.ph) * MM;
        return drawSheet(ph, s, plan, k, o.cut);
      }
      const dpi = +o.dpi || 300, W = Math.round(s.w / MM * dpi), H = Math.round(s.h / MM * dpi);
      const photo = drawPhoto(full.canvas, o, W, H);
      const plan = o.layout === 'single' ? null : sheetPlan(s, o);
      const out = plan ? drawSheet(photo, s, plan, dpi, o.cut) : photo;
      // in the real export (ctx.api is set) the file is made here, so the DPI can be written into it
      const ex = ctx.ex || {}, fmt = ctx.api ? ex.format : null;
      if (fmt === 'pdf') return makePdf(out, plan ? plan.pw : s.w, plan ? plan.ph : s.h, (ex.quality || 95) / 100);
      if (fmt === 'jpeg' || fmt === 'png') {
        return PW.encode(out, fmt, { quality: (ex.quality || 95) / 100 }).then(async (b) => new Blob([withDpi(new Uint8Array(await b.arrayBuffer()), fmt, dpi)], { type: b.type }));
      }
      return out;
    },
    caption(src, out, o) {
      const s = sizeOf(o), plan = o.layout === 'single' ? null : sheetPlan(s, o), dpi = +o.dpi || 300;
      const px = Math.round(s.w / MM * dpi) + ' × ' + Math.round(s.h / MM * dpi) + ' px';
      if (plan && !plan.n) return 'This photo size is too big for ' + SHEETS[o.layout].label + ' paper';
      if (!plan) return s.w + ' × ' + s.h + ' mm · ' + px + ' at ' + dpi + ' DPI';
      const tight = plan.n > 1 && plan.gap < (+o.gap || 0) ? ', spaced ' + plan.gap + ' mm apart so they all fit' : '';
      return plan.n + ' photos of ' + s.w + ' × ' + s.h + ' mm on ' + SHEETS[o.layout].label + ' paper' + tight;
    },
    selfTest(t) {
      const PW = t.PW, s = t.small('portrait.jpg', 600);
      const run = (x, ex) => PW.runProcess(this, s, Object.assign({}, this.defaults, x), { scale: 1, final: true, ex: ex || { format: 'canvas' }, api: {} });
      return (async () => {
        const us = await run({});
        const eu = await run({ size: 'eu', dpi: 600 });
        const sheet = await run({ layout: '4x6' });
        const a4 = await run({ size: 'eu', layout: 'a4' });
        const jpg = await run({}, { format: 'jpeg', quality: 90 }), ju = await t.blobBytes(jpg);
        const png = await run({}, { format: 'png' }), pu = await t.blobBytes(png);
        const pdf = await run({ layout: '4x6' }, { format: 'pdf', quality: 90 });
        const L = await PW.lib('pdflib'), pd = await L.PDFDocument.load(await t.blobBytes(pdf)), pg = pd.getPage(0);
        const white = await run({ bg: '#ffffff', tol: 40 }), wd = PW.getData(white).data;
        const plan = sheetPlan(SIZES.us, { layout: '4x6', gap: 2 });
        const hasPhys = (() => { for (let i = 8; i < 60; i++) if (pu[i] === 0x70 && pu[i + 1] === 0x48 && pu[i + 2] === 0x59 && pu[i + 3] === 0x73) return true; return false; })();
        return [
          { name: '2 × 2 in at 300 DPI is 600 × 600 px', ok: us.width === 600 && us.height === 600, info: us.width + 'x' + us.height },
          { name: '35 × 45 mm at 600 DPI is 827 × 1063 px', ok: eu.width === 827 && eu.height === 1063, info: eu.width + 'x' + eu.height },
          { name: '4 × 6 in sheet holds 6 US photos at 1800 × 1200 px', ok: sheet.width === 1800 && sheet.height === 1200 && plan.n === 6, info: sheet.width + 'x' + sheet.height + ', ' + plan.n },
          { name: 'A4 sheet is 2480 × 3508 px', ok: a4.width === 2480 && a4.height === 3508 },
          { name: 'JPG says 300 DPI', ok: ju[13] === 1 && (ju[14] << 8 | ju[15]) === 300 },
          { name: 'PNG has a pHYs chunk', ok: hasPhys },
          { name: 'PDF page is 6 × 4 in', ok: Math.abs(pg.getWidth() - 432) < 0.5 && Math.abs(pg.getHeight() - 288) < 0.5, info: pg.getWidth() + 'x' + pg.getHeight() },
          { name: 'white background makes the top corner white', ok: wd[0] === 255 && wd[1] === 255 && wd[2] === 255, info: wd.slice(0, 3).join(',') },
        ];
      })();
    },
  });
  tool.sizes = SIZES;
  PW.define('passport-photo', tool);
})(window.PW);
