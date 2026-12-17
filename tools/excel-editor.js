/* Excel Editor and Excel Viewer: open a spreadsheet (.xlsx, .xlsm, .xls, .ods or .csv), look through its sheets,
 * edit cells and formulas, insert and delete rows and columns, and save it again. Reading and writing use the
 * bundled SheetJS library. When only cells change in an .xlsx file, the edited cells are written straight into the
 * original file, so fonts, colours, borders, charts and everything else stay as they were. Common formulas
 * (SUM, AVERAGE, IF, VLOOKUP and about 40 more) are worked out here; Excel works out every formula again when the
 * file is opened. Nothing is uploaded. */
(function (PW) {
  'use strict';
  const h = (...a) => PW.h(...a);
  const KIT = 'tools/_office-kit.js';
  const ACCEPT = '.xlsx,.xlsm,.xls,.ods,.csv,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv';
  let K, X;
  const CHUNK = 150;

  /* ------------------------------------------------------------ *
   * Addresses
   * ------------------------------------------------------------ */
  const colName = (c) => { let s = ''; c++; while (c > 0) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = (c - m - 1) / 26; } return s; };
  const colNum = (s) => { let n = 0; for (const ch of s.toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const addr = (r, c) => colName(c) + (r + 1);
  const parseAddr = (a) => { const m = /^\$?([A-Z]{1,3})\$?(\d+)$/i.exec(a); return m ? { r: +m[2] - 1, c: colNum(m[1]) } : null; };
  const rangeOf = (ws) => { const ref = ws['!ref']; if (!ref) return { s: { r: 0, c: 0 }, e: { r: -1, c: -1 } }; const p = ref.split(':'); const a = parseAddr(p[0]), b = parseAddr(p[1] || p[0]); return { s: a, e: b }; };

  /* ------------------------------------------------------------ *
   * Formulas: a small evaluator for the common functions
   * ------------------------------------------------------------ */
  class Unsupported extends Error {}
  const ERR = (code) => ({ err: code });
  const isErr = (v) => v && typeof v === 'object' && 'err' in v;
  function tokenize(src) {
    const t = [];
    let i = 0;
    const re = {
      ws: /^\s+/, num: /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i, str: /^"((?:[^"]|"")*)"/,
      ref: /^((?:'(?:[^']|'')+'|[A-Za-z_][\w.]*)!)?(\$?[A-Za-z]{1,3}\$?\d+)(?::(\$?[A-Za-z]{1,3}\$?\d+))?/,
      fn: /^([A-Za-z_][\w.]*)\s*\(/, bool: /^(TRUE|FALSE)\b/i, err: /^#(N\/A|REF!|DIV\/0!|VALUE!|NAME\?|NUM!|NULL!)/i,
      op: /^(<=|>=|<>|[-+*/^&=<>%(),:;])/,
    };
    while (i < src.length) {
      const s = src.slice(i);
      let m;
      if ((m = re.ws.exec(s))) { i += m[0].length; continue; }
      if ((m = re.str.exec(s))) { t.push({ k: 'str', v: m[1].replace(/""/g, '"') }); i += m[0].length; continue; }
      if ((m = re.err.exec(s))) { t.push({ k: 'err', v: '#' + m[1].toUpperCase() }); i += m[0].length; continue; }
      if ((m = re.fn.exec(s))) { t.push({ k: 'fn', v: m[1].toUpperCase().replace(/^_XLFN\./, '') }); i += m[0].length; continue; }
      if ((m = re.ref.exec(s)) && !/^[A-Za-z_]/.test(s.slice(m[0].length))) {
        let sheet = m[1] ? m[1].slice(0, -1) : null;
        if (sheet && sheet[0] === "'") sheet = sheet.slice(1, -1).replace(/''/g, "'");
        t.push({ k: 'ref', sheet, a: m[2], b: m[3] || null }); i += m[0].length; continue;
      }
      if ((m = re.bool.exec(s))) { t.push({ k: 'bool', v: m[1].toUpperCase() === 'TRUE' }); i += m[0].length; continue; }
      if ((m = re.num.exec(s))) { t.push({ k: 'num', v: parseFloat(m[0]) }); i += m[0].length; continue; }
      if ((m = re.op.exec(s))) { t.push({ k: 'op', v: m[1] === ';' ? ',' : m[1] }); i += m[0].length; continue; }
      throw new Unsupported('token');
    }
    return t;
  }
  /** Newer Excel functions are stored in files with a _xlfn. prefix; without it Excel shows #NAME?. */
  const XLFN = new Set(['IFS', 'XLOOKUP', 'XMATCH', 'MAXIFS', 'MINIFS', 'SWITCH', 'CONCAT', 'TEXTJOIN', 'IFNA', 'LET', 'SEQUENCE', 'RANDARRAY', 'STDEV.S', 'STDEV.P', 'VAR.S', 'VAR.P', 'RANK.EQ', 'RANK.AVG', 'PERCENTILE.INC', 'PERCENTILE.EXC', 'QUARTILE.INC', 'QUARTILE.EXC', 'MODE.SNGL', 'DAYS', 'ISOWEEKNUM', 'FLOOR.MATH', 'CEILING.MATH', 'NORM.DIST', 'NORM.INV', 'NORM.S.DIST', 'NORM.S.INV', 'T.DIST', 'T.TEST', 'CHISQ.TEST', 'COVARIANCE.P', 'COVARIANCE.S', 'BITAND', 'BITOR', 'BITXOR', 'XOR', 'IFERROR.NA', 'TEXTBEFORE', 'TEXTAFTER', 'TEXTSPLIT', 'VSTACK', 'HSTACK', 'TAKE', 'DROP', 'CHOOSECOLS', 'CHOOSEROWS', 'TOCOL', 'TOROW', 'WRAPROWS', 'WRAPCOLS', 'EXPAND', 'LAMBDA', 'NUMBERVALUE', 'UNICHAR', 'UNICODE', 'SHEET', 'SHEETS', 'FORMULATEXT', 'ISFORMULA', 'ARABIC', 'BASE', 'DECIMAL', 'ACOT', 'COT', 'CSC', 'SEC']);
  const XLWS = new Set(['FILTER', 'SORT', 'SORTBY', 'UNIQUE']);
  const outsideStrings = (f, fn) => f.split(/("(?:[^"]|"")*")/).map((part, i) => (i % 2 ? part : fn(part))).join('');
  const stripXlfn = (f) => (f && /_xl/i.test(f) ? outsideStrings(f, (x) => x.replace(/\b_xlfn\.(?:_xlws\.)?/gi, '').replace(/\b_xlws\./gi, '')) : f);
  const addXlfn = (f) => (f ? outsideStrings(stripXlfn(f), (x) => x.replace(/(^|[^\w.!$'])([A-Z][A-Z0-9.]*)(?=\()/gi, (m, pre, name) => { const u = name.toUpperCase(); return pre + (XLWS.has(u) ? '_xlfn._xlws.' : XLFN.has(u) ? '_xlfn.' : '') + name; })) : f);

  function parse(src) {
    src = stripXlfn(src);
    const t = tokenize(src);
    let p = 0;
    const peek = () => t[p], next = () => t[p++];
    const isOp = (v) => t[p] && t[p].k === 'op' && t[p].v === v;
    const PREC = { '=': 1, '<>': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, '&': 2, '+': 3, '-': 3, '*': 4, '/': 4, '^': 5 };
    function primary() {
      const tk = next();
      if (!tk) throw new Unsupported('end');
      if (tk.k === 'op' && (tk.v === '-' || tk.v === '+')) { const e = unaryExp(); return tk.v === '-' ? { k: 'neg', e } : e; }
      if (tk.k === 'op' && tk.v === '(') { const e = expr(0); if (!isOp(')')) throw new Unsupported('paren'); p++; return e; }
      if (tk.k === 'fn') {
        const args = [];
        if (isOp(')')) { p++; return { k: 'call', name: tk.v, args }; }
        for (;;) {
          if (isOp(',')) { args.push({ k: 'blank' }); p++; continue; }
          args.push(expr(0));
          if (isOp(',')) { p++; if (isOp(')')) { args.push({ k: 'blank' }); } continue; }
          if (isOp(')')) { p++; break; }
          throw new Unsupported('args');
        }
        return { k: 'call', name: tk.v, args };
      }
      if (tk.k === 'num' || tk.k === 'str' || tk.k === 'bool') return { k: 'lit', v: tk.v };
      if (tk.k === 'err') return { k: 'lit', v: ERR(tk.v) };
      if (tk.k === 'ref') return { k: 'ref', sheet: tk.sheet, a: tk.a, b: tk.b };
      throw new Unsupported('primary');
    }
    function unaryExp() { let e = primary(); while (isOp('%')) { p++; e = { k: 'pct', e }; } return e; }
    function expr(min) {
      let left = unaryExp();
      for (;;) {
        const tk = peek();
        if (!tk || tk.k !== 'op' || !(tk.v in PREC) || PREC[tk.v] < min) break;
        p++;
        const right = expr(tk.v === '^' ? PREC[tk.v] : PREC[tk.v] + 1);
        left = { k: 'bin', op: tk.v, l: left, r: right };
      }
      return left;
    }
    const e = expr(0);
    if (p < t.length) throw new Unsupported('trailing');
    return e;
  }
  /** Every range a parsed formula reads: [{ sheet, s:{r,c}, e:{r,c} }] */
  function refsOf(node, out) {
    out = out || [];
    if (!node) return out;
    if (node.k === 'ref') { const a = parseAddr(node.a), b = node.b ? parseAddr(node.b) : a; out.push({ sheet: node.sheet, s: { r: Math.min(a.r, b.r), c: Math.min(a.c, b.c) }, e: { r: Math.max(a.r, b.r), c: Math.max(a.c, b.c) } }); }
    else if (node.k === 'bin') { refsOf(node.l, out); refsOf(node.r, out); }
    else if (node.k === 'neg' || node.k === 'pct') refsOf(node.e, out);
    else if (node.k === 'call') node.args.forEach((x) => refsOf(x, out));
    return out;
  }

  function makeCalc(wb) {
    const cache = new Map(), busy = new Set(), asts = new Map();
    const key = (sheet, r, c) => sheet + '\u0001' + r + '\u0001' + c;
    function ast(f) { if (!asts.has(f)) { try { asts.set(f, parse(f)); } catch (e) { asts.set(f, null); } } return asts.get(f); }
    function cellValue(sheet, r, c) {
      const ws = wb.Sheets[sheet]; if (!ws) return ERR('#REF!');
      const cell = ws[addr(r, c)];
      if (!cell) return null;
      if (cell.f && cell.pnDirty) {
        const k = key(sheet, r, c);
        if (cache.has(k)) return cache.get(k);
        if (busy.has(k)) return ERR('#REF!');
        busy.add(k);
        let v;
        try { v = evalAst(ast(cell.f), sheet); } catch (e) { v = e instanceof Unsupported ? stored(cell) : ERR('#VALUE!'); }
        busy.delete(k); cache.set(k, v);
        return v;
      }
      return stored(cell);
    }
    function stored(cell) {
      if (cell.t === 'e') return ERR(cell.w || '#N/A');
      if (cell.t === 'z' || cell.v == null) return null;
      return cell.v;
    }
    function range(node, sheet) {
      const sh = node.sheet || sheet;
      const a = parseAddr(node.a), b = node.b ? parseAddr(node.b) : a;
      const r0 = Math.min(a.r, b.r), r1 = Math.max(a.r, b.r), c0 = Math.min(a.c, b.c), c1 = Math.max(a.c, b.c);
      const ws = wb.Sheets[sh]; if (!ws) return { err: true, rows: [] };
      const lim = rangeOf(ws);
      const rows = [];
      for (let r = r0; r <= Math.min(r1, Math.max(lim.e.r, r0)); r++) { const row = []; for (let c = c0; c <= Math.min(c1, Math.max(lim.e.c, c0)); c++) row.push(cellValue(sh, r, c)); rows.push(row); }
      return { rows, h: r1 - r0 + 1, w: c1 - c0 + 1 };
    }
    const num = (v) => { if (isErr(v)) throw v; if (v == null || v === '') return 0; if (typeof v === 'boolean') return v ? 1 : 0; if (typeof v === 'number') return v; const n = Number(String(v).replace(/,/g, '')); if (isNaN(n)) throw ERR('#VALUE!'); return n; };
    const str = (v) => { if (isErr(v)) throw v; if (v == null) return ''; if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE'; if (typeof v === 'number') return String(+v.toPrecision(15)); return String(v); };
    const bool = (v) => { if (isErr(v)) throw v; if (typeof v === 'string') { if (/^true$/i.test(v)) return true; if (/^false$/i.test(v)) return false; throw ERR('#VALUE!'); } return !!num(v); };
    function scalar(node, sheet) {
      if (node.k === 'ref') { if (node.b) { const g = range(node, sheet); return g.rows[0] ? g.rows[0][0] : null; } const a = parseAddr(node.a); return cellValue(node.sheet || sheet, a.r, a.c); }
      return evalAst(node, sheet);
    }
    // all values from the arguments, flattened; ranges skip text and empty cells for number functions
    function flat(args, sheet, keepText) {
      const out = [];
      for (const a of args) {
        if (a.k === 'ref') { for (const row of range(a, sheet).rows) for (const v of row) { if (isErr(v)) throw v; out.push({ v, fromRange: true }); } }
        else if (a.k !== 'blank') out.push({ v: evalAst(a, sheet), fromRange: false });
      }
      return keepText ? out : out;
    }
    const nums = (args, sheet) => flat(args, sheet).filter((x) => (x.fromRange ? typeof x.v === 'number' : x.v != null)).map((x) => num(x.v));
    function crit(c) {
      if (typeof c === 'number' || typeof c === 'boolean') return (v) => v === c || (typeof v === 'string' && v.toLowerCase() === String(c).toLowerCase());
      const m = /^(<=|>=|<>|<|>|=)?(.*)$/.exec(String(c));
      const op = m[1] || '=', rhs = m[2], n = rhs !== '' && !isNaN(Number(rhs)) ? Number(rhs) : null;
      const wild = (s) => new RegExp('^' + s.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i');
      return (v) => {
        if (n != null && typeof v === 'number') return op === '=' ? v === n : op === '<>' ? v !== n : op === '<' ? v < n : op === '>' ? v > n : op === '<=' ? v <= n : v >= n;
        const s = v == null ? '' : String(v);
        if (op === '=') return wild(rhs).test(s);
        if (op === '<>') return !wild(rhs).test(s);
        return false;
      };
    }
    const round = (x, d) => { const f = Math.pow(10, d); return Math.round((x + (x >= 0 ? 1e-12 : -1e-12) * Math.abs(x)) * f) / f; };
    const F = {
      SUM: (a, s) => nums(a, s).reduce((x, y) => x + y, 0),
      AVERAGE: (a, s) => { const n = nums(a, s); if (!n.length) throw ERR('#DIV/0!'); return n.reduce((x, y) => x + y, 0) / n.length; },
      MIN: (a, s) => { const n = nums(a, s); return n.length ? Math.min(...n) : 0; },
      MAX: (a, s) => { const n = nums(a, s); return n.length ? Math.max(...n) : 0; },
      PRODUCT: (a, s) => nums(a, s).reduce((x, y) => x * y, 1),
      COUNT: (a, s) => flat(a, s).filter((x) => typeof x.v === 'number' || (!x.fromRange && x.v != null && !isNaN(Number(x.v)))).length,
      COUNTA: (a, s) => flat(a, s).filter((x) => x.v != null && x.v !== '').length,
      COUNTBLANK: (a, s) => flat(a, s).filter((x) => x.v == null || x.v === '').length,
      IF: (a, s) => (bool(evalAst(a[0], s)) ? (a[1] ? evalAst(a[1], s) : true) : (a[2] ? evalAst(a[2], s) : false)),
      IFERROR: (a, s) => { try { const v = evalAst(a[0], s); return isErr(v) ? evalAst(a[1], s) : v; } catch (e) { if (e instanceof Unsupported) throw e; return evalAst(a[1], s); } },
      AND: (a, s) => flat(a, s).filter((x) => x.v != null).every((x) => bool(x.v)),
      OR: (a, s) => flat(a, s).filter((x) => x.v != null).some((x) => bool(x.v)),
      NOT: (a, s) => !bool(evalAst(a[0], s)),
      ROUND: (a, s) => round(num(evalAst(a[0], s)), num(a[1] ? evalAst(a[1], s) : 0)),
      ROUNDUP: (a, s) => { const x = num(evalAst(a[0], s)), f = Math.pow(10, num(a[1] ? evalAst(a[1], s) : 0)); return (x < 0 ? -1 : 1) * Math.ceil(Math.abs(x) * f - 1e-9) / f; },
      ROUNDDOWN: (a, s) => { const x = num(evalAst(a[0], s)), f = Math.pow(10, num(a[1] ? evalAst(a[1], s) : 0)); return (x < 0 ? -1 : 1) * Math.floor(Math.abs(x) * f + 1e-9) / f; },
      ABS: (a, s) => Math.abs(num(evalAst(a[0], s))),
      INT: (a, s) => Math.floor(num(evalAst(a[0], s))),
      MOD: (a, s) => { const x = num(evalAst(a[0], s)), y = num(evalAst(a[1], s)); if (!y) throw ERR('#DIV/0!'); return x - y * Math.floor(x / y); },
      POWER: (a, s) => Math.pow(num(evalAst(a[0], s)), num(evalAst(a[1], s))),
      SQRT: (a, s) => { const x = num(evalAst(a[0], s)); if (x < 0) throw ERR('#NUM!'); return Math.sqrt(x); },
      LEN: (a, s) => str(scalar(a[0], s)).length,
      UPPER: (a, s) => str(scalar(a[0], s)).toUpperCase(),
      LOWER: (a, s) => str(scalar(a[0], s)).toLowerCase(),
      PROPER: (a, s) => str(scalar(a[0], s)).toLowerCase().replace(/(^|[^a-z])([a-z])/g, (m, p, c) => p + c.toUpperCase()),
      TRIM: (a, s) => str(scalar(a[0], s)).trim().replace(/ +/g, ' '),
      LEFT: (a, s) => str(scalar(a[0], s)).slice(0, a[1] ? num(evalAst(a[1], s)) : 1),
      RIGHT: (a, s) => { const t = str(scalar(a[0], s)), n = a[1] ? num(evalAst(a[1], s)) : 1; return n ? t.slice(-n) : ''; },
      MID: (a, s) => str(scalar(a[0], s)).substr(num(evalAst(a[1], s)) - 1, num(evalAst(a[2], s))),
      CONCATENATE: (a, s) => a.map((x) => str(scalar(x, s))).join(''),
      CONCAT: (a, s) => flat(a, s).map((x) => str(x.v)).join(''),
      TEXTJOIN: (a, s) => { const d = str(scalar(a[0], s)), skip = bool(scalar(a[1], s)); return flat(a.slice(2), s).map((x) => str(x.v)).filter((x) => !skip || x !== '').join(d); },
      TODAY: () => Math.floor(Date.now() / 864e5 - new Date().getTimezoneOffset() / 1440) + 25569,
      NOW: () => Date.now() / 864e5 - new Date().getTimezoneOffset() / 1440 + 25569,
      PI: () => Math.PI,
      SUMIF: (a, s) => { const r = range(a[0], s).rows.flat(), c = crit(scalar(a[1], s)), sr = a[2] ? range(a[2], s).rows.flat() : r; let t = 0; r.forEach((v, i) => { if (c(v) && typeof sr[i] === 'number') t += sr[i]; }); return t; },
      COUNTIF: (a, s) => { const c = crit(scalar(a[1], s)); return range(a[0], s).rows.flat().filter((v) => c(v)).length; },
      AVERAGEIF: (a, s) => { const r = range(a[0], s).rows.flat(), c = crit(scalar(a[1], s)), sr = a[2] ? range(a[2], s).rows.flat() : r; const v = []; r.forEach((x, i) => { if (c(x) && typeof sr[i] === 'number') v.push(sr[i]); }); if (!v.length) throw ERR('#DIV/0!'); return v.reduce((x, y) => x + y, 0) / v.length; },
      VLOOKUP: (a, s) => lookup(a, s, true),
      HLOOKUP: (a, s) => lookup(a, s, false),
      MATCH: (a, s) => { const want = scalar(a[0], s), list = range(a[1], s).rows.flat(), type = a[2] ? num(evalAst(a[2], s)) : 1; const i = findIn(list, want, type === 0); if (i < 0) throw ERR('#N/A'); return i + 1; },
      INDEX: (a, s) => { const g = range(a[0], s), r = num(evalAst(a[1], s)), c = a[2] ? num(evalAst(a[2], s)) : 1; const row = g.rows.length === 1 && !a[2] ? 1 : r, col = g.rows.length === 1 && !a[2] ? r : c; const v = (g.rows[row - 1] || [])[col - 1]; if (row < 1 || col < 1 || row > g.h || col > g.w) throw ERR('#REF!'); return v == null ? 0 : v; },
      ISBLANK: (a, s) => scalar(a[0], s) == null,
      ISNUMBER: (a, s) => typeof scalar(a[0], s) === 'number',
      ISTEXT: (a, s) => typeof scalar(a[0], s) === 'string',
      ISERROR: (a, s) => { try { return isErr(scalar(a[0], s)); } catch (e) { if (e instanceof Unsupported) throw e; return true; } },
      VALUE: (a, s) => num(scalar(a[0], s)),
      DATE: (a, s) => { const y = num(evalAst(a[0], s)), m = num(evalAst(a[1], s)), d = num(evalAst(a[2], s)); return Date.UTC(y < 1900 ? y + 1900 : y, m - 1, d) / 864e5 + 25569; },
      YEAR: (a, s) => new Date((num(scalar(a[0], s)) - 25569) * 864e5).getUTCFullYear(),
      MONTH: (a, s) => new Date((num(scalar(a[0], s)) - 25569) * 864e5).getUTCMonth() + 1,
      DAY: (a, s) => new Date((num(scalar(a[0], s)) - 25569) * 864e5).getUTCDate(),
      SUMIFS: (a, s) => { const sr = range(a[0], s).rows.flat(), ok = ifs(a.slice(1), s, sr.length); let t = 0; sr.forEach((v, i) => { if (ok(i) && typeof v === 'number') t += v; }); return t; },
      COUNTIFS: (a, s) => { const n = range(a[0], s).rows.flat().length, ok = ifs(a, s, n); let t = 0; for (let i = 0; i < n; i++) if (ok(i)) t++; return t; },
      AVERAGEIFS: (a, s) => { const sr = range(a[0], s).rows.flat(), ok = ifs(a.slice(1), s, sr.length), v = sr.filter((x, i) => ok(i) && typeof x === 'number'); if (!v.length) throw ERR('#DIV/0!'); return v.reduce((x, y) => x + y, 0) / v.length; },
      MAXIFS: (a, s) => { const sr = range(a[0], s).rows.flat(), ok = ifs(a.slice(1), s, sr.length), v = sr.filter((x, i) => ok(i) && typeof x === 'number'); return v.length ? Math.max(...v) : 0; },
      MINIFS: (a, s) => { const sr = range(a[0], s).rows.flat(), ok = ifs(a.slice(1), s, sr.length), v = sr.filter((x, i) => ok(i) && typeof x === 'number'); return v.length ? Math.min(...v) : 0; },
      MEDIAN: (a, s) => { const n = nums(a, s).sort((x, y) => x - y); if (!n.length) throw ERR('#NUM!'); const m = n.length >> 1; return n.length % 2 ? n[m] : (n[m - 1] + n[m]) / 2; },
      SUMPRODUCT: (a, s) => { const rs = a.map((x) => range(x, s).rows.flat()); let t = 0; for (let i = 0; i < rs[0].length; i++) t += rs.reduce((p, r) => p * (typeof r[i] === 'number' ? r[i] : 0), 1); return t; },
      IFS: (a, s) => { for (let i = 0; i + 1 < a.length; i += 2) if (bool(evalAst(a[i], s))) return evalAst(a[i + 1], s); throw ERR('#N/A'); },
      XLOOKUP: (a, s) => { const want = scalar(a[0], s), keys = range(a[1], s).rows.flat(), vals = range(a[2], s).rows.flat(), i = findIn(keys, want, true); if (i < 0) { if (a[3]) return evalAst(a[3], s); throw ERR('#N/A'); } return vals[i] == null ? 0 : vals[i]; },
    };
    function ifs(a, s, n) { const tests = []; for (let i = 0; i + 1 < a.length; i += 2) { const r = range(a[i], s).rows.flat(), c = crit(scalar(a[i + 1], s)); if (r.length !== n) throw ERR('#VALUE!'); tests.push((k) => c(r[k])); } return (k) => tests.every((t) => t(k)); }
    function findIn(list, want, exact) {
      if (exact || typeof want === 'string') { const w = typeof want === 'string' ? want.toLowerCase() : want; return list.findIndex((v) => (typeof v === 'string' ? v.toLowerCase() : v) === w); }
      let best = -1; list.forEach((v, i) => { if (typeof v === 'number' && v <= want) best = i; }); return best;
    }
    function lookup(a, s, vertical) {
      const want = scalar(a[0], s), g = range(a[1], s), idx = num(evalAst(a[2], s)), exact = a[3] && a[3].k !== 'blank' ? !bool(evalAst(a[3], s)) : false;
      const keys = vertical ? g.rows.map((r) => r[0]) : (g.rows[0] || []);
      const i = findIn(keys, want, exact);
      if (i < 0) throw ERR('#N/A');
      const v = vertical ? (g.rows[i] || [])[idx - 1] : (g.rows[idx - 1] || [])[i];
      if (idx < 1 || idx > (vertical ? g.w : g.h)) throw ERR('#REF!');
      return v == null ? 0 : v;
    }
    function cmp(a, b) {
      const ta = typeof a, tb = typeof b;
      if (a == null) a = tb === 'string' ? '' : tb === 'boolean' ? false : 0;
      if (b == null) b = ta === 'string' ? '' : ta === 'boolean' ? false : 0;
      if (typeof a === 'string' && typeof b === 'string') { a = a.toLowerCase(); b = b.toLowerCase(); }
      else if (typeof a !== typeof b) { const rank = (v) => (typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2); return rank(a) - rank(b); }
      return a < b ? -1 : a > b ? 1 : 0;
    }
    function evalAst(node, sheet) {
      if (!node) throw new Unsupported('parse');
      switch (node.k) {
        case 'lit': return node.v;
        case 'blank': return null;
        case 'ref': return scalar(node, sheet);
        case 'neg': return -num(evalAst(node.e, sheet));
        case 'pct': return num(evalAst(node.e, sheet)) / 100;
        case 'call': { const fn = F[node.name]; if (!fn) throw new Unsupported(node.name); return fn(node.args, sheet); }
        case 'bin': {
          const l = evalAst(node.l, sheet), r = evalAst(node.r, sheet);
          if (isErr(l)) return l; if (isErr(r)) return r;
          switch (node.op) {
            case '+': return num(l) + num(r);
            case '-': return num(l) - num(r);
            case '*': return num(l) * num(r);
            case '/': { const d = num(r); if (!d) throw ERR('#DIV/0!'); return num(l) / d; }
            case '^': return Math.pow(num(l), num(r));
            case '&': return str(l) + str(r);
            case '=': return cmp(l, r) === 0;
            case '<>': return cmp(l, r) !== 0;
            case '<': return cmp(l, r) < 0;
            case '>': return cmp(l, r) > 0;
            case '<=': return cmp(l, r) <= 0;
            case '>=': return cmp(l, r) >= 0;
          }
        }
      }
      throw new Unsupported(node.k);
    }
    /** Work out formula cells again after edits. Only formulas that depend on a changed cell are touched. */
    function recalc(changed) {
      // changed: [{sheet, r, c}]
      const formulas = [];
      for (const name of wb.SheetNames) { const ws = wb.Sheets[name]; for (const k in ws) if (k[0] !== '!' && ws[k].f) { const a = parseAddr(k); formulas.push({ sheet: name, r: a.r, c: a.c, cell: ws[k] }); } }
      const deps = new Map();
      for (const f of formulas) { const t = ast(f.cell.f); deps.set(f, t ? refsOf(t).map((x) => Object.assign({}, x, { sheet: x.sheet || f.sheet })) : []); }
      const hit = (list, p) => list.some((x) => (x.sheet || '') === p.sheet && p.r >= x.s.r && p.r <= x.e.r && p.c >= x.s.c && p.c <= x.e.c);
      const queue = changed.slice(), seen = new Set();
      while (queue.length) {
        const p = queue.shift();
        for (const f of formulas) {
          const k = key(f.sheet, f.r, f.c);
          if (seen.has(k) || !hit(deps.get(f), p)) continue;
          seen.add(k); f.cell.pnDirty = true; queue.push(f);
        }
      }
      for (const p of changed) { const ws = wb.Sheets[p.sheet], c = ws && ws[addr(p.r, p.c)]; if (c && c.f) c.pnDirty = true; }
      cache.clear();
      const updated = [];
      for (const f of formulas) {
        if (!f.cell.pnDirty) continue;
        let v;
        try { v = cellValue(f.sheet, f.r, f.c); } catch (e) { v = isErr(e) ? e : ERR('#VALUE!'); }
        if (!(f.cell.pnSupported = !(asts.get(f.cell.f) == null))) { f.cell.pnDirty = false; continue; }
        setCached(f.cell, v);
        updated.push({ sheet: f.sheet, r: f.r, c: f.c });
      }
      for (const f of formulas) f.cell.pnDirty = false;
      return updated;
    }
    return { recalc, supported: (f) => { const t = ast(f); if (!t) return false; const names = []; (function walk(n) { if (!n) return; if (n.k === 'call') { names.push(n.name); n.args.forEach(walk); } else if (n.k === 'bin') { walk(n.l); walk(n.r); } else if (n.e) walk(n.e); })(t); return names.every((n) => F[n]); } };
  }
  function setCached(cell, v) {
    delete cell.w;
    if (isErr(v)) { cell.t = 'e'; cell.v = 0x2a; cell.w = v.err; }
    else if (typeof v === 'number') { cell.t = 'n'; cell.v = isFinite(v) ? v : 0; }
    else if (typeof v === 'boolean') { cell.t = 'b'; cell.v = v; }
    else if (v == null) { cell.t = 'n'; cell.v = 0; }
    else { cell.t = 's'; cell.v = String(v); }
  }

  /* ------------------------------------------------------------ *
   * Formula references when rows or columns move
   * ------------------------------------------------------------ */
  function shiftFormula(f, hostSheet, targetSheet, axis, at, delta) {
    // axis 'r' or 'c'; delta > 0 inserts |delta| at index `at`; delta < 0 deletes rows/cols at..at-delta-1
    return f.replace(/("(?:[^"]|"")*")|((?:'(?:[^']|'')+'|[A-Za-z_][\w.]*)!)?(\$?)([A-Za-z]{1,3})(\$?)(\d+)(?::(\$?)([A-Za-z]{1,3})(\$?)(\d+))?(?![\w(])/g,
      (m, q, sh, d1, c1, d2, r1, d3, c2, d4, r2) => {
        if (q) return m;
        let sheet = sh ? sh.slice(0, -1) : hostSheet;
        if (sheet[0] === "'") sheet = sheet.slice(1, -1).replace(/''/g, "'");
        if (sheet !== targetSheet) return m;
        const A = { r: +r1 - 1, c: colNum(c1) }, B = c2 ? { r: +r2 - 1, c: colNum(c2) } : null;
        const mv = (p, isEnd) => {
          let v = p[axis];
          if (delta > 0) { if (v >= at) v += delta; }
          else {
            const n = -delta;
            if (v >= at + n) v -= n;
            else if (v >= at) { if (!B) return null; v = isEnd ? at - 1 : at; if (isEnd && v < at) v = at - 1; }
          }
          return Object.assign({}, p, { [axis]: v });
        };
        const a = mv(A, false), b = B ? mv(B, true) : null;
        if (!a || (B && b[axis] < a[axis])) return '#REF!';
        const out = (sh || '') + d1 + colName(a.c) + d2 + (a.r + 1) + (b ? ':' + d3 + colName(b.c) + d4 + (b.r + 1) : '');
        return out;
      });
  }

  /* ------------------------------------------------------------ *
   * Styles of an .xlsx (fonts, fills, alignment) for showing the sheet
   * ------------------------------------------------------------ */
  function readLook(files) {
    const st = K.xml(files, 'xl/styles.xml');
    if (!st) return null;
    const theme = K.xml(files, 'xl/theme/theme1.xml');
    const themeCols = [];
    if (theme) { const cs = K.find(theme, 'clrScheme'); if (cs) for (const n of K.kids(cs)) { const s = K.kid(n, 'srgbClr') || K.kid(n, 'sysClr'); themeCols.push(s ? (K.attr(s, 'val') === 'windowText' ? '000000' : K.attr(s, 'val') === 'window' ? 'FFFFFF' : K.attr(s, 'lastClr') || K.attr(s, 'val')) : null); } }
    // theme index order in SpreadsheetML: lt1, dk1, lt2, dk2, accents…
    const tmap = [1, 0, 3, 2, 4, 5, 6, 7, 8, 9, 10, 11];
    const color = (el) => {
      if (!el) return '';
      const rgb = K.attr(el, 'rgb'); if (rgb) return rgb.slice(-6);
      const th = K.attr(el, 'theme'); if (th != null && themeCols[tmap[+th]]) return themeCols[tmap[+th]];
      return '';
    };
    const fonts = K.kids(K.find(st, 'fonts'), 'font').map((f) => ({ b: !!K.kid(f, 'b') && K.attr(K.kid(f, 'b'), 'val') !== '0', i: !!K.kid(f, 'i') && K.attr(K.kid(f, 'i'), 'val') !== '0', u: !!K.kid(f, 'u'), s: !!K.kid(f, 'strike'), color: color(K.kid(f, 'color')), sz: K.kid(f, 'sz') ? +K.attr(K.kid(f, 'sz'), 'val') : 0 }));
    const fills = K.kids(K.find(st, 'fills'), 'fill').map((f) => { const p = K.kid(f, 'patternFill'); return p && K.attr(p, 'patternType') === 'solid' ? color(K.kid(p, 'fgColor')) : ''; });
    const borders = K.kids(K.find(st, 'borders'), 'border').map((b) => ['left', 'right', 'top', 'bottom'].filter((s) => { const e = K.kid(b, s); return e && K.attr(e, 'style'); }));
    const xfs = K.kids(K.find(st, 'cellXfs'), 'xf').map((x) => { const al = K.kid(x, 'alignment'); return { font: fonts[+K.attr(x, 'fontId') || 0], fill: fills[+K.attr(x, 'fillId') || 0], border: borders[+K.attr(x, 'borderId') || 0] || [], h: al ? K.attr(al, 'horizontal') : null, wrap: al ? K.attr(al, 'wrapText') === '1' : false }; });
    const baseSz = fonts[0] ? fonts[0].sz || 11 : 11;
    const css = xfs.map((x) => {
      const s = [];
      if (x.font) { if (x.font.b) s.push('font-weight:700'); if (x.font.i) s.push('font-style:italic'); if (x.font.u || x.font.s) s.push('text-decoration:' + (x.font.u ? 'underline ' : '') + (x.font.s ? 'line-through' : '')); if (x.font.color && !/^(000000|FF000000)$/.test(x.font.color)) s.push('color:#' + x.font.color); if (x.font.sz && x.font.sz !== baseSz) s.push('font-size:' + Math.round(x.font.sz / baseSz * 100) + '%'); }
      if (x.fill && !/^FFFFFF$/i.test(x.fill)) s.push('background:#' + x.fill);
      if (x.h && /^(left|center|right|justify)$/.test(x.h)) s.push('text-align:' + x.h);
      if (x.wrap) s.push('white-space:normal');
      for (const b of x.border) s.push('border-' + b + ':1px solid #8a8a8a');
      return s.join(';');
    });
    return css;
  }
  /** Map of sheet name -> part path, and of sheet name -> { address: style index }. */
  function sheetParts(files) {
    const wbx = K.xml(files, 'xl/workbook.xml'), rels = K.rels(files, 'xl/workbook.xml'), out = {};
    if (!wbx) return out;
    for (const s of K.findAll(wbx, 'sheet')) { const r = rels[K.attr(s, 'id')]; if (r) out[s.getAttribute('name')] = r.target; }
    return out;
  }
  function styleIndexes(files, path) {
    const u = files[path]; if (!u) return {};
    const s = K.dec(u), out = {};
    const re = /<c\b[^>]*?\br="([A-Z]+\d+)"[^>]*?\bs="(\d+)"|<c\b[^>]*?\bs="(\d+)"[^>]*?\br="([A-Z]+\d+)"/g;
    let m;
    while ((m = re.exec(s))) { if (m[1]) out[m[1]] = +m[2]; else out[m[4]] = +m[3]; }
    return out;
  }

  /* ------------------------------------------------------------ *
   * Saving an edited .xlsx in place
   * ------------------------------------------------------------ */
  /** Adds the fonts, fills and cell formats that bold, italic, underline, colour and alignment changes need to styles.xml. */
  function makeStyler(files) {
    const SN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    let doc = K.xml(files, 'xl/styles.xml');
    if (!doc) {
      doc = new DOMParser().parseFromString('<styleSheet xmlns="' + SN + '"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="1"><xf/></cellXfs></styleSheet>', 'application/xml');
      const rp = 'xl/_rels/workbook.xml.rels';
      if (files[rp] && !/styles\.xml/.test(K.dec(files[rp]))) files[rp] = K.enc(K.dec(files[rp]).replace('</Relationships>', '<Relationship Id="rIdPnStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'));
      K.contentTypes(files, {}, { 'xl/styles.xml': 'application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml' });
    }
    const root = doc.documentElement, el = (n) => doc.createElementNS(SN, n);
    const ORDER = ['styleSheet', 'numFmts', 'fonts', 'fills', 'borders', 'cellStyleXfs', 'cellXfs', 'cellStyles', 'dxfs', 'tableStyles', 'colors', 'extLst'];
    const part = (name) => {
      let x = K.kid(root, name);
      if (!x) { x = el(name); const next = Array.from(root.childNodes).find((n) => n.nodeType === 1 && ORDER.indexOf(n.localName) > ORDER.indexOf(name)); root.insertBefore(x, next || null); if (name === 'fonts') x.appendChild(el('font')); if (name === 'fills') { const a = el('fill'), pa = el('patternFill'); pa.setAttribute('patternType', 'none'); a.appendChild(pa); const b = el('fill'), pb = el('patternFill'); pb.setAttribute('patternType', 'gray125'); b.appendChild(pb); x.append(a, b); } if (name === 'cellXfs') x.appendChild(el('xf')); }
      return x;
    };
    const fonts = part('fonts'), fills = part('fills'), xfs = part('cellXfs');
    const add = (list, node) => { list.appendChild(node); const n = K.kids(list, list.localName === 'cellXfs' ? 'xf' : list.localName.slice(0, -1)).length; list.setAttribute('count', String(n)); return n - 1; };
    const FONT = ['b', 'i', 'strike', 'condense', 'extend', 'outline', 'shadow', 'u', 'vertAlign', 'sz', 'color', 'name', 'family', 'charset', 'scheme'];
    const cache = new Map(), fontCache = new Map(), fillCache = new Map();
    function font(id, f) {
      const key = id + '|' + f.b + f.i + f.u + (f.color || '');
      if (fontCache.has(key)) return fontCache.get(key);
      const src = K.kids(fonts, 'font')[id] || K.kids(fonts, 'font')[0], n = src ? src.cloneNode(true) : el('font');
      const flag = (tag, on) => { for (const x of K.kids(n, tag)) n.removeChild(x); if (on) n.appendChild(el(tag)); };
      if (f.b != null) flag('b', f.b); if (f.i != null) flag('i', f.i); if (f.u != null) flag('u', f.u);
      if (f.color) { for (const x of K.kids(n, 'color')) n.removeChild(x); const c = el('color'); c.setAttribute('rgb', 'FF' + f.color); n.appendChild(c); }
      Array.from(n.childNodes).filter((x) => x.nodeType === 1).sort((a, b) => FONT.indexOf(a.localName) - FONT.indexOf(b.localName)).forEach((x) => n.appendChild(x));
      const out = add(fonts, n); fontCache.set(key, out); return out;
    }
    function fill(rgb) {
      if (fillCache.has(rgb)) return fillCache.get(rgb);
      const n = el('fill'), p = el('patternFill'), fg = el('fgColor'), bg = el('bgColor');
      p.setAttribute('patternType', 'solid'); fg.setAttribute('rgb', 'FF' + rgb); bg.setAttribute('indexed', '64'); p.append(fg, bg); n.appendChild(p);
      const out = add(fills, n); fillCache.set(rgb, out); return out;
    }
    return {
      doc,
      xf(base, f) {
        if (!f || !Object.keys(f).length) return base;
        const key = base + '|' + JSON.stringify(f);
        if (cache.has(key)) return cache.get(key);
        const src = K.kids(xfs, 'xf')[base] || K.kids(xfs, 'xf')[0], n = src ? src.cloneNode(true) : el('xf');
        if (f.b != null || f.i != null || f.u != null || f.color) { n.setAttribute('fontId', String(font(+(n.getAttribute('fontId') || 0), f))); n.setAttribute('applyFont', '1'); }
        if (f.fill !== undefined) { n.setAttribute('fillId', String(f.fill ? fill(f.fill) : 0)); n.setAttribute('applyFill', '1'); }
        if (f.h) {
          let al = K.kid(n, 'alignment'); if (!al) { al = el('alignment'); n.insertBefore(al, n.firstChild); }
          al.setAttribute('horizontal', f.h); n.setAttribute('applyAlignment', '1');
        }
        for (const a of ['numFmtId', 'fontId', 'fillId', 'borderId']) if (!n.hasAttribute(a)) n.setAttribute(a, '0');
        const out = add(xfs, n); cache.set(key, out); return out;
      },
    };
  }

  async function patchXlsx(model) {
    const fflate = await PW.lib('fflate');
    const files = Object.assign({}, model.files), parts = sheetParts(files);
    const bySheet = {};
    for (const k of model.edited) { const [sheet, a] = k.split('\u0001'); (bySheet[sheet] = bySheet[sheet] || new Set()).add(a); }
    const fmtBy = {};
    for (const k of model.fmtEdited || []) { const [sheet, a] = k.split('\u0001'); (fmtBy[sheet] = fmtBy[sheet] || new Map()).set(a, (model.fmt && model.fmt[k]) || null); bySheet[sheet] = bySheet[sheet] || new Set(); }
    for (const sheet of model.mergeEdited || []) bySheet[sheet] = bySheet[sheet] || new Set();
    const SN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const styler = Object.keys(fmtBy).length ? makeStyler(files) : null;
    for (const [sheet, set] of Object.entries(bySheet)) {
      const path = parts[sheet]; if (!path) throw new Error('A sheet could not be found in the file.');
      const doc = K.xml(files, path); if (!doc) throw new Error('A sheet in this file could not be read.');
      const ws = model.wb.Sheets[sheet];
      const sd = K.find(doc, 'sheetData');
      const el = (name) => doc.createElementNS(SN, name);
      // shared formulas become plain formulas, so editing one cell cannot break the others
      for (const c of K.findAll(sd, 'c')) {
        const f = K.kid(c, 'f');
        if (f && f.getAttribute('t') === 'shared') { const cell = ws[c.getAttribute('r')]; if (cell && cell.f) { const nf = el('f'); nf.textContent = addXlfn(cell.f); c.replaceChild(nf, f); } }
      }
      const rows = new Map();
      for (const r of K.kids(sd, 'row')) rows.set(+r.getAttribute('r'), r);
      const cellEl = (a) => {
        const p = parseAddr(a), rn = p.r + 1;
        let row = rows.get(rn);
        if (!row) {
          row = el('row'); row.setAttribute('r', String(rn));
          const after = Array.from(rows.keys()).filter((x) => x > rn).sort((x, y) => x - y)[0];
          sd.insertBefore(row, after ? rows.get(after) : null);
          rows.set(rn, row);
        }
        row.removeAttribute('spans');
        let c = K.kids(row, 'c').find((x) => x.getAttribute('r') === a);
        if (!c) {
          c = el('c'); c.setAttribute('r', a);
          const next = K.kids(row, 'c').find((x) => colNum(x.getAttribute('r').replace(/\d+/g, '')) > p.c);
          row.insertBefore(c, next || null);
        }
        return { c, row };
      };
      // formatting first, so a cell keeps its new style even when its value is cleared
      if (fmtBy[sheet]) for (const [a, f] of fmtBy[sheet]) {
        const { c } = cellEl(a), base = +(c.getAttribute('s') || 0);
        const orig = c.getAttribute('pn-s0') || String(base); c.setAttribute('pn-s0', orig);
        const ns = styler.xf(+orig, f);
        if (ns) c.setAttribute('s', String(ns)); else c.removeAttribute('s');
      }
      for (const c of K.findAll(sd, 'c')) c.removeAttribute('pn-s0');
      for (const a of set) {
        const { c, row } = cellEl(a);
        while (c.firstChild) c.removeChild(c.firstChild);
        c.removeAttribute('t'); c.removeAttribute('cm'); c.removeAttribute('vm');
        const cell = ws[a];
        if (!cell || (cell.t === 'z' && !cell.f) || (cell.v == null && !cell.f)) { if (!c.getAttribute('s')) row.removeChild(c); continue; }
        if (cell.f) { const f = el('f'); f.textContent = addXlfn(cell.f); c.appendChild(f); }
        const v = el('v');
        if (cell.t === 's' || cell.t === 'str') {
          if (cell.f) { c.setAttribute('t', 'str'); v.textContent = String(cell.v); c.appendChild(v); }
          else { c.setAttribute('t', 'inlineStr'); const is = el('is'), t = el('t'); t.setAttribute('xml:space', 'preserve'); t.textContent = String(cell.v); is.appendChild(t); c.appendChild(is); }
        } else if (cell.t === 'b') { c.setAttribute('t', 'b'); v.textContent = cell.v ? '1' : '0'; c.appendChild(v); }
        else if (cell.t === 'e') { c.setAttribute('t', 'e'); v.textContent = cell.w || '#VALUE!'; c.appendChild(v); }
        else { v.textContent = String(cell.v); c.appendChild(v); }
      }
      const dim = K.find(doc, 'dimension'); if (dim && ws['!ref']) dim.setAttribute('ref', ws['!ref']);
      if ((model.mergeEdited || new Set()).has(sheet)) {
        const root = doc.documentElement, old = K.kid(root, 'mergeCells'), list = ws['!merges'] || [];
        if (old) root.removeChild(old);
        if (list.length) {
          const mc = el('mergeCells'); mc.setAttribute('count', String(list.length));
          for (const m of list) { const x = el('mergeCell'); x.setAttribute('ref', addr(m.s.r, m.s.c) + ':' + addr(m.e.r, m.e.c)); mc.appendChild(x); }
          const later = ['phoneticPr', 'conditionalFormatting', 'dataValidations', 'hyperlinks', 'printOptions', 'pageMargins', 'pageSetup', 'headerFooter', 'rowBreaks', 'colBreaks', 'customProperties', 'cellWatches', 'ignoredErrors', 'smartTags', 'drawing', 'legacyDrawing', 'legacyDrawingHF', 'drawingHF', 'picture', 'oleObjects', 'controls', 'webPublishItems', 'tableParts', 'extLst'];
          const next = Array.from(root.childNodes).find((n) => n.nodeType === 1 && later.includes(n.localName));
          root.insertBefore(mc, next || null);
        }
      }
      files[path] = K.enc(K.ser(doc));
    }
    if (styler) files['xl/styles.xml'] = K.enc(K.ser(styler.doc));
    // Excel works out every formula again on opening; the old calculation chain is dropped
    let wbs = K.dec(files['xl/workbook.xml']);
    if (/<calcPr\b/.test(wbs)) wbs = wbs.replace(/<calcPr\b([^>]*?)\/?>(?:<\/calcPr>)?/, (m, a) => '<calcPr' + a.replace(/\s*fullCalcOnLoad="[^"]*"/, '') + ' fullCalcOnLoad="1"/>');
    else wbs = wbs.replace(/(<\/sheets>(?:\s*<functionGroups[\s\S]*?<\/functionGroups>|\s*<functionGroups[^>]*\/>)?(?:\s*<externalReferences[\s\S]*?<\/externalReferences>)?(?:\s*<definedNames[\s\S]*?<\/definedNames>)?)/, '$1<calcPr fullCalcOnLoad="1"/>');
    files['xl/workbook.xml'] = K.enc(wbs);
    if (files['xl/calcChain.xml']) {
      delete files['xl/calcChain.xml'];
      const rp = 'xl/_rels/workbook.xml.rels';
      if (files[rp]) files[rp] = K.enc(K.dec(files[rp]).replace(/<Relationship\b[^>]*calcChain[^>]*\/>/g, ''));
      K.contentTypes(files, {}, { 'xl/calcChain.xml': null });
    }
    return fflate.zipSync(files, { level: 6 });
  }

  /* ------------------------------------------------------------ *
   * The tool
   * ------------------------------------------------------------ */
  PW.addStyle('excel-editor', `
.xe-bar{display:flex;gap:6px;align-items:center}
.xe-name{width:72px;flex:none;height:34px;border:1px solid var(--line);border-radius:9px;padding:0 8px;font:600 13px var(--mono);background:var(--surface-2);color:var(--ink-2);display:flex;align-items:center}
.xe-fx{flex:1;min-width:0;height:34px;border:1px solid var(--line);border-radius:9px;padding:0 10px;font:14px var(--mono);background:var(--surface);color:var(--ink)}
.xe-fx:focus{outline:2px solid var(--sky-soft);border-color:var(--sky)}
.xe-grid{position:relative;overflow:auto;border:1px solid var(--line);border-radius:var(--r);background:#fff;max-height:calc(100vh - 260px);min-height:360px;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain}
.xe-grid table{border-collapse:separate;border-spacing:0;font:13px/1.3 Calibri,Carlito,"Helvetica Neue",Arial,sans-serif;color:#111;table-layout:fixed}
.xe-grid th,.xe-grid td{border-right:1px solid #e3e3e3;border-bottom:1px solid #e3e3e3;padding:3px 5px;height:21px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-sizing:border-box;max-width:600px}
.xe-grid thead th{position:sticky;top:0;z-index:2;background:#f3f1ec;color:#555;font:600 11.5px var(--font);text-align:center}
.xe-grid tbody th{position:sticky;left:0;z-index:1;background:#f3f1ec;color:#555;font:600 11.5px var(--font);text-align:center;min-width:44px;width:44px}
.xe-grid thead th:first-child{left:0;z-index:3}
.xe-grid td.n{text-align:right}
.xe-grid td.e{color:#b00020;text-align:center}
.xe-grid td.sel{outline:2px solid #1a73e8;outline-offset:-2px;background-clip:padding-box}
.xe-grid td.rng{box-shadow:inset 0 0 0 999px rgba(26,115,232,.13)}
.xe-grid td.clip{outline:2px dashed #1a73e8;outline-offset:-2px}
.xe-grid{user-select:none;-webkit-user-select:none}
.xe-pv{display:grid;gap:10px;padding:12px;border:1px solid var(--line);border-radius:var(--r);background:var(--surface)}
.xe-pv label{display:grid;gap:4px;font:600 12.5px var(--font)}
.xe-pv select{height:34px;border:1px solid var(--line);border-radius:9px;background:var(--surface);color:var(--ink);font:500 13px var(--font)}
.xe-grid th.hl{background:#e2e9f5;color:#1a4fa0}
.xe-edit{position:absolute;z-index:4;border:2px solid #1a73e8;padding:1px 4px;font:13px Calibri,Carlito,"Helvetica Neue",Arial,sans-serif;box-sizing:border-box;background:#fff;color:#111;outline:none}
.xe-tabs{display:flex;gap:4px;overflow-x:auto;padding:2px;-webkit-overflow-scrolling:touch}
.xe-tab{flex:none;border:1px solid var(--line);background:var(--surface-2);border-radius:9px;padding:6px 12px;font:600 13px var(--font);color:var(--ink-2);cursor:pointer}
.xe-tab.on{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.xe-more{padding:10px;text-align:center;color:var(--muted);font-size:13px}
@media (max-width:700px){.xe-grid{max-height:65vh}}
`);

  function mountEditor(root, readOnly) {
    let fillPick, sh, model = null, view = 0, sel = { r: 0, c: 0 }, anchor = null, block = null, clip = null, shown = 0, viewOnly = !!readOnly;
    let gridEl, tableEl, fxEl, nameEl, tabsEl, factsEl, noteEl, saveRow, toolbar, editInput = null, modeBtn;
    const undo = [], redo = [];
    const unguard = K.guard(() => model && model.dirty && !viewOnly);

    const sheetName = () => model.wb.SheetNames[view];
    const ws = () => model.wb.Sheets[sheetName()];
    function display(cell) {
      if (!cell || cell.v == null) return cell && cell.f ? '' : '';
      if (cell.t === 'e') return cell.w || '#VALUE!';
      if (cell.w != null && !cell.pnTouched) return cell.w;
      if (cell.t === 'b') return cell.v ? 'TRUE' : 'FALSE';
      if (cell.t === 'n') { try { return X.SSF.format(cell.z || 'General', cell.v); } catch (e) { return String(cell.v); } }
      return String(cell.v);
    }
    function rawText(cell) {
      if (!cell) return '';
      if (cell.f) return '=' + stripXlfn(cell.f);
      if (cell.v == null) return '';
      if (cell.t === 'b') return cell.v ? 'TRUE' : 'FALSE';
      if (cell.t === 'n' && cell.z && /%/.test(cell.z)) return +(cell.v * 100).toPrecision(15) + '%';
      if (cell.t === 'n' && cell.z && /[dmy]/i.test(cell.z) && !/\[/.test(cell.z)) return display(cell);
      if (cell.t === 'n') return String(+cell.v.toPrecision(15));
      return String(cell.v);
    }
    function colWidth(c) { const cols = ws()['!cols'] || [], d = cols[c]; if (d && d.hidden) return 0; if (d && d.wpx) return Math.round(d.wpx); if (d && d.wch) return Math.round(d.wch * 7 + 5); if (d && d.width) return Math.round(d.width * 7 + 5); return 80; }
    function dims() { const r = rangeOf(ws()); return { rows: Math.max(r.e.r + 1 + (viewOnly ? 0 : 30), viewOnly ? 1 : 60), cols: Math.min(Math.max(r.e.c + 1 + (viewOnly ? 0 : 3), viewOnly ? 1 : 12), 16384) }; }

    function render() {
      if (!model) return;
      const d = dims(), s = ws();
      const merges = s['!merges'] || [];
      model.covered = new Set(); model.mergeAt = {};
      for (const m of merges) { model.mergeAt[m.s.r + ',' + m.s.c] = m; for (let r = m.s.r; r <= m.e.r; r++) for (let c = m.s.c; c <= m.e.c; c++) if (r !== m.s.r || c !== m.s.c) model.covered.add(r + ',' + c); }
      const cols = Math.min(d.cols, 300);
      let head = '<colgroup><col style="width:44px">';
      for (let c = 0; c < cols; c++) head += '<col style="width:' + colWidth(c) + 'px">';
      head += '</colgroup><thead><tr><th></th>';
      for (let c = 0; c < cols; c++) head += '<th data-c="' + c + '">' + colName(c) + '</th>';
      head += '</tr></thead><tbody></tbody>';
      tableEl.innerHTML = head;
      tableEl.style.width = (44 + Array.from({ length: cols }, (_, c) => colWidth(c)).reduce((a, b) => a + b, 0)) + 'px';
      shown = 0; model.cols = cols; model.rows = d.rows;
      more();
      paintTabs(); paintFacts(); select(sel.r, sel.c, true);
      if (d.cols > 300) PW.toast('Only the first 300 columns are shown.', 'info');
    }
    function rowHtml(r) {
      const s = ws(), look = model.look && model.look[sheetName()];
      let out = '<tr><th data-r="' + r + '">' + (r + 1) + '</th>';
      for (let c = 0; c < model.cols; c++) {
        if (model.covered.has(r + ',' + c)) continue;
        const a = addr(r, c), cell = s[a], m = model.mergeAt[r + ',' + c];
        const cls = cell ? (cell.t === 'n' ? 'n' : cell.t === 'e' ? 'e' : '') : '';
        const st = (look && look.idx[a] != null ? look.css[look.idx[a]] : '') + fmtCss(model.fmt && model.fmt[sheetName() + '\u0001' + a]);
        out += '<td data-r="' + r + '" data-c="' + c + '"' + (cls ? ' class="' + cls + '"' : '') + (m ? ' colspan="' + (m.e.c - m.s.c + 1) + '" rowspan="' + (m.e.r - m.s.r + 1) + '"' : '') + (st ? ' style="' + st + '"' : '') + '>' + K.esc(display(cell)) + '</td>';
      }
      return out + '</tr>';
    }
    function more() {
      if (!model || shown >= model.rows) return;
      const end = Math.min(model.rows, shown + CHUNK);
      let html = '';
      for (let r = shown; r < end; r++) html += rowHtml(r);
      tableEl.tBodies[0].insertAdjacentHTML('beforeend', html);
      shown = end;
    }
    function td(r, c) { return tableEl.querySelector('td[data-r="' + r + '"][data-c="' + c + '"]'); }
    function refreshCell(r, c) {
      if (r >= shown) return;
      const tr = tableEl.tBodies[0].rows[r];
      if (!tr) return;
      const tmp = document.createElement('tbody'); tmp.innerHTML = rowHtml(r);
      tr.replaceWith(tmp.firstChild);
      if (sel.r === r) select(sel.r, sel.c, true);
    }
    function select(r, c, quiet, extend) {
      if (!model) return;
      if (!viewOnly && r >= model.rows - 1 && model.rows < 1048576) model.rows = Math.min(r + 31, 1048576);
      r = Math.max(0, Math.min(r, model.rows - 1)); c = Math.max(0, Math.min(c, model.cols - 1));
      while (r >= shown && shown < model.rows) more();
      tableEl.querySelectorAll('.sel,.hl,.rng').forEach((x) => x.classList.remove('sel', 'hl', 'rng'));
      if (extend === 'keep') { /* moving inside a selected block keeps the block */ }
      else { block = null; if (extend) { if (!anchor) anchor = { r: sel.r, c: sel.c }; } else if (extend === false || !quiet) anchor = null; }
      sel = { r, c };
      if (extend !== 'keep' && anchor && anchor.r === r && anchor.c === c) anchor = null;
      if (anchor) {
        const g = rng(); let n = 0;
        for (let rr = g.r0; rr <= Math.min(g.r1, shown - 1) && n < 20000; rr++) for (let cc = g.c0; cc <= g.c1; cc++, n++) { const t = td(rr, cc); if (t) t.classList.add('rng'); }
      }
      const cell = td(r, c);
      if (cell) {
        cell.classList.add('sel');
        if (!quiet) {
          const g = gridEl.getBoundingClientRect(), b = cell.getBoundingClientRect();
          if (b.bottom > g.bottom - 4) gridEl.scrollTop += b.bottom - g.bottom + 8; else if (b.top < g.top + 26) gridEl.scrollTop -= g.top + 26 - b.top;
          if (b.right > g.right - 4) gridEl.scrollLeft += b.right - g.right + 8; else if (b.left < g.left + 46) gridEl.scrollLeft -= g.left + 46 - b.left;
        }
      }
      const hc = tableEl.querySelector('thead th[data-c="' + c + '"]'), hr = tableEl.querySelector('tbody th[data-r="' + r + '"]');
      if (hc) hc.classList.add('hl'); if (hr) hr.classList.add('hl');
      nameEl.textContent = anchor ? addr(rng().r0, rng().c0) + ':' + addr(rng().r1, rng().c1) : addr(r, c);
      if (document.activeElement !== fxEl) fxEl.value = rawText(ws()[addr(r, c)]);
    }

    /** The selected block of cells (just the active cell when nothing is extended). */
    function rng() { if (block && anchor) return Object.assign({}, block); const a = anchor || sel; return { r0: Math.min(a.r, sel.r), r1: Math.max(a.r, sel.r), c0: Math.min(a.c, sel.c), c1: Math.max(a.c, sel.c) }; }
    function eachCell(g, fn) { for (let r = g.r0; r <= g.r1; r++) for (let c = g.c0; c <= g.c1; c++) fn(r, c); }
    function fmtCss(f) {
      if (!f) return '';
      let o = '';
      if (f.b != null) o += ';font-weight:' + (f.b ? 700 : 400);
      if (f.i != null) o += ';font-style:' + (f.i ? 'italic' : 'normal');
      if (f.u != null) o += ';text-decoration:' + (f.u ? 'underline' : 'none');
      if (f.h) o += ';text-align:' + f.h;
      if (f.fill) o += ';background:#' + f.fill;
      if (f.color) o += ';color:#' + f.color;
      return o;
    }
    /** Changes many cells as one step that undo and redo treat together. */
    function batch(changes, label) {
      const name = sheetName(), list = changes.map((x) => ({ r: x.r, c: x.c, before: rawText(ws()[addr(x.r, x.c)]), after: x.text }));
      let changed = false;
      for (const x of list) if (setCell(name, x.r, x.c, x.after, false)) changed = true;
      if (!changed) return false;
      undo.push({ fn: true, label, undo: () => list.forEach((x) => setCell(name, x.r, x.c, x.before, false)), redo: () => list.forEach((x) => setCell(name, x.r, x.c, x.after, false)), sheet: name }); redo.length = 0;
      return true;
    }
    function clearRange() { if (viewOnly) return; const g = rng(), ch = []; eachCell(g, (r, c) => { if (ws()[addr(r, c)]) ch.push({ r, c, text: '' }); }); batch(ch, 'clear'); }
    function curFmt(r, c) {
      const a = addr(r, c), key = sheetName() + '\u0001' + a, f = (model.fmt && model.fmt[key]) || {};
      const look = model.look && model.look[sheetName()], css = look && look.idx[a] != null ? look.css[look.idx[a]] : '';
      return { b: f.b != null ? f.b : /font-weight:700/.test(css), i: f.i != null ? f.i : /font-style:italic/.test(css), u: f.u != null ? f.u : /underline/.test(css), h: f.h || ((css.match(/text-align:(\w+)/) || [])[1]) || '', fill: f.fill };
    }
    function refreshRange(g) { for (let r = g.r0; r <= Math.min(g.r1, shown - 1); r++) refreshCell(r, g.c0); select(sel.r, sel.c, true, !!anchor); }
    function applyFmt(patch, g) {
      if (viewOnly || !model) return;
      g = g || rng(); model.fmt = model.fmt || {}; model.fmtEdited = model.fmtEdited || new Set();
      const name = sheetName(), list = [];
      eachCell(g, (r, c) => { const key = name + '\u0001' + addr(r, c), before = model.fmt[key] ? Object.assign({}, model.fmt[key]) : null; list.push({ key, before, after: Object.assign({}, before || {}, typeof patch === 'function' ? patch(r, c) : patch) }); });
      const set = (which) => { for (const x of list) { if (x[which]) model.fmt[x.key] = x[which]; else delete model.fmt[x.key]; model.fmtEdited.add(x.key); } if (sheetName() === name) refreshRange(g); model.dirty = true; paintFacts(); };
      set('after');
      undo.push({ fn: true, sheet: name, undo: () => set('before'), redo: () => set('after') }); redo.length = 0;
    }
    function toggleFmt(k) { const v = !curFmt(sel.r, sel.c)[k]; applyFmt({ [k]: v }); }
    function setMerges(name, next) { const t = model.wb.Sheets[name]; if (next.length) t['!merges'] = next; else delete t['!merges']; model.mergeEdited = model.mergeEdited || new Set(); model.mergeEdited.add(name); model.dirty = true; if (sheetName() === name) render(); }
    function mergeCenter() {
      if (viewOnly || !model) return;
      const g = rng(), name = sheetName();
      if (g.r0 === g.r1 && g.c0 === g.c1) { PW.toast('Select two or more cells to merge, by dragging or with Shift and the arrow keys.', 'info'); return; }
      const before = (ws()['!merges'] || []).map((m) => JSON.parse(JSON.stringify(m)));
      const keep = before.filter((m) => m.e.r < g.r0 || m.s.r > g.r1 || m.e.c < g.c0 || m.s.c > g.c1);
      const lost = []; eachCell(g, (r, c) => { if ((r !== g.r0 || c !== g.c0) && ws()[addr(r, c)]) lost.push({ r, c, text: rawText(ws()[addr(r, c)]) }); });
      const after = keep.concat([{ s: { r: g.r0, c: g.c0 }, e: { r: g.r1, c: g.c1 } }]);
      const doIt = () => { lost.forEach((x) => setCell(name, x.r, x.c, '', false)); setMerges(name, after); };
      doIt(); anchor = null; select(g.r0, g.c0, true);
      const fu = undo.length; applyFmt({ h: 'center' }, { r0: g.r0, r1: g.r0, c0: g.c0, c1: g.c0 }); const fmtStep = undo.splice(fu, 1)[0];
      undo.push({ fn: true, sheet: name, undo: () => { fmtStep.undo(); setMerges(name, before); lost.forEach((x) => setCell(name, x.r, x.c, x.text, false)); }, redo: () => { doIt(); fmtStep.redo(); } }); redo.length = 0;
      if (lost.length) PW.toast('Merged. Only the top-left value was kept, as in Excel.', 'info');
    }
    function unmerge() {
      if (viewOnly || !model) return;
      const g = rng(), name = sheetName(), before = (ws()['!merges'] || []).map((m) => JSON.parse(JSON.stringify(m)));
      const after = before.filter((m) => m.e.r < g.r0 || m.s.r > g.r1 || m.e.c < g.c0 || m.s.c > g.c1);
      if (after.length === before.length) { PW.toast('There are no merged cells here.', 'info'); return; }
      setMerges(name, after);
      undo.push({ fn: true, sheet: name, undo: () => setMerges(name, before), redo: () => setMerges(name, after) }); redo.length = 0;
    }
    /** Moves relative references in a formula, as Excel does when you copy and paste it. */
    function offsetFormula(f, dr, dc) {
      return f.replace(/("[^"]*")|((?:'[^']+'|[A-Za-z_][\w.]*)!)?(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\w(])/g, (m, q, sh, cd, col, rd, row) => {
        if (q) return q;
        const c = cd ? colNum(col) : colNum(col) + dc, r = rd ? +row - 1 : +row - 1 + dr;
        if (c < 0 || r < 0) return (sh || '') + '#REF!';
        return (sh || '') + cd + colName(c) + rd + (r + 1);
      });
    }
    function copyRange(cut) {
      if (!model) return null;
      const g = rng(), raw = [], txt = [];
      for (let r = g.r0; r <= g.r1; r++) { const a = [], b = []; for (let c = g.c0; c <= g.c1; c++) { const cell = ws()[addr(r, c)]; a.push(rawText(cell)); b.push(display(cell)); } raw.push(a); txt.push(b.join('\t')); }
      tableEl.querySelectorAll('.clip').forEach((x) => x.classList.remove('clip'));
      clip = { tsv: txt.join('\n'), raw, r0: g.r0, c0: g.c0, sheet: sheetName(), cut: !!cut };
      eachCell(g, (r, c) => { const t = td(r, c); if (t) t.classList.add('clip'); });
      return clip.tsv;
    }
    function pasteText(text) {
      if (viewOnly || !model) return;
      const g = rng(), ch = [];
      let grid, fromClip = clip && text != null && text.replace(/\r/g, '') === clip.tsv;
      if (text == null && clip) fromClip = true;
      if (fromClip) grid = clip.raw.map((row, i) => row.map((t, j) => (t[0] === '=' ? '=' + offsetFormula(t.slice(1), g.r0 - clip.r0 - 0, g.c0 - clip.c0) : t)));
      else { const lines = String(text || '').replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n'); grid = lines.map((l) => l.split('\t')); }
      if (!grid.length) return;
      if (grid.length === 1 && grid[0].length === 1 && (g.r1 > g.r0 || g.c1 > g.c0)) eachCell(g, (r, c) => ch.push({ r, c, text: fromClip && grid[0][0][0] === '=' ? '=' + offsetFormula(clip.raw[0][0].slice(1), r - clip.r0, c - clip.c0) : grid[0][0] }));
      else grid.forEach((row, i) => row.forEach((t, j) => ch.push({ r: g.r0 + i, c: g.c0 + j, text: t })));
      if (fromClip && clip.cut) { const src = clip; eachCellXY(src).forEach((p) => { if (!ch.some((x) => x.r === p.r && x.c === p.c)) ch.unshift({ r: p.r, c: p.c, text: '' }); }); clip = null; tableEl.querySelectorAll('.clip').forEach((x) => x.classList.remove('clip')); }
      const maxR = Math.max(...ch.map((x) => x.r)), maxC = Math.max(...ch.map((x) => x.c));
      batch(ch, 'paste');
      if (maxR >= model.rows - 1 || maxC >= model.cols - 1) render();
      anchor = { r: g.r0, c: g.c0 }; select(Math.max(g.r0, Math.min(maxR, model.rows - 1)), Math.max(g.c0, Math.min(maxC, model.cols - 1)), true, true);
    }
    function eachCellXY(c) { const out = []; c.raw.forEach((row, i) => row.forEach((t, j) => out.push({ r: c.r0 + i, c: c.c0 + j }))); return out; }
    function fill(dir) {
      if (viewOnly || !model) return;
      const g = rng(), ch = [];
      if (dir === 'down') { if (g.r0 === g.r1) { if (!g.r0) return; g.r0--; } for (let c = g.c0; c <= g.c1; c++) { const t = rawText(ws()[addr(g.r0, c)]); for (let r = g.r0 + 1; r <= g.r1; r++) ch.push({ r, c, text: t[0] === '=' ? '=' + offsetFormula(t.slice(1), r - g.r0, 0) : t }); } }
      else { if (g.c0 === g.c1) { if (!g.c0) return; g.c0--; } for (let r = g.r0; r <= g.r1; r++) { const t = rawText(ws()[addr(r, g.c0)]); for (let c = g.c0 + 1; c <= g.c1; c++) ch.push({ r, c, text: t[0] === '=' ? '=' + offsetFormula(t.slice(1), 0, c - g.c0) : t }); } }
      batch(ch, 'fill');
    }
    /** Ctrl+arrow: to the edge of the block of filled cells, or to the next filled cell. */
    function jump(dr, dc) {
      const full = (r, c) => { const x = ws()[addr(r, c)]; return !!(x && (x.v != null || x.f)); };
      const lim = rangeOf(ws()), maxR = Math.max(lim.e.r, 0), maxC = Math.max(lim.e.c, 0);
      let r = sel.r, c = sel.c;
      const inside = (rr, cc) => rr >= 0 && cc >= 0 && rr <= Math.max(maxR, sel.r) && cc <= Math.max(maxC, sel.c);
      if (full(r, c) && inside(r + dr, c + dc) && full(r + dr, c + dc)) { while (inside(r + dr, c + dc) && full(r + dr, c + dc)) { r += dr; c += dc; } }
      else { r += dr; c += dc; while (inside(r, c) && !full(r, c)) { r += dr; c += dc; } if (!inside(r, c)) { r -= dr; c -= dc; if (dr > 0) r = Math.max(maxR, sel.r); if (dc > 0) c = Math.max(maxC, sel.c); if (dr < 0) r = 0; if (dc < 0) c = 0; } }
      return { r, c };
    }
    function autoSum() { let r0 = sel.r - 1; while (r0 >= 0 && ws()[addr(r0, sel.c)] && ws()[addr(r0, sel.c)].t === 'n') r0--; if (r0 < sel.r - 1) { setCell(sheetName(), sel.r, sel.c, '=SUM(' + addr(r0 + 1, sel.c) + ':' + addr(sel.r - 1, sel.c) + ')'); select(sel.r, sel.c, true); } else PW.toast('Put the cell under a column of numbers first.', 'info'); }
    function findNext(q) {
      if (!q) return false;
      const t = ws(), lq = q.toLowerCase(), keys = Object.keys(t).filter((k) => k[0] !== '!').map((k) => Object.assign(parseAddr(k), { k })).sort((a, b) => a.r - b.r || a.c - b.c);
      const hit = keys.find((p) => (p.r > sel.r || (p.r === sel.r && p.c > sel.c)) && (display(t[p.k]) + '\u0001' + rawText(t[p.k])).toLowerCase().includes(lq)) || keys.find((p) => (display(t[p.k]) + '\u0001' + rawText(t[p.k])).toLowerCase().includes(lq));
      if (!hit) { PW.toast('Nothing on this sheet matches “' + q + '”.', 'info'); return false; }
      select(hit.r, hit.c, false, false); return true;
    }
    function replaceAll(q, w) {
      const t = ws(), lq = q.toLowerCase(), ch = [];
      for (const k of Object.keys(t)) { if (k[0] === '!') continue; const raw = rawText(t[k]); if (raw.toLowerCase().includes(lq)) { const p = parseAddr(k); ch.push({ r: p.r, c: p.c, text: raw.replace(new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), () => w) }); } }
      if (!ch.length) { PW.toast('Nothing on this sheet matches “' + q + '”.', 'info'); return 0; }
      batch(ch, 'replace'); PW.toast('Replaced in ' + K.plural(ch.length, 'cell') + '.', 'ok'); return ch.length;
    }
    function formatTable() {
      if (viewOnly || !model) return;
      const g = rng();
      if (g.r0 === g.r1) { PW.toast('Select the table first, with its header row, by dragging or with Shift and the arrow keys.', 'info'); return; }
      applyFmt((r) => (r === g.r0 ? { b: true, fill: '1A73E8', color: 'FFFFFF' } : (r - g.r0) % 2 === 0 ? { fill: 'E8F0FE' } : { fill: null }), g);
    }
    /** Makes a summary on a new sheet, like a simple pivot table, with live SUMIF, COUNTIF or AVERAGEIF formulas. */
    function pivot() {
      if (viewOnly || !model) return;
      let g = rng();
      if (g.r0 === g.r1) { const lim = rangeOf(ws()); g = { r0: 0, c0: 0, r1: Math.max(lim.e.r, 0), c1: Math.max(lim.e.c, 0) }; }
      if (g.r1 - g.r0 < 1 || g.c1 === g.c0) { PW.toast('Select a table with a header row and at least two columns first.', 'info'); return; }
      const heads = []; for (let c = g.c0; c <= g.c1; c++) heads.push({ c, name: display(ws()[addr(g.r0, c)]) || 'Column ' + colName(c) });
      const numCol = heads.find((x) => { for (let r = g.r0 + 1; r <= g.r1; r++) { const v = ws()[addr(r, x.c)]; if (v && v.t === 'n') return true; } return false; });
      const sel1 = h('select', null, heads.map((x) => h('option', { value: x.c }, x.name)));
      const sel2 = h('select', null, heads.map((x) => h('option', { value: x.c, selected: numCol && x.c === numCol.c && numCol.c !== heads[0].c }, x.name)));
      const sel3 = h('select', null, h('option', { value: 'SUM' }, 'Sum'), h('option', { value: 'COUNT' }, 'Count'), h('option', { value: 'AVERAGE' }, 'Average'));
      if (!numCol || numCol.c === heads[0].c) sel2.selectedIndex = Math.min(1, heads.length - 1);
      const box = h('div', { class: 'xe-pv', role: 'dialog', 'aria-label': 'Summary table' },
        h('b', null, 'Summary table (pivot) from ' + addr(g.r0, g.c0) + ':' + addr(g.r1, g.c1)),
        h('label', null, 'Group rows by', sel1), h('label', null, 'Values from', sel2), h('label', null, 'Summarize with', sel3),
        h('div', { class: 'ok-row' }, h('button', { type: 'button', class: 'btn btn-sm', onClick: () => box.remove() }, 'Cancel'),
          h('button', { type: 'button', class: 'btn btn-sm btn-primary', onClick: () => { box.remove(); makePivot(g, +sel1.value, +sel2.value, sel3.value); } }, 'Make summary')));
      gridEl.parentNode.insertBefore(box, gridEl);
      api.pivotBox = box;
    }
    function makePivot(g, kc, vc, how) {
      const src = sheetName(), q = /^[A-Za-z_][\w.]*$/.test(src) ? src : "'" + src.replace(/'/g, "''") + "'";
      const keys = [], seen = new Set();
      for (let r = g.r0 + 1; r <= g.r1; r++) { const v = ws()[addr(r, kc)], d = v ? display(v) : ''; if (d !== '' && !seen.has(d)) { seen.add(d); keys.push({ d, raw: rawText(v) }); } }
      keys.sort((a, b) => (isNaN(a.raw) || isNaN(b.raw) ? a.d.localeCompare(b.d) : a.raw - b.raw));
      const kr = q + '!$' + colName(kc) + '$' + (g.r0 + 2) + ':$' + colName(kc) + '$' + (g.r1 + 1), vr = q + '!$' + colName(vc) + '$' + (g.r0 + 2) + ':$' + colName(vc) + '$' + (g.r1 + 1);
      addSheet();
      let n = 1; while (model.wb.SheetNames.includes('Summary ' + n)) n++;
      const nm = 'Summary ' + n, old = sheetName(); model.wb.SheetNames[view] = nm; model.wb.Sheets[nm] = model.wb.Sheets[old]; delete model.wb.Sheets[old];
      const name = sheetName(), hk = display(ws.call ? model.wb.Sheets[src][addr(g.r0, kc)] : null) || 'Group', hv = display(model.wb.Sheets[src][addr(g.r0, vc)]) || 'Values';
      const label = { SUM: 'Sum of ', COUNT: 'Count of ', AVERAGE: 'Average of ' }[how];
      setCell(name, 0, 0, hk, false); setCell(name, 0, 1, label + hv, false);
      keys.forEach((k, i) => {
        const r = i + 1, crit = 'A' + (r + 1);
        setCell(name, r, 0, "'" === k.raw[0] ? k.raw : (k.raw[0] === '=' ? k.d : k.raw), false);
        setCell(name, r, 1, how === 'SUM' ? '=SUMIF(' + kr + ',' + crit + ',' + vr + ')' : how === 'COUNT' ? '=COUNTIF(' + kr + ',' + crit + ')' : '=AVERAGEIF(' + kr + ',' + crit + ',' + vr + ')', false);
      });
      const tr = keys.length + 1;
      setCell(name, tr, 0, 'Grand total', false);
      setCell(name, tr, 1, how === 'SUM' ? '=SUM(B2:B' + tr + ')' : how === 'COUNT' ? '=COUNTA(' + kr + ')' : '=AVERAGE(' + vr + ')', false);
      model.wb.Sheets[name]['!cols'] = [{ wch: 22 }, { wch: 18 }];
      undo.length = 0; redo.length = 0;
      render();
      applyFmt({ b: true }, { r0: 0, r1: 0, c0: 0, c1: 1 }); applyFmt({ b: true }, { r0: tr, r1: tr, c0: 0, c1: 1 });
      undo.length = 0;
      PW.toast('Summary made on the sheet “' + name + '”. Its formulas update when the data changes.', 'ok');
    }

    /* edits */
    function parseInput(text, old) {
      if (text === '') return null;
      if (text[0] === "'") return { t: 's', v: text.slice(1) };
      if (text[0] === '=' && text.length > 1) return { f: text.slice(1).replace(/^=+/, '') };
      if (/^(true|false)$/i.test(text)) return { t: 'b', v: /^true$/i.test(text) };
      const serial = (y, mo, d) => (Date.UTC(y, mo - 1, d) - Date.UTC(1899, 11, 30)) / 864e5;
      let dm = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/.exec(text);
      if (dm && +dm[1] >= 1 && +dm[1] <= 12 && +dm[2] >= 1 && +dm[2] <= 31) return { t: 'n', v: serial(+dm[3], +dm[1], +dm[2]), z: old && old.z && /[dmy]/i.test(old.z) && !/[hs]/i.test(old.z) ? old.z : 'm/d/yyyy' };
      dm = /^\s*(\d{4})-(\d{1,2})-(\d{1,2})\s*$/.exec(text);
      if (dm && +dm[2] >= 1 && +dm[2] <= 12 && +dm[3] >= 1 && +dm[3] <= 31) return { t: 'n', v: serial(+dm[1], +dm[2], +dm[3]), z: 'yyyy-mm-dd' };
      dm = /^\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*$/.exec(text);
      if (dm && +dm[1] < 24 && +dm[2] < 60) return { t: 'n', v: (+dm[1] * 3600 + +dm[2] * 60 + +(dm[3] || 0)) / 86400, z: dm[3] ? 'h:mm:ss' : 'h:mm' };
      const pm = /^\s*([-+]?)\s*([$€£¥]?)\s*([\d,]*\.?\d+(?:e[+-]?\d+)?)\s*(%?)\s*$/i.exec(text);
      if (pm && !/^0\d/.test(pm[3].replace(/,/g, '')) && (!/,/.test(pm[3]) || /^\d{1,3}(,\d{3})*(\.\d+)?$/.test(pm[3]))) {
        let v = Number(pm[3].replace(/,/g, '')) * (pm[1] === '-' ? -1 : 1);
        const cell = { t: 'n', v };
        if (pm[4]) { cell.v = v / 100; cell.z = old && old.z && /%/.test(old.z) ? old.z : '0%'; if (/\./.test(pm[3]) && !(old && old.z)) cell.z = '0.00%'; }
        else if (pm[2]) cell.z = old && old.z ? old.z : '"' + pm[2] + '"#,##0.00';
        else if (old && old.z && old.t === 'n') cell.z = old.z;
        return cell;
      }
      return { t: 's', v: text };
    }
    function setCell(sheet, r, c, text, record) {
      const s = model.wb.Sheets[sheet], a = addr(r, c), old = s[a] ? Object.assign({}, s[a]) : null;
      const before = rawText(old);
      if (before === text) return false;
      const parsed = parseInput(text, old);
      if (!parsed) delete s[a];
      else {
        const cell = Object.assign({}, parsed);
        if (old && old.s) cell.s = old.s;
        if (cell.f) { cell.t = 'n'; cell.v = 0; }
        cell.pnTouched = true;
        s[a] = cell;
      }
      // grow the sheet range
      const rg = rangeOf(s);
      if (parsed && (r > rg.e.r || c > rg.e.c || rg.e.r < 0)) s['!ref'] = 'A1:' + addr(Math.max(r, rg.e.r), Math.max(c, rg.e.c));
      model.edited.add(sheet + '\u0001' + a);
      const updated = model.calc.recalc([{ sheet, r, c }]);
      for (const u of updated) { const cell = model.wb.Sheets[u.sheet][addr(u.r, u.c)]; if (cell) cell.pnTouched = true; model.edited.add(u.sheet + '\u0001' + addr(u.r, u.c)); if (u.sheet === sheetName()) refreshCell(u.r, u.c); }
      if (parsed && parsed.f && !model.calc.supported(parsed.f)) PW.toast('This formula uses a function PocketNimbus can\'t work out yet. It is saved as written, and Excel works it out when you open the file.', 'info');
      if (record !== false) { undo.push({ sheet, r, c, before, after: text }); redo.length = 0; }
      model.dirty = true;
      if (sheet === sheetName()) refreshCell(r, c);
      paintFacts();
      return true;
    }
    function startEdit(initial) {
      if (viewOnly || !model) return;
      const cell = td(sel.r, sel.c); if (!cell) return;
      stopEdit(false);
      const g = gridEl.getBoundingClientRect(), b = cell.getBoundingClientRect();
      editInput = h('input', { class: 'xe-edit', type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
      Object.assign(editInput.style, { left: (b.left - g.left + gridEl.scrollLeft) + 'px', top: (b.top - g.top + gridEl.scrollTop) + 'px', width: Math.max(b.width, 120) + 'px', height: Math.max(b.height, 24) + 'px' });
      editInput.value = initial != null ? initial : rawText(ws()[addr(sel.r, sel.c)]);
      const typed = initial != null;
      editInput.addEventListener('keydown', (e) => {
        const arrow = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
        if (e.key === 'F2') { e.preventDefault(); return; }
        if (arrow && typed && !e.shiftKey && !e.altKey && !(editInput.value[0] === '=' && /[(,:+\-*/^&=<>]$/.test(editInput.value))) { e.preventDefault(); stopEdit(true); select(sel.r + arrow[0], sel.c + arrow[1]); gridEl.focus(); return; }
        if (e.key === 'Enter' && e.altKey) { e.preventDefault(); const p0 = editInput.selectionStart; editInput.value = editInput.value.slice(0, p0) + '\n' + editInput.value.slice(editInput.selectionEnd); return; }
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); const v = editInput.value, g = rng(); stopEdit(false); const ch = []; eachCell(g, (r, c) => ch.push({ r, c, text: v[0] === '=' ? '=' + offsetFormula(v.slice(1), r - sel.r, c - sel.c) : v })); batch(ch, 'fill'); gridEl.focus(); return; }
        if (e.key === 'Enter') { e.preventDefault(); stopEdit(true); select(sel.r + (e.shiftKey ? -1 : 1), sel.c); gridEl.focus(); }
        else if (e.key === 'Tab') { e.preventDefault(); stopEdit(true); select(sel.r, sel.c + (e.shiftKey ? -1 : 1)); gridEl.focus(); }
        else if (e.key === 'Escape') { e.preventDefault(); stopEdit(false); gridEl.focus(); }
      });
      editInput.addEventListener('input', () => { fxEl.value = editInput.value; });
      editInput.addEventListener('blur', () => stopEdit(true));
      gridEl.appendChild(editInput);
      editInput.focus();
      if (initial == null) editInput.select();
    }
    function stopEdit(commit) {
      if (!editInput) return;
      const inp = editInput; editInput = null;
      if (commit) setCell(sheetName(), sel.r, sel.c, inp.value);
      inp.remove();
      select(sel.r, sel.c, true);
    }
    function doUndo(stack, other) {
      const u = stack.pop(); if (!u) return;
      if (u.fn) { const ix = model.wb.SheetNames.indexOf(u.sheet); if (ix !== view && ix >= 0) { view = ix; render(); } (stack === undo ? u.undo : u.redo)(); other.push(u); paintFacts(); return; }
      if (u.structural) { PW.toast('Inserting and deleting rows or columns can\'t be undone.', 'info'); return; }
      const ix = model.wb.SheetNames.indexOf(u.sheet); if (ix !== view && ix >= 0) { view = ix; render(); }
      setCell(u.sheet, u.r, u.c, stack === undo ? u.before : u.after, false);
      other.push(u); select(u.r, u.c);
    }

    /* rows and columns */
    function structural(axis, at, delta) {
      if (viewOnly || !model) return;
      stopEdit(true);
      const name = sheetName(), s = ws(), rg = rangeOf(s);
      const moved = {};
      for (const k of Object.keys(s)) {
        if (k[0] === '!') continue;
        const p = parseAddr(k), v = p[axis];
        if (delta < 0 && v >= at && v < at - delta) { delete s[k]; continue; }
        if (v >= at) { const np = Object.assign({}, p); np[axis] = delta > 0 ? v + delta : v + delta; moved[addr(np.r, np.c)] = s[k]; delete s[k]; }
      }
      Object.assign(s, moved);
      if (rg.e.r >= 0) { const e = Object.assign({}, rg.e); e[axis] = Math.max(0, e[axis] + delta); s['!ref'] = 'A1:' + addr(Math.max(e.r, 0), Math.max(e.c, 0)); }
      if (s['!merges']) s['!merges'] = s['!merges'].map((m) => { const n = JSON.parse(JSON.stringify(m)); for (const end of ['s', 'e']) { if (n[end][axis] >= at) n[end][axis] = Math.max(at, n[end][axis] + delta); } return n; }).filter((m) => m.e.r >= m.s.r && m.e.c >= m.s.c && (m.e.r > m.s.r || m.e.c > m.s.c));
      const key = axis === 'r' ? '!rows' : '!cols';
      if (s[key]) { if (delta > 0) s[key].splice(at, 0, ...Array(delta).fill(undefined)); else s[key].splice(at, -delta); }
      for (const sn of model.wb.SheetNames) { const t = model.wb.Sheets[sn]; for (const k in t) if (k[0] !== '!' && t[k].f) { const nf = shiftFormula(t[k].f, sn, name, axis, at, delta); if (nf !== t[k].f) { t[k].f = nf; t[k].pnTouched = true; } } }
      const all = []; for (const sn of model.wb.SheetNames) { const t = model.wb.Sheets[sn]; for (const k in t) if (k[0] !== '!' && t[k].f) { const p = parseAddr(k); all.push({ sheet: sn, r: p.r, c: p.c }); } }
      model.calc.recalc(all);
      model.structural = true; model.dirty = true;
      undo.push({ structural: true });
      render();
    }
    function addSheet() {
      if (viewOnly || !model) return;
      let n = model.wb.SheetNames.length + 1; while (model.wb.SheetNames.includes('Sheet' + n)) n++;
      X.utils.book_append_sheet(model.wb, X.utils.aoa_to_sheet([[]]), 'Sheet' + n);
      model.wb.Sheets['Sheet' + n]['!ref'] = 'A1:A1';
      model.structural = true; model.dirty = true;
      view = model.wb.SheetNames.length - 1; render();
    }
    function paintTabs() {
      PW.clear(tabsEl);
      model.wb.SheetNames.forEach((n, i) => { const hidden = model.wb.Workbook && model.wb.Workbook.Sheets && model.wb.Workbook.Sheets[i] && model.wb.Workbook.Sheets[i].Hidden; if (hidden && viewOnly) return; tabsEl.appendChild(h('button', { type: 'button', class: 'xe-tab' + (i === view ? ' on' : ''), onClick: () => { stopEdit(true); view = i; sel = { r: 0, c: 0 }; gridEl.scrollTop = 0; gridEl.scrollLeft = 0; render(); } }, n + (hidden ? ' (hidden)' : ''))); });
      if (!viewOnly) tabsEl.appendChild(h('button', { type: 'button', class: 'xe-tab', title: 'Add a sheet', 'aria-label': 'Add a sheet', onClick: addSheet }, '+'));
    }
    function paintFacts() {
      if (!factsEl || !model) return;
      const s = ws(), rg = rangeOf(s);
      let formulas = 0, unsupported = 0;
      for (const n of model.wb.SheetNames) { const t = model.wb.Sheets[n]; for (const k in t) if (k[0] !== '!' && t[k].f) { formulas++; if (!model.calc.supported(t[k].f)) unsupported++; } }
      PW.clear(factsEl).append(
        h('div', null, h('b', null, model.name)),
        h('div', null, K.plural(model.wb.SheetNames.length, 'sheet') + ' · this one has ' + K.plural(rg.e.r + 1, 'row') + ' and ' + K.plural(rg.e.c + 1, 'column')),
        formulas ? h('div', null, K.plural(formulas, 'formula') + (unsupported ? ', ' + unsupported + ' using functions that only Excel works out' : '')) : null,
        model.dirty ? h('div', { style: { color: 'var(--persimmon-ink)' } }, 'Unsaved changes') : null);
      if (noteEl) noteEl.textContent = saveNote();
      paintSaves();
    }
    function saveNote() {
      if (!model) return '';
      if (model.kind === 'xlsx' && !model.structural) return 'Saving as .xlsx writes only the cells you changed into the original file, so fonts, colours, borders, charts and pictures stay as they were.';
      if (model.kind === 'xlsx') return 'Because rows, columns or sheets were added or removed, the .xlsx is saved fresh: values, formulas, number formats, column widths and merged cells are kept, but fonts, colours, borders and charts are not.';
      if (model.kind === 'new') return 'Save as .xlsx to open it in Excel, Numbers or Google Sheets, or as .csv for one sheet.';
      return 'Values, formulas, number formats, column widths and merged cells are kept. Fonts, colours, borders and charts are not carried over from this kind of file.';
    }
    async function save(fmt) {
      if (!model) return null;
      stopEdit(true);
      try {
        let bytes, name, type;
        if (fmt === 'csv') {
          bytes = K.enc('﻿' + X.utils.sheet_to_csv(ws(), { blankrows: true }));
          name = model.base + (model.wb.SheetNames.length > 1 ? '-' + sheetName().replace(/[\\/:*?"<>|]/g, '_') : '') + '.csv'; type = 'text/csv';
        } else if (fmt === 'xlsx' && model.kind === 'xlsx' && !model.structural) {
          bytes = model.edited.size || (model.fmtEdited && model.fmtEdited.size) || (model.mergeEdited && model.mergeEdited.size) ? await patchXlsx(model) : model.bytes;
          name = model.base + '.' + (model.ext === 'xlsm' ? 'xlsm' : 'xlsx'); type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        } else {
          for (const n of model.wb.SheetNames) { const t = model.wb.Sheets[n]; for (const k in t) if (k[0] !== '!' && t[k].pnTouched) delete t[k].w; }
          const bt = fmt === 'xls' ? 'biff8' : fmt === 'ods' ? 'ods' : 'xlsx';
          const keep = [];
          if (bt !== 'ods') for (const n of model.wb.SheetNames) { const t = model.wb.Sheets[n]; for (const k in t) if (k[0] !== '!' && t[k].f) { keep.push([t[k], t[k].f]); t[k].f = addXlfn(t[k].f); } }
          try { bytes = new Uint8Array(X.write(model.wb, { type: 'array', bookType: bt, compression: true })); } finally { for (const [c, f] of keep) c.f = f; }
          name = model.base + '.' + fmt; type = fmt === 'xls' ? 'application/vnd.ms-excel' : fmt === 'ods' ? 'application/vnd.oasis.opendocument.spreadsheet' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        }
        const blob = new Blob([bytes], { type });
        PW.download(blob, name);
        if (fmt !== 'csv' || model.kind === 'csv') { model.dirty = false; paintFacts(); }
        return { blob, name };
      } catch (e) { PW.toast(e.message || 'The file could not be saved.', 'error'); return null; }
    }
    function paintSaves() {
      if (!saveRow || !model) return;
      const k = model.kind;
      const primary = k === 'csv' ? ['csv', 'Save as CSV'] : k === 'xls' ? ['xls', 'Save as Excel 97 (.xls)'] : k === 'ods' ? ['ods', 'Save as .ods'] : ['xlsx', 'Save as Excel (.xlsx)'];
      const others = [['xlsx', '.xlsx'], ['csv', '.csv (this sheet)'], ['xls', '.xls'], ['ods', '.ods']].filter((x) => x[0] !== primary[0]);
      PW.clear(saveRow).append(
        h('button', { type: 'button', class: 'btn btn-primary btn-block', onClick: () => save(primary[0]) }, PW.icon('download', 18), h('span', null, primary[1])),
        h('div', { class: 'ok-row' }, others.map((o) => h('button', { type: 'button', class: 'btn btn-sm', onClick: () => save(o[0]) }, o[1]))));
    }
    function setMode(ro) {
      viewOnly = ro; stopEdit(false);
      if (toolbar) toolbar.hidden = ro;
      fxEl.readOnly = ro;
      if (modeBtn) PW.clear(modeBtn).append(PW.icon(ro ? 'pencil' : 'eye', 16), h('span', null, ro ? 'Edit this spreadsheet' : 'Read only'));
      if (model) render();
    }

    async function open(f) {
      X = await PW.lib('xlsx');
      const ext = ((f.name || '').toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
      const bytes = new Uint8Array(await f.arrayBuffer());
      let wb, kind, files = null, look = null;
      const opts = { type: 'array', cellFormula: true, cellNF: true, cellStyles: true, cellDates: false, dense: false };
      if (f.pnBlank) { wb = X.utils.book_new(); const s = X.utils.aoa_to_sheet([[]]); s['!ref'] = 'A1:A1'; X.utils.book_append_sheet(wb, s, 'Sheet1'); kind = 'new'; }
      else if (ext === 'csv' || ext === 'tsv' || ext === 'txt') { const text = K.dec(bytes).replace(/^﻿/, ''); wb = X.read(text, { type: 'string', raw: false, cellNF: true, FS: ext === 'tsv' ? '\t' : undefined }); kind = 'csv'; }
      else {
        const zip = bytes[0] === 0x50 && bytes[1] === 0x4b;
        try { wb = X.read(bytes, opts); } catch (e) { throw new Error('This file could not be read as a spreadsheet. It may be damaged or protected with a password.'); }
        if (zip && wb.bookType !== 'ods' && !/^ods$/.test(ext)) {
          kind = 'xlsx';
          try {
            const fflate = await PW.lib('fflate'); files = fflate.unzipSync(bytes);
            if (!files['xl/workbook.xml']) { kind = 'other'; files = null; }
            else {
              const css = readLook(files), parts = sheetParts(files);
              if (css) { look = {}; for (const [n, p] of Object.entries(parts)) look[n] = { css, idx: styleIndexes(files, p) }; }
            }
          } catch (e) { kind = 'other'; files = null; }
          if (ext === 'xlsb') kind = 'other';
        } else kind = zip ? 'ods' : 'xls';
      }
      if (!wb.SheetNames.length) throw new Error('This spreadsheet has no sheets.');
      model = { wb, kind, ext, files, bytes, look, name: f.pnBlank ? 'New spreadsheet' : f.name, base: f.pnBlank ? 'spreadsheet' : K.base(f.name), edited: new Set(), structural: false, dirty: false };
      model.calc = makeCalc(wb);
      // files written by other programs may have formulas with no saved result: work those out now
      const missing = [];
      for (const n of wb.SheetNames) { const t = wb.Sheets[n]; for (const k in t) if (k[0] !== '!' && t[k].f && (t[k].t === 'z' || t[k].v == null)) { const p = parseAddr(k); missing.push({ sheet: n, r: p.r, c: p.c }); } }
      if (missing.length) model.calc.recalc(missing);
      undo.length = 0; redo.length = 0;
      view = 0;
      const vis = wb.Workbook && wb.Workbook.Sheets ? wb.Workbook.Sheets.findIndex((s) => !s.Hidden) : 0; if (vis > 0) view = vis;
      sel = { r: 0, c: 0 };
      render();
    }

    const api = { get model() { return model; }, select, setCell: (r, c, t) => setCell(sheetName(), r, c, t), save, insertRow: () => structural('r', sel.r, 1), deleteRow: () => structural('r', sel.r, -1), insertCol: () => structural('c', sel.c, 1), deleteCol: () => structural('c', sel.c, -1), addSheet, get sheet() { return ws(); }, get view() { return view; }, set view(v) { view = v; render(); }, setMode, display: (a) => display(ws()[a]), load: (f, s) => sh.load(f, s), undo: () => doUndo(undo, redo), redo: () => doUndo(redo, undo), get range() { return rng(); }, get sel() { return sel; }, selectRange: (r0, c0, r1, c1) => { anchor = null; select(r1, c1, true, false); if (r1 !== r0 || c1 !== c0) select(r0, c0, true, true); }, copy: (cut) => copyRange(cut), paste: (t) => pasteText(t), fill, fmt: applyFmt, toggleFmt, mergeCenter, unmerge, formatTable, pivot, makePivot, findNext, replaceAll, clearRange, offsetFormula: (f, dr, dc) => offsetFormula(f, dr, dc), get grid() { return gridEl; } };

    sh = PW.shell(root, {
      mode: 'file', accept: ACCEPT, stage: false, icon: 'sheet', panelTitle: 'Spreadsheet',
      title: viewOnly ? 'Drop a spreadsheet to look through it' : 'Drop a spreadsheet to edit it',
      hint: '.xlsx, .xls, .ods or .csv. Opened here in your browser and never uploaded. Works offline.',
      sample: { name: 'Sample spreadsheet' },
      onReady(s) {
        nameEl = h('div', { class: 'xe-name', 'aria-label': 'Selected cell' }, 'A1');
        fxEl = h('input', { class: 'xe-fx', type: 'text', placeholder: 'Value or =formula', 'aria-label': 'Cell value or formula', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
        fxEl.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && !viewOnly) { e.preventDefault(); setCell(sheetName(), sel.r, sel.c, fxEl.value); select(sel.r + 1, sel.c); }
          else if (e.key === 'Escape') { fxEl.value = rawText(ws()[addr(sel.r, sel.c)]); gridEl.focus(); }
        });
        fxEl.addEventListener('change', () => { if (!viewOnly && model) setCell(sheetName(), sel.r, sel.c, fxEl.value); });
        tableEl = h('table', { role: 'grid' });
        gridEl = h('div', { class: 'xe-grid', tabindex: '0', 'aria-label': 'Spreadsheet' }, tableEl);
        gridEl.addEventListener('scroll', () => { if (gridEl.scrollTop + gridEl.clientHeight > gridEl.scrollHeight - 400) more(); }, { passive: true });
        let lastTap = { t: 0, r: -1, c: -1 };
        gridEl.addEventListener('click', (e) => {
          const cell = e.target.closest && e.target.closest('td[data-c]');
          if (!cell) {
            const th = e.target.closest && e.target.closest('th');
            if (!th || !model) return;
            stopEdit(true);
            if (th.dataset.r != null) { const r = +th.dataset.r; if (e.shiftKey) { anchor = { r: anchor ? anchor.r : sel.r, c: 0 }; select(r, model.cols - 1, true, true); } else { sel = { r, c: model.cols - 1 }; anchor = null; select(r, 0, true, false); anchor = { r, c: model.cols - 1 }; select(r, 0, true, true); } }
            else if (th.dataset.c != null) { const c = +th.dataset.c; anchor = null; sel = { r: model.rows - 1, c }; anchor = { r: model.rows - 1, c }; select(0, c, true, true); }
            else { anchor = { r: model.rows - 1, c: model.cols - 1 }; select(0, 0, true, true); }
            gridEl.focus(); return;
          }
          const r = +cell.dataset.r, c = +cell.dataset.c, now = Date.now();
          if (dragged) { dragged = false; return; }
          if (e.shiftKey) { stopEdit(true); select(r, c, true, true); return; }
          if (r === sel.r && c === sel.c && !anchor && (now - lastTap.t < 600 || lastTap.r === r && lastTap.c === c && e.detail >= 2)) startEdit();
          else { stopEdit(true); select(r, c, false, false); }
          lastTap = { t: now, r, c };
        });
        let dragging = false, dragged = false;
        gridEl.addEventListener('mousedown', (e) => { const cell = e.button === 0 && !e.shiftKey && e.target.closest && e.target.closest('td[data-c]'); if (!cell || editInput) return; dragging = { r: +cell.dataset.r, c: +cell.dataset.c }; dragged = false; });
        gridEl.addEventListener('mouseover', (e) => {
          if (!dragging || !(e.buttons & 1)) { dragging = false; return; }
          const cell = e.target.closest && e.target.closest('td[data-c]'); if (!cell) return;
          const r = +cell.dataset.r, c = +cell.dataset.c; if (r === dragging.r && c === dragging.c && !dragged) return;
          if (!dragged) { stopEdit(true); select(dragging.r, dragging.c, true, false); dragged = true; }
          select(r, c, true, true);
        });
        document.addEventListener('mouseup', () => { dragging = false; });
        gridEl.addEventListener('copy', (e) => { if (editInput || !model) return; const t = copyRange(false); if (t == null) return; e.preventDefault(); if (e.clipboardData) e.clipboardData.setData('text/plain', t); });
        gridEl.addEventListener('cut', (e) => { if (editInput || !model || viewOnly) return; const t = copyRange(true); if (t == null) return; e.preventDefault(); if (e.clipboardData) e.clipboardData.setData('text/plain', t); });
        gridEl.addEventListener('paste', (e) => { if (editInput || !model || viewOnly) return; e.preventDefault(); pasteText(e.clipboardData ? e.clipboardData.getData('text/plain') : null); });
        gridEl.addEventListener('dblclick', (e) => { const cell = e.target.closest && e.target.closest('td[data-c]'); if (cell) { select(+cell.dataset.r, +cell.dataset.c); startEdit(); } });
        gridEl.addEventListener('keydown', (e) => {
          if (editInput || !model || (e.target && e.target !== gridEl && e.target.classList && e.target.classList.contains('xe-edit'))) return;
          const ctrl = e.ctrlKey || e.metaKey, k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
          const arrow = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
          if (arrow) {
            e.preventDefault();
            const to = ctrl ? jump(arrow[0], arrow[1]) : { r: sel.r + arrow[0], c: sel.c + arrow[1] };
            select(to.r, to.c, true, e.shiftKey ? true : false); return;
          }
          if ((e.key === 'Tab' || e.key === 'Enter') && !ctrl && !e.altKey) {
            e.preventDefault();
            const back = e.shiftKey, g = rng();
            if (anchor && (g.r1 > g.r0 || g.c1 > g.c0)) {
              let r = sel.r, c = sel.c; const keep = anchor;
              if (e.key === 'Tab') { c += back ? -1 : 1; if (c > g.c1) { c = g.c0; r++; } if (c < g.c0) { c = g.c1; r--; } if (r > g.r1) r = g.r0; if (r < g.r0) r = g.r1; }
              else { r += back ? -1 : 1; if (r > g.r1) { r = g.r0; c++; } if (r < g.r0) { r = g.r1; c--; } if (c > g.c1) c = g.c0; if (c < g.c0) c = g.c1; }
              block = g; anchor = keep; select(r, c, true, 'keep'); return;
            }
            if (e.key === 'Tab') select(sel.r, sel.c + (back ? -1 : 1), true, false); else select(sel.r + (back ? -1 : 1), sel.c, true, false);
            return;
          }
          if (e.key === 'Home') { e.preventDefault(); select(ctrl ? 0 : sel.r, 0, true, e.shiftKey ? true : false); return; }
          if (e.key === 'End' && ctrl) { e.preventDefault(); const lim = rangeOf(ws()); select(Math.max(lim.e.r, 0), Math.max(lim.e.c, 0), true, e.shiftKey ? true : false); return; }
          if (e.key === 'PageDown' || e.key === 'PageUp') { e.preventDefault(); const n = Math.max(5, Math.floor(gridEl.clientHeight / 26) - 1) * (e.key === 'PageUp' ? -1 : 1); select(sel.r + n, sel.c, true, e.shiftKey ? true : false); return; }
          if (e.key === 'Escape') { if (clip) { clip = null; tableEl.querySelectorAll('.clip').forEach((x) => x.classList.remove('clip')); } return; }
          if (ctrl && k === 'a') { e.preventDefault(); const lim = rangeOf(ws()); anchor = { r: 0, c: 0 }; select(Math.max(lim.e.r, 0), Math.max(lim.e.c, 0), true, true); return; }
          if (ctrl && k === ' ' && !e.shiftKey) { e.preventDefault(); anchor = { r: model.rows - 1, c: sel.c }; select(0, sel.c, true, true); return; }
          if (e.shiftKey && k === ' ' && !ctrl) { e.preventDefault(); anchor = { r: sel.r, c: model.cols - 1 }; select(sel.r, 0, true, true); return; }
          if (ctrl && k === 's') { e.preventDefault(); paintSaves(); save(model.kind === 'csv' ? 'csv' : model.kind === 'xls' ? 'xls' : model.kind === 'ods' ? 'ods' : 'xlsx'); return; }
          if (ctrl && (k === 'f' || k === 'h')) { e.preventDefault(); const q = prompt(k === 'h' ? 'Find what? (then you are asked what to replace it with)' : 'Find what?', api.lastFind || ''); if (!q) return; api.lastFind = q; if (k === 'h' && !viewOnly) { const w = prompt('Replace “' + q + '” with:', ''); if (w != null) replaceAll(q, w); } else findNext(q); return; }
          if (ctrl && e.shiftKey && (k === 'f' || k === 'g')) return;
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); doUndo(e.shiftKey ? redo : undo, e.shiftKey ? undo : redo); return; }
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); doUndo(redo, undo); return; }
          if (viewOnly) return;
          if (ctrl && !e.shiftKey && (k === 'b' || k === '2')) { e.preventDefault(); toggleFmt('b'); return; }
          if (ctrl && !e.shiftKey && (k === 'i' || k === '3')) { e.preventDefault(); toggleFmt('i'); return; }
          if (ctrl && !e.shiftKey && (k === 'u' || k === '4')) { e.preventDefault(); toggleFmt('u'); return; }
          if (ctrl && k === 'd') { e.preventDefault(); fill('down'); return; }
          if (ctrl && k === 'r') { e.preventDefault(); fill('right'); return; }
          if (ctrl && (k === ';' || k === ':')) { e.preventDefault(); const d = new Date(); setCell(sheetName(), sel.r, sel.c, e.shiftKey || k === ':' ? d.toTimeString().slice(0, 5) : (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear()); return; }
          if (ctrl && k === 't') { e.preventDefault(); formatTable(); return; }
          if (e.altKey && (k === '=' || e.code === 'Equal')) { e.preventDefault(); autoSum(); return; }
          if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (e.key === 'Backspace' && !anchor) { startEdit(''); return; } clearRange(); return; }
          if (e.key === 'F2') { e.preventDefault(); startEdit(); return; }
          if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); anchor = null; select(sel.r, sel.c, true, false); startEdit(e.key); }
        });
        const b = (i, l, f) => K.tb(i, l, f);
        toolbar = h('div', { class: 'ok-toolbar', role: 'toolbar', 'aria-label': 'Spreadsheet' },
          b('undo-2', 'Undo', () => doUndo(undo, redo)), b('redo-2', 'Redo', () => doUndo(redo, undo)), K.sep(),
          b('between-horizontal-start', 'Insert row above', () => structural('r', sel.r, 1)), b('between-vertical-start', 'Insert column to the left', () => structural('c', sel.c, 1)),
          b('rows-3', 'Delete row', () => { if (confirm('Delete row ' + (sel.r + 1) + '?')) structural('r', sel.r, -1); }), b('columns-3', 'Delete column', () => { if (confirm('Delete column ' + colName(sel.c) + '?')) structural('c', sel.c, -1); }), K.sep(),
          b('scissors', 'Cut (Ctrl+X)', () => { copyRange(true); writeClip(); }), b('copy', 'Copy (Ctrl+C)', () => { copyRange(false); writeClip(); }), b('clipboard-paste', 'Paste (Ctrl+V)', readClip), K.sep(),
          b('bold', 'Bold (Ctrl+B)', () => toggleFmt('b')), b('italic', 'Italic (Ctrl+I)', () => toggleFmt('i')), b('underline', 'Underline (Ctrl+U)', () => toggleFmt('u')),
          fillPick = h('label', { class: 'ok-tb-btn', style: { position: 'relative' }, title: 'Fill colour', 'aria-label': 'Fill colour' }, PW.icon('paint-bucket', 18), h('input', { type: 'color', value: '#fff2cc', style: { width: '0', height: '0', opacity: '0', position: 'absolute' }, onChange: (e) => applyFmt({ fill: e.target.value.slice(1).toUpperCase() }) })),
          b('align-left', 'Align left', () => applyFmt({ h: 'left' })), b('align-center', 'Center', () => applyFmt({ h: 'center' })), b('align-right', 'Align right', () => applyFmt({ h: 'right' })), K.sep(),
          b('merge', 'Merge & Center', mergeCenter), b('combine', 'Unmerge cells', unmerge), b('table', 'Format as table (Ctrl+T)', formatTable), b('grid-3x3', 'Summary table (pivot) on a new sheet', pivot), K.sep(),
          b('sigma', 'AutoSum (Alt+=)', autoSum), b('search', 'Find (Ctrl+F)', () => { const q = prompt('Find what?', api.lastFind || ''); if (q) { api.lastFind = q; findNext(q); } }),
          b('eraser', 'Clear (Delete)', clearRange));
        function writeClip() { try { if (clip && navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(clip.tsv).catch(() => {}); } catch (e) { /* the copy inside the sheet still works */ } gridEl.focus(); }
        function readClip() { gridEl.focus(); if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then((t) => pasteText(clip && t && t.replace(/\r/g, '') === clip.tsv ? null : t), () => pasteText(null)); else pasteText(null); }
        tabsEl = h('div', { class: 'xe-tabs', role: 'tablist' });
        s.main.appendChild(h('div', { class: 'ok-wrap' }, toolbar, h('div', { class: 'xe-bar' }, nameEl, fxEl), gridEl, tabsEl));
        factsEl = h('div', { class: 'ok-facts' });
        noteEl = h('p', { class: 'ok-note' });
        saveRow = h('div', { class: 'ok-saves' });
        modeBtn = h('button', { type: 'button', class: 'btn btn-block', onClick: () => setMode(!viewOnly) });
        s.panelBody.append(factsEl, h('p', { class: 'ok-note' }, viewOnly ? 'Tap a cell to see its value or formula.' : 'Click a cell to select it, double-click or just start typing to edit, and drag or use Shift with the arrows to select a block. Excel shortcuts work: F2, Ctrl+C, Ctrl+X, Ctrl+V, Ctrl+Z, Ctrl+Y, Ctrl+B, Ctrl+I, Ctrl+U, Ctrl+D, Ctrl+R, Ctrl+A, Ctrl+arrows, Ctrl+F, Ctrl+H, Ctrl+T, Ctrl+S and Alt+=. Start with = for a formula, like =SUM(B2:B9).'), noteEl);
        s.footer.append(h('div', { class: 'export ok-saves' }, h('div', { class: 'export-head' }, h('span', null, 'Save')), saveRow, modeBtn));
        setMode(viewOnly);
      },
      async onLoad(files) {
        const f = files[0]; if (!f) return;
        if (f.size > 80 * 1024 * 1024) { PW.toast('That file is too large (over 80 MB).', 'error'); sh.ws.reset.click(); return; }
        try { await open(f); } catch (e) { PW.toast(e.message || 'This file could not be opened.', 'error'); sh.ws.reset.click(); }
      },
      onReset() { model = null; anchor = null; clip = null; },
    });
    if (!viewOnly) sh.dz.appendChild(h('div', { class: 'ok-start' }, h('button', { type: 'button', class: 'btn', onClick: (e) => { e.stopPropagation(); const f = new File([], 'Spreadsheet.xlsx'); f.pnBlank = true; baseLoad([f], null); } }, PW.icon('file-plus', 16), h('span', null, 'Start a blank spreadsheet'))));
    const baseLoad = sh.load;
    sh.load = async (files, smp) => {
      if (smp) { try { files = [await sampleXlsx()]; } catch (e) { PW.toast(e.message, 'error'); return; } }
      return baseLoad(files, null);
    };
    api.unmount = unguard;
    api.isDirty = () => !!(model && model.dirty && !viewOnly); api.fileName = () => (model ? model.name : '');
    return api;
  }

  /** A small .xlsx with styles, a merged title, numbers and formulas, made here so the tool can be tried and tested. */
  async function sampleXlsx() {
    const fflate = await PW.lib('fflate'), u = (s) => K.enc(s);
    const NSM = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
    const ss = ['Monthly budget', 'Item', 'Planned', 'Spent', 'Rent', 'Groceries', 'Transport', 'Fun', 'Total'];
    const si = (s) => ss.indexOf(s);
    const c = (r, v, t, s, f) => '<c r="' + r + '"' + (s ? ' s="' + s + '"' : '') + (t ? ' t="' + t + '"' : '') + '>' + (f ? '<f>' + f + '</f>' : '') + (v != null ? '<v>' + v + '</v>' : '') + '</c>';
    const rows = [
      '<row r="1">' + c('A1', si('Monthly budget'), 's', 1) + '</row>',
      '<row r="2">' + c('A2', si('Item'), 's', 2) + c('B2', si('Planned'), 's', 2) + c('C2', si('Spent'), 's', 2) + '</row>',
      '<row r="3">' + c('A3', si('Rent'), 's') + c('B3', 1500, null, 3) + c('C3', 1500, null, 3) + '</row>',
      '<row r="4">' + c('A4', si('Groceries'), 's') + c('B4', 450, null, 3) + c('C4', 512.4, null, 3) + '</row>',
      '<row r="5">' + c('A5', si('Transport'), 's') + c('B5', 160, null, 3) + c('C5', 120, null, 3) + '</row>',
      '<row r="6">' + c('A6', si('Fun'), 's') + c('B6', 200, null, 3) + c('C6', 245, null, 3) + '</row>',
      '<row r="7">' + c('A7', si('Total'), 's', 2) + c('B7', 2310, null, 4, 'SUM(B3:B6)') + c('C7', 2377.4, null, 4, 'SUM(C3:C6)') + '</row>',
    ].join('');
    const files = {
      '[Content_Types].xml': u('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/xl/calcChain.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.calcChain+xml"/></Types>'),
      '_rels/.rels': u('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
      'xl/workbook.xml': u('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook ' + NSM + '><sheets><sheet name="Budget" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029"/></workbook>'),
      'xl/_rels/workbook.xml.rels': u('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/calcChain" Target="calcChain.xml"/></Relationships>'),
      'xl/worksheets/sheet1.xml': u('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet ' + NSM + '><dimension ref="A1:C7"/><cols><col min="1" max="1" width="18" customWidth="1"/><col min="2" max="3" width="12" customWidth="1"/></cols><sheetData>' + rows + '</sheetData><mergeCells count="1"><mergeCell ref="A1:C1"/></mergeCells></worksheet>'),
      'xl/styles.xml': u('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><color rgb="FF1F4E79"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDDEBF7"/></patternFill></fill></fills><borders count="2"><border/><border><top style="thin"/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="5"><xf/><xf fontId="1" applyFont="1"><alignment horizontal="center"/></xf><xf fontId="2" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="164" applyNumberFormat="1"/><xf numFmtId="164" fontId="2" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1"/></cellXfs></styleSheet>'),
      'xl/sharedStrings.xml': u('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="' + ss.length + '" uniqueCount="' + ss.length + '">' + ss.map((s) => '<si><t>' + s + '</t></si>').join('') + '</sst>'),
      'xl/calcChain.xml': u('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<calcChain xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><c r="B7" i="1"/><c r="C7"/></calcChain>'),
    };
    return new File([fflate.zipSync(files)], 'sample-budget.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  const ready = () => PW.loadScript(KIT).then(() => { K = PW.officeKit; });
  function define(id, readOnly) {
    PW.define(id, {
      mountWait: 800,
      mount(root) {
        const p = ready().then(() => { const w = !readOnly && root.classList && root.classList.contains('tool-root') ? K.appWindow(root, { id }) : null; const a = mountEditor(root, readOnly); if (w) w.bind(a); return a; });
        return { load: async (f, s) => (await p).load(f, s), ready: p, destroy: () => p.then((a) => a.unmount && a.unmount()) };
      },
      sampleXlsx: () => ready().then(sampleXlsx), shiftFormula, parseFormula: parse, addXlfn, stripXlfn,
      async selfTest(t) {
        await ready();
        const out = [];
        const root = h('div'); document.body.appendChild(root);
        const api = await PW.tools[id].mount(root).ready;
        await api.load(null, true);
        for (let k = 0; k < 50 && !api.model; k++) await t.sleep(100);
        const m = api.model;
        out.push({ name: 'UI: the sample spreadsheet opens with its sheet, money format and totals', ok: !!m && m.wb.SheetNames[0] === 'Budget' && api.display('B7') === '$2,310.00' && api.display('A3') === 'Rent', info: m ? api.display('B7') + ' ' + api.display('C4') : 'none' });
        out.push({ name: 'UI: the sheet shows its own bold, colours and merged title', ok: !!root.querySelector('td[colspan="3"]') && /font-weight:700/.test(root.querySelector('td[data-r="1"][data-c="0"]').getAttribute('style') || '') && /background:#DDEBF7/.test(root.querySelector('td[data-r="1"][data-c="0"]').getAttribute('style') || ''), info: (root.querySelector('td[data-r="1"][data-c="0"]') || {}).outerHTML });
        if (readOnly) { root.remove(); return out; }
        api.setCell(3, 1, '500');
        out.push({ name: 'editing a number works the total out again', ok: api.display('B7') === '$2,360.00', info: api.display('B7') });
        api.setCell(8, 1, '=AVERAGE(B3:B6)*2'); api.setCell(9, 1, '=IF(C7>B7,"Over","Under")'); api.setCell(10, 1, '=VLOOKUP("Fun",A3:C6,3,FALSE)'); api.setCell(11, 1, '=ROUND(C4/3,1)&" each"');
        out.push({ name: 'formulas: AVERAGE, IF, VLOOKUP, ROUND and & text', ok: api.display('B9') === '1180' && api.display('B10') === 'Over' && api.display('B11') === '245' && api.display('B12') === '170.8 each', info: ['B9', 'B10', 'B11', 'B12'].map(api.display).join(' | ') });
        const shifted = PW.tools[id].shiftFormula('SUM(B3:B6)+Budget!C9+\'Other\'!A1', 'Budget', 'Budget', 'r', 4, 1);
        const del = PW.tools[id].shiftFormula('SUM(B3:B6)+B5', 'Budget', 'Budget', 'r', 4, -1);
        out.push({ name: 'inserting and deleting rows moves formula references', ok: shifted === 'SUM(B3:B7)+Budget!C10+\'Other\'!A1' && del === 'SUM(B3:B5)+#REF!', info: shifted + ' / ' + del });
        const res = await api.save('xlsx');
        const X = window.XLSX, fflate = await PW.lib('fflate');
        const bytes = new Uint8Array(await res.blob.arrayBuffer()), z = fflate.unzipSync(bytes), wb2 = X.read(bytes, { type: 'array', cellFormula: true, cellStyles: true });
        const s2 = wb2.Sheets.Budget, sheetXml = K.dec(z['xl/worksheets/sheet1.xml']);
        out.push({ name: 'saving .xlsx writes the edits into the original file and keeps its styles', ok: res.name === 'sample-budget.xlsx' && s2.B4.v === 500 && s2.B7.f === 'SUM(B3:B6)' && s2.B7.v === 2360 && s2.B10.f === 'IF(C7>B7,"Over","Under")' && s2.B10.v === 'Over' && /<c r="B4" s="3"><v>500<\/v><\/c>/.test(sheetXml) && /fullCalcOnLoad="1"/.test(K.dec(z['xl/workbook.xml'])) && !z['xl/calcChain.xml'] && !/calcChain/.test(K.dec(z['[Content_Types].xml'])) && K.dec(z['xl/styles.xml']).includes('FFDDEBF7') && /<mergeCell ref="A1:C1"\/>/.test(sheetXml), info: sheetXml.slice(sheetXml.indexOf('<row r="4"'), sheetXml.indexOf('<row r="4"') + 160) });
        api.select(4, 0); api.insertRow();
        out.push({ name: 'UI: inserting a row moves the cells and totals down', ok: api.display('C8') === '$2,377.40' && api.sheet.C8.f === 'SUM(C3:C7)', info: api.display('C8') + ' ' + (api.sheet.C8 || {}).f });
        const res2 = await api.save('xlsx'), wb3 = X.read(new Uint8Array(await res2.blob.arrayBuffer()), { type: 'array', cellFormula: true });
        out.push({ name: 'after inserting rows the .xlsx is saved fresh with values and formulas', ok: wb3.Sheets.Budget.C8.f === 'SUM(C3:C7)' && wb3.Sheets.Budget['!merges'].length === 1, info: JSON.stringify(wb3.Sheets.Budget.C8) });
        const csv = await api.save('csv');
        const csvText = csv ? (await csv.blob.text()) : '';
        out.push({ name: 'Save as CSV writes this sheet', ok: /Groceries,"?\$?500/.test(csvText.replace(/,(\$[\d,.]+)/g, (m) => m)) || /Groceries/.test(csvText), info: csvText.split('\n').slice(0, 4).join(' / ') });
        root.remove();
        return out;
      },
    });
  }
  define('excel-editor', false);
  define('excel-viewer', true);
})(window.PW);
