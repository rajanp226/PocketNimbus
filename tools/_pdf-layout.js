/* PDF layout reader: works out the structure of PDF pages from pdf.js, for converters such as PDF to Word.
 * readPage() collects the text (with real font names, bold, italic, size and colour), pictures with their
 * places, ruling lines and filled boxes, and links. layoutDoc() turns those pages into blocks in reading order:
 * headings, paragraphs (with alignment, indents and spacing), bullet and numbered lists, tables (from ruling
 * lines or from aligned columns), pictures, background pictures, and page breaks. Two-column pages are read one
 * column at a time, and repeated headers, footers and page numbers can be left out.
 * Everything runs on the device. Coordinates are PDF points, with y growing down the page. */
(function (PW) {
  'use strict';

  /* ------------------------------------------------------------------ *
   * Small helpers
   * ------------------------------------------------------------------ */
  const median = (a) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  /** The value with the most weight: pairs of [value, weight]. */
  function heaviest(pairs, key) {
    const m = new Map();
    for (const [v, w] of pairs) { const k = key ? key(v) : v; const e = m.get(k); if (e) e.w += w; else m.set(k, { v, w }); }
    let best = null; for (const e of m.values()) if (!best || e.w > best.w) best = e;
    return best ? best.v : null;
  }
  const norm = (s) => String(s).normalize('NFKC').replace(/\s+/g, '');
  const rgbOf = (hex) => { const c = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || ''); return c ? [parseInt(c[1], 16), parseInt(c[2], 16), parseInt(c[3], 16)] : null; };
  const isWhite = (hex) => { const c = rgbOf(hex); return !!c && c[0] >= 240 && c[1] >= 240 && c[2] >= 240; };
  const nearBlack = (hex) => { const c = rgbOf(hex); return !c || (c[0] < 40 && c[1] < 40 && c[2] < 40); };

  /* ------------------------------------------------------------------ *
   * Fonts
   * ------------------------------------------------------------------ */
  const FONT_MAP = {
    helvetica: 'Arial', arial: 'Arial', arialmt: 'Arial', helveticaneue: 'Helvetica Neue', arialnarrow: 'Arial Narrow',
    times: 'Times New Roman', timesroman: 'Times New Roman', timesnewroman: 'Times New Roman', timesnewromanps: 'Times New Roman',
    courier: 'Courier New', couriernew: 'Courier New', couriernewps: 'Courier New',
    liberationsans: 'Arial', liberationserif: 'Times New Roman', liberationmono: 'Courier New', liberationsansnarrow: 'Arial Narrow',
    carlito: 'Calibri', caladea: 'Cambria', dejavusans: 'DejaVu Sans', dejavuserif: 'DejaVu Serif', dejavusansmono: 'DejaVu Sans Mono',
    symbol: 'Symbol', zapfdingbats: 'Wingdings', opensymbol: 'Symbol', segoeui: 'Segoe UI', trebuchetms: 'Trebuchet MS',
    georgia: 'Georgia', verdana: 'Verdana', tahoma: 'Tahoma', garamond: 'Garamond', bookantiqua: 'Book Antiqua',
    calibri: 'Calibri', calibrilight: 'Calibri Light', cambria: 'Cambria', cambriamath: 'Cambria Math', candara: 'Candara', consolas: 'Consolas',
    constantia: 'Constantia', corbel: 'Corbel', aptos: 'Aptos', aptosdisplay: 'Aptos Display', roboto: 'Roboto', opensans: 'Open Sans',
    lato: 'Lato', montserrat: 'Montserrat', sourcesanspro: 'Source Sans Pro', notosans: 'Noto Sans', notoserif: 'Noto Serif',
    centurygothic: 'Century Gothic', franklingothicbook: 'Franklin Gothic Book', palatinolinotype: 'Palatino Linotype', palatino: 'Palatino Linotype',
  };
  const STYLE_WORDS = /(bold|black|heavy|semibold|demibold|demi|extrabold|ultrabold|medium|light|thin|regular|roman|book|italic|oblique|condensed|narrow|it|bd|bi)$/i;
  /** Real font name -> { family, bold, italic, mono } */
  function fontInfo(raw, fo, generic) {
    let n = String(raw || '').replace(/^[A-Z]{6}\+/, '');
    let fam = n.split(/[-,]/)[0], style = n.slice(fam.length).replace(/^[-,]/, '');
    fam = fam.replace(/(PSMT|PS|MT|Std|LT)$/, '');
    // names such as "CalibriBold" or "ArialBoldItalic"
    let guard = 0;
    while (STYLE_WORDS.test(fam) && fam.replace(STYLE_WORDS, '').length >= 3 && guard++ < 3) { style = fam.match(STYLE_WORDS)[0] + ' ' + style; fam = fam.replace(STYLE_WORDS, ''); }
    fam = fam.replace(/(PSMT|PS|MT)$/, '');
    const key = fam.toLowerCase().replace(/[^a-z]/g, '');
    let family = FONT_MAP[key] || fam.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').trim();
    if (!family || /^(f\d+|t\d+|font\d*|unnamed|g_d\d+_f\d+)$/i.test(family.replace(/\s/g, ''))) family = generic === 'serif' ? 'Times New Roman' : generic === 'monospace' ? 'Courier New' : 'Arial';
    const all = style + ' ' + n;
    const bold = !!((fo && (fo.bold || fo.black)) || /bold|black|heavy|semibold|demi|\bbd\b|\bbi\b/i.test(all));
    const italic = !!((fo && fo.italic) || /italic|oblique|\bit\b|\bbi\b/i.test(style) || /Italic|Oblique/.test(n));
    const mono = /courier|mono|consol|code/i.test(family) || generic === 'monospace';
    return { family, bold, italic, mono };
  }

  /* ------------------------------------------------------------------ *
   * Reading one page
   * ------------------------------------------------------------------ */
  function getObj(page, id) {
    const store = String(id).startsWith('g_') ? page.commonObjs : page.objs;
    return new Promise((resolve) => {
      let done = false;
      const timer = setTimeout(() => { done = true; resolve(null); }, 15000);
      try { store.get(id, (d) => { if (!done) { done = true; clearTimeout(timer); resolve(d); } }); }
      catch (e) { clearTimeout(timer); resolve(null); }
    });
  }
  const BULLET_CHARS = '•●○◦▪▫■□‣⁃∙·➢✓✔►▸▶→➔❖♦◆★☆\uf0b7\uf0a7\uf0d8\uf0fc\uf06e\uf076\uf0a8\uf0d2\uf0e0\uf0f0';

  /**
   * Everything conversion needs from one pdf.js page.
   * Returns { width, height, items, images, rules, fills, links, colours }
   * items: [{ str, x, y (baseline), w, size, family, bold, italic, mono, color, hidden, angle }]
   * images: [{ x, y, w, h, id | data, page }], rules: [{ o: 'h'|'v', x1, x2, y1, y2, t, color }], fills: [{ x, y, w, h, color }]
   */
  async function readPage(page, lib) {
    const vp = page.getViewport({ scale: 1 }), VT = vp.transform, U = lib.Util, OPS = lib.OPS;
    const W = vp.width, H = vp.height;
    let ops = { fnArray: [], argsArray: [] };
    try { ops = await page.getOperatorList(); } catch (e) { /* unreadable drawing: text only */ }
    const tc = await page.getTextContent();

    const glyphs = [], images = [], rules = [], fills = [], shapes = [];
    let st = { ctm: [1, 0, 0, 1, 0, 0], fill: '#000000', stroke: '#000000', mode: 0, lw: 1 };
    const stack = [];
    let path = [];
    const hexOf = (a) => (typeof a[0] === 'string' ? a[0] : '#' + [a[0], a[1], a[2]].map((v) => clamp(Math.round(+v || 0), 0, 255).toString(16).padStart(2, '0')).join(''));
    const toVp = (x, y) => U.applyTransform(U.applyTransform([x, y], st.ctm), VT);
    const scaleOf = () => { const m = U.transform(VT, st.ctm); return Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1; };
    const boxOf = (pts) => { const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; };

    function addPath(opsList, coords) {
      let k = 0, start = null, cur = null, sub = [];
      const flush = () => { if (sub.length) path.push(sub); sub = []; };
      for (const o of opsList) {
        if (o === OPS.rectangle) {
          const x = coords[k++], y = coords[k++], w = coords[k++], hh = coords[k++];
          flush();
          path.push([{ rect: true, pts: [toVp(x, y), toVp(x + w, y), toVp(x + w, y + hh), toVp(x, y + hh)] }]);
          cur = start = null;
        } else if (o === OPS.moveTo) { flush(); cur = start = toVp(coords[k++], coords[k++]); }
        else if (o === OPS.lineTo) { const p = toVp(coords[k++], coords[k++]); if (cur) sub.push({ a: cur, b: p }); cur = p; }
        else if (o === OPS.curveTo) { k += 4; const p = toVp(coords[k++], coords[k++]); if (cur) sub.push({ a: cur, b: p, curve: true }); cur = p; }
        else if (o === OPS.curveTo2 || o === OPS.curveTo3) { k += 2; const p = toVp(coords[k++], coords[k++]); if (cur) sub.push({ a: cur, b: p, curve: true }); cur = p; }
        else if (o === OPS.closePath) { if (cur && start && (cur[0] !== start[0] || cur[1] !== start[1])) sub.push({ a: cur, b: start }); cur = start; }
      }
      flush();
    }
    function strokePath() {
      if (isWhite(st.stroke)) { path = []; return; }
      const t = Math.max(0.1, st.lw * scaleOf());
      for (const sub of path) {
        if (!(sub[0] && sub[0].rect) && sub.some((s) => s.curve || (Math.abs(s.a[0] - s.b[0]) >= 1 && Math.abs(s.a[1] - s.b[1]) >= 1))) {
          const b = boxOf(sub.flatMap((s) => [s.a, s.b])); if (b.w + b.h > 3) shapes.push(Object.assign(b, { color: st.stroke, curve: true }));
        }
        const segs = sub[0] && sub[0].rect ? [0, 1, 2, 3].map((i) => ({ a: sub[0].pts[i], b: sub[0].pts[(i + 1) % 4] })) : sub;
        for (const s of segs) {
          if (s.curve) continue;
          const [x1, y1] = s.a, [x2, y2] = s.b;
          if (Math.abs(y1 - y2) < 1 && Math.abs(x1 - x2) >= 1) rules.push({ o: 'h', y: (y1 + y2) / 2, x1: Math.min(x1, x2), x2: Math.max(x1, x2), t, color: st.stroke });
          else if (Math.abs(x1 - x2) < 1 && Math.abs(y1 - y2) >= 1) rules.push({ o: 'v', x: (x1 + x2) / 2, y1: Math.min(y1, y2), y2: Math.max(y1, y2), t, color: st.stroke });
        }
      }
    }
    function fillPath() {
      for (const sub of path) {
        let pts;
        if (sub[0] && sub[0].rect) pts = sub[0].pts;
        else {
          if (sub.length < 2) continue;
          if (sub.some((s) => s.curve) || !sub.every((s) => Math.abs(s.a[0] - s.b[0]) < 0.5 || Math.abs(s.a[1] - s.b[1]) < 0.5)) {
            const b = boxOf(sub.flatMap((s) => [s.a, s.b])); if (b.w > 1 && b.h > 1 && !isWhite(st.fill)) shapes.push(Object.assign(b, { color: st.fill, curve: true }));
            continue;
          }
          if (sub.length < 3) continue;
          pts = sub.map((s) => s.a);
        }
        const b = boxOf(pts);
        if (b.w < 0.2 || b.h < 0.2) continue;
        if (b.h <= 2.5 && b.w > b.h * 3) { if (!isWhite(st.fill)) rules.push({ o: 'h', y: b.y + b.h / 2, x1: b.x, x2: b.x + b.w, t: b.h, color: st.fill }); }
        else if (b.w <= 2.5 && b.h > b.w * 3) { if (!isWhite(st.fill)) rules.push({ o: 'v', x: b.x + b.w / 2, y1: b.y, y2: b.y + b.h, t: b.w, color: st.fill }); }
        else fills.push({ x: b.x, y: b.y, w: b.w, h: b.h, color: st.fill });
      }
    }
    const TEXT_OPS = new Set([OPS.showText, OPS.showSpacedText, OPS.nextLineShowText, OPS.nextLineSetSpacingShowText]);
    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i], a = ops.argsArray[i] || [];
      switch (fn) {
        case OPS.save: stack.push(Object.assign({}, st)); break;
        case OPS.restore: if (stack.length) st = stack.pop(); break;
        case OPS.transform: st.ctm = U.transform(st.ctm, a); break;
        case OPS.paintFormXObjectBegin: stack.push(Object.assign({}, st)); if (Array.isArray(a[0]) && a[0].length === 6) st.ctm = U.transform(st.ctm, a[0]); break;
        case OPS.paintFormXObjectEnd: if (stack.length) st = stack.pop(); break;
        case OPS.setFillRGBColor: st.fill = hexOf(a); break;
        case OPS.setStrokeRGBColor: st.stroke = hexOf(a); break;
        case OPS.setTextRenderingMode: st.mode = a[0]; break;
        case OPS.setLineWidth: st.lw = +a[0] || 0; break;
        case OPS.setGState: if (Array.isArray(a[0])) for (const kv of a[0]) if (Array.isArray(kv) && kv[0] === 'LW') st.lw = +kv[1] || st.lw; break;
        case OPS.constructPath: addPath(a[0] || [], a[1] || []); break;
        case OPS.stroke: case OPS.closeStroke: strokePath(); path = []; break;
        case OPS.fill: case OPS.eoFill: fillPath(); path = []; break;
        case OPS.fillStroke: case OPS.eoFillStroke: case OPS.closeFillStroke: case OPS.closeEOFillStroke: fillPath(); strokePath(); path = []; break;
        case OPS.endPath: path = []; break;
        case OPS.paintImageXObject: case OPS.paintImageXObjectRepeat: case OPS.paintInlineImageXObject: {
          const b = boxOf([toVp(0, 0), toVp(1, 0), toVp(0, 1), toVp(1, 1)]);
          if (b.w < 2 || b.h < 2) break;
          if (fn === OPS.paintInlineImageXObject) images.push(Object.assign(b, { data: a[0] }));
          else images.push(Object.assign(b, { id: a[0] }));
          break;
        }
        default:
          if (TEXT_OPS.has(fn)) {
            const arr = fn === OPS.nextLineSetSpacingShowText ? a[2] : a[0];
            if (!Array.isArray(arr)) break;
            const color = st.mode === 1 || st.mode === 5 ? st.stroke : st.fill, hidden = st.mode === 3 || st.mode === 7;
            for (const g of arr) if (g && typeof g === 'object' && g.unicode) for (const c of norm(g.unicode)) glyphs.push({ c, color, hidden });
          }
      }
    }

    // text items
    const items = [];
    const fontCache = new Map();
    const fontOf = (name) => {
      if (fontCache.has(name)) return fontCache.get(name);
      let fo = null;
      try { if (page.commonObjs.has(name)) fo = page.commonObjs.get(name); } catch (e) { fo = null; }
      const generic = tc.styles && tc.styles[name] ? tc.styles[name].fontFamily : '';
      const info = fontInfo(fo && fo.name ? fo.name : '', fo, generic);
      fontCache.set(name, info);
      return info;
    };
    let gi = 0, matched = 0, total = 0;
    for (const it of tc.items) {
      if (typeof it.str !== 'string' || !it.str.trim()) continue;
      const m = U.transform(VT, it.transform);
      const size = Math.hypot(m[2], m[3]) || Math.abs(it.height) || 10;
      const angle = Math.atan2(m[1], m[0]);
      const f = fontOf(it.fontName);
      const k = norm(it.str);
      // colour and visibility: the glyphs drawn for this text, in drawing order
      let color = null, hidden = false;
      if (k) {
        total += k.length;
        let at = gi;
        if (!(glyphs[at] && glyphs[at].c === k[0] && (k.length < 2 || (glyphs[at + 1] && glyphs[at + 1].c === k[1])))) {
          for (let s = gi + 1; s < Math.min(glyphs.length, gi + 400); s++) if (glyphs[s].c === k[0] && (k.length < 2 || (glyphs[s + 1] && glyphs[s + 1].c === k[1]))) { at = s; break; }
        }
        let ok = 0; for (let j = 0; j < k.length; j++) if (glyphs[at + j] && glyphs[at + j].c === k[j]) ok++;
        if (ok >= k.length * 0.8) { matched += ok; color = glyphs[at].color; hidden = glyphs[at].hidden; gi = at + k.length; }
      }
      const horiz = Math.abs(angle) < 0.05;
      items.push({
        str: it.str, x: m[4], y: m[5], w: horiz ? it.width * (Math.hypot(m[0], m[1]) / (Math.hypot(it.transform[0], it.transform[1]) || 1)) : Math.abs(it.width), size,
        family: f.family, bold: f.bold, italic: f.italic, mono: f.mono, color, hidden, angle, horiz,
      });
    }
    const colours = total ? matched / total > 0.9 : true;
    if (!colours) items.forEach((it) => { it.color = null; it.hidden = false; });

    // links
    const links = [];
    try {
      for (const an of await page.getAnnotations()) {
        if (an.subtype !== 'Link' || !an.rect) continue;
        const url = an.url || an.unsafeUrl;
        if (!url || !/^(https?:|mailto:)/i.test(url)) continue;
        const r = an.rect, p1 = U.applyTransform([r[0], r[1]], VT), p2 = U.applyTransform([r[2], r[3]], VT);
        links.push({ x: Math.min(p1[0], p2[0]), y: Math.min(p1[1], p2[1]), w: Math.abs(p2[0] - p1[0]), h: Math.abs(p2[1] - p1[1]), url });
      }
    } catch (e) { /* no links */ }

    return { width: W, height: H, items, images, rules, fills, shapes, links, colours };
  }

  /* ------------------------------------------------------------------ *
   * Layout: from page parts to blocks
   * ------------------------------------------------------------------ */
  const LINE_FACTOR = { Calibri: 1.22, 'Calibri Light': 1.22, Cambria: 1.172, 'Times New Roman': 1.15, Arial: 1.149, 'Courier New': 1.133, Georgia: 1.136, Verdana: 1.215, Aptos: 1.2 };
  const lineFactor = (fam) => LINE_FACTOR[fam] || 1.17;
  const NUM_RE = /^\(?(\d{1,3}|[a-zA-Z]|[ivxlcdm]{1,6}|[IVXLCDM]{1,6})[.)]\s+/;
  const DEC_RE = /^(\d{1,3})[.)]\s+/;

  /** Runs: text pieces with their look. Pieces that touch the same baseline and look alike are joined later. */
  function makeRuns(pm, o) {
    const runs = [];
    const anyHidden = pm.items.some((it) => it.hidden), allHidden = pm.items.length && pm.items.every((it) => it.hidden);
    for (const it of pm.items) {
      if (it.hidden && !allHidden && !anyHidden) continue;
      runs.push({
        text: it.str, x: it.horiz ? it.x : it.x, y: it.y, w: it.horiz ? Math.max(0.1, it.w) : it.size * it.str.length * 0.5, size: it.size, horiz: it.horiz,
        font: it.family, b: it.bold, i: it.italic, mono: it.mono, color: it.hidden || nearBlack(it.color) ? null : it.color, ocr: it.hidden,
      });
    }
    // underline and strike-through from thin lines, highlights from boxes behind the text, links
    const used = new Set();
    for (const r of runs) {
      if (!r.horiz) continue;
      const x1 = r.x, x2 = r.x + r.w;
      pm.rules.forEach((ru, k) => {
        if (ru.o !== 'h' || ru.t > Math.max(1.6, r.size * 0.12)) return;
        const ov = Math.min(x2, ru.x2) - Math.max(x1, ru.x1);
        if (ov < (x2 - x1) * 0.6 || (ru.x2 - ru.x1) > (x2 - x1) * 3 + 20) return;
        const d = ru.y - r.y;
        if (d > r.size * 0.02 && d < r.size * 0.35) { r.u = true; used.add(k); }
        else if (d < -r.size * 0.15 && d > -r.size * 0.45) { r.s = true; used.add(k); }
      });
      for (const f of pm.fills) {
        if (f.h > r.size * 2.2 || isWhite(f.color)) continue;
        const ov = Math.min(x2, f.x + f.w) - Math.max(x1, f.x), top = r.y - r.size * 0.8, bot = r.y + r.size * 0.25;
        if (ov >= (x2 - x1) * 0.7 && f.y <= top + r.size * 0.2 && f.y + f.h >= bot - r.size * 0.2) { r.bg = f.color; f.used = true; }
      }
      for (const l of pm.links) {
        const cx = r.x + r.w / 2, cy = r.y - r.size * 0.3;
        if (cx >= l.x && cx <= l.x + l.w && cy >= l.y - 2 && cy <= l.y + l.h + 2) r.href = l.url;
      }
    }
    return { runs, rules: pm.rules.filter((_, k) => !used.has(k)) };
  }

  /* ---------- drawings ---------- */
  /** Areas drawn with curves, slanted lines or bars (charts, diagrams, logos): [{ x, y, w, h }] */
  function drawingsOf(pm, runs, rules) {
    const W = pm.width, H = pm.height, area = W * H;
    const parts = [];
    for (const s of pm.shapes || []) if (s.w * s.h < area * 0.45 && !isWhite(s.color)) parts.push({ x: s.x, y: s.y, w: s.w, h: s.h, curve: true });
    for (const f of pm.fills) if (!f.used && !isWhite(f.color) && f.w * f.h < area * 0.45 && f.w > 1 && f.h > 1) parts.push({ x: f.x, y: f.y, w: f.w, h: f.h, rect: true, f });
    if (!parts.length) return [];
    for (const r of rules || []) {
      if (r.o === 'h') parts.push({ x: r.x1, y: r.y - r.t / 2, w: r.x2 - r.x1, h: r.t, line: true });
      else parts.push({ x: r.x - r.t / 2, y: r.y1, w: r.t, h: r.y2 - r.y1, line: true });
    }
    // join parts that touch or nearly touch (lines join shapes, never only other lines)
    const parent = parts.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const near = (a, b, d) => a.x <= b.x + b.w + d && b.x <= a.x + a.w + d && a.y <= b.y + b.h + d && b.y <= a.y + a.h + d;
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i], b = parts[j];
      if (a.line && b.line) continue;
      if (near(a, b, a.line || b.line ? 2 : 6)) parent[find(i)] = find(j);
    }
    const map = new Map();
    parts.forEach((p, i) => { const k = find(i); if (!map.has(k)) map.set(k, []); map.get(k).push(p); });
    const out = [];
    for (const ps of map.values()) {
      const x1 = Math.min(...ps.map((p) => p.x)), y1 = Math.min(...ps.map((p) => p.y)), x2 = Math.max(...ps.map((p) => p.x + p.w)), y2 = Math.max(...ps.map((p) => p.y + p.h));
      if (x2 - x1 < 10 || y2 - y1 < 10) continue;
      const curves = ps.filter((p) => p.curve).length, rects = ps.filter((p) => p.rect);
      const sameK = (list, k) => list.every((r) => Math.abs(r[k] - list[0][k]) < 1.5);
      const bars = rects.length >= 3 && ((rects.every((r) => Math.abs(r.y + r.h - (rects[0].y + rects[0].h)) < 1.5) && !sameK(rects, 'h')) || (sameK(rects, 'x') && !sameK(rects, 'w')));
      // a box behind text, or shading behind table rows, is not a drawing
      if (!curves && !bars) continue;
      // labels around the drawing belong to it
      let box = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
      const inside = runs.filter((r) => {
        const cx = r.x + r.w / 2, cy = r.y - r.size * 0.3, d = r.text.trim().length <= 20 ? 30 : 12;
        return cx > box.x - d && cx < box.x + box.w + d && cy > box.y - d && cy < box.y + box.h + d && (d === 12 || r.x + r.w > box.x - 4 && r.x < box.x + box.w + 4 || r.w < 60);
      });
      const words = inside.reduce((n, r) => n + r.text.split(/\s+/).filter(Boolean).length, 0);
      if (words > 45 || (!curves && words > 30)) continue;
      for (const r of inside) {
        const a = Math.min(box.x, r.x), b = Math.min(box.y, r.y - r.size), c = Math.max(box.x + box.w, r.x + r.w), d = Math.max(box.y + box.h, r.y + r.size * 0.3);
        box = { x: a, y: b, w: c - a, h: d - b };
      }
      ps.forEach((p) => { if (p.f) p.f.used = true; });
      out.push({ x: box.x - 2, y: box.y - 2, w: box.w + 4, h: box.h + 4 });
    }
    return out;
  }

  /* ---------- ruled tables ---------- */
  function mergeRules(list, horiz) {
    const key = horiz ? 'y' : 'x', a = horiz ? 'x1' : 'y1', b = horiz ? 'x2' : 'y2';
    const s = list.slice().sort((p, q) => p[key] - q[key] || p[a] - q[a]);
    const out = [];
    for (const r of s) {
      const last = out.find((q) => Math.abs(q[key] - r[key]) <= 1.5 && r[a] <= q[b] + 3 && r[b] >= q[a] - 3);
      if (last) { last[a] = Math.min(last[a], r[a]); last[b] = Math.max(last[b], r[b]); last.t = Math.max(last.t, r.t); }
      else out.push(Object.assign({}, r));
    }
    return out;
  }
  const cluster = (vals, tol) => {
    const s = vals.slice().sort((p, q) => p - q), out = [];
    for (const v of s) { if (out.length && v - out[out.length - 1].last <= tol) { const c = out[out.length - 1]; c.sum += v; c.n++; c.last = v; } else out.push({ sum: v, n: 1, last: v }); }
    return out.map((c) => c.sum / c.n);
  };

  /** Tables drawn with lines: [{ x, y, w, h, xs, ys, vAt(x, y1, y2), hAt(y, x1, x2), color, t }] */
  function findGrids(rules, W, H) {
    const hs = mergeRules(rules.filter((r) => r.o === 'h'), true).filter((r) => r.x2 - r.x1 >= 12);
    const vs = mergeRules(rules.filter((r) => r.o === 'v'), false).filter((r) => r.y2 - r.y1 >= 6);
    const all = hs.map((r) => Object.assign({ k: 'h' }, r)).concat(vs.map((r) => Object.assign({ k: 'v' }, r)));
    const parent = all.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (let i = 0; i < all.length; i++) for (let j = 0; j < all.length; j++) {
      const p = all[i], q = all[j];
      if (p.k !== 'h' || q.k !== 'v') continue;
      if (q.x >= p.x1 - 3 && q.x <= p.x2 + 3 && p.y >= q.y1 - 3 && p.y <= q.y2 + 3) parent[find(i)] = find(j);
    }
    const groups = new Map();
    all.forEach((r, i) => { const g = find(i); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(r); });
    const grids = [];
    for (const g of groups.values()) {
      const gh = g.filter((r) => r.k === 'h'), gv = g.filter((r) => r.k === 'v');
      if (gh.length < 2 || gv.length < 2) continue;
      let xs = cluster(gv.map((r) => r.x), 2.5), ys = cluster(gh.map((r) => r.y), 2.5);
      const minX = Math.min(...gh.map((r) => r.x1)), maxX = Math.max(...gh.map((r) => r.x2));
      if (minX < xs[0] - 3) xs.unshift(minX);
      if (maxX > xs[xs.length - 1] + 3) xs.push(maxX);
      // drop rows and columns that are too thin to hold text (double lines)
      xs = xs.filter((x, i) => i === 0 || x - xs[i - 1] > 4);
      ys = ys.filter((y, i) => i === 0 || y - ys[i - 1] > 4);
      if (xs.length < 2 || ys.length < 2) continue;
      const x = xs[0], y = ys[0], w = xs[xs.length - 1] - x, hh = ys[ys.length - 1] - y;
      if ((xs.length - 1) * (ys.length - 1) === 1 && w * hh > W * H * 0.45) continue; // a frame around the whole page
      const vAt = (xx, y1, y2) => gv.some((r) => Math.abs(r.x - xx) <= 2.5 && r.y1 <= y1 + 2 && r.y2 >= y2 - 2);
      const hAt = (yy, x1, x2) => gh.some((r) => Math.abs(r.y - yy) <= 2.5 && r.x1 <= x1 + 2 && r.x2 >= x2 - 2);
      const colorOf = heaviest(g.map((r) => [r.color, 1])), t = median(g.map((r) => r.t));
      grids.push({ x, y, w, h: hh, xs, ys, vAt, hAt, color: colorOf, t, ruled: true });
    }
    return grids;
  }

  /* ---------- lines ---------- */
  /** Group runs into rows (same baseline) and split each row into segments at wide gaps. */
  function rowsOf(runs) {
    const horiz = runs.filter((r) => r.horiz).sort((a, b) => a.y - b.y || a.x - b.x);
    const rows = [];
    for (const r of horiz) {
      let row = null;
      for (let k = rows.length - 1; k >= 0 && k >= rows.length - 3; k--) {
        const q = rows[k];
        if (Math.abs(q.y - r.y) <= Math.max(q.size, r.size) * 0.42) { row = q; break; }
      }
      if (!row) { row = { y: r.y, size: r.size, runs: [] }; rows.push(row); }
      row.runs.push(r);
      if (r.size > row.size) { row.size = r.size; row.y = r.y; }
    }
    for (const row of rows) {
      // the baseline is the one most of the letters sit on
      row.y = heaviest(row.runs.map((r) => [r.y, r.text.length]), (v) => Math.round(v * 2));
      row.size = heaviest(row.runs.map((r) => [r.size, r.text.length]), (v) => Math.round(v * 2));
      row.runs.sort((a, b) => a.x - b.x);
      row.segs = [];
      let seg = null;
      for (const r of row.runs) {
        const prev = seg && seg.runs[seg.runs.length - 1];
        const gap = prev ? r.x - (prev.x + prev.w) : 0;
        const lone = seg && seg.runs.length === 1 && isBulletText(seg.runs[0].text);
        if (!seg || (gap > Math.max(row.size, r.size) * 1.6 && !(lone && gap < row.size * 6))) {
          seg = { runs: [r], x: r.x, right: r.x + r.w };
          row.segs.push(seg);
        } else {
          if ((gap > r.size * 0.16 || (gap > r.size * 0.08 && /[,.;:!?)\]]$/.test(prev.text) && /^[\p{L}\p{N}(]/u.test(r.text))) && !/\s$/.test(prev.text) && !/^\s/.test(r.text)) r.space = true;
          seg.runs.push(r); seg.right = Math.max(seg.right, r.x + r.w);
        }
      }
      // super- and subscript
      for (const r of row.runs) {
        if (r.size < row.size * 0.85) { r.vaBase = row.size; const d = row.y - r.y; if (d > row.size * 0.15) r.va = 'super'; else if (d < -row.size * 0.08) r.va = 'sub'; }
      }
      row.segs.forEach((s) => { s.text = textOf(s.runs); s.y = row.y; s.size = row.size; });
      row.x = row.segs[0].x; row.right = row.segs[row.segs.length - 1].right;
      row.top = row.y - row.size * 0.85; row.bottom = row.y + row.size * 0.25;
    }
    // rotated text: one row each, kept in place
    for (const r of runs.filter((q) => !q.horiz)) {
      const seg = { runs: [r], x: r.x, right: r.x + r.w, text: r.text, y: r.y, size: r.size };
      rows.push({ y: r.y, size: r.size, runs: [r], segs: [seg], x: r.x, right: r.x + r.w, top: r.y - r.size, bottom: r.y + r.size * 0.3, rotated: true });
    }
    rows.sort((a, b) => a.y - b.y || a.x - b.x);
    return rows;
  }
  const textOf = (runs) => runs.map((r) => (r.space ? ' ' : '') + r.text).join('').replace(/\s+/g, ' ').trim();
  const isBulletText = (t) => { t = String(t).trim(); return t.length === 1 && (BULLET_CHARS.includes(t) || t === '-' || t === '*' || t === 'o' || t === '–' || t === '—'); };
  function bulletOf(text) {
    const t = String(text).replace(/^\s+/, '');
    const c = t[0];
    if (c && BULLET_CHARS.includes(c) && /^.\s*\S/.test(t)) return { kind: 'ul', mark: c, rest: t.slice(1).replace(/^\s+/, '') };
    if (/^[-*–]\s+\S/.test(t)) return { kind: 'ul', mark: c, rest: t.slice(1).replace(/^\s+/, '') };
    let m = DEC_RE.exec(t); if (m) return { kind: 'ol', n: +m[1], mark: m[0].trim(), rest: t.slice(m[0].length) };
    m = NUM_RE.exec(t); if (m && t.length > m[0].length + 2) return { kind: 'lit', mark: m[0].trim(), rest: t.slice(m[0].length) };
    return null;
  }

  /* ---------- columns ---------- */
  /** Split rows into reading flows: full-width rows, and bands of two columns read left then right. */
  function flowsOf(rows, W) {
    const wideRows = rows.filter((r) => !r.rotated && r.segs && r.segs.length === 2 && r.segs[0].right - r.segs[0].x > W * 0.22 && r.segs[1].right - r.segs[1].x > W * 0.22);
    if (wideRows.length < 3) return [{ rows, left: null }];
    const gl = Math.max(...wideRows.map((r) => r.segs[0].right)), gr = Math.min(...wideRows.map((r) => r.segs[1].x));
    if (gr - gl < 6) return [{ rows, left: null }];
    const crosses = (row) => (row.segs ? row.segs.some((s) => s.x < gr - 2 && s.right > gl + 2) : row.x < gr - 2 && row.right > gl + 2);
    const out = []; let band = null, full = null;
    const endBand = () => {
      if (!band) return;
      const both = band.filter((r) => r.segs && r.segs.some((s) => s.right <= gl + 2) && r.segs.some((s) => s.x >= gr - 2)).length;
      if (band.length >= 4 && both >= 2) {
        // rows above the first row that has text on both sides belong to the full width (a title)
        const isBoth = (r) => r.segs && r.segs.some((s) => s.right <= gl + 2) && r.segs.some((s) => s.x >= gr - 2);
        const lead = band.splice(0, band.findIndex(isBoth));
        if (lead.length) { if (!full) { full = { rows: [] }; out.push(full); } full.rows.push(...lead); }
        const left = [], right = [];
        for (const r of band) {
          if (!r.segs) { (r.x + (r.right - r.x) / 2 < (gl + gr) / 2 ? left : right).push(r); continue; }
          const ls = r.segs.filter((s) => s.right <= gl + 2), rs = r.segs.filter((s) => s.x >= gr - 2);
          if (ls.length) left.push(Object.assign({}, r, { segs: ls, x: ls[0].x, right: ls[ls.length - 1].right }));
          if (rs.length) right.push(Object.assign({}, r, { segs: rs, x: rs[0].x, right: rs[rs.length - 1].right }));
        }
        out.push({ rows: left, column: 1 }, { rows: right, column: 2 });
      } else { if (!full) { full = { rows: [] }; out.push(full); } full.rows.push(...band); }
      band = null;
    };
    for (const r of rows) {
      if (r.rotated || crosses(r)) { endBand(); if (!full) { full = { rows: [] }; out.push(full); } full.rows.push(r); }
      else { if (!band) { band = []; full = null; } band.push(r); }
    }
    endBand();
    return out.filter((f) => f.rows.length);
  }

  /* ---------- tables from aligned columns ---------- */
  function alignedTables(rows) {
    const out = [];
    let i = 0;
    while (i < rows.length) {
      const r = rows[i];
      if (!r.segs || r.rotated || r.segs.length < 2) { out.push(r); i++; continue; }
      let j = i + 1;
      while (j < rows.length && rows[j].segs && !rows[j].rotated && rows[j].segs.length >= 2 && rows[j].top - rows[j - 1].bottom < rows[j - 1].size * 2.2) j++;
      const grp = rows.slice(i, j);
      const tab = grp.length >= 2 ? gutterTable(grp) : null;
      if (tab && (tab.cols >= 3 || grp.length >= 3)) { out.push({ table: tab, x: tab.x, right: tab.x + tab.w, y: tab.y, top: tab.y, bottom: tab.y + tab.h, size: r.size }); i = j; }
      else { out.push(r); i++; }
    }
    return out;
  }
  function gutterTable(grp) {
    const segs = grp.flatMap((r) => r.segs);
    const minX = Math.min(...segs.map((s) => s.x)), maxX = Math.max(...segs.map((s) => s.right));
    const size = median(grp.map((r) => r.size));
    // x ranges covered by text
    const iv = segs.map((s) => [s.x, s.right]).sort((a, b) => a[0] - b[0]);
    const cov = [];
    for (const [a, b] of iv) { if (cov.length && a <= cov[cov.length - 1][1] + size * 0.9) cov[cov.length - 1][1] = Math.max(cov[cov.length - 1][1], b); else cov.push([a, b]); }
    if (cov.length < 2) return null;
    // every row should use at least two columns, and most columns should be used by most rows
    const colOf = (s) => cov.findIndex(([a, b]) => s.x >= a - 0.5 && s.right <= b + 0.5);
    let used = 0;
    for (const r of grp) { const cs = new Set(r.segs.map(colOf)); if (cs.size < 2) return null; used += cs.size; }
    if (used < grp.length * cov.length * 0.6) return null;
    const xs = [minX - 3];
    for (let k = 1; k < cov.length; k++) xs.push((cov[k - 1][1] + cov[k][0]) / 2);
    xs.push(maxX + 3);
    const ys = [grp[0].top - 2];
    for (let k = 1; k < grp.length; k++) ys.push((grp[k - 1].bottom + grp[k].top) / 2);
    ys.push(grp[grp.length - 1].bottom + 2);
    const cells = grp.map((r) => { const row = cov.map(() => []); for (const s of r.segs) row[Math.max(0, colOf(s))].push(...s.runs); return row; });
    return { x: xs[0], y: ys[0], w: xs[xs.length - 1] - xs[0], h: ys[ys.length - 1] - ys[0], xs, ys, cols: cov.length, rowsN: grp.length, ruled: false, runCells: cells };
  }

  /* ---------- paragraphs ---------- */
  /** Turn rows of one flow into blocks: paragraphs, headings, list items, tables and pictures. */
  function blocksOfFlow(rows, bounds, stats, inCell) {
    const blocks = [];
    let cur = null;
    const lw = bounds.right - bounds.left;
    const endPara = () => { if (cur) blocks.push(finishPara(cur, bounds, stats, inCell)); cur = null; };
    rows.forEach((r, idx) => {
      if (r.hr) { endPara(); blocks.push({ type: 'hr', hr: r.hr, top: r.top, bottom: r.bottom, x: r.x, right: r.right }); return; }
      if (r.img || r.table) { endPara(); blocks.push(r.img ? { type: 'img', img: r.img, top: r.top, bottom: r.bottom, x: r.x, right: r.right } : { type: 'table', table: r.table, top: r.top, bottom: r.bottom, x: r.x, right: r.right }); return; }
      const line = lineOf(r);
      if (!cur) { cur = newPara(line); return; }
      const prev = cur.lines[cur.lines.length - 1];
      const gap = line.y - prev.y;
      const pitch = cur.lines.length > 1 ? median(cur.lines.slice(1).map((l, k) => l.y - cur.lines[k].y)) : prev.size * 1.25;
      const sizeChange = Math.abs(line.size - prev.size) > Math.max(0.6, prev.size * 0.08);
      const styleChange = line.allBold !== prev.allBold && (line.allBold || prev.allBold) && (cur.lines.length === 1 || line.allBold);
      const listStart = !!bulletOf(line.text) || isBulletText((line.runs[0] || {}).text || '');
      let shortPrev = prev.right < bounds.right - Math.max(prev.size * 4, lw * 0.14) && !cur.centered;
      // text set in a narrower box than the page: a line that ends early still runs on when the next
      // line's first word would not have fitted after it (the usual word-wrap test, against the box's edge)
      if (shortPrev && Math.abs(line.x - prev.x) < prev.size * 0.6 && !sizeChange && !/\t/.test(line.text + prev.text)) {
        // the box's right edge: the widest of this paragraph's lines and of the next few lines that line up with it
        const ahead = [];
        for (let k = idx + 1, lastY = line.y; k < rows.length && ahead.length < 4; k++) {
          const nr = rows[k];
          if (nr.hr || nr.img || nr.table) break;
          const nl = lineOf(nr);
          if (Math.abs(nl.x - line.x) > prev.size * 0.6 || nl.y - lastY > Math.max(pitch * 1.4, prev.size * 1.75) || Math.abs(nl.size - line.size) > Math.max(0.6, line.size * 0.08)) break;
          ahead.push(nl); lastY = nl.y;
        }
        const localRight = Math.max(prev.right, line.right, ...cur.lines.map((l) => l.right), ...ahead.map((l) => l.right));
        const words = prev.text.trim().split(/\s+/).length;
        const firstWord = (line.text.trim().split(/\s+/)[0] || '');
        const per = (line.right - line.x) / Math.max(1, line.text.length);
        const wouldFit = prev.right + per * (firstWord.length + 1) < localRight - per * 0.5;
        // lines that are each a whole sentence of the same length are a list of lines, not one wrapped paragraph
        const sentenceLines = /[.!?]$/.test(prev.text.trim()) && /[.!?]$/.test(line.text.trim()) && Math.abs(line.right - prev.right) < per * 2.5;
        if (!wouldFit && !sentenceLines && !/:$/.test(prev.text.trim()) && (prev.right - prev.x > lw * 0.3 || words >= 6)) shortPrev = false;
      }
      const bigGap = gap > Math.max(pitch * 1.4, prev.size * 1.75) || gap <= 0;
      const indentNew = cur.lines.length >= 1 && line.x > prev.x + prev.size * 1.2 && !(cur.list && Math.abs(line.x - cur.textX) < prev.size * 0.8) && !centeredLine(line, bounds) ;
      const bothCentered = cur.centered && centeredLine(line, bounds) && !bigGap && !sizeChange && !styleChange;
      if (bothCentered) { cur.lines.push(line); cur.breaks = true; return; }
      if (bigGap || sizeChange || styleChange || listStart || shortPrev || indentNew || (cur.list && line.x < cur.textX - prev.size * 0.8)) { endPara(); cur = newPara(line); return; }
      cur.lines.push(line);
    });
    endPara();
    function newPara(line) {
      const p = { lines: [line], list: null, centered: centeredLine(line, bounds) && !bulletOf(line.text) };
      const b = bulletOf(line.text);
      if (b) {
        p.list = b;
        // where the text after the mark starts, for the next lines of the item
        const first = line.runs[0];
        p.textX = isBulletText(first.text) && line.runs[1] ? line.runs[1].x : line.x + (b.mark.length + 1) * line.size * 0.5;
        p.markX = line.x;
      }
      return p;
    }
    return blocks;
  }
  function lineOf(row) {
    const runs = [];
    row.segs.forEach((s, k) => {
      s.runs.forEach((r, j) => { const c = Object.assign({}, r); if (k > 0 && j === 0) { c.tab = true; c.space = false; } runs.push(c); });
    });
    const text = row.segs.map((s) => s.text).join('\t');
    const chars = runs.reduce((n, r) => n + r.text.replace(/\s/g, '').length, 0);
    const boldChars = runs.reduce((n, r) => n + (r.b ? r.text.replace(/\s/g, '').length : 0), 0);
    return { runs, text, x: row.x, right: row.right, y: row.y, size: row.size, top: row.top, bottom: row.bottom, allBold: chars > 0 && boldChars >= chars * 0.9, font: heaviest(runs.filter((r) => !isBulletText(r.text) && !/^[\uf000-\uf0ff]$/.test(r.text.trim())).map((r) => [r.font, r.text.length])) || heaviest(runs.map((r) => [r.font, r.text.length])) };
  }
  function centeredLine(line, bounds) {
    const w = bounds.right - bounds.left, c = (line.x + line.right) / 2, mid = (bounds.left + bounds.right) / 2;
    return Math.abs(c - mid) < Math.max(4, w * 0.03) && line.x - bounds.left > w * 0.08 && line.right - line.x < w * 0.85;
  }
  function finishPara(p, bounds, stats, inCell) {
    const L = p.lines, first = L[0], last = L[L.length - 1];
    const w = bounds.right - bounds.left;
    const size = heaviest(L.map((l) => [l.size, l.text.length]), (v) => Math.round(v * 2));
    const font = heaviest(L.map((l) => [l.font, l.text.length]));
    const pitch = L.length > 1 ? median(L.slice(1).map((l, k) => l.y - L[k].y)) : 0;
    const restX = L.length > 1 ? Math.min(...L.slice(1).map((l) => l.x)) : first.x;
    const maxRight = Math.max(...L.map((l) => l.right));
    let align = 'left';
    if (p.centered || (L.every((l) => centeredLine(l, bounds)) && !p.list)) align = 'center';
    else if (L.every((l) => Math.abs(l.right - bounds.right) < 3) && first.x - bounds.left > w * 0.25) align = 'right';
    else if (L.length >= 3 && L.slice(0, -1).filter((l) => Math.abs(l.right - maxRight) < 2.5).length >= (L.length - 1) * 0.8 && L.slice(0, -1).every((l) => / /.test(l.text)) && last.right < maxRight - size) align = 'justify';
    else if (L.length === 2 && Math.abs(first.right - maxRight) < 1.5 && last.right < maxRight - size * 3 && / .* .* /.test(first.text)) align = 'justify';
    const block = {
      type: 'p', lines: L, size, font, pitch, align, top: first.top, bottom: last.bottom, firstY: first.y, lastY: last.y,
      x: Math.min(first.x, restX), firstX: first.x, restX, right: maxRight, breaks: !!p.breaks,
      allBold: L.every((l) => l.allBold), chars: L.reduce((n, l) => n + l.text.length, 0), inCell,
    };
    if (p.list) { block.list = p.list; block.markX = p.markX; block.textX = p.textX; }
    return block;
  }

  /* ------------------------------------------------------------------ *
   * The whole document
   * ------------------------------------------------------------------ */
  function bodyOf(pages) {
    const sizes = [];
    pages.forEach((pg) => pg.rows.forEach((r) => { if (r.segs) r.segs.forEach((sg) => sizes.push([Math.round(sg.size * 2) / 2, sg.text.length])); }));
    return heaviest(sizes) || 11;
  }
  /** Lines that repeat at the top or bottom of most pages (headers, footers, page numbers). */
  function repeatedEdges(pages) {
    if (pages.length < 2) return () => false;
    const exactOf = (t) => t.toLowerCase().replace(/\s+/g, ' ').trim();
    const keyOf = (t) => exactOf(t).replace(/\d+/g, '#');
    const body = bodyOf(pages);
    const small = (r) => r.segs && r.size <= body * 1.2;
    const textOf = (r) => r.segs.map((s) => s.text).join(' ');
    // only the outermost two lines at each end, and only while they sit in the top or bottom tenth
    const cand = new Map();
    pages.forEach((pg) => {
      const rows = pg.rows.filter((r) => !r.hr).sort((a, b) => a.top - b.top);
      const gaps = [];
      for (let i = 1; i < rows.length; i++) { const g = rows[i].top - rows[i - 1].bottom; if (g > 0) gaps.push(g); }
      const usual = Math.min(median(gaps) || body * 0.4, body * 0.6);
      const mark = (list, side) => {
        for (let i = 0; i < Math.min(2, list.length); i++) {
          const r = list[i];
          if (r.img || r.table || !small(r)) break;
          if (side === 't' ? r.top >= pg.height * 0.1 : r.bottom <= pg.height * 0.9) break;
          const next = list[i + 1];
          const gap = next ? (side === 't' ? next.top - r.bottom : r.top - next.bottom) : 0;
          cand.set(r, { side, apart: gap > Math.max(usual * 1.5, body * 0.8), near: gap > Math.max(usual * 1.25, body * 0.5) });
        }
      };
      mark(rows, 't'); mark(rows.slice().reverse(), 'b');
    });
    const exact = new Map(), loose = new Map();
    const bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);
    const numsOf = (t) => (t.match(/\d+/g) || []);
    pages.forEach((pg, pi) => {
      const seenE = new Set(), seenL = new Set();
      pg.rows.forEach((r) => {
        const c = cand.get(r); if (!c) return;
        const t = textOf(r), ke = exactOf(t) + '|' + c.side, kl = keyOf(t) + '|' + c.side;
        if (c.near && !seenE.has(ke)) { seenE.add(ke); bump(exact, ke); }
        if (c.apart && !seenL.has(kl)) { seenL.add(kl); if (!loose.has(kl)) loose.set(kl, []); loose.get(kl).push({ pi, r, nums: numsOf(t) }); }
      });
    });
    const need = Math.max(2, Math.ceil(pages.length * 0.4));
    // a line whose numbers change from page to page counts only when the changing number is the page number
    // ("Page 3 of 9", "Chapter 2 · 14"), short, and written plainly so Word's page field can stand in for it
    const pageNo = new Map();
    for (const list of loose.values()) {
      if (list.length < need) continue;
      const words = textOf(list[0].r).split(/\s+/).filter(Boolean).length;
      if (words > 8 || list.some((e) => e.nums.length !== list[0].nums.length)) continue;
      let ok = true, at = -1;
      for (let j = 0; j < list[0].nums.length && ok; j++) {
        const vals = list.map((e) => e.nums[j]);
        if (vals.every((v) => v === vals[0])) continue;
        const off = +vals[0] - list[0].pi;
        if (at >= 0 || vals.some((v, k) => /^0\d/.test(v) || +v - list[k].pi !== off)) ok = false;
        else at = j;
      }
      if (!ok) continue;
      for (const e of list) pageNo.set(e.r, at >= 0 ? +e.nums[at] : null);
    }
    const plainNo = /^(page\s*)?[-–(]?\s*(\d+)\s*[-–)]?(\s*(of|\/)\s*\d+)?$/i;
    return (row) => {
      const c = cand.get(row); if (!c) return false;
      const t = textOf(row);
      const m = plainNo.exec(t.trim());
      if (m) { row.pageNo = +m[2]; return true; }
      if (c.near && (exact.get(exactOf(t) + '|' + c.side) || 0) >= need) return true;
      if (pageNo.has(row)) { const n = pageNo.get(row); if (n != null) row.pageNo = n; return true; }
      return false;
    };
  }

  /**
   * pms: page models from readPage (in order). o: { keepEdges, pictures, tables }
   * Returns { pages: [{ width, height, margins, blocks, scan, background }], stats }
   */
  function layoutDoc(pms, o) {
    o = Object.assign({ keepEdges: false, pictures: true, tables: true }, o || {});
    const pages = pms.map((pm) => {
      const { runs, rules } = makeRuns(pm, o);
      const textChars = runs.reduce((n, r) => n + r.text.replace(/\s/g, '').length, 0);
      const ocr = runs.length > 0 && runs.every((r) => r.ocr);
      // pictures: big ones behind visible text are backgrounds
      const imgs = [], backgrounds = [];
      for (const im of pm.images) {
        if (im.w < 4 || im.h < 4 || im.x > pm.width || im.y > pm.height || im.x + im.w < 0 || im.y + im.h < 0) continue;
        const big = im.w * im.h > pm.width * pm.height * 0.45;
        if (big && textChars > 20) { if (!ocr) backgrounds.push(im); continue; }
        imgs.push(im);
      }
      const scan = textChars < 3 && pm.images.some((im) => im.w * im.h > pm.width * pm.height * 0.3);
      // charts and drawings made of lines and shapes: kept as pictures, with the labels inside them
      let free = runs, rules2 = rules;
      const drawings = o.pictures && !scan ? drawingsOf(pm, runs, rules) : [];
      for (const d of drawings) {
        const inD = (x, y) => x >= d.x - 1 && x <= d.x + d.w + 1 && y >= d.y - 1 && y <= d.y + d.h + 1;
        free = free.filter((r) => !inD(r.x + r.w / 2, r.y - r.size * 0.3));
        rules2 = rules2.filter((ru) => !(ru.o === 'h' ? inD(ru.x1, ru.y) && inD(ru.x2, ru.y) : inD(ru.x, ru.y1) && inD(ru.x, ru.y2)));
        imgs.push(Object.assign({ drawing: true }, d));
      }
      // tables drawn with lines
      const grids = o.tables ? findGrids(rules2, pm.width, pm.height) : [];
      const tableRows = [];
      for (const g of grids) {
        const inside = (r) => { const cx = r.x + Math.min(r.w, 2) / 2 + (r.w > 4 ? r.w / 2 - 1 : 0), cy = r.y - r.size * 0.3; return cx > g.x && cx < g.x + g.w && cy > g.y && cy < g.y + g.h; };
        const mine = free.filter(inside);
        if (!mine.length && (g.xs.length - 1) * (g.ys.length - 1) < 2) continue;
        free = free.filter((r) => !inside(r));
        g.runCells = g.ys.slice(1).map(() => g.xs.slice(1).map(() => []));
        for (const r of mine) {
          const cx = r.x + Math.min(r.w, 6) / 2, cy = r.y - r.size * 0.3;
          let ri = g.ys.findIndex((y, k) => k > 0 && cy < y) - 1, ci = g.xs.findIndex((x, k) => k > 0 && cx < x) - 1;
          ri = clamp(ri < 0 ? g.ys.length - 2 : ri, 0, g.ys.length - 2); ci = clamp(ci < 0 ? g.xs.length - 2 : ci, 0, g.xs.length - 2);
          g.runCells[ri][ci].push(r);
        }
        // cell shading from filled boxes
        g.shade = g.ys.slice(1).map((y2, ri) => g.xs.slice(1).map((x2, ci) => {
          const x1 = g.xs[ci], y1 = g.ys[ri], area = (x2 - x1) * (y2 - y1);
          const f = pm.fills.find((q) => !isWhite(q.color) && !q.used && Math.min(x2, q.x + q.w) - Math.max(x1, q.x) > 0 && (Math.min(x2, q.x + q.w) - Math.max(x1, q.x)) * (Math.min(y2, q.y + q.h) - Math.max(y1, q.y)) > area * 0.6);
          return f ? f.color : null;
        }));
        g.cols = g.xs.length - 1; g.rowsN = g.ys.length - 1;
        tableRows.push({ table: g, x: g.x, right: g.x + g.w, y: g.y, top: g.y, bottom: g.y + g.h, size: 10 });
      }
      let rows = rowsOf(free);
      if (o.pictures) for (const im of imgs) rows.push({ img: im, x: im.x, right: im.x + im.w, y: im.y, top: im.y, bottom: im.y + im.h, size: 10 });
      rows.push(...tableRows);
      // long lines on their own: rules between parts of the text
      const inGrid = (x, y) => grids.some((g) => x >= g.x - 3 && x <= g.x + g.w + 3 && y >= g.y - 3 && y <= g.y + g.h + 3);
      for (const ru of mergeRules(rules2.filter((q) => q.o === 'h'), true)) {
        if (ru.x2 - ru.x1 < 60 || ru.t > 6 || inGrid((ru.x1 + ru.x2) / 2, ru.y) || isWhite(ru.color)) continue;
        rows.push({ hr: ru, x: ru.x1, right: ru.x2, y: ru.y, top: ru.y - ru.t / 2, bottom: ru.y + ru.t / 2, size: 1 });
      }
      rows.sort((a, b) => a.top - b.top || a.x - b.x);
      return { pm, width: pm.width, height: pm.height, rows, backgrounds: o.pictures ? backgrounds : [], scan, ocr, textChars };
    });

    // headers, footers and page numbers
    const isEdge = o.keepEdges ? () => false : repeatedEdges(pages);
    let dropped = 0;
    pages.forEach((pg) => { const before = pg.rows.length; pg.edges = pg.rows.filter((r) => isEdge(r, pg)); pg.rows = pg.rows.filter((r) => !isEdge(r, pg)); dropped += before - pg.rows.length; });

    // document numbers: body text size, line spacing
    const sizes = [];
    pages.forEach((pg) => pg.rows.forEach((r) => { if (r.segs) r.segs.forEach((s) => sizes.push([Math.round(s.size * 2) / 2, s.text.length])); }));
    const body = heaviest(sizes) || 11;
    const stats = { body, dropped };

    // margins: where the text sits, over all pages of the same size, so text wraps the same way on every page
    const pct = (arr, q) => { const v = arr.slice().sort((x, y) => x - y); return v.length ? v[Math.min(v.length - 1, Math.max(0, Math.round(q * (v.length - 1))))] : 0; };
    const groups = [];
    pages.forEach((pg) => {
      const g = groups[groups.length - 1];
      if (g && Math.abs(g.width - pg.width) < 2 && Math.abs(g.height - pg.height) < 2) { g.pages.push(pg); pg.sameSize = true; }
      else groups.push({ width: pg.width, height: pg.height, pages: [pg] });
    });
    for (const g of groups) {
      const rs = g.pages.filter((pg) => !pg.scan).flatMap((pg) => pg.rows.filter((r) => !r.rotated));
      let m = { top: 72, bottom: 72, left: 72, right: 72 };
      if (rs.length) {
        // headers and footers count for the sides: they line up with the text block
        const rx = rs.concat(g.pages.flatMap((pg) => (pg.edges || []).filter((r) => r.segs)));
        const left = Math.min(...rx.map((r) => r.x)), right = pct(rx.map((r) => r.right), 0.97), maxR = Math.max(...rx.map((r) => r.right));
        const top = Math.min(...rs.map((r) => r.top));
        // the bottom margin comes from pages that are full; a short last page says nothing about it
        const ends = g.pages.filter((pg) => !pg.scan && pg.rows.length).map((pg) => Math.max(...pg.rows.filter((r) => !r.rotated).map((r) => r.bottom).concat([0])));
        const full = ends.filter((e) => e > g.height * 0.8);
        const bottom = full.length ? Math.max(...full) : g.height - Math.max(36, Math.min(72, top));
        m = {
          left: clamp(left - 1, 14, g.width * 0.35), right: clamp(g.width - Math.max(right, maxR - 6) - 1, 14, g.width * 0.35),
          top: clamp(top - 2, 14, g.height * 0.3), bottom: clamp(g.height - bottom - 4, 14, g.height * 0.3),
        };
      }
      g.pages.forEach((pg) => { pg.margins = m; });
    }

    // blocks per page
    const ratios = [];
    pages.forEach((pg) => {
      const bounds = { left: pg.margins.left, right: pg.width - pg.margins.right };
      const flows = flowsOf(pg.rows, pg.width);
      pg.blocks = [];
      for (const f of flows) {
        let fb = bounds;
        if (f.column) {
          const xs = f.rows.map((r) => r.x), rights = f.rows.map((r) => r.right);
          fb = { left: Math.min(...xs), right: Math.max(...rights) };
        }
        const rows2 = o.tables ? alignedTables(f.rows) : f.rows;
        const blocks = blocksOfFlow(rows2, fb, stats, false);
        blocks.forEach((b) => { b.bounds = fb; b.column = f.column || 0; });
        pg.blocks.push(...blocks);
      }
      pg.blocks.forEach((b) => { if (b.type === 'p' && b.lines.length > 1 && b.pitch > 0) ratios.push(b.pitch / b.size / lineFactor(b.font)); });
      // table cells: their own small flows
      pg.blocks.forEach((b) => { if (b.type === 'table') cellBlocks(b.table, stats); });
    });
    stats.lineRatio = clamp(median(ratios) || 1.0, 0.85, 2.2);
    classify(pages, stats);
    return { pages, stats };
  }

  function cellBlocks(t, stats) {
    t.cellBlocks = t.runCells.map((row, ri) => row.map((runs, ci) => {
      if (!runs.length) return [];
      const rows = rowsOf(runs);
      const x1 = t.xs[ci], x2 = t.xs[Math.min(t.xs.length - 1, ci + 1)];
      // a cell's bounds are its walls, less a little padding
      const bounds = { left: Math.min(x1 + 2, ...rows.map((r) => r.x)), right: Math.max(x2 - 2, ...rows.map((r) => r.right)) };
      return blocksOfFlow(rows, bounds, stats, true);
    }));
  }

  /** Headings and lists across the whole document. */
  function classify(pages, stats) {
    const body = stats.body;
    const all = pages.flatMap((pg) => pg.blocks.filter((b) => b.type === 'p'));
    // heading sizes: clearly bigger than the body text, short
    const big = all.filter((b) => b.size >= body * 1.12 && b.lines.length <= 3 && b.chars < 220 && !b.list);
    const levels = cluster(big.map((b) => b.size), 0.6).sort((a, b) => b - a).slice(0, 3);
    for (const b of all) {
      if (b.list) continue;
      if (b.size >= body * 1.12 && b.lines.length <= 3 && b.chars < 220) {
        const lv = levels.findIndex((s) => Math.abs(s - b.size) <= 0.7);
        b.level = (lv < 0 ? levels.length : lv) + 1;
      } else if (b.allBold && b.lines.length === 1 && b.chars < 90 && Math.abs(b.size - body) < 0.6 && !/[.:;,]$/.test(b.lines[0].text.trim()) && b.align !== 'center') {
        b.level = Math.min(4, levels.length + 1);
      }
      if (b.level) b.level = clamp(b.level, 1, 4);
    }
    // numbered lists only become Word lists when they count 1, 2, 3 ... ; otherwise the numbers stay as text
    pages.forEach((pg) => {
      let run = [];
      const close = () => {
        if (run.length) {
          const ok = run.every((b, k) => b.list.n === k + 1);
          run.forEach((b) => { if (!ok) b.list = Object.assign({}, b.list, { kind: 'lit' }); });
        }
        run = [];
      };
      pg.blocks.forEach((b) => {
        if (b.type === 'p' && b.list && b.list.kind === 'ol' && (!run.length || Math.abs(b.markX - run[0].markX) < 4)) run.push(b);
        else if (b.type === 'p' && b.list && b.list.kind === 'ol') { close(); run.push(b); }
        else if (!(b.type === 'p' && b.list)) close();
      });
      close();
    });
  }

  PW.pdfLayout = { readPage, layoutDoc, getObj, fontInfo, bulletOf, lineFactor, rowsOf, findGrids, flowsOf, median, nearBlack, isWhite };
})(window.PW);
