/* TIFF Editor: edit a TIFF like a PDF, in the browser and offline.
 * Pages: thumbnails, move, turn, copy, delete, add a blank page, add pages from other TIFFs, pictures or PDFs.
 * On a page: text, pen, highlighter, line, arrow, rectangle, ellipse, whiteout, blackout, pictures and
 * signatures. Select to move, resize, restyle or delete. Undo and redo, zoom and full screen.
 * Save as TIFF (pages you did not change are copied exactly), as PDF, or the page as PNG.
 * Uses tools/_tiff-ui.js, tools/_tiff-kit.js and, for PDF, pdf-lib and the PDF kit. */
(function (PW) {
  'use strict';
  const h = (...a) => PW.h(...a);

  PW.addStyle('tiff-editor', `
    .te-tools { display: flex; flex-wrap: wrap; gap: 2px; padding: 6px 8px; border-bottom: 1px solid var(--line); }
    .te-ib { display: inline-flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; min-width: 56px; height: 50px; padding: 0 6px; border: 0; border-radius: 9px; background: transparent; cursor: pointer; font: inherit; font-size: 11.5px; color: var(--ink); }
    .te-ib:hover { background: rgba(0,0,0,.06); }
    .te-ib.on { background: var(--ink); color: #fff; }
    .te-ib:disabled { opacity: .35; cursor: default; background: transparent; }
    .te-sep { width: 1px; background: var(--line); margin: 6px 4px; }
    .te-opts { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 6px 10px; border-bottom: 1px solid var(--line); font-size: 13px; min-height: 44px; background: var(--surface, #fbfaf7); }
    .te-opts label { display: inline-flex; gap: 6px; align-items: center; color: var(--muted); }
    .te-opts input[type=color] { width: 32px; height: 30px; padding: 2px; border: 1px solid var(--line); border-radius: 8px; background: #fff; }
    .te-opts input[type=range] { width: 90px; }
    .te-opts select { height: 32px; padding-top: 0; padding-bottom: 0; line-height: 30px; width: auto; flex: 0 0 auto; }
    .te-view { position: relative; height: 66vh; min-height: 420px; overflow: auto; background: var(--surface-2, #ece8e1); border-radius: 0 0 14px 14px; display: grid; }
    .te-view canvas { margin: auto; display: block; box-shadow: 0 1px 6px rgba(0,0,0,.18); background: #fff; touch-action: none; }
    .te-pad { padding: 14px; margin: auto; position: relative; }
    .te-text { position: absolute; z-index: 3; min-width: 120px; min-height: 1.4em; border: 1px dashed var(--accent, #c2410c); background: rgba(255,255,255,.35); padding: 0 2px; resize: none; overflow: hidden; white-space: pre-wrap; overflow-wrap: anywhere; box-sizing: content-box; font-family: Helvetica, Arial, sans-serif; line-height: 1.2; outline: none; }
    .te-pages { display: grid; gap: 8px; max-height: 360px; overflow: auto; padding: 2px; }
    .te-page { display: grid; grid-template-columns: 72px 1fr; gap: 8px; align-items: center; border: 2px solid transparent; border-radius: 10px; padding: 4px; background: var(--card); cursor: pointer; }
    .te-page.on { border-color: var(--accent, #c2410c); }
    .te-page canvas { max-width: 72px; max-height: 90px; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.15); }
    .te-page .te-wait { width: 64px; height: 80px; display: grid; place-items: center; color: var(--muted); }
    .te-page .te-acts { display: flex; flex-wrap: wrap; gap: 2px; }
    .te-page .te-acts button { border: 0; background: transparent; border-radius: 6px; padding: 3px; cursor: pointer; color: var(--ink); }
    .te-page .te-acts button:hover { background: rgba(0,0,0,.07); }
    .te-page small { color: var(--muted); display: block; }
    .te-full { position: fixed; inset: 0; z-index: 900; background: var(--bg, #f6f2eb); display: flex; flex-direction: column; }
    .te-full .te-view { flex: 1; height: auto; }
  `);

  const TOOLS = [
    ['select', 'Select', 'mouse-pointer-2'], ['text', 'Text', 'type'], ['pen', 'Pen', 'pen-tool'], ['highlight', 'Highlight', 'highlighter'],
    ['line', 'Line', 'minus'], ['arrow', 'Arrow', 'move-up-right'], ['rect', 'Box', 'square'], ['ellipse', 'Ellipse', 'circle'],
    ['whiteout', 'Whiteout', 'eraser'], ['blackout', 'Blackout', 'square-dashed'], ['image', 'Picture', 'image-plus'], ['sign', 'Signature', 'signature'],
  ];
  const FONTS = [['Helvetica, Arial, sans-serif', 'Sans'], ['"Times New Roman", Times, serif', 'Serif'], ['"Courier New", Courier, monospace', 'Mono'], ['"Segoe Script", "Brush Script MT", cursive', 'Hand']];

  /* ------------------------------------------------------------------ *
   * Geometry. Objects live in the page's own (unturned) pixels. The view turns page and objects together.
   * ------------------------------------------------------------------ */
  // Break text into lines no wider than maxW (ctx already has the font set). Long words are split.
  function wrapText(ctx, text, maxW) {
    const fits = (t) => ctx.measureText(t).width <= maxW, out = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      for (const w of para.split(/( +)/)) {
        if (!w) continue;
        if (fits(line + w)) { line += w; continue; }
        if (!w.trim()) { out.push(line); line = ''; continue; }
        if (line.trim()) { out.push(line.replace(/ +$/, '')); line = ''; }
        if (fits(w)) { line = w; continue; }
        for (const ch of w) { if (line && !fits(line + ch)) { out.push(line); line = ch; } else line += ch; }
      }
      out.push(line.replace(/ +$/, ''));
    }
    return out.join('\n');
  }
  function turnedSize(w, hh, rot) { return rot % 180 ? { w: hh, h: w } : { w, h: hh }; }
  /** Unturned page point -> turned page point (same maths as drawing a turned canvas). */
  function toTurned(x, y, w, hh, rot) {
    const t = turnedSize(w, hh, rot), dx = x - w / 2, dy = y - hh / 2, a = rot * Math.PI / 180;
    return { x: t.w / 2 + dx * Math.cos(a) - dy * Math.sin(a), y: t.h / 2 + dx * Math.sin(a) + dy * Math.cos(a) };
  }
  /** Turned page point -> unturned page point. */
  function fromTurned(x, y, w, hh, rot) {
    const t = turnedSize(w, hh, rot), dx = x - t.w / 2, dy = y - t.h / 2, a = -rot * Math.PI / 180;
    return { x: w / 2 + dx * Math.cos(a) - dy * Math.sin(a), y: hh / 2 + dx * Math.sin(a) + dy * Math.cos(a) };
  }
  /** Box around an object, in page pixels. */
  function bounds(ob, x) {
    if (ob.t === 'pen') { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; ob.pts.forEach(([px, py]) => { a = Math.min(a, px); b = Math.min(b, py); c = Math.max(c, px); d = Math.max(d, py); }); const m = ob.lw / 2; return { x: a - m, y: b - m, w: c - a + 2 * m, h: d - b + 2 * m }; }
    if (ob.t === 'line' || ob.t === 'arrow') { const m = ob.lw * 2; return { x: Math.min(ob.x1, ob.x2) - m, y: Math.min(ob.y1, ob.y2) - m, w: Math.abs(ob.x2 - ob.x1) + 2 * m, h: Math.abs(ob.y2 - ob.y1) + 2 * m }; }
    if (ob.t === 'text') {
      const lines = String(ob.text).split('\n'), lh = ob.size * 1.2;
      let w = ob.size * 0.6 * Math.max(...lines.map((l) => l.length));
      if (x) { x.font = font(ob); w = Math.max(...lines.map((l) => x.measureText(l).width)); }
      return { x: ob.x, y: ob.y, w: Math.max(4, w), h: lh * lines.length };
    }
    return { x: Math.min(ob.x, ob.x + ob.w), y: Math.min(ob.y, ob.y + ob.h), w: Math.abs(ob.w), h: Math.abs(ob.h) };
  }
  const font = (ob) => (ob.bold ? 'bold ' : '') + (ob.italic ? 'italic ' : '') + ob.size + 'px ' + (ob.font || FONTS[0][0]);

  /** Draw one object onto a context that is already in page pixels. */
  function drawObj(x, ob) {
    x.save();
    x.globalAlpha = ob.alpha == null ? 1 : ob.alpha;
    if (ob.t === 'pen') {
      if (ob.hl) x.globalCompositeOperation = 'multiply';
      x.strokeStyle = ob.color; x.lineWidth = ob.lw; x.lineCap = ob.hl ? 'butt' : 'round'; x.lineJoin = 'round';
      x.beginPath(); ob.pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py)));
      if (ob.pts.length === 1) x.lineTo(ob.pts[0][0] + 0.1, ob.pts[0][1]);
      x.stroke();
    } else if (ob.t === 'line' || ob.t === 'arrow') {
      x.strokeStyle = x.fillStyle = ob.color; x.lineWidth = ob.lw; x.lineCap = 'round';
      x.beginPath(); x.moveTo(ob.x1, ob.y1); x.lineTo(ob.x2, ob.y2); x.stroke();
      if (ob.t === 'arrow') {
        const a = Math.atan2(ob.y2 - ob.y1, ob.x2 - ob.x1), L = Math.max(10, ob.lw * 4);
        x.beginPath(); x.moveTo(ob.x2, ob.y2);
        x.lineTo(ob.x2 - L * Math.cos(a - 0.45), ob.y2 - L * Math.sin(a - 0.45));
        x.lineTo(ob.x2 - L * Math.cos(a + 0.45), ob.y2 - L * Math.sin(a + 0.45)); x.closePath(); x.fill();
      }
    } else if (ob.t === 'rect' || ob.t === 'ellipse') {
      const b = bounds(ob);
      x.beginPath();
      if (ob.t === 'rect') x.rect(b.x, b.y, b.w, b.h); else x.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2, 0, 0, Math.PI * 2);
      if (ob.fill) { x.fillStyle = ob.fill; x.fill(); }
      if (ob.lw > 0 && ob.color) { x.strokeStyle = ob.color; x.lineWidth = ob.lw; x.stroke(); }
    } else if (ob.t === 'text') {
      x.font = font(ob); x.fillStyle = ob.color; x.textBaseline = 'top';
      String(ob.text).split('\n').forEach((l, i) => x.fillText(l, ob.x, ob.y + i * ob.size * 1.2));
    } else if (ob.t === 'img') {
      x.drawImage(ob.img, ob.x, ob.y, ob.w, ob.h);
    }
    x.restore();
  }

  /** The finished page: picture, then every object, then the turn. Returns a canvas. */
  function compose(base, objs, rot) {
    let c = base;
    if (objs && objs.length) {
      c = PW.createCanvas(base.width, base.height);
      const x = PW.ctx2d(c);
      x.drawImage(base, 0, 0);
      objs.forEach((ob) => drawObj(x, ob));
    }
    return rot ? PW.tiffUi.turn(c, rot) : c;
  }

  /** Is a canvas only pure black and white (so it can stay 1 bit)? */
  function onlyBW(c) {
    const d = PW.ctx2d(c).getImageData(0, 0, c.width, c.height).data;
    for (let i = 0; i < d.length; i += 4) { const r = d[i]; if ((r !== 0 && r !== 255) || d[i + 1] !== r || d[i + 2] !== r || d[i + 3] !== 255) return false; }
    return true;
  }

  function hit(ob, px, py, x, tol) {
    const b = bounds(ob, x), m = tol || 6;
    if (ob.t === 'line' || ob.t === 'arrow') {
      const vx = ob.x2 - ob.x1, vy = ob.y2 - ob.y1, L = vx * vx + vy * vy || 1;
      const t = PW.clamp(((px - ob.x1) * vx + (py - ob.y1) * vy) / L, 0, 1), dx = ob.x1 + t * vx - px, dy = ob.y1 + t * vy - py;
      return Math.sqrt(dx * dx + dy * dy) <= ob.lw / 2 + m;
    }
    return px >= b.x - m && px <= b.x + b.w + m && py >= b.y - m && py <= b.y + b.h + m;
  }
  function moveObj(ob, dx, dy) {
    if (ob.t === 'pen') ob.pts = ob.pts.map(([a, b]) => [a + dx, b + dy]);
    else if (ob.t === 'line' || ob.t === 'arrow') { ob.x1 += dx; ob.y1 += dy; ob.x2 += dx; ob.y2 += dy; }
    else { ob.x += dx; ob.y += dy; }
  }
  const clone = (ob) => Object.assign({}, ob, ob.pts ? { pts: ob.pts.map((p) => p.slice()) } : null);

  /* ------------------------------------------------------------------ */
  function mountTool(root, T) {
    const K = PW.tiffKit;
    const st = Object.assign({ tool: 'pen', color: '#d32f2f', lw: 4, fill: '', size: 40, font: FONTS[0][0], bold: false, hlColor: '#ffe14d', zoom: 'fit', saveAs: 'tiff', comp: 'auto', jpegQ: 85 }, PW.store.get('opts:tiff-editor', {}));
    const keep = PW.debounce(() => PW.store.set('opts:tiff-editor', st), 300);
    let pages = [], cur = 0, sel = null, files = [], undo = [], redo = [], gen = 0, busy = false, uid = 0;
    let view, pad, cv, optsEl, toolBtns = {}, pagesEl, result, progress, saveBtn, zoomLbl, undoBtn, redoBtn, cardEl, saveSel, compSel;
    const baseCache = new Map();
    let base = null; // canvas of the current page's picture

    /* ---- pages ---- */
    const newPage = (o) => Object.assign({ id: ++uid, rot: 0, objs: [], dirty: false }, o);
    async function baseOf(p) {
      if (baseCache.has(p.id)) return baseCache.get(p.id);
      let c;
      if (p.blank) { c = PW.createCanvas(p.blank.w, p.blank.h); const x = PW.ctx2d(c); x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); }
      else if (p.canvas) c = p.canvas;
      else c = (await K.page(p.file.bytes, p.index)).canvas;
      baseCache.set(p.id, c);
      if (baseCache.size > 4) { const first = baseCache.keys().next().value; if (first !== p.id && !pages.some((q) => q.id === first && q.canvas)) baseCache.delete(first); }
      return c;
    }
    const sizeOf = (p) => (p.blank ? p.blank : p.canvas ? { w: p.canvas.width, h: p.canvas.height } : { w: p.info.width, h: p.info.height });

    /* ---- undo ---- */
    const snap = () => ({ pages: pages.map((p) => Object.assign({}, p, { objs: p.objs.map(clone) })), cur });
    function remember() { undo.push(snap()); if (undo.length > 80) undo.shift(); redo = []; paintButtons(); }
    function restore(s) { pages = s.pages; cur = Math.min(s.cur, pages.length - 1); sel = null; showPage(); paintPages(); paintButtons(); }
    function doUndo() { if (!undo.length) return; redo.push(snap()); restore(undo.pop()); }
    function doRedo() { if (!redo.length) return; undo.push(snap()); restore(redo.pop()); }

    /* ---- drawing the view ---- */
    let scale = 1;
    function fit() {
      const p = pages[cur]; if (!p) return 1;
      const s = sizeOf(p), t = turnedSize(s.w, s.h, p.rot);
      if (st.zoom === 'fit') return Math.min((view.clientWidth || 800) - 30, 4000) / t.w;
      if (st.zoom === 'page') return Math.min(((view.clientWidth || 800) - 30) / t.w, ((view.clientHeight || 600) - 30) / t.h);
      return +st.zoom;
    }
    function draw(extra) {
      const p = pages[cur]; if (!p || !base) return;
      scale = fit();
      const t = turnedSize(base.width, base.height, p.rot), dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = Math.max(1, Math.round(t.w * scale)), H = Math.max(1, Math.round(t.h * scale));
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      const x = PW.ctx2d(cv);
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height);
      const k = scale * dpr;
      x.setTransform(k, 0, 0, k, 0, 0);
      x.translate(t.w / 2, t.h / 2); x.rotate(p.rot * Math.PI / 180); x.translate(-base.width / 2, -base.height / 2);
      x.imageSmoothingQuality = 'high';
      x.drawImage(base, 0, 0);
      p.objs.forEach((ob) => drawObj(x, ob));
      if (extra) drawObj(x, extra);
      if (sel && p.objs.includes(sel)) {
        const b = bounds(sel, x), m = 4 / scale;
        x.save(); x.strokeStyle = '#2563eb'; x.lineWidth = 1.5 / scale; x.setLineDash([6 / scale, 4 / scale]);
        x.strokeRect(b.x - m, b.y - m, b.w + 2 * m, b.h + 2 * m);
        if (resizable(sel)) { x.setLineDash([]); x.fillStyle = '#2563eb'; const s = 10 / scale; x.fillRect(b.x + b.w + m - s / 2, b.y + b.h + m - s / 2, s, s); }
        x.restore();
      }
      if (zoomLbl) zoomLbl.textContent = Math.round(scale * 100) + '%';
    }
    const resizable = (ob) => ob.t === 'rect' || ob.t === 'ellipse' || ob.t === 'img' || ob.t === 'text';

    async function showPage() {
      const p = pages[cur]; if (!p) return;
      const my = ++gen;
      try { const b = await baseOf(p); if (my !== gen) return; base = b; draw(); } catch (e) { PW.toast(e.message || 'This page could not be read.', 'error'); }
      paintPages(false);
    }

    /* ---- pointer ---- */
    function pagePoint(e) {
      const r = cv.getBoundingClientRect(), p = pages[cur];
      const tx = (e.clientX - r.left) / scale, ty = (e.clientY - r.top) / scale;
      return fromTurned(tx, ty, base.width, base.height, p.rot);
    }
    let act = null;
    function down(e) {
      if (!base || e.button > 0) return;
      const p = pages[cur], pt = pagePoint(e), tool = st.tool, lw = st.lw / scale * (scale > 1 ? 1 : 1);
      void lw;
      cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
      const x = PW.ctx2d(cv);
      if (tool === 'select') {
        if (sel && resizable(sel)) {
          const b = bounds(sel, x), m = 4 / scale, s = 12 / scale;
          if (Math.abs(pt.x - (b.x + b.w + m)) < s && Math.abs(pt.y - (b.y + b.h + m)) < s) { remember(); act = { kind: 'resize', ob: sel, start: pt, b, size: sel.size }; return; }
        }
        const found = p.objs.slice().reverse().find((ob) => hit(ob, pt.x, pt.y, x, 6 / scale));
        sel = found || null; syncOpts(); draw();
        if (found) { remember(); act = { kind: 'move', ob: found, last: pt, moved: false }; }
        return;
      }
      if (tool === 'text') { e.preventDefault(); startText(pt); return; }
      if (tool === 'image' || tool === 'sign') return;
      const width = Math.max(1, st.lw * (base.width / 1000));
      const ob = tool === 'pen' ? { t: 'pen', pts: [[pt.x, pt.y]], color: st.color, lw: width }
        : tool === 'highlight' ? { t: 'pen', hl: true, pts: [[pt.x, pt.y]], color: st.hlColor, lw: width * 4, alpha: 0.45 }
        : tool === 'line' || tool === 'arrow' ? { t: tool, x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, color: st.color, lw: width }
        : tool === 'whiteout' ? { t: 'rect', x: pt.x, y: pt.y, w: 0, h: 0, fill: '#ffffff', lw: 0 }
        : tool === 'blackout' ? { t: 'rect', x: pt.x, y: pt.y, w: 0, h: 0, fill: '#000000', lw: 0 }
        : { t: tool, x: pt.x, y: pt.y, w: 0, h: 0, color: st.color, lw: width, fill: st.fill || '' };
      act = { kind: 'draw', ob, start: pt, shift: e.shiftKey };
    }
    function move(e) {
      if (!act) return;
      const pt = pagePoint(e), ob = act.ob;
      if (act.kind === 'move') { moveObj(ob, pt.x - act.last.x, pt.y - act.last.y); act.last = pt; act.moved = true; draw(); return; }
      if (act.kind === 'resize') {
        const dx = pt.x - act.start.x, dy = pt.y - act.start.y;
        if (ob.t === 'text') ob.size = Math.max(6, Math.round(act.size * (act.b.h + dy) / act.b.h));
        else if (ob.t === 'img') { const s = Math.max(0.05, (act.b.w + dx) / act.b.w); ob.w = act.b.w * s; ob.h = act.b.h * s; ob.x = act.b.x; ob.y = act.b.y; }
        else { ob.x = act.b.x; ob.y = act.b.y; ob.w = Math.max(2, act.b.w + dx); ob.h = Math.max(2, act.b.h + dy); }
        draw(); return;
      }
      if (ob.t === 'pen') { const l = ob.pts[ob.pts.length - 1]; if (Math.abs(l[0] - pt.x) + Math.abs(l[1] - pt.y) > 1.5 / scale) ob.pts.push([pt.x, pt.y]); }
      else if (ob.t === 'line' || ob.t === 'arrow') {
        let x2 = pt.x, y2 = pt.y;
        if (e.shiftKey) { const a = Math.round(Math.atan2(y2 - ob.y1, x2 - ob.x1) / (Math.PI / 4)) * Math.PI / 4, L = Math.hypot(x2 - ob.x1, y2 - ob.y1); x2 = ob.x1 + L * Math.cos(a); y2 = ob.y1 + L * Math.sin(a); }
        ob.x2 = x2; ob.y2 = y2;
      } else {
        ob.w = pt.x - act.start.x; ob.h = pt.y - act.start.y;
        if (e.shiftKey) { const s = Math.max(Math.abs(ob.w), Math.abs(ob.h)); ob.w = Math.sign(ob.w || 1) * s; ob.h = Math.sign(ob.h || 1) * s; }
      }
      draw(ob);
    }
    function up() {
      if (!act) return;
      const a = act; act = null;
      if (a.kind === 'move' && !a.moved) { undo.pop(); paintButtons(); draw(); return; }
      if (a.kind === 'draw') {
        const ob = a.ob, b = bounds(ob);
        const tiny = (ob.t === 'rect' || ob.t === 'ellipse') && (b.w < 2 || b.h < 2) || (ob.t === 'line' || ob.t === 'arrow') && Math.hypot(ob.x2 - ob.x1, ob.y2 - ob.y1) < 2;
        if (tiny) { draw(); return; }
        if (ob.t === 'rect' || ob.t === 'ellipse') { ob.x = b.x; ob.y = b.y; ob.w = b.w; ob.h = b.h; }
        remember(); pages[cur].objs.push(ob); pages[cur].dirty = true;
      } else pages[cur].dirty = true;
      draw(); paintPages(false);
    }

    /* ---- text ---- */
    let textBox = null;
    function startText(pt, existing) {
      endText();
      const p = pages[cur], tp = toTurned(pt.x, pt.y, base.width, base.height, p.rot);
      const ob = existing || { t: 'text', x: pt.x, y: pt.y, text: '', size: Math.max(6, Math.round(st.size * base.width / 1000 * 2)), color: st.color, font: st.font, bold: st.bold };
      const ta = h('textarea', { class: 'te-text', rows: 1, spellcheck: true, 'aria-label': 'Text on the page' });
      ta.value = ob.text;
      ta.style.left = (14 + tp.x * scale) + 'px'; ta.style.top = (14 + tp.y * scale) + 'px';
      ta.style.fontSize = Math.max(8, ob.size * scale) + 'px'; ta.style.color = ob.color; ta.style.fontWeight = ob.bold ? '700' : '400'; ta.style.fontFamily = ob.font;
      const pw = (p.rot % 180 ? base.height : base.width) * scale;
      ta.style.maxWidth = Math.max(60, pw - tp.x * scale - 4) + 'px';
      const maxW = Math.max(60, pw - tp.x * scale - 4), mctx = PW.ctx2d(cv);
      const grow = () => {
        mctx.save(); mctx.font = (ob.bold ? 'bold ' : '') + Math.max(8, ob.size * scale) + 'px ' + (ob.font || FONTS[0][0]);
        const wide = Math.max(0, ...ta.value.split('\n').map((l) => mctx.measureText(l + ' ').width)); mctx.restore();
        ta.style.width = Math.min(maxW, Math.ceil(wide) + 4) + 'px'; ta.style.height = '0px'; ta.style.height = ta.scrollHeight + 'px';
      };
      ta.addEventListener('input', grow);
      pad.appendChild(ta); grow();
      textBox = { ta, ob, existing: !!existing, before: existing ? ob.text : null, maxW: maxW / scale };
      if (existing) { ob.hidden = true; ob._text = ob.text; ob.text = ''; draw(); }
      setTimeout(() => ta.focus(), 0);
      ta.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); endText(true); } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); endText(); } e.stopPropagation(); });
      ta.addEventListener('blur', () => setTimeout(() => endText(), 0));
    }
    function endText(cancel) {
      if (!textBox) return;
      const { ta, ob, existing, maxW } = textBox; textBox = null;
      ta.remove();
      let txt = ta.value.replace(/\s+$/, '');
      if (txt) { const c = PW.ctx2d(cv); c.save(); c.font = font(ob); txt = wrapText(c, txt, maxW); c.restore(); }
      if (existing) {
        delete ob.hidden;
        if (cancel || txt === ob._text) { ob.text = ob._text; delete ob._text; draw(); return; }
        delete ob._text;
        remember();
        if (!txt) pages[cur].objs.splice(pages[cur].objs.indexOf(ob), 1); else ob.text = txt;
      } else {
        if (cancel || !txt) { draw(); return; }
        ob.text = txt; remember(); pages[cur].objs.push(ob); sel = ob;
      }
      pages[cur].dirty = true; draw(); paintPages(false);
    }

    /* ---- pictures and signatures ---- */
    function placeImage(c) {
      const p = pages[cur]; if (!p || !base) return;
      const maxW = base.width * 0.4, s = Math.min(1, maxW / c.width), w = c.width * s, hh = c.height * s;
      const ob = { t: 'img', img: c, x: (base.width - w) / 2, y: (base.height - hh) / 2, w, h: hh };
      remember(); p.objs.push(ob); p.dirty = true; sel = ob; setTool('select'); draw(); paintPages(false);
    }
    function pickImage() {
      const inp = h('input', { type: 'file', accept: 'image/*,.tif,.tiff', hidden: true, onChange: async () => {
        const f = inp.files[0]; inp.remove(); if (!f) return;
        try { const s = await PW.readImage(f, { maxPixels: 16e6 }); placeImage(s.canvas); } catch (e) { PW.toast(e.message, 'error'); }
      } });
      document.body.appendChild(inp); inp.click();
    }
    function signPad() {
      const c = PW.createCanvas(900, 300), x = PW.ctx2d(c);
      const dlg = h('div', { class: 'te-sign out-card', style: 'position:fixed;inset:auto 0 0 0;margin:auto;top:10vh;max-width:560px;z-index:950;padding:14px;box-shadow:0 18px 48px rgba(0,0,0,.25)' });
      const pad2 = h('canvas', { width: 900, height: 300, style: 'width:100%;background:#fff;border:1px solid var(--line);border-radius:10px;touch-action:none;cursor:crosshair' });
      const px = PW.ctx2d(pad2); px.lineWidth = 5; px.lineCap = px.lineJoin = 'round'; px.strokeStyle = '#111';
      let drawing = false, any = false;
      const at = (e) => { const r = pad2.getBoundingClientRect(); return [(e.clientX - r.left) * 900 / r.width, (e.clientY - r.top) * 300 / r.height]; };
      pad2.addEventListener('pointerdown', (e) => { drawing = true; any = true; const [a, b] = at(e); px.beginPath(); px.moveTo(a, b); px.lineTo(a + 0.1, b); px.stroke(); try { pad2.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } });
      pad2.addEventListener('pointermove', (e) => { if (!drawing) return; const [a, b] = at(e); px.lineTo(a, b); px.stroke(); });
      pad2.addEventListener('pointerup', () => { drawing = false; });
      const typed = h('input', { type: 'text', class: 'input', placeholder: 'Or type your name' });
      const close = () => dlg.remove();
      const use = () => {
        let out;
        if (typed.value.trim()) {
          const t = typed.value.trim(); x.clearRect(0, 0, c.width, c.height); x.fillStyle = st.color === '#d32f2f' ? '#111111' : st.color;
          x.font = '120px "Segoe Script", "Brush Script MT", cursive'; x.textBaseline = 'middle';
          const w = Math.min(880, x.measureText(t).width); x.fillText(t, (900 - w) / 2, 150, 880); out = c;
        } else if (any) out = pad2;
        if (!out) { PW.toast('Draw or type a signature first.', 'error'); return; }
        placeImage(trim(out)); close();
      };
      dlg.append(h('h3', null, 'Add a signature'), h('p', { class: 'muted' }, 'Draw with your mouse, finger or pen, or type your name.'), pad2, typed,
        h('div', { style: 'display:flex;gap:8px;margin-top:10px;justify-content:flex-end' },
          h('button', { type: 'button', class: 'btn btn-ghost', onClick: () => { px.clearRect(0, 0, 900, 300); any = false; typed.value = ''; } }, 'Clear'),
          h('button', { type: 'button', class: 'btn btn-ghost', onClick: close }, 'Cancel'),
          h('button', { type: 'button', class: 'btn btn-primary', onClick: use }, 'Place on page')));
      document.body.appendChild(dlg);
    }
    /** Crop a canvas to what is drawn on it. */
    function trim(c) {
      const d = PW.ctx2d(c).getImageData(0, 0, c.width, c.height).data;
      let a = c.width, b = c.height, e = -1, f = -1;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 8) { if (x < a) a = x; if (x > e) e = x; if (y < b) b = y; if (y > f) f = y; }
      if (e < 0) return c;
      const out = PW.createCanvas(e - a + 9, f - b + 9); PW.ctx2d(out).drawImage(c, a - 4, b - 4, out.width, out.height, 0, 0, out.width, out.height);
      return out;
    }

    /* ---- page list ---- */
    const thumbCache = new Map();
    async function thumbOf(p) {
      const key = p.id + ':' + p.objs.length + ':' + p.rot + ':' + (p.ver || 0);
      if (thumbCache.has(key)) return thumbCache.get(key);
      const b = await baseOf(p), c = compose(b, p.objs, p.rot), s = Math.min(1, 140 / Math.max(c.width, c.height));
      const t = PW.createCanvas(Math.max(1, Math.round(c.width * s)), Math.max(1, Math.round(c.height * s)));
      PW.ctx2d(t).drawImage(c, 0, 0, t.width, t.height);
      thumbCache.set(key, t);
      return t;
    }
    function paintPages(full) {
      if (!pagesEl) return;
      void full;
      PW.clear(pagesEl);
      pages.forEach((p, i) => {
        const box = h('span', { class: 'te-wait' }, String(i + 1));
        const b = (icon, label, fn, dis) => h('button', { type: 'button', title: label, 'aria-label': label, disabled: !!dis, onClick: (e) => { e.stopPropagation(); fn(); } }, PW.icon(icon, 15));
        const s = sizeOf(p);
        const row = h('div', { class: 'te-page' + (i === cur ? ' on' : ''), tabindex: '0', onClick: () => go(i) }, box,
          h('div', null, h('b', null, 'Page ' + (i + 1)), h('small', null, (p.blank ? 'Blank, ' : '') + s.w + ' × ' + s.h + (p.objs.length ? ' · ' + T.plural(p.objs.length, 'edit') : '') + (p.rot ? ' · turned' : '')),
            h('div', { class: 'te-acts' },
              b('arrow-up', 'Move up', () => movePage(i, i - 1), i === 0), b('arrow-down', 'Move down', () => movePage(i, i + 1), i === pages.length - 1),
              b('rotate-ccw', 'Turn left', () => turnPage(i, 270)), b('rotate-cw', 'Turn right', () => turnPage(i, 90)),
              b('copy', 'Copy page', () => dupPage(i)), b('file-plus', 'Blank page after', () => blankAfter(i)), b('trash-2', 'Delete page', () => delPage(i), pages.length < 2))));
        row.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(i); });
        pagesEl.appendChild(row);
        thumbOf(p).then((t) => { if (box.isConnected) box.replaceWith(t); }, () => {});
      });
    }
    function go(i) { endText(); cur = PW.clamp(i, 0, pages.length - 1); sel = null; syncOpts(); showPage(); }
    function movePage(a, b) { if (b < 0 || b >= pages.length) return; remember(); const [m] = pages.splice(a, 1); pages.splice(b, 0, m); if (cur === a) cur = b; else if (cur === b) cur = a; paintPages(); showPage(); }
    function turnPage(i, d) { remember(); pages[i].rot = (pages[i].rot + d) % 360; if (i === cur) draw(); paintPages(); }
    function dupPage(i) { remember(); const p = pages[i], q = newPage(Object.assign({}, p, { id: undefined, objs: p.objs.map(clone) })); q.id = ++uid; if (baseCache.has(p.id)) baseCache.set(q.id, baseCache.get(p.id)); pages.splice(i + 1, 0, q); paintPages(); }
    function delPage(i) { if (pages.length < 2) return; remember(); pages.splice(i, 1); if (cur >= pages.length) cur = pages.length - 1; sel = null; paintPages(); showPage(); }
    function blankAfter(i) { remember(); const s = sizeOf(pages[i]); pages.splice(i + 1, 0, newPage({ blank: { w: s.w, h: s.h }, dpi: pages[i].dpi, info: { width: s.w, height: s.h, dpi: pages[i].dpi } })); cur = i + 1; paintPages(); showPage(); }
    async function addFrom(list) {
      const added = [];
      for (const f of list) {
        try {
          const isTif = PW.isTiffFile(f) || await PW.looksLikeTiff(f);
          if (isTif) { const t = await T.open(f); files.push(t); t.info.pages.forEach((info, i) => added.push(newPage({ file: t, index: i, info, dpi: info.dpi }))); }
          else if (/\.pdf$/i.test(f.name || '') || f.type === 'application/pdf') {
            if (!PW.pdfKit) await PW.loadScript('tools/_pdf-kit.js');
            const PK = PW.pdfKit, r = await PK.readFile(f), v = await PK.openView(r.bytes), kit = await PK.view();
            for (let k = 1; k <= v.numPages; k++) { const c = await kit.renderPage(await v.getPage(k), { scale: 200 / 72, background: '#ffffff' }); added.push(newPage({ canvas: c, dpi: 200, info: { width: c.width, height: c.height, dpi: 200, compression: 0 } })); }
            v.destroy();
          } else { const s = await PW.readImage(f, { maxPixels: 40e6 }); added.push(newPage({ canvas: s.canvas, dpi: 0, info: { width: s.width, height: s.height, dpi: 0, compression: 0 } })); }
        } catch (e) { PW.toast((f.name || 'File') + ': ' + (e.message || e), 'error'); }
      }
      if (!added.length) return;
      remember();
      added.forEach((p) => { p.dirty = !p.file; });
      pages.splice(cur + 1, 0, ...added); cur = cur + 1; paintPages(); showPage();
      PW.toast(T.plural(added.length, 'page') + ' added.');
    }

    /* ---- options row ---- */
    function setTool(t) { endText(); st.tool = t; keep(); if (t !== 'select') sel = null; Object.entries(toolBtns).forEach(([k, b]) => b.classList.toggle('on', k === t)); syncOpts(); draw(); if (cv) cv.style.cursor = t === 'select' ? 'default' : t === 'text' ? 'text' : 'crosshair'; if (t === 'image') { pickImage(); } if (t === 'sign') { signPad(); } }
    function syncOpts() {
      if (!optsEl) return;
      PW.clear(optsEl);
      const ob = sel, tool = ob ? (ob.t === 'pen' ? (ob.hl ? 'highlight' : 'pen') : ob.t === 'img' ? 'image' : ob.t) : st.tool;
      const restyle = (fn) => { if (sel) { remember(); fn(sel); pages[cur].dirty = true; draw(); paintPages(false); } };
      const colour = (label, key, obKey) => { const i = h('input', { type: 'color', value: (ob && ob[obKey]) || st[key] || '#000000', onInput: () => { st[key] = i.value; keep(); } , onChange: () => restyle((o) => { o[obKey] = i.value; }) }); return h('label', null, label, i); };
      const width = () => { const r = h('input', { type: 'range', min: 1, max: 30, value: st.lw, onInput: () => { st.lw = +r.value; keep(); }, onChange: () => restyle((o) => { o.lw = Math.max(1, st.lw * (base ? base.width / 1000 : 1) * (o.hl ? 4 : 1)); }) }); return h('label', null, 'Thickness', r); };
      if (tool === 'pen' || tool === 'line' || tool === 'arrow' || tool === 'rect' || tool === 'ellipse') optsEl.append(colour('Colour', 'color', 'color'), width());
      if (tool === 'rect' || tool === 'ellipse') {
        const fillOn = h('input', { type: 'checkbox', checked: !!((ob && ob.fill) || st.fill), onChange: () => { st.fill = fillOn.checked ? (st.fillColor || '#fff3b0') : ''; keep(); restyle((o) => { o.fill = st.fill; }); } });
        const fc = h('input', { type: 'color', value: st.fillColor || '#fff3b0', onInput: () => { st.fillColor = fc.value; if (st.fill) st.fill = fc.value; keep(); }, onChange: () => restyle((o) => { if (o.fill) o.fill = fc.value; }) });
        optsEl.append(h('label', null, fillOn, 'Fill', fc));
      }
      if (tool === 'highlight') optsEl.append(colour('Colour', 'hlColor', 'color'), width());
      if (tool === 'text') {
        const sz = h('input', { type: 'range', min: 6, max: 120, value: st.size, onInput: () => { st.size = +sz.value; keep(); }, onChange: () => restyle((o) => { o.size = Math.max(6, Math.round(st.size * base.width / 1000 * 2)); }) });
        const fs = h('select', { class: 'input', onChange: () => { st.font = fs.value; keep(); restyle((o) => { o.font = fs.value; }); } }, FONTS.map(([v, l]) => h('option', { value: v, selected: ((ob && ob.font) || st.font) === v }, l)));
        const bold = h('input', { type: 'checkbox', checked: ob ? !!ob.bold : st.bold, onChange: () => { st.bold = bold.checked; keep(); restyle((o) => { o.bold = bold.checked; }); } });
        optsEl.append(colour('Colour', 'color', 'color'), h('label', null, 'Size', sz), fs, h('label', null, bold, 'Bold'));
        if (ob) optsEl.append(h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => startText({ x: ob.x, y: ob.y }, ob) }, PW.icon('pencil', 14), ' Change text'));
        else optsEl.append(h('span', { class: 'muted' }, 'Click the page where the text goes. Ctrl+Enter or click away to finish.'));
      }
      if (tool === 'whiteout') optsEl.append(h('span', { class: 'muted' }, 'Drag over anything to cover it with white.'));
      if (tool === 'blackout') optsEl.append(h('span', { class: 'muted' }, 'Drag to black out. When saved, what is under it is gone for good.'));
      if (tool === 'select' && !ob) optsEl.append(h('span', { class: 'muted' }, 'Click something you added to move it, drag the blue corner to resize, or press Delete.'));
      if (tool === 'image' && !ob) optsEl.append(h('button', { type: 'button', class: 'btn btn-soft btn-sm', onClick: pickImage }, PW.icon('image-plus', 14), ' Choose a picture'));
      if (tool === 'sign' && !ob) optsEl.append(h('button', { type: 'button', class: 'btn btn-soft btn-sm', onClick: signPad }, PW.icon('signature', 14), ' Draw or type a signature'));
      if (ob) optsEl.append(h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: delSel }, PW.icon('trash-2', 14), ' Delete'),
        h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => { const p = pages[cur]; remember(); const c = clone(sel); moveObj(c, 20, 20); p.objs.push(c); sel = c; draw(); } }, PW.icon('copy', 14), ' Copy'));
    }
    function delSel() { if (!sel) return; remember(); const p = pages[cur]; p.objs.splice(p.objs.indexOf(sel), 1); p.dirty = true; sel = null; syncOpts(); draw(); paintPages(false); }
    function paintButtons() {
      if (undoBtn) undoBtn.disabled = !undo.length;
      if (redoBtn) redoBtn.disabled = !redo.length;
      if (saveBtn) saveBtn.disabled = busy || !pages.length;
    }

    /* ---- saving ---- */
    const changed = (p) => !p.file || p.objs.length > 0 || p.rot !== 0;
    async function finalPage(p) { return compose(await baseOf(p), p.objs, p.rot); }
    async function saveTiff() {
      const parts = [];
      let copied = 0;
      for (let i = 0; i < pages.length; i++) {
        const p = pages[i];
        progress.set(0.05 + 0.85 * i / pages.length, 'Page ' + (i + 1) + ' of ' + pages.length + '…');
        if (!changed(p) && p.file.raw && K.canCopy(p.file.raw, p.index)) { parts.push({ tif: p.file.raw, index: p.index }); copied++; continue; }
        const c = await finalPage(p), orig = p.info || {};
        let compression = st.comp === 'auto' ? (orig.compression === 7 || orig.compression === 6 ? 'jpeg' : 'lzw') : st.comp;
        let color = 'auto';
        if (orig.colour === 'Black and white' && compression !== 'jpeg' && onlyBW(c)) color = 'bw';
        const bytes = await K.encode([c], { compression, color, dpi: p.dpi || orig.dpi || undefined, quality: st.jpegQ / 100 });
        parts.push({ tif: K.parse(bytes), index: 0 });
        await PW.nextFrame();
      }
      const out = await K.assemble(parts);
      return { blob: K.blob(out), name: T.safe(files[0].base) + '-edited.tif', note: T.plural(pages.length, 'page') + (copied ? ', ' + copied + ' copied exactly' : '') };
    }
    async function savePdf() {
      const L = await PW.lib('pdflib'), doc = await L.PDFDocument.create();
      doc.setCreator('PocketNimbus'); doc.setProducer('PocketNimbus');
      for (let i = 0; i < pages.length; i++) {
        const p = pages[i];
        progress.set(0.05 + 0.85 * i / pages.length, 'Page ' + (i + 1) + ' of ' + pages.length + '…');
        const c = await finalPage(p), orig = p.info || {}, jpeg = orig.compression === 7 || orig.compression === 6;
        const blob = await PW.encode(c, jpeg ? 'jpeg' : 'png', { quality: 0.92 });
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const img = jpeg ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
        const dpi = p.dpi || orig.dpi || 150, W = c.width / dpi * 72, H = c.height / dpi * 72;
        doc.addPage([W, H]).drawImage(img, { x: 0, y: 0, width: W, height: H });
        await PW.nextFrame();
      }
      return { blob: new Blob([await doc.save()], { type: 'application/pdf' }), name: T.safe(files[0].base) + '-edited.pdf', note: T.plural(pages.length, 'page') };
    }
    async function savePng() {
      const c = await finalPage(pages[cur]);
      return { blob: await PW.encode(c, 'png'), name: T.safe(files[0].base) + '-page-' + (cur + 1) + '.png', note: 'page ' + (cur + 1) };
    }
    async function save() {
      if (busy || !pages.length) return null;
      endText(); busy = true; paintButtons();
      try {
        progress.set(0.02, 'Saving…');
        const r = st.saveAs === 'pdf' ? await savePdf() : st.saveAs === 'png' ? await savePng() : await saveTiff();
        PW.download(r.blob, r.name);
        PW.clear(result).append('Saved ', h('b', null, r.name), ' · ' + PW.formatBytes(r.blob.size) + ' · ' + r.note);
        progress.set(1, 'Done'); progress.done();
        return r;
      } catch (e) { PW.toast(e.message || String(e), 'error'); progress.done(); return null; }
      finally { busy = false; paintButtons(); }
    }

    /* ---- shell ---- */
    const sh = PW.shell(root, {
      mode: 'file', accept: T.ACCEPT, stage: false, icon: 'pen-tool', wide: true,
      title: 'Drop a TIFF to edit it', hint: 'Add text, drawings, shapes, whiteout and signatures, and move, turn, add or delete pages.',
      sample: { name: 'Sample TIFF' },
      onReady(s) {
        if (s.ws && s.ws.reset && s.ws.reset.lastChild) s.ws.reset.lastChild.textContent = 'Open another TIFF';
        const ib = (icon, label, fn, extra) => h('button', Object.assign({ type: 'button', class: 'te-ib', title: label, 'aria-label': label, onClick: fn }, extra || {}), PW.icon(icon, 18), h('span', null, label));
        const tools = h('div', { class: 'te-tools', role: 'toolbar', 'aria-label': 'Editing tools' });
        TOOLS.forEach(([id, label, icon]) => { toolBtns[id] = ib(icon, label, () => setTool(id)); tools.appendChild(toolBtns[id]); });
        tools.appendChild(h('span', { class: 'te-sep' }));
        undoBtn = ib('undo-2', 'Undo', doUndo); redoBtn = ib('redo-2', 'Redo', doRedo);
        zoomLbl = h('span', { class: 'muted', style: 'align-self:center;min-width:44px;text-align:center;font-size:12.5px' }, '');
        const zoomBy = (f) => { st.zoom = String(PW.clamp(scale * f, 0.05, 8).toFixed(3)); keep(); draw(); };
        tools.append(undoBtn, redoBtn, h('span', { class: 'te-sep' }), ib('zoom-out', 'Smaller', () => zoomBy(1 / 1.25)), zoomLbl, ib('zoom-in', 'Bigger', () => zoomBy(1.25)),
          ib('scan', 'Fit width', () => { st.zoom = 'fit'; keep(); draw(); }), ib('maximize', 'Full screen', () => { cardEl.classList.toggle('te-full'); document.body.style.overflow = cardEl.classList.contains('te-full') ? 'hidden' : ''; setTimeout(draw, 30); }));
        optsEl = h('div', { class: 'te-opts' });
        cv = h('canvas', { 'aria-label': 'Page being edited' });
        pad = h('div', { class: 'te-pad' }, cv);
        view = h('div', { class: 'te-view', tabindex: '0' }, pad);
        cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
        cv.addEventListener('dblclick', (e) => { const pt = pagePoint(e), ob = pages[cur].objs.slice().reverse().find((o) => o.t === 'text' && hit(o, pt.x, pt.y, PW.ctx2d(cv), 4 / scale)); if (ob) { sel = ob; startText({ x: ob.x, y: ob.y }, ob); } });
        view.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
        root.addEventListener('keydown', (e) => {
          if (textBox || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
          const mod = e.ctrlKey || e.metaKey;
          if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); }
          else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); doRedo(); }
          else if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); delSel(); }
          else if (e.key === 'Escape' && sel) { sel = null; syncOpts(); draw(); }
          else if (e.key === 'PageDown') { e.preventDefault(); go(cur + 1); }
          else if (e.key === 'PageUp') { e.preventDefault(); go(cur - 1); }
          else if (sel && /^Arrow/.test(e.key)) { e.preventDefault(); const d = (e.shiftKey ? 10 : 1) / scale; moveObj(sel, e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0, e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0); pages[cur].dirty = true; draw(); }
        });
        cardEl = h('div', { class: 'out-card', style: 'padding:0' }, tools, optsEl, view);
        s.main.appendChild(cardEl);

        pagesEl = h('div', { class: 'te-pages' });
        const more = h('input', { type: 'file', accept: '.tif,.tiff,image/*,.pdf,application/pdf', multiple: true, hidden: true, onChange: () => { if (more.files.length) addFrom(Array.from(more.files)); more.value = ''; } });
        s.panelBody.append(h('div', { class: 'panel-section' }, h('span', null, 'Pages')), pagesEl, more,
          h('button', { type: 'button', class: 'btn btn-soft btn-sm', style: 'margin-top:8px', onClick: () => more.click() }, PW.icon('plus', 15), ' Add pages from TIFF, pictures or PDF'));

        saveSel = h('select', { class: 'input', 'aria-label': 'Save as', onChange: () => { st.saveAs = saveSel.value; keep(); paintSave(); } },
          h('option', { value: 'tiff' }, 'TIFF (all pages)'), h('option', { value: 'pdf' }, 'PDF (all pages)'), h('option', { value: 'png' }, 'PNG (this page)'));
        compSel = h('select', { class: 'input', 'aria-label': 'Compression for changed pages', onChange: () => { st.comp = compSel.value; keep(); } },
          h('option', { value: 'auto' }, 'Changed pages: like the original'), h('option', { value: 'lzw' }, 'Changed pages: LZW'), h('option', { value: 'deflate' }, 'Changed pages: Deflate'), h('option', { value: 'jpeg' }, 'Changed pages: JPEG'));
        saveSel.value = st.saveAs; compSel.value = st.comp;
        const saveNote = h('p', { class: 'panel-note' }, '');
        const paintSave = () => { compSel.hidden = st.saveAs !== 'tiff'; saveNote.textContent = st.saveAs === 'tiff' ? 'Pages you did not change are copied exactly into the TIFF.' : st.saveAs === 'pdf' ? 'Every page goes into the PDF at its own size, using the dpi saved in the TIFF.' : 'Saves only the page you are looking at, with your changes.'; };
        paintSave();
        progress = PW.ui.progress();
        result = h('div', { class: 'pk-result' });
        saveBtn = h('button', { type: 'button', class: 'btn btn-block btn-primary btn-download', onClick: save }, PW.icon('download', 18), h('span', null, 'Save'));
        s.footer.appendChild(h('div', { class: 'export' }, h('div', { class: 'export-head' }, h('span', null, 'Save')), saveSel, compSel,
          saveNote, saveBtn, progress, result));
        setTool(st.tool === 'image' || st.tool === 'sign' ? 'select' : st.tool);
        let lastW = 0;
        window.addEventListener('resize', PW.debounce(() => { if (!root.isConnected || !base) return; const w = view.clientWidth; if (Math.abs(w - lastW) > 20) { lastW = w; draw(); } }, 200));
        paintButtons();
      },
      async onLoad(list) {
        try {
          const f = await T.open(list[0]);
          files = [f]; undo = []; redo = []; sel = null; baseCache.clear(); thumbCache.clear();
          pages = f.info.pages.map((info, i) => newPage({ file: f, index: i, info, dpi: info.dpi }));
          cur = 0; paintPages(); await showPage(); paintButtons();
        } catch (e) { PW.toast(e.message || String(e), 'error'); if (sh.ws) sh.ws.reset.click(); }
      },
      onReset() { gen++; pages = []; files = []; base = null; undo = []; redo = []; baseCache.clear(); thumbCache.clear(); if (cardEl) { cardEl.classList.remove('te-full'); document.body.style.overflow = ''; } },
    });
    const baseLoad = sh.load;
    sh.load = async (fs, smp) => {
      if (smp) { try { fs = [await T.sample()]; } catch (e) { PW.toast(e.message, 'error'); return; } }
      return baseLoad(fs, null);
    };

    return {
      load: (f, s) => sh.load(f, s), save, setTool, go, addFrom, doUndo, doRedo,
      addObj(ob) { remember(); pages[cur].objs.push(ob); pages[cur].dirty = true; draw(); },
      get pages() { return pages; }, get current() { return cur; }, get state() { return st; },
    };
  }

  PW.define('tiff-editor', {
    mountWait: 1500,
    mount(root) {
      const ready = PW.loadScript('tools/_tiff-ui.js').then(() => PW.tiffUi.ready()).then((T) => mountTool(root, T));
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    turnedSize, toTurned, fromTurned, bounds, hit, compose, onlyBW, wrapText,
  });
})(window.PW);
