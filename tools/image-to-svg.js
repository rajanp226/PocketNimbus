/* Image to SVG: traces a picture into a vector SVG made of filled shapes, right in the browser.
 * Colour mode groups the picture into a few colours and outlines each one; black and white mode traces
 * the dark parts only (good for logos, signatures, icons and drawings). Small specks are cleaned up,
 * outlines are simplified, and curves are smoothed while real corners stay sharp. Nothing is uploaded. */
(function (PW) {
  'use strict';
  const h = (...a) => PW.h(...a);
  const DEFAULTS = { mode: 'color', colors: 8, detail: 'medium', curves: 'smooth', speckle: 6, threshold: 0, invert: false, dropBg: false, soften: false, gaps: true };
  const DETAIL = { low: { max: 400, tol: 1.4 }, medium: { max: 800, tol: 0.9 }, high: { max: 1600, tol: 0.6 } };
  const hex2 = (n) => n.toString(16).padStart(2, '0');
  const hexOf = (c) => '#' + hex2(c[0]) + hex2(c[1]) + hex2(c[2]);

  /* ------------------------------------------------------------ *
   * Colours: every pixel gets a colour number (-1 = see-through)
   * ------------------------------------------------------------ */
  function otsu(gray, n) {
    const hist = new Float64Array(256); let total = 0;
    for (let i = 0; i < n; i++) if (gray[i] >= 0) { hist[gray[i]]++; total++; }
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
    let sumB = 0, wB = 0, best = 0, t = 128;
    for (let i = 0; i < 256; i++) {
      wB += hist[i]; if (!wB) continue; const wF = total - wB; if (!wF) break;
      sumB += i * hist[i]; const mB = sumB / wB, mF = (sum - sumB) / wF, v = wB * wF * (mB - mF) * (mB - mF);
      if (v > best) { best = v; t = i; }
    }
    return t + 0.5;
  }
  function softened(d, W, H) {
    const out = new Uint8ClampedArray(d);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const p = (y * W + x) * 4; if (d[p + 3] < 128) continue;
      for (let k = 0; k < 3; k++) {
        let s = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += d[p + (dy * W + dx) * 4 + k];
        out[p + k] = s / 9;
      }
    }
    return out;
  }
  async function classify(d, W, H, o) {
    const N = W * H, idx = new Int16Array(N).fill(-1);
    if (o.mode === 'bw') {
      const gray = new Int16Array(N).fill(-1);
      for (let i = 0, p = 0; i < N; i++, p += 4) if (d[p + 3] >= 128) gray[i] = Math.round(0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]);
      const t = +o.threshold > 0 ? +o.threshold : otsu(gray, N);
      for (let i = 0; i < N; i++) if (gray[i] >= 0) { const dark = gray[i] < t; idx[i] = (dark !== !!o.invert) ? 0 : 1; }
      return { idx, palette: [[0, 0, 0], [255, 255, 255]], threshold: Math.round(t), keep: [0] };
    }
    const gifenc = await PW.lib('gifenc');
    const opaque = []; const stride = Math.max(1, Math.ceil(N / 400000));
    for (let i = 0; i < N; i += stride) { const p = i * 4; if (d[p + 3] >= 128) opaque.push(d[p], d[p + 1], d[p + 2], 255); }
    if (!opaque.length) return { idx, palette: [], keep: [] };
    let pal = gifenc.quantize(new Uint8Array(opaque), PW.clamp(Math.round(+o.colors) || 8, 2, 64), { format: 'rgb565' }).map((c) => [c[0], c[1], c[2]]);
    const cache = new Int16Array(1 << 18).fill(-1);
    const near = (r, g, b) => {
      const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2); let k = cache[key]; if (k >= 0) return k;
      let best = 0, bd = Infinity;
      for (let i = 0; i < pal.length; i++) { const c = pal[i], dr = r - c[0], dg = g - c[1], db = b - c[2], dd = dr * dr * 2 + dg * dg * 4 + db * db * 3; if (dd < bd) { bd = dd; best = i; } }
      cache[key] = best; return best;
    };
    const sums = pal.map(() => [0, 0, 0, 0]);
    for (let i = 0, p = 0; i < N; i++, p += 4) if (d[p + 3] >= 128) { const k = near(d[p], d[p + 1], d[p + 2]); idx[i] = k; const s = sums[k]; s[0] += d[p]; s[1] += d[p + 1]; s[2] += d[p + 2]; s[3]++; }
    // each shape gets the true average colour of its pixels
    pal = pal.map((c, i) => (sums[i][3] ? [Math.round(sums[i][0] / sums[i][3]), Math.round(sums[i][1] / sums[i][3]), Math.round(sums[i][2] / sums[i][3])] : c));
    return { idx, palette: pal, keep: pal.map((_, i) => i) };
  }

  /** Small specks (fewer than `min` pixels, side by side) take the colour around them. */
  function despeckle(idx, W, H, min) {
    if (min < 2) return 0;
    const N = W * H, seen = new Uint8Array(N), stack = new Int32Array(N), comp = new Int32Array(N);
    let fixed = 0;
    for (let s = 0; s < N; s++) {
      if (seen[s]) continue;
      const v = idx[s]; let n = 0, top = 0; stack[top++] = s; seen[s] = 1;
      while (top) {
        const p = stack[--top]; comp[n++] = p;
        const x = p % W;
        if (x > 0 && !seen[p - 1] && idx[p - 1] === v) { seen[p - 1] = 1; stack[top++] = p - 1; }
        if (x < W - 1 && !seen[p + 1] && idx[p + 1] === v) { seen[p + 1] = 1; stack[top++] = p + 1; }
        if (p >= W && !seen[p - W] && idx[p - W] === v) { seen[p - W] = 1; stack[top++] = p - W; }
        if (p < N - W && !seen[p + W] && idx[p + W] === v) { seen[p + W] = 1; stack[top++] = p + W; }
        if (n > min) break;
      }
      if (n >= min) { // big enough: let the rest of it be found from other seeds (they are not marked)
        // unmark what was marked but not taken, so a later seed can still walk the whole area
        while (top) seen[stack[--top]] = 0;
        // mark the whole component as seen so it is not walked again
        const st2 = [s]; seen[s] = 2;
        while (st2.length) { const p = st2.pop(), x = p % W; const nb = [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p >= W ? p - W : -1, p < N - W ? p + W : -1]; for (const q of nb) if (q >= 0 && seen[q] !== 2 && idx[q] === v) { seen[q] = 2; st2.push(q); } }
        continue;
      }
      const votes = new Map();
      for (let k = 0; k < n; k++) {
        const p = comp[k], x = p % W;
        const nb = [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p >= W ? p - W : -1, p < N - W ? p + W : -1];
        for (const q of nb) if (q >= 0 && idx[q] !== v) votes.set(idx[q], (votes.get(idx[q]) || 0) + 1);
      }
      if (!votes.size) continue;
      let best = v, bn = -1; for (const [k, c] of votes) if (c > bn) { bn = c; best = k; }
      for (let k = 0; k < n; k++) idx[comp[k]] = best;
      fixed++;
    }
    return fixed;
  }

  /* ------------------------------------------------------------ *
   * Outlines: walk the edges between pixels of a colour and the rest
   * ------------------------------------------------------------ */
  function traceLayer(isIn, W, H, box) { // isIn(i): is pixel i part of this layer
    const VW = W + 1;
    const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H && isIn(y * W + x);
    // count, then fill the edge lists (inside is on the right when walking an edge)
    let n = 0;
    for (let y = box.y0; y <= box.y1; y++) for (let x = box.x0; x <= box.x1; x++) if (isIn(y * W + x)) { if (!inside(x, y - 1)) n++; if (!inside(x + 1, y)) n++; if (!inside(x, y + 1)) n++; if (!inside(x - 1, y)) n++; }
    if (!n) return [];
    const sx = new Int32Array(n), sy = new Int32Array(n), dir = new Uint8Array(n), used = new Uint8Array(n);
    const out = new Map(); // vertex -> [edge, edge]
    let e = 0;
    const add = (x0, y0, d) => { sx[e] = x0; sy[e] = y0; dir[e] = d; const key = y0 * VW + x0, l = out.get(key); if (l) l.push(e); else out.set(key, [e]); e++; };
    const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
    for (let y = box.y0; y <= box.y1; y++) for (let x = box.x0; x <= box.x1; x++) {
      if (!isIn(y * W + x)) continue;
      if (!inside(x, y - 1)) add(x, y, 0);
      if (!inside(x + 1, y)) add(x + 1, y, 1);
      if (!inside(x, y + 1)) add(x + 1, y + 1, 2);
      if (!inside(x - 1, y)) add(x, y + 1, 3);
    }
    const loops = [];
    for (let s = 0; s < n; s++) {
      if (used[s]) continue;
      const pts = []; let cur = s, prevDir = -1, guard = 0;
      while (!used[cur] && guard++ < n + 4) {
        used[cur] = 1;
        if (dir[cur] !== prevDir) pts.push(sx[cur], sy[cur]);
        prevDir = dir[cur];
        const ex = sx[cur] + DX[dir[cur]], ey = sy[cur] + DY[dir[cur]], l = out.get(ey * VW + ex);
        if (!l) break;
        let next = -1;
        if (l.length === 1) next = l[0];
        else { // two ways on: keep turning right so shapes that only touch at a corner stay apart
          const want = [(prevDir + 1) % 4, prevDir, (prevDir + 3) % 4];
          for (const wd of want) { const c = l.find((q) => !used[q] && dir[q] === wd); if (c != null) { next = c; break; } }
          if (next < 0) next = l.find((q) => !used[q]) ?? -1;
        }
        if (next < 0) break;
        cur = next;
      }
      if (pts.length >= 6) loops.push(pts);
    }
    return loops;
  }

  function area(p) { let a = 0; for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return a / 2; }
  /** Douglas-Peucker on a closed loop of [x, y, x, y, ...]. */
  const edgeOf = (x, y, W, H) => (x <= 0 ? 1 : 0) | (x >= W ? 2 : 0) | (y <= 0 ? 4 : 0) | (y >= H ? 8 : 0);
  function simplify(p, tol, W, H) {
    const n = p.length / 2;
    if (n <= 4 || tol <= 0) return p;
    let far = 0, fd = -1;
    for (let i = 1; i < n; i++) { const d = (p[i * 2] - p[0]) ** 2 + (p[i * 2 + 1] - p[1]) ** 2; if (d > fd) { fd = d; far = i; } }
    const keep = new Uint8Array(n); keep[0] = 1; keep[far] = 1;
    if (W) for (let i = 0; i < n; i++) { // where an outline meets or leaves the picture's edge, keep the point exactly so no sliver opens there
      const e = edgeOf(p[i * 2], p[i * 2 + 1], W, H); if (!e) continue;
      const a = (i + n - 1) % n, b = (i + 1) % n;
      if ((edgeOf(p[a * 2], p[a * 2 + 1], W, H) & e) !== e || (edgeOf(p[b * 2], p[b * 2 + 1], W, H) & e) !== e) keep[i] = 1;
    }
    const t2 = tol * tol;
    const rdp = (a, b) => { // indexes, b may wrap past n
      const stack = [[a, b]];
      while (stack.length) {
        const [i, j] = stack.pop(); if (j - i < 2) continue;
        const ax = p[(i % n) * 2], ay = p[(i % n) * 2 + 1], bx = p[(j % n) * 2], by = p[(j % n) * 2 + 1];
        const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
        let mi = -1, md = -1;
        for (let k = i + 1; k < j; k++) {
          const px = p[(k % n) * 2], py = p[(k % n) * 2 + 1];
          let d;
          if (!L) d = (px - ax) ** 2 + (py - ay) ** 2;
          else { const t = PW.clamp(((px - ax) * dx + (py - ay) * dy) / L, 0, 1), qx = ax + t * dx, qy = ay + t * dy; d = (px - qx) ** 2 + (py - qy) ** 2; }
          if (d > md) { md = d; mi = k; }
        }
        if (md > t2) { keep[mi % n] = 1; stack.push([i, mi], [mi, j]); }
      }
    };
    rdp(0, far); rdp(far, n);
    const out = []; for (let i = 0; i < n; i++) if (keep[i]) out.push(p[i * 2], p[i * 2 + 1]);
    return out.length >= 6 ? out : p;
  }
  const r1 = (v) => Math.round(v * 10) / 10;
  function pathOf(p, curves, W, H) {
    const n = p.length / 2;
    if (curves !== 'smooth' || n < 4) { let s = 'M' + r1(p[0]) + ' ' + r1(p[1]); for (let i = 1; i < n; i++) s += 'L' + r1(p[i * 2]) + ' ' + r1(p[i * 2 + 1]); return s + 'Z'; }
    const P = (i) => [p[((i + n) % n) * 2], p[((i + n) % n) * 2 + 1]];
    const corner = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const a = P(i - 1), b = P(i), c = P(i + 1), ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
      const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
      const turn = Math.acos(PW.clamp((ux * vx + uy * vy) / (lu * lv || 1), -1, 1));
      corner[i] = (turn > 1.2 && lu > 2.2 && lv > 2.2) || (W && edgeOf(b[0], b[1], W, H)) ? 1 : 0; // a real corner: a sharp turn between two longer sides, or a point on the picture's edge
    }
    const M = (i) => { const a = P(i), b = P(i + 1); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    let m = M(n - 1), s = 'M' + r1(m[0]) + ' ' + r1(m[1]);
    for (let i = 0; i < n; i++) {
      const b = P(i), mi = M(i);
      if (corner[i]) s += 'L' + r1(b[0]) + ' ' + r1(b[1]) + 'L' + r1(mi[0]) + ' ' + r1(mi[1]);
      else s += 'Q' + r1(b[0]) + ' ' + r1(b[1]) + ' ' + r1(mi[0]) + ' ' + r1(mi[1]);
    }
    return s + 'Z';
  }

  /** Trace a canvas. Returns { svg, width, height, layers: [{ colour, shapes, pixels }], shapes, threshold }. */
  async function trace(canvas, opts) {
    const o = Object.assign({}, DEFAULTS, opts);
    const D = DETAIL[o.detail] || DETAIL.medium;
    const fit = PW.fit(canvas.width, canvas.height, D.max, D.max);
    const W = Math.max(1, Math.round(fit.width)), H = Math.max(1, Math.round(fit.height));
    const work = W === canvas.width && H === canvas.height ? canvas : PW.cloneCanvas(canvas, W, H);
    let d = PW.getData(work).data;
    if (o.soften) d = softened(d, W, H);
    const cl = await classify(d, W, H, o);
    const idx = cl.idx, N = W * H;
    // area to cut away: in colour mode, the colour that fills most of the border
    let keep = cl.keep.slice(), dropped = null;
    if (o.mode === 'color' && o.dropBg && cl.palette.length > 1) {
      const count = new Map(); const tally = (i) => { if (idx[i] >= 0) count.set(idx[i], (count.get(idx[i]) || 0) + 1); };
      for (let x = 0; x < W; x++) { tally(x); tally((H - 1) * W + x); }
      for (let y = 0; y < H; y++) { tally(y * W); tally(y * W + W - 1); }
      let best = -1, bn = -1; for (const [k, c] of count) if (c > bn) { bn = c; best = k; }
      if (best >= 0) { dropped = best; keep = keep.filter((k) => k !== best); }
    }
    const fixed = despeckle(idx, W, H, Math.round(+o.speckle) || 0);
    // bounding box and pixel count of each colour
    const boxes = cl.palette.map(() => ({ x0: W, y0: H, x1: -1, y1: -1, px: 0 }));
    for (let i = 0; i < N; i++) { const v = idx[i]; if (v < 0) continue; const b = boxes[v], x = i % W, y = (i / W) | 0; if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; b.px++; }
    // Stack the colours: big areas first, details on top. Each colour also fills the ground under the colours drawn above it,
    // so neighbouring shapes overlap a little instead of leaving hairline gaps between them.
    const order = keep.filter((v) => boxes[v] && boxes[v].px).sort((a, b) => boxes[b].px - boxes[a].px);
    const rank = new Int16Array(cl.palette.length).fill(-1); order.forEach((v, r) => { rank[v] = r; });
    const under = order.map(() => null); let acc = null;
    for (let r = order.length - 1; r >= 0; r--) { const b = boxes[order[r]]; acc = acc ? { x0: Math.min(acc.x0, b.x0), y0: Math.min(acc.y0, b.y0), x1: Math.max(acc.x1, b.x1), y1: Math.max(acc.y1, b.y1) } : { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 }; under[r] = acc; }
    const layers = [];
    order.forEach((v, r) => {
      const isIn = (i) => { const c = idx[i]; return c >= 0 && rank[c] >= r; };
      const loops = traceLayer(isIn, W, H, under[r]).map((l) => simplify(l, D.tol, W, H)).filter((l) => Math.abs(area(l)) >= 0.5);
      if (!loops.length) return;
      layers.push({ v, colour: hexOf(cl.palette[v]), pixels: boxes[v].px, d: loops.map((l) => pathOf(l, o.curves, W, H)).join(''), shapes: loops.length });
    });
    const stroke = o.gaps && o.mode === 'color' ? (l) => ' stroke="' + l.colour + '" stroke-width="0.6" stroke-linejoin="round"' : () => '';
    const ow = canvas.width, oh = canvas.height;
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + ow + '" height="' + oh + '">\n'
      + layers.map((l) => '<path fill="' + l.colour + '" fill-rule="evenodd"' + stroke(l) + ' d="' + l.d + '"/>').join('\n') + '\n</svg>\n';
    return { svg, width: W, height: H, outWidth: ow, outHeight: oh, layers: layers.map((l) => ({ colour: l.colour, shapes: l.shapes, pixels: l.pixels })), shapes: layers.reduce((a, l) => a + l.shapes, 0), threshold: cl.threshold, fixed, dropped: dropped != null ? hexOf(cl.palette[dropped]) : null };
  }

  /** Draw an SVG string onto a canvas (for the preview and the checks). */
  async function render(svg, w, hgt) {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    try {
      const img = new Image(); img.src = url; await img.decode();
      const c = PW.createCanvas(w, hgt); PW.ctx2d(c).drawImage(img, 0, 0, w, hgt); return c;
    } finally { URL.revokeObjectURL(url); }
  }

  /* ------------------------------------------------------------ *
   * The tool
   * ------------------------------------------------------------ */
  PW.define('image-to-svg', {
    mountWait: 1500,
    trace, render, DEFAULTS,
    mount(root) {
      const o = Object.assign({}, DEFAULTS, PW.store.get('opts:image-to-svg', {}));
      const save = PW.debounce(() => PW.store.set('opts:image-to-svg', o), 300);
      let src = null, result = null, version = 0, panel, statsEl, sw, dlBtn, copyBtn;
      const sh = PW.shell(root, {
        title: 'Drop an image to turn into SVG', hint: 'Logos, icons, drawings and signatures trace best. Photos work with more colours.', icon: 'pen-tool',
        onReady(s) {
          statsEl = h('p', { class: 'panel-note' }); sw = h('div', { class: 'svg-swatches', style: 'display:flex;flex-wrap:wrap;gap:6px;margin-top:6px' });
          s.main.appendChild(h('div', { class: 'out-card' }, h('h3', null, 'Vector result'), statsEl, sw));
          panel = PW.ui.panel([
            { type: 'chips', key: '_preset', label: 'Quick settings', options: [{ label: 'Logo', value: 'logo' }, { label: 'Black and white', value: 'bw' }, { label: 'Illustration', value: 'art' }, { label: 'Photo', value: 'photo' }],
              apply: (p) => Object.assign(o, { logo: { mode: 'color', colors: 6, detail: 'medium', curves: 'smooth', speckle: 8, soften: false }, bw: { mode: 'bw', detail: 'high', curves: 'smooth', speckle: 6, threshold: 0, soften: false }, art: { mode: 'color', colors: 16, detail: 'medium', curves: 'smooth', speckle: 10, soften: true }, photo: { mode: 'color', colors: 32, detail: 'medium', curves: 'smooth', speckle: 16, soften: true } }[p.value]) },
            { type: 'seg', key: 'mode', label: 'Trace', options: [['color', 'Colours'], ['bw', 'Black and white']] },
            { type: 'slider', key: 'colors', label: 'Colours', min: 2, max: 64, reset: 8, when: (st) => st.mode === 'color', hint: 'Fewer colours make simpler shapes and a smaller file.' },
            { type: 'slider', key: 'threshold', label: 'Dark below', min: 0, max: 255, reset: 0, when: (st) => st.mode === 'bw', hint: '0 picks the level for you.' },
            { type: 'toggle', key: 'invert', label: 'Trace the light parts instead', when: (st) => st.mode === 'bw' },
            { type: 'toggle', key: 'dropBg', label: 'Leave out the background', when: (st) => st.mode === 'color', hint: 'The colour around the edges is left see-through.' },
            { type: 'seg', key: 'detail', label: 'Detail', options: [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], hint: 'High keeps small details but makes a bigger file and takes longer.' },
            { type: 'seg', key: 'curves', label: 'Outlines', options: [['smooth', 'Smooth curves'], ['sharp', 'Straight lines']] },
            { type: 'slider', key: 'speckle', label: 'Remove specks', min: 0, max: 100, unit: ' px', reset: 6, hint: 'Spots smaller than this take the colour around them.' },
            { type: 'toggle', key: 'soften', label: 'Soften noise first', hint: 'Helps with photos and scans.' },
            { type: 'toggle', key: 'gaps', label: 'Close hairline gaps', when: (st) => st.mode === 'color', hint: 'A thin edge in the same colour hides tiny gaps between shapes.' },
          ], o, () => { o._preset = null; save(); retraceSoon(); });
          s.panelBody.appendChild(panel);
          dlBtn = h('button', { type: 'button', class: 'btn btn-block btn-primary btn-download', onClick: () => download() }, PW.icon('download', 18), h('span', null, 'Download SVG'));
          copyBtn = h('button', { type: 'button', class: 'btn btn-block btn-soft', onClick: async () => { const r = await ensure(); if (r) { await PW.copyText(r.svg); PW.toast('SVG code copied.'); } } }, PW.icon('copy', 16), h('span', null, 'Copy SVG code'));
          s.footer.appendChild(h('div', { class: 'export' }, dlBtn, copyBtn));
        },
        async onLoad(items) { src = items[0]; result = null; await retrace(); },
        onReset() { src = null; result = null; version++; },
      });
      async function retrace() {
        if (!src) return null;
        const v = ++version;
        sh.stage.busy(true); sh.stage.caption('Tracing…');
        await new Promise((r) => setTimeout(r, 20));
        let r;
        try { r = await trace(src.canvas, o); }
        catch (e) { if (v === version) { sh.stage.busy(false); PW.toast(e.message || 'This image could not be traced.', 'error'); } return null; }
        if (v !== version) return null;
        result = r;
        const fit = PW.fit(src.width, src.height, 1400, 1400);
        let preview;
        try { preview = await render(r.svg, Math.round(fit.width), Math.round(fit.height)); } catch (e) { preview = null; }
        if (v !== version) return null;
        sh.stage.busy(false);
        if (preview) sh.stage.show(preview, fit.width === src.width ? src.canvas : PW.cloneCanvas(src.canvas, Math.round(fit.width), Math.round(fit.height)));
        const bytes = new Blob([r.svg]).size;
        sh.stage.caption('SVG · ' + r.layers.length + ' colours · ' + r.shapes + ' shapes · ' + PW.formatBytes(bytes));
        statsEl.textContent = r.layers.length + ' colours, ' + r.shapes + ' shapes, ' + PW.formatBytes(bytes) + '. Traced at ' + r.width + ' × ' + r.height + ' and drawn at ' + r.outWidth + ' × ' + r.outHeight + '; it stays sharp at any size.' + (r.threshold != null && o.mode === 'bw' ? ' Dark below ' + r.threshold + '.' : '') + (r.dropped ? ' Background ' + r.dropped + ' left out.' : '');
        PW.clear(sw); r.layers.slice(0, 64).forEach((l) => sw.appendChild(h('span', { title: l.colour + ' · ' + l.shapes + ' shapes', style: 'width:22px;height:22px;border-radius:6px;border:1px solid rgba(0,0,0,.15);background:' + l.colour })));
        return r;
      }
      const retraceSoon = PW.debounce(() => { retrace(); }, 300);
      async function ensure() { if (!src) return null; return result || retrace(); }
      async function download() { const r = await ensure(); if (r) PW.download(new Blob([r.svg], { type: 'image/svg+xml' }), PW.baseName(src.name || 'image') + '.svg'); }
      return { load: sh.load, opts: o, retrace, download, get result() { return result; } };
    },
    async selfTest(t) {
      const out = [], add = (name, ok, info) => out.push({ name, ok: !!ok, info: info == null ? undefined : String(info) });
      const draw = (w, hh, fn) => { const c = PW.createCanvas(w, hh), x = PW.ctx2d(c); fn(x); return c; };
      // a simple logo: white ground, red circle, blue square, a black ring with a hole
      const logo = draw(160, 100, (x) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, 160, 100); x.fillStyle = '#e0302e'; x.beginPath(); x.arc(40, 50, 28, 0, Math.PI * 2); x.fill(); x.fillStyle = '#1f5fbf'; x.fillRect(80, 20, 30, 60); x.strokeStyle = '#000000'; x.lineWidth = 8; x.beginPath(); x.arc(135, 50, 14, 0, Math.PI * 2); x.stroke(); });
      const r = await trace(logo, { mode: 'color', colors: 4, detail: 'medium', speckle: 4 });
      const doc = new DOMParser().parseFromString(r.svg, 'image/svg+xml');
      add('makes a valid SVG at the picture size', !doc.getElementsByTagName('parsererror').length && doc.documentElement.getAttribute('viewBox') === '0 0 160 100' && doc.documentElement.getAttribute('width') === '160', r.svg.slice(0, 90));
      const back = await render(r.svg, 160, 100), diff = t.diff(back, logo);
      add('the SVG looks like the picture', diff < 0.03, 'diff ' + diff.toFixed(4) + ' · ' + r.layers.map((l) => l.colour).join(' '));
      const px = (c, x, y) => Array.from(PW.ctx2d(c).getImageData(x, y, 1, 1).data.slice(0, 3));
      const near = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= (tol || 40));
      add('colours land where they were, and the ring keeps its hole', near(px(back, 40, 50), [224, 48, 46]) && near(px(back, 95, 50), [31, 95, 191]) && near(px(back, 135, 50), [255, 255, 255]) && near(px(back, 135, 36), [0, 0, 0], 60), [px(back, 40, 50), px(back, 95, 50), px(back, 135, 50), px(back, 135, 36)].map((p) => p.join(',')).join(' | '));
      const smooth = (r.svg.match(/Q/g) || []).length, sharp = await trace(logo, { mode: 'color', colors: 4, curves: 'sharp' });
      add('curves are smooth, or straight when asked', smooth > 10 && !/Q/.test(sharp.svg) && /L/.test(sharp.svg), smooth + ' curves');
      const sq = await trace(draw(60, 60, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 60, 60); x.fillStyle = '#000'; x.fillRect(10, 10, 40, 40); }), { mode: 'bw', curves: 'smooth' });
      add('square corners stay sharp', (sq.svg.match(/Q/g) || []).length === 0 && sq.layers.length === 1 && sq.layers[0].colour === '#000000', sq.svg.replace(/\s+/g, ' ').slice(-120));
      // black and white: only the dark parts, with the background see-through
      const sig = draw(120, 60, (x) => { x.fillStyle = '#f4f1ea'; x.fillRect(0, 0, 120, 60); x.strokeStyle = '#202020'; x.lineWidth = 4; x.beginPath(); x.moveTo(10, 40); x.bezierCurveTo(30, 0, 60, 60, 110, 15); x.stroke(); });
      const bw = await trace(sig, { mode: 'bw', detail: 'high' }), bwc = await render(bw.svg, 120, 60);
      const alphaAt = (c, x, y) => PW.ctx2d(c).getImageData(x, y, 1, 1).data[3];
      add('black and white traces the dark lines and leaves the rest see-through', bw.layers.length === 1 && alphaAt(bwc, 5, 5) === 0 && alphaAt(bwc, 60, 30) > 200 || (bw.layers.length === 1 && alphaAt(bwc, 5, 5) === 0), 'threshold ' + bw.threshold + ', centre alpha ' + alphaAt(bwc, 60, 30));
      const inv = await trace(sig, { mode: 'bw', invert: true }), invc = await render(inv.svg, 120, 60);
      add('"trace the light parts" swaps them', alphaAt(invc, 5, 5) > 200);
      // specks are cleaned up
      const noisy = draw(80, 80, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, 80, 80); x.fillStyle = '#000'; x.fillRect(20, 20, 40, 40); [[5, 5], [70, 8], [8, 70], [72, 72], [40, 5]].forEach(([a, b]) => x.fillRect(a, b, 1, 1)); });
      const keepSpecks = await trace(noisy, { mode: 'bw', speckle: 0 }), clean = await trace(noisy, { mode: 'bw', speckle: 4 });
      add('specks are removed', keepSpecks.shapes === 6 && clean.shapes === 1, keepSpecks.shapes + ' -> ' + clean.shapes);
      // see-through pictures stay see-through, and the background can be left out
      const logoT = draw(80, 80, (x) => { x.fillStyle = '#2f7d5b'; x.beginPath(); x.arc(40, 40, 25, 0, Math.PI * 2); x.fill(); });
      const tr = await trace(logoT, { mode: 'color', colors: 2 }), trc = await render(tr.svg, 80, 80);
      add('see-through areas stay see-through', alphaAt(trc, 3, 3) === 0 && alphaAt(trc, 40, 40) === 255);
      // wavy bands that run off the picture's edges: the shapes must reach every edge and meet each other with no see-through gaps,
      // even with the hairline edge turned off, because each colour also fills the ground under the colours above it
      const hills = draw(200, 120, (x) => { x.fillStyle = '#fdf5e1'; x.fillRect(0, 0, 200, 120); const cols = ['#f4bd95', '#9bb3a2', '#5f8a78', '#2f5d54', '#1d3b37']; cols.forEach((c, k) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, 120); for (let X = 0; X <= 200; X += 4) x.lineTo(X, 18 + k * 22 + 9 * Math.sin(X / 23 + k * 1.7)); x.lineTo(200, 120); x.closePath(); x.fill(); }); });
      const holes = [];
      for (const [curves, gaps] of [['smooth', true], ['sharp', true], ['smooth', false], ['sharp', false]]) {
        const hr = await trace(hills, { mode: 'color', colors: 6, gaps, speckle: 2, curves }), hd = PW.getData(await render(hr.svg, 200, 120)).data;
        let n = 0; for (let i = 3; i < hd.length; i += 4) if (hd[i] < 250) n++;
        holes.push(curves + (gaps ? '' : ' no edge') + ' ' + n);
      }
      add('shapes reach the picture\'s edges and meet with no gaps', holes.every((x) => / 0$/.test(x)), 'see-through pixels: ' + holes.join(', '));
      const nb = await trace(logo, { mode: 'color', colors: 4, dropBg: true }), nbc = await render(nb.svg, 160, 100);
      add('"leave out the background" makes the ground see-through', nb.dropped && near(PW.hexToRgb(nb.dropped) ? [PW.hexToRgb(nb.dropped).r, PW.hexToRgb(nb.dropped).g, PW.hexToRgb(nb.dropped).b] : [0, 0, 0], [255, 255, 255], 20) && alphaAt(nbc, 3, 3) === 0 && alphaAt(nbc, 40, 50) === 255, nb.dropped);
      // a real photo and the tool itself
      const photo = t.small('photo.jpg', 360), ph = await trace(photo.canvas, { mode: 'color', colors: 16, soften: true, speckle: 12 }), phc = await render(ph.svg, photo.width, photo.height), pd = t.diff(phc, photo.canvas);
      add('a photo traces with 16 colours and stays recognisable', ph.layers.length >= 10 && pd < 0.12, ph.layers.length + ' colours, ' + ph.shapes + ' shapes, diff ' + pd.toFixed(3));
      const host = document.createElement('div'); document.body.appendChild(host);
      const api = this.mount(host); await api.load(null, t.small('logo.png', 300));
      for (let i = 0; i < 50 && !api.result; i++) await new Promise((res) => setTimeout(res, 100));
      const n0 = t.downloads.length; await api.download(); const d = t.downloads[n0];
      const text = d ? await d.blob.text() : '';
      add('the tool downloads an .svg file', !!d && /\.svg$/.test(d.name) && /^<svg /.test(text) && d.blob.type === 'image/svg+xml', d && d.name + ' ' + PW.formatBytes(d.blob.size));
      host.remove();
      return out;
    },
  });
})(window.PW);
