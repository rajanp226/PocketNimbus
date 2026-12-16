/* PDF to Word: turns a PDF into an editable Word .docx file.
 * Keeps headings, fonts, sizes, colours, bold, italic, underline, links, lists, tables (with merged cells,
 * borders and shading), pictures, charts and drawings (as pictures), two-column pages, page sizes and
 * margins, and headers and footers (with live page numbers). Scanned pages have no letters to read, so they
 * come in as pictures of the page. An "Exact look" mode puts every page in as a picture instead.
 * Uses pdf.js for reading (tools/_pdf-layout.js does the page analysis) and writes the .docx itself.
 * Everything runs on the device. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_pdf-kit.js', LAYOUT = 'tools/_pdf-layout.js';
  const h = PW.h;

  /* ------------------------------------------------------------------ *
   * Units and text
   * ------------------------------------------------------------------ */
  const tw = (pt) => Math.round(pt * 20);           // twentieths of a point
  const emu = (pt) => Math.round(pt * 12700);       // English metric units
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // symbol fonts put bullets and arrows in the private use area
  const PUA = { '': '•', '': '▪', '': '➢', '': '✓', '': '■', '': '❖', '': '□', '': '→', '': '⇨', '': '®', '': '©', '': '➔', '': '➤' };
  const clean = (s) => String(s).replace(/[-]/g, (c) => PUA[c] || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿­]/g, '');
  const hex6 = (c) => (c ? String(c).replace('#', '').toUpperCase().slice(0, 6) : null);
  const median = (a) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
  const isMarkText = (t) => { t = String(t).trim(); return t.length === 1 && /[•●○◦▪▫■□‣⁃∙·➢✓✔►▸▶→➔❖♦◆★☆\-*o–—-]/.test(t); };
  const URL_RE = /\b(https?:\/\/[^\s<>"'()]+[^\s<>"'().,;:!?]|www\.[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s<>"'()]*[^\s<>"'().,;:!?])?|[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})/gi;

  /* ------------------------------------------------------------------ *
   * The document model: pages of paragraphs, tables and pictures
   * ------------------------------------------------------------------ */
  /**
   * lay: PW.pdfLayout.layoutDoc(...) result. o: { mode: 'edit'|'exact', pageBreaks, edges: 'word'|'text'|'drop', pictures }
   * Returns { pages: [...], assets: [{ key, pi, x, y, w, h, full, drawing }], header, footer, scans: [page numbers], stats }
   */
  function buildModel(lay, o, pageNums) {
    o = Object.assign({ mode: 'edit', pageBreaks: true, edges: 'word', pictures: true }, o || {});
    const L = PW.pdfLayout, stats = lay.stats;
    const assets = [], scans = [];
    let nextKey = 1;
    const asset = (pi, box, extra) => { const a = Object.assign({ key: 'img' + nextKey++, pi, x: box.x, y: box.y, w: box.w, h: box.h }, extra || {}); assets.push(a); return a.key; };
    const pages = lay.pages.map((pg, pi) => {
      const W = pg.width, H = pg.height;
      const page = { w: W, h: H, num: pageNums ? pageNums[pi] : pi + 1, items: [], anchors: [] };
      if (o.mode === 'exact' || pg.scan) {
        if (pg.scan && o.mode !== 'exact') scans.push(page.num);
        page.margins = { top: 36, bottom: 36, left: 36, right: 36 };
        page.anchors.push({ key: asset(pi, { x: 0, y: 0, w: W, h: H }, { full: true }), x: 0, y: 0, w: W, h: H, behind: true });
        page.full = true;
        return page;
      }
      const m = pg.margins;
      page.margins = { top: m.top, bottom: m.bottom, left: m.left, right: m.right };
      const left = m.left, right = W - m.right, cw = right - left;
      for (const bg of pg.backgrounds) page.anchors.push({ key: asset(pi, bg), x: bg.x, y: bg.y, w: bg.w, h: bg.h, behind: true });

      // pictures with text beside them float, so the text wraps around them
      const textBlocks = pg.blocks.filter((b) => b.type === 'p');
      const side = new Set();
      pg.blocks.forEach((b) => {
        if (b.type !== 'img') return;
        const im = b.img;
        const beside = textBlocks.filter((t) => t.column === b.column && t.top < im.y + im.h - 4 && t.bottom > im.y + 4 && (t.x >= im.x + im.w - 2 || t.right <= im.x + 2));
        if (beside.length && im.w < cw * 0.7) { side.add(b); b.beside = beside; }
      });
      const floats = [];
      for (const b of side) {
        const im = b.img;
        const fl = { key: asset(pi, im, { drawing: !!im.drawing }), x: im.x, y: im.y, w: Math.min(im.w, cw), h: im.h * (Math.min(im.w, cw) / im.w), wrap: true, left: b.beside.some((t) => t.x >= im.x + im.w - 2) };
        floats.push(fl); page.anchors.push(fl);
        b.beside.forEach((t) => { t.floatBeside = fl; });
      }

      // reading order: full-width flows and two-column bands
      const ctx = { pi, page, left, right, top: m.top, prevY: null, prevSize: 0, stats, o, asset, self: paraOf, fills: pg.pm.fills };
      let k = 0;
      const blocks = pg.blocks;
      while (k < blocks.length) {
        const b = blocks[k];
        if (b.column === 1) {
          const band = [];
          while (k < blocks.length && blocks[k].column) band.push(blocks[k++]);
          const c1 = band.filter((x) => x.column === 1), c2 = band.filter((x) => x.column === 2);
          const b1 = c1[0].bounds, b2 = c2.length ? c2[0].bounds : null;
          if (!b2) { c1.forEach((x) => emitBlock(x, ctx)); continue; }
          const w1 = clamp(b1.right - left + 2, 36, cw - 60), space = clamp(b2.left - (left + w1), 6, cw), w2 = clamp(right - (left + w1 + space), 36, cw);
          page.items.push({ t: 'sect', cols: null });
          const startY = ctx.prevY, startSize = ctx.prevSize;
          ctx.right = left + w1;
          c1.forEach((x) => emitBlock(x, ctx));
          ctx.prevY = startY; ctx.prevSize = startSize;
          const base = ctx.left; ctx.left = left + w1 + space; ctx.right = right;
          const first = page.items.length;
          c2.forEach((x) => emitBlock(x, ctx));
          const fp = page.items.slice(first).find((it) => it.t === 'p' || it.t === 'img');
          if (fp) fp.colBreak = true; else page.items.push({ t: 'p', runs: [], colBreak: true, pp: {} });
          ctx.left = base;
          ctx.prevY = Math.max(...band.map((x) => x.lastY || x.bottom || 0));
          page.items.push({ t: 'sect', cols: [w1, space, w2] });
          continue;
        }
        emitBlock(b, ctx); k++;
      }
      page.floats = floats;
      return page;
    });

    // headers and footers from the lines that repeat on the pages
    let header = null, footer = null, titlePg = false, pageStart = 1;
    if (o.mode !== 'exact' && o.edges === 'word') {
      const withEdges = lay.pages.map((pg, pi) => ({ pg, pi })).filter(({ pg }) => pg.edges && pg.edges.length);
      if (withEdges.length) {
        const pick = withEdges.find(({ pi }) => pi > 0) || withEdges[0];
        const pg = pick.pg, num = pages[pick.pi].num;
        // the number printed on the page; Word counts its own pages from there
        const printed = pg.edges.map((r) => r.pageNo).find((n) => n != null);
        if (printed != null) pageStart = printed - pick.pi;
        const shown = printed != null ? printed : num;
        // "of N" stays a field only when the whole document is converted
        const total = o.docPages && lay.pages.length === o.docPages && (printed == null || printed - pick.pi === 1) ? o.docPages : -1;
        const tops = pg.edges.filter((r) => r.top < pg.height / 2), bottoms = pg.edges.filter((r) => r.top >= pg.height / 2);
        const m = pages[pick.pi].margins;
        const mk = (rows) => rows.length ? { paras: rows.map((r) => edgePara(r, pg, m, r.pageNo != null ? r.pageNo : shown, total)), top: Math.min(...rows.map((r) => r.top)), bottom: Math.max(...rows.map((r) => r.bottom)) } : null;
        header = mk(tops); footer = mk(bottoms);
        const p0 = lay.pages[0];
        titlePg = lay.pages.length > 2 && !(p0.edges && p0.edges.length) && withEdges.length >= 2;
      }
    }
    // the font most of the text is in becomes the document's own
    const fontW = new Map();
    lay.pages.forEach((pg) => (pg.blocks || []).forEach((bk) => { if (bk.type === 'p' && bk.font) fontW.set(bk.font, (fontW.get(bk.font) || 0) + bk.chars); }));
    const font = [...fontW.entries()].sort((x, y) => y[1] - x[1]).map((e) => e[0])[0] || 'Calibri';
    return { pages, assets, header, footer, titlePg, pageStart, scans, stats, font, mode: o.mode, pageBreaks: o.pageBreaks };

    /* ---- blocks ---- */
    function emitBlock(b, ctx) {
      if (b.type === 'p') { ctx.page.items.push(paraOf(b, ctx)); ctx.prevY = b.lastY; ctx.prevSize = b.size; return; }
      if (b.type === 'img') {
        if (b.beside) return;
        const im = b.img, cw = ctx.right - ctx.left;
        const w = Math.min(im.w, cw), hh = im.h * (w / im.w);
        const gapTop = ctx.prevY == null ? im.y - ctx.top : im.y - (ctx.prevY + ctx.prevSize * 0.3);
        const centred = Math.abs((im.x + im.w / 2) - (ctx.left + ctx.right) / 2) < cw * 0.04 && im.x - ctx.left > 6;
        ctx.page.items.push({ t: 'img', key: ctx.asset(ctx.pi, im, { drawing: !!im.drawing }), w, h: hh, align: centred ? 'center' : 'left', indLeft: centred ? 0 : clamp(im.x - ctx.left, 0, cw - w), before: clamp(gapTop, 0, 400) });
        ctx.prevY = im.y + im.h; ctx.prevSize = 0;
        return;
      }
      if (b.type === 'hr') {
        const ru = b.hr, items = ctx.page.items, prev = items[items.length - 1];
        const line = { sz: clamp(Math.round(ru.t * 8), 2, 48), color: hex6(ru.color) || '000000' };
        if (prev && prev.t === 'p' && ctx.prevY != null && ru.y - ctx.prevY < Math.max(16, ctx.prevSize * 1.2) && !prev.pp.bottomLine) {
          prev.pp.bottomLine = Object.assign(line, { space: clamp(ru.y - ctx.prevY - ctx.prevSize * 0.25, 0, 30) });
        } else {
          const gapTop = ctx.prevY == null ? ru.y - ctx.top : ru.y - (ctx.prevY + ctx.prevSize * 0.3);
          items.push({ t: 'p', runs: [], pp: { before: 0, exact: clamp(gapTop, 1, 400), bottomLine: Object.assign(line, { space: 0 }), left: Math.max(0, ru.x1 - ctx.left), rightInd: Math.max(0, ctx.right - ru.x2) } });
        }
        ctx.prevY = ru.y + 2; ctx.prevSize = 0;
        return;
      }
      if (b.type === 'table') {
        const t = b.table;
        const gapTop = ctx.prevY == null ? t.y - ctx.top : t.y - (ctx.prevY + ctx.prevSize * 0.3);
        if (gapTop > 4) ctx.page.items.push({ t: 'p', runs: [], pp: { before: 0, line: 240, exact: clamp(gapTop, 1, 300), size: 1 } });
        ctx.page.items.push(tableOf(t, ctx));
        ctx.prevY = t.y + t.h; ctx.prevSize = 0;
      }
    }

    function paraOf(b, ctx) {
      const lf = L.lineFactor(b.font);
      let mult = b.lines.length > 1 && b.pitch > 0 ? b.pitch / (b.size * lf) : stats.lineRatio;
      mult = clamp(mult, 0.75, 3);
      const lineH = b.size * lf * mult;
      let before;
      if (ctx.prevY == null) before = b.top - ctx.top;
      else before = (b.firstY - ctx.prevY) - lineH * 0.8 - ctx.prevSize * lf * 0.2;
      const pp = { size: b.size, font: b.font, line: Math.round(mult * 240), before: clamp(before, 0, 500), align: b.align };
      const base = ctx.left;
      let shift = 0;
      if (b.floatBeside) { const f = b.floatBeside; shift = f.left ? (f.x + f.w + 9) - base : 0; }
      const ind = (x) => Math.max(0, x - base - shift);
      if (b.list) {
        pp.list = b.list.kind;
        pp.left = ind(b.textX); pp.hanging = Math.max(0, b.textX - b.markX);
        pp.markX = b.markX; pp.n = b.list.n;
      } else if (b.align === 'center' || b.align === 'right') {
        pp.left = 0;
        if (b.align === 'center') {
          // a centred line inside a narrower box keeps its own centre
          const c = (b.x + b.right) / 2, mid = (ctx.left + ctx.right) / 2;
          if (Math.abs(c - mid) > 6) { if (c > mid) pp.left = 2 * (c - mid); else pp.rightInd = 2 * (mid - c); }
        }
      } else {
        pp.left = ind(b.restX);
        const first = b.firstX - b.restX;
        if (first > 2) pp.firstLine = first; else if (first < -2) pp.hanging = -first;
        if (b.lines.length >= 3 && b.right < ctx.right - 30) pp.rightInd = Math.max(0, ctx.right - b.right - 3);
      }
      if (b.level) pp.level = b.level;
      if (b.inCell && ctx.prevY == null) pp.before = 0;
      // tab stops: where the gaps in the lines land
      const tabs = [];
      b.lines.forEach((line) => {
        line.runs.forEach((r, j) => {
          if (!r.tab) return;
          const lastSeg = !line.runs.slice(j + 1).some((q) => q.tab);
          if (lastSeg && line.runs.length > 1 && Math.abs(line.right - ctx.right) < 4 && b.align !== 'right') tabs.push({ pos: ctx.right - base - shift, type: 'right' });
          else tabs.push({ pos: r.x - base - shift, type: 'left' });
        });
      });
      tabs.sort((x, y) => x.pos - y.pos);
      pp.tabs = tabs.filter((t, i) => t.pos > 1 && (i === 0 || t.pos - tabs[i - 1].pos > 3));
      // shading behind the whole paragraph
      const pm = lay.pages[ctx.pi].pm;
      const box = pm.fills.find((f) => !PW.pdfLayout.isWhite(f.color) && f.x <= b.x + 1 && f.x + f.w >= b.right - 1 && f.y <= b.top + 2 && f.y + f.h >= b.bottom - 2 && f.h < (b.bottom - b.top) * 4 + 40);
      if (box && !b.inCell) pp.shade = box.color;
      return { t: 'p', runs: runsOf(b), pp, floatFor: b.floatBeside || null };
    }

    function runsOf(b) {
      const runs = [];
      b.lines.forEach((line, li) => {
        let rs = line.runs.map((r) => Object.assign({}, r));
        if (li === 0 && b.list) rs = stripMark(rs, b.list);
        if (li > 0 && runs.length) {
          const prev = runs[runs.length - 1];
          if (b.breaks) runs.push({ br: true });
          else if (/[A-Za-zÀ-ɏ]-$/.test(prev.text) && /^[a-zß-ÿ]/.test((rs[0] || {}).text || '')) prev.text = prev.text.slice(0, -1);
          else if (rs[0] && !/\s$/.test(prev.text)) rs[0].space = true;
          if (rs[0]) rs[0].tab = false;
        }
        rs.forEach((r) => runs.push({ text: clean((r.space ? ' ' : '') + r.text), tab: !!r.tab, b: r.b, i: r.i, u: r.u, s: r.s, color: r.color, bg: r.bg, font: r.font, size: r.va ? (r.vaBase || r.size) : r.size, va: r.va, href: r.href }));
      });
      if (b.list && b.list.kind === 'lit' && runs.length) runs.unshift(Object.assign({}, runs[0], { text: b.list.mark, tab: false, href: null }), Object.assign({}, runs[0], { text: '', tab: true, href: null }));
      return mergeRuns(runs);
    }
  }

  /** Take the bullet or number off the first line of a list item (Word draws its own). */
  function stripMark(rs, list) {
    if (!rs.length) return rs;
    if (list.kind === 'ul' && isMarkText(rs[0].text) && rs.length > 1) rs.shift();
    else {
      let need = list.kind === 'ul' ? 1 : list.mark.replace(/\s/g, '').length;
      while (need > 0 && rs.length) {
        const r = rs[0];
        let i = 0, t = r.text;
        while (i < t.length && need > 0) { if (!/\s/.test(t[i])) need--; i++; }
        r.text = t.slice(i);
        if (!r.text.trim() && rs.length > 1) rs.shift(); else break;
      }
    }
    if (rs[0]) { rs[0].text = rs[0].text.replace(/^\s+/, ''); rs[0].tab = false; rs[0].space = false; }
    return rs;
  }

  const styleKey = (r) => [r.b, r.i, r.u, r.s, r.color, r.bg, r.font, Math.round((r.size || 0) * 2), r.va, r.href].join('|');
  function mergeRuns(runs) {
    const out = [];
    for (const r of runs) {
      if (r.br) { out.push(r); continue; }
      const p = out[out.length - 1];
      if (p && !p.br && !r.tab && styleKey(p) === styleKey(r)) p.text += r.text;
      else out.push(Object.assign({}, r));
    }
    // plain web addresses and e-mail addresses become links
    const linked = [];
    for (const r of out) {
      if (r.br || r.href || !r.text || !/[.@]/.test(r.text)) { linked.push(r); continue; }
      let last = 0, m, first = true;
      URL_RE.lastIndex = 0;
      while ((m = URL_RE.exec(r.text))) {
        if (m.index > last) { linked.push(Object.assign({}, r, { text: r.text.slice(last, m.index), tab: first && r.tab })); first = false; }
        const u = m[0], href = /@/.test(u) && !/^https?:/i.test(u) ? 'mailto:' + u : (/^www\./i.test(u) ? 'https://' + u : u);
        linked.push(Object.assign({}, r, { text: u, href, tab: first && r.tab, autoLink: true })); first = false;
        last = m.index + u.length;
      }
      if (last === 0) linked.push(r);
      else if (last < r.text.length) linked.push(Object.assign({}, r, { text: r.text.slice(last), tab: false }));
    }
    return linked;
  }

  /** One table: grid lines, merged cells, borders, shading and the paragraphs in each cell. */
  function tableOf(t, ctx) {
    const xs = t.xs, ys = t.ys, nr = ys.length - 1, nc = xs.length - 1;
    // padding: how far text sits from the cell's left wall
    const pads = [];
    t.runCells.forEach((row, ri) => row.forEach((runs, ci) => { if (runs.length) pads.push(Math.min(...runs.map((r) => r.x)) - xs[ci]); }));
    const pad = clamp(median(pads) || 3, 1, 10);
    // merged cells: a missing wall between two cells joins them
    const span = []; // span[ri][ci] = { cs, vm: 'restart'|'continue'|null } or null when covered
    for (let ri = 0; ri < nr; ri++) {
      span[ri] = [];
      for (let ci = 0; ci < nc;) {
        let cs = 1;
        if (t.ruled && t.vAt) while (ci + cs < nc && !t.vAt(xs[ci + cs], ys[ri] + 1, ys[ri + 1] - 1)) cs++;
        span[ri][ci] = { cs, vm: null };
        for (let k = 1; k < cs; k++) span[ri][ci + k] = null;
        ci += cs;
      }
    }
    if (t.ruled && t.hAt) for (let ri = 1; ri < nr; ri++) for (let ci = 0; ci < nc; ci++) {
      const c = span[ri][ci], up = span[ri - 1][ci];
      if (!c || !up || c.cs !== up.cs) continue;
      if (!t.hAt(ys[ri], xs[ci] + 1, xs[ci + c.cs] - 1)) { c.vm = 'continue'; if (!up.vm) up.vm = 'restart'; c.top = up.top || { ri: ri - 1, ci }; }
    }
    const cellBlocks = t.cellBlocks || [];
    const rows = [];
    for (let ri = 0; ri < nr; ri++) {
      const cells = [];
      for (let ci = 0; ci < nc; ci++) {
        const c = span[ri][ci];
        if (!c) continue;
        const x1 = xs[ci], x2 = xs[ci + c.cs], y1 = ys[ri], y2 = ys[ri + 1];
        let blocks = [];
        for (let k = 0; k < c.cs; k++) blocks.push(...((cellBlocks[ri] || [])[ci + k] || []));
        let target = c;
        if (c.vm === 'continue') { const tp = c.top; const top = span[tp.ri][tp.ci]; (top.extra = top.extra || []).push(...blocks); blocks = []; target = null; }
        cells.push({ ci, cs: c.cs, vm: c.vm, blocks, x1, x2, y1, y2, ref: target ? c : null, shade: t.shade ? (t.shade[ri] || [])[ci] : null, ri });
      }
      rows.push({ y1: ys[ri], y2: ys[ri + 1], cells });
    }
    // cell contents become paragraphs
    const borders = (cell) => {
      if (!t.ruled) return null;
      const sz = clamp(Math.round((t.t || 0.75) * 8), 2, 96), col = hex6(t.color) || '000000';
      let yEnd = cell.y2;
      if (cell.vm === 'restart') { let r = cell.ri + 1; while (r < nr && span[r][cell.ci] && span[r][cell.ci].vm === 'continue') r++; yEnd = ys[r]; }
      const s = (on) => (on ? { sz, color: col } : null);
      return {
        top: s(t.hAt ? t.hAt(cell.y1, cell.x1 + 1, cell.x2 - 1) : true),
        bottom: s(t.hAt ? t.hAt(yEnd, cell.x1 + 1, cell.x2 - 1) : true),
        left: s(t.vAt ? t.vAt(cell.x1, cell.y1 + 1, cell.y2 - 1) : true),
        right: s(t.vAt ? t.vAt(cell.x2, cell.y1 + 1, cell.y2 - 1) : true),
      };
    };
    const lay = ctx.stats;
    rows.forEach((row) => row.cells.forEach((cell) => {
      const all = cell.blocks.concat(cell.ref && cell.ref.extra ? cell.ref.extra : []);
      const cctx = { pi: ctx.pi, page: ctx.page, left: cell.x1 + pad, right: cell.x2 - pad, top: cell.y1, prevY: null, prevSize: 0, stats: lay, o: ctx.o, asset: ctx.asset, self: ctx.self, fills: ctx.fills };
      cell.paras = [];
      all.forEach((b) => {
        if (b.type !== 'p') return;
        const p = cellPara(b, cctx);
        cell.paras.push(p); cctx.prevY = b.lastY; cctx.prevSize = b.size;
      });
      const tops = all.map((b) => b.top), bots = all.map((b) => b.bottom);
      if (tops.length) {
        const gapT = Math.min(...tops) - cell.y1, gapB = cell.y2 - Math.max(...bots);
        cell.vAlign = gapT > 5 && Math.abs(gapT - gapB) < Math.max(3, (cell.y2 - cell.y1) * 0.12) ? 'center' : (gapT > gapB + 8 && gapB < 6 ? 'bottom' : null);
      }
      cell.borders = borders(cell);
      // shading drawn behind a whole cell
      if (!cell.shade && ctx.fills) {
        const area = (cell.x2 - cell.x1) * (cell.y2 - cell.y1);
        const f = ctx.fills.find((q) => !PW.pdfLayout.isWhite(q.color) && (Math.min(cell.x2, q.x + q.w) - Math.max(cell.x1, q.x)) > 0 && (Math.min(cell.x2, q.x + q.w) - Math.max(cell.x1, q.x)) * (Math.min(cell.y2, q.y + q.h) - Math.max(cell.y1, q.y)) > area * 0.6);
        if (f) cell.shade = f.color;
      }
      if (cell.shade) cell.paras.forEach((p) => p.runs.forEach((r) => { if (r.bg && hex6(r.bg) === hex6(cell.shade)) r.bg = null; }));
    }));
    return { t: 'table', x: xs[0], widths: xs.slice(1).map((x, i) => x - xs[i]), rows, ruled: !!t.ruled, pad, indent: xs[0] - ctx.left };

    function cellPara(b, cctx) {
      const p = { t: 'p', runs: [], pp: {} };
      const fake = Object.assign({}, b, { inCell: true });
      const q = cctx.self(fake, cctx);
      Object.assign(p, q);
      return p;
    }
  }

  /** A header or footer line: its parts sit at the left, centre or right, with live page numbers. */
  function edgePara(row, pg, m, num, total) {
    const left = m.left, right = pg.width - m.right, mid = (left + right) / 2;
    const runs = [];
    const tabs = [];
    row.segs.forEach((s, k) => {
      const c = (s.x + s.right) / 2;
      let where = 'left';
      if (Math.abs(c - mid) < (right - left) * 0.06) where = 'center';
      else if (Math.abs(s.right - right) < 12 || s.x > mid) where = 'right';
      const r0 = s.runs[0] || {};
      const look = { b: r0.b, i: r0.i, color: r0.color, font: r0.font, size: r0.size };
      if (where !== 'left' || k > 0) { runs.push(Object.assign({}, look, { text: '', tab: true })); tabs.push(where); }
      // page numbers turn into fields
      const text = clean(s.text);
      const re = new RegExp('(^|\\D)(' + num + ')(?!\\d)(?:(\\s*(?:of|/)\\s*)(' + (total > 0 ? total : 'x^') + ')(?!\\d))?');
      const mm = re.exec(text);
      if (mm) {
        const at = mm.index + mm[1].length;
        if (at) runs.push(Object.assign({}, look, { text: text.slice(0, at) }));
        runs.push(Object.assign({}, look, { field: 'PAGE', text: String(num) }));
        let end = at + mm[2].length;
        if (mm[3]) { runs.push(Object.assign({}, look, { text: mm[3] })); runs.push(Object.assign({}, look, { field: 'NUMPAGES', text: String(total) })); end += mm[3].length + mm[4].length; }
        if (end < text.length) runs.push(Object.assign({}, look, { text: text.slice(end) }));
      } else runs.push(Object.assign({}, look, { text }));
    });
    const stops = [];
    if (tabs.includes('center')) stops.push({ pos: mid - left, type: 'center' });
    if (tabs.includes('right')) stops.push({ pos: right - left, type: 'right' });
    const size = (row.segs[0].runs[0] || {}).size || 9;
    return { t: 'p', runs, pp: { tabs: stops, size, line: 240, before: 0 } };
  }

  /* ------------------------------------------------------------------ *
   * Writing the .docx
   * ------------------------------------------------------------------ */
  const NS = 'xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:wp14="http://schemas.microsoft.com/office/word/2010/wordprocessingDrawing" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:w10="urn:schemas-microsoft-com:office:word" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:wpg="http://schemas.microsoft.com/office/word/2010/wordprocessingGroup" xmlns:wpi="http://schemas.microsoft.com/office/word/2010/wordprocessingInk" xmlns:wne="http://schemas.microsoft.com/office/word/2006/wordml" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" mc:Ignorable="w14 wp14"';
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

  /**
   * model: buildModel(...). images: Map key -> { bytes: Uint8Array, type: 'png'|'jpeg' }.
   * meta: { title, author, subject, body font }. Returns { files: { path: string|Uint8Array } }.
   */
  function writeDocx(model, images, meta) {
    meta = meta || {};
    const rels = [], media = [];
    let relN = 10, docPr = 1, zOrder = 251658240, numId = 1;
    const linkRels = new Map();
    const rel = (type, target, ext) => { const id = 'rId' + (relN++); rels.push({ id, type, target, ext }); return id; };
    const linkId = (url) => { if (!linkRels.has(url)) linkRels.set(url, rel('http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink', url, true)); return linkRels.get(url); };
    const imgRels = new Map();
    const imgId = (key) => {
      if (imgRels.has(key)) return imgRels.get(key);
      const im = images && images.get(key);
      if (!im) return null;
      const name = 'image' + (media.length + 1) + '.' + (im.type === 'png' ? 'png' : 'jpeg');
      media.push({ name, bytes: im.bytes });
      const id = rel('http://schemas.openxmlformats.org/officeDocument/2006/relationships/image', 'media/' + name);
      imgRels.set(key, id); return id;
    };
    const body = model.stats.body || 11;
    const bodyFont = meta.font || 'Calibri';

    /* runs */
    const rPr = (r, pSize) => {
      let x = '';
      if (r.font) x += '<w:rFonts w:ascii="' + esc(r.font) + '" w:hAnsi="' + esc(r.font) + '" w:cs="' + esc(r.font) + '" w:eastAsia="' + esc(r.font) + '"/>';
      if (r.b) x += '<w:b/><w:bCs/>';
      if (r.i) x += '<w:i/><w:iCs/>';
      if (r.s) x += '<w:strike/>';
      const col = hex6(r.color) || (r.href && r.autoLinkStyle ? '0563C1' : null);
      if (col) x += '<w:color w:val="' + col + '"/>';
      const sz = Math.round((r.size || pSize || body) * 2);
      if (sz > 1) x += '<w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/>';
      if (r.u) x += '<w:u w:val="single"/>';
      if (r.bg) x += '<w:shd w:val="clear" w:color="auto" w:fill="' + hex6(r.bg) + '"/>';
      if (r.va) x += '<w:vertAlign w:val="' + (r.va === 'super' ? 'superscript' : 'subscript') + '"/>';
      return x ? '<w:rPr>' + x + '</w:rPr>' : '';
    };
    const tText = (s) => '<w:t xml:space="preserve">' + esc(s) + '</w:t>';
    const runXml = (r, pSize) => {
      if (r.br) return '<w:r><w:br/></w:r>';
      if (r.field) return '<w:r>' + rPr(r, pSize) + '<w:fldChar w:fldCharType="begin"/></w:r><w:r>' + rPr(r, pSize) + '<w:instrText xml:space="preserve"> ' + r.field + ' </w:instrText></w:r><w:r>' + rPr(r, pSize) + '<w:fldChar w:fldCharType="separate"/></w:r><w:r>' + rPr(r, pSize) + tText(r.text) + '</w:r><w:r>' + rPr(r, pSize) + '<w:fldChar w:fldCharType="end"/></w:r>';
      return '<w:r>' + rPr(r, pSize) + (r.tab ? '<w:tab/>' : '') + (r.text ? tText(r.text) : '') + '</w:r>';
    };
    const runsXml = (runs, pSize) => {
      let x = '';
      for (let i = 0; i < runs.length; i++) {
        const r = runs[i];
        if (r.href && !r.br) {
          let j = i; const group = [];
          while (j < runs.length && runs[j].href === r.href && !runs[j].br) { group.push(runs[j]); j++; }
          const look = (q) => Object.assign({}, q, { u: q.u || !q.color || q.autoLink, autoLinkStyle: !q.color });
          x += '<w:hyperlink r:id="' + linkId(r.href) + '" w:history="1">' + group.map((q) => runXml(look(q), pSize)).join('') + '</w:hyperlink>';
          i = j - 1;
        } else x += runXml(r, pSize);
      }
      return x;
    };

    /* drawings */
    const graphic = (id, cx, cy, n) => '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="' + n + '" name="Picture ' + n + '"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="' + id + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>';
    const inlineXml = (key, w, hh) => {
      const id = imgId(key); if (!id) return '';
      const cx = emu(w), cy = emu(hh), n = docPr++;
      return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="' + n + '" name="Picture ' + n + '"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>' + graphic(id, cx, cy, n) + '</wp:inline></w:drawing></w:r>';
    };
    const anchorXml = (a) => {
      const id = imgId(a.key); if (!id) return '';
      const cx = emu(a.w), cy = emu(a.h), n = docPr++;
      const wrap = a.wrap ? '<wp:wrapSquare wrapText="bothSides"/>' : '<wp:wrapNone/>';
      const dist = a.wrap ? ' distT="57150" distB="57150" distL="114300" distR="114300"' : ' distT="0" distB="0" distL="0" distR="0"';
      return '<w:r><w:drawing><wp:anchor' + dist + ' simplePos="0" relativeHeight="' + (zOrder++) + '" behindDoc="' + (a.behind ? 1 : 0) + '" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>' + emu(a.x) + '</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>' + emu(a.y) + '</wp:posOffset></wp:positionV><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:effectExtent l="0" t="0" r="0" b="0"/>' + wrap + '<wp:docPr id="' + n + '" name="Picture ' + n + '"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>' + graphic(id, cx, cy, n) + '</wp:anchor></w:drawing></w:r>';
    };

    /* paragraphs */
    const lists = { cur: null };
    const numbering = [];   // ordered lists that need their own numbering
    function pPrXml(pp, extra) {
      pp = pp || {};
      let x = '';
      if (pp.level) x += '<w:pStyle w:val="Heading' + pp.level + '"/>';
      else if (pp.list) x += '<w:pStyle w:val="ListParagraph"/>';
      if (pp.level) x += '<w:keepNext/>';
      if (extra.pageBreak) x += '<w:pageBreakBefore/>';
      x += '<w:widowControl w:val="0"/>';
      if (pp.list && pp.list !== 'lit') x += '<w:numPr><w:ilvl w:val="' + (pp.lvl || 0) + '"/><w:numId w:val="' + pp.numId + '"/></w:numPr>';
      if (pp.bottomLine) x += '<w:pBdr><w:bottom w:val="single" w:sz="' + pp.bottomLine.sz + '" w:space="' + Math.round(pp.bottomLine.space || 0) + '" w:color="' + pp.bottomLine.color + '"/></w:pBdr>';
      if (pp.shade) x += '<w:shd w:val="clear" w:color="auto" w:fill="' + hex6(pp.shade) + '"/>';
      if (pp.tabs && pp.tabs.length) x += '<w:tabs>' + pp.tabs.map((t) => '<w:tab w:val="' + t.type + '" w:pos="' + tw(t.pos) + '"/>').join('') + '</w:tabs>';
      const line = pp.exact ? ' w:line="' + Math.max(20, tw(pp.exact)) + '" w:lineRule="exact"' : ' w:line="' + clamp(pp.line || 240, 160, 720) + '" w:lineRule="auto"';
      x += '<w:spacing w:before="' + Math.max(0, tw(pp.before || 0)) + '" w:after="0"' + line + '/>';
      const left = tw(pp.left || 0), first = tw(pp.firstLine || 0), hang = tw(pp.hanging || 0), rightI = tw(pp.rightInd || 0);
      if (left || first || hang || rightI || pp.list) x += '<w:ind w:left="' + left + '"' + (rightI ? ' w:right="' + rightI + '"' : '') + (hang ? ' w:hanging="' + hang + '"' : (first ? ' w:firstLine="' + first + '"' : '')) + '/>';
      if (pp.align && pp.align !== 'left') x += '<w:jc w:val="' + (pp.align === 'justify' ? 'both' : pp.align) + '"/>';
      if (extra.sect) x += extra.sect;
      return '<w:pPr>' + x + '</w:pPr>';
    }

    // body entries: { p: true, pp, content, pageBreak } | { xml }
    const out = [];
    let first = true;
    const sectOf = (pg, cols, type, isLast) => {
      const m = pg.margins, land = pg.w > pg.h;
      let x = '<w:sectPr>';
      if (hdr.header) x += '<w:headerReference w:type="default" r:id="' + hdr.header + '"/>';
      if (hdr.headerFirst) x += '<w:headerReference w:type="first" r:id="' + hdr.headerFirst + '"/>';
      if (hdr.footer) x += '<w:footerReference w:type="default" r:id="' + hdr.footer + '"/>';
      if (hdr.footerFirst) x += '<w:footerReference w:type="first" r:id="' + hdr.footerFirst + '"/>';
      x += '<w:type w:val="' + type + '"/>';
      x += '<w:pgSz w:w="' + tw(pg.w) + '" w:h="' + tw(pg.h) + '"' + (land ? ' w:orient="landscape"' : '') + '/>';
      const hd = model.header ? clamp(model.header.top - 2, 6, m.top) : Math.min(36, m.top), ft = model.footer ? clamp(pg.h - model.footer.bottom - 2, 6, m.bottom) : Math.min(36, m.bottom);
      x += '<w:pgMar w:top="' + tw(m.top) + '" w:right="' + tw(m.right) + '" w:bottom="' + tw(m.bottom) + '" w:left="' + tw(m.left) + '" w:header="' + tw(pg.full ? 18 : hd) + '" w:footer="' + tw(pg.full ? 18 : ft) + '" w:gutter="0"/>';
      if (first && model.pageStart && model.pageStart !== 1) x += '<w:pgNumType w:start="' + Math.max(0, model.pageStart) + '"/>';
      if (cols) x += '<w:cols w:num="2" w:space="' + tw(cols[1]) + '" w:equalWidth="0"><w:col w:w="' + tw(cols[0]) + '" w:space="' + tw(cols[1]) + '"/><w:col w:w="' + tw(cols[2]) + '"/></w:cols>';
      else x += '<w:cols w:space="720"/>';
      if (model.titlePg) x += '<w:titlePg/>';
      first = false;
      x += '<w:docGrid w:linePitch="360"/></w:sectPr>';
      return x;
    };
    // a section ends at its last paragraph; nothing to end when the last paragraph already ends one
    const endSection = (sect) => {
      const last = out[out.length - 1];
      if (!last || last.sect) return false;
      if (last.p) last.sect = sect;
      else out.push({ p: true, pp: { size: 1, line: 240, exact: 1 }, content: '', sect });
      return true;
    };

    // headers and footers
    const hdr = {};
    const extraParts = [];
    const partXml = (tag, paras) => XML + '<w:' + tag + ' ' + NS + '>' + (paras.length ? paras.map((p) => '<w:p>' + pPrXml(p.pp, {}) + runsXml(p.runs, p.pp.size) + '</w:p>').join('') : '<w:p/>') + '</w:' + tag + '>';
    if (model.header) { const n = extraParts.length + 1; extraParts.push({ name: 'header' + n + '.xml', xml: partXml('hdr', model.header.paras), type: 'header' }); hdr.header = rel('http://schemas.openxmlformats.org/officeDocument/2006/relationships/header', 'header' + n + '.xml'); }
    if (model.footer) { const n = extraParts.length + 1; extraParts.push({ name: 'footer' + n + '.xml', xml: partXml('ftr', model.footer.paras), type: 'footer' }); hdr.footer = rel('http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer', 'footer' + n + '.xml'); }
    if (model.titlePg && (model.header || model.footer)) {
      const n = extraParts.length + 1;
      extraParts.push({ name: 'header' + n + '.xml', xml: partXml('hdr', []), type: 'header' }); hdr.headerFirst = rel('http://schemas.openxmlformats.org/officeDocument/2006/relationships/header', 'header' + n + '.xml');
      extraParts.push({ name: 'footer' + (n + 1) + '.xml', xml: partXml('ftr', []), type: 'footer' }); hdr.footerFirst = rel('http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer', 'footer' + (n + 1) + '.xml');
    }

    let prevPage = null, secType = 'nextPage';
    model.pages.forEach((pg, pi) => {
      let pageBreak = pi > 0 && model.pageBreaks;
      if (prevPage && (Math.abs(prevPage.w - pg.w) > 1 || Math.abs(prevPage.h - pg.h) > 1 || ['top', 'bottom', 'left', 'right'].some((k) => Math.abs(prevPage.margins[k] - pg.margins[k]) > 1))) {
        endSection(sectOf(prevPage, null, secType)); secType = 'nextPage'; pageBreak = false;
      }
      let firstP = true;
      const anchorsHere = pg.anchors.filter((a) => !a.wrap).map(anchorXml).join('');
      let anchorsLeft = anchorsHere;
      const floatXml = new Map(pg.anchors.filter((a) => a.wrap).map((a) => [a, anchorXml(a)]));
      for (const it of pg.items) {
        if (it.t === 'sect') {
          if (!it.cols) { // a band of two columns starts: end the one-column part before it
            if (endSection(sectOf(pg, null, secType))) secType = 'continuous';
          } else { endSection(sectOf(pg, it.cols, secType)); secType = 'continuous'; }
          continue;
        }
        const extra = { pageBreak: firstP && pageBreak };
        let lead = '';
        if (firstP && anchorsLeft) { lead += anchorsLeft; anchorsLeft = ''; }
        if (it.colBreak) lead += '<w:r><w:br w:type="column"/></w:r>';
        if (it.t === 'p') {
          const pp = Object.assign({}, it.pp);
          listNumbers(pp, it);
          for (const [a, xml] of floatXml) if (it.floatFor === a) { lead += xml; floatXml.delete(a); }
          out.push({ p: true, pp, extra, content: lead + runsXml(it.runs, pp.size) });
        } else if (it.t === 'img') {
          out.push({ p: true, pp: { before: it.before, line: 240, align: it.align, left: it.indLeft }, extra, content: lead + inlineXml(it.key, it.w, it.h) });
          lists.cur = null;
        } else if (it.t === 'table') {
          if (lead || extra.pageBreak) out.push({ p: true, pp: { size: 1, line: 240, exact: 1 }, extra, content: lead });
          out.push({ xml: tableXml(it) });
          lists.cur = null;
        }
        firstP = false;
      }
      // pictures that float beside text, if no paragraph took them
      let rest = anchorsLeft;
      for (const xml of floatXml.values()) rest += xml;
      if (rest || firstP) out.push({ p: true, pp: { size: 1, line: 240, exact: 1 }, extra: { pageBreak: firstP && pageBreak }, content: rest });
      prevPage = pg;
    });
    const lastPage = model.pages[model.pages.length - 1] || { w: 612, h: 792, margins: { top: 72, bottom: 72, left: 72, right: 72 } };
    const finalSect = sectOf(lastPage, null, secType);

    function listNumbers(pp, it) {
      if (!pp.list) { lists.cur = null; return; }
      if (pp.list === 'lit') return;
      const cur = lists.cur;
      const kind = pp.list;
      if (!cur || cur.kind !== kind || (kind === 'ol' && pp.n === 1 && Math.round((pp.markX - cur.baseX) / 18) <= 0)) {
        const id = ++numId;
        numbering.push({ id, kind, start: 1 });
        lists.cur = { kind, id, baseX: pp.markX, counts: [0, 0, 0] };
      }
      const c = lists.cur;
      let lvl = Math.round((pp.markX - c.baseX) / 18);
      if (lvl < 0) { c.baseX = pp.markX; lvl = 0; }
      pp.lvl = clamp(lvl, 0, 2);
      pp.numId = c.id;
    }

    function tableXml(t) {
      const grid = t.widths.map((w) => tw(w));
      const tot = grid.reduce((a, b) => a + b, 0);
      const padTw = tw(t.pad);
      let x = '<w:tbl><w:tblPr><w:tblW w:w="' + tot + '" w:type="dxa"/><w:tblInd w:w="' + tw(Math.max(0, t.indent)) + '" w:type="dxa"/>';
      x += '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>';
      x += '<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="' + padTw + '" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="' + padTw + '" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="0000" w:firstRow="0" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="1" w:noVBand="1"/></w:tblPr>';
      x += '<w:tblGrid>' + grid.map((g) => '<w:gridCol w:w="' + g + '"/>').join('') + '</w:tblGrid>';
      for (const row of t.rows) {
        x += '<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="' + tw(Math.max(4, row.y2 - row.y1)) + '" w:hRule="atLeast"/></w:trPr>';
        for (const c of row.cells) {
          const w = grid.slice(c.ci, c.ci + c.cs).reduce((a, b) => a + b, 0);
          let tc = '<w:tcW w:w="' + w + '" w:type="dxa"/>';
          if (c.cs > 1) tc += '<w:gridSpan w:val="' + c.cs + '"/>';
          if (c.vm) tc += '<w:vMerge' + (c.vm === 'restart' ? ' w:val="restart"' : '') + '/>';
          const bd = c.borders, side = (k, v) => (v ? '<w:' + k + ' w:val="single" w:sz="' + v.sz + '" w:space="0" w:color="' + v.color + '"/>' : '<w:' + k + ' w:val="nil"/>');
          if (bd) tc += '<w:tcBorders>' + side('top', bd.top) + side('left', bd.left) + side('bottom', bd.bottom) + side('right', bd.right) + '</w:tcBorders>';
          if (c.shade) tc += '<w:shd w:val="clear" w:color="auto" w:fill="' + hex6(c.shade) + '"/>';
          if (c.vAlign) tc += '<w:vAlign w:val="' + c.vAlign + '"/>';
          const paras = c.paras && c.paras.length ? c.paras.map((p) => { const pp = Object.assign({}, p.pp); listNumbers(pp, p); return '<w:p>' + pPrXml(pp, {}) + runsXml(p.runs, pp.size) + '</w:p>'; }).join('') : '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:p>';
          lists.cur = null;
          x += '<w:tc><w:tcPr>' + tc + '</w:tcPr>' + paras + '</w:tc>';
        }
        x += '</w:tr>';
      }
      return x + '</w:tbl>';
    }

    // the body
    let doc = XML + '<w:document ' + NS + '><w:body>';
    for (const e of out) {
      if (e.xml) { doc += e.xml; continue; }
      doc += '<w:p>' + pPrXml(e.pp, Object.assign({}, e.extra || {}, { sect: e.sect })) + e.content + '</w:p>';
    }
    doc += finalSect + '</w:body></w:document>';

    // numbering
    const lvlXml = (i, fmt, text, font) => '<w:lvl w:ilvl="' + i + '"><w:start w:val="1"/><w:numFmt w:val="' + fmt + '"/><w:lvlText w:val="' + text + '"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="' + (720 * (i + 1)) + '" w:hanging="360"/></w:pPr>' + (font ? '<w:rPr><w:rFonts w:ascii="' + font + '" w:hAnsi="' + font + '" w:hint="default"/></w:rPr>' : '') + '</w:lvl>';
    const bullets = ['•', '◦', '▪', '•', '◦', '▪', '•', '◦', '▪'];
    const fmts = [['decimal', '%1.'], ['lowerLetter', '%2.'], ['lowerRoman', '%3.'], ['decimal', '%4.'], ['lowerLetter', '%5.'], ['lowerRoman', '%6.'], ['decimal', '%7.'], ['lowerLetter', '%8.'], ['lowerRoman', '%9.']];
    let num = XML + '<w:numbering ' + NS + '>';
    num += '<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>' + bullets.map((b, i) => lvlXml(i, 'bullet', b, 'Arial')).join('') + '</w:abstractNum>';
    num += '<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>' + fmts.map((f, i) => lvlXml(i, f[0], f[1])).join('') + '</w:abstractNum>';
    num += '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>';
    for (const n of numbering) num += '<w:num w:numId="' + n.id + '"><w:abstractNumId w:val="' + (n.kind === 'ul' ? 0 : 1) + '"/>' + (n.kind === 'ol' ? '<w:lvlOverride w:ilvl="0"><w:startOverride w:val="' + n.start + '"/></w:lvlOverride>' : '') + '</w:num>';
    num += '</w:numbering>';

    // styles: headings carry no look of their own, so the PDF's fonts and sizes win
    const hd = (n) => '<w:style w:type="paragraph" w:styleId="Heading' + n + '"><w:name w:val="heading ' + n + '"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:outlineLvl w:val="' + (n - 1) + '"/></w:pPr></w:style>';
    const styles = XML + '<w:styles ' + NS + '><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="' + esc(bodyFont) + '" w:hAnsi="' + esc(bodyFont) + '" w:eastAsia="' + esc(bodyFont) + '" w:cs="' + esc(bodyFont) + '"/><w:sz w:val="' + Math.round(body * 2) + '"/><w:szCs w:val="' + Math.round(body * 2) + '"/><w:lang w:val="en-US" w:eastAsia="en-US" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' + [1, 2, 3, 4].map(hd).join('') +
      '<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:uiPriority w:val="34"/><w:qFormat/></w:style>' +
      '<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/></w:style>' +
      '<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:basedOn w:val="DefaultParagraphFont"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style>' +
      '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:semiHidden/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>' +
      '<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr></w:style>' +
      '</w:styles>';
    const settings = XML + '<w:settings ' + NS + '><w:zoom w:percent="100"/><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/><w:compatSetting w:name="overrideTableStyleFontSizeAndJustification" w:uri="http://schemas.microsoft.com/office/word" w:val="1"/><w:compatSetting w:name="enableOpenTypeFeatures" w:uri="http://schemas.microsoft.com/office/word" w:val="1"/><w:compatSetting w:name="doNotFlipMirrorIndents" w:uri="http://schemas.microsoft.com/office/word" w:val="1"/></w:compat></w:settings>';
    const fonts = new Set([bodyFont]);
    (doc.match(/w:ascii="[^"]+"/g) || []).forEach((m) => fonts.add(m.slice(9, -1)));
    const fontTable = XML + '<w:fonts ' + NS + '>' + [...fonts].map((f) => '<w:font w:name="' + f + '"/>').join('') + '</w:fonts>';
    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const core = XML + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      (meta.title ? '<dc:title>' + esc(meta.title) + '</dc:title>' : '') + (meta.subject ? '<dc:subject>' + esc(meta.subject) + '</dc:subject>' : '') + (meta.author ? '<dc:creator>' + esc(meta.author) + '</dc:creator>' : '') +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + now + '</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">' + now + '</dcterms:modified></cp:coreProperties>';
    const app = XML + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>PocketNimbus</Application></Properties>';

    const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
    const docRels = XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="' + R + 'styles" Target="styles.xml"/><Relationship Id="rId2" Type="' + R + 'numbering" Target="numbering.xml"/><Relationship Id="rId3" Type="' + R + 'settings" Target="settings.xml"/><Relationship Id="rId4" Type="' + R + 'fontTable" Target="fontTable.xml"/>' +
      rels.map((r) => '<Relationship Id="' + r.id + '" Type="' + r.type + '" Target="' + esc(r.target) + '"' + (r.ext ? ' TargetMode="External"' : '') + '/>').join('') + '</Relationships>';
    const types = XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/>' +
      extraParts.map((p) => '<Override PartName="/word/' + p.name + '" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.' + p.type + '+xml"/>').join('') +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>';
    const rootRels = XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + R + 'officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="' + R + 'extended-properties" Target="docProps/app.xml"/></Relationships>';

    const files = {
      '[Content_Types].xml': types, '_rels/.rels': rootRels, 'docProps/core.xml': core, 'docProps/app.xml': app,
      'word/document.xml': doc, 'word/styles.xml': styles, 'word/numbering.xml': num, 'word/settings.xml': settings, 'word/fontTable.xml': fontTable, 'word/_rels/document.xml.rels': docRels,
    };
    extraParts.forEach((p) => { files['word/' + p.name] = p.xml; });
    media.forEach((m) => { files['word/media/' + m.name] = m.bytes; });
    return { files, media: media.length, links: linkRels.size };
  }

  /** Zip the parts into a .docx (fflate). */
  function zipDocx(files, fflate) {
    const z = {};
    for (const [k, v] of Object.entries(files)) z[k] = [typeof v === 'string' ? fflate.strToU8(v) : v, { level: /\.(png|jpe?g)$/.test(k) ? 0 : 6 }];
    return fflate.zipSync(z);
  }


  /* ------------------------------------------------------------------ *
   * In the browser: pictures, the whole conversion, the preview
   * ------------------------------------------------------------------ */
  /** Pictures are cut from the drawn page, so masks, turns and charts look as they do in the PDF. */
  async function renderAssets(vdoc, pageNums, model, onProgress, alive) {
    const kit = await PW.pdfKit.view();
    const images = new Map(), byPage = new Map();
    model.assets.forEach((a) => { if (!byPage.has(a.pi)) byPage.set(a.pi, []); byPage.get(a.pi).push(a); });
    let done = 0;
    for (const [pi, list] of byPage) {
      if (alive && !alive()) return images;
      const page = await vdoc.getPage(pageNums[pi]);
      const crops = list.some((a) => !a.full);
      const c = await kit.renderPage(page, { scale: crops ? 3 : 2.5 });
      const vp = page.getViewport({ scale: 1 }), sx = c.width / vp.width, sy = c.height / vp.height;
      for (const a of list) {
        const x = clamp(Math.floor(a.x * sx), 0, c.width - 1), y = clamp(Math.floor(a.y * sy), 0, c.height - 1);
        const w = clamp(Math.ceil(a.w * sx), 1, c.width - x), hh = clamp(Math.ceil(a.h * sy), 1, c.height - y);
        let out, type;
        if (a.full) {
          // a whole page: about 150 dots per inch, on white
          const k = Math.min(1, (150 / 72) / sx);
          out = PW.createCanvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(hh * k)));
          const g = PW.ctx2d(out); g.fillStyle = '#ffffff'; g.fillRect(0, 0, out.width, out.height);
          g.drawImage(c, x, y, w, hh, 0, 0, out.width, out.height);
          type = 'jpeg';
        } else {
          out = PW.createCanvas(w, hh);
          PW.ctx2d(out).drawImage(c, x, y, w, hh, 0, 0, w, hh);
          const d = PW.getData(out).data;
          let alpha = false; for (let i = 3; i < d.length; i += 16) if (d[i] < 250) { alpha = true; break; }
          type = alpha || (a.drawing && w * hh < 2.5e6) ? 'png' : 'jpeg';
        }
        const blob = await PW.encode(out, type, { quality: a.full ? 0.85 : 0.9 });
        images.set(a.key, { bytes: new Uint8Array(await blob.arrayBuffer()), type, w: out.width, h: out.height });
      }
      try { page.cleanup(); } catch (e) { /* ignore */ }
      done++;
      if (onProgress) onProgress(done / byPage.size);
    }
    return images;
  }

  /** The whole conversion. pageNums: 1-based. o: options. Returns { blob, model, images, notes }. */
  async function convert(vdoc, pageNums, o, onProgress, alive) {
    const lib = await PW.lib('pdfjs');
    if (!PW.pdfLayout) await PW.loadScript(LAYOUT);
    const L = PW.pdfLayout;
    const pms = [];
    for (let k = 0; k < pageNums.length; k++) {
      if (alive && !alive()) return null;
      const page = await vdoc.getPage(pageNums[k]);
      pms.push(o.mode === 'exact' ? { width: page.getViewport({ scale: 1 }).width, height: page.getViewport({ scale: 1 }).height, items: [], images: [], rules: [], fills: [], shapes: [], links: [] } : await L.readPage(page, lib));
      if (onProgress) onProgress(0.45 * (k + 1) / pageNums.length, 'Reading page ' + (k + 1) + ' of ' + pageNums.length);
      if (k % 4 === 3) await PW.nextFrame();
    }
    let lay;
    if (o.mode === 'exact') lay = { pages: pms.map((pm) => ({ pm, width: pm.width, height: pm.height, blocks: [], backgrounds: [], edges: [], margins: { top: 36, bottom: 36, left: 36, right: 36 } })), stats: { body: 11, lineRatio: 1 } };
    else lay = L.layoutDoc(pms, { keepEdges: o.edges === 'text', pictures: o.pictures !== false, tables: o.tables !== false });
    const model = buildModel(lay, Object.assign({ docPages: vdoc.numPages }, o), pageNums);
    if (alive && !alive()) return null;
    const images = await renderAssets(vdoc, pageNums, model, (x) => onProgress && onProgress(0.45 + 0.45 * x, 'Drawing pictures'), alive);
    if (alive && !alive()) return null;
    let info = {};
    try { info = ((await vdoc.getMetadata()) || {}).info || {}; } catch (e) { info = {}; }
    const res = writeDocx(model, images, { title: info.Title || '', author: info.Author || '', subject: info.Subject || '', font: model.font });
    const fflate = await PW.lib('fflate');
    const bytes = zipDocx(res.files, fflate);
    if (onProgress) onProgress(1, 'Done');
    const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    return { blob, model, images, res, lay };
  }

  PW.addStyle('pdf-word', `
    .p2w-prev { max-height: 720px; overflow: auto; background: var(--soft, #f3efe7); border-radius: 12px; padding: 14px; }
    .p2w-page { background: #fff; color: #111; margin: 0 auto 14px; box-shadow: 0 1px 4px rgba(0,0,0,.14); border-radius: 4px; position: relative; overflow: hidden; max-width: 100%; box-sizing: border-box; }
    .p2w-page p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
    .p2w-page table { border-collapse: collapse; table-layout: fixed; }
    .p2w-page td { vertical-align: top; overflow: hidden; }
    .p2w-page img { max-width: 100%; }
    .p2w-cols { display: grid; }
    .p2w-tag { position: absolute; right: 8px; top: 6px; font: 11px/1 system-ui, sans-serif; color: #888; }
    .p2w-full { width: 100%; display: block; }
    .p2w-note { margin-top: 10px; padding: 10px 12px; border-radius: 10px; background: var(--soft, #f6f0e4); font-size: .92em; }
    .p2w-pass { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .p2w-pass input { max-width: 240px; }
    .p2w-open { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
  `);

  /** A look at the Word file, drawn from the same model (fonts, sizes, colours, lists, tables, pictures). */
  function preview(model, images, urls, limit) {
    const S = 4 / 3; // CSS pixels per point
    const box = h('div', { class: 'p2w-prev' });
    const urlOf = (key) => { const im = images.get(key); if (!im) return ''; if (!urls.has(key)) urls.set(key, URL.createObjectURL(new Blob([im.bytes], { type: 'image/' + im.type }))); return urls.get(key); };
    const runEl = (r) => {
      if (r.br) return h('br');
      const st = [];
      if (r.font) st.push('font-family:"' + String(r.font).replace(/["\\]/g, '') + '",sans-serif');
      if (r.size) st.push('font-size:' + (r.va ? r.size * 0.66 : r.size).toFixed(1) + 'pt');
      if (r.color) st.push('color:' + r.color);
      if (r.bg) st.push('background:' + r.bg);
      if (r.b) st.push('font-weight:700');
      if (r.i) st.push('font-style:italic');
      const deco = [r.u || r.href ? 'underline' : '', r.s ? 'line-through' : ''].filter(Boolean).join(' ');
      if (deco) st.push('text-decoration:' + deco);
      if (r.va) st.push('vertical-align:' + (r.va === 'super' ? 'super' : 'sub'));
      if (r.href && !r.color) st.push('color:#0563c1');
      const text = (r.tab ? '\t' : '') + r.text;
      if (r.href && /^(https?:|mailto:)/i.test(r.href)) return h('a', { href: r.href, target: '_blank', rel: 'noopener noreferrer', style: st.join(';') }, text);
      return h('span', { style: st.join(';') }, text);
    };
    let counters = null;
    const paraEl = (p) => {
      const pp = p.pp || {};
      const st = ['margin-top:' + ((pp.before || 0) * S).toFixed(1) + 'px', 'line-height:' + ((pp.line || 240) / 240 * 1.17).toFixed(2)];
      if (pp.exact) st.push('height:' + (pp.exact * S).toFixed(1) + 'px', 'line-height:1px', 'font-size:1px');
      if (pp.align && pp.align !== 'left') st.push('text-align:' + pp.align);
      if (pp.left) st.push('padding-left:' + (pp.left * S).toFixed(1) + 'px');
      if (pp.rightInd) st.push('padding-right:' + (pp.rightInd * S).toFixed(1) + 'px');
      if (pp.firstLine) st.push('text-indent:' + (pp.firstLine * S).toFixed(1) + 'px');
      if (pp.hanging) st.push('text-indent:' + (-pp.hanging * S).toFixed(1) + 'px');
      if (pp.shade) st.push('background:' + pp.shade);
      if (pp.bottomLine) st.push('border-bottom:' + Math.max(1, pp.bottomLine.sz / 8 * S).toFixed(1) + 'px solid #' + pp.bottomLine.color);
      if (pp.size) st.push('font-size:' + pp.size + 'pt');
      const kids = [];
      if (pp.list === 'ul') kids.push(h('span', null, '•\t'));
      else if (pp.list === 'ol') { counters = counters || 0; if (pp.n === 1) counters = 0; counters++; kids.push(h('span', null, counters + '.\t')); }
      if (pp.list !== 'ol') counters = pp.list ? counters : null;
      p.runs.forEach((r) => kids.push(runEl(r)));
      return h(pp.level ? 'h' + Math.min(6, pp.level + 1) : 'p', { style: st.join(';') + ';margin-bottom:0;font-weight:inherit;tab-size:4' }, kids);
    };
    const tableEl = (t) => {
      const tbl = h('table', { style: 'margin-left:' + (Math.max(0, t.indent) * S).toFixed(1) + 'px;width:' + (t.widths.reduce((a, b) => a + b, 0) * S).toFixed(1) + 'px' });
      tbl.appendChild(h('colgroup', null, t.widths.map((w) => h('col', { style: 'width:' + (w * S).toFixed(1) + 'px' }))));
      t.rows.forEach((row) => {
        const tr = h('tr', { style: 'height:' + ((row.y2 - row.y1) * S).toFixed(1) + 'px' });
        row.cells.forEach((c) => {
          if (c.vm === 'continue') return;
          let rs = 1;
          if (c.vm === 'restart') { const i = t.rows.indexOf(row); for (let k = i + 1; k < t.rows.length; k++) { const cc = t.rows[k].cells.find((q) => q.ci === c.ci); if (cc && cc.vm === 'continue') rs++; else break; } }
          const bd = c.borders, side = (v) => (v ? Math.max(1, v.sz / 8 * S).toFixed(1) + 'px solid #' + v.color : 'none');
          const st = ['padding:0 ' + (t.pad * S).toFixed(1) + 'px'];
          if (bd) st.push('border-top:' + side(bd.top), 'border-bottom:' + side(bd.bottom), 'border-left:' + side(bd.left), 'border-right:' + side(bd.right));
          if (c.shade) st.push('background:' + c.shade);
          if (c.vAlign) st.push('vertical-align:' + (c.vAlign === 'center' ? 'middle' : 'bottom'));
          tr.appendChild(h('td', { colspan: c.cs > 1 ? c.cs : null, rowspan: rs > 1 ? rs : null, style: st.join(';') }, (c.paras || []).map(paraEl)));
        });
        tbl.appendChild(tr);
      });
      return tbl;
    };
    const pages = limit ? model.pages.slice(0, limit) : model.pages;
    pages.forEach((pg) => {
      const m = pg.margins;
      const el = h('div', { class: 'p2w-page', style: 'width:' + (pg.w * S).toFixed(0) + 'px;min-height:' + (pg.h * S).toFixed(0) + 'px;padding:' + [m.top, m.right, m.bottom, m.left].map((v) => (v * S).toFixed(0) + 'px').join(' ') });
      el.appendChild(h('span', { class: 'p2w-tag' }, 'Page ' + pg.num));
      for (const a of pg.anchors) {
        const u = urlOf(a.key); if (!u) continue;
        el.appendChild(h('img', { src: u, alt: '', style: 'position:absolute;left:' + (a.x * S).toFixed(1) + 'px;top:' + (a.y * S).toFixed(1) + 'px;width:' + (a.w * S).toFixed(1) + 'px;height:' + (a.h * S).toFixed(1) + 'px;' + (a.behind ? 'z-index:0;' : 'z-index:2;') }));
      }
      const flow = h('div', { style: 'position:relative;z-index:1' });
      let cols = null, colA = null, colB = null, inB = false;
      for (const it of pg.items) {
        if (it.t === 'sect') {
          if (!it.cols) { colA = h('div'); colB = h('div'); cols = h('div', { class: 'p2w-cols' }, colA, colB); flow.appendChild(cols); inB = false; }
          else { cols.style.gridTemplateColumns = (it.cols[0] * S).toFixed(0) + 'px ' + (it.cols[2] * S).toFixed(0) + 'px'; cols.style.columnGap = (it.cols[1] * S).toFixed(0) + 'px'; cols = null; }
          continue;
        }
        if (it.colBreak) inB = true;
        const target = cols ? (inB ? colB : colA) : flow;
        if (it.t === 'p') { if (it.floatFor) { const f = it.floatFor, u = urlOf(f.key); if (u) target.appendChild(h('img', { src: u, alt: '', style: 'float:' + (f.left ? 'left' : 'right') + ';margin:0 9pt 4pt 0;width:' + (f.w * S).toFixed(1) + 'px' })); } target.appendChild(paraEl(it)); }
        else if (it.t === 'img') { const u = urlOf(it.key); target.appendChild(h('p', { style: 'margin-top:' + (it.before * S).toFixed(1) + 'px;text-align:' + it.align + ';padding-left:' + (it.indLeft * S).toFixed(1) + 'px' }, u ? h('img', { src: u, alt: '', style: 'width:' + (it.w * S).toFixed(1) + 'px' }) : '')); }
        else if (it.t === 'table') target.appendChild(tableEl(it));
      }
      el.appendChild(flow);
      box.appendChild(el);
    });
    if (limit && model.pages.length > limit) box.appendChild(h('p', { class: 'p2w-note' }, 'The preview shows the first ' + limit + ' pages. The Word file has all ' + model.pages.length + '.'));
    return box;
  }


  /* ------------------------------------------------------------------ *
   * The tool
   * ------------------------------------------------------------------ */
  const DEFAULTS = { mode: 'edit', pictures: true, tables: true, pageBreaks: true, edges: 'word' };
  const AUTO_PAGES = 40;

  function mountTool(root) {
    const K = PW.pdfKit;
    const o = Object.assign({}, DEFAULTS, PW.store.get('opts:pdf-to-word', {}));
    const save = PW.debounce(() => PW.store.set('opts:pdf-to-word', o), 300);
    let vdoc = null, name = 'document', gen = 0, grid, bar, title, prevCard, prevBox, notes, info, progress, result, passBox, saveBtn, editBtn, viewBtn, last = null, urls = new Map(), running = null;
    const api = { password: null };

    const sh = PW.shell(root, {
      mode: 'file', accept: '.pdf,application/pdf', stage: false, icon: 'file-type',
      title: 'Drop a PDF to turn it into Word', hint: 'An editable .docx with headings, lists, tables and pictures. Nothing leaves your device.',
      onReady(s) {
        if (s.ws && s.ws.reset && s.ws.reset.lastChild) s.ws.reset.lastChild.textContent = 'New PDF';
        passBox = h('div', { class: 'p2w-note', hidden: true });
        grid = K.grid({ select: 'keep', onChange: () => { paintTitle(); schedule(); } });
        bar = K.selectBar(grid, 'Pages to convert');
        title = h('h3');
        s.main.appendChild(h('div', { class: 'out-card' }, h('div', { class: 'pk-head' }, title, bar.tools), passBox, bar.range, grid.el));
        prevBox = h('div');
        notes = h('div', { class: 'p2w-note', hidden: true });
        prevCard = h('div', { class: 'out-card', hidden: true }, h('h3', null, 'Preview of the Word file'), notes, prevBox);
        s.main.appendChild(prevCard);
        const panel = PW.ui.panel([
          { type: 'section', label: 'Conversion' },
          { type: 'seg', key: 'mode', label: 'Make', options: [['edit', 'Editable text'], ['exact', 'Exact look']] },
          { type: 'note', when: (st) => st.mode === 'edit', text: 'Text you can edit, with headings, fonts, colours, lists, tables and pictures. Lines may wrap a little differently than in the PDF.' },
          { type: 'note', when: (st) => st.mode === 'exact', text: 'Every page goes in as a picture, so it looks exactly like the PDF, but the text cannot be edited.' },
          { type: 'section', label: 'Keep', when: (st) => st.mode === 'edit' },
          { type: 'toggle', key: 'pictures', label: 'Pictures, charts and drawings', when: (st) => st.mode === 'edit' },
          { type: 'toggle', key: 'tables', label: 'Tables as Word tables', when: (st) => st.mode === 'edit' },
          { type: 'toggle', key: 'pageBreaks', label: 'Start each PDF page on a new page', when: (st) => st.mode === 'edit' },
          { type: 'seg', key: 'edges', label: 'Headers and footers', options: [['word', 'As header'], ['text', 'In text'], ['drop', 'Leave out']], when: (st) => st.mode === 'edit' },
          { type: 'note', when: (st) => st.mode === 'edit' && st.edges === 'word', text: 'Lines that repeat at the top and bottom of the pages become a real Word header and footer, with live page numbers.' },
          { type: 'note', when: (st) => st.mode === 'edit' && st.edges === 'text', text: 'Repeating lines stay where they are on each page, as normal text.' },
          { type: 'note', when: (st) => st.mode === 'edit' && st.edges === 'drop', text: 'Repeating lines and page numbers are left out.' },
        ], o, () => { save(); schedule(true); });
        s.panelBody.appendChild(panel);
        info = h('div', { class: 'pk-result' });
        progress = PW.ui.progress();
        result = h('div', { class: 'pk-result' });
        const btn = (label, icon, primary, fn) => { const b = h('button', { type: 'button', class: 'btn btn-block ' + (primary ? 'btn-primary btn-download' : 'btn-soft') }, PW.icon(icon, primary ? 18 : 17), h('span', null, label)); b.addEventListener('click', fn); return b; };
        saveBtn = btn('Download .docx', 'download', true, () => download());
        editBtn = btn('Edit in Word Editor', 'pencil', false, () => openIn('word-editor'));
        viewBtn = btn('Open in Word Viewer', 'eye', false, () => openIn('word-viewer'));
        s.footer.appendChild(h('div', { class: 'export' }, h('div', { class: 'export-head' }, h('span', null, 'Export')), info, h('div', { class: 'pk-actions' }, saveBtn, editBtn, viewBtn), progress, result));
        paintButtons();
      },
      async onLoad(items) { await open(items[0]); },
      onReset() { close(); },
    });

    const baseLoad = sh.load;
    sh.load = async (files, sample) => {
      if (sample) { try { files = [await samplePdf()]; } catch (e) { PW.toast(e.message, 'error'); return; } }
      return baseLoad(files, null);
    };

    function close() {
      gen++;
      if (vdoc) { try { vdoc.destroy(); } catch (e) { /* ignore */ } }
      vdoc = null; last = null;
      urls.forEach((u) => URL.revokeObjectURL(u)); urls = new Map();
      if (grid) grid.reset();
      if (prevCard) prevCard.hidden = true;
      if (result) PW.clear(result);
      paintButtons();
    }

    function askPassword(wrong) {
      if (api.password != null) { const p = api.password; api.password = wrong ? null : p; if (!wrong) return p; }
      return new Promise((resolve) => {
        const inp = h('input', { type: 'password', class: 'input', autocomplete: 'off', 'aria-label': 'Password' });
        const ok = h('button', { type: 'button', class: 'btn btn-primary btn-sm' }, 'Open');
        const no = h('button', { type: 'button', class: 'btn btn-ghost btn-sm' }, 'Cancel');
        const done = (v) => { passBox.hidden = true; PW.clear(passBox); resolve(v); };
        ok.addEventListener('click', () => done(inp.value));
        no.addEventListener('click', () => done(null));
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(inp.value); });
        PW.clear(passBox).append(h('p', null, wrong ? 'That password did not work. Try again.' : 'This PDF is locked. Type its password to convert it. It stays on your device.'), h('div', { class: 'p2w-pass' }, inp, ok, no));
        passBox.hidden = false; inp.focus();
      });
    }

    async function open(f) {
      close();
      const my = gen;
      name = String(f.name || 'document').replace(/\.pdf$/i, '');
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const v = await K.openView(bytes, askPassword);
        if (my !== gen) { v.destroy(); return; }
        vdoc = v;
      } catch (e) {
        if (my !== gen) return;
        PW.toast(e.cancelled ? 'The PDF stays locked without its password.' : (e.message || 'This PDF could not be opened.'), 'error');
        if (sh.ws) sh.ws.reset.click();
        return;
      }
      const n = vdoc.numPages, key = 'w' + my;
      grid.set(Array.from({ length: n }, (_, i) => ({ key, vdoc, n: i + 1, index: i, rot: 0, sel: true })));
      paintTitle();
      if (n <= AUTO_PAGES) await run(); else { info.textContent = K.plural(n, 'page') + '. Pick the pages, then press Download to convert them.'; paintButtons(); }
    }

    function paintTitle() {
      if (!title) return;
      title.textContent = vdoc ? 'Pages · ' + vdoc.numPages + ' ' : 'Pages';
      if (bar) { bar.paint('to convert'); title.appendChild(bar.count); }
    }
    function picked() { return grid ? grid.selected().map((i) => grid.pages[i].n).sort((a, b) => a - b) : []; }
    function paintButtons() {
      const ok = !!vdoc && picked().length > 0;
      if (saveBtn) saveBtn.disabled = !ok || !!running;
      [editBtn, viewBtn].forEach((b) => { if (b) b.disabled = !last || !!running; });
    }

    let timer = null;
    function schedule(now) {
      last = null; paintButtons();
      if (!vdoc) return;
      clearTimeout(timer);
      if (picked().length > AUTO_PAGES) { info.textContent = K.plural(picked().length, 'page') + ' picked. Press Download to convert them.'; return; }
      timer = setTimeout(() => run(), now ? 50 : 400);
    }

    async function run() {
      if (!vdoc) return null;
      const pages = picked();
      if (!pages.length) { info.textContent = 'No pages picked.'; prevCard.hidden = true; paintButtons(); return null; }
      const my = ++gen;
      const task = (async () => {
        try {
          const out = await convert(vdoc, pages, o, (x, label) => { if (my === gen) progress.set(x, label || 'Converting'); }, () => my === gen);
          if (!out || my !== gen) return null;
          urls.forEach((u) => URL.revokeObjectURL(u)); urls = new Map();
          last = Object.assign(out, { name: K.fileName ? K.fileName(name, '', 'docx') : name + '.docx', pages });
          PW.clear(prevBox).appendChild(preview(out.model, out.images, urls, 12));
          prevCard.hidden = false;
          const sc = out.model.scans;
          const said = [];
          if (sc.length) said.push((sc.length === pages.length ? 'This PDF looks like a scan: its pages are pictures with no letters to read, so they come in as pictures. ' : 'Page' + (sc.length > 1 ? 's ' : ' ') + K.formatRange(sc) + (sc.length > 1 ? ' look like scans and come in as pictures. ' : ' looks like a scan and comes in as a picture. ')) + 'To edit that text, it would first need text recognition (OCR).');
          if (o.mode === 'exact') said.push('Exact look: every page is a picture, so the text cannot be edited.');
          notes.hidden = !said.length; notes.textContent = said.join(' ');
          const st = out.model;
          const tables = st.pages.reduce((n, p) => n + p.items.filter((i) => i.t === 'table').length, 0), pics = out.images.size;
          info.textContent = K.plural(pages.length, 'page') + ' of ' + vdoc.numPages + (o.mode === 'edit' ? ' · ' + K.plural(tables, 'table') + ' · ' + K.plural(pics, 'picture') : '') + ' · ' + PW.formatBytes(out.blob.size) + '.';
          progress.done();
          return last;
        } catch (e) {
          if (my === gen) { progress.done(); PW.toast((e && e.message) || 'This PDF could not be converted.', 'error'); }
          return null;
        }
      })();
      running = task; paintButtons();
      try { return await task; } finally { if (running === task) running = null; paintButtons(); }
    }

    async function ensure() {
      const pages = picked();
      if (last && last.pages.join(',') === pages.join(',')) return last;
      if (running) { await running; if (last) return last; }
      return run();
    }
    async function download() {
      const r = await ensure();
      if (!r) return null;
      PW.download(r.blob, r.name);
      PW.clear(result).append('Saved ', h('b', null, r.name), ' · ' + PW.formatBytes(r.blob.size));
      return { blob: r.blob, name: r.name };
    }
    async function openIn(id) {
      const r = await ensure(); if (!r) return;
      PW.handoff = [new File([r.blob], r.name, { type: r.blob.type })];
      location.hash = '#/t/' + id;
    }

    Object.assign(api, { load: sh.load, opts: o, shell: sh, run, download, openIn });
    Object.defineProperties(api, {
      last: { get: () => last }, grid: { get: () => grid }, busy: { get: () => running },
      note: { get: () => (notes && !notes.hidden ? notes.textContent : '') }, preview: { get: () => prevBox },
    });
    return api;
  }

  /** A sample with the things PDF to Word keeps: a heading, styled text, a list, a table, a picture and a link. */
  async function samplePdf() {
    const K = PW.pdfKit, L = await K.lib();
    const doc = await L.PDFDocument.create();
    doc.setTitle('PocketNimbus sample'); doc.setAuthor('PocketNimbus');
    const F = await doc.embedFont(L.StandardFonts.Helvetica), B = await doc.embedFont(L.StandardFonts.HelveticaBold), I = await doc.embedFont(L.StandardFonts.HelveticaOblique), T = await doc.embedFont(L.StandardFonts.TimesRoman);
    const ink = L.rgb(0.1, 0.1, 0.1), blue = L.rgb(0.12, 0.3, 0.55), red = L.rgb(0.75, 0.15, 0.12);
    const p = doc.addPage([612, 792]);
    const text = (s, x, y, o2) => p.drawText(s, Object.assign({ x, y, size: 11, font: F, color: ink }, o2 || {}));
    text('Garden club newsletter', 72, 740, { size: 9, color: L.rgb(0.45, 0.45, 0.45) }); text('Spring', 512, 740, { size: 9, color: L.rgb(0.45, 0.45, 0.45) });
    text('Spring planting plan', 72, 700, { size: 24, font: B, color: blue });
    let y = 670;
    const lead = 'This sample shows what turns into an editable Word file when you convert it here: ';
    text(lead, 72, y); text('bold words,', 72 + F.widthOfTextAtSize(lead, 11), y, { font: B });
    y -= 15; text('italic text', 72, y, { font: I }); text(', a red phrase', 72 + I.widthOfTextAtSize('italic text', 11), y, { color: red }); text(' and a link to https://example.com/garden.', 72 + I.widthOfTextAtSize('italic text', 11) + F.widthOfTextAtSize(', a red phrase', 11), y);
    y -= 32; text('What we will plant', 72, y, { size: 15, font: B, color: blue });
    ['Tomatoes in the south bed', 'Beans along the fence', 'Herbs near the kitchen door'].forEach((s) => { y -= 17; text('•', 80, y); text(s, 94, y); });
    y -= 32; text('Plot sizes', 72, y, { size: 15, font: B, color: blue });
    const rows = [['Bed', 'Size', 'Crop'], ['North', '4 m²', 'Potatoes'], ['South', '6 m²', 'Tomatoes'], ['East', '3 m²', 'Herbs']];
    const xs = [72, 202, 302, 452]; y -= 12;
    rows.forEach((r, i) => {
      const top = y - i * 20;
      if (i === 0) p.drawRectangle({ x: xs[0], y: top - 20, width: xs[3] - xs[0], height: 20, color: L.rgb(0.86, 0.9, 0.95) });
      r.forEach((c, j) => text(c, xs[j] + 6, top - 14, { font: i === 0 ? B : F }));
    });
    const bottom = y - rows.length * 20;
    for (let i = 0; i <= rows.length; i++) p.drawLine({ start: { x: xs[0], y: y - i * 20 }, end: { x: xs[3], y: y - i * 20 }, thickness: 0.8, color: ink });
    xs.forEach((x) => p.drawLine({ start: { x, y }, end: { x, y: bottom }, thickness: 0.8, color: ink }));
    y = bottom - 30;
    const c = PW.createCanvas(360, 180), g = PW.ctx2d(c);
    g.fillStyle = '#8fb8de'; g.fillRect(0, 0, 360, 120); g.fillStyle = '#5b8c3a'; g.fillRect(0, 120, 360, 60); g.fillStyle = '#f4c542'; g.beginPath(); g.arc(270, 55, 28, 0, Math.PI * 2); g.fill();
    const png = await doc.embedPng(new Uint8Array(await (await PW.encode(c, 'png')).arrayBuffer()));
    p.drawImage(png, { x: 72, y: y - 120, width: 240, height: 120 });
    y -= 150;
    const para = 'Water the beds early in the morning so the leaves dry before evening. Mulch keeps the soil cool and stops weeds from taking over, and it saves water through the hot months of summer.';
    const words = para.split(' '); let line = '';
    words.forEach((w) => { const t = line ? line + ' ' + w : w; if (T.widthOfTextAtSize(t, 12) > 468) { text(line, 72, y, { font: T, size: 12 }); y -= 15; line = w; } else line = t; });
    text(line, 72, y, { font: T, size: 12 });
    text('Page 1', 292, 40, { size: 9, color: L.rgb(0.45, 0.45, 0.45) });
    const p2 = doc.addPage([612, 792]);
    p2.drawText('Garden club newsletter', { x: 72, y: 740, size: 9, font: F, color: L.rgb(0.45, 0.45, 0.45) }); p2.drawText('Spring', { x: 512, y: 740, size: 9, font: F, color: L.rgb(0.45, 0.45, 0.45) });
    p2.drawText('Steps for next year', { x: 72, y: 700, size: 15, font: B, color: blue });
    ['Test the soil in March', 'Order seeds by April', 'Plant after the last frost'].forEach((s, i) => { p2.drawText((i + 1) + '.', { x: 80, y: 675 - i * 17, size: 11, font: F, color: ink }); p2.drawText(s, { x: 96, y: 675 - i * 17, size: 11, font: F, color: ink }); });
    p2.drawText('Page 2', { x: 292, y: 40, size: 9, font: F, color: L.rgb(0.45, 0.45, 0.45) });
    const bytes = await doc.save();
    return new File([bytes], 'garden-plan.pdf', { type: 'application/pdf' });
  }

  PW.define('pdf-to-word', {
    testFiles: ['report.pdf', 'scan.pdf', 'locked.pdf', 'pages-10.pdf'], mountWait: 1500,
    mount(root) {
      const ready = Promise.all([PW.loadScript(KIT), PW.loadScript(LAYOUT)]).then(() => mountTool(root));
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    samplePdf,

    async selfTest(t) {
      await Promise.all([PW.loadScript(KIT), PW.loadScript(LAYOUT)]);
      const K = PW.pdfKit, out = [], fflate = await PW.lib('fflate');
      const unzip = async (blob) => { const z = fflate.unzipSync(new Uint8Array(await blob.arrayBuffer())); const doc = fflate.strFromU8(z['word/document.xml']); return { z, doc, text: (doc.match(/<w:t[^>]*>[^<]*/g) || []).map((x) => x.replace(/<w:t[^>]*>/, '')).join('') }; };
      // the sample: headings, styled runs, list, table, picture, link, header and footer
      const f = await samplePdf();
      const v = await K.openView(new Uint8Array(await f.arrayBuffer()));
      const r = await convert(v, [1, 2], Object.assign({}, DEFAULTS));
      const u = await unzip(r.blob);
      const d = u.doc;
      out.push({ name: 'a .docx with the text of both pages', ok: /Spring planting plan/.test(u.text) && /Plant after the last frost/.test(u.text) && /Mulch keeps the soil cool/.test(u.text), info: PW.formatBytes(r.blob.size) });
      out.push({ name: 'headings, bold, italic and colour', ok: /Heading1/.test(d) && /Heading2/.test(d) && /<w:b\/>/.test(d) && /<w:i\/>/.test(d) && /w:color w:val="B[EF]2[56]1[EF]"/.test(d), info: (d.match(/Heading\d/g) || []).join(',') });
      out.push({ name: 'bullet and numbered lists', ok: (d.match(/<w:numPr>/g) || []).length === 6 && !/•/.test(u.text.replace(/[^•]/g, '').slice(1)), info: (d.match(/<w:numPr>/g) || []).length + ' list items' });
      const tbl = (d.match(/<w:tbl>[\s\S]*?<\/w:tbl>/) || [''])[0];
      out.push({ name: 'the table as a Word table with borders and a shaded header', ok: (tbl.match(/<w:tr>/g) || []).length === 4 && (tbl.match(/<w:tc>/g) || []).length === 12 && /w:val="single"/.test(tbl) && /<w:shd [^>]*w:fill="DB/.test(tbl), info: (tbl.match(/<w:tr>/g) || []).length + ' rows' });
      out.push({ name: 'the picture and the link', ok: Object.keys(u.z).some((k) => /^word\/media\//.test(k)) && /<w:hyperlink /.test(d) && /example\.com\/garden/.test(fflate.strFromU8(u.z['word/_rels/document.xml.rels'])), info: Object.keys(u.z).filter((k) => /media/.test(k)).join(',') });
      out.push({ name: 'header and footer with a live page number', ok: !!u.z['word/header1.xml'] && /Garden club newsletter/.test(fflate.strFromU8(u.z['word/header1.xml'])) && /PAGE/.test(fflate.strFromU8(u.z['word/footer2.xml'] || u.z['word/footer1.xml'] || new Uint8Array())), info: Object.keys(u.z).filter((k) => /header|footer/.test(k)).join(',') });
      // exact look: one picture per page
      const ex = await unzip((await convert(v, [1, 2], Object.assign({}, DEFAULTS, { mode: 'exact' }))).blob);
      out.push({ name: 'exact look: every page is a picture', ok: Object.keys(ex.z).filter((k) => /media/.test(k)).length === 2 && !ex.text.trim(), info: Object.keys(ex.z).filter((k) => /media/.test(k)).length + ' pictures' });
      v.destroy();
      // a scan comes in as pictures, and the tool says so
      const host = t.document.createElement('div'); t.document.body.appendChild(host);
      const outer = this.mount(host), api = await outer.ready;
      await api.load([t.files['scan.pdf']]);
      await api.busy;
      out.push({ name: 'UI: scanned pages come in as pictures, with a note', ok: !!api.last && api.last.model.scans.length === 3 && /scan/.test(api.note), info: api.note.slice(0, 70) });
      api.password = 'pixel';
      await api.load([t.files['locked.pdf']]);
      await api.busy;
      const lu = api.last ? await unzip(api.last.blob) : { text: '' };
      out.push({ name: 'UI: opens a locked PDF with its password', ok: lu.text.length > 20, info: lu.text.slice(0, 40) });
      await api.load([t.files['pages-10.pdf']]);
      await api.busy;
      api.grid.pages.forEach((pg, i) => { pg.sel = i === 1 || i === 2; }); api.grid.changed();
      const n0 = t.downloads.length;
      const dl = await api.download();
      const du = dl ? await unzip(dl.blob) : { text: '' };
      out.push({ name: 'UI: picked pages 2 and 3 only, .docx saved', ok: !!dl && /\.docx$/.test(dl.name) && t.downloads.length === n0 + 1 && /Marker P02/.test(du.text) && /Marker P03/.test(du.text) && !/Marker P04/.test(du.text), info: dl ? dl.name : 'none' });
      out.push({ name: 'UI: preview drawn', ok: !!api.preview.querySelector('.p2w-page'), info: api.preview.querySelectorAll('.p2w-page').length + ' pages' });
      host.remove();
      return out;
    },
  });

  PW.pdfToWord = { buildModel, writeDocx, zipDocx, stripMark, mergeRuns, edgePara, clean, convert, renderAssets, preview };
})(window.PW);
