/* DWG Viewer: open AutoCAD DWG and DXF drawings in the browser, in 2D and in 3D.
 * 2D: the plan view with pan, zoom, fit, a dark or light background, text on or off, cursor coordinates and a
 * two-click distance measure. 3D: an orbit view (drag to turn, right-drag or Shift-drag to pan, wheel or pinch to
 * zoom) with Top, Front, Right and Iso views, faces on or off and perspective or flat projection.
 * Layers can be shown or hidden. The view saves as PNG, and the 2D drawing as SVG.
 * The file is read by LibreDWG (vendor/libredwg, GPL-3.0), loaded the first time a drawing is opened;
 * drawing is done by tools/_cad.js. Nothing is uploaded. */
(function (PW) {
  'use strict';
  const h = (...a) => PW.h(...a);
  const ACCEPT = '.dwg,.dxf,image/vnd.dwg,image/vnd.dxf,application/acad,application/dxf';

  PW.addStyle('dwg-viewer', `
    .dw-bar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: 8px; border-bottom: 1px solid var(--line); font-size: 13px; }
    .dw-bar .dw-grow { flex: 1; }
    .dw-seg { display: inline-flex; border: 1px solid var(--line); border-radius: 10px; overflow: hidden; }
    .dw-seg button { border: 0; background: transparent; padding: 6px 12px; font: inherit; cursor: pointer; color: var(--ink); }
    .dw-seg button.on { background: var(--accent, #c2410c); color: #fff; }
    .dw-stage { position: relative; height: 70vh; min-height: 420px; background: #1d2127; border-radius: 0 0 14px 14px; overflow: hidden; touch-action: none; }
    .dw-stage.light { background: #fff; }
    .dw-stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
    .dw-stage canvas.c2 { cursor: grab; }
    .dw-stage.measuring canvas.c2 { cursor: crosshair; }
    .dw-hud { position: absolute; left: 8px; bottom: 8px; font: 12px/1.3 ui-monospace, Menlo, Consolas, monospace; color: #cfd6df; background: rgba(0,0,0,.45); padding: 4px 8px; border-radius: 8px; pointer-events: none; max-width: calc(100% - 16px); }
    .dw-stage.light .dw-hud { color: #333; background: rgba(255,255,255,.8); }
    .dw-busy { position: absolute; inset: 0; display: grid; place-items: center; color: #cfd6df; font-size: 14px; text-align: center; padding: 20px; }
    .dw-stage.light .dw-busy { color: #444; }
    .dw-layers { display: grid; gap: 2px; max-height: 320px; overflow: auto; }
    .dw-layers label { display: flex; gap: 8px; align-items: center; font-size: 13px; padding: 3px 2px; cursor: pointer; }
    .dw-layers .dw-sw { width: 12px; height: 12px; border-radius: 3px; border: 1px solid rgba(0,0,0,.25); flex: none; }
    .dw-layers .dw-n { margin-left: auto; color: var(--ink-3, #888); font-size: 12px; }
    .dw-row { display: flex; flex-wrap: wrap; gap: 6px; }
    .dw-note { font-size: 12.5px; color: var(--ink-2, #555); margin-top: 6px; }
    .dw-full .dw-stage { height: calc(100vh - 60px); }
    @media (max-width: 560px) { .dw-stage { height: 62vh; min-height: 320px; } .dw-bar { gap: 4px; } .dw-seg button { padding: 6px 9px; } }
  `);

  function mountTool(root) {
    const cad = PW.cad;
    const o = Object.assign({ bg: 'dark', texts: true, faces: true, persp: true }, PW.store.get('opts:dwg-viewer', {}));
    const save = () => PW.store.set('opts:dwg-viewer', o);
    let doc = null, scene = null, mode = '2d', view = null, v3 = null, noGL = false, hidden = new Set(), measure = null, gen = 0;
    let stage, c2, c3, hud, busy, card, layersEl, facts, notes, modeSeg, bar3, measureBtn, bgBtn, textBtn, facesBtn, perspBtn, info;

    const dpr = () => Math.min(2, window.devicePixelRatio || 1);
    function size() {
      const w = Math.max(1, stage.clientWidth), hh = Math.max(1, stage.clientHeight), r = dpr();
      for (const c of [c2, c3]) { const W = Math.round(w * r), H = Math.round(hh * r); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } }
    }
    let raf = 0;
    function draw() {
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; drawNow(); });
    }
    function drawNow() {
      if (!scene) return;
      size();
      if (mode === '2d') {
        if (!view) view = cad.fit2d(scene, c2.width, c2.height);
        cad.draw2d(c2, scene, view, { bg: o.bg, hidden, texts: o.texts, dpr: dpr() });
        if (measure && measure.a) drawMeasure();
      } else if (v3 && v3.ok) v3.draw();
    }
    const toWorld = (px, py) => { const r = dpr(), X = px * r, Y = py * r; return [(X - c2.width / 2) / view.scale + view.cx, (c2.height / 2 - Y) / view.scale + view.cy]; };
    const toScreen = (x, y) => [(x - view.cx) * view.scale + c2.width / 2, c2.height / 2 - (y - view.cy) * view.scale];
    const fmt = (v) => { const a = Math.abs(v); return a >= 1e5 ? v.toFixed(0) : a >= 100 ? v.toFixed(2) : v.toFixed(4); };
    function drawMeasure() {
      const ctx = c2.getContext('2d'), r = dpr();
      const [ax, ay] = toScreen(measure.a[0], measure.a[1]), b = measure.b || measure.hover;
      ctx.save(); ctx.strokeStyle = '#f59e0b'; ctx.fillStyle = '#f59e0b'; ctx.lineWidth = 2 * r;
      ctx.beginPath(); ctx.arc(ax, ay, 4 * r, 0, Math.PI * 2); ctx.fill();
      if (b) { const [bx, by] = toScreen(b[0], b[1]); ctx.setLineDash([6 * r, 4 * r]); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.arc(bx, by, 4 * r, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
    function measureText() {
      if (!measure || !measure.a) return '';
      const b = measure.b || measure.hover; if (!b) return 'Click the second point';
      const dx = b[0] - measure.a[0], dy = b[1] - measure.a[1];
      return 'Distance ' + fmt(Math.hypot(dx, dy)) + (scene.units ? ' ' + scene.units : '') + ' · ΔX ' + fmt(dx) + ' · ΔY ' + fmt(dy) + ' · angle ' + (Math.atan2(dy, dx) * 180 / Math.PI).toFixed(2) + '°';
    }
    function setHud(t) { hud.textContent = t; hud.hidden = !t; }

    function setMode(m) {
      mode = m;
      c2.hidden = m !== '2d'; c3.hidden = m !== '3d';
      Array.from(modeSeg.children).forEach((b) => b.classList.toggle('on', b.dataset.m === m));
      bar3.hidden = m !== '3d'; measureBtn.hidden = m !== '2d'; textBtn.hidden = m !== '2d';
      if (m === '3d') {
        if (!v3) {
          const v = cad.viewer3d(c3, { bg: o.bg });
          if (!v.ok) { if (!noGL) PW.toast('3D needs WebGL, which this browser has turned off. The 2D view still works.'); noGL = true; setMode('2d'); return; }
          v3 = v;
          v3.st.persp = o.persp; v3.st.faces = o.faces; v3.st.bg = o.bg;
          size(); v3.set(scene, hidden); v3.view('iso');
        }
        setHud('Drag to turn · right-drag or Shift-drag to pan · wheel or pinch to zoom');
      } else setHud(measure ? 'Click the first point' : '');
      if (measure && m !== '2d') toggleMeasure(false);
      drawNow();
    }
    function fit() { if (mode === '2d') { size(); view = cad.fit2d(scene, c2.width, c2.height); drawNow(); } else if (v3) v3.view('iso'); }
    function zoomBy(f, px, py) {
      if (mode === '3d') { if (v3) v3.zoom(1 / f); return; }
      const r = dpr(), X = px == null ? c2.width / 2 : px * r, Y = py == null ? c2.height / 2 : py * r;
      const wx = (X - c2.width / 2) / view.scale + view.cx, wy = (c2.height / 2 - Y) / view.scale + view.cy;
      view.scale *= f;
      view.cx = wx - (X - c2.width / 2) / view.scale; view.cy = wy - (c2.height / 2 - Y) / view.scale;
      draw();
    }
    function toggleMeasure(on) {
      measure = on ? {} : null;
      measureBtn.classList.toggle('on', !!on);
      stage.classList.toggle('measuring', !!on);
      setHud(on ? 'Click the first point' : '');
      draw();
    }
    function setBg(bg) {
      o.bg = bg; save();
      stage.classList.toggle('light', bg === 'light');
      bgBtn.textContent = bg === 'light' ? 'Dark background' : 'Light background';
      if (v3 && v3.ok) { v3.st.bg = bg; v3.set(scene, hidden); }
      drawNow();
    }
    function refreshLayers() { if (v3 && v3.ok) { const keep = Object.assign({}, v3.st); v3.set(scene, hidden); Object.assign(v3.st, { yaw: keep.yaw, pitch: keep.pitch, dist: keep.dist, target: keep.target }); } drawNow(); }

    function paintLayers() {
      PW.clear(layersEl);
      const L = scene.layers.slice().sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      for (const l of L) {
        const cb = h('input', { type: 'checkbox', checked: !hidden.has(l.name), onChange: () => { if (cb.checked) hidden.delete(l.name); else hidden.add(l.name); refreshLayers(); } });
        const col = l.ink ? (o.bg === 'light' ? '#111' : '#fff') : 'rgb(' + l.rgb.join(',') + ')';
        layersEl.appendChild(h('label', null, cb, h('span', { class: 'dw-sw', style: 'background:' + col }), h('span', null, l.name), h('span', { class: 'dw-n' }, l.n ? String(l.n) : '')));
      }
    }
    function paintFacts() {
      const s = scene.stats, { min, max } = scene.bounds;
      const types = Object.entries(s.types).sort((a, b) => b[1] - a[1]);
      const total = types.reduce((a, [, n]) => a + n, 0);
      const rows = [['File', doc.name], ['File size', PW.formatBytes(doc.size)], ['Format', (doc.kind === 'dwg' ? 'DWG' : 'DXF') + ', ' + doc.version],
        ['Units', scene.units || 'Not set'], ['Width × height', fmt(max[0] - min[0]) + ' × ' + fmt(max[1] - min[1])],
        ['Depth (Z)', scene.flat ? 'Flat (2D drawing)' : fmt(max[2] - min[2])], ['Layers', String(scene.layers.length)],
        ['Objects', String(total)], ['Block copies drawn', String(s.blocks)], ['Lines drawn', s.segments.toLocaleString()], ['3D faces', s.triangles.toLocaleString()], ['Texts', String(s.texts)]];
      PW.clear(facts).appendChild(h('tbody', null, rows.map(([k, v]) => h('tr', null, h('th', null, k), h('td', null, v))),
        types.map(([t, n]) => h('tr', null, h('th', null, '· ' + t), h('td', null, String(n))))));
      const msgs = [];
      if (s.acis) msgs.push(s.acis + ' solid or surface object' + (s.acis > 1 ? 's' : '') + ' (3DSOLID, REGION, BODY or SURFACE) are stored as ACIS models, which this viewer cannot draw yet. They are left out of both views.');
      const sk = Object.entries(s.skipped);
      if (sk.length) msgs.push('Not drawn: ' + sk.map(([t, n]) => t + ' × ' + n).join(', ') + '.');
      if (s.cut) msgs.push('This drawing is very large, so only the first 3 million line pieces are drawn.');
      PW.clear(notes); msgs.forEach((m) => notes.appendChild(h('div', { class: 'dw-note' }, m)));
    }

    async function savePng() {
      if (!scene) return null;
      drawNow();
      const c = mode === '2d' ? c2 : c3;
      const out = PW.createCanvas(c.width, c.height); out.getContext('2d').drawImage(c, 0, 0);
      const blob = await PW.encode(out, 'png');
      const r = { blob, name: base() + (mode === '3d' ? '-3d' : '') + '.png' };
      PW.download(r.blob, r.name); return r;
    }
    const base = () => (doc ? doc.name.replace(/\.[^.]+$/, '') : 'drawing').replace(/[^\w.-]+/g, '-');
    /** The whole 2D drawing (visible layers) as SVG, in drawing units with Y flipped. */
    function svgText() {
      const { min, max } = scene.bounds, w = max[0] - min[0] || 1, hh = max[1] - min[1] || 1, pad = Math.max(w, hh) * 0.02;
      const sw = Math.max(w, hh) / 1500, esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      const n = (v) => +v.toFixed(4);
      const parts = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + n(min[0] - pad) + ' ' + n(-max[1] - pad) + ' ' + n(w + 2 * pad) + ' ' + n(hh + 2 * pad) + '" width="' + Math.round(1600 * w / Math.max(w, hh)) + '" height="' + Math.round(1600 * hh / Math.max(w, hh)) + '">',
        '<rect x="' + n(min[0] - pad) + '" y="' + n(-max[1] - pad) + '" width="' + n(w + 2 * pad) + '" height="' + n(hh + 2 * pad) + '" fill="#fff"/>'];
      for (const g of scene.groups) {
        if (hidden.has(g.layer)) continue;
        const col = g.ink ? '#111' : 'rgb(' + g.rgb.map((v) => (0.299 * g.rgb[0] + 0.587 * g.rgb[1] + 0.114 * g.rgb[2] > 215 ? Math.round(v * 0.55) : v)).join(',') + ')';
        parts.push('<g data-layer="' + esc(g.layer) + '" stroke="' + col + '" fill="none" stroke-width="' + n(sw) + '" stroke-linecap="round" stroke-linejoin="round">');
        for (const f of g.fills) { let d = ''; for (let i = 0; i < f.pts.length; i += 3) d += (i ? 'L' : 'M') + n(f.pts[i]) + ' ' + n(-f.pts[i + 1]); parts.push('<path d="' + d + 'Z" fill="' + col + '" fill-opacity="' + f.alpha + '" stroke="none" fill-rule="evenodd"/>'); }
        for (const p of g.lines) { let d = ''; for (let i = 0; i < p.length; i += 3) d += (i ? 'L' : 'M') + n(p[i]) + ' ' + n(-p[i + 1]); parts.push('<path d="' + d + '"/>'); }
        if (o.texts) for (const t of g.texts) {
          const anchor = t.align[1] === 'c' ? 'middle' : t.align[1] === 'r' ? 'end' : 'start';
          t.lines.forEach((ln, k) => parts.push('<text x="0" y="' + n(k * t.h * 1.6) + '" font-size="' + n(t.h * 1.2) + '" font-family="Arial, sans-serif" fill="' + col + '" stroke="none" text-anchor="' + anchor + '" transform="translate(' + n(t.x) + ' ' + n(-t.y) + ') rotate(' + n(-t.rot * 180 / Math.PI) + ')">' + esc(ln) + '</text>'));
        }
        parts.push('</g>');
      }
      parts.push('</svg>');
      return parts.join('\n');
    }
    function saveSvg() { if (!scene) return null; const blob = new Blob([svgText()], { type: 'image/svg+xml' }); const r = { blob, name: base() + '.svg' }; PW.download(blob, r.name); return r; }

    async function openFile(file) {
      const my = ++gen;
      busy.hidden = false; busy.textContent = PW.cad && libLoaded ? 'Reading the drawing…' : 'Loading the DWG reader (about 8 MB, only the first time)…';
      try {
        const d = await cad.open(file);
        libLoaded = true;
        if (my !== gen) return;
        busy.textContent = 'Drawing…';
        await PW.nextFrame();
        const sc = cad.build(d.db);
        if (my !== gen) return;
        doc = d; scene = sc; hidden = new Set(sc.layers.filter((l) => !l.on).map((l) => l.name)); view = null;
        if (v3 && v3.ok) { v3.set(scene, hidden); v3.view('iso'); }
        paintLayers(); paintFacts();
        const total = Object.values(sc.stats.types).reduce((a, b) => a + b, 0);
        info.textContent = doc.name + ' · ' + doc.version + ' · ' + total + ' objects on ' + sc.layers.length + ' layer' + (sc.layers.length === 1 ? '' : 's');
        busy.hidden = true;
        const z = sc.bounds.max[2] - sc.bounds.min[2], xy = Math.max(sc.bounds.max[0] - sc.bounds.min[0], sc.bounds.max[1] - sc.bounds.min[1]);
        setMode(z > xy * 0.01 && (sc.hasFaces || z > xy * 0.05) ? '3d' : '2d');
        fit();
        if (!sc.groups.length) PW.toast(sc.stats.acis ? 'This drawing holds only ACIS solids, which this viewer cannot draw yet.' : 'This drawing has nothing in model space to show.', 'error');
      } catch (e) {
        if (my !== gen) return;
        busy.hidden = false; busy.textContent = e.message || String(e);
        PW.toast(e.message || String(e), 'error');
      }
    }
    let libLoaded = false;

    const sh = PW.shell(root, {
      mode: 'file', accept: ACCEPT, stage: false, icon: 'rotate-3d', wide: true,
      title: 'Drop a DWG or DXF drawing', hint: 'AutoCAD drawings from R13 to 2018 and later (and most R11 and R12 files), in 2D and 3D. Nothing is uploaded.',
      sampleLabel: 'or try a sample drawing',
      onSample: () => sh.load([sampleFile()]),
      onReady(s) {
        if (s.ws && s.ws.reset && s.ws.reset.lastChild) s.ws.reset.lastChild.textContent = 'Open another drawing';
        const b = (icon, label, fn) => h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: fn, 'aria-label': label, title: label }, PW.icon(icon, 16));
        const t = (label, fn) => h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: fn }, label);
        modeSeg = h('div', { class: 'dw-seg', role: 'group', 'aria-label': 'View' },
          h('button', { type: 'button', 'data-m': '2d', onClick: () => setMode('2d') }, '2D'), h('button', { type: 'button', 'data-m': '3d', onClick: () => setMode('3d') }, '3D'));
        measureBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => toggleMeasure(!measure), title: 'Measure a distance' }, PW.icon('ruler', 16), ' Measure');
        textBtn = t('Hide text', () => { o.texts = !o.texts; save(); textBtn.textContent = o.texts ? 'Hide text' : 'Show text'; drawNow(); });
        textBtn.textContent = o.texts ? 'Hide text' : 'Show text';
        bgBtn = t('', () => setBg(o.bg === 'light' ? 'dark' : 'light'));
        facesBtn = t(o.faces ? 'Wireframe' : 'Solid faces', () => { o.faces = !o.faces; save(); facesBtn.textContent = o.faces ? 'Wireframe' : 'Solid faces'; if (v3) { v3.st.faces = o.faces; v3.draw(); } });
        perspBtn = t(o.persp ? 'Flat projection' : 'Perspective', () => { o.persp = !o.persp; save(); perspBtn.textContent = o.persp ? 'Flat projection' : 'Perspective'; if (v3) { v3.st.persp = o.persp; v3.draw(); } });
        const vb = (name, label) => t(label, () => v3 && v3.view(name));
        bar3 = h('div', { class: 'dw-row' }, vb('top', 'Top'), vb('front', 'Front'), vb('right', 'Right'), vb('iso', 'Iso'), facesBtn, perspBtn);
        const full = b('maximize', 'Full screen', () => { if (document.fullscreenElement) document.exitFullscreen(); else if (card.requestFullscreen) card.requestFullscreen().catch(() => {}); });
        const bar = h('div', { class: 'dw-bar' }, modeSeg, b('focus', 'Fit the drawing', fit), b('minus', 'Zoom out', () => zoomBy(1 / 1.4)), b('plus', 'Zoom in', () => zoomBy(1.4)),
          measureBtn, textBtn, bgBtn, h('span', { class: 'dw-grow' }), full, bar3);
        c2 = h('canvas', { class: 'c2', 'aria-label': 'Drawing, plan view' });
        c3 = h('canvas', { class: 'c3', 'aria-label': 'Drawing, 3D view', hidden: true });
        hud = h('div', { class: 'dw-hud', hidden: true });
        busy = h('div', { class: 'dw-busy', hidden: true });
        stage = h('div', { class: 'dw-stage', tabindex: '0' }, c2, c3, hud, busy);
        card = h('div', { class: 'out-card', style: 'padding:0' }, bar, stage);
        s.main.appendChild(card);
        setBg(o.bg);

        // 2D: drag to pan, wheel and pinch to zoom, double-click to fit, clicks to measure
        const ptrs = new Map(); let pinch = 0, moved = 0;
        c2.addEventListener('pointerdown', (e) => { if (!scene) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; try { c2.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } if (ptrs.size === 2) { const [p, q] = [...ptrs.values()]; pinch = Math.hypot(p.x - q.x, p.y - q.y); } });
        c2.addEventListener('pointermove', (e) => {
          if (!scene || !view) return;
          const rc = c2.getBoundingClientRect(), px = e.clientX - rc.left, py = e.clientY - rc.top;
          const w = toWorld(px, py);
          if (measure && measure.a && !measure.b) { measure.hover = w; draw(); }
          if (!ptrs.has(e.pointerId)) { setHud(measure ? measureText() || 'Click the first point' : 'X ' + fmt(w[0]) + '   Y ' + fmt(w[1])); return; }
          const prev = ptrs.get(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const r = dpr();
          moved += Math.abs(e.clientX - prev.x) + Math.abs(e.clientY - prev.y);
          if (ptrs.size === 2) {
            const [p, q] = [...ptrs.values()], d = Math.hypot(p.x - q.x, p.y - q.y);
            if (pinch) zoomBy(d / pinch, (p.x + q.x) / 2 - rc.left, (p.y + q.y) / 2 - rc.top);
            pinch = d;
          }
          view.cx -= (e.clientX - prev.x) * r / view.scale / (ptrs.size === 2 ? 2 : 1);
          view.cy += (e.clientY - prev.y) * r / view.scale / (ptrs.size === 2 ? 2 : 1);
          c2.style.cursor = 'grabbing';
          draw();
        });
        const up = (e) => {
          if (!ptrs.has(e.pointerId)) return;
          ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = 0; c2.style.cursor = '';
          if (measure && moved < 6 && scene) {
            const rc = c2.getBoundingClientRect(), w = toWorld(e.clientX - rc.left, e.clientY - rc.top);
            if (!measure.a || measure.b) { measure.a = w; measure.b = null; measure.hover = null; } else measure.b = w;
            setHud(measureText() || 'Click the second point'); draw();
          }
        };
        c2.addEventListener('pointerup', up); c2.addEventListener('pointercancel', up);
        c2.addEventListener('wheel', (e) => { if (!scene) return; e.preventDefault(); const rc = c2.getBoundingClientRect(); zoomBy(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - rc.left, e.clientY - rc.top); }, { passive: false });
        c2.addEventListener('dblclick', fit);
        stage.addEventListener('keydown', (e) => {
          if (!scene) return;
          if (e.key === '+' || e.key === '=') zoomBy(1.4); else if (e.key === '-') zoomBy(1 / 1.4); else if (e.key === 'f' || e.key === 'Home') fit();
          else if (e.key === 'Escape' && measure) toggleMeasure(false); else return;
          e.preventDefault();
        });
        if (window.ResizeObserver) new ResizeObserver(() => { if (scene) drawNow(); }).observe(stage);
        document.addEventListener('fullscreenchange', () => { if (card) { card.classList.toggle('dw-full', document.fullscreenElement === card); setTimeout(drawNow, 60); } });

        layersEl = h('div', { class: 'dw-layers' });
        const all = (show) => { hidden = show ? new Set() : new Set(scene ? scene.layers.map((l) => l.name) : []); paintLayers(); refreshLayers(); };
        facts = h('table', { class: 'kv' });
        notes = h('div');
        s.panelBody.append(h('div', { class: 'panel-section' }, h('span', null, 'Layers')),
          h('div', { class: 'dw-row', style: 'margin-bottom:6px' }, t('Show all', () => all(true)), t('Hide all', () => all(false))), layersEl,
          h('div', { class: 'panel-section' }, h('span', null, 'Drawing')), facts, notes);
        info = h('div', { class: 'pk-result' });
        const exp = h('div', { class: 'dw-row' },
          h('button', { type: 'button', class: 'btn btn-primary btn-sm', onClick: () => savePng().catch((e) => PW.toast(e.message, 'error')) }, PW.icon('download', 15), ' Save view as PNG'),
          h('button', { type: 'button', class: 'btn btn-soft btn-sm', onClick: saveSvg }, PW.icon('download', 15), ' Save 2D as SVG'));
        s.footer.appendChild(h('div', { class: 'export' }, h('div', { class: 'export-head' }, h('span', null, 'Drawing')), info, exp,
          h('div', { class: 'pk-result muted' }, 'Read by LibreDWG (GPL-3.0) right in your browser.')));
      },
      async onLoad(files) { await openFile(files[0]); },
      onReset() { gen++; doc = null; scene = null; v3 = null; measure = null; },
    });
    function sampleFile() { return new File([cad.sampleDxf()], 'sample-room.dxf', { type: 'image/vnd.dxf' }); }
    const baseLoad = sh.load;
    sh.load = (fs, smp) => baseLoad(smp ? [sampleFile()] : fs, null);
    return {
      load: (f, s) => sh.load(f, s), setMode, fit, zoomBy, savePng, saveSvg, svgText, toggleMeasure,
      get scene() { return scene; }, get doc() { return doc; }, get mode() { return mode; }, get c2() { return c2; }, get c3() { return c3; }, get v3() { return v3; }, get noGL() { return noGL; },
      get hidden() { return hidden; }, set hidden(v) { hidden = v; refreshLayers(); }, get view() { return view; },
    };
  }

  /** Share of pixels that differ from the corner (background) colour. */
  function inked(canvas) {
    const c = PW.createCanvas(canvas.width, canvas.height); c.getContext('2d').drawImage(canvas, 0, 0);
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, r = d[0], g = d[1], b = d[2];
    let n = 0; for (let i = 0; i < d.length; i += 16) if (Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b) > 40) n++;
    return n / (d.length / 16);
  }

  PW.define('dwg-viewer', {
    mountWait: 2500,
    accept: ACCEPT,
    mount(root) {
      const ready = PW.loadScript('tools/_cad.js').then(() => mountTool(root));
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) {
      await PW.loadScript('tools/_cad.js');
      const out = [], root = h('div', { style: 'width:900px' }); document.body.appendChild(root);
      try {
        const api = await this.mount(root).ready;
        await api.load(null, true);
        const sc = api.scene;
        out.push({ name: 'the sample drawing opens with its 5 layers', ok: !!sc && sc.layers.length === 5, info: sc && sc.layers.map((l) => l.name).join(',') });
        out.push({ name: 'block inserts are expanded (4 chairs)', ok: !!sc && sc.stats.blocks === 4 });
        out.push({ name: 'the walls and the roof make 3D faces', ok: !!sc && sc.stats.triangles === 14, info: sc && String(sc.stats.triangles) });
        if (api.noGL) out.push({ name: '3D is skipped: this browser has no WebGL, so the viewer falls back to 2D', ok: api.mode === '2d', info: 'no WebGL' });
        else {
          out.push({ name: 'opens in 3D because the room has height', ok: api.mode === '3d' });
          await t.sleep(100);
          out.push({ name: '3D view draws something', ok: api.c3.width > 0 && inked(api.c3) > 0.01, info: api.c3.width + ' ' + inked(api.c3).toFixed(3) });
        }
        api.setMode('2d'); await t.sleep(50);
        out.push({ name: '2D view draws something', ok: inked(api.c2) > 0.005, info: inked(api.c2).toFixed(3) });
        api.hidden = new Set(sc.layers.map((l) => l.name)); await t.sleep(50);
        out.push({ name: 'hiding every layer leaves an empty view', ok: inked(api.c2) < 0.001 });
        api.hidden = new Set();
        const svg = api.svgText();
        out.push({ name: 'SVG export holds the paths and the note text', ok: /<svg/.test(svg) && (svg.match(/<path/g) || []).length > 10 && /Sample room/.test(svg) });
        // a real DWG file (AutoCAD 2000) from LibreDWG's test data
        const r = await fetch('tests/samples/drawing-3d.dwg');
        if (r.ok) {
          await api.load([new File([await r.arrayBuffer()], 'drawing-3d.dwg')]);
          const s2 = api.scene;
          out.push({ name: 'a real AutoCAD 2000 DWG opens with lines and 3D faces', ok: !!s2 && api.doc.version === 'AutoCAD 2000' && s2.stats.segments > 50 && s2.stats.triangles > 0, info: s2 && api.doc.version + ' ' + s2.stats.segments + ' ' + s2.stats.triangles });
        }
        const bad = new Uint8Array(200).fill(65);
        let msg = '';
        try { await PW.cad.open(new File([bad], 'x.dwg')); } catch (e) { msg = e.message; }
        out.push({ name: 'a file that is not a drawing gives a plain message', ok: /does not look like/.test(msg) });
      } finally { root.remove(); }
      return out;
    },
  });
})(window.PW);
