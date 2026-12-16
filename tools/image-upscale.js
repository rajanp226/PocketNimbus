/* Image Upscaler: make a small picture 2, 3 or 4 times bigger, or a set width, and keep it crisp.
 * Photos and drawings use Lanczos-3 resampling (sharper than the browser's own scaling), an optional
 * pass that softens JPG blocks first, and edge-aware sharpening at the new size. Pixel art uses
 * Scale2x / Scale3x, which grow hard-edged art without blur. Runs on this device; it does not invent
 * detail the way online AI upscalers claim to. */
(function (PW) {
  'use strict';

  const MAX_SIDE = 16384, MAX_AREA = 32e6; // about 32 megapixels: what a phone can hold in memory

  /* ---------- Lanczos-3, separable, premultiplied alpha ---------- */
  function sinc(x) { if (x === 0) return 1; x *= Math.PI; return Math.sin(x) / x; }
  function weights(srcN, dstN) {
    const scale = dstN / srcN, sup = scale < 1 ? 3 / scale : 3, fs = scale < 1 ? scale : 1;
    const out = new Array(dstN);
    for (let i = 0; i < dstN; i++) {
      const c = (i + 0.5) / scale - 0.5;
      const a = Math.max(0, Math.ceil(c - sup)), b = Math.min(srcN - 1, Math.floor(c + sup));
      const w = new Float32Array(b - a + 1); let sum = 0;
      for (let j = a; j <= b; j++) { const x = (j - c) * fs; const v = Math.abs(x) < 3 ? sinc(x) * sinc(x / 3) : 0; w[j - a] = v; sum += v; }
      if (sum) for (let k = 0; k < w.length; k++) w[k] /= sum;
      out[i] = { a, w };
    }
    return out;
  }
  /** Resample RGBA bytes (sw x sh) to dw x dh. Returns RGBA bytes. */
  function lanczos(src, sw, sh, dw, dh) {
    const P = new Float32Array(sw * sh * 4);
    for (let i = 0; i < sw * sh; i++) { const a = src[i * 4 + 3] / 255; P[i * 4] = src[i * 4] * a; P[i * 4 + 1] = src[i * 4 + 1] * a; P[i * 4 + 2] = src[i * 4 + 2] * a; P[i * 4 + 3] = src[i * 4 + 3]; }
    const WX = weights(sw, dw), WY = weights(sh, dh);
    const T = new Float32Array(dw * sh * 4);
    for (let y = 0; y < sh; y++) {
      const row = y * sw * 4, orow = y * dw * 4;
      for (let x = 0; x < dw; x++) {
        const { a, w } = WX[x]; let r = 0, g = 0, b = 0, al = 0;
        for (let k = 0; k < w.length; k++) { const p = row + (a + k) * 4, v = w[k]; r += P[p] * v; g += P[p + 1] * v; b += P[p + 2] * v; al += P[p + 3] * v; }
        const o = orow + x * 4; T[o] = r; T[o + 1] = g; T[o + 2] = b; T[o + 3] = al;
      }
    }
    const O = new Uint8ClampedArray(dw * dh * 4);
    for (let y = 0; y < dh; y++) {
      const { a, w } = WY[y], orow = y * dw * 4;
      for (let x = 0; x < dw; x++) {
        let r = 0, g = 0, b = 0, al = 0;
        for (let k = 0; k < w.length; k++) { const p = ((a + k) * dw + x) * 4, v = w[k]; r += T[p] * v; g += T[p + 1] * v; b += T[p + 2] * v; al += T[p + 3] * v; }
        const o = orow + x * 4;
        al = al < 0 ? 0 : al > 255 ? 255 : al;
        const inv = al > 0.5 ? 255 / al : 0;
        O[o] = r * inv; O[o + 1] = g * inv; O[o + 2] = b * inv; O[o + 3] = al;
      }
    }
    return O;
  }

  /* ---------- blur of one float plane (three box passes) ---------- */
  function boxBlur(p, w, h, r, tmp) {
    if (r < 1) return;
    const inv = 1 / (2 * r + 1);
    for (let y = 0; y < h; y++) {
      const row = y * w; let acc = 0;
      for (let x = -r - 1; x < r; x++) acc += p[row + (x < 0 ? 0 : x > w - 1 ? w - 1 : x)];
      for (let x = 0; x < w; x++) { acc += p[row + Math.min(x + r, w - 1)] - p[row + Math.max(x - r - 1, 0)]; tmp[row + x] = acc * inv; }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let y = -r - 1; y < r; y++) acc += tmp[(y < 0 ? 0 : y > h - 1 ? h - 1 : y) * w + x];
      for (let y = 0; y < h; y++) { acc += tmp[Math.min(y + r, h - 1) * w + x] - tmp[Math.max(y - r - 1, 0) * w + x]; p[y * w + x] = acc * inv; }
    }
  }
  function gauss(p, w, h, sigma) {
    const tmp = new Float32Array(w * h);
    const wIdeal = Math.sqrt(12 * sigma * sigma / 3 + 1); let wl = Math.floor(wIdeal); if (wl % 2 === 0) wl--;
    const m = Math.round((12 * sigma * sigma - 3 * wl * wl - 12 * wl - 9) / (-4 * wl - 4));
    for (let i = 0; i < 3; i++) boxBlur(p, w, h, Math.max(0, ((i < m ? wl : wl + 2) - 1) / 2), tmp);
  }

  /** Soften JPG blocks and noise a little before enlarging (bytes in, bytes out). */
  function soften(d, w, h, strength) {
    const n = w * h, out = new Uint8ClampedArray(d);
    for (let c = 0; c < 3; c++) {
      const p = new Float32Array(n); for (let i = 0; i < n; i++) p[i] = d[i * 4 + c];
      const b = new Float32Array(p); gauss(b, w, h, 0.9);
      for (let i = 0; i < n; i++) { const diff = Math.abs(p[i] - b[i]); const k = strength * (diff < 12 ? 1 : diff < 30 ? (30 - diff) / 18 : 0); out[i * 4 + c] = p[i] + (b[i] - p[i]) * k; }
    }
    return out;
  }

  /** Edge-aware unsharp mask on brightness only, so colours never fringe. Works on RGBA bytes in place. */
  function sharpen(F, w, h, amount, sigma) {
    if (amount <= 0) return;
    const n = w * h, L = new Float32Array(n);
    for (let i = 0; i < n; i++) L[i] = 0.299 * F[i * 4] + 0.587 * F[i * 4 + 1] + 0.114 * F[i * 4 + 2];
    const B = new Float32Array(L); gauss(B, w, h, sigma);
    for (let i = 0; i < n; i++) {
      let d = L[i] - B[i]; const ad = Math.abs(d);
      if (ad < 1.5) continue; // leave flat areas and fine noise alone
      d *= amount * (ad < 4 ? (ad - 1.5) / 2.5 : 1);
      d = d > 60 ? 60 : d < -60 ? -60 : d; // no halos
      F[i * 4] += d; F[i * 4 + 1] += d; F[i * 4 + 2] += d;
    }
  }

  /* ---------- pixel art: Scale2x and Scale3x ---------- */
  function scale2x(u, w, h) {
    const o = new Uint32Array(w * h * 4), W = w * 2;
    const at = (x, y) => u[(y < 0 ? 0 : y >= h ? h - 1 : y) * w + (x < 0 ? 0 : x >= w ? w - 1 : x)];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const P = u[y * w + x], A = at(x, y - 1), B = at(x + 1, y), C = at(x - 1, y), D = at(x, y + 1);
      const i = y * 2 * W + x * 2;
      o[i] = C === A && C !== D && A !== B ? A : P;
      o[i + 1] = A === B && A !== C && B !== D ? B : P;
      o[i + W] = D === C && D !== B && C !== A ? C : P;
      o[i + W + 1] = B === D && B !== A && D !== C ? D : P;
    }
    return o;
  }
  function scale3x(u, w, h) {
    const o = new Uint32Array(w * h * 9), W = w * 3;
    const at = (x, y) => u[(y < 0 ? 0 : y >= h ? h - 1 : y) * w + (x < 0 ? 0 : x >= w ? w - 1 : x)];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const A = at(x - 1, y - 1), B = at(x, y - 1), C = at(x + 1, y - 1), D = at(x - 1, y), E = u[y * w + x], F = at(x + 1, y), G = at(x - 1, y + 1), H = at(x, y + 1), I = at(x + 1, y + 1);
      const i = y * 3 * W + x * 3;
      const db = D === B && D !== H && B !== F, bf = B === F && B !== D && F !== H, dh = D === H && D !== B && H !== F, hf = H === F && H !== D && F !== B;
      o[i] = db ? D : E;
      o[i + 1] = (db && E !== C) || (bf && E !== A) ? B : E;
      o[i + 2] = bf ? F : E;
      o[i + W] = (db && E !== G) || (dh && E !== A) ? D : E;
      o[i + W + 1] = E;
      o[i + W + 2] = (bf && E !== I) || (hf && E !== C) ? F : E;
      o[i + 2 * W] = dh ? D : E;
      o[i + 2 * W + 1] = (dh && E !== I) || (hf && E !== G) ? H : E;
      o[i + 2 * W + 2] = hf ? F : E;
    }
    return o;
  }
  function pixelArt(canvas, factor) {
    const d = PW.getData(canvas);
    let w = d.width, h = d.height, u = new Uint32Array(d.data.buffer.slice(0));
    const steps = factor === 3 ? [3] : factor === 2 ? [2] : factor === 4 ? [2, 2] : null;
    if (!steps) { // any other size: nearest neighbour
      const c = PW.createCanvas(Math.round(w * factor), Math.round(h * factor)), x = c.getContext('2d');
      x.imageSmoothingEnabled = false; x.drawImage(canvas, 0, 0, c.width, c.height); return c;
    }
    for (const s of steps) { u = s === 2 ? scale2x(u, w, h) : scale3x(u, w, h); w *= s; h *= s; }
    const out = PW.newImageData(w, h); out.data.set(new Uint8ClampedArray(u.buffer)); return PW.putData(out);
  }

  /** The output size for a source of sw x sh, before the browser limits. */
  function target(sw, sh, o) {
    let k = o.by === 'width' ? Math.max(1, +o.width || sw) / sw : +o.factor || 2;
    const lim = Math.min(MAX_SIDE / (sw * k), MAX_SIDE / (sh * k), Math.sqrt(MAX_AREA / (sw * k * sh * k)));
    const limited = lim < 1; if (limited) k *= lim;
    return { w: Math.max(1, Math.round(sw * k)), h: Math.max(1, Math.round(sh * k)), k, limited };
  }

  function upscale(canvas, o, k) {
    const sw = canvas.width, sh = canvas.height;
    const dw = Math.max(1, Math.round(sw * k)), dh = Math.max(1, Math.round(sh * k));
    if (o.kind === 'pixel') {
      const whole = Math.abs(k - Math.round(k)) < 1e-6 ? Math.round(k) : k;
      const c = pixelArt(canvas, whole);
      return c.width === dw && c.height === dh ? c : PW.cloneCanvas(c, dw, dh);
    }
    const d = PW.getData(canvas);
    const srcBytes = o.denoise ? soften(d.data, sw, sh, o.kind === 'photo' ? 0.8 : 0.5) : d.data;
    const F = lanczos(srcBytes, sw, sh, dw, dh);
    const amt = (+o.sharpen || 0) / 100 * (o.kind === 'drawing' ? 1.6 : 1.1);
    sharpen(F, dw, dh, amt, Math.max(0.6, Math.min(3, k * 0.55)));
    const out = PW.newImageData(dw, dh); out.data.set(F);
    return PW.putData(out);
  }

  const tool = PW.simpleTool({
    title: 'Drop images to upscale',
    hint: 'Small photos, logos, drawings or pixel art. They are made 2, 3 or 4 times bigger on this device.',
    multiple: true,
    previewMax: 1200,
    suffix: '-upscaled',
    formats: ['png', 'jpeg', 'webp', 'avif', 'source'],
    format: 'png',
    quality: 92,
    defaults: { by: 'factor', factor: 2, width: 2000, kind: 'photo', sharpen: 45, denoise: true },
    controls: [
      { type: 'seg', key: 'by', label: 'Upscale by', options: [['factor', 'Times'], ['width', 'Width']] },
      { type: 'seg', key: 'factor', label: 'Make it', when: (s) => s.by === 'factor', options: [[2, '2×'], [3, '3×'], [4, '4×']] },
      { type: 'number', key: 'width', label: 'New width', min: 1, unit: 'px', when: (s) => s.by === 'width', hint: 'The height follows the picture shape.' },
      { type: 'section', label: 'Picture type' },
      { type: 'seg', key: 'kind', label: 'This is', options: [['photo', 'Photo'], ['drawing', 'Logo or text'], ['pixel', 'Pixel art']] },
      { type: 'note', text: (s) => ({
        photo: 'Smooth, natural detail with gentle sharpening.',
        drawing: 'Crisper edges for logos, icons, screenshots and scanned text.',
        pixel: 'Keeps hard pixel edges and smooths the steps on diagonals (Scale2x and Scale3x).' })[s.kind] },
      { type: 'slider', key: 'sharpen', label: 'Sharpen', min: 0, max: 100, unit: '%', reset: 45, when: (s) => s.kind !== 'pixel' },
      { type: 'toggle', key: 'denoise', label: 'Clean up JPG blocks first', hint: 'Softens the square blocks and speckles that small JPG files have, so they are not made bigger too.', when: (s) => s.kind !== 'pixel' },
      { type: 'note', text: 'This makes pictures bigger and sharper but cannot add detail that was never in the photo.' },
    ],
    process(src, o, ctx) {
      const full = src.full || src;
      const t = target(full.width, full.height, o);
      if (ctx.final) return upscale(full.canvas, o, t.k);
      // preview: upscale the preview image by the same factor, shrinking it first if the result would not fit the screen
      let base = src.canvas; const k = t.k, outLong = Math.max(src.width, src.height) * k;
      if (outLong > 1800) { const s = 1800 / outLong; base = PW.cloneCanvas(base, Math.max(1, Math.round(base.width * s)), Math.max(1, Math.round(base.height * s))); }
      return upscale(base, o, k);
    },
    caption(src, out, o) {
      const t = target(src.width, src.height, o);
      return src.name + ' · ' + src.width + ' × ' + src.height + ' → ' + t.w + ' × ' + t.h + (t.limited ? ' (largest size a browser can save)' : '');
    },
    selfTest(t) {
      const PW = t.PW, s = t.small('photo.jpg', 200);
      const run = (x, src) => PW.runProcess(this, src || s, Object.assign({}, this.defaults, x), { scale: 1, final: true });
      // 3x3 checker of hard pixels for pixel art
      const px = PW.createCanvas(4, 4), pd = PW.getData(px);
      for (let i = 0; i < 16; i++) { const on = (i % 4) >= 2; pd.data.set(on ? [255, 0, 0, 255] : [255, 255, 255, 255], i * 4); }
      PW.putData(pd, px);
      const art = PW.makeSource(px, 'art.png');
      return (async () => {
        const two = await run({ factor: 2 });
        const four = await run({ factor: 4, kind: 'drawing' });
        const wide = await run({ by: 'width', width: 500 });
        const p2 = await run({ factor: 2, kind: 'pixel' }, art), p3 = await run({ factor: 3, kind: 'pixel' }, art);
        const pv = PW.getData(p3).data, colours = new Set();
        for (let i = 0; i < pv.length; i += 4) colours.add(pv[i] + ',' + pv[i + 1] + ',' + pv[i + 2]);
        // upscaled then shrunk back should match the original closely
        const back = PW.cloneCanvas(two, s.width, s.height);
        const crisp = await run({ factor: 2, sharpen: 0, denoise: false });
        const browser = PW.cloneCanvas(s.canvas, s.width * 2, s.height * 2);
        const edge = (c) => { const d = PW.getData(c).data, w = c.width; let e = 0; for (let y = 1; y < c.height - 1; y += 2) for (let x = 1; x < w - 1; x += 2) { const i = (y * w + x) * 4; e += Math.abs(d[i] - d[i + 4]) + Math.abs(d[i] - d[i + w * 4]); } return e; };
        return [
          { name: '2x doubles both sides', ok: two.width === s.width * 2 && two.height === s.height * 2, info: two.width + 'x' + two.height },
          { name: '4x makes it four times bigger', ok: four.width === s.width * 4 && four.height === s.height * 4 },
          { name: 'set width keeps the shape', ok: wide.width === 500 && Math.abs(wide.height - Math.round(500 * s.height / s.width)) <= 1, info: wide.width + 'x' + wide.height },
          { name: 'pixel art stays hard-edged (2x and 3x)', ok: p2.width === 8 && p3.width === 12 && colours.size === 2, info: colours.size + ' colours' },
          { name: 'shrinking back matches the original', ok: t.diff(back, s.canvas) < 0.04, info: t.diff(back, s.canvas).toFixed(3) },
          { name: 'sharper than the browser\'s own scaling', ok: edge(two) > edge(browser) && edge(crisp) >= edge(browser) * 0.95, info: Math.round(edge(two)) + ' vs ' + Math.round(edge(browser)) },
        ];
      })();
    },
  });
  tool.target = target;
  PW.define('image-upscale', tool);
})(window.PW);
