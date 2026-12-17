/* Excel to PDF: turns a spreadsheet (.xlsx, .xlsm, .xls, .ods, .csv, .tsv) into a PDF, like printing it.
 * Keeps the values as shown in the sheet (number formats, dates, money), column widths, row heights,
 * merged cells, bold, italic, underline, font colours and sizes, fill colours, borders, alignment and
 * wrapped text. Pages go down then across, like Excel; the top row can repeat on every page, and a
 * print area set in the file is used. Pictures and charts inside the sheet are not drawn. Nothing is uploaded. */
(function (PW) {
  'use strict';
  const PDFKIT = 'tools/_pdf-kit.js', OFFICE = 'tools/_office-kit.js';
  const h = (...a) => PW.h(...a);
  const MAX_ROWS = 20000, MAX_COLS = 300;
  const ACCEPT = '.xlsx,.xlsm,.xls,.ods,.csv,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/vnd.oasis.opendocument.spreadsheet,text/csv';
  const MARGINS = { narrow: [18, 54], normal: [50, 54], wide: [72, 72] }; // [sides, top and bottom] in points
  const HELV = 0.9; // Helvetica runs wider than Calibri, so text is drawn a touch smaller to fit the same columns

  const DEFAULTS = {
    which: 'all', sheet: 0, hidden: false, printArea: true,
    paper: 'a4', orient: 'auto', margins: 'normal',
    fit: 'width', scale: 100,
    grid: true, headings: false, repeat: true, center: true, header: true, numbers: true,
  };

  /* ------------------------------------------------------------ *
   * Reading the spreadsheet
   * ------------------------------------------------------------ */
  /** Cell formats of an .xlsx: [{ b, i, u, s, color, sz, fill, h, v, wrap, border: { left, right, top, bottom } }]. */
  function readXfs(OK, files) {
    const st = OK.xml(files, 'xl/styles.xml');
    if (!st) return null;
    const theme = OK.xml(files, 'xl/theme/theme1.xml'), themeCols = [];
    if (theme) { const cs = OK.find(theme, 'clrScheme'); if (cs) for (const n of OK.kids(cs)) { const s = OK.kid(n, 'srgbClr') || OK.kid(n, 'sysClr'); themeCols.push(s ? (OK.attr(s, 'val') === 'windowText' ? '000000' : OK.attr(s, 'val') === 'window' ? 'FFFFFF' : OK.attr(s, 'lastClr') || OK.attr(s, 'val')) : null); } }
    const tmap = [1, 0, 3, 2, 4, 5, 6, 7, 8, 9, 10, 11];
    const indexed = ['000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF'];
    const color = (el) => {
      if (!el) return '';
      const rgb = OK.attr(el, 'rgb'); if (rgb) return rgb.slice(-6).toUpperCase();
      const th = OK.attr(el, 'theme'); if (th != null && themeCols[tmap[+th]]) return String(themeCols[tmap[+th]]).toUpperCase();
      const ix = OK.attr(el, 'indexed'); if (ix != null) { const n = +ix; if (n < 8) return indexed[n]; if (n < 16) return indexed[n - 8]; }
      return '';
    };
    const on = (f, n) => { const e = OK.kid(f, n); return !!e && OK.attr(e, 'val') !== '0' && OK.attr(e, 'val') !== 'false'; };
    const fonts = OK.kids(OK.find(st, 'fonts'), 'font').map((f) => ({ b: on(f, 'b'), i: on(f, 'i'), u: !!OK.kid(f, 'u') && OK.attr(OK.kid(f, 'u'), 'val') !== 'none', s: on(f, 'strike'), color: color(OK.kid(f, 'color')), sz: OK.kid(f, 'sz') ? +OK.attr(OK.kid(f, 'sz'), 'val') : 0 }));
    const fills = OK.kids(OK.find(st, 'fills'), 'fill').map((f) => { const p = OK.kid(f, 'patternFill'); if (!p || !OK.attr(p, 'patternType') || OK.attr(p, 'patternType') === 'none' || OK.attr(p, 'patternType') === 'gray125') return ''; return color(OK.kid(p, 'fgColor')) || color(OK.kid(p, 'bgColor')); });
    const borders = OK.kids(OK.find(st, 'borders'), 'border').map((b) => {
      const out = {};
      for (const side of ['left', 'right', 'top', 'bottom']) {
        const e = OK.kid(b, side), style = e && OK.attr(e, 'style');
        if (style && style !== 'none') out[side] = { w: /thick/.test(style) ? 1.8 : /medium/.test(style) ? 1.1 : /hair/.test(style) ? 0.3 : 0.6, color: color(OK.kid(e, 'color')) || '000000', dash: /dash|dot/i.test(style), double: style === 'double' };
      }
      return out;
    });
    const base = fonts[0] || { sz: 11 };
    return {
      baseSz: base.sz || 11,
      xfs: OK.kids(OK.find(st, 'cellXfs'), 'xf').map((x) => {
        const al = OK.kid(x, 'alignment'), f = fonts[+OK.attr(x, 'fontId') || 0] || base;
        return { b: f.b, i: f.i, u: f.u, s: f.s, color: f.color, sz: f.sz, fill: fills[+OK.attr(x, 'fillId') || 0] || '', border: borders[+OK.attr(x, 'borderId') || 0] || {},
          h: al ? OK.attr(al, 'horizontal') : null, v: al ? OK.attr(al, 'vertical') : null, wrap: al ? OK.attr(al, 'wrapText') === '1' || OK.attr(al, 'wrapText') === 'true' : false };
      }),
    };
  }
  function sheetParts(OK, files) {
    const wbx = OK.xml(files, 'xl/workbook.xml'), rels = OK.rels(files, 'xl/workbook.xml'), out = {};
    if (!wbx) return out;
    for (const s of OK.findAll(wbx, 'sheet')) { const r = rels[OK.attr(s, 'id')]; if (r) out[s.getAttribute('name')] = r.target; }
    return out;
  }
  function styleIndexes(OK, files, path) {
    const u = files[path]; if (!u) return {};
    const s = OK.dec(u), out = {};
    const re = /<c\b[^>]*?\br="([A-Z]+\d+)"[^>]*?\bs="(\d+)"|<c\b[^>]*?\bs="(\d+)"[^>]*?\br="([A-Z]+\d+)"/g;
    let m;
    while ((m = re.exec(s))) { if (m[1]) out[m[1]] = +m[2]; else out[m[4]] = +m[3]; }
    return out;
  }

  /** Read a spreadsheet file into { sheets: [{ name, hidden, cells, merges, cols, rows, used, printArea, base }], pictures }. */
  async function readBook(file) {
    const X = await PW.lib('xlsx');
    await PW.loadScript(OFFICE);
    const OK = PW.officeKit;
    const name = file.name || 'spreadsheet.xlsx', ext = ((name.toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1]) || '';
    const bytes = new Uint8Array(await file.arrayBuffer());
    let wb, files = null, look = null, parts = {}, pictures = 0;
    if (ext === 'csv' || ext === 'tsv' || ext === 'txt') {
      const text = new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/, '');
      wb = X.read(text, { type: 'string', raw: false, cellNF: true, FS: ext === 'tsv' ? '\t' : undefined });
    } else {
      const zip = bytes[0] === 0x50 && bytes[1] === 0x4b, ole = bytes[0] === 0xd0 && bytes[1] === 0xcf;
      if (!zip && !ole && !/^(xls|xml|ods|fods)$/.test(ext)) throw new Error('This is not a spreadsheet file. Drop an .xlsx, .xls, .ods or .csv file.');
      try { wb = X.read(bytes, { type: 'array', cellNF: true, cellStyles: true, cellDates: false }); }
      catch (e) { throw new Error('This file could not be read as a spreadsheet. It may be damaged or protected with a password.'); }
      if (zip) {
        try {
          const fflate = await PW.lib('fflate'); files = fflate.unzipSync(bytes);
          if (files['xl/workbook.xml']) { look = readXfs(OK, files); parts = sheetParts(OK, files); }
          pictures = Object.keys(files).filter((p) => /^xl\/(media|charts)\/[^/]+\.(png|jpe?g|gif|emf|wmf|xml)$/i.test(p) && !/\/_rels\//.test(p)).length;
        } catch (e) { files = null; }
      }
    }
    if (!wb || !wb.SheetNames || !wb.SheetNames.length) throw new Error('This spreadsheet has no sheets.');
    const names = (wb.Workbook && wb.Workbook.Names) || [];
    const sheets = wb.SheetNames.map((sn, si) => {
      const ws = wb.Sheets[sn] || {};
      const meta = wb.Workbook && wb.Workbook.Sheets && wb.Workbook.Sheets[si];
      const idx = files && parts[sn] ? styleIndexes(OK, files, parts[sn]) : {};
      const base = look ? look.baseSz : 11;
      const cells = new Map();
      let maxR = -1, maxC = -1;
      for (const a in ws) {
        if (a[0] === '!') continue;
        const cell = ws[a], p = X.utils.decode_cell(a);
        if (p.r >= MAX_ROWS || p.c >= MAX_COLS) continue;
        const xf = look && idx[a] != null ? look.xfs[idx[a]] : null;
        let st = xf ? Object.assign({}, xf) : {};
        if (!xf && cell.s && cell.s.fgColor && cell.s.fgColor.rgb && cell.s.patternType === 'solid') st.fill = String(cell.s.fgColor.rgb).slice(-6).toUpperCase();
        const text = display(X, cell);
        if (!text && !st.fill && !(st.border && Object.keys(st.border).length)) continue;
        cells.set(p.r * MAX_COLS + p.c, { text, t: cell.t, st });
        if (p.r > maxR) maxR = p.r; if (p.c > maxC) maxC = p.c;
      }
      // cells with only a style (no text, fill or border) were left out above, so the range ends at real content
      const merges = (ws['!merges'] || []).filter((m) => m.s.r < MAX_ROWS && m.s.c < MAX_COLS);
      for (const m of merges) { if (cells.has(m.s.r * MAX_COLS + m.s.c)) { maxR = Math.max(maxR, m.e.r); maxC = Math.max(maxC, m.e.c); } }
      let printArea = null;
      const pa = names.find((n) => n.Name === '_xlnm.Print_Area' && n.Sheet === si);
      if (pa && pa.Ref) {
        const first = String(pa.Ref).split(',')[0], ref = first.slice(first.lastIndexOf('!') + 1).replace(/\$/g, '');
        try { const r = X.utils.decode_range(ref.includes(':') ? ref : ref + ':' + ref); if (r.s.r >= 0 && r.s.c >= 0) printArea = { s: r.s, e: { r: Math.min(r.e.r, MAX_ROWS - 1), c: Math.min(r.e.c, MAX_COLS - 1) } }; } catch (e) { /* not a range */ }
      }
      const total = ws['!ref'] ? X.utils.decode_range(ws['!ref']) : null;
      const cut = !!total && (total.e.r >= MAX_ROWS || total.e.c >= MAX_COLS);
      return { name: sn, hidden: !!(meta && meta.Hidden), cells, merges, cols: ws['!cols'] || [], rows: ws['!rows'] || [], used: maxR < 0 ? null : { s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } }, printArea, base, cut };
    });
    return { name, base: name.replace(/\.[^.]+$/, ''), sheets, pictures };
  }
  function display(X, cell) {
    if (!cell || cell.v == null) return '';
    if (cell.t === 'e') return cell.w || '#VALUE!';
    if (cell.w != null) return String(cell.w);
    if (cell.t === 'b') return cell.v ? 'TRUE' : 'FALSE';
    if (cell.t === 'n') { try { return X.SSF.format(cell.z || 'General', cell.v); } catch (e) { return String(cell.v); } }
    return String(cell.v);
  }

  /* ------------------------------------------------------------ *
   * Laying out and drawing the pages
   * ------------------------------------------------------------ */
  const colLetters = (c) => { let s = ''; c += 1; while (c > 0) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); } return s; };

  /** Pick the sheets to print. */
  function chosenSheets(book, o) {
    if (o.which === 'one') { const s = book.sheets[PW.clamp(+o.sheet || 0, 0, book.sheets.length - 1)]; return s ? [s] : []; }
    return book.sheets.filter((s) => o.hidden || !s.hidden);
  }

  async function toPdf(book, o) {
    o = Object.assign({}, DEFAULTS, o);
    await PW.loadScript(PDFKIT);
    const K = PW.pdfKit, L = await K.lib();
    const doc = await L.PDFDocument.create();
    const F = { r: await K.font(doc, 'Helvetica'), b: await K.font(doc, 'HelveticaBold'), i: await K.font(doc, 'HelveticaOblique'), bi: await K.font(doc, 'HelveticaBoldOblique') };
    const col = (hex) => { const c = PW.hexToRgb('#' + String(hex || '000000').replace(/^#/, '')); return L.rgb(c.r / 255, c.g / 255, c.b / 255); };
    const fontOf = (st) => (st.b && st.i ? F.bi : st.b ? F.b : st.i ? F.i : F.r);
    const [pw0, ph0] = (K.PAPER[o.paper] || K.PAPER.a4).map((mm) => mm * K.MM);
    const [mx, my] = MARGINS[o.margins] || MARGINS.normal;
    const headH = o.header ? 16 : 0, footH = o.numbers ? 16 : 0;
    const pages = [], notes = { empty: [], hiddenRows: 0, scaled: [] };

    for (const sh of chosenSheets(book, o)) {
      const area = (o.printArea && sh.printArea) || sh.used;
      if (!area) { notes.empty.push(sh.name); continue; }
      // visible rows and columns of the area
      const cols = [], rows = [];
      for (let c = area.s.c; c <= area.e.c; c++) { const d = sh.cols[c]; if (d && d.hidden) continue; cols.push(c); }
      for (let r = area.s.r; r <= area.e.r; r++) { const d = sh.rows[r]; if (d && d.hidden) { notes.hiddenRows++; continue; } rows.push(r); }
      if (!cols.length || !rows.length) { notes.empty.push(sh.name); continue; }
      const cw = (c) => { const d = sh.cols[c]; let px = 64; if (d && d.wpx) px = d.wpx; else if (d && d.wch) px = d.wch * 7 + 5; else if (d && d.width) px = d.width * 7 + 5; return Math.max(4, px * 0.75); };
      const W = new Map(cols.map((c) => [c, cw(c)]));
      const get = (r, c) => sh.cells.get(r * MAX_COLS + c);
      // text in the last columns that runs past the used range gets the empty columns it spills into, as Excel prints it
      if (!(o.printArea && sh.printArea)) {
        let need = 0;
        for (const r of rows) {
          let run = 0;
          for (let k = cols.length - 1; k >= 0; k--) {
            const c = cols[k], cell = get(r, c);
            if (!cell || !cell.text) { run += W.get(c); continue; }
            if (cell.t !== 'n' && !cell.st.wrap && (!cell.st.h || cell.st.h === 'left' || cell.st.h === 'general') && !/\n/.test(cell.text)) {
              const tw = F.r.widthOfTextAtSize(cell.text, (cell.st.sz || sh.base) * HELV) * (cell.st.b ? 1.08 : 1) + 6;
              need = Math.max(need, tw - (W.get(c) + run));
            }
            break;
          }
        }
        for (let c = area.e.c + 1; need > 0 && c < Math.min(MAX_COLS, area.e.c + 30); c++) { const d = sh.cols[c]; if (d && d.hidden) continue; cols.push(c); W.set(c, cw(c)); need -= W.get(c); }
      }
      // merges: the anchor knows its size, covered cells are skipped
      const mergeAt = new Map(), covered = new Set();
      for (const m of sh.merges) {
        if (m.e.r < area.s.r || m.s.r > area.e.r || m.e.c < area.s.c || m.s.c > area.e.c) continue;
        mergeAt.set(m.s.r * MAX_COLS + m.s.c, m);
        for (let r = m.s.r; r <= m.e.r; r++) for (let c = m.s.c; c <= m.e.c; c++) if (r !== m.s.r || c !== m.s.c) covered.add(r * MAX_COLS + c);
      }
      const mergeW = (m) => { let w = 0; for (let c = m.s.c; c <= m.e.c; c++) if (W.has(c)) w += W.get(c); return w; };
      const sizeOf = (st) => (st.sz || sh.base) * HELV;
      // row heights: the saved height, or the tallest font, grown so wrapped text fits
      const H = new Map();
      for (const r of rows) {
        const d = sh.rows[r];
        let hh = d && d.hpt ? d.hpt : d && d.hpx ? d.hpx * 0.75 : 15;
        const auto = !(d && (d.hpt || d.hpx));
        for (const c of cols) {
          const cell = get(r, c); if (!cell || !cell.text || covered.has(r * MAX_COLS + c)) continue;
          const fs = sizeOf(cell.st);
          if (auto) hh = Math.max(hh, fs / HELV * 1.33);
          if (cell.st.wrap || /\n/.test(cell.text)) {
            const m = mergeAt.get(r * MAX_COLS + c), w = m ? mergeW(m) : W.get(c);
            const n = wrapLines(fontOf(cell.st), fs, cell.text, w - 4).length;
            if (!m || m.s.r === m.e.r) hh = Math.max(hh, n * fs * 1.2 + 4);
          }
        }
        H.set(r, hh);
      }
      // headings column and row (row numbers and column letters)
      const hcW = o.headings ? 28 : 0, hrH = o.headings ? 14 : 0;
      const totalW = cols.reduce((a, c) => a + W.get(c), 0) + hcW;
      const topRow = rows[0], repeatH = o.repeat && rows.length > 1 ? H.get(topRow) : 0;
      const totalH = rows.reduce((a, r) => a + H.get(r), 0) + hrH;
      // paper and orientation
      let pw = pw0, ph = ph0;
      const portraitW = pw0 - 2 * mx;
      const landscape = o.orient === 'landscape' || (o.orient === 'auto' && totalW > portraitW);
      if (landscape) { pw = ph0; ph = pw0; }
      const boxW = pw - 2 * mx, boxH = ph - 2 * my - headH - footH;
      let s = 1;
      if (o.fit === 'width') s = Math.min(1, boxW / totalW);
      else if (o.fit === 'page') s = Math.min(1, boxW / totalW, boxH / totalH);
      else if (o.fit === 'custom') s = PW.clamp(+o.scale || 100, 10, 400) / 100;
      if (s < 1) notes.scaled.push({ name: sh.name, pct: Math.round(s * 100) });
      // split the columns into groups that fit across, and the rows into pages that fit down
      const colGroups = [], availW = boxW / s - hcW;
      let g = [], gw = 0;
      for (const c of cols) { const w = W.get(c); if (g.length && gw + w > availW + 0.01) { colGroups.push(g); g = []; gw = 0; } g.push(c); gw += w; }
      if (g.length) colGroups.push(g);
      const rowGroups = [], availH = boxH / s - hrH;
      let rg = [], rh = 0;
      for (const r of rows) {
        const hh = H.get(r), room = availH - (rowGroups.length && repeatH ? repeatH : 0);
        if (rg.length && rh + hh > room + 0.01) { rowGroups.push(rg); rg = []; rh = 0; }
        rg.push(r); rh += hh;
      }
      if (rg.length) rowGroups.push(rg);
      // pages go down, then across (as Excel prints)
      for (const cg of colGroups) for (let ri = 0; ri < rowGroups.length; ri++) {
        const rgp = ri > 0 && repeatH && rowGroups[ri][0] !== topRow ? [topRow].concat(rowGroups[ri]) : rowGroups[ri];
        pages.push({ sh, cols: cg, rows: rgp, s, pw, ph, W, H, get, mergeAt, covered, mergeW, sizeOf, hcW, hrH });
      }
    }
    if (!pages.length) throw new Error(notes.empty.length ? 'There is nothing to print: the ' + (notes.empty.length === 1 ? 'sheet is' : 'sheets are') + ' empty.' : 'There are no sheets to print.');

    for (let pi = 0; pi < pages.length; pi++) {
      const P = pages[pi], page = doc.addPage([P.pw, P.ph]), s = P.s;
      const cwSum = P.cols.reduce((a, c) => a + P.W.get(c), 0) + P.hcW, rhSum = P.rows.reduce((a, r) => a + P.H.get(r), 0) + P.hrH;
      const x0 = o.center ? (P.pw - cwSum * s) / 2 : mx;
      const yTop = P.ph - my - headH;
      // positions in points on the page
      const X0 = new Map(), Y0 = new Map();
      let x = x0 + P.hcW * s; for (const c of P.cols) { X0.set(c, x); x += P.W.get(c) * s; }
      let y = yTop - P.hrH * s; for (const r of P.rows) { Y0.set(r, y); y -= P.H.get(r) * s; }
      const xEnd = x, yEnd = y;
      if (o.header) page.drawText(K.safeText(F.r, P.sh.name), { x: mx, y: P.ph - my + 2, size: 9, font: F.r, color: col('6B645B') });
      if (o.numbers) { const t = 'Page ' + (pi + 1) + ' of ' + pages.length, w = F.r.widthOfTextAtSize(t, 9); page.drawText(t, { x: (P.pw - w) / 2, y: my - 14, size: 9, font: F.r, color: col('6B645B') }); }
      // boxes: one per cell, one per merged area (clipped to this page)
      const boxes = [];
      const colSet = new Set(P.cols), rowIdx = new Map(P.rows.map((r, i) => [r, i]));
      for (const r of P.rows) for (const c of P.cols) {
        const key = r * MAX_COLS + c;
        if (P.covered.has(key)) {
          // a merge that starts on another page still shows its fill here
          continue;
        }
        const m = P.mergeAt.get(key);
        let w = P.W.get(c) * s, hh = P.H.get(r) * s;
        if (m) { w = 0; for (let cc = m.s.c; cc <= m.e.c; cc++) if (colSet.has(cc)) w += P.W.get(cc) * s; hh = 0; for (let rr = m.s.r; rr <= m.e.r; rr++) if (rowIdx.has(rr)) hh += P.H.get(rr) * s; }
        boxes.push({ r, c, x: X0.get(c), top: Y0.get(r), w, h: hh, cell: P.get(r, c), m });
      }
      // merges whose first cell is on another page: draw their fill and borders for the part on this page
      for (const [key, m] of P.mergeAt) {
        if (colSet.has(m.s.c) && rowIdx.has(m.s.r)) continue;
        const cs = []; for (let cc = m.s.c; cc <= m.e.c; cc++) if (colSet.has(cc)) cs.push(cc);
        const rs = []; for (let rr = m.s.r; rr <= m.e.r; rr++) if (rowIdx.has(rr)) rs.push(rr);
        if (!cs.length || !rs.length) continue;
        const cell = P.get(m.s.r, m.s.c);
        boxes.push({ r: rs[0], c: cs[0], x: X0.get(cs[0]), top: Y0.get(rs[0]), w: cs.reduce((a, cc) => a + P.W.get(cc) * s, 0), h: rs.reduce((a, rr) => a + P.H.get(rr) * s, 0), cell: cell ? { text: '', t: cell.t, st: cell.st } : null, m, cont: true });
        void key;
      }
      // 1. fills
      for (const b of boxes) if (b.cell && b.cell.st.fill && !/^FFFFFF$/i.test(b.cell.st.fill)) page.drawRectangle({ x: b.x, y: b.top - b.h, width: b.w, height: b.h, color: col(b.cell.st.fill) });
      // 2. gridlines
      if (o.grid) for (const b of boxes) page.drawRectangle({ x: b.x, y: b.top - b.h, width: b.w, height: b.h, borderColor: col('C9C9C9'), borderWidth: 0.35 });
      // 3. headings
      if (P.hcW || P.hrH) {
        const fs = 7.5 * Math.max(s, 0.6), grey = col('EFEDE8'), line = col('B9B4AA'), ink = col('55504A');
        for (const c of P.cols) { const bx = X0.get(c), bw = P.W.get(c) * s, t = colLetters(c); page.drawRectangle({ x: bx, y: yTop - P.hrH * s, width: bw, height: P.hrH * s, color: grey, borderColor: line, borderWidth: 0.35 }); page.drawText(t, { x: bx + (bw - F.r.widthOfTextAtSize(t, fs)) / 2, y: yTop - P.hrH * s + (P.hrH * s - fs) / 2 + 1, size: fs, font: F.r, color: ink }); }
        for (const r of P.rows) { const by = Y0.get(r), bh = P.H.get(r) * s, t = String(r + 1); page.drawRectangle({ x: x0, y: by - bh, width: P.hcW * s, height: bh, color: grey, borderColor: line, borderWidth: 0.35 }); page.drawText(t, { x: x0 + (P.hcW * s - F.r.widthOfTextAtSize(t, fs)) / 2, y: by - bh + (bh - fs) / 2 + 1, size: fs, font: F.r, color: ink }); }
      }
      // 4. borders from the cell formats (a merge uses the borders of its first cell all round)
      for (const b of boxes) {
        const bd = b.cell && b.cell.st.border; if (!bd) continue;
        const left = b.x, right = b.x + b.w, top = b.top, bottom = b.top - b.h;
        const seg = (side, x1, y1, x2, y2) => { const e = bd[side]; if (!e) return; const t = Math.max(0.25, e.w * Math.min(1, s + 0.3)); page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: t, color: col(e.color), dashArray: e.dash ? [2, 1.5] : undefined }); if (e.double) { const d = 1.4, dx = side === 'left' ? d : side === 'right' ? -d : 0, dy = side === 'top' ? -d : side === 'bottom' ? d : 0; page.drawLine({ start: { x: x1 + dx, y: y1 + dy }, end: { x: x2 + dx, y: y2 + dy }, thickness: t, color: col(e.color) }); } };
        seg('top', left, top, right, top); seg('bottom', left, bottom, right, bottom); seg('left', left, bottom, left, top); seg('right', right, bottom, right, top);
      }
      // 5. text
      for (const b of boxes) {
        if (!b.cell || !b.cell.text || b.cont) continue;
        const st = b.cell.st, font = fontOf(st);
        let fs = P.sizeOf(st) * s;
        const num = b.cell.t === 'n', central = b.cell.t === 'b' || b.cell.t === 'e';
        let al = st.h && st.h !== 'general' ? st.h : num ? 'right' : central ? 'center' : 'left';
        if (al === 'centerContinuous' || al === 'distributed') al = 'center';
        if (al === 'fill' || al === 'justify') al = 'left';
        const pad = 2 * Math.max(s, 0.5), colour = col(st.color || '000000');
        const wrap = st.wrap || /\n/.test(b.cell.text);
        let lines;
        if (wrap) lines = wrapLines(font, fs, b.cell.text, b.w - pad * 2);
        else {
          let t = K.safeText(font, b.cell.text), room = b.w - pad * 2;
          // text that does not fit spills into empty cells beside it, as in Excel
          if (!num && !b.m && font.widthOfTextAtSize(t, fs) > room) {
            const idx = P.cols.indexOf(b.c);
            const free = (cc) => cc != null && !P.get(b.r, cc) && !P.covered.has(b.r * MAX_COLS + cc) && !P.mergeAt.has(b.r * MAX_COLS + cc);
            if (al === 'left') for (let k = idx + 1; k < P.cols.length && free(P.cols[k]) && font.widthOfTextAtSize(t, fs) > room; k++) room += P.W.get(P.cols[k]) * s;
            else if (al === 'right') for (let k = idx - 1; k >= 0 && free(P.cols[k]) && font.widthOfTextAtSize(t, fs) > room; k--) { room += P.W.get(P.cols[k]) * s; b.spillLeft = (b.spillLeft || 0) + P.W.get(P.cols[k]) * s; }
          }
          if (num && font.widthOfTextAtSize(t, fs) > room) { const k = room / font.widthOfTextAtSize(t, fs); if (k >= 0.6) fs *= k; else t = '#'.repeat(Math.max(1, Math.floor(room / font.widthOfTextAtSize('#', fs)))); }
          else if (font.widthOfTextAtSize(t, fs) > room) t = clip(font, fs, t, room);
          lines = [{ text: t, w: font.widthOfTextAtSize(t, fs), room }];
        }
        const lh = fs * 1.2, blockH = lines.length * lh;
        const bottom = b.top - b.h;
        let first; // baseline of the first line
        if (st.v === 'top') first = b.top - pad - fs * 0.92;
        else if (st.v === 'center') first = bottom + (b.h + blockH) / 2 - fs * 0.95;
        else first = bottom + pad + (lines.length - 1) * lh + fs * 0.22;
        lines.forEach((ln, i) => {
          if (!ln.text) return;
          const room = ln.room != null ? ln.room : b.w - pad * 2;
          let tx = b.x + pad;
          if (al === 'right') tx = b.x + b.w - pad - ln.w;
          else if (al === 'center') tx = b.x + (b.w - ln.w) / 2;
          void room;
          const ty = first - i * lh;
          page.drawText(ln.text, { x: tx, y: ty, size: fs, font, color: colour });
          if (st.u) page.drawLine({ start: { x: tx, y: ty - fs * 0.12 }, end: { x: tx + ln.w, y: ty - fs * 0.12 }, thickness: Math.max(0.3, fs / 18), color: colour });
          if (st.s) page.drawLine({ start: { x: tx, y: ty + fs * 0.3 }, end: { x: tx + ln.w, y: ty + fs * 0.3 }, thickness: Math.max(0.3, fs / 18), color: colour });
        });
      }
      void xEnd; void yEnd; void rhSum;
    }
    doc.setTitle(book.base || 'Spreadsheet'); doc.setProducer('PocketNimbus'); doc.setCreator('PocketNimbus Excel to PDF');
    const bytes = await doc.save();
    return { bytes, pages: pages.length, notes, sheets: Array.from(new Set(pages.map((p) => p.sh.name))) };
  }
  function clip(font, fs, t, room) {
    let lo = 0, hi = t.length;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (font.widthOfTextAtSize(t.slice(0, mid), fs) <= room) lo = mid; else hi = mid - 1; }
    return t.slice(0, lo);
  }
  /** Break text into lines that fit a width; long words are split. Returns [{ text, w }]. */
  function wrapLines(font, fs, text, width) {
    const K = PW.pdfKit, out = [];
    const safe = (t) => (K ? K.safeText(font, t) : t);
    for (const para of String(text).split(/\r?\n/)) {
      const words = safe(para).split(/(\s+)/).filter((w) => w !== '');
      let line = '';
      const push = () => { const t = line.replace(/\s+$/, ''); out.push({ text: t, w: font.widthOfTextAtSize(t, fs) }); line = ''; };
      for (let w of words) {
        if (font.widthOfTextAtSize(line + w, fs) <= width || !line.trim()) {
          if (!line.trim() && /^\s+$/.test(w)) continue;
          if (font.widthOfTextAtSize(line + w, fs) > width && !line.trim()) {
            // one word wider than the cell: break it
            while (w && font.widthOfTextAtSize(w, fs) > width) { const part = clip(font, fs, w, width) || w[0]; out.push({ text: part, w: font.widthOfTextAtSize(part, fs) }); w = w.slice(part.length); }
            line = w;
          } else line += w;
        } else { push(); line = /^\s+$/.test(w) ? '' : w; }
      }
      push();
    }
    return out.length ? out : [{ text: '', w: 0 }];
  }

  /* ------------------------------------------------------------ *
   * A sample workbook (used by "Try a sample" and the checks)
   * ------------------------------------------------------------ */
  async function sampleXlsx(opts) {
    opts = opts || {};
    const fflate = await PW.lib('fflate'), u = (s) => fflate.strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + s);
    const NSM = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const L = colLetters;
    const cell = (r, c, v, s) => { const a = L(c) + (r + 1), st = s ? ' s="' + s + '"' : ''; return typeof v === 'number' ? '<c r="' + a + '"' + st + '><v>' + v + '</v></c>' : v == null ? '<c r="' + a + '"' + st + '/>' : '<c r="' + a + '"' + st + ' t="inlineStr"><is><t xml:space="preserve">' + esc(v) + '</t></is></c>'; };
    const row = (r, list, ht) => '<row r="' + (r + 1) + '"' + (ht ? ' ht="' + ht + '" customHeight="1"' : '') + '>' + list.join('') + '</row>';
    // Budget: title merged across, a header with a fill, money, a total with a top border, wrapped notes
    const budget = [
      row(0, [cell(0, 0, 'Monthly budget', 1)], 24),
      row(1, [cell(1, 0, 'Item', 2), cell(1, 1, 'Planned', 2), cell(1, 2, 'Spent', 2), cell(1, 3, 'Notes', 2)]),
      row(2, [cell(2, 0, 'Rent'), cell(2, 1, 1500, 3), cell(2, 2, 1500, 3), cell(2, 3, 'Paid on the first of the month by bank transfer', 5)]),
      row(3, [cell(3, 0, 'Groceries'), cell(3, 1, 450, 3), cell(3, 2, 512.4, 3), cell(3, 3, 'Over by a little', 6)]),
      row(4, [cell(4, 0, 'Transport'), cell(4, 1, 160, 3), cell(4, 2, 120, 3)]),
      row(5, [cell(5, 0, 'Fun'), cell(5, 1, 200, 3), cell(5, 2, 245, 3)]),
      row(6, [cell(6, 0, 'Total', 2), cell(6, 1, 2310, 4), cell(6, 2, 2377.4, 4)]),
    ].join('');
    const wide = [row(0, Array.from({ length: 40 }, (_, c) => cell(0, c, 'Col ' + L(c), 2)))].concat(Array.from({ length: 20 }, (_, r) => row(r + 1, Array.from({ length: 40 }, (_, c) => cell(r + 1, c, (r + 1) * 100 + c))))).join('');
    const long = [row(0, [cell(0, 0, 'Row', 2), cell(0, 1, 'Name', 2), cell(0, 2, 'Amount', 2)])].concat(Array.from({ length: 150 }, (_, r) => row(r + 1, [cell(r + 1, 0, r + 1), cell(r + 1, 1, 'Line item ' + (r + 1)), cell(r + 1, 2, (r + 1) * 3.5, 3)]))).join('');
    const sheets = [
      ['Budget', '<cols><col min="1" max="1" width="18" customWidth="1"/><col min="2" max="3" width="12" customWidth="1"/><col min="4" max="4" width="22" customWidth="1"/></cols><sheetData>' + budget + '</sheetData><mergeCells count="1"><mergeCell ref="A1:D1"/></mergeCells>'],
      ['Wide', '<sheetData>' + wide + '</sheetData>'],
      ['Long', '<cols><col min="2" max="2" width="20" customWidth="1"/></cols><sheetData>' + long + '</sheetData>'],
      ['Secret', '<sheetData>' + row(0, [cell(0, 0, 'Hidden sheet text')]) + '</sheetData>'],
    ];
    const names = opts.printArea ? '<definedNames><definedName name="_xlnm.Print_Area" localSheetId="0">Budget!$A$1:$C$4</definedName></definedNames>' : '';
    const files = {
      '[Content_Types].xml': u('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' + sheets.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'),
      '_rels/.rels': u('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
      'xl/workbook.xml': u('<workbook ' + NSM + '><sheets>' + sheets.map(([n], i) => '<sheet name="' + n + '" sheetId="' + (i + 1) + '"' + (n === 'Secret' ? ' state="hidden"' : '') + ' r:id="rId' + (i + 1) + '"/>').join('') + '</sheets>' + names + '</workbook>'),
      'xl/_rels/workbook.xml.rels': u('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'),
      'xl/styles.xml': u('<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/></numFmts><fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="16"/><color rgb="FF1F4E79"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><i/><u/><sz val="11"/><color rgb="FFC0392B"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDDEBF7"/></patternFill></fill></fills><borders count="2"><border/><border><top style="thin"><color rgb="FF000000"/></top><bottom style="double"><color rgb="FF000000"/></bottom></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="7"><xf/><xf fontId="1" applyFont="1"><alignment horizontal="center"/></xf><xf fontId="2" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="164" fontId="2" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1"/><xf applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf fontId="3" applyFont="1"/></cellXfs></styleSheet>'),
    };
    sheets.forEach(([, body], i) => { files['xl/worksheets/sheet' + (i + 1) + '.xml'] = u('<worksheet ' + NSM + '>' + body + '</worksheet>'); });
    return new File([fflate.zipSync(files)], 'sample-workbook.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  /* ------------------------------------------------------------ *
   * The tool
   * ------------------------------------------------------------ */
  function mount(root) {
    const o = Object.assign({}, DEFAULTS, PW.store.get('opts:excel-to-pdf', {}));
    const save = PW.debounce(() => PW.store.set('opts:excel-to-pdf', Object.assign({}, o, { sheet: 0 })), 300);
    let book = null, result = null, version = 0;
    const api = {};
    const ready = PW.loadScript(PDFKIT).then(() => {
      const K = PW.pdfKit;
      let thumbs, info, dl, panel, notesEl;
      const sheetOptions = () => (book ? book.sheets.map((s, i) => [i, s.name + (s.hidden ? ' (hidden)' : '')]) : [[0, 'First sheet']]);
      const render = async () => {
        if (!book) return;
        const v = ++version;
        info.textContent = 'Building the PDF…';
        let r;
        try { r = await toPdf(book, o); } catch (e) { if (v !== version) return; result = null; PW.clear(thumbs).appendChild(PW.ui.error(e.message)); info.textContent = ''; PW.clear(notesEl); return; }
        if (v !== version) return;
        result = r;
        const n = [];
        n.push(K.plural(r.pages, 'page') + ' from ' + K.plural(r.sheets.length, 'sheet') + ' (' + r.sheets.join(', ') + ')');
        info.textContent = n.join(' · ');
        PW.clear(notesEl);
        const say = (t) => notesEl.appendChild(h('li', null, t));
        r.notes.scaled.forEach((x) => say(x.name + ' is printed at ' + x.pct + '% so it fits.'));
        if (r.notes.empty.length) say('Left out because empty: ' + r.notes.empty.join(', ') + '.');
        if (r.notes.hiddenRows) say(K.plural(r.notes.hiddenRows, 'hidden row') + ' left out, as when printing.');
        const hiddenSheets = book.sheets.filter((s) => s.hidden).length;
        if (hiddenSheets && o.which === 'all' && !o.hidden) say(K.plural(hiddenSheets, 'hidden sheet') + ' left out. Turn on "Include hidden sheets" to print them.');
        if (book.pictures) say('Pictures and charts inside the sheets are not drawn in the PDF.');
        if (book.sheets.some((s) => s.cut)) say('Very large sheets are printed up to row ' + MAX_ROWS + ' and column ' + colLetters(MAX_COLS - 1) + '.');
        PW.clear(thumbs);
        try {
          const vdoc = await K.openView(r.bytes);
          for (let p = 1; p <= Math.min(12, r.pages); p++) { if (v !== version) return; thumbs.appendChild(h('figure', null, await K.thumb(vdoc, p, 300), h('figcaption', null, 'Page ' + p))); }
          if (r.pages > 12) thumbs.appendChild(h('p', { class: 'panel-note' }, 'The first 12 pages are shown. All ' + r.pages + ' are in the PDF.'));
        } catch (e) { thumbs.appendChild(h('p', null, 'Previews are not available here, but the PDF is ready.')); }
      };
      const renderSoon = PW.debounce(() => render(), 250);
      const sh = PW.shell(root, {
        mode: 'file', accept: ACCEPT, stage: false, icon: 'sheet', resetLabel: 'spreadsheet', chooseLabel: 'Choose an Excel or CSV file',
        title: 'Drop a spreadsheet (.xlsx, .xls, .ods or .csv)', hint: 'It becomes a PDF the way it would print. The file is read here and never uploaded.', sample: { name: 'Sample workbook' },
        onReady(s) {
          thumbs = h('div', { class: 'grid-out' }); info = h('p', { class: 'panel-note' }); notesEl = h('ul', { class: 'panel-note' });
          s.main.appendChild(h('div', { class: 'out-card' }, h('h3', null, 'Pages'), notesEl, thumbs));
          panel = PW.ui.panel([
            { type: 'section', label: 'Sheets' },
            { type: 'seg', key: 'which', label: 'Print', options: [['all', 'All sheets'], ['one', 'One sheet']] },
            { type: 'select', key: 'sheet', label: 'Sheet', options: sheetOptions, when: (st) => st.which === 'one' },
            { type: 'toggle', key: 'hidden', label: 'Include hidden sheets', when: (st) => st.which === 'all' },
            { type: 'toggle', key: 'printArea', label: 'Use the print area', hint: 'When the file has a print area set, print just that part.' },
            { type: 'section', label: 'Page' },
            { type: 'select', key: 'paper', label: 'Paper', options: K.PAPER_OPTIONS },
            { type: 'seg', key: 'orient', label: 'Orientation', options: [['auto', 'Auto'], ['portrait', 'Portrait'], ['landscape', 'Landscape']], hint: 'Auto turns the page sideways for wide sheets.' },
            { type: 'seg', key: 'margins', label: 'Margins', options: [['narrow', 'Narrow'], ['normal', 'Normal'], ['wide', 'Wide']] },
            { type: 'section', label: 'Fit' },
            { type: 'seg', key: 'fit', label: 'Size', options: [['width', 'Fit columns'], ['page', 'One page'], ['none', 'Actual'], ['custom', 'Custom']] },
            { type: 'note', text: () => ({ width: 'All columns fit across the page; long sheets go on to more pages.', page: 'Each sheet is shrunk onto a single page.', none: 'Printed at full size; wide sheets go across more pages.', custom: 'Pick the size yourself.' })[o.fit] || '' },
            { type: 'slider', key: 'scale', label: 'Size', min: 10, max: 200, unit: '%', reset: 100, when: (st) => st.fit === 'custom' },
            { type: 'section', label: 'Look' },
            { type: 'toggle', key: 'grid', label: 'Gridlines' },
            { type: 'toggle', key: 'headings', label: 'Row numbers and column letters' },
            { type: 'toggle', key: 'repeat', label: 'Repeat the top row on every page', hint: 'Handy when the first row holds the column names.' },
            { type: 'toggle', key: 'center', label: 'Center on the page' },
            { type: 'toggle', key: 'header', label: 'Sheet name at the top' },
            { type: 'toggle', key: 'numbers', label: 'Page numbers' },
          ], o, () => { save(); renderSoon(); });
          s.panelBody.appendChild(panel);
          dl = h('button', { type: 'button', class: 'btn btn-block btn-primary btn-download', onClick: () => download() }, PW.icon('download', 18), h('span', null, 'Download PDF'));
          s.footer.appendChild(h('div', { class: 'export' }, info, dl));
        },
        async onLoad(files) {
          const f = files[0];
          result = null; book = null; PW.clear(thumbs); PW.clear(notesEl); info.textContent = 'Reading the spreadsheet…';
          try { book = await readBook(f); }
          catch (e) { PW.clear(thumbs).appendChild(PW.ui.error(e.message)); info.textContent = ''; return; }
          if (o.sheet >= book.sheets.length) o.sheet = 0;
          panel.refresh();
          await render();
        },
        onReset() { book = null; result = null; version++; },
      });
      const baseLoad = sh.load;
      sh.load = async (files, smp) => baseLoad(smp ? [await sampleXlsx()] : files, null);
      async function download() {
        if (!book) return;
        if (!result) await render();
        if (result) PW.download(new Blob([result.bytes], { type: 'application/pdf' }), K.fileName(book.base, '', 'pdf'));
      }
      Object.assign(api, { _load: (f, s) => sh.load(f, s), opts: o, render, download, refresh: () => panel.refresh() });
      Object.defineProperty(api, 'book', { get: () => book });
      Object.defineProperty(api, 'result', { get: () => result });
      return api;
    });
    api.ready = ready;
    api.load = async (f, s) => (await ready)._load(f, s);
    return api;
  }

  PW.define('excel-to-pdf', {
    mountWait: 1500,
    mount, readBook, toPdf, sampleXlsx, DEFAULTS,
    async selfTest(t) {
      await PW.loadScript(PDFKIT);
      const K = PW.pdfKit, L = await K.lib(), out = [];
      const add = (name, ok, info) => out.push({ name, ok: !!ok, info: info == null ? undefined : String(info) });
      const vk = await K.view(); void vk;
      const textOf = async (bytes) => { const v = await K.openView(bytes), all = []; for (let p = 1; p <= v.numPages; p++) { const tc = await (await v.getPage(p)).getTextContent(); all.push(tc.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ')); } return all; };
      const book = await readBook(await sampleXlsx());
      const b0 = book.sheets[0], cellAt = (sh, a) => { const p = a.match(/^([A-Z]+)(\d+)$/); let c = 0; for (const ch of p[1]) c = c * 26 + ch.charCodeAt(0) - 64; return sh.cells.get((+p[2] - 1) * MAX_COLS + c - 1); };
      add('reads sheets, the hidden one, values as shown and the cell formats',
        book.sheets.map((s) => s.name).join(',') === 'Budget,Wide,Long,Secret' && book.sheets[3].hidden && !b0.hidden
        && cellAt(b0, 'B3').text === '$1,500.00' && cellAt(b0, 'A1').st.b && cellAt(b0, 'A1').st.h === 'center' && cellAt(b0, 'A2').st.fill === 'DDEBF7' && cellAt(b0, 'D3').st.wrap && cellAt(b0, 'B7').st.border.top && cellAt(b0, 'D4').st.u && b0.merges.length === 1,
        [cellAt(b0, 'B3').text, cellAt(b0, 'A2').st.fill, JSON.stringify(cellAt(b0, 'B7').st.border)].join(' | '));
      // defaults: every visible sheet, gridlines, fit columns
      const r1 = await toPdf(book, {});
      const pdf1 = await L.PDFDocument.load(r1.bytes), t1 = await textOf(r1.bytes);
      add('all visible sheets are printed and the hidden one is left out', r1.sheets.join(',') === 'Budget,Wide,Long' && !t1.join(' ').includes('Hidden sheet text'), r1.sheets.join(',') + ' · ' + r1.pages + ' pages');
      add('the text is real, selectable text with the number formats', /Monthly budget/.test(t1[0]) && /\$1,500\.00/.test(t1[0]) && /\$2,377\.40/.test(t1[0]) && /Paid on the first/.test(t1[0]), t1[0].slice(0, 160));
      // wide sheet: fit columns gives one page across, turned sideways; actual size splits the columns
      const wideIdx = r1.sheets.indexOf('Wide'), widePage = pdf1.getPage(1);
      add('a wide sheet fits its columns on a sideways page', widePage.getWidth() > widePage.getHeight() && /Col AN/.test(t1[1]) && /Col A\b/.test(t1[1]), Math.round(widePage.getWidth()) + 'x' + Math.round(widePage.getHeight()) + ' · ' + wideIdx);
      const r2 = await toPdf(book, { which: 'one', sheet: 1, fit: 'none', orient: 'portrait' }), t2 = await textOf(r2.bytes);
      add('at actual size the extra columns go on to more pages', r2.pages >= 3 && /Col A\b/.test(t2[0]) && !/Col AN/.test(t2[0]) && /Col AN/.test(t2[t2.length - 1]), r2.pages + ' pages');
      // long sheet: more pages, the top row repeats
      const r3 = await toPdf(book, { which: 'one', sheet: 2 }), t3 = await textOf(r3.bytes);
      add('a long sheet goes on to more pages with the top row repeated', r3.pages >= 2 && /Row Name Amount/.test(t3[1]) && /Line item 150/.test(t3[t3.length - 1]) && /Page 2 of/.test(t3[1]), r3.pages + ' pages [' + [/Row Name Amount/.test(t3[1]), /Line item 150/.test(t3[t3.length - 1]), /Page 2 of/.test(t3[1])].join(',') + '] · ' + JSON.stringify(t3[1].slice(0, 60)) + ' … last page: ' + t3[t3.length - 1].slice(-90));
      const r3b = await toPdf(book, { which: 'one', sheet: 2, repeat: false }), t3b = await textOf(r3b.bytes);
      add('the top row can stay on the first page only', !/Row Name Amount/.test(t3b[1]));
      // one page per sheet
      const r4 = await toPdf(book, { fit: 'page' });
      add('"One page" puts each sheet on a single page', r4.pages === 3, r4.pages + ' pages');
      // the hidden sheet when asked, and a print area
      const r5 = await toPdf(book, { hidden: true }), t5 = await textOf(r5.bytes);
      add('hidden sheets print when asked', t5.join(' ').includes('Hidden sheet text'), r5.sheets.join(',') + ' · last page: ' + t5[t5.length - 1].slice(0, 80));
      const pa = await readBook(await sampleXlsx({ printArea: true })), r6 = await toPdf(pa, { which: 'one', sheet: 0 }), t6 = await textOf(r6.bytes);
      const r6b = await toPdf(pa, { which: 'one', sheet: 0, printArea: false }), t6b = await textOf(r6b.bytes);
      add('the print area set in the file is used, and can be turned off', !!pa.sheets[0].printArea && /Groceries/.test(t6[0]) && !/Transport/.test(t6[0]) && !/Notes/.test(t6[0]) && /Transport/.test(t6b[0]), t6[0].slice(0, 120));
      // headings, paper
      const r7 = await toPdf(book, { which: 'one', sheet: 0, headings: true, paper: 'letter', orient: 'portrait' }), p7 = (await L.PDFDocument.load(r7.bytes)).getPage(0), t7 = await textOf(r7.bytes);
      add('row numbers, column letters and US Letter paper', Math.round(p7.getWidth()) === 612 && Math.round(p7.getHeight()) === 792 && /\bA\b/.test(t7[0]) && /\bD\b/.test(t7[0]), Math.round(p7.getWidth()) + 'x' + Math.round(p7.getHeight()));
      // CSV
      const csv = await readBook(new File(['Name,Score\nAda,99\nBo,87\n'], 'scores.csv', { type: 'text/csv' })), r8 = await toPdf(csv, {}), t8 = await textOf(r8.bytes);
      add('CSV files work too', r8.pages === 1 && /Ada/.test(t8[0]) && /99/.test(t8[0]), t8[0]);
      let bad = ''; try { await readBook(new File([new Uint8Array([1, 2, 3, 4])], 'x.xlsx')); } catch (e) { bad = e.message; }
      add('a file that is not a spreadsheet gets a plain message', /not a spreadsheet|could not be read/.test(bad), bad);
      // the tool itself
      const root = document.createElement('div'); document.body.appendChild(root);
      const api = mount(root); await api.ready; await api.load(null, true);
      for (let i = 0; i < 40 && !api.result; i++) await new Promise((r) => setTimeout(r, 100));
      const n0 = t.downloads ? t.downloads.length : 0; await api.download();
      const d = t.downloads ? t.downloads[n0] : null;
      add('UI: the sample turns into a PDF that downloads', !!api.result && api.result.pages >= 3 && !!root.querySelector('.btn-download') && (!t.downloads || (d && /sample-workbook\.pdf$/.test(d.name))), (api.result ? api.result.pages + ' pages' : 'no pdf: ' + root.textContent.slice(0, 160)) + (d ? ' · ' + d.name : ''));
      root.remove();
      return out;
    },
  });
})(window.PW);
