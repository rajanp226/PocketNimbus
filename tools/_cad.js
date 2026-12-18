/* CAD reader and drawing engine for the DWG Viewer (and the Universal Viewer).
 * Reads DWG (R13 to 2018 and later, plus most R11/R12) and DXF files with LibreDWG (vendor/libredwg, GPL-3.0),
 * which is loaded only when a drawing is opened. Everything else here is our own code:
 *   PW.cad.open(file)        -> { db, kind, version, name, size }
 *   PW.cad.build(db)         -> scene: layers, polylines, filled areas, 3D faces and texts, with blocks expanded
 *   PW.cad.draw2d(...)       -> draws a scene from above on a 2D canvas
 *   PW.cad.viewer3d(canvas)  -> a small WebGL viewer that orbits, pans and zooms around a scene
 * Solids made with the ACIS modeller (3DSOLID, REGION, BODY, SURFACE) are counted but not drawn. */
(function (PW) {
  'use strict';
  if (PW.cad) return;

  const DIR = 'vendor/libredwg/';
  const TAU = Math.PI * 2;

  /* ------------------------------------------------------------------ *
   * Loading LibreDWG
   * ------------------------------------------------------------------ */
  let libP = null;
  function lib() {
    if (!libP) {
      const wasm = fetch(new URL(DIR + 'libredwg-web.wasm', document.baseURI).href).then((r) => {
        if (!r.ok) throw new Error('The DWG reader could not be loaded (' + r.status + ').');
        return r.arrayBuffer();
      });
      libP = Promise.all([PW.loadScript(DIR + 'libredwg-glue.js').then(() => PW.loadScript(DIR + 'libredwg-web.js')), wasm])
        .then(async ([, bin]) => {
          const mod = await window.LibreDwgCreateModule({ wasmBinary: bin, locateFile: (f) => new URL(DIR + f, document.baseURI).href, print: () => {}, printErr: () => {} });
          const L = window['libredwg-web'];
          return { L, dwg: L.LibreDwg.createByWasmInstance(mod) };
        })
        .catch((e) => { libP = null; throw e; });
    }
    return libP;
  }

  /* ------------------------------------------------------------------ *
   * File type and version
   * ------------------------------------------------------------------ */
  const VERSIONS = {
    'MC0.0': 'R1.0', 'AC1.2': 'R1.2', 'AC1.40': 'R1.4', 'AC1.50': 'R2.0', 'AC2.10': 'R2.10', AC1001: 'R2.5', AC1002: 'R2.6', AC1003: 'R9', AC1004: 'R10',
    AC1006: 'R10', AC1009: 'R11 or R12', AC1012: 'R13', AC1014: 'R14', AC1015: 'AutoCAD 2000', AC1018: 'AutoCAD 2004', AC1021: 'AutoCAD 2007',
    AC1024: 'AutoCAD 2010', AC1027: 'AutoCAD 2013', AC1032: 'AutoCAD 2018', AC1035: 'AutoCAD 2021 or later', AC1036: 'AutoCAD 2024 or later'
  };
  const ascii = (u8, a, b) => { let s = ''; for (let i = a; i < Math.min(b, u8.length); i++) s += String.fromCharCode(u8[i]); return s; };
  /** 'dwg', 'dxf', 'dxb' (binary DXF) or '' */
  function kindOf(u8) {
    const head = ascii(u8, 0, 6);
    if (/^(AC1\d{3}|AC1\.\d|AC2\.1|MC0\.0)/.test(head)) return 'dwg';
    if (ascii(u8, 0, 22) === 'AutoCAD Binary DXF\r\n\x1a\x00'.slice(0, 22)) return 'dxb';
    const t = ascii(u8, 0, 4096).replace(/\r/g, '');
    if (/^\s*0\s*\n\s*SECTION\s*\n/.test(t) || /^\s*999\s*\n/.test(t) || /\n\s*0\s*\n\s*SECTION\s*\n\s*2\s*\n\s*(HEADER|ENTITIES|TABLES|BLOCKS|CLASSES)/.test(t)) return 'dxf';
    return '';
  }
  function versionOf(u8, kind) {
    if (kind === 'dwg') { const v = ascii(u8, 0, 6); return VERSIONS[v] || VERSIONS[v.slice(0, 5)] || v; }
    const t = ascii(u8, 0, 200000), m = t.match(/\$ACADVER\s*\r?\n\s*1\s*\r?\n\s*(AC\d{4})/);
    return m ? (VERSIONS[m[1]] || m[1]) + ' DXF' : 'DXF';
  }

  async function open(file) {
    const u8 = file instanceof Uint8Array ? file : new Uint8Array(await file.arrayBuffer());
    const kind = kindOf(u8);
    if (!kind) throw new Error('This does not look like a DWG or DXF drawing.');
    const { L, dwg } = await lib();
    let data;
    try { data = dwg.dwg_read_data(u8, kind === 'dwg' ? L.Dwg_File_Type.DWG : L.Dwg_File_Type.DXF); } catch (e) { data = null; }
    if (!data) throw new Error('This ' + (kind === 'dwg' ? 'DWG' : 'DXF') + ' file could not be read. It may be damaged, or saved in a version the reader does not know yet.');
    let db;
    try { db = dwg.convert(data); } finally { try { dwg.dwg_free(data); } catch (e) { /* ignore */ } }
    return { db, kind, version: versionOf(u8, kind), name: file.name || 'drawing.' + kind, size: u8.length };
  }

  /* ------------------------------------------------------------------ *
   * AutoCAD colour index (ACI) palette
   * ------------------------------------------------------------------ */
  const ACI = (() => {
    const p = [[0, 0, 0], [255, 0, 0], [255, 255, 0], [0, 255, 0], [0, 255, 255], [0, 0, 255], [255, 0, 255], [255, 255, 255], [128, 128, 128], [192, 192, 192]];
    const V = [1, 1, 0.8, 0.8, 0.6, 0.6, 0.5, 0.5, 0.3, 0.3];
    for (let i = 10; i < 250; i++) {
      const hue = (Math.floor(i / 10) - 1) * 15, k = i % 10, v = V[k], s = k % 2 ? 0.5 : 1;
      // hsv -> rgb
      const c = v * s, x = c * (1 - Math.abs(((hue / 60) % 2) - 1)), m = v - c;
      const [r, g, b] = hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x] : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x];
      p.push([Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)]);
    }
    [51, 91, 132, 173, 214, 255].forEach((g) => p.push([g, g, g]));
    return p;
  })();

  /* ------------------------------------------------------------------ *
   * Small vector and matrix helpers (3x4 affine matrices, row-major)
   * ------------------------------------------------------------------ */
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  function mul(a, b) {
    return [
      a[0] * b[0] + a[1] * b[4] + a[2] * b[8], a[0] * b[1] + a[1] * b[5] + a[2] * b[9], a[0] * b[2] + a[1] * b[6] + a[2] * b[10], a[0] * b[3] + a[1] * b[7] + a[2] * b[11] + a[3],
      a[4] * b[0] + a[5] * b[4] + a[6] * b[8], a[4] * b[1] + a[5] * b[5] + a[6] * b[9], a[4] * b[2] + a[5] * b[6] + a[6] * b[10], a[4] * b[3] + a[5] * b[7] + a[6] * b[11] + a[7],
      a[8] * b[0] + a[9] * b[4] + a[10] * b[8], a[8] * b[1] + a[9] * b[5] + a[10] * b[9], a[8] * b[2] + a[9] * b[6] + a[10] * b[10], a[8] * b[3] + a[9] * b[7] + a[10] * b[11] + a[11],
    ];
  }
  const tr = (x, y, z) => [1, 0, 0, x || 0, 0, 1, 0, y || 0, 0, 0, 1, z || 0];
  const sc = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];
  const rz = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const vec = (p) => [+(p && p.x) || 0, +(p && p.y) || 0, +(p && p.z) || 0];
  /** Matrix from an entity's object coordinate system (the "arbitrary axis algorithm") to world coordinates. */
  function ocs(n) {
    let N = vec(n);
    if (!(Math.hypot(N[0], N[1], N[2]) > 1e-9)) return I;
    N = norm(N);
    if (Math.abs(N[0]) < 1e-9 && Math.abs(N[1]) < 1e-9 && N[2] > 0) return I;
    const ax = norm(Math.abs(N[0]) < 1 / 64 && Math.abs(N[1]) < 1 / 64 ? cross([0, 1, 0], N) : cross([0, 0, 1], N));
    const ay = norm(cross(N, ax));
    return [ax[0], ay[0], N[0], 0, ax[1], ay[1], N[1], 0, ax[2], ay[2], N[2], 0];
  }
  const apply = (m, x, y, z) => [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]];

  /* ------------------------------------------------------------------ *
   * Curves to points
   * ------------------------------------------------------------------ */
  function arcPts(cx, cy, r, a0, a1, z, out) {
    let sweep = a1 - a0;
    while (sweep <= 0) sweep += TAU;
    if (sweep > TAU) sweep = TAU;
    const n = Math.max(4, Math.min(256, Math.ceil(sweep / TAU * 96)));
    for (let i = 0; i <= n; i++) { const a = a0 + sweep * i / n; out.push(cx + r * Math.cos(a), cy + r * Math.sin(a), z); }
    return out;
  }
  /** Points along a polyline with bulges (arc segments). verts: [{x, y, bulge}] */
  function bulgePts(verts, closed, z) {
    const out = [];
    const n = verts.length;
    for (let i = 0; i < n; i++) {
      const a = verts[i], b = verts[(i + 1) % n];
      if (i === n - 1 && !closed) { out.push(+a.x || 0, +a.y || 0, a.z != null && !isNaN(a.z) ? +a.z : z); break; }
      const ax = +a.x || 0, ay = +a.y || 0, bx = +b.x || 0, by = +b.y || 0, bu = +a.bulge || 0;
      const za = a.z != null && !isNaN(a.z) ? +a.z : z;
      if (Math.abs(bu) < 1e-9 || (ax === bx && ay === by)) { out.push(ax, ay, za); continue; }
      const th = 4 * Math.atan(bu), dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy);
      const r = d / (2 * Math.sin(th / 2)), hgt = r * Math.cos(th / 2);
      const mx = (ax + bx) / 2, my = (ay + by) / 2, ux = -dy / d, uy = dx / d;
      const cx = mx + ux * hgt, cy = my + uy * hgt;
      const a0 = Math.atan2(ay - cy, ax - cx);
      const steps = Math.max(2, Math.min(128, Math.ceil(Math.abs(th) / TAU * 96)));
      for (let k = 0; k < steps; k++) { const t = a0 + th * k / steps, rr = Math.abs(r); out.push(cx + rr * Math.cos(t), cy + rr * Math.sin(t), za); }
    }
    if (closed && n > 1) out.push(out[0], out[1], out[2]);
    return out;
  }
  /** NURBS curve points by de Boor's algorithm. ctrl: [{x,y,z,w?}], knots: numbers */
  function nurbs(ctrl, knots, deg) {
    const n = ctrl.length;
    deg = Math.max(1, Math.min(deg || 3, n - 1));
    if (!knots || knots.length !== n + deg + 1) { // clamped uniform knots
      knots = [];
      for (let i = 0; i < n + deg + 1; i++) knots.push(i <= deg ? 0 : i >= n ? n - deg : i - deg);
    }
    const P = ctrl.map((p) => { const w = p.w > 0 ? +p.w : 1; return [(+p.x || 0) * w, (+p.y || 0) * w, (+p.z || 0) * w, w]; });
    const t0 = knots[deg], t1 = knots[n], out = [];
    const steps = Math.max(16, Math.min(400, n * 12));
    for (let s = 0; s <= steps; s++) {
      let t = t0 + (t1 - t0) * s / steps;
      if (s === steps) t = t1 - 1e-9 * Math.max(1, Math.abs(t1));
      let k = deg;
      while (k < n - 1 && t >= knots[k + 1]) k++;
      const d = [];
      for (let j = 0; j <= deg; j++) d.push(P[k - deg + j].slice());
      for (let r = 1; r <= deg; r++) {
        for (let j = deg; j >= r; j--) {
          const i = k - deg + j, den = knots[i + deg - r + 1] - knots[i];
          const a = den ? (t - knots[i]) / den : 0;
          for (let c = 0; c < 4; c++) d[j][c] = (1 - a) * d[j - 1][c] + a * d[j][c];
        }
      }
      const q = d[deg], w = q[3] || 1;
      out.push(q[0] / w, q[1] / w, q[2] / w);
    }
    return out;
  }
  /** A smooth curve through points (centripetal Catmull-Rom), for splines stored only as fit points. */
  function through(pts) {
    const P = pts.map(vec), out = [];
    if (P.length < 3) { P.forEach((p) => out.push(p[0], p[1], p[2])); return out; }
    const get = (i) => P[Math.max(0, Math.min(P.length - 1, i))];
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
      for (let s = 0; s < 12; s++) {
        const t = s / 12, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        out.push(f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1]), f(p0[2], p1[2], p2[2], p3[2]));
      }
    }
    const l = P[P.length - 1]; out.push(l[0], l[1], l[2]);
    return out;
  }
  function ellipsePts(c, maj, n, ratio, t0, t1) {
    const C = vec(c), M = vec(maj), N = norm(vec(n).every((v) => v === 0) ? [0, 0, 1] : vec(n));
    const m = Math.hypot(M[0], M[1], M[2]) || 1, Mi = cross(N, M).map((v) => v * ratio);
    let sweep = t1 - t0;
    while (sweep <= 1e-9) sweep += TAU;
    if (sweep > TAU) sweep = TAU;
    void m;
    const steps = Math.max(8, Math.min(256, Math.ceil(sweep / TAU * 96))), out = [];
    for (let i = 0; i <= steps; i++) { const t = t0 + sweep * i / steps, ct = Math.cos(t), st = Math.sin(t); out.push(C[0] + M[0] * ct + Mi[0] * st, C[1] + M[1] * ct + Mi[1] * st, C[2] + M[2] * ct + Mi[2] * st); }
    return out;
  }

  /** MTEXT formatting codes to plain lines of text. */
  function mtextPlain(s) {
    s = String(s || '');
    s = s.replace(/\\P/g, '\n').replace(/\\~/g, ' ')
      .replace(/\\[ACcFfHhQTWp][^;\\{}]*;/g, '')
      .replace(/\\S([^;]*?)[\^/#]([^;]*?);/g, '$1/$2')
      .replace(/\\[LlOoKkNX]/g, '')
      .replace(/\\U\+([0-9a-fA-F]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/\\\\/g, '\u0001').replace(/\\\{/g, '\u0002').replace(/\\\}/g, '\u0003')
      .replace(/[{}]/g, '')
      .replace(/\u0001/g, '\\').replace(/\u0002/g, '{').replace(/\u0003/g, '}');
    return plain(s).split('\n');
  }
  /** TEXT control codes (%%d degree, %%c diameter, %%p plus-minus, %%u underline, %%o overline). */
  function plain(s) {
    return String(s || '').replace(/%%[dD]/g, '°').replace(/%%[cC]/g, 'Ø').replace(/%%[pP]/g, '±').replace(/%%[uUoOkK]/g, '').replace(/%%%/g, '%')
      .replace(/\\U\+([0-9a-fA-F]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
  }

  /* ------------------------------------------------------------------ *
   * Building a scene from the drawing database
   * ------------------------------------------------------------------ */
  const ACIS = ['3DSOLID', 'REGION', 'BODY', 'SURFACE', 'EXTRUDEDSURFACE', 'LOFTEDSURFACE', 'REVOLVEDSURFACE', 'SWEPTSURFACE', 'PLANESURFACE', 'NURBSURFACE'];
  const QUIET = ['VIEWPORT', 'ATTDEF', 'WIPEOUT', 'SEQEND', 'VERTEX'];

  function build(db, opt) {
    opt = Object.assign({ maxSegments: 3e6, maxDepth: 16 }, opt || {});
    const T = db.tables || {};
    const layers = new Map();
    for (const l of (T.LAYER && T.LAYER.entries) || []) {
      const aci = Math.abs(+l.colorIndex || 7);
      layers.set(l.name, { name: l.name, aci, rgb: (ACI[aci] || ACI[7]).slice(), ink: aci === 7, on: !l.off && +l.colorIndex >= 0 && !l.frozen, frozen: !!l.frozen, n: 0 });
    }
    const layerOf = (name) => {
      if (!layers.has(name)) layers.set(name, { name, aci: 7, rgb: ACI[7].slice(), ink: true, on: true, frozen: false, n: 0 });
      return layers.get(name);
    };
    const blocks = new Map(), byHandle = new Map();
    let model = null;
    for (const b of (T.BLOCK_RECORD && T.BLOCK_RECORD.entries) || []) {
      blocks.set(b.name, b); byHandle.set(String(b.handle), b);
      if (/^\*model_space$/i.test(b.name)) model = b;
    }
    // the drawing's own entities: model space only (paper space layouts hold title blocks and viewports)
    let ents = model && model.entities && model.entities.length ? model.entities : (db.entities || []).filter((e) => !model || String(e.ownerBlockRecordSoftId) === String(model.handle));
    if (!ents.length && db.entities && db.entities.length) ents = db.entities;

    const groups = new Map();
    const stats = { types: {}, skipped: {}, acis: 0, segments: 0, triangles: 0, texts: 0, blocks: 0, cut: false };
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    const grow = (x, y, z) => { if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return; if (x < min[0]) min[0] = x; if (y < min[1]) min[1] = y; if (z < min[2]) min[2] = z; if (x > max[0]) max[0] = x; if (y > max[1]) max[1] = y; if (z > max[2]) max[2] = z; };
    const infinite = [];

    function group(layer, rgb, ink) {
      const key = layer.name + '|' + rgb.join(',') + (ink ? '|i' : '');
      let g = groups.get(key);
      if (!g) { g = { layer: layer.name, rgb, ink, lines: [], fills: [], tris: [], texts: [], pts: [] }; groups.set(key, g); }
      return g;
    }
    /** Colour of an entity: by layer (256), by block (0), a true colour or an ACI number. ctx carries the insert's layer and colour. */
    function colorOf(e, layer, ctx) {
      if (e.color != null && e.color !== '' && !isNaN(e.color) && +e.colorIndex !== 256 && +e.colorIndex !== 0) {
        const c = +e.color; return { rgb: [(c >> 16) & 255, (c >> 8) & 255, c & 255], ink: false };
      }
      let ci = e.colorIndex == null ? 256 : +e.colorIndex;
      if (ci === 0) return ctx.color || { rgb: layer.rgb, ink: layer.ink };
      if (ci === 256 || ci < 0 || ci > 255) return { rgb: layer.rgb, ink: layer.ink, byLayer: true };
      return { rgb: ACI[ci].slice(), ink: ci === 7 };
    }

    function emitLine(g, m, flat) {
      if (flat.length < 6) return;
      if (stats.segments > opt.maxSegments) { stats.cut = true; return; }
      const out = new Float64Array(flat.length);
      for (let i = 0; i < flat.length; i += 3) {
        const p = apply(m, flat[i], flat[i + 1], flat[i + 2]);
        out[i] = p[0]; out[i + 1] = p[1]; out[i + 2] = p[2];
        grow(p[0], p[1], p[2]);
      }
      g.lines.push(out); stats.segments += flat.length / 3 - 1;
    }
    function emitTri(g, m, a, b, c) {
      const A = apply(m, a[0], a[1], a[2]), B = apply(m, b[0], b[1], b[2]), C = apply(m, c[0], c[1], c[2]);
      g.tris.push(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2]);
      grow(A[0], A[1], A[2]); grow(B[0], B[1], B[2]); grow(C[0], C[1], C[2]);
      stats.triangles++;
    }
    /** A flat filled area (SOLID, TRACE, solid HATCH): kept as a polygon for 2D and split into triangles for 3D. */
    function emitFill(g, m, flat, alpha) {
      if (flat.length < 9) return;
      const P = [];
      for (let i = 0; i < flat.length; i += 3) P.push(apply(m, flat[i], flat[i + 1], flat[i + 2]));
      const poly = new Float64Array(P.length * 3);
      P.forEach((p, i) => { poly[i * 3] = p[0]; poly[i * 3 + 1] = p[1]; poly[i * 3 + 2] = p[2]; grow(p[0], p[1], p[2]); });
      g.fills.push({ pts: poly, alpha: alpha == null ? 1 : alpha });
    }
    function emitText(g, m, x, y, z, hgt, rot, lines, align, width) {
      if (!lines.length || !lines.some((l) => l.trim())) return;
      const p = apply(m, x, y, z), q = apply(m, x + Math.cos(rot), y + Math.sin(rot), z), u = apply(m, x - Math.sin(rot), y + Math.cos(rot), z);
      const ux = q[0] - p[0], uy = q[1] - p[1], vx = u[0] - p[0], vy = u[1] - p[1];
      const scaleY = Math.hypot(vx, vy) || 1;
      g.texts.push({ x: p[0], y: p[1], z: p[2], h: hgt * scaleY, rot: Math.atan2(uy, ux), mirror: ux * vy - uy * vx < 0, lines, align: align || 'bl', w: width || 1 });
      grow(p[0], p[1], p[2]); stats.texts++;
    }
    /** Extruded walls for entities with a thickness (common in older 2.5D drawings). */
    function emitThick(g, m, flat, th, ext) {
      if (!th || flat.length < 6) return;
      const N = norm(vec(ext).every((v) => v === 0) ? [0, 0, 1] : vec(ext)), up = [N[0] * th, N[1] * th, N[2] * th];
      void up;
      const top = [];
      for (let i = 0; i < flat.length; i += 3) top.push(flat[i], flat[i + 1], flat[i + 2] + th);
      emitLine(g, m, top);
      for (let i = 0; i + 5 < flat.length; i += 3) {
        const a = [flat[i], flat[i + 1], flat[i + 2]], b = [flat[i + 3], flat[i + 4], flat[i + 5]];
        const c = [b[0], b[1], b[2] + th], d = [a[0], a[1], a[2] + th];
        emitTri(g, m, a, b, c); emitTri(g, m, a, c, d);
      }
    }

    let budget = 0;
    function walk(list, m, ctx, depth) {
      for (const e of list || []) {
        if (stats.cut) return;
        if (!e || e.isVisible === false) continue;
        const type = e.type;
        let lname = e.layer || '0';
        if (lname === '0' && ctx.layer) lname = ctx.layer; // entities on layer 0 inside a block take the insert's layer
        const layer = layerOf(lname);
        if (depth === 0) { stats.types[type] = (stats.types[type] || 0) + 1; layer.n++; }
        const col = colorOf(e, layer, ctx), g = () => group(layer, col.rgb, col.ink);
        const om = e.extrusionDirection ? mul(m, ocs(e.extrusionDirection)) : m;
        try {
          switch (type) {
            case 'LINE': {
              const a = vec(e.startPoint), b = vec(e.endPoint);
              emitLine(g(), m, [a[0], a[1], a[2], b[0], b[1], b[2]]);
              if (+e.thickness) emitThick(g(), m, [a[0], a[1], a[2], b[0], b[1], b[2]], +e.thickness, e.extrusionDirection);
              break;
            }
            case 'XLINE': case 'RAY': infinite.push({ e, m, g: g(), ray: type === 'RAY' }); break;
            case 'POINT': { const p = apply(m, ...vec(e.position)); g().pts.push(p[0], p[1], p[2]); grow(p[0], p[1], p[2]); break; }
            case 'CIRCLE': case 'ARC': {
              const c = vec(e.center), r = +e.radius || 0;
              const pts = type === 'CIRCLE' ? arcPts(c[0], c[1], r, 0, TAU, c[2], []) : arcPts(c[0], c[1], r, +e.startAngle || 0, +e.endAngle || 0, c[2], []);
              emitLine(g(), om, pts);
              if (+e.thickness) emitThick(g(), om, pts, +e.thickness, null);
              break;
            }
            case 'ELLIPSE': emitLine(g(), m, ellipsePts(e.center, e.majorAxisEndPoint, e.extrusionDirection, +e.axisRatio || 1, +e.startAngle || 0, +e.endAngle || TAU)); break;
            case 'LWPOLYLINE': {
              const pts = bulgePts(e.vertices || [], !!((+e.flag || 0) & 1), +e.elevation || 0);
              const w = +e.constantWidth || 0;
              if (w > 0 && pts.length >= 6) { // wide polyline: draw it as a filled band in 2D
                emitLine(g(), om, pts);
              } else emitLine(g(), om, pts);
              if (+e.thickness) emitThick(g(), om, pts, +e.thickness, null);
              break;
            }
            case 'POLYLINE2D': case 'POLYLINE3D': case 'POLYLINE_2D': case 'POLYLINE_3D': case 'POLYLINE_PFACE': case 'POLYLINE_MESH': {
              const flag = +e.flag || 0, V = e.vertices || [];
              if (flag & 64 || V.some((v) => (+v.flag & 128) && v.polyfaceIndex0 != null)) { // polyface mesh
                const pv = V.filter((v) => (+v.flag & 64)), faces = V.filter((v) => (+v.flag & 128) && !(+v.flag & 64));
                const P = pv.map((v) => [+v.x || 0, +v.y || 0, +v.z || 0]);
                for (const f of faces) {
                  const idx = [f.polyfaceIndex0, f.polyfaceIndex1, f.polyfaceIndex2, f.polyfaceIndex3].map((n) => +n || 0);
                  const used = idx.filter((n) => n !== 0).map((n) => P[Math.abs(n) - 1]).filter(Boolean);
                  if (used.length >= 3) { emitTri(g(), m, used[0], used[1], used[2]); if (used.length === 4) emitTri(g(), m, used[0], used[2], used[3]); }
                  // visible edges (a negative index hides the edge that starts there)
                  const vis = idx.filter((n) => n !== 0);
                  for (let k = 0; k < vis.length; k++) {
                    if (vis[k] < 0) continue;
                    const a = P[Math.abs(vis[k]) - 1], b = P[Math.abs(vis[(k + 1) % vis.length]) - 1];
                    if (a && b) emitLine(g(), m, [a[0], a[1], a[2], b[0], b[1], b[2]]);
                  }
                }
                break;
              }
              if (flag & 16) { // polygon mesh, M x N vertices
                const M = +e.meshMVertexCount || 0, N = +e.meshNVertexCount || 0;
                const P = V.map((v) => [+v.x || 0, +v.y || 0, +v.z || 0]);
                if (M > 1 && N > 1 && P.length >= M * N) {
                  const at = (i, j) => P[(i % M) * N + (j % N)];
                  const cm = flag & 1, cn = flag & 32;
                  for (let i = 0; i < (cm ? M : M - 1); i++) for (let j = 0; j < (cn ? N : N - 1); j++) {
                    const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
                    emitTri(g(), m, a, b, c); emitTri(g(), m, a, c, d);
                  }
                  for (let i = 0; i < M; i++) { const row = []; for (let j = 0; j < (cn ? N + 1 : N); j++) row.push(...at(i, j)); emitLine(g(), m, row); }
                  for (let j = 0; j < N; j++) { const col2 = []; for (let i = 0; i < (cm ? M + 1 : M); i++) col2.push(...at(i, j)); emitLine(g(), m, col2); }
                }
                break;
              }
              const pts = V.filter((v) => !(+v.flag & 16)).map((v) => ({ x: v.x, y: v.y, z: type.includes('3D') ? +v.z || 0 : (v.z != null ? +v.z : +e.elevation || 0), bulge: v.bulge }));
              const is3d = type.includes('3D');
              if (is3d) { const flat = []; pts.forEach((p) => flat.push(+p.x || 0, +p.y || 0, +p.z || 0)); if (flag & 1 && pts.length) flat.push(flat[0], flat[1], flat[2]); emitLine(g(), m, flat); }
              else {
                const flat2 = bulgePts(pts, !!(flag & 1), +e.elevation || 0);
                emitLine(g(), om, flat2);
                if (+e.thickness) emitThick(g(), om, flat2, +e.thickness, null);
              }
              break;
            }
            case 'SPLINE': {
              const cp = e.controlPoints || [], fp = e.fitPoints || [];
              const pts = cp.length >= 2 ? nurbs(cp, e.knots, +e.degree || 3) : through(fp);
              if ((+e.flag & 1) && cp.length < 2 && fp.length > 2) pts.push(...vec(fp[0]));
              emitLine(g(), m, pts);
              break;
            }
            case 'SOLID': case 'TRACE': {
              const c = [e.corner1, e.corner2, e.corner3, e.corner4].map(vec);
              if (!e.corner4) c[3] = c[2];
              const z = +e.elevation || c[0][2] || 0;
              const quad = [c[0], c[1], c[3], c[2]].map((p) => [p[0], p[1], p[2] || z]); // SOLID corners go 1, 2, 4, 3 round the edge
              const flat = []; quad.forEach((p) => flat.push(p[0], p[1], p[2]));
              emitFill(g(), om, flat, 1);
              emitTri(g(), om, quad[0], quad[1], quad[2]); emitTri(g(), om, quad[0], quad[2], quad[3]);
              break;
            }
            case '3DFACE': {
              const c = [e.corner1, e.corner2, e.corner3, e.corner4 || e.corner3].map(vec);
              emitTri(g(), m, c[0], c[1], c[2]);
              if (c[3][0] !== c[2][0] || c[3][1] !== c[2][1] || c[3][2] !== c[2][2]) emitTri(g(), m, c[0], c[2], c[3]);
              const hid = +e.flag || 0, flat = [];
              for (let k = 0; k < 4; k++) {
                if (hid & (1 << k)) continue;
                const a = c[k], b = c[(k + 1) % 4];
                if (a[0] === b[0] && a[1] === b[1] && a[2] === b[2]) continue;
                emitLine(g(), m, [a[0], a[1], a[2], b[0], b[1], b[2]]);
              }
              void flat;
              break;
            }
            case 'MESH': {
              const vs = Array.from(Object.values(e.vertices || {})).map(Number), fs = Array.from(Object.values(e.faces || {})).map(Number);
              const P = []; for (let i = 0; i + 2 < vs.length; i += 3) P.push([vs[i], vs[i + 1], vs[i + 2]]);
              for (let i = 0; i < fs.length;) {
                const n = fs[i]; if (!(n >= 3) || i + n >= fs.length + 1) break;
                const F = fs.slice(i + 1, i + 1 + n).map((k) => P[k]).filter(Boolean);
                for (let k = 1; k + 1 < F.length; k++) emitTri(g(), m, F[0], F[k], F[k + 1]);
                const ring = []; F.forEach((p) => ring.push(p[0], p[1], p[2])); if (F.length) ring.push(F[0][0], F[0][1], F[0][2]);
                emitLine(g(), m, ring);
                i += n + 1;
              }
              break;
            }
            case 'TEXT': case 'ATTRIB': {
              const t = type === 'ATTRIB' ? e.text || {} : e;
              if (type === 'ATTRIB' && (+e.flags & 1)) break; // invisible attribute
              const s = plain(typeof t.text === 'string' ? t.text : (t.text && t.text.text) || '');
              const ha = +t.halign || 0, va = +t.valign || 0;
              const useEnd = (ha || va) && t.endPoint && (t.endPoint.x || t.endPoint.y);
              const p = vec(useEnd ? t.endPoint : t.startPoint);
              const al = (va === 3 ? 't' : va === 2 ? 'm' : va === 1 ? 'b' : 'L') + (ha === 1 || ha === 4 ? 'c' : ha === 2 ? 'r' : 'l');
              emitText(g(), e.extrusionDirection || t.extrusionDirection ? mul(m, ocs(e.extrusionDirection || t.extrusionDirection)) : m, p[0], p[1], +t.elevation || p[2], +t.textHeight || 1, +t.rotation || 0, [s], al, +t.xScale || 1);
              break;
            }
            case 'MTEXT': {
              const ap = +e.attachmentPoint || 1, row = Math.floor((ap - 1) / 3), colm = (ap - 1) % 3;
              const d = e.direction ? vec(e.direction) : null;
              const rot = d && (d[0] || d[1]) ? Math.atan2(d[1], d[0]) : +e.rotation || 0;
              const p = vec(e.insertionPoint);
              emitText(g(), m, p[0], p[1], p[2], +e.textHeight || 1, rot, mtextPlain(e.text), ['t', 'm', 'b'][row] + ['l', 'c', 'r'][colm], 1);
              break;
            }
            case 'INSERT': case 'DIMENSION': case 'ACAD_TABLE': {
              let b = null, bm = m;
              if (type === 'INSERT') {
                b = blocks.get(e.name);
                if (!b) break;
                const base = vec(b.basePoint), ins = vec(e.insertionPoint);
                const cols = Math.max(1, +e.columnCount || 1), rows = Math.max(1, +e.rowCount || 1);
                const nm = mul(m, ocs(e.extrusionDirection));
                const sx = e.xScale == null ? 1 : +e.xScale, sy = e.yScale == null ? 1 : +e.yScale, szz = e.zScale == null ? 1 : +e.zScale;
                if (depth >= opt.maxDepth) break;
                stats.blocks++;
                const sub = { layer: lname, color: col.byLayer ? { rgb: layer.rgb, ink: layer.ink } : col };
                for (let r = 0; r < rows && r < 200; r++) for (let c = 0; c < cols && c < 200; c++) {
                  bm = mul(nm, mul(tr(ins[0], ins[1], ins[2]), mul(rz(+e.rotation || 0), mul(tr(c * (+e.columnSpacing || 0), r * (+e.rowSpacing || 0), 0), mul(sc(sx || 1, sy || 1, szz || 1), tr(-base[0], -base[1], -base[2]))))));
                  walk(b.entities, bm, sub, depth + 1);
                }
                for (const a of e.attribs || []) walk([a], m, ctx, depth + 1);
                break;
              }
              b = type === 'DIMENSION' ? blocks.get(e.name) : byHandle.get(String(e.blockRecordHandle));
              if (!b || depth >= opt.maxDepth) break;
              walk(b.entities, m, { layer: lname, color: col.byLayer ? { rgb: layer.rgb, ink: layer.ink } : col }, depth + 1);
              break;
            }
            case 'HATCH': {
              const solid = +e.solidFill === 1 || /^solid$/i.test(e.patternName || '');
              const z = e.elevationPoint ? +e.elevationPoint.z || 0 : +e.elevation || 0;
              for (const path of e.boundaryPaths || []) {
                const ring = [];
                if (path.vertices) ring.push(...bulgePts(path.vertices, true, z));
                else for (const ed of path.edges || []) {
                  const seg = [];
                  if (ed.type === 1) seg.push(+ed.start.x, +ed.start.y, z, +ed.end.x, +ed.end.y, z);
                  else if (ed.type === 2) {
                    const ccw = ed.isCCW !== false && ed.isCCW !== 0;
                    let a0 = +ed.startAngle || 0, a1 = +ed.endAngle || 0;
                    if (!ccw) { a0 = -a0; a1 = -a1; }
                    const p = arcPts(+ed.center.x, +ed.center.y, +ed.radius || 0, a0, a1, z, []);
                    if (!ccw) for (let k = 0; k < p.length; k += 3) p[k + 1] = 2 * +ed.center.y - p[k + 1];
                    seg.push(...p);
                  } else if (ed.type === 3) {
                    const ccw = ed.isCCW !== false && ed.isCCW !== 0;
                    seg.push(...ellipsePts({ x: ed.center.x, y: ed.center.y, z }, { x: ed.end.x, y: ed.end.y, z: 0 }, { x: 0, y: 0, z: ccw ? 1 : -1 }, +ed.lengthOfMinorAxis || 1, +ed.startAngle || 0, +ed.endAngle || TAU));
                  } else if (ed.type === 4 && ed.controlPoints && ed.controlPoints.length > 1) {
                    seg.push(...nurbs(ed.controlPoints.map((p) => ({ x: p.x, y: p.y, z, w: p.w })), ed.knots, +ed.degree || 3));
                  }
                  ring.push(...seg);
                }
                if (ring.length >= 9) {
                  if (solid) emitFill(g(), om, ring, 1);
                  else { emitFill(g(), om, ring, 0.18); emitLine(g(), om, ring); }
                }
              }
              break;
            }
            case 'LEADER': {
              const V = (e.vertices || []).map(vec); const flat = []; V.forEach((p) => flat.push(p[0], p[1], p[2]));
              emitLine(g(), m, flat); break;
            }
            case 'MULTILEADER': {
              if (e.textContent || e.text) {
                const p = vec(e.textAnchor || e.contentBasePosition);
                emitText(g(), m, p[0], p[1], p[2], +e.textHeight || 1, 0, mtextPlain(e.textContent || e.text), 'tl', 1);
              }
              for (const ldr of e.leaders || e.leaderSections || []) for (const ln of ldr.leaderLines || ldr.lines || []) {
                const V = (ln.vertices || ln.points || []).map(vec), flat = []; V.forEach((p) => flat.push(p[0], p[1], p[2]));
                emitLine(g(), m, flat);
              }
              break;
            }
            case 'MLINE': {
              // draw the centre line; enough to see where it runs
              const V = (e.vertices || []).map((v) => vec(v.vertex)), flat = []; V.forEach((p) => flat.push(p[0], p[1], p[2]));
              if ((+e.flags & 2) && V.length) flat.push(V[0][0], V[0][1], V[0][2]);
              emitLine(g(), m, flat); break;
            }
            default:
              if (depth === 0 && ACIS.includes(type)) stats.acis++;
              else if (depth === 0 && !QUIET.includes(type)) stats.skipped[type] = (stats.skipped[type] || 0) + 1;
          }
        } catch (err) { if (depth === 0) stats.skipped[type] = (stats.skipped[type] || 0) + 1; }
        if (++budget % 5000 === 0 && stats.segments > opt.maxSegments) stats.cut = true;
      }
    }
    walk(ents, I, {}, 0);

    // construction lines (XLINE, RAY) run for ever: draw them across the drawing's extent
    if (infinite.length) {
      if (!isFinite(min[0])) { infinite.forEach(({ e }) => { const p = vec(e.firstPoint); grow(p[0], p[1], p[2]); }); }
      const span = Math.max(1, Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2])) * 1.5;
      for (const { e, m, g, ray } of infinite) {
        const p = vec(e.firstPoint), d = norm(vec(e.unitDirection));
        const a = ray ? p : [p[0] - d[0] * span, p[1] - d[1] * span, p[2] - d[2] * span], b = [p[0] + d[0] * span, p[1] + d[1] * span, p[2] + d[2] * span];
        const save = [min.slice(), max.slice()];
        emitLine(g, m, [a[0], a[1], a[2], b[0], b[1], b[2]]);
        min.splice(0, 3, ...save[0]); max.splice(0, 3, ...save[1]); // they do not count toward the drawing's size
      }
    }
    if (!isFinite(min[0])) { min.fill(0); max.fill(1); }
    const list = Array.from(groups.values());
    const used = new Set(list.map((g) => g.layer));
    const L = Array.from(layers.values()).filter((l) => used.has(l.name) || l.n);
    const flat3d = max[2] - min[2] <= 1e-9 * Math.max(1, max[0] - min[0], max[1] - min[1]);
    const header = db.header || {};
    return {
      groups: list, layers: L, bounds: { min, max }, stats, flat: flat3d,
      units: UNITS[+header.INSUNITS] || '', hasFaces: list.some((g) => g.tris.length),
    };
  }
  const UNITS = { 1: 'inches', 2: 'feet', 3: 'miles', 4: 'millimetres', 5: 'centimetres', 6: 'metres', 7: 'kilometres', 8: 'microinches', 9: 'mils', 10: 'yards', 11: 'ångströms', 12: 'nanometres', 13: 'microns', 14: 'decimetres' };

  /* ------------------------------------------------------------------ *
   * 2D drawing (plan view, looking down the Z axis)
   * ------------------------------------------------------------------ */
  /** view: { cx, cy, scale } in drawing units; opts: { bg: 'dark'|'light', hidden: Set of layer names, texts: bool, weight } */
  function draw2d(canvas, scene, view, opts) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height, dpr = opts.dpr || 1;
    const dark = opts.bg !== 'light';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = dark ? '#1d2127' : '#ffffff';
    ctx.fillRect(0, 0, W, H);
    const s = view.scale, ox = W / 2 - view.cx * s, oy = H / 2 + view.cy * s;
    const ink = dark ? '#ffffff' : '#111111';
    const colorOf = (g) => {
      if (g.ink) return ink;
      const [r, gg, b] = g.rgb;
      // keep very light colours readable on white, and very dark ones on the dark background
      const lum = 0.299 * r + 0.587 * gg + 0.114 * b;
      if (!dark && lum > 215) return 'rgb(' + Math.round(r * 0.55) + ',' + Math.round(gg * 0.55) + ',' + Math.round(b * 0.55) + ')';
      if (dark && lum < 40) return 'rgb(' + Math.min(255, r + 90) + ',' + Math.min(255, gg + 90) + ',' + Math.min(255, b + 90) + ')';
      return 'rgb(' + r + ',' + gg + ',' + b + ')';
    };
    const hidden = opts.hidden || new Set();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const lw = (opts.weight || 1) * dpr;
    // visible window in drawing units, to skip what is off screen
    const x0 = (0 - ox) / s, x1 = (W - ox) / s, y1 = (oy - 0) / s, y0 = (oy - H) / s;
    for (const g of scene.groups) {
      if (hidden.has(g.layer)) continue;
      const c = colorOf(g);
      if (g.fills.length) {
        for (const f of g.fills) {
          const p = f.pts;
          ctx.globalAlpha = f.alpha;
          ctx.beginPath();
          for (let i = 0; i < p.length; i += 3) { const X = ox + p[i] * s, Y = oy - p[i + 1] * s; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }
          ctx.closePath(); ctx.fillStyle = c; ctx.fill('evenodd');
        }
        ctx.globalAlpha = 1;
      }
      if (g.lines.length) {
        ctx.beginPath();
        for (const p of g.lines) {
          // quick bounds test
          let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
          for (let i = 0; i < p.length; i += 3) { const X = p[i], Y = p[i + 1]; if (X < bx0) bx0 = X; if (X > bx1) bx1 = X; if (Y < by0) by0 = Y; if (Y > by1) by1 = Y; }
          if (bx1 < x0 || bx0 > x1 || by1 < y0 || by0 > y1) continue;
          if ((bx1 - bx0) * s < 0.6 && (by1 - by0) * s < 0.6) { ctx.moveTo(ox + bx0 * s, oy - by0 * s); ctx.lineTo(ox + bx0 * s + 0.5, oy - by0 * s); continue; }
          ctx.moveTo(ox + p[0] * s, oy - p[1] * s);
          for (let i = 3; i < p.length; i += 3) ctx.lineTo(ox + p[i] * s, oy - p[i + 1] * s);
        }
        ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.stroke();
      }
      if (g.pts.length) {
        ctx.fillStyle = c;
        for (let i = 0; i < g.pts.length; i += 3) ctx.fillRect(ox + g.pts[i] * s - 1.5 * dpr, oy - g.pts[i + 1] * s - 1.5 * dpr, 3 * dpr, 3 * dpr);
      }
      if (opts.texts !== false && g.texts.length) {
        ctx.fillStyle = c;
        for (const t of g.texts) {
          const px = t.h * s;
          const X = ox + t.x * s, Y = oy - t.y * s;
          if (X < -2000 || X > W + 2000 || Y < -2000 || Y > H + 2000) continue;
          if (px < 3 * dpr) { if (px > 0.8 * dpr) { ctx.globalAlpha = 0.35; ctx.fillRect(X, Y - px, Math.min(200, px * 0.6 * (t.lines[0] || '').length), Math.max(1, px * 0.7)); ctx.globalAlpha = 1; } continue; }
          ctx.save();
          ctx.translate(X, Y); ctx.rotate(-t.rot);
          if (t.mirror) ctx.scale(-1, 1);
          if (t.w && t.w !== 1) ctx.scale(t.w, 1);
          ctx.font = Math.round(px * 1.2) + 'px "Instrument Sans", Arial, sans-serif';
          const va = t.align[0], ha = t.align[1];
          ctx.textAlign = ha === 'c' ? 'center' : ha === 'r' ? 'right' : 'left';
          const lh = px * 1.6, n = t.lines.length;
          const top = va === 't' ? px : va === 'm' ? px / 2 - (n - 1) * lh / 2 : va === 'b' || va === 'L' ? -(n - 1) * lh : 0;
          ctx.textBaseline = 'alphabetic';
          t.lines.forEach((ln, k) => ctx.fillText(ln, 0, top + k * lh));
          ctx.restore();
        }
      }
    }
  }
  /** View that shows the whole drawing in a w x h box (pixels). */
  function fit2d(scene, w, h) {
    const { min, max } = scene.bounds;
    const dx = Math.max(1e-9, max[0] - min[0]), dy = Math.max(1e-9, max[1] - min[1]);
    return { cx: (min[0] + max[0]) / 2, cy: (min[1] + max[1]) / 2, scale: Math.min(w / dx, h / dy) * 0.92 };
  }

  /* ------------------------------------------------------------------ *
   * 3D viewer (WebGL 1)
   * ------------------------------------------------------------------ */
  function m4persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]; }
  function m4ortho(w, h, n, f) { return [2 / w, 0, 0, 0, 0, 2 / h, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]; }
  function m4mul(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }
  function lookAt(eye, at, up) {
    const z = norm([eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]]), x = norm(cross(up, z)), y = cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]), -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]), -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]), 1];
  }

  /** viewer3d(canvas) -> { set(scene), draw(), view(name), state, dispose(), ok } */
  function viewer3d(canvas, opts) {
    opts = opts || {};
    const gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: true }) || canvas.getContext('experimental-webgl', { preserveDrawingBuffer: true });
    if (!gl) return { ok: false };
    const vs = 'attribute vec3 p;attribute vec3 n;attribute vec3 c;uniform mat4 M;uniform float lit;varying vec3 vc;void main(){gl_Position=M*vec4(p,1.0);' +
      'float d=lit>0.5?(0.38+0.62*abs(dot(normalize(n),normalize(vec3(0.35,0.55,0.75))))):1.0;vc=c*d;}';
    const fs = 'precision mediump float;varying vec3 vc;uniform float a;void main(){gl_FragColor=vec4(vc,a);}';
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return { ok: false };
    const loc = { p: gl.getAttribLocation(prog, 'p'), n: gl.getAttribLocation(prog, 'n'), c: gl.getAttribLocation(prog, 'c'), M: gl.getUniformLocation(prog, 'M'), lit: gl.getUniformLocation(prog, 'lit'), a: gl.getUniformLocation(prog, 'a') };
    const st = { yaw: -0.6, pitch: 0.55, dist: 1, target: [0, 0, 0], persp: true, radius: 1, faces: true, lines: true, bg: opts.bg || 'dark' };
    let buffers = [], scene = null, origin = [0, 0, 0], hidden = new Set();

    function upload(sceneIn, hide) {
      buffers.forEach((b) => { gl.deleteBuffer(b.pos); gl.deleteBuffer(b.nrm); gl.deleteBuffer(b.col); });
      buffers = [];
      scene = sceneIn; hidden = hide || new Set();
      const { min, max } = scene.bounds;
      origin = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
      st.radius = Math.max(1e-6, Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2);
      const ink = st.bg === 'dark' ? [1, 1, 1] : [0.08, 0.08, 0.08];
      // world coordinates are moved to the drawing's centre so float precision holds for far-off coordinates
      const lineP = [], lineC = [], triP = [], triN = [], triC = [];
      for (const g of scene.groups) {
        if (hidden.has(g.layer)) continue;
        let col = g.ink ? ink : g.rgb.map((v) => v / 255);
        if (st.bg !== 'dark' && !g.ink && (0.299 * col[0] + 0.587 * col[1] + 0.114 * col[2]) > 0.84) col = col.map((v) => v * 0.55);
        for (const p of g.lines) for (let i = 3; i < p.length; i += 3) {
          lineP.push(p[i - 3] - origin[0], p[i - 2] - origin[1], p[i - 1] - origin[2], p[i] - origin[0], p[i + 1] - origin[1], p[i + 2] - origin[2]);
          lineC.push(col[0], col[1], col[2], col[0], col[1], col[2]);
        }
        const t = g.tris;
        for (let i = 0; i < t.length; i += 9) {
          const a = [t[i] - origin[0], t[i + 1] - origin[1], t[i + 2] - origin[2]], b = [t[i + 3] - origin[0], t[i + 4] - origin[1], t[i + 5] - origin[2]], c = [t[i + 6] - origin[0], t[i + 7] - origin[1], t[i + 8] - origin[2]];
          const nn = norm(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
          triP.push(...a, ...b, ...c); triN.push(...nn, ...nn, ...nn);
          const fc = col.map((v) => v * 0.85 + 0.08);
          triC.push(...fc, ...fc, ...fc);
        }
        for (let i = 0; i < g.pts.length; i += 3) { // points as tiny crosses
          const x = g.pts[i] - origin[0], y = g.pts[i + 1] - origin[1], z = g.pts[i + 2] - origin[2], d = st.radius * 0.004;
          lineP.push(x - d, y, z, x + d, y, z, x, y - d, z, x, y + d, z); for (let k = 0; k < 4; k++) lineC.push(...col);
        }
      }
      const mk = (arr) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); return b; };
      // WebGL 1 draws at most 65k vertices per call without an index buffer limit; drawArrays has no such limit, so one buffer each
      if (lineP.length) buffers.push({ mode: gl.LINES, n: lineP.length / 3, pos: mk(lineP), nrm: mk(new Array(lineP.length).fill(0).map((v, i) => (i % 3 === 2 ? 1 : 0))), col: mk(lineC), lit: 0 });
      if (triP.length) buffers.push({ mode: gl.TRIANGLES, n: triP.length / 3, pos: mk(triP), nrm: mk(triN), col: mk(triC), lit: 1 });
      st.dist = st.radius * 2.6; st.target = [0, 0, 0];
      return { lines: lineP.length / 6, tris: triP.length / 9 };
    }
    function matrix() {
      const w = canvas.width, h = canvas.height, asp = w / Math.max(1, h);
      const cp = Math.cos(st.pitch), eye = [st.target[0] + st.dist * cp * Math.cos(st.yaw), st.target[1] + st.dist * cp * Math.sin(st.yaw), st.target[2] + st.dist * Math.sin(st.pitch)];
      const up = Math.abs(Math.cos(st.pitch)) < 1e-4 ? [-Math.cos(st.yaw) * Math.sign(st.pitch), -Math.sin(st.yaw) * Math.sign(st.pitch), 0] : [0, 0, 1];
      const V = lookAt(eye, st.target, up);
      const far = st.dist + st.radius * 4, near = Math.max(st.radius * 1e-4, st.dist - st.radius * 4);
      const P = st.persp ? m4persp(0.8, asp, Math.max(st.radius * 1e-3, near * 0.5), far * 1.5) : m4ortho(st.dist * 0.84 * asp, st.dist * 0.84, -far * 2, far * 2);
      return m4mul(P, V);
    }
    function draw() {
      const dark = st.bg === 'dark';
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(dark ? 0.114 : 1, dark ? 0.129 : 1, dark ? 0.153 : 1, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(prog);
      gl.uniformMatrix4fv(loc.M, false, new Float32Array(matrix()));
      for (const b of buffers) {
        if (b.mode === gl.TRIANGLES && !st.faces) continue;
        if (b.mode === gl.LINES && !st.lines) continue;
        gl.uniform1f(loc.lit, b.lit); gl.uniform1f(loc.a, 1);
        if (b.mode === gl.TRIANGLES) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1); } else gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.bindBuffer(gl.ARRAY_BUFFER, b.pos); gl.enableVertexAttribArray(loc.p); gl.vertexAttribPointer(loc.p, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, b.nrm); gl.enableVertexAttribArray(loc.n); gl.vertexAttribPointer(loc.n, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, b.col); gl.enableVertexAttribArray(loc.c); gl.vertexAttribPointer(loc.c, 3, gl.FLOAT, false, 0, 0);
        gl.drawArrays(b.mode, 0, b.n);
      }
    }
    function view(name) {
      const V = { top: [-Math.PI / 2, Math.PI / 2 - 1e-3], bottom: [-Math.PI / 2, -Math.PI / 2 + 1e-3], front: [-Math.PI / 2, 0], back: [Math.PI / 2, 0], left: [Math.PI, 0], right: [0, 0], iso: [-Math.PI / 4, 0.6155] }[name] || [-0.6, 0.55];
      st.yaw = V[0]; st.pitch = V[1]; st.target = [0, 0, 0]; st.dist = st.radius * 2.6;
      draw();
    }
    function orbit(dx, dy) { st.yaw -= dx * 0.008; st.pitch = PW.clamp(st.pitch + dy * 0.008, -Math.PI / 2 + 1e-3, Math.PI / 2 - 1e-3); draw(); }
    function pan(dx, dy) {
      const k = st.dist * 0.84 / Math.max(1, canvas.clientHeight || canvas.height) * (st.persp ? 1.1 : 1) * (canvas.width / Math.max(1, canvas.clientWidth || canvas.width)) ;
      const cy = Math.cos(st.yaw), sy = Math.sin(st.yaw), sp = Math.sin(st.pitch), cp = Math.cos(st.pitch);
      const right = [-sy, cy, 0], up = [-cy * sp, -sy * sp, cp];
      for (let i = 0; i < 3; i++) st.target[i] += (-dx * right[i] + dy * up[i]) * k / (canvas.width / Math.max(1, canvas.clientWidth || canvas.width));
      draw();
    }
    function zoom(f) { st.dist = PW.clamp(st.dist * f, st.radius * 0.01, st.radius * 50); draw(); }
    /** Hook up mouse, touch and wheel on the canvas. */
    function controls() {
      const ptrs = new Map(); let last = null, pinch = 0;
      canvas.style.touchAction = 'none';
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      canvas.addEventListener('pointerdown', (e) => { ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); last = { x: e.clientX, y: e.clientY, b: e.button, shift: e.shiftKey }; try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } });
      canvas.addEventListener('pointermove', (e) => {
        if (!ptrs.has(e.pointerId)) return;
        const prev = ptrs.get(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (ptrs.size === 2) {
          const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinch) zoom(pinch / Math.max(1, d)); pinch = d;
          pan((e.clientX - prev.x) / 2, (e.clientY - prev.y) / 2);
          return;
        }
        const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
        if (last && (last.b === 2 || last.b === 1 || last.shift)) pan(dx, dy); else orbit(dx, dy);
      });
      const up = (e) => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = 0; };
      canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
      canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.12 : 1 / 1.12); }, { passive: false });
    }
    controls();
    return { ok: true, gl, st, set: upload, draw, view, orbit, pan, zoom, matrix, get origin() { return origin; } };
  }

  /* ------------------------------------------------------------------ *
   * A small test drawing (DXF text), used by the sample button and the self-test
   * ------------------------------------------------------------------ */
  function sampleDxf() {
    // written as an R12 DXF, the simplest kind: no handles or block records are needed
    const L = [];
    const add = (...pairs) => { for (let i = 0; i < pairs.length; i += 2) L.push(String(pairs[i]), String(pairs[i + 1])); };
    const poly = (layer, pts, closed, thick) => {
      add(0, 'POLYLINE', 8, layer, 66, 1, 10, 0, 20, 0, 30, 0, 70, closed ? 1 : 0);
      if (thick) add(39, thick);
      pts.forEach(([x, y, b]) => { add(0, 'VERTEX', 8, layer, 10, x, 20, y, 30, 0); if (b) add(42, b); });
      add(0, 'SEQEND', 8, layer);
    };
    add(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$INSUNITS', 70, 4, 0, 'ENDSEC');
    add(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 70, 6);
    [['0', 7], ['Walls', 7], ['Doors', 1], ['Furniture', 3], ['Roof', 5], ['Notes', 2]].forEach(([n, c]) => add(0, 'LAYER', 2, n, 70, 0, 62, c, 6, 'CONTINUOUS'));
    add(0, 'ENDTAB', 0, 'ENDSEC');
    add(0, 'SECTION', 2, 'BLOCKS', 0, 'BLOCK', 8, '0', 2, 'CHAIR', 70, 0, 10, 0, 20, 0, 30, 0, 3, 'CHAIR');
    poly('0', [[-250, -250], [250, -250], [250, 250], [-250, 250]], true);
    add(0, 'ARC', 8, '0', 10, 0, 20, 250, 30, 0, 40, 200, 50, 0, 51, 180);
    add(0, 'ENDBLK', 8, '0', 0, 'ENDSEC');
    add(0, 'SECTION', 2, 'ENTITIES');
    // walls: an 8 m x 6 m room, 2.7 m high
    poly('Walls', [[0, 0], [8000, 0], [8000, 6000], [0, 6000]], true, 2700);
    poly('Walls', [[200, 200], [7800, 200], [7800, 5800], [200, 5800]], true, 2700);
    // a door and its swing
    add(0, 'LINE', 8, 'Doors', 10, 3000, 20, 200, 30, 0, 11, 3000, 21, 1100, 31, 0);
    add(0, 'ARC', 8, 'Doors', 10, 3000, 20, 200, 30, 0, 40, 900, 50, 0, 51, 90);
    // a round table and four chairs (block inserts)
    add(0, 'CIRCLE', 8, 'Furniture', 10, 4000, 20, 3000, 30, 0, 40, 700);
    [[4000, 2000, 0], [5000, 3000, 90], [4000, 4000, 180], [3000, 3000, 270]].forEach(([x, y, r]) => add(0, 'INSERT', 8, 'Furniture', 2, 'CHAIR', 10, x, 20, y, 30, 0, 50, r));
    // the outer wall faces, so the room stands up in 3D
    const C = [[0, 0], [8000, 0], [8000, 6000], [0, 6000]];
    C.forEach((a, i) => { const b = C[(i + 1) % 4]; add(0, '3DFACE', 8, 'Walls'); [[a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], 2700], [a[0], a[1], 2700]].forEach((p, k) => add(10 + k, p[0], 20 + k, p[1], 30 + k, p[2])); });
    // a hip roof as 3D faces
    const roof = [[[0, 0, 2700], [8000, 0, 2700], [5500, 3000, 4500], [2500, 3000, 4500]], [[8000, 0, 2700], [8000, 6000, 2700], [5500, 3000, 4500], [5500, 3000, 4500]],
      [[8000, 6000, 2700], [0, 6000, 2700], [2500, 3000, 4500], [5500, 3000, 4500]], [[0, 6000, 2700], [0, 0, 2700], [2500, 3000, 4500], [2500, 3000, 4500]]];
    roof.forEach((f) => { add(0, '3DFACE', 8, 'Roof'); f.forEach((p, i) => add(10 + i, p[0], 20 + i, p[1], 30 + i, p[2])); });
    add(0, 'TEXT', 8, 'Notes', 10, 300, 20, 6300, 30, 0, 40, 350, 1, 'Sample room 8 x 6 m');
    add(0, 'ENDSEC', 0, 'EOF');
    return L.join('\n') + '\n';
  }

  PW.cad = { lib, open, kindOf, versionOf, build, draw2d, fit2d, viewer3d, sampleDxf, ACI, mtextPlain, plain, nurbs, bulgePts, arcPts, ellipsePts, ocs, apply, ACIS };
})(window.PW);
