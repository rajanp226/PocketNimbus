/* GIF kit: everything the GIF Editor and its quick tools (compress, resize, crop, speed, reverse) share.
 * Decoding reuses tools/gif-frames.js (full frames with disposal applied). Edits run in this order:
 * frame range -> drop frames -> merge repeated frames -> order (reverse, boomerang) -> timing -> crop -> rotate/flip -> resize.
 * The encoder builds one shared palette (or one per frame), can store only the pixels that change between
 * frames ("only store what changes", with a lossy tolerance), can dither, and keeps transparency.
 * The compressor never hands back a bigger file: when the result is not smaller, the original is kept. */
(function (PW) {
  'use strict';
  const h = PW.h;
  const K = PW.gifKit = {};

  K.DEFAULTS = {
    // frames
    from: 1, to: 0, drop: 0, dedupe: false, order: 'normal',
    // timing
    speed: 100, fixedDelay: false, delayMs: 100, loop: 'keep', loopCount: 3,
    // size
    crop: false, cx: 0, cy: 0, cw: 0, ch: 0, aspect: 0, rotate: 0, flipH: false, flipV: false,
    resize: false, resizeBy: 'percent', pct: 50, rw: 320, rh: 240, smooth: true,
    // compression
    colors: 256, fuzz: 0, optimize: true, dither: false, palette: 'shared',
  };

  K.load = () => PW.loadScript('tools/gif-frames.js').then(() => PW.tools['gif-frames']);
  K.decode = async (buffer) => (await K.load()).decodeGif(buffer);

  const MIN_DELAY = 20;
  const round10 = (ms) => Math.max(MIN_DELAY, Math.round(ms / 10) * 10);

  /** Copy a region of src into a dw x dh canvas; big reductions step down by halves. */
  function resample(src, sx, sy, sw, sh, dw, dh, smooth) {
    dw = Math.max(1, Math.round(dw)); dh = Math.max(1, Math.round(dh));
    let cur = src, cx = sx, cy = sy, cw = sw, ch = sh;
    if (smooth) {
      while (cw / 2 >= dw && ch / 2 >= dh && cw > 2 && ch > 2) {
        const nw = Math.max(1, Math.round(cw / 2)), nh = Math.max(1, Math.round(ch / 2));
        const n = PW.createCanvas(nw, nh), x = PW.ctx2d(n);
        x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
        x.drawImage(cur, cx, cy, cw, ch, 0, 0, nw, nh);
        cur = n; cx = 0; cy = 0; cw = nw; ch = nh;
      }
    }
    const out = PW.createCanvas(dw, dh), x = PW.ctx2d(out);
    x.imageSmoothingEnabled = !!smooth; x.imageSmoothingQuality = 'high';
    x.drawImage(cur, cx, cy, cw, ch, 0, 0, dw, dh);
    return out;
  }
  K.resample = resample;

  /** The crop rectangle in source pixels, kept inside the picture. */
  K.cropRect = function (o, W, H) {
    if (!o.crop || !o.cw || !o.ch) return { x: 0, y: 0, w: W, h: H };
    const w = PW.clamp(Math.round(o.cw), 1, W), hh = PW.clamp(Math.round(o.ch), 1, H);
    return { x: PW.clamp(Math.round(o.cx), 0, W - w), y: PW.clamp(Math.round(o.cy), 0, H - hh), w, h: hh };
  };
  /** Output size after crop, turn and resize. */
  K.outSize = function (o, W, H) {
    const r = K.cropRect(o, W, H), side = o.rotate % 180 !== 0;
    let w = side ? r.h : r.w, hh = side ? r.w : r.h;
    if (o.resize) {
      if (o.resizeBy === 'percent') { const k = PW.clamp(+o.pct || 100, 1, 400) / 100; w *= k; hh *= k; }
      else if (o.resizeBy === 'width') { const k = Math.max(1, +o.rw || w) / w; w *= k; hh *= k; }
      else if (o.resizeBy === 'height') { const k = Math.max(1, +o.rh || hh) / hh; w *= k; hh *= k; }
      else { const f = PW.fit(w, hh, Math.max(1, +o.rw || w), Math.max(1, +o.rh || hh)); w = f.width; hh = f.height; }
    }
    return { w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(hh)) };
  };
  /** True when settings change pictures, timing, order or looping (not only how the file is stored). */
  K.hasEdits = function (o, n) {
    return o.from > 1 || (o.to && o.to < n) || o.order !== 'normal' || +o.speed !== 100 || o.fixedDelay || o.loop !== 'keep' ||
      o.crop || +o.rotate !== 0 || o.flipH || o.flipV || o.resize;
  };

  function samePixels(a, b) {
    const x = PW.getData(a).data, y = PW.getData(b).data;
    if (x.length !== y.length) return false;
    const u = new Uint32Array(x.buffer, x.byteOffset, x.length >> 2), v = new Uint32Array(y.buffer, y.byteOffset, y.length >> 2);
    for (let i = 0; i < u.length; i++) if (u[i] !== v[i]) return false;
    return true;
  }

  /** Apply every edit. gif: decoded { width, height, frames[{canvas, effective}], loop }.
   * Returns { frames: [{canvas, delay}], width, height, loop, removed: { dropped, merged } }. */
  K.transform = function (gif, o) {
    const n = gif.frames.length;
    const a = PW.clamp(Math.round(+o.from) || 1, 1, n), b = PW.clamp(Math.round(+o.to) || n, a, n);
    let list = gif.frames.slice(a - 1, b).map((f) => ({ canvas: f.canvas, delay: f.effective }));
    let dropped = 0, merged = 0;
    const step = Math.round(+o.drop) || 0;
    if (step >= 2 && list.length > 1) {
      const kept = [];
      list.forEach((f, i) => { if (i % step === step - 1 && kept.length) { kept[kept.length - 1].delay += f.delay; dropped++; } else kept.push(Object.assign({}, f)); });
      list = kept;
    }
    if (o.dedupe && list.length > 1) {
      const kept = [Object.assign({}, list[0])];
      for (let i = 1; i < list.length; i++) {
        const last = kept[kept.length - 1];
        if (samePixels(last.canvas, list[i].canvas)) { last.delay += list[i].delay; merged++; } else kept.push(Object.assign({}, list[i]));
      }
      list = kept;
    }
    if (o.order === 'reverse') list = list.slice().reverse();
    else if (o.order === 'boomerang' && list.length > 2) list = list.concat(list.slice(1, -1).reverse());
    else if (o.order === 'boomerang' && list.length === 2) list = list.slice();
    const k = PW.clamp(+o.speed || 100, 5, 1000) / 100;
    list = list.map((f) => ({ canvas: f.canvas, delay: o.fixedDelay ? round10(+o.delayMs || 100) : round10(f.delay / k) }));

    // geometry
    const r = K.cropRect(o, gif.width, gif.height), size = K.outSize(o, gif.width, gif.height);
    const rot = ((+o.rotate % 360) + 360) % 360, side = rot % 180 !== 0;
    const geomNeeded = o.crop || rot || o.flipH || o.flipV || o.resize;
    if (geomNeeded) {
      const cache = new Map();
      list = list.map((f) => {
        let c = cache.get(f.canvas);
        if (!c) {
          // crop and turn at full size, then resize
          const tw = side ? r.h : r.w, th = side ? r.w : r.h;
          let t = PW.createCanvas(tw, th);
          const x = PW.ctx2d(t);
          x.translate(tw / 2, th / 2);
          x.rotate((rot * Math.PI) / 180);
          x.scale(o.flipH ? -1 : 1, o.flipV ? -1 : 1);
          x.drawImage(f.canvas, r.x, r.y, r.w, r.h, -r.w / 2, -r.h / 2, r.w, r.h);
          if (size.w !== tw || size.h !== th) t = resample(t, 0, 0, tw, th, size.w, size.h, o.smooth !== false);
          c = t; cache.set(f.canvas, c);
        }
        return { canvas: c, delay: f.delay };
      });
    }
    let loop = gif.loop;
    if (o.loop === 'forever') loop = 0;
    else if (o.loop === 'once') loop = null;
    else if (o.loop === 'count') loop = Math.max(1, Math.round(+o.loopCount || 2) - 1);
    return { frames: list, width: size.w, height: size.h, loop, removed: { dropped, merged } };
  };

  /* ------------------------------------------------------------------ *
   * Encoder
   * ------------------------------------------------------------------ */
  function nearestFinder(pal) {
    const cache = new Int16Array(1 << 18).fill(-1), n = pal.length;
    const pr = pal.map((c) => c[0]), pg = pal.map((c) => c[1]), pb = pal.map((c) => c[2]);
    return function (r, g, b) {
      const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
      let k = cache[key];
      if (k >= 0) return k;
      let best = 0, bd = Infinity;
      for (let i = 0; i < n; i++) {
        const dr = r - pr[i], dg = g - pg[i], db = b - pb[i], d = dr * dr * 2 + dg * dg * 4 + db * db * 3;
        if (d < bd) { bd = d; best = i; if (!d) break; }
      }
      cache[key] = best; return best;
    };
  }
  function opaqueSample(datas, limit) {
    let total = 0; datas.forEach((d) => { total += d.length >> 2; });
    const stride = Math.max(1, Math.ceil(total / limit)), out = [];
    datas.forEach((d) => { for (let p = 0; p < d.length; p += 4 * stride) if (d[p + 3] >= 128) out.push(d[p], d[p + 1], d[p + 2], 255); });
    if (!out.length) out.push(0, 0, 0, 255);
    return new Uint8Array(out);
  }

  /** frames [{canvas, delay}] (all the same size) -> GIF Blob. o: colors, fuzz, optimize, dither, palette; loop. */
  K.encode = async function (frames, o, loop, onProgress) {
    const gifenc = await PW.lib('gifenc');
    const W = frames[0].canvas.width, H = frames[0].canvas.height, N = W * H;
    const datas = frames.map((f) => { const d = PW.getData(f.canvas).data; return new Uint8Array(d.buffer, d.byteOffset, d.length); });
    let hasAlpha = false;
    for (const d of datas) { for (let p = 3; p < d.length; p += 4) if (d[p] < 128) { hasAlpha = true; break; } if (hasAlpha) break; }
    const colors = PW.clamp(Math.round(+o.colors) || 256, 2, 256);
    const optimize = !!o.optimize && !hasAlpha && frames.length > 1;
    const useT = optimize || hasAlpha;
    const quant = (sample) => {
      let p = gifenc.quantize(sample, Math.max(1, colors - (useT ? 1 : 0)), { format: 'rgb565' });
      p = p.map((c) => [c[0], c[1], c[2]]);
      return p.length ? p : [[0, 0, 0]];
    };
    const shared = o.palette !== 'frame';
    let sharedPal = shared ? quant(opaqueSample(datas, 700000)) : null;
    const fuzz = PW.clamp(+o.fuzz || 0, 0, 100) * 2.55;
    const enc = gifenc.GIFEncoder();
    const repeat = loop == null ? -1 : loop;
    const shown = optimize ? new Uint8Array(N * 3) : null; // the source colour each pixel had when it was last stored
    let finder = shared ? nearestFinder(sharedPal) : null;
    let diffFrames = 0;
    const err = o.dither ? [new Float32Array((W + 2) * 3), new Float32Array((W + 2) * 3)] : null;
    for (let i = 0; i < frames.length; i++) {
      const d = datas[i];
      let pal = sharedPal;
      if (!shared) { pal = quant(opaqueSample([d], 300000)); finder = nearestFinder(pal); }
      const T = pal.length, idx = new Uint8Array(N);
      const changed = optimize && i > 0 ? new Uint8Array(N) : null;
      if (err) { err[0].fill(0); err[1].fill(0); }
      for (let y = 0; y < H; y++) {
        let cur = err && err[y & 1], nxt = err && err[(y + 1) & 1];
        if (nxt) nxt.fill(0);
        for (let x = 0; x < W; x++) {
          const p = y * W + x, q = p * 4;
          if (d[q + 3] < 128) { idx[p] = T; continue; }
          let r = d[q], g = d[q + 1], b = d[q + 2];
          if (changed) {
            // changed since this pixel was last stored (beyond the lossy setting)?
            const s = p * 3;
            if (Math.abs(r - shown[s]) > fuzz || Math.abs(g - shown[s + 1]) > fuzz || Math.abs(b - shown[s + 2]) > fuzz) changed[p] = 1;
          }
          if (cur) {
            const e = (x + 1) * 3;
            r = PW.clamp(r + cur[e], 0, 255); g = PW.clamp(g + cur[e + 1], 0, 255); b = PW.clamp(b + cur[e + 2], 0, 255);
          }
          const k = finder(r | 0, g | 0, b | 0), c = pal[k];
          idx[p] = k;
          if (cur) {
            const er = r - c[0], eg = g - c[1], eb = b - c[2], e = (x + 1) * 3;
            cur[e + 3] += er * 7 / 16; cur[e + 4] += eg * 7 / 16; cur[e + 5] += eb * 7 / 16;
            nxt[e - 3] += er * 3 / 16; nxt[e - 2] += eg * 3 / 16; nxt[e - 1] += eb * 3 / 16;
            nxt[e] += er * 5 / 16; nxt[e + 1] += eg * 5 / 16; nxt[e + 2] += eb * 5 / 16;
            nxt[e + 3] += er / 16; nxt[e + 4] += eg / 16; nxt[e + 5] += eb / 16;
          }
        }
      }
      // Only store what changes: unchanged pixels become see-through so the earlier frame shows. A frame where that
      // packs worse (lots of scattered change) is stored whole instead, so this never makes a frame bigger.
      let useDiff = false, out = idx;
      if (changed) {
        const diff = new Uint8Array(N);
        for (let p = 0; p < N; p++) diff[p] = changed[p] ? idx[p] : T;
        const size = (ix, tr) => { const m = gifenc.GIFEncoder({ auto: false }); m.writeFrame(ix, W, H, { delay: 0, transparent: tr, transparentIndex: T, dispose: 1 }); return m.bytes().length; };
        if (size(diff, true) < size(idx, false)) { useDiff = true; out = diff; }
      }
      if (shown) {
        for (let p = 0; p < N; p++) {
          if (useDiff && !changed[p]) continue;
          const s = p * 3, q = p * 4; shown[s] = d[q]; shown[s + 1] = d[q + 1]; shown[s + 2] = d[q + 2];
        }
      }
      if (useDiff) diffFrames++;
      const full = useT ? pal.concat([[0, 0, 0]]) : pal;
      const transparent = hasAlpha || useDiff;
      enc.writeFrame(out, W, H, {
        palette: i === 0 || !shared ? full : undefined, delay: frames[i].delay, repeat,
        transparent, transparentIndex: transparent ? T : 0, dispose: hasAlpha ? 2 : optimize ? 1 : -1,
      });
      if (onProgress) onProgress((i + 1) / frames.length);
      if (i % 4 === 3) await new Promise((res) => setTimeout(res, 0));
    }
    enc.finish();
    return { blob: new Blob([enc.bytes()], { type: 'image/gif' }), hasAlpha, optimized: optimize };
  };

  /* ------------------------------------------------------------------ *
   * The tool (one editor; the quick tools open it with their own focus)
   * ------------------------------------------------------------------ */
  const PRESETS = [
    { label: 'Light', value: 'light', set: { colors: 256, fuzz: 2, optimize: true, dither: false, drop: 0, dedupe: true } },
    { label: 'Balanced', value: 'balanced', set: { colors: 128, fuzz: 6, optimize: true, dither: false, drop: 0, dedupe: true } },
    { label: 'Strong', value: 'strong', set: { colors: 64, fuzz: 12, optimize: true, dither: false, drop: 0, dedupe: true } },
    { label: 'Smallest', value: 'smallest', set: { colors: 32, fuzz: 20, optimize: true, dither: false, drop: 2, dedupe: true } },
  ];
  K.PRESETS = PRESETS;
  const presetOf = (o) => (PRESETS.find((p) => Object.keys(p.set).every((k) => o[k] === p.set[k])) || {}).value || null;

  const VARIANTS = {
    'gif-editor': { title: 'Drop a GIF to edit', hint: 'Resize, crop, turn, change the speed, reverse, loop and compress an animated GIF.', order: ['size', 'crop', 'turn', 'speed', 'frames', 'loop', 'compress'], suffix: '-edited', defaults: {} },
    'gif-compress': { title: 'Drop a GIF to compress', hint: 'Fewer colours, storing only what changes and dropping repeated frames make GIFs much smaller. Never bigger.', order: ['compress', 'size', 'frames', 'crop', 'turn', 'speed', 'loop'], suffix: '-compressed', defaults: PRESETS[1].set, neverBigger: true },
    'gif-resize': { title: 'Drop a GIF to resize', hint: 'Every frame and delay is kept. Pick a percent or an exact width or height.', order: ['size', 'crop', 'turn', 'compress', 'speed', 'frames', 'loop'], suffix: '-resized', defaults: { resize: true, resizeBy: 'percent', pct: 50 } },
    'gif-crop': { title: 'Drop a GIF to crop', hint: 'Drag the box or type exact pixels. Every frame is cut the same way.', order: ['crop', 'size', 'turn', 'compress', 'speed', 'frames', 'loop'], suffix: '-cropped', defaults: { crop: true } },
    'gif-speed': { title: 'Drop a GIF to change its speed', hint: 'Make it faster or slower, or give every frame the same delay.', order: ['speed', 'frames', 'loop', 'size', 'crop', 'turn', 'compress'], suffix: '-speed', defaults: { speed: 200 } },
    'gif-reverse': { title: 'Drop a GIF to reverse', hint: 'Play it backwards, or forwards and then back again (boomerang).', order: ['frames', 'speed', 'loop', 'size', 'crop', 'turn', 'compress'], suffix: '-reversed', defaults: { order: 'reverse' } },
  };
  K.VARIANTS = VARIANTS;

  PW.addStyle('gif-kit', `
    .gk-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .gk-bar .gk-pos { font-family: var(--mono); font-size: 12.5px; color: var(--muted); margin-right: auto; }
    .gk-bar .seg { width: auto; }
    .gk-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
    .gk-stat { background: var(--paper-2, #fbf8f3); border-radius: 10px; padding: 10px 12px; }
    .gk-stat b { display: block; font-size: 17px; font-family: var(--mono); }
    .gk-stat span { font-size: 12.5px; color: var(--muted); }
    .gk-stat.good b { color: var(--pine, #2f7d5b); }
  `);

  K.tool = function (id) {
    const V = VARIANTS[id];
    return {
      testFiles: ['animation.gif'],
      mount(root) {
        const o = Object.assign({}, K.DEFAULTS, V.defaults, PW.store.get('opts:' + id, {}));
        o._preset = presetOf(o);
        const save = PW.debounce(() => { const keep = Object.assign({}, o); delete keep.cx; delete keep.cy; delete keep.cw; delete keep.ch; PW.store.set('opts:' + id, keep); }, 300);
        let gif = null, file = null, base = 'animation', out = null, cur = 0, playing = true, timer = null, view = 'result';
        let built = null, version = 0, encoded = null, encoding = null, panel, viewSeg, posEl, playBtn, statsEl, cropBox = null, progressEl, dlBtn;

        const sh = PW.shell(root, {
          mode: 'file', accept: 'image/gif', title: V.title, icon: 'film', hint: V.hint, resetLabel: 'GIF',
          onReady(sh) {
            const btn = (icon, title, fn) => h('button', { type: 'button', class: 'icon-btn', title, onClick: fn }, PW.icon(icon, 16));
            posEl = h('span', { class: 'gk-pos' });
            playBtn = h('button', { type: 'button', class: 'btn btn-soft btn-sm', onClick: () => { playing = !playing; paintPlay(); if (playing) tick(); else clearTimeout(timer); } });
            viewSeg = PW.ui.panel([{ type: 'seg', key: 'v', options: [['result', 'Result'], ['crop', 'Set crop area']] }], { v: view }, (k, s) => { setView(s.v); });
            sh.main.insertBefore(h('div', { class: 'gk-bar' }, btn('arrow-left', 'Previous frame', () => step(-1)), playBtn, btn('arrow-right', 'Next frame', () => step(1)), posEl, viewSeg), sh.stage.nextSibling);
            statsEl = h('div', { class: 'gk-stats' });
            progressEl = h('p', { class: 'panel-note' });
            sh.main.appendChild(h('div', { class: 'out-card' }, h('h3', null, 'Before and after'), statsEl, progressEl));
            panel = PW.ui.panel(controls(), o, (k) => { save(); onChange(k); });
            sh.panelBody.appendChild(panel);
            dlBtn = h('button', { type: 'button', class: 'btn btn-primary btn-block', onClick: () => download() }, PW.icon('download', 16), 'Download GIF');
            sh.footer.appendChild(dlBtn);
            paintPlay();
          },
          async onLoad(items) {
            const f = items[0];
            try { gif = await K.decode(await f.arrayBuffer()); }
            catch (e) { PW.toast(e.message || 'This GIF could not be read.', 'error'); sh.ws.reset.click(); return; }
            file = f; base = PW.baseName(f.name || 'animation');
            // a fresh crop box for this picture
            o.cx = Math.round(gif.width * 0.1); o.cy = Math.round(gif.height * 0.1); o.cw = Math.round(gif.width * 0.8); o.ch = Math.round(gif.height * 0.8);
            if (o.aspect) fitAspect(o.aspect);
            if (o.to > gif.frames.length) o.to = 0;
            if (o.from > gif.frames.length) o.from = 1;
            cur = 0; playing = true;
            panel.refresh();
            rebuild(true);
            setView(o.crop && V.order[0] === 'crop' ? 'crop' : 'result');
          },
          onReset() { gif = null; out = null; encoded = null; clearTimeout(timer); detachCrop(); },
        });

        function controls() {
          const S = {
            compress: [
              { type: 'section', label: 'Compress' },
              { type: 'chips', key: '_preset', label: 'Quick settings', options: PRESETS.map((p) => ({ label: p.label, value: p.value })), apply: (p) => Object.assign(o, PRESETS.find((x) => x.value === p.value).set) },
              { type: 'slider', key: 'colors', label: 'Colours', min: 2, max: 256, reset: 256, hint: 'Fewer colours make a smaller file. 64 to 128 still looks good for most GIFs.' },
              { type: 'slider', key: 'fuzz', label: 'Lossy', min: 0, max: 40, unit: '%', reset: 0, hint: 'Pixels that barely change between frames are kept from the frame before. Higher is smaller, with some trails.' },
              { type: 'toggle', key: 'optimize', label: 'Only store what changes', hint: 'Each frame keeps just the pixels that differ from the one before. Turns itself off for see-through GIFs.' },
              { type: 'toggle', key: 'dedupe', label: 'Merge repeated frames', hint: 'Identical frames in a row become one longer frame. Looks the same.' },
              { type: 'select', key: 'drop', label: 'Drop frames', options: [[0, 'Keep every frame'], [2, 'Drop every 2nd frame'], [3, 'Drop every 3rd frame'], [4, 'Drop every 4th frame']], hint: 'The time of a dropped frame goes to the one before, so the GIF keeps its length.' },
              { type: 'toggle', key: 'dither', label: 'Dithering', hint: 'Smoother colour changes with few colours, but a bigger file.' },
              { type: 'seg', key: 'palette', label: 'Palette', options: [['shared', 'One for all frames'], ['frame', 'One per frame']] },
              { type: 'note', when: () => !!V.neverBigger, text: 'The file never comes out bigger. If it cannot be made smaller, you get the original back.' },
            ],
            size: [
              { type: 'section', label: 'Resize' },
              { type: 'toggle', key: 'resize', label: 'Resize the GIF' },
              { type: 'seg', key: 'resizeBy', label: 'By', options: [['percent', 'Percent'], ['width', 'Width'], ['height', 'Height'], ['box', 'Fit in box']], when: (s) => s.resize },
              { type: 'slider', key: 'pct', label: 'Size', min: 5, max: 300, unit: '%', reset: 100, when: (s) => s.resize && s.resizeBy === 'percent' },
              { type: 'chips', key: 'pct', label: 'Quick sizes', options: [25, 50, 75, 150, 200].map((v) => ({ label: v + '%', value: v })), when: (s) => s.resize && s.resizeBy === 'percent' },
              { type: 'number', key: 'rw', label: 'Width', min: 1, max: 4000, unit: 'px', when: (s) => s.resize && (s.resizeBy === 'width' || s.resizeBy === 'box') },
              { type: 'number', key: 'rh', label: 'Height', min: 1, max: 4000, unit: 'px', when: (s) => s.resize && (s.resizeBy === 'height' || s.resizeBy === 'box') },
              { type: 'toggle', key: 'smooth', label: 'Smooth scaling', hint: 'Off keeps hard pixel edges, for pixel art.', when: (s) => s.resize },
              { type: 'note', when: (s) => s.resize, text: () => (gif ? 'New size: ' + sizeText() + '.' : '') },
            ],
            crop: [
              { type: 'section', label: 'Crop' },
              { type: 'toggle', key: 'crop', label: 'Crop the GIF' },
              { type: 'chips', key: 'aspect', label: 'Shape', when: (s) => s.crop, options: [['Free', 0], ['Square', 1], ['4:3', 4 / 3], ['16:9', 16 / 9], ['9:16', 9 / 16], ['4:5', 4 / 5]].map(([l, v]) => ({ label: l, value: v })) },
              { type: 'row', when: (s) => s.crop, items: [{ type: 'number', key: 'cx', label: 'Left', min: 0, unit: 'px' }, { type: 'number', key: 'cy', label: 'Top', min: 0, unit: 'px' }] },
              { type: 'row', when: (s) => s.crop, items: [{ type: 'number', key: 'cw', label: 'Width', min: 1, unit: 'px' }, { type: 'number', key: 'ch', label: 'Height', min: 1, unit: 'px' }] },
              { type: 'button', label: 'Drag the crop box', icon: 'crop', when: (s) => s.crop, onClick: () => setView('crop') },
            ],
            turn: [
              { type: 'section', label: 'Rotate and flip' },
              { type: 'seg', key: 'rotate', label: 'Turn', options: [[0, '0°'], [90, '90°'], [180, '180°'], [270, '270°']] },
              { type: 'toggle', key: 'flipH', label: 'Flip left to right' },
              { type: 'toggle', key: 'flipV', label: 'Flip upside down' },
            ],
            speed: [
              { type: 'section', label: 'Speed' },
              { type: 'chips', key: 'speed', label: 'Quick speeds', options: [25, 50, 75, 100, 150, 200, 300, 400].map((v) => ({ label: (v / 100) + '×', value: v })), when: (s) => !s.fixedDelay },
              { type: 'slider', key: 'speed', label: 'Speed', min: 10, max: 500, step: 5, unit: '%', reset: 100, when: (s) => !s.fixedDelay, hint: 'Above 100% is faster. Delays are rounded to 10 ms and never go below 20 ms, the fastest that browsers play.' },
              { type: 'toggle', key: 'fixedDelay', label: 'Same delay for every frame' },
              { type: 'number', key: 'delayMs', label: 'Delay per frame', min: 20, max: 10000, step: 10, unit: 'ms', when: (s) => s.fixedDelay },
              { type: 'note', text: () => (gif && out ? 'Length: ' + (out.frames.reduce((a, f) => a + f.delay, 0) / 1000).toFixed(2) + ' s per loop.' : '') },
            ],
            frames: [
              { type: 'section', label: 'Frames' },
              { type: 'seg', key: 'order', label: 'Play', options: [['normal', 'Forwards'], ['reverse', 'Backwards'], ['boomerang', 'Boomerang']] },
              { type: 'row', items: [{ type: 'number', key: 'from', label: 'First frame', min: 1 }, { type: 'number', key: 'to', label: 'Last frame', min: 0, hint: '0 = the last one' }] },
              { type: 'note', text: () => (gif ? 'This GIF has ' + gif.frames.length + ' frames. Set Last frame to 0 to keep up to the end.' : '') },
            ],
            loop: [
              { type: 'section', label: 'Looping' },
              { type: 'seg', key: 'loop', label: 'Repeat', options: [['keep', 'As it is'], ['forever', 'Forever'], ['once', 'Once'], ['count', 'Times']] },
              { type: 'number', key: 'loopCount', label: 'Plays', min: 2, max: 1000, when: (s) => s.loop === 'count' },
            ],
          };
          return V.order.reduce((a, k) => a.concat(S[k]), []);
        }

        function fitAspect(a) {
          if (!gif) return;
          let w = Math.min(gif.width, gif.height * a), hh = w / a;
          w *= 0.9; hh *= 0.9;
          o.cw = Math.round(w); o.ch = Math.round(hh); o.cx = Math.round((gif.width - w) / 2); o.cy = Math.round((gif.height - hh) / 2);
        }
        function onChange(k) {
          o._preset = presetOf(o);
          if (k === 'aspect') { fitAspect(o.aspect); if (cropBox) cropBox.setAspect(o.aspect); }
          if (k === 'crop' && o.crop) setView('crop');
          if (k === 'crop' && !o.crop) setView('result');
          if (['cx', 'cy', 'cw', 'ch'].includes(k) && cropBox) cropBox.set(K.cropRect(Object.assign({}, o, { crop: true }), gif.width, gif.height));
          rebuild();
        }

        const rebuildSoon = PW.debounce(() => rebuild(), 120);
        function rebuild() {
          if (!gif) return;
          out = K.transform(gif, o);
          version++; encoded = null;
          if (cur >= out.frames.length) cur = 0;
          panel.refresh();
          paintStats(); paintFrame();
          if (playing) { clearTimeout(timer); tick(); }
          encodeSoon();
        }
        const encodeSoon = PW.debounce(() => { encodeNow().catch(() => {}); }, 600);
        async function encodeNow() {
          if (!gif || !out) return null;
          if (encoded && encoded.version === version) return encoded;
          if (encoding && encoding.version === version) return encoding.p;
          const v = version, frames = out.frames, loop = out.loop;
          progressEl.textContent = 'Working out the new file size…';
          const p = (async () => {
            const r = await K.encode(frames, o, loop, (f) => { if (v === version) progressEl.textContent = 'Working out the new file size… ' + Math.round(f * 100) + '%'; });
            let blob = r.blob, kept = false;
            const bigger = blob.size >= file.size;
            if (bigger && (V.neverBigger || !K.hasEdits(o, gif.frames.length))) { blob = file; kept = true; }
            return { version: v, blob, kept, optimized: r.optimized, hasAlpha: r.hasAlpha, frames: frames.length, width: out.width, height: out.height };
          })();
          encoding = { version: v, p };
          const res = await p;
          if (res.version === version) { encoded = res; paintStats(); }
          return res;
        }

        function sizeText() { const s = K.outSize(o, gif.width, gif.height); return s.w + ' × ' + s.h + ' px'; }
        function paintStats() {
          if (!gif || !out) return;
          const len = (fs) => (fs.reduce((a, f) => a + f.delay, 0) / 1000).toFixed(2) + ' s';
          const e = encoded && encoded.version === version ? encoded : null;
          const cells = [
            ['Size', gif.width + ' × ' + gif.height + ' → ' + out.width + ' × ' + out.height],
            ['Frames', gif.frames.length + ' → ' + out.frames.length],
            ['Length', len(gif.frames.map((f) => ({ delay: f.effective }))) + ' → ' + len(out.frames)],
            ['File size', PW.formatBytes(file.size) + ' → ' + (e ? PW.formatBytes(e.blob.size) : '…'), e && e.blob.size < file.size],
          ];
          PW.clear(statsEl);
          cells.forEach(([k, v, good]) => statsEl.appendChild(h('div', { class: 'gk-stat' + (good ? ' good' : '') }, h('b', null, v.split(' → ').pop()), h('span', null, k + (v.includes('→') ? ': was ' + v.split(' → ')[0] : '')))));
          const notes = [];
          if (e) {
            const pct = Math.round((1 - e.blob.size / file.size) * 100);
            if (e.kept) notes.push('This GIF could not be made smaller with these settings, so the original file is kept.');
            else notes.push(pct > 0 ? pct + '% smaller than the original.' : 'The new file is ' + PW.formatBytes(e.blob.size - file.size) + ' bigger than the original.');
            if (e.hasAlpha && o.optimize) notes.push('This GIF has see-through parts, so every frame is stored whole.');
          }
          if (out.removed.dropped) notes.push(out.removed.dropped + ' frames dropped.');
          if (out.removed.merged) notes.push(out.removed.merged + ' repeated frames merged.');
          progressEl.textContent = notes.join(' ');
        }

        function paintPlay() { if (!playBtn) return; PW.clear(playBtn).append(PW.icon(playing ? 'pause' : 'play', 15), h('span', null, playing ? 'Pause' : 'Play')); }
        function step(d) { if (!out) return; playing = false; paintPlay(); clearTimeout(timer); const n = view === 'crop' ? gif.frames.length : out.frames.length; cur = (cur + d + n) % n; paintFrame(); }
        function tick() {
          if (!out || !playing || view === 'crop' || !document.body.contains(root)) return;
          const n = view === 'crop' ? gif.frames.length : out.frames.length;
          const delay = view === 'crop' ? gif.frames[cur % n].effective : out.frames[cur % n].delay;
          timer = setTimeout(() => { cur = (cur + 1) % n; paintFrame(); tick(); }, delay);
        }
        function paintFrame() {
          if (!out || !sh.stage) return;
          if (view === 'crop') {
            const n = gif.frames.length; cur %= n;
            sh.stage.show(PW.cloneCanvas(gif.frames[cur].canvas));
            sh.stage.caption('Drag the box to choose the area · frame ' + (cur + 1) + ' of ' + n + ' (arrows show other frames)');
            posEl.textContent = (cur + 1) + ' / ' + n;
            return;
          }
          const n = out.frames.length; cur %= n;
          const f = out.frames[cur];
          sh.stage.show(PW.cloneCanvas(f.canvas));
          sh.stage.caption('Frame ' + (cur + 1) + ' of ' + n + ' · ' + f.delay + ' ms · ' + out.width + ' × ' + out.height);
          posEl.textContent = (cur + 1) + ' / ' + n;
        }
        function detachCrop() { if (cropBox) { cropBox.detach(); cropBox = null; } }
        function setView(v) {
          if (!gif) return;
          if (v === 'crop' && !o.crop) { o.crop = true; panel.refresh(); }
          view = v; viewSeg.set('v', v); viewSeg.hidden = !o.crop;
          cur = 0;
          paintFrame();
          detachCrop();
          if (view === 'crop') {
            cropBox = PW.ui.cropBox(sh.stage, K.cropRect(o, gif.width, gif.height), {
              aspect: o.aspect || 0,
              onChange: (r) => { o.cx = Math.round(r.x); o.cy = Math.round(r.y); o.cw = Math.round(r.w); o.ch = Math.round(r.h); panel.refresh(); },
              onEnd: () => { save(); rebuildSoon(); },
            });
          }
          if (playing) { clearTimeout(timer); tick(); }
          if (view === 'crop') rebuild();
        }

        async function download() {
          if (!gif) return;
          dlBtn.disabled = true;
          try {
            const r = await encodeNow();
            PW.download(r.blob, base + V.suffix + '.gif');
          } catch (e) { PW.toast(e.message || 'The GIF could not be saved.', 'error'); }
          finally { dlBtn.disabled = false; }
        }

        return {
          load: sh.load, opts: o, shell: sh,
          get gif() { return gif; }, get out() { return out; },
          changed(k) { panel.refresh(); if (k) onChange(k); else rebuild(); },
          encode: encodeNow, download, setView, get view() { return view; }, get cropBox() { return cropBox; },
        };
      },
      selfTest: (t, self) => K.selfTest(t, self, id),
    };
  };

  /* ------------------------------------------------------------------ *
   * Checks (run in the browser by tests/tool-check.html)
   * ------------------------------------------------------------------ */
  K.selfTest = async function (t, self, id) {
    const PW = t.PW, gifenc = await PW.lib('gifenc');
    const src = await K.decode(await t.files['animation.gif'].arrayBuffer());
    const back = async (blob) => K.decode(await blob.arrayBuffer());
    const mean = (a, b) => t.diff(a, b);
    const res = [];
    const add = (name, ok, info) => res.push({ name, ok: !!ok, info: info == null ? undefined : String(info) });

    if (id === 'gif-editor') {
      // full round trip, every edit
      const plain = await K.encode(K.transform(src, K.DEFAULTS).frames, K.DEFAULTS, src.loop);
      const g = await back(plain.blob);
      const worst = Math.max(...g.frames.map((f, i) => mean(f.canvas, src.frames[i].canvas)));
      add('no edits: 8 frames, 120 ms, loops forever, looks the same', g.frames.length === 8 && g.frames.every((f) => f.delay === 120) && g.loop === 0 && worst < 0.03, 'diff ' + worst.toFixed(4));
      const noOpt = await K.encode(K.transform(src, K.DEFAULTS).frames, Object.assign({}, K.DEFAULTS, { optimize: false }), src.loop);
      add('"only store what changes" never makes a GIF bigger', plain.blob.size <= noOpt.blob.size, PW.formatBytes(noOpt.blob.size) + ' -> ' + PW.formatBytes(plain.blob.size));
      // a busy picture that stays still with a small part moving: storing only the changes is much smaller
      const still = [];
      for (let i = 0; i < 6; i++) {
        const c = PW.createCanvas(120, 90), x = PW.ctx2d(c), id = x.createImageData(120, 90);
        for (let p = 0; p < id.data.length; p += 4) { const q = p >> 2, v = (q * 2654435761) >>> 24; id.data[p] = v; id.data[p + 1] = (v * 3) & 255; id.data[p + 2] = (v * 7) & 255; id.data[p + 3] = 255; }
        x.putImageData(id, 0, 0); x.fillStyle = '#e0552e'; x.fillRect(10 + i * 12, 30, 16, 16);
        still.push({ canvas: c, delay: 100 });
      }
      const sOpt = await K.encode(still, K.DEFAULTS, 0), sFull = await K.encode(still, Object.assign({}, K.DEFAULTS, { optimize: false }), 0);
      const sBack = await back(sOpt.blob), sWorst = Math.max(...sBack.frames.map((f, i) => mean(f.canvas, still[i].canvas)));
      add('"only store what changes" makes a mostly still GIF much smaller and looks the same', sOpt.blob.size < sFull.blob.size * 0.6 && sWorst < 0.03, PW.formatBytes(sFull.blob.size) + ' -> ' + PW.formatBytes(sOpt.blob.size) + ', diff ' + sWorst.toFixed(4));
      const o = (x) => Object.assign({}, K.DEFAULTS, x);
      const rs = K.transform(src, o({ resize: true, resizeBy: 'percent', pct: 50 }));
      const rw = K.transform(src, o({ resize: true, resizeBy: 'width', rw: 300 }));
      add('resize by percent and by width', rs.width === 100 && rs.height === 70 && rw.width === 300 && rw.height === 210, rs.width + 'x' + rs.height + ', ' + rw.width + 'x' + rw.height);
      const cr = K.transform(src, o({ crop: true, cx: 50, cy: 20, cw: 100, ch: 80 }));
      const ref = PW.createCanvas(100, 80); PW.ctx2d(ref).drawImage(src.frames[3].canvas, 50, 20, 100, 80, 0, 0, 100, 80);
      add('crop cuts every frame the same', cr.width === 100 && cr.height === 80 && mean(cr.frames[3].canvas, ref) < 0.001);
      const rot = K.transform(src, o({ rotate: 90 }));
      const p = (c, x, y) => Array.from(PW.getData(c).data.slice((y * c.width + x) * 4, (y * c.width + x) * 4 + 3)).join(',');
      add('turn 90° swaps width and height and moves pixels', rot.width === 140 && rot.height === 200 && p(rot.frames[0].canvas, 139, 0) === p(src.frames[0].canvas, 0, 0));
      const fl = K.transform(src, o({ flipH: true }));
      add('flip left to right', p(fl.frames[0].canvas, 199, 5) === p(src.frames[0].canvas, 0, 5));
      const fast = K.transform(src, o({ speed: 200 })), fixed = K.transform(src, o({ fixedDelay: true, delayMs: 250 })), slow = K.transform(src, o({ speed: 50 }));
      add('speed 2×, 0.5× and a fixed delay', fast.frames.every((f) => f.delay === 60) && slow.frames.every((f) => f.delay === 240) && fixed.frames.every((f) => f.delay === 250));
      const rev = K.transform(src, o({ order: 'reverse' })), boom = K.transform(src, o({ order: 'boomerang' }));
      add('backwards and boomerang', rev.frames[0].canvas === src.frames[7].canvas && boom.frames.length === 14 && boom.frames[8].canvas === src.frames[6].canvas);
      const rng = K.transform(src, o({ from: 3, to: 6 }));
      add('frame range 3 to 6', rng.frames.length === 4 && rng.frames[0].canvas === src.frames[2].canvas);
      const lp = (x) => K.transform(src, o(x)).loop;
      add('looping: forever, once, 3 times', lp({ loop: 'forever' }) === 0 && lp({ loop: 'once' }) === null && lp({ loop: 'count', loopCount: 3 }) === 2);
      const once = await back((await K.encode(rng.frames, K.DEFAULTS, null)).blob);
      add('a GIF set to play once has no loop block', once.loop === null && once.frames.length === 4);
      // transparency survives
      const enc = gifenc.GIFEncoder();
      for (let i = 0; i < 3; i++) { const ix = new Uint8Array(64); for (let k = 0; k < 64; k++) ix[k] = (k + i) % 3 === 0 ? 0 : 1 + (k % 2); enc.writeFrame(ix, 8, 8, { palette: [[0, 0, 0], [255, 0, 0], [0, 0, 255]], delay: 100, transparent: true, transparentIndex: 0, dispose: 2 }); }
      enc.finish();
      const tg = await K.decode(enc.bytes());
      const te = await K.encode(K.transform(tg, K.DEFAULTS).frames, K.DEFAULTS, 0);
      const tb = await back(te.blob);
      const alpha = (c) => { const d = PW.getData(c).data; let n = 0; for (let k = 3; k < d.length; k += 4) if (d[k] < 128) n++; return n; };
      add('see-through GIFs keep their see-through pixels', te.hasAlpha && !te.optimized && tb.frames.every((f, i) => alpha(f.canvas) === alpha(tg.frames[i].canvas)), tb.frames.map((f) => alpha(f.canvas)).join(','));
      // the tool itself
      const host = t.document.createElement('div'); t.document.body.appendChild(host);
      const api = self.mount(host);
      await api.load([t.files['animation.gif']]);
      Object.assign(api.opts, K.DEFAULTS, { resize: true, resizeBy: 'percent', pct: 50, order: 'reverse', speed: 200 });
      api.changed();
      const n0 = t.downloads.length;
      await api.download();
      const dl = t.downloads[n0];
      const dg = dl ? await back(dl.blob) : null;
      host.remove();
      add('the editor downloads the edited GIF', !!dg && dg.width === 100 && dg.height === 70 && dg.frames.length === 8 && dg.frames.every((f) => f.delay === 60) && /-edited\.gif$/.test(dl.name), dl && dl.name);
      return res;
    }

    // the quick tools: open with their own settings, then download
    const host = t.document.createElement('div'); t.document.body.appendChild(host);
    const api = self.mount(host);
    await api.load([t.files['animation.gif']]);
    Object.assign(api.opts, K.DEFAULTS, VARIANTS[id].defaults);
    if (id === 'gif-compress') Object.assign(api.opts, PRESETS[1].set);
    if (id === 'gif-resize') Object.assign(api.opts, { resize: true, resizeBy: 'percent', pct: 50, crop: false });
    if (id === 'gif-crop') Object.assign(api.opts, { crop: true, aspect: 0, cx: 40, cy: 20, cw: 120, ch: 100, resize: false });
    if (id === 'gif-speed') Object.assign(api.opts, { speed: 200, fixedDelay: false });
    if (id === 'gif-reverse') Object.assign(api.opts, { order: 'reverse' });
    api.changed();
    const n0 = t.downloads.length;
    await api.download();
    const dl = t.downloads[n0], g = dl ? await back(dl.blob) : null;
    const original = t.files['animation.gif'].size;
    add('downloads a GIF that opens', !!g && g.frames.length >= 1, dl && dl.name + ' ' + PW.formatBytes(dl.blob.size));
    if (id === 'gif-compress') {
      add('never bigger than the original', dl.blob.size <= original, PW.formatBytes(original) + ' -> ' + PW.formatBytes(dl.blob.size));
      add('still 8 frames at 120 ms', g.frames.length === 8 && g.frames.every((f) => f.delay === 120));
      const worst = Math.max(...g.frames.map((f, i) => t.diff(f.canvas, src.frames[i].canvas)));
      add('still looks like the original', worst < 0.06, worst.toFixed(4));
      // a GIF that is already as small as it gets comes back unchanged
      const enc = gifenc.GIFEncoder(); enc.writeFrame(new Uint8Array(4), 2, 2, { palette: [[0, 0, 0], [255, 255, 255]], delay: 100 }); enc.finish();
      const tiny = new File([enc.bytes()], 'tiny.gif', { type: 'image/gif' });
      await api.load([tiny]);
      const n1 = t.downloads.length; await api.download();
      const d2 = t.downloads[n1];
      add('a GIF that cannot shrink comes back as the original', !!d2 && d2.blob.size === tiny.size, d2 && d2.blob.size + ' vs ' + tiny.size);
      // smallest preset drops frames but keeps the length
      Object.assign(api.opts, PRESETS[3].set); await api.load([t.files['animation.gif']]); api.changed();
      const total = api.out.frames.reduce((a, f) => a + f.delay, 0);
      add('Smallest drops every 2nd frame and keeps the length', api.out.frames.length === 4 && total === 960, api.out.frames.length + ' frames, ' + total + ' ms');
    }
    if (id === 'gif-resize') add('half size, every frame', g.width === 100 && g.height === 70 && g.frames.length === 8);
    if (id === 'gif-crop') {
      add('cropped to 120 × 100', g.width === 120 && g.height === 100 && g.frames.length === 8);
      api.setView('crop');
      add('the crop box shows on the picture at the chosen area', !!api.cropBox && Math.round(api.cropBox.get().w) === 120 && Math.round(api.cropBox.get().x) === 40, api.cropBox && JSON.stringify(api.cropBox.get()));
      const ref = PW.createCanvas(120, 100); PW.ctx2d(ref).drawImage(src.frames[2].canvas, 40, 20, 120, 100, 0, 0, 120, 100);
      add('the kept area is the one chosen', t.diff(g.frames[2].canvas, ref) < 0.03);
    }
    if (id === 'gif-speed') add('twice as fast: 60 ms per frame', g.frames.every((f) => f.delay === 60) && g.frames.length === 8);
    if (id === 'gif-reverse') add('the first frame is the old last one', t.diff(g.frames[0].canvas, src.frames[7].canvas) < 0.03 && t.diff(g.frames[7].canvas, src.frames[0].canvas) < 0.03);
    add('file name says what was done', new RegExp(VARIANTS[id].suffix + '\\.gif$').test(dl.name), dl.name);
    host.remove();
    return res;
  };
})(window.PW);
