/* Utilities kit: shared screens for the Utilities tools.
 * - calc(root, id): forms described by a spec (fields in, results out) for converters, money, maths, dates, health and random tools.
 * - live(root, id): the Scientific Calculator, Stopwatch, Timer, Countdown, Pomodoro and World Clock.
 * The maths is in tools/_util-core.js. Everything runs in this browser. Numbers you type are remembered on this device (localStorage pw:util:*). */
(function (PW) {
  'use strict';
  const h = (...a) => PW.h(...a);
  const U = PW.utilCore;
  const store = {
    get(k, d) { try { const v = localStorage.getItem('pw:util:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('pw:util:' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };
  if (!document.getElementById('util-css')) {
    document.head.appendChild(h('style', { id: 'util-css' }, `
    .ut-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
    .ut-f label { display: block; font-size: 12.5px; color: var(--muted); margin-bottom: 4px; }
    .ut-f .input, .ut-f select, .ut-f textarea { font-size: 16px; width: 100%; box-sizing: border-box; }
    .ut-f textarea { min-height: 110px; resize: vertical; font-family: inherit; }
    .ut-f.wide { grid-column: 1 / -1; }
    .ut-res { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-top: 14px; }
    .ut-r { border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; background: #fff; min-width: 0; }
    .ut-r span { display: block; font-size: 12px; color: var(--muted); }
    .ut-r b { display: block; font-size: 20px; font-variant-numeric: tabular-nums; margin-top: 2px; overflow-wrap: anywhere; }
    .ut-r.main { border-color: var(--ink); }
    .ut-r.long { grid-column: 1 / -1; }
    .ut-r.long b { font-size: 15px; font-weight: 600; font-family: ui-monospace, Menlo, monospace; white-space: pre-wrap; max-height: 320px; overflow: auto; }
    .ut-r .sw { display: block; height: 54px; border-radius: 8px; margin: 6px 0 4px; border: 1px solid rgba(0,0,0,.08); }
    .ut-r button { margin-top: 6px; }
    .ut-err { margin-top: 14px; border: 1px solid #e3b8ad; background: #fdf1ee; color: #8a2f1d; border-radius: 12px; padding: 10px 12px; font-size: 14px; }
    .ut-note { color: var(--muted); font-size: 12.5px; margin-top: 10px; }
    .ut-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
    .ut-cam { width: 100%; max-height: 60vh; border-radius: 12px; background: #000; margin: 8px 0; object-fit: cover; }
    .ut-qrtext { white-space: pre-wrap; word-break: break-all; font-size: 13px; margin: 8px 0; max-height: 240px; overflow: auto; }
    .ut-big { font-size: clamp(40px, 12vw, 72px); font-weight: 700; font-variant-numeric: tabular-nums; text-align: center; letter-spacing: .01em; line-height: 1.1; margin: 8px 0; }
    .ut-sub { text-align: center; color: var(--muted); font-size: 14px; }
    .ut-laps { width: 100%; border-collapse: collapse; margin-top: 12px; font-variant-numeric: tabular-nums; }
    .ut-laps td { padding: 6px 4px; border-bottom: 1px solid var(--line); }
    .ut-laps td:last-child { text-align: right; }
    .ut-calc-screen { border: 1px solid var(--line); border-radius: 12px; background: #fff; padding: 10px 12px; }
    .ut-calc-screen input { width: 100%; border: 0; font-size: 22px; font-family: ui-monospace, Menlo, monospace; background: transparent; outline: none; padding: 4px 0; box-sizing: border-box; }
    .ut-calc-screen .val { text-align: right; font-size: 30px; font-weight: 700; font-variant-numeric: tabular-nums; min-height: 38px; overflow-wrap: anywhere; }
    .ut-keys { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin-top: 10px; }
    .ut-keys button { padding: 12px 0; font-size: 16px; border-radius: 10px; border: 1px solid var(--line); background: #fff; color: inherit; cursor: pointer; touch-action: manipulation; }
    .ut-keys button.op { background: #f4efe7; }
    .ut-keys button.eq { background: var(--ink); color: #fff; border-color: var(--ink); }
    .ut-hist { list-style: none; padding: 0; margin: 0; font-family: ui-monospace, Menlo, monospace; font-size: 13px; }
    .ut-hist li { padding: 6px 0; border-bottom: 1px solid var(--line); cursor: pointer; overflow-wrap: anywhere; }
    .ut-clocks { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; }
    .ut-clock { border: 1px solid var(--line); border-radius: 12px; background: #fff; padding: 12px; position: relative; }
    .ut-clock .t { font-size: 30px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .ut-clock .z { font-size: 13px; color: var(--muted); }
    .ut-clock .x { position: absolute; top: 6px; right: 6px; }
    .ut-ring { height: 8px; background: var(--line); border-radius: 99px; overflow: hidden; margin: 8px 0 4px; }
    .ut-ring i { display: block; height: 100%; background: var(--ink); width: 0; transition: width .3s linear; }
    `));
  }

  /* ---------- formatting ---------- */
  const ok = U.ok, nice = U.nice;
  const curStore = () => { try { const v = JSON.parse(localStorage.getItem('pw:biz:cur')); return v || 'USD'; } catch (e) { return 'USD'; } };
  let currency = curStore();
  const CURRENCIES = ['USD', 'CAD', 'EUR', 'GBP', 'AUD', 'NZD', 'INR', 'JPY', 'CNY', 'CHF', 'SEK', 'NOK', 'DKK', 'SGD', 'HKD', 'MXN', 'BRL', 'ZAR', 'AED', 'PHP'];
  function money(n) { if (!ok(n)) return '–'; try { return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(n); } catch (e) { return currency + ' ' + n.toFixed(2); } }
  const dec = (n, d) => (ok(n) ? n.toLocaleString(undefined, { maximumFractionDigits: d == null ? 2 : d }) : '–');
  function fmt(kind, v) {
    if (kind === 'text' || kind === 'long' || kind === 'color') return v == null || v === '' ? '–' : String(v);
    if (kind === 'money') return money(v);
    if (kind === 'pct') return ok(v) ? dec(v, 2) + '%' : '–';
    if (kind === 'int') return ok(v) ? Math.round(v).toLocaleString() : '–';
    if (kind === 'd2') return dec(v, 2);
    if (kind === 'd4') return dec(v, 4);
    return nice(v);
  }
  const rnd = (n) => { const a = new Uint32Array(1); const lim = Math.floor(4294967296 / n) * n; let x; do { crypto.getRandomValues(a); x = a[0]; } while (x >= lim); return x % n; };
  const today = () => U.ymd(new Date());
  const nowLocal = () => { const d = new Date(); d.setSeconds(0, 0); return U.ymd(d) + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const longDate = (d) => d ? d.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : '–';
  const need = (d, what) => { if (!d) throw new Error('Pick ' + what + '.'); return d; };
  const zoneOpts = () => U.zones().map((z) => [z, z.replace(/_/g, ' ')]);
  const zoneLabel = (z, ms) => z.replace(/_/g, ' ') + ' (UTC' + U.offsetStr(-U.tzOffset(z, ms)) + ')';
  const inZone = (ms, z, o) => new Intl.DateTimeFormat(undefined, Object.assign({ timeZone: z, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }, o || {})).format(new Date(ms));
  const lines = (s) => String(s).split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  const yes = (v) => v === 'yes';

  /* ---------- converters ---------- */
  function convSpec(cat, from, to, val) {
    const opts = () => U.UNITS[cat].u.map((x) => [x[0], x[1]]);
    return { fields: [['val', 'Value', val, 'num'], ['from', 'From', from, 'sel', opts], ['to', 'To', to, 'sel', opts]],
      calc: (v) => convRows(cat, v.val, v.from, v.to) };
  }
  function convRows(cat, val, from, to) {
    if (!ok(val)) throw new Error('Type a number to convert.');
    const C = U.UNITS[cat], base = U.toBase(cat, from, val), name = (u) => C.u.find((x) => x[0] === u)[1];
    const rows = [[val + ' ' + name(from) + ' in ' + name(to), U.fromBase(cat, to, base), 'num', 1]];
    C.u.forEach((x) => { if (x[0] !== to) rows.push([x[1], U.fromBase(cat, x[0], base), 'num']); });
    return rows;
  }

  /* ---------- the specs ---------- */
  // field: [key, label, default, kind, options]   kinds: num money pct text area date time datetime sel
  // result: [label, value, kind, main]            kinds: num d2 d4 int money pct text long color
  const C = {
    'unit-converter': { fields: [['cat', 'Measure', 'length', 'sel', () => Object.keys(U.UNITS).map((k) => [k, U.UNITS[k].name])], ['val', 'Value', 1, 'num'],
      ['from', 'From', 'mi', 'sel', (v) => U.UNITS[v.cat].u.map((x) => [x[0], x[1]])], ['to', 'To', 'km', 'sel', (v) => U.UNITS[v.cat].u.map((x) => [x[0], x[1]])]],
      rebuildOn: { cat: (v) => { const u = U.UNITS[v.cat].u; v.from = u[0][0]; v.to = u[1][0]; } },
      calc: (v) => convRows(v.cat, v.val, v.from, v.to), expect: '1.609344' },
    'length-converter': Object.assign(convSpec('length', 'in', 'cm', 12), { expect: '30.48' }),
    'weight-converter': Object.assign(convSpec('weight', 'lb', 'kg', 150), { expect: '68.0388555' }),
    'temperature-converter': Object.assign(convSpec('temperature', 'F', 'C', 72), { expect: '22.22222222' }),
    'speed-converter': Object.assign(convSpec('speed', 'mph', 'km/h', 60), { expect: '96.56064' }),
    'area-converter': Object.assign(convSpec('area', 'ft2', 'm2', 1000), { expect: '92.90304' }),
    'volume-converter': Object.assign(convSpec('volume', 'cup', 'ml', 2), { expect: '473.176473' }),
    'bytes-converter': Object.assign(convSpec('bytes', 'GB', 'GiB', 500), { expect: '465.6612873' }),

    'number-base-converter': { fields: [['n', 'Number', '255', 'text'], ['base', 'Written in base', 'auto', 'sel', () => [['auto', 'Guess (0x, 0b, 0o or decimal)']].concat([2, 8, 10, 16].concat(Array.from({ length: 35 }, (_, i) => i + 2).filter((b) => ![2, 8, 10, 16].includes(b))).map((b) => [String(b), 'Base ' + b + ({ 2: ' (binary)', 8: ' (octal)', 10: ' (decimal)', 16: ' (hex)' }[b] || '')]))],
      ['out', 'Also show base', '36', 'sel', () => Array.from({ length: 35 }, (_, i) => [String(i + 2), 'Base ' + (i + 2)])]],
      calc: (v) => { const b = v.base === 'auto' ? U.detectBase(v.n) : +v.base, n = U.parseBig(v.n, b), bits = n < 0n ? (-n).toString(2).length : n.toString(2).length;
        return [['Decimal', U.group(U.toBaseStr(n, 10), 3).replace(/ /g, ','), 'long', 1], ['Hexadecimal', U.toBaseStr(n, 16).toUpperCase(), 'long'], ['Binary', U.group(U.toBaseStr(n, 2), 4), 'long'], ['Octal', U.toBaseStr(n, 8), 'long'],
          ['Base ' + v.out, U.toBaseStr(n, +v.out).toUpperCase(), 'long'], ['Bits needed', bits, 'int'], ['Bytes needed', Math.ceil(bits / 8), 'int']]; }, expect: '255' },
    'roman-numerals': { fields: [['n', 'Number or Roman numeral', '2026', 'text']],
      calc: (v) => { const s = v.n.trim(); if (/^\d+$/.test(s)) { const r = U.toRoman(+s); return [['Roman numeral', r, 'text', 1], ['Number', +s, 'int'], ['How it adds up', r.match(/CM|CD|XC|XL|IX|IV|[MDCLXVI]/g).join(' + '), 'text']]; }
        const n = U.fromRoman(s); return [['Number', n, 'int', 1], ['Roman numeral', s.toUpperCase(), 'text']]; }, note: 'Standard Roman numerals go from 1 (I) to 3999 (MMMCMXCIX).', expect: 'MMXXVI' },

    'percentage-calculator': { fields: [['a', 'Percent', 15, 'num'], ['b', 'Of the number', 200, 'num']],
      calc: (v) => [[v.a + '% of ' + v.b, v.a / 100 * v.b, 'num', 1], [v.a + ' is this % of ' + v.b, v.b ? v.a / v.b * 100 : NaN, 'pct'], [v.b + ' plus ' + v.a + '%', v.b * (1 + v.a / 100), 'num'], [v.b + ' minus ' + v.a + '%', v.b * (1 - v.a / 100), 'num'], [v.b + ' is ' + v.a + '% of', v.a ? v.b / v.a * 100 : NaN, 'num']], expect: '30' },
    'percentage-change': { fields: [['a', 'From', 80, 'num'], ['b', 'To', 100, 'num']],
      calc: (v) => [['Change', v.a ? (v.b - v.a) / Math.abs(v.a) * 100 : NaN, 'pct', 1], ['Difference', v.b - v.a, 'num'], ['Percent difference (either way)', (v.a + v.b) ? Math.abs(v.b - v.a) / ((Math.abs(v.a) + Math.abs(v.b)) / 2) * 100 : NaN, 'pct'], ['Multiplier', v.a ? v.b / v.a : NaN, 'd4'], ['Going back is a change of', v.b ? (v.a - v.b) / Math.abs(v.b) * 100 : NaN, 'pct']], expect: '25%' },
    'ratio-calculator': { fields: [['a', 'A', 1920, 'num'], ['b', 'B', 1080, 'num'], ['na', 'New A (to scale)', 1280, 'num']],
      calc: (v) => { const sc = 1e6, ia = Math.round(v.a * sc), ib = Math.round(v.b * sc), g = Number(U.bgcd(BigInt(ia), BigInt(ib))) || 1;
        return [['Simplest ratio', (ia / g) + ' : ' + (ib / g), 'text', 1], ['As 1 : x', '1 : ' + nice(v.b / v.a), 'text'], ['As x : 1', nice(v.a / v.b) + ' : 1', 'text'], ['B for the new A', v.a ? v.na * v.b / v.a : NaN, 'num'], ['A share', v.a / (v.a + v.b) * 100, 'pct'], ['B share', v.b / (v.a + v.b) * 100, 'pct']]; }, expect: '16 : 9' },
    'proportion-calculator': { fields: [['a', 'A', 3, 'num'], ['b', 'is to B', 4, 'num'], ['c', 'as C', 9, 'num']],
      calc: (v) => { const x = v.a ? v.b * v.c / v.a : NaN; return [['X (so A : B = C : X)', x, 'num', 1], ['Check', v.a + '/' + v.b + ' = ' + v.c + '/' + nice(x), 'text'], ['Scale factor', v.a ? v.c / v.a : NaN, 'd4']]; }, expect: '12' },
    'average-calculator': { fields: [['list', 'Numbers (any separator)', '4, 8, 15, 16, 23, 42', 'area']],
      calc: (v) => { const s = U.summary(U.numbers(v.list)); if (!s) throw new Error('Type some numbers.');
        return [['Average (mean)', s.mean, 'num', 1], ['Median', s.median, 'num'], ['Mode', s.modes.length ? s.modes.map(nice).join(', ') : 'No repeats', 'text'], ['Sum', s.sum, 'num'], ['Count', s.n, 'int'], ['Smallest', s.min, 'num'], ['Largest', s.max, 'num'], ['Range', s.range, 'num'], ['Geometric mean', s.geo, 'num'], ['Harmonic mean', s.harm, 'num']]; }, expect: '18' },
    'weighted-average': { fields: [['list', 'One value and its weight per line', '85 20\n90 30\n72 50', 'area']],
      calc: (v) => { let sw = 0, swx = 0, n = 0, sum = 0; lines(v.list).forEach((l) => { const p = U.numbers(l); if (p.length >= 2) { sw += p[1]; swx += p[0] * p[1]; n++; sum += p[0]; } });
        if (!n) throw new Error('Type a value and a weight on each line, like 85 20.'); return [['Weighted average', sw ? swx / sw : NaN, 'num', 1], ['Total weight', sw, 'num'], ['Plain average', sum / n, 'num'], ['Rows used', n, 'int']]; }, note: 'Weights can be percents, credits or counts. Commas and spaces both work as separators.', expect: '80' },
    'fraction-calculator': { fields: [['a', 'First fraction', '1 1/2', 'text'], ['op', 'Operation', '+', 'sel', () => [['+', 'Add +'], ['−', 'Subtract −'], ['×', 'Multiply ×'], ['÷', 'Divide ÷']]], ['b', 'Second fraction', '3/4', 'text']],
      calc: (v) => { const r = U.fracOp(U.parseFrac(v.a), v.op, U.parseFrac(v.b)), d = Number(r[0]) / Number(r[1]);
        return [['Result', U.fracStr(r), 'text', 1], ['Mixed number', U.mixedStr(r), 'text'], ['Decimal', d, 'num'], ['Percent', d * 100, 'pct']]; }, note: 'Write fractions like 3/4, mixed numbers like 1 1/2, or decimals like 0.75.', expect: '9/4' },
    'gcd-lcm': { fields: [['list', 'Whole numbers', '12, 18, 30', 'area']],
      calc: (v) => { const a = (v.list.match(/-?\d+/g) || []).map(BigInt).filter((x) => x !== 0n); if (a.length < 2) throw new Error('Type at least two whole numbers other than 0.');
        const g = a.reduce((p, c) => U.bgcd(p, c)), l = a.reduce((p, c) => { const x = p * c; return (x < 0n ? -x : x) / U.bgcd(p, c); });
        return [['Greatest common divisor (GCD)', String(g), 'text', 1], ['Least common multiple (LCM)', String(l), 'text'], ['Divided by the GCD', a.map((x) => String(x / g)).join(' : '), 'text']]; }, expect: '6' },
    'prime-checker': { fields: [['n', 'Whole number', '97', 'text']],
      calc: (v) => { const s = v.n.trim().replace(/[ ,_]/g, ''); if (!/^\d+$/.test(s)) throw new Error('Type a whole number of 0 or more.'); if (s.length > 40) throw new Error('Keep it to 40 digits or fewer.');
        const n = BigInt(s), p = U.isPrime(n), f = p || n < 2n ? null : U.factorize(n), prev = U.nextPrime(n, -1), next = U.nextPrime(n, 1);
        const fs = f ? Object.entries(f.factors.reduce((m, x) => { m[x] = (m[x] || 0) + 1; return m; }, {})).map(([b, e]) => e > 1 ? b + '^' + e : b).join(' × ') + (f.rest > 1n ? ' × ' + f.rest + ' (not split further)' : '') : '';
        return [['Is it prime?', n < 2n ? 'No (primes start at 2)' : p ? 'Yes, ' + s + ' is prime' : 'No', 'text', 1], ['Prime factors', fs || (p ? s + ' (it is prime)' : 'None'), 'text'], ['Prime before it', prev == null ? '–' : String(prev), 'text'], ['Prime after it', next == null ? '–' : String(next), 'text']]; }, expect: 'Yes, 97 is prime' },
    'factorial-calculator': { fields: [['n', 'n', 20, 'num']],
      calc: (v) => { const n = v.n; if (!Number.isInteger(n) || n < 0 || n > 5000) throw new Error('Use a whole number from 0 to 5000.');
        const f = U.factorial(n).toString(), z = (f.match(/0*$/) || [''])[0].length;
        return [[n + '!', f.length > 3000 ? f.slice(0, 3000) + '… (' + f.length + ' digits in all)' : f.replace(/\B(?=(\d{3})+(?!\d))/g, ','), 'long', 1], ['Digits', f.length, 'int'], ['Zeros at the end', z, 'int'], ['In scientific form', f.length > 1 ? f[0] + '.' + f.slice(1, 8) + 'e+' + (f.length - 1) : f, 'text']]; }, expect: '2,432,902,008,176,640,000' },
    'exponent-calculator': { fields: [['b', 'Base', 2, 'num'], ['e', 'Exponent', 10, 'num']],
      calc: (v) => { let exact = ''; if (Number.isInteger(v.b) && Number.isInteger(v.e) && v.e >= 0 && v.e <= 4000) { const r = (BigInt(v.b) ** BigInt(v.e)).toString(); exact = r.length > 2000 ? r.slice(0, 2000) + '… (' + r.length + ' digits)' : r; }
        const r = Math.pow(v.b, v.e); return [[v.b + '^' + v.e, ok(r) ? r : exact ? 'See the exact value' : NaN, ok(r) ? 'num' : 'text', 1], ['Exact value', exact || '–', exact.length > 24 ? 'long' : 'text'], ['Scientific form', ok(r) ? r.toExponential(6) : '–', 'text'], [nice(v.e) + 'th root of ' + nice(v.b), v.e ? Math.pow(v.b, 1 / v.e) : NaN, 'num'], ['Reciprocal ' + v.b + '^−' + v.e, Math.pow(v.b, -v.e), 'num']]; }, expect: '1,024' },
    'logarithm-calculator': { fields: [['x', 'Number (x)', 1000, 'num'], ['b', 'Base', 10, 'num']],
      calc: (v) => { if (v.x <= 0) throw new Error('Logarithms need a number above 0.'); if (v.b <= 0 || v.b === 1) throw new Error('The base must be above 0 and not 1.');
        const r = Math.log(v.x) / Math.log(v.b); return [['log base ' + v.b + ' of ' + v.x, r, 'num', 1], ['Natural log (ln)', Math.log(v.x), 'num'], ['log₁₀', Math.log10(v.x), 'num'], ['log₂', Math.log2(v.x), 'num'], ['Check: ' + v.b + '^' + nice(r, 6), Math.pow(v.b, r), 'num']]; }, expect: '3' },
    'modulo-calculator': { fields: [['a', 'Number (a)', '17', 'text'], ['n', 'Divided by (n)', '5', 'text']],
      calc: (v) => { const ints = /^-?\d+$/.test(v.a.trim()) && /^-?\d+$/.test(v.n.trim());
        if (ints) { const a = BigInt(v.a.trim()), n = BigInt(v.n.trim()); if (n === 0n) throw new Error('You cannot divide by zero.'); const r = a % n, m = ((r % n) + n) % n, mm = n < 0n ? (m === 0n ? 0n : m + n) : m;
          return [['a mod n', String(mm), 'text', 1], ['Remainder (sign of a, as in C and JavaScript)', String(r), 'text'], ['Whole times n fits', String((a - mm) / n), 'text'], ['Check', String((a - mm) / n) + ' × ' + n + ' + ' + mm + ' = ' + a, 'text']]; }
        const a = U.num(v.a), n = U.num(v.n); if (!ok(a) || !ok(n) || !n) throw new Error('Type two numbers, and n not 0.'); const m = a - n * Math.floor(a / n);
        return [['a mod n', m, 'num', 1], ['Remainder (sign of a)', a % n, 'num'], ['Whole times n fits', Math.floor(a / n), 'num']]; }, note: 'a mod n follows the sign of n (as in Python and maths). The remainder follows the sign of a.', expect: '2' },
    'quadratic-solver': { fields: [['a', 'a (x²)', 1, 'num'], ['b', 'b (x)', -3, 'num'], ['c', 'c', 2, 'num']],
      calc: (v) => { const { a, b, c } = v; if (!a) { if (!b) throw new Error('With a and b both 0 there is no x to solve for.'); return [['x (straight line, a is 0)', -c / b, 'num', 1]]; }
        const D = b * b - 4 * a * c, vx = -b / (2 * a), eq = a + 'x² ' + (b < 0 ? '− ' + -b : '+ ' + b) + 'x ' + (c < 0 ? '− ' + -c : '+ ' + c) + ' = 0';
        let roots; if (D > 0) { const s = Math.sqrt(D); roots = [(-b + s) / (2 * a), (-b - s) / (2 * a)].sort((p, q) => p - q).map(nice).join(' and '); } else if (D === 0) roots = nice(vx) + ' (one repeated root)'; else { const im = Math.sqrt(-D) / (2 * Math.abs(a)); roots = nice(vx) + ' ± ' + nice(im) + 'i (no real roots)'; }
        return [['x', roots, 'text', 1], ['Equation', eq, 'text'], ['Discriminant (b² − 4ac)', D, 'num'], ['Vertex', '(' + nice(vx) + ', ' + nice(a * vx * vx + b * vx + c) + ')', 'text'], ['Axis of symmetry', 'x = ' + nice(vx), 'text'], ['Opens', a > 0 ? 'Upward' : 'Downward', 'text']]; }, expect: '1 and 2' },

    'loan-calculator': { fields: [['p', 'Loan amount', 25000, 'money'], ['rate', 'Interest rate (yearly)', 7, 'pct'], ['years', 'Years', 5, 'num'], ['extra', 'Extra each month (optional)', 0, 'money']],
      calc: (v) => { const n = Math.round(v.years * 12), pm = U.payment(v.p, v.rate, n), r = v.rate / 1200; let bal = v.p, m = 0, paid = 0;
        if (v.extra > 0 && ok(pm)) while (bal > 0.005 && m < 1200) { const i = bal * r, pay = Math.min(bal + i, pm + v.extra); bal = bal + i - pay; paid += pay; m++; }
        const rows = [['Monthly payment', pm, 'money', 1], ['Total paid', pm * n, 'money'], ['Total interest', pm * n - v.p, 'money'], ['Payments', n, 'int']];
        if (v.extra > 0) rows.push(['Paid off with the extra in', U.plural(Math.floor(m / 12), 'year') + ', ' + U.plural(m % 12, 'month'), 'text'], ['Interest saved', pm * n - paid, 'money']);
        return rows; }, expect: '$495.03' },
    'emi-calculator': { fields: [['p', 'Loan amount', 500000, 'money'], ['rate', 'Interest rate (yearly)', 9, 'pct'], ['months', 'Tenure in months', 60, 'num']],
      calc: (v) => { const e = U.payment(v.p, v.rate, Math.round(v.months)); return [['EMI (monthly instalment)', e, 'money', 1], ['Total interest', e * Math.round(v.months) - v.p, 'money'], ['Total amount paid', e * Math.round(v.months), 'money'], ['Interest share of the total', (e * Math.round(v.months) - v.p) / (e * Math.round(v.months)) * 100, 'pct']]; },
      note: 'EMI = P × r × (1 + r)ⁿ ÷ ((1 + r)ⁿ − 1), with r the monthly rate and n the months.', expect: '$10,379.18' },
    'sip-calculator': { fields: [['m', 'Monthly investment', 5000, 'money'], ['rate', 'Expected return (yearly)', 12, 'pct'], ['years', 'Years', 10, 'num'], ['step', 'Raise each year by (optional)', 0, 'pct']],
      calc: (v) => { const r = U.sip(v.m, v.rate, v.years, v.step); return [['Estimated value', r.value, 'money', 1], ['You invest', r.invested, 'money'], ['Estimated gain', r.gain, 'money'], ['Gain on what you put in', r.invested ? r.gain / r.invested * 100 : NaN, 'pct']]; },
      note: 'Assumes each payment is made at the start of the month and grows at the same rate. Real returns go up and down.', expect: '$1,161,695.38' },
    'cagr-calculator': { fields: [['a', 'Starting value', 1000, 'money'], ['b', 'Ending value', 2000, 'money'], ['years', 'Years', 5, 'num']],
      calc: (v) => { if (v.a <= 0 || v.b < 0 || v.years <= 0) throw new Error('Use a starting value above 0, an ending value of 0 or more, and years above 0.'); const g = (Math.pow(v.b / v.a, 1 / v.years) - 1) * 100;
        return [['CAGR (yearly growth)', g, 'pct', 1], ['Total growth', (v.b / v.a - 1) * 100, 'pct'], ['Multiple', v.b / v.a, 'd4'], ['Average gain per year (not compounded)', (v.b - v.a) / v.years, 'money']]; }, expect: '14.87%' },
    'inflation-calculator': { fields: [['amt', 'Amount today', 100, 'money'], ['rate', 'Inflation rate (yearly)', 3, 'pct'], ['years', 'Years', 10, 'num']],
      calc: (v) => { const f = Math.pow(1 + v.rate / 100, v.years); return [['Costs this much then', v.amt * f, 'money', 1], ['Today’s money is worth then', v.amt / f, 'money'], ['Prices rise by', (f - 1) * 100, 'pct'], ['Buying power lost', (1 - 1 / f) * 100, 'pct']]; }, expect: '$134.39' },
    'savings-goal': { fields: [['goal', 'Savings goal', 20000, 'money'], ['now', 'Saved already', 2000, 'money'], ['rate', 'Interest rate (yearly)', 4, 'pct'], ['years', 'Years to reach it', 3, 'num']],
      calc: (v) => { const m = U.goalMonthly(v.goal, v.now, v.rate, v.years), n = Math.round(v.years * 12);
        return [['Save each month', m, 'money', 1], ['Save each week (about)', m * 12 / 52, 'money'], ['You put in', v.now + m * n, 'money'], ['Interest earned', v.goal - v.now - m * n > 0 ? v.goal - v.now - m * n : 0, 'money']]; }, expect: '$464.77' },
    'rule-of-72': { fields: [['rate', 'Yearly return or interest', 8, 'pct'], ['years', 'Or: years you want to double in', 6, 'num']],
      calc: (v) => [['Years to double (rule of 72)', v.rate ? 72 / v.rate : NaN, 'd2', 1], ['Exact years to double', v.rate > -100 && v.rate ? Math.log(2) / Math.log(1 + v.rate / 100) : NaN, 'd2'], ['Years to triple (rule of 114)', v.rate ? 114 / v.rate : NaN, 'd2'], ['Rate to double in ' + v.years + ' years (rule of 72)', v.years ? 72 / v.years : NaN, 'pct'], ['Exact rate for that', v.years ? (Math.pow(2, 1 / v.years) - 1) * 100 : NaN, 'pct']], expect: '9' },
    'unit-price': { fields: [['pa', 'Price of item A', 4.99, 'money'], ['qa', 'Amount in A', 500, 'num'], ['pb', 'Price of item B', 7.49, 'money'], ['qb', 'Amount in B', 1000, 'num'], ['per', 'Show price per', '100', 'sel', () => [['1', '1 unit'], ['100', '100 units'], ['1000', '1000 units']]]],
      calc: (v) => { const a = v.pa / v.qa * v.per, b = v.pb / v.qb * v.per, best = !ok(a) || !ok(b) ? '–' : a < b ? 'A is cheaper' : b < a ? 'B is cheaper' : 'Same price';
        return [['Better value', best, 'text', 1], ['A per ' + v.per, a, 'money'], ['B per ' + v.per, b, 'money'], ['You save with the cheaper one', ok(a) && ok(b) && Math.max(a, b) ? Math.abs(a - b) / Math.max(a, b) * 100 : NaN, 'pct']]; }, note: 'Use the same unit for both, like grams, ml or count.', expect: 'B is cheaper' },
    'split-bill': { fields: [['bill', 'Bill', 120, 'money'], ['tip', 'Tip', 15, 'pct'], ['tax', 'Tax to add (if not in the bill)', 0, 'pct'], ['people', 'People', 4, 'num']],
      calc: (v) => { const tax = v.bill * v.tax / 100, tip = v.bill * v.tip / 100, tot = v.bill + tax + tip, p = Math.max(1, Math.round(v.people)), each = tot / p, up = Math.ceil(each);
        return [['Each person pays', each, 'money', 1], ['Total with tip', tot, 'money'], ['Tip', tip, 'money'], ['Tax', tax, 'money'], ['Rounded up per person', up, 'money'], ['Extra from rounding up', up * p - tot, 'money']]; }, expect: '$34.50' },
    'tip-calculator': { fields: [['bill', 'Bill', 60, 'money'], ['tip', 'Tip', 18, 'pct'], ['people', 'People', 1, 'num']],
      calc: (v) => { const p = Math.max(1, Math.round(v.people)), t = v.bill * v.tip / 100;
        return [['Tip', t, 'money', 1], ['Total', v.bill + t, 'money'], ['Per person', (v.bill + t) / p, 'money'], ['Tip per person', t / p, 'money']].concat([10, 15, 20, 25].map((x) => [x + '% tip / total', money(v.bill * x / 100) + ' / ' + money(v.bill * (1 + x / 100)), 'text'])); }, expect: '$10.80' },
    'discount-calculator': { fields: [['price', 'Original price', 80, 'money'], ['off', 'Discount', 25, 'pct'], ['more', 'Extra discount after that (optional)', 0, 'pct'], ['tax', 'Sales tax (optional)', 0, 'pct']],
      calc: (v) => { const s = v.price * (1 - v.off / 100) * (1 - v.more / 100), t = s * (1 + v.tax / 100);
        return [['You pay', t, 'money', 1], ['Sale price before tax', s, 'money'], ['You save', v.price - s, 'money'], ['Total discount', v.price ? (1 - s / v.price) * 100 : NaN, 'pct'], ['Tax', t - s, 'money']]; }, expect: '$60.00' },
    'fuel-cost-calculator': { fields: [['dist', 'Distance', 300, 'num'], ['du', 'Distance in', 'km', 'sel', () => [['km', 'Kilometres'], ['mi', 'Miles']]], ['eff', 'Fuel use', 7.5, 'num'], ['eu', 'Fuel use in', 'l100', 'sel', () => [['l100', 'L/100 km'], ['mpg', 'mpg (US)'], ['mpguk', 'mpg (UK)'], ['kml', 'km per litre']]],
      ['price', 'Fuel price', 1.6, 'money'], ['pu', 'Price per', 'l', 'sel', () => [['l', 'Litre'], ['gal', 'US gallon'], ['ukgal', 'UK gallon']]], ['people', 'People sharing', 1, 'num']],
      calc: (v) => { const km = v.du === 'mi' ? v.dist * 1.609344 : v.dist, l100 = v.eu === 'l100' ? v.eff : v.eu === 'mpg' ? 235.214583 / v.eff : v.eu === 'mpguk' ? 282.480936 / v.eff : 100 / v.eff;
        const litres = km * l100 / 100, perL = v.pu === 'l' ? v.price : v.pu === 'gal' ? v.price / 3.785411784 : v.price / 4.54609, cost = litres * perL;
        return [['Trip cost', cost, 'money', 1], ['Per person', cost / Math.max(1, Math.round(v.people)), 'money'], ['Fuel needed (litres)', litres, 'd2'], ['Fuel needed (US gallons)', litres / 3.785411784, 'd2'], ['Cost per ' + (v.du === 'mi' ? 'mile' : 'km'), cost / v.dist, 'money'], ['Round trip', cost * 2, 'money']]; }, expect: '$36.00' },
    'electricity-cost-calculator': { fields: [['w', 'Power (watts)', 1500, 'num'], ['hrs', 'Hours used per day', 3, 'num'], ['days', 'Days', 30, 'num'], ['price', 'Price per kWh', 0.15, 'money'], ['qty', 'How many devices', 1, 'num']],
      calc: (v) => { const kwhDay = v.w * v.hrs / 1000 * Math.max(1, v.qty); return [['Cost for ' + v.days + ' days', kwhDay * v.days * v.price, 'money', 1], ['Cost per day', kwhDay * v.price, 'money'], ['Cost per year', kwhDay * 365 * v.price, 'money'], ['Energy per day (kWh)', kwhDay, 'd2'], ['Energy for ' + v.days + ' days (kWh)', kwhDay * v.days, 'd2']]; }, expect: '$20.25' },

    'bmi-calculator': { fields: [['units', 'Units', 'metric', 'sel', () => [['metric', 'Kilograms and centimetres'], ['imperial', 'Pounds and inches']]], ['w', (v) => v.units === 'metric' ? 'Weight (kg)' : 'Weight (lb)', 70, 'num'], ['ht', (v) => v.units === 'metric' ? 'Height (cm)' : 'Height (inches, 5 ft 9 = 69)', 175, 'num']],
      rebuildOn: { units: (v) => { if (v.units === 'imperial') { v.w = Math.round(v.w * 2.20462); v.ht = Math.round(v.ht / 2.54); } else { v.w = Math.round(v.w / 2.20462); v.ht = Math.round(v.ht * 2.54); } } },
      calc: (v) => { const kg = v.units === 'metric' ? v.w : v.w * 0.45359237, m = (v.units === 'metric' ? v.ht : v.ht * 2.54) / 100; if (!(kg > 0 && m > 0)) throw new Error('Type a weight and a height above 0.');
        const b = kg / (m * m), lo = 18.5 * m * m, hi = 24.9 * m * m, cv = (x) => v.units === 'metric' ? dec(x, 1) + ' kg' : dec(x / 0.45359237, 1) + ' lb';
        return [['BMI', b, 'd2', 1], ['Category (adults)', U.bmiCat(b), 'text'], ['Healthy-weight range for this height', cv(lo) + ' to ' + cv(hi), 'text']]; },
      note: 'BMI is a rough screening number for adults. It does not tell muscle from fat, and it is not used the same way for children, during pregnancy or for athletes. A doctor can tell you what is right for you.', expect: '22.86' },
    'calorie-calculator': { fields: [['sex', 'Sex (for the formula)', 'female', 'sel', () => [['female', 'Female'], ['male', 'Male']]], ['age', 'Age', 30, 'num'], ['units', 'Units', 'metric', 'sel', () => [['metric', 'Kilograms and centimetres'], ['imperial', 'Pounds and inches']]],
      ['w', (v) => v.units === 'metric' ? 'Weight (kg)' : 'Weight (lb)', 65, 'num'], ['ht', (v) => v.units === 'metric' ? 'Height (cm)' : 'Height (inches)', 168, 'num'],
      ['act', 'Activity', '1.375', 'sel', () => [['1.2', 'Little or no exercise'], ['1.375', 'Light exercise 1 to 3 days a week'], ['1.55', 'Moderate exercise 3 to 5 days a week'], ['1.725', 'Hard exercise 6 to 7 days a week'], ['1.9', 'Very hard exercise or a physical job']]]],
      rebuildOn: { units: (v) => { if (v.units === 'imperial') { v.w = Math.round(v.w * 2.20462); v.ht = Math.round(v.ht / 2.54); } else { v.w = Math.round(v.w / 2.20462); v.ht = Math.round(v.ht * 2.54); } } },
      calc: (v) => { const kg = v.units === 'metric' ? v.w : v.w * 0.45359237, cm = v.units === 'metric' ? v.ht : v.ht * 2.54, b = U.bmr(v.sex, kg, cm, v.age);
        if (!(kg > 0 && cm > 0 && v.age > 0)) throw new Error('Type an age, weight and height above 0.');
        return [['Calories a day to stay the same weight', b * +v.act, 'int', 1], ['Resting calories (BMR)', b, 'int']].concat([['1.2', 'Little or no exercise'], ['1.55', 'Moderate exercise'], ['1.725', 'Hard exercise']].filter((x) => x[0] !== v.act).map((x) => [x[1], b * +x[0], 'int'])); },
      note: 'An estimate from the Mifflin-St Jeor formula. Real needs vary from person to person. For a diet or health plan, ask a doctor or dietitian.', expect: '1,910' },
    'pace-calculator': { fields: [['dist', 'Distance', 10, 'num'], ['du', 'In', 'km', 'sel', () => [['km', 'Kilometres'], ['mi', 'Miles']]], ['time', 'Time (h:mm:ss or mm:ss)', '50:00', 'text']],
      calc: (v) => { const sec = U.hms(v.time), km = v.du === 'mi' ? v.dist * 1.609344 : v.dist; if (!(sec > 0) || !(km > 0)) throw new Error('Type a distance and a time like 50:00 or 1:45:30.');
        const pk = sec / km, rows = [['Pace per km', U.fmtHms(pk), 'text', v.du === 'km' ? 1 : 0], ['Pace per mile', U.fmtHms(pk * 1.609344), 'text', v.du === 'mi' ? 1 : 0], ['Speed (km/h)', km / sec * 3600, 'd2'], ['Speed (mph)', km / 1.609344 / sec * 3600, 'd2']];
        [['5K', 5], ['10K', 10], ['Half marathon', 21.0975], ['Marathon', 42.195]].forEach(([n, d]) => rows.push([n + ' at this pace', U.fmtHms(pk * d), 'text']));
        if (v.du === 'mi') rows.unshift(rows.splice(1, 1)[0]); return rows; }, expect: '5:00' },
    'resolution-calculator': { fields: [['w', 'Width (px)', 3840, 'num'], ['ht', 'Height (px)', 2160, 'num'], ['nw', 'New width to scale to (px)', 1920, 'num'], ['dpi', 'Print at (DPI)', 300, 'num']],
      calc: (v) => { const g = Number(U.bgcd(BigInt(Math.round(v.w)), BigInt(Math.round(v.ht)))) || 1;
        return [['Megapixels', v.w * v.ht / 1e6, 'd2', 1], ['Aspect ratio', Math.round(v.w) / g + ' : ' + Math.round(v.ht) / g, 'text'], ['Total pixels', v.w * v.ht, 'int'], ['Height at the new width', v.w ? Math.round(v.nw * v.ht / v.w) : NaN, 'int'],
          ['Print size (inches)', dec(v.w / v.dpi, 2) + ' × ' + dec(v.ht / v.dpi, 2), 'text'], ['Print size (cm)', dec(v.w / v.dpi * 2.54, 1) + ' × ' + dec(v.ht / v.dpi * 2.54, 1), 'text'], ['Diagonal (px)', Math.hypot(v.w, v.ht), 'int'], ['Uncompressed size (24-bit)', PW.formatBytes ? PW.formatBytes(v.w * v.ht * 3) : dec(v.w * v.ht * 3 / 1048576, 1) + ' MB', 'text']]; }, expect: '8.29' },

    'age-calculator': { fields: [['dob', 'Date of birth', '1990-05-15', 'date'], ['on', 'Age on', today, 'date']], fresh: ['on'],
      calc: (v) => { const a = need(U.parseDate(v.dob), 'a birth date'), b = need(U.parseDate(v.on), 'a date'); if (b < a) throw new Error('The date is before the birth date.');
        const r = U.ymdDiff(a, b), days = U.daysBetween(a, b); let nb = new Date(b.getFullYear(), a.getMonth(), a.getDate()); if (a.getMonth() === 1 && a.getDate() === 29 && nb.getMonth() !== 1) nb = new Date(b.getFullYear(), 2, 1); if (nb < b) nb = U.addMonths(a, (r.y + 1) * 12);
        const left = U.daysBetween(b, nb);
        return [['Age', U.ymdText(r), 'text', 1], ['In months', r.y * 12 + r.m, 'int'], ['In weeks', Math.floor(days / 7), 'int'], ['In days', days, 'int'], ['Next birthday', left === 0 ? 'Today. Happy birthday!' : 'In ' + U.plural(left, 'day') + ', on ' + longDate(nb), 'text'], ['Born on a', WD[a.getDay()], 'text']]; } },
    'date-difference': { fields: [['a', 'Start date', today, 'date'], ['b', 'End date', () => U.ymd(U.addMonths(new Date(), 3)), 'date'], ['incl', 'Count the end date too', 'no', 'sel', () => [['no', 'No'], ['yes', 'Yes']]]], fresh: ['a', 'b'],
      calc: (v) => { const a = need(U.parseDate(v.a), 'a start date'), b = need(U.parseDate(v.b), 'an end date'), r = U.ymdDiff(a, b), days = Math.abs(U.daysBetween(a, b)) + (yes(v.incl) ? 1 : 0), w = U.workingDays(a < b ? a : b, a < b ? b : a, [], yes(v.incl));
        return [['Difference', (r.sign < 0 ? 'Back ' : '') + U.ymdText(r), 'text', 1], ['Total days', days, 'int'], ['Weeks and days', U.plural(Math.floor(days / 7), 'week') + ', ' + U.plural(days % 7, 'day'), 'text'], ['Weekdays (Mon to Fri)', w.work, 'int'], ['Hours', days * 24, 'int'], ['Minutes', days * 1440, 'int']]; } },
    'working-days': { fields: [['a', 'Start date', today, 'date'], ['b', 'End date', () => U.ymd(U.addMonths(new Date(), 1)), 'date'], ['incl', 'Count the end date too', 'yes', 'sel', () => [['yes', 'Yes'], ['no', 'No']]], ['hol', 'Holidays to skip (one date per line, YYYY-MM-DD)', '', 'area']], fresh: ['a', 'b'],
      calc: (v) => { const a = need(U.parseDate(v.a), 'a start date'), b = need(U.parseDate(v.b), 'an end date'), hol = (v.hol.match(/\d{4}-\d{2}-\d{2}/g) || []);
        const w = U.workingDays(a <= b ? a : b, a <= b ? b : a, hol, yes(v.incl));
        return [['Working days', w.work, 'int', 1], ['Weekend days', w.weekend, 'int'], ['Holidays on weekdays', w.holidays, 'int'], ['Calendar days', w.total, 'int'], ['Working hours (8 a day)', w.work * 8, 'int']]; }, note: 'Saturdays and Sundays are not working days. Public holidays differ by place, so add yours above.' },
    'add-days': { fields: [['d', 'Start date', today, 'date'], ['op', 'Add or subtract', 'add', 'sel', () => [['add', 'Add'], ['sub', 'Subtract']]], ['n', 'Amount', 30, 'num'], ['unit', 'Unit', 'days', 'sel', () => [['days', 'Days'], ['weeks', 'Weeks'], ['months', 'Months'], ['years', 'Years'], ['bdays', 'Working days (Mon to Fri)']]]], fresh: ['d'],
      calc: (v) => { const d = need(U.parseDate(v.d), 'a date'), k = Math.round(v.n) * (v.op === 'sub' ? -1 : 1); let r = new Date(d);
        if (v.unit === 'days') r.setDate(r.getDate() + k); else if (v.unit === 'weeks') r.setDate(r.getDate() + 7 * k); else if (v.unit === 'months') r = U.addMonths(d, k); else if (v.unit === 'years') r = U.addMonths(d, 12 * k); else r = U.addBusinessDays(d, k);
        return [['Date', longDate(r), 'text', 1], ['As YYYY-MM-DD', U.ymd(r), 'text'], ['Calendar days apart', Math.abs(U.daysBetween(d, r)), 'int'], ['ISO week', 'Week ' + U.isoWeek(r).week + ' of ' + U.isoWeek(r).year, 'text']]; } },
    'week-number': { fields: [['d', 'Date', today, 'date']], fresh: ['d'],
      calc: (v) => { const d = need(U.parseDate(v.d), 'a date'), w = U.isoWeek(d), mon = new Date(d); mon.setDate(d.getDate() - (w.weekday - 1)); const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
        const y = d.getFullYear(), len = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365;
        return [['ISO week', 'Week ' + w.week, 'text', 1], ['ISO week date', w.year + '-W' + String(w.week).padStart(2, '0') + '-' + w.weekday, 'text'], ['That week runs', mon.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' to ' + sun.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }), 'text'], ['US week (Sunday start)', U.usWeek(d), 'int'], ['Day of the year', U.dayOfYear(d), 'int'], ['Days left in the year', len - U.dayOfYear(d), 'int'], ['Weekday', WD[d.getDay()], 'text']]; },
      note: 'ISO weeks start on Monday, and week 1 is the week with the year’s first Thursday.' },
    'iso-8601-formatter': { fields: [['t', 'Date and time', nowLocal, 'datetime'], ['z', 'In time zone', () => U.localZone(), 'sel', zoneOpts]], fresh: ['t'],
      calc: (v) => { const ms = U.zonedToMs(v.t, v.z); if (!ok(ms)) throw new Error('Pick a date and time.'); const d = new Date(ms), off = U.tzOffset(v.z, ms), wall = v.t.length === 16 ? v.t + ':00' : v.t.slice(0, 19), oS = U.offsetStr(-off), w = U.isoWeek(U.parseDate(wall));
        return [['ISO 8601 with offset', wall + oS, 'text', 1], ['UTC (Z)', d.toISOString().replace('.000Z', 'Z'), 'text'], ['Date', wall.slice(0, 10), 'text'], ['Week date', w.year + '-W' + String(w.week).padStart(2, '0') + '-' + w.weekday, 'text'], ['Ordinal date', wall.slice(0, 4) + '-' + String(U.dayOfYear(U.parseDate(wall))).padStart(3, '0'), 'text'], ['Basic format (no dashes)', wall.replace(/[-:]/g, '') + oS.replace(':', ''), 'text'], ['RFC 2822 (email)', d.toUTCString().replace('GMT', '+0000'), 'text'], ['Unix seconds', Math.floor(ms / 1000), 'text']]; } },
    'relative-time': { fields: [['t', 'Date and time', () => { const d = new Date(Date.now() - 3 * 3600e3); d.setSeconds(0, 0); return U.ymd(d) + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }, 'datetime']], fresh: ['t'], tick: 1000,
      calc: (v) => { const ms = new Date(v.t).getTime(); if (!ok(ms)) throw new Error('Pick a date and time.'); const diff = (ms - Date.now()) / 1000;
        return [['Relative time', U.relTime(ms, Date.now()), 'text', 1], [diff < 0 ? 'Time since' : 'Time until', U.fmtHms(Math.abs(diff), true), 'text'], ['In seconds', Math.round(diff), 'int'], ['In hours', diff / 3600, 'd2'], ['In days', diff / 86400, 'd2'], ['That moment (UTC)', new Date(ms).toISOString(), 'text']]; } },
    'time-calculator': { fields: [['a', 'Time (h:mm:ss)', '1:45:30', 'text'], ['op', 'Operation', '+', 'sel', () => [['+', 'Add'], ['-', 'Subtract'], ['*', 'Multiply by a number'], ['/', 'Divide by a number']]], ['b', (v) => /[*/]/.test(v.op) ? 'Number' : 'Time (h:mm:ss)', '0:30:45', 'text']],
      rebuildOn: { op: (v) => { if (/[*/]/.test(v.op) && /:/.test(v.b)) v.b = '2'; if (/[+-]/.test(v.op) && !/:/.test(v.b)) v.b = '0:30:00'; } },
      calc: (v) => { const a = U.hms(v.a); let r; if (v.op === '+' || v.op === '-') { const b = U.hms(v.b); r = v.op === '+' ? a + b : a - b; } else { const k = U.num(v.b); r = v.op === '*' ? a * k : a / k; }
        if (!ok(r)) throw new Error('Write times like 1:45:30, 45:00 or 90 (seconds).');
        return [['Result', U.fmtHms(r), 'text', 1], ['With days', U.fmtHms(r, true), 'text'], ['Total seconds', r, 'd2'], ['Total minutes', r / 60, 'd2'], ['Decimal hours', r / 3600, 'd4']]; }, expect: '2:16:15' },
    'duration-calculator': { fields: [['a', 'Start time', '09:00', 'time'], ['b', 'End time', '17:30', 'time'], ['brk', 'Breaks (minutes)', 30, 'num'], ['rate', 'Hourly rate (optional)', 0, 'money']],
      calc: (v) => { const t = (s) => { const m = String(s).match(/^(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : NaN; }; let d = t(v.b) - t(v.a); if (!ok(d)) throw new Error('Pick a start and an end time.'); const over = d < 0; if (over) d += 1440; d -= v.brk || 0;
        const rows = [['Duration', Math.floor(d / 60) + ' h ' + String(Math.round(d % 60)).padStart(2, '0') + ' min', 'text', 1], ['Decimal hours', d / 60, 'd2'], ['Minutes', d, 'int']]; if (over) rows.push(['Note', 'Runs past midnight', 'text']); if (v.rate) rows.push(['Pay', d / 60 * v.rate, 'money']); return rows; }, expect: '8 h 00 min' },
    'timestamp-converter': { fields: [['t', 'Unix timestamp or date', () => String(Math.floor(Date.now() / 1000)), 'text'], ['z', 'Show in time zone', () => U.localZone(), 'sel', zoneOpts]], fresh: ['t'], tick: 1000,
      calc: (v) => { const s = v.t.trim(); let ms, unit = '';
        if (/^-?\d+(\.\d+)?$/.test(s)) { const n = parseFloat(s), a = Math.abs(n); if (a >= 1e17) { ms = n / 1e6; unit = 'nanoseconds'; } else if (a >= 1e14) { ms = n / 1e3; unit = 'microseconds'; } else if (a >= 1e11) { ms = n; unit = 'milliseconds'; } else { ms = n * 1000; unit = 'seconds'; } }
        else { ms = Date.parse(s); unit = 'a date'; }
        if (!ok(ms)) throw new Error('Type a Unix timestamp like 1765700000, or a date like 2026-12-14 09:30.');
        const d = new Date(ms);
        return [['In ' + v.z.replace(/_/g, ' '), inZone(ms, v.z, { year: 'numeric', second: '2-digit', timeZoneName: 'short' }), 'text', 1], ['Read as', unit, 'text'], ['UTC (ISO 8601)', d.toISOString(), 'text'], ['Unix seconds', String(Math.floor(ms / 1000)), 'text'], ['Unix milliseconds', String(Math.round(ms)), 'text'], ['Relative', U.relTime(ms, Date.now()), 'text'], ['Unix time right now', String(Math.floor(Date.now() / 1000)), 'text']]; } },
    'timezone-converter': { fields: [['t', 'Date and time', nowLocal, 'datetime'], ['from', 'In this time zone', () => U.localZone(), 'sel', zoneOpts], ['to', 'Convert to', 'Europe/London', 'sel', zoneOpts], ['more', 'Also show (one zone per line)', 'America/Los_Angeles\nAsia/Kolkata\nAsia/Tokyo', 'area']], fresh: ['t'],
      calc: (v) => { const ms = U.zonedToMs(v.t, v.from); if (!ok(ms)) throw new Error('Pick a date and time.'); const diff = (U.tzOffset(v.to, ms) - U.tzOffset(v.from, ms)) / 60;
        const rows = [[zoneLabel(v.to, ms), inZone(ms, v.to), 'text', 1], [zoneLabel(v.from, ms), inZone(ms, v.from), 'text'], ['Difference', (diff >= 0 ? '+' : '−') + dec(Math.abs(diff), 2) + ' hours', 'text'], ['UTC', inZone(ms, 'UTC'), 'text']];
        lines(v.more).forEach((z) => { try { rows.push([zoneLabel(z, ms), inZone(ms, z), 'text']); } catch (e) { rows.push([z, 'Unknown time zone', 'text']); } }); return rows; },
      note: 'Uses your browser’s time zone rules, including daylight saving time on that date.' },

    'random-number': { fields: [['min', 'From', 1, 'num'], ['max', 'To', 100, 'num'], ['count', 'How many', 1, 'num'], ['uniq', 'No repeats', 'yes', 'sel', () => [['yes', 'Yes'], ['no', 'No']]], ['dp', 'Decimal places', 0, 'num']], again: 'New numbers',
      calc: (v) => { const lo = Math.min(v.min, v.max), hi = Math.max(v.min, v.max), dp = Math.max(0, Math.min(6, Math.round(v.dp || 0))), k = 10 ** dp, a = Math.ceil(lo * k), b = Math.floor(hi * k), span = b - a + 1, n = Math.max(1, Math.min(10000, Math.round(v.count)));
        if (!(span >= 1) || span > 2 ** 32) throw new Error('Pick a range with at least one number in it.'); if (yes(v.uniq) && n > span) throw new Error('There are only ' + span + ' different numbers in that range.');
        const out = [], seen = new Set(); while (out.length < n) { const x = a + rnd(span); if (yes(v.uniq)) { if (seen.has(x)) continue; seen.add(x); } out.push((x / k).toFixed(dp)); }
        return [[n === 1 ? 'Your number' : 'Your numbers', out.join(n > 20 ? ', ' : '  '), n > 20 ? 'long' : 'text', 1]].concat(n > 1 ? [['Sum', out.reduce((p, c) => p + +c, 0), 'num'], ['Sorted', out.slice().sort((p, q) => p - q).join(', '), 'long']] : []); } },
    'random-picker': { fields: [['list', 'Choices (one per line)', 'Pizza\nSushi\nTacos\nCurry\nPasta', 'area'], ['count', 'How many to pick', 1, 'num'], ['uniq', 'No repeats', 'yes', 'sel', () => [['yes', 'Yes'], ['no', 'No']]]], again: 'Pick again',
      calc: (v) => { const L = lines(v.list), n = Math.max(1, Math.round(v.count)); if (!L.length) throw new Error('Add some choices, one per line.'); if (yes(v.uniq) && n > L.length) throw new Error('There are only ' + L.length + ' choices.');
        const pool = L.slice(), out = []; for (let i = 0; i < n; i++) { const j = rnd(pool.length); out.push(pool[j]); if (yes(v.uniq)) pool.splice(j, 1); }
        const sh = L.slice(); for (let i = sh.length - 1; i > 0; i--) { const j = rnd(i + 1); [sh[i], sh[j]] = [sh[j], sh[i]]; }
        return [[n === 1 ? 'Picked' : 'Picked ' + n, out.join('\n'), out.length > 1 ? 'long' : 'text', 1], ['All in a random order', sh.map((x, i) => (i + 1) + '. ' + x).join('\n'), 'long']]; } },
    'random-color': { fields: [['count', 'How many', 6, 'num'], ['kind', 'Kind', 'any', 'sel', () => [['any', 'Any colour'], ['pastel', 'Pastel'], ['vivid', 'Bright'], ['dark', 'Dark'], ['gray', 'Greys']]]], again: 'New colours',
      calc: (v) => { const n = Math.max(1, Math.min(48, Math.round(v.count))), out = [];
        for (let i = 0; i < n; i++) { const hue = rnd(360), r = { any: [rnd(101), rnd(101)], pastel: [55 + rnd(30), 78 + rnd(12)], vivid: [75 + rnd(26), 45 + rnd(11)], dark: [30 + rnd(50), 12 + rnd(18)], gray: [0, 8 + rnd(85)] }[v.kind] || [rnd(101), rnd(101)];
          const [R, G, B] = PW.hslToRgb(hue / 360, r[0] / 100, r[1] / 100).map(Math.round); out.push([PW.rgbToHex(R, G, B).toUpperCase(), 'rgb(' + R + ', ' + G + ', ' + B + ')', 'hsl(' + hue + ', ' + r[0] + '%, ' + r[1] + '%)']); }
        return out.map((c, i) => ['Colour ' + (i + 1), c, 'color']).concat([['All as hex', out.map((c) => c[0]).join(', '), 'long']]); } },
    'random-name': { fields: [['count', 'How many', 10, 'num'], ['kind', 'Show', 'full', 'sel', () => [['full', 'First and last names'], ['first', 'First names only'], ['last', 'Last names only']]]], again: 'New names',
      calc: (v) => { const n = Math.max(1, Math.min(200, Math.round(v.count))), out = []; for (let i = 0; i < n; i++) { const f = U.FIRST[rnd(U.FIRST.length)], l = U.LAST[rnd(U.LAST.length)]; out.push(v.kind === 'first' ? f : v.kind === 'last' ? l : f + ' ' + l); }
        return [['Names', out.join('\n'), 'long', 1]]; }, note: 'Made-up names for tests, games and placeholders. Any match with a real person is chance.' },
    'dice-roller': { fields: [['n', 'Dice', 2, 'num'], ['sides', 'Sides', '6', 'sel', () => ['4', '6', '8', '10', '12', '20', '100'].map((s) => [s, 'd' + s])], ['add', 'Add to the total (optional)', 0, 'num']], again: 'Roll again',
      calc: (v) => { const n = Math.max(1, Math.min(100, Math.round(v.n))), s = +v.sides, r = Array.from({ length: n }, () => 1 + rnd(s)), face = (x) => s === 6 ? '⚀⚁⚂⚃⚄⚅'[x - 1] + ' ' + x : String(x), tot = r.reduce((p, c) => p + c, 0) + (v.add || 0);
        return [['Total', tot, 'int', 1], ['Dice', r.map(face).join('   '), n > 12 ? 'long' : 'text'], ['Roll', n + 'd' + s + (v.add ? (v.add > 0 ? '+' : '') + v.add : ''), 'text'], ['Highest and lowest', Math.max(...r) + ' and ' + Math.min(...r), 'text']]; } },
  };

  /* ---------- the form engine ---------- */
  function fieldEl(def, v, onChange) {
    const [key, labelOf, , kind, optsOf] = def, label = typeof labelOf === 'function' ? labelOf(v) : labelOf, id = 'ut-' + key;
    let el;
    if (kind === 'sel') {
      el = h('select', { class: 'input', id }, ...optsOf(v).map((o) => (Array.isArray(o) ? h('option', { value: o[0] }, o[1]) : h('option', { value: o }, o))));
      if (![...el.options].some((o) => o.value === v[key]) && el.options.length) v[key] = el.options[0].value;
      el.value = v[key]; el.addEventListener('change', onChange);
    } else if (kind === 'area') {
      el = h('textarea', { class: 'input', id, spellcheck: 'false' }); el.value = v[key]; el.addEventListener('input', onChange);
    } else {
      const type = kind === 'date' ? 'date' : kind === 'time' ? 'time' : kind === 'datetime' ? 'datetime-local' : 'text';
      el = h('input', { class: 'input', id, type, value: String(v[key]), inputmode: /num|money|pct/.test(kind) ? 'decimal' : null, autocomplete: 'off', spellcheck: 'false' });
      el.addEventListener('input', onChange); if (type !== 'text') el.addEventListener('change', onChange);
    }
    const unit = kind === 'money' ? ' (' + currency + ')' : kind === 'pct' ? ' (%)' : '';
    return h('div', { class: 'ut-f' + (kind === 'area' ? ' wide' : '') }, h('label', { for: id }, label + unit), el);
  }
  function resultEl(rows) {
    return h('div', { class: 'ut-res' }, ...rows.map(([l, v, k, main]) => {
      if (k === 'color') {
        const btn = h('button', { type: 'button', class: 'btn btn-soft btn-sm' }, PW.icon('copy', 14), 'Copy');
        btn.addEventListener('click', () => PW.copyText(v[0]));
        return h('div', { class: 'ut-r' }, h('span', null, l), h('i', { class: 'sw', style: { background: v[0] } }), h('b', null, v[0]), h('span', null, v[1]), h('span', null, v[2]), btn);
      }
      return h('div', { class: 'ut-r' + (main ? ' main' : '') + (k === 'long' ? ' long' : '') }, h('span', null, l), h('b', null, fmt(k, v)));
    }));
  }
  const rowsText = (rows) => rows.map(([l, v, k]) => l + ': ' + (k === 'color' ? v.join('  ') : fmt(k, v))).join('\n');

  function mountCalc(root, id, opt) {
    opt = opt || {};
    const spec = C[id], saved = opt.example ? {} : store.get('calc:' + id, {}), fresh = spec.fresh || [];
    const v = {};
    spec.fields.forEach((f) => { const d = typeof f[2] === 'function' ? f[2]() : f[2]; v[f[0]] = saved[f[0]] != null && !fresh.includes(f[0]) ? saved[f[0]] : d; });
    let form, out, last = [];
    const values = () => { const o = {}; spec.fields.forEach((f) => { o[f[0]] = /^(num|money|pct)$/.test(f[3]) ? U.num(v[f[0]]) : String(v[f[0]] == null ? '' : v[f[0]]); }); return o; };
    const compute = () => { try { return { rows: spec.calc(values()) }; } catch (e) { return { err: e.message || String(e) }; } };
    const render = () => {
      const r = compute(); PW.clear(out); last = r.rows || [];
      out.appendChild(r.err ? h('div', { class: 'ut-err', role: 'alert' }, r.err) : resultEl(r.rows));
      if (!opt.example) { const keep = {}; spec.fields.forEach((f) => { if (!fresh.includes(f[0])) keep[f[0]] = v[f[0]]; }); store.set('calc:' + id, keep); }
    };
    const build = () => {
      PW.clear(form);
      const usesMoney = spec.fields.some((f) => f[3] === 'money');
      const cur = usesMoney ? (() => { const s = h('select', { class: 'input', id: 'ut-cur' }, ...CURRENCIES.map((c) => h('option', { value: c }, c))); s.value = currency;
        s.addEventListener('change', () => { currency = s.value; try { localStorage.setItem('pw:biz:cur', JSON.stringify(currency)); } catch (e) { /* ignore */ } build(); render(); });
        return h('div', { class: 'ut-f' }, h('label', { for: 'ut-cur' }, 'Currency'), s); })() : null;
      form.appendChild(h('div', { class: 'ut-grid' }, ...spec.fields.map((f) => fieldEl(f, v, (e) => {
        v[f[0]] = e.target.value;
        if (spec.rebuildOn && spec.rebuildOn[f[0]]) { const nv = values(); spec.rebuildOn[f[0]](nv); Object.assign(v, nv); build(); }
        render();
      })), cur));
    };
    let timer = null;
    PW.shell(root, { start: true, stage: false, mode: 'file', onReady(s) {
      form = h('div'); out = h('div', { 'aria-live': 'polite' });
      const again = spec.again ? h('button', { type: 'button', class: 'btn btn-primary' }, PW.icon('dices', 16), spec.again) : null;
      if (again) again.addEventListener('click', render);
      s.main.appendChild(h('div', { class: 'out-card' }, form, again ? h('div', { class: 'ut-actions' }, again) : null, out, spec.note ? h('p', { class: 'ut-note' }, spec.note) : null));
      const copy = h('button', { type: 'button', class: 'btn btn-soft btn-block' }, PW.icon('copy', 16), 'Copy results');
      copy.addEventListener('click', () => { if (last.length) PW.copyText(rowsText(last)); });
      const reset = h('button', { type: 'button', class: 'btn btn-soft btn-block' }, PW.icon('rotate-ccw', 16), 'Back to the example');
      reset.addEventListener('click', () => { spec.fields.forEach((f) => { v[f[0]] = typeof f[2] === 'function' ? f[2]() : f[2]; }); build(); render(); });
      s.panelBody.appendChild(h('div', { style: 'display:grid;gap:8px' }, h('p', { class: 'ut-note', style: 'margin-top:0' }, spec.tick ? 'Results update as you type and keep up with the clock.' : 'Results update as you type. Your numbers stay on this device.'), copy, reset));
      build(); render();
      if (spec.tick) timer = setInterval(() => { if (!root.isConnected) { clearInterval(timer); return; } if (!root.contains(document.activeElement) || document.activeElement.tagName === 'BUTTON') render(); }, spec.tick);
    } });
    return { set(k, val) { v[k] = val; render(); }, results: () => compute(), out: () => out, stop: () => clearInterval(timer) };
  }

  /* ---------- sounds for timers ---------- */
  let actx = null;
  function unlockAudio() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) { actx = null; } }
  function beep(times) {
    if (navigator.vibrate) try { navigator.vibrate([200, 100, 200]); } catch (e) { /* ignore */ }
    if (!actx) return;
    for (let i = 0; i < (times || 3); i++) { const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * 0.35; o.frequency.value = 880; o.connect(g); g.connect(actx.destination); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25); o.start(t); o.stop(t + 0.3); }
  }
  const clock = (ms, tenths) => { const t = Math.max(0, ms), hh = Math.floor(t / 3600000), mm = Math.floor(t % 3600000 / 60000), ss = Math.floor(t % 60000 / 1000), cs = Math.floor(t % 1000 / 10);
    return (hh ? hh + ':' + String(mm).padStart(2, '0') : String(mm).padStart(2, '0')) + ':' + String(ss).padStart(2, '0') + (tenths ? '.' + String(cs).padStart(2, '0') : ''); };
  const btn = (icon, label, cls) => h('button', { type: 'button', class: 'btn ' + (cls || 'btn-soft') }, PW.icon(icon, 16), label);
  function loop(root, fn) { let raf; const run = () => { if (!root.isConnected) return; fn(); raf = requestAnimationFrame(run); }; raf = requestAnimationFrame(run); return () => cancelAnimationFrame(raf); }
  function shellMain(root, panelNote, build) { let api; PW.shell(root, { start: true, stage: false, mode: 'file', onReady(s) { s.panelBody.appendChild(h('p', { class: 'ut-note', style: 'margin-top:0' }, panelNote)); api = build(s); } }); return api; }

  /* ---------- Stopwatch ---------- */
  function mountStopwatch(root) {
    return shellMain(root, 'Keeps time even if you switch apps, because it counts from the clock. Laps can be copied.', (s) => {
      let start = 0, acc = 0, running = false; const laps = [];
      const big = h('div', { class: 'ut-big' }, '00:00.00'), tbl = h('table', { class: 'ut-laps' }), go = btn('play', 'Start', 'btn-primary'), lap = btn('list-plus', 'Lap'), reset = btn('rotate-ccw', 'Reset'), copy = btn('copy', 'Copy laps');
      const now = () => acc + (running ? performance.now() - start : 0);
      const drawLaps = () => { PW.clear(tbl); laps.slice().reverse().forEach((l, i) => tbl.appendChild(h('tr', null, h('td', null, 'Lap ' + (laps.length - i)), h('td', null, clock(l.split, true)), h('td', null, clock(l.total, true))))); };
      go.addEventListener('click', () => { if (running) { acc = now(); running = false; go.lastChild.textContent = 'Start'; } else { start = performance.now(); running = true; go.lastChild.textContent = 'Pause'; } });
      lap.addEventListener('click', () => { const t = now(); if (!t) return; laps.push({ total: t, split: t - (laps.length ? laps[laps.length - 1].total : 0) }); drawLaps(); });
      reset.addEventListener('click', () => { running = false; acc = 0; laps.length = 0; go.lastChild.textContent = 'Start'; drawLaps(); big.textContent = clock(0, true); });
      copy.addEventListener('click', () => { if (laps.length) PW.copyText(laps.map((l, i) => 'Lap ' + (i + 1) + '\t' + clock(l.split, true) + '\t' + clock(l.total, true)).join('\n')); });
      s.main.appendChild(h('div', { class: 'out-card' }, big, h('div', { class: 'ut-actions', style: 'justify-content:center' }, go, lap, reset, copy), tbl));
      loop(root, () => { if (running) big.textContent = clock(now(), true); });
      return { start: () => go.click(), lap: () => lap.click(), laps, now };
    });
  }

  /* ---------- Timer and Pomodoro ---------- */
  function mountTimer(root, pomodoro) {
    const saved = store.get(pomodoro ? 'pomo' : 'timer', pomodoro ? { work: 25, short: 5, long: 15, every: 4 } : { m: 5, s: 0, h: 0 });
    return shellMain(root, pomodoro ? 'Work and break lengths are in minutes. A beep sounds at each change, so keep the sound on. On iPhone, keep this page open: the browser pauses pages in the background.' : 'A beep sounds when time is up, so keep the sound on. On iPhone, keep this page open: the browser pauses pages in the background.', (s) => {
      const st = { end: 0, left: 0, running: false, phase: 'work', done: 0 };
      const big = h('div', { class: 'ut-big' }), sub = h('div', { class: 'ut-sub' }), bar = h('i'), go = btn('play', 'Start', 'btn-primary'), reset = btn('rotate-ccw', 'Reset'), skip = pomodoro ? btn('skip-forward', 'Skip') : null;
      const fields = pomodoro ? [['work', 'Work'], ['short', 'Short break'], ['long', 'Long break'], ['every', 'Long break after (sessions)']] : [['h', 'Hours'], ['m', 'Minutes'], ['s', 'Seconds']];
      const inputs = {};
      const grid = h('div', { class: 'ut-grid' }, ...fields.map(([k, l]) => { const i = h('input', { class: 'input', id: 'ut-' + k, type: 'text', inputmode: 'numeric', value: String(saved[k]) }); inputs[k] = i; i.addEventListener('input', () => { saved[k] = Math.max(0, U.num(i.value) || 0); store.set(pomodoro ? 'pomo' : 'timer', saved); if (!st.running) setPhase(st.phase); }); return h('div', { class: 'ut-f' }, h('label', { for: 'ut-' + k }, l), i); }));
      const length = () => pomodoro ? (saved[st.phase] || 0) * 60000 : ((saved.h || 0) * 3600 + (saved.m || 0) * 60 + (saved.s || 0)) * 1000;
      const label = () => pomodoro ? ({ work: 'Focus', short: 'Short break', long: 'Long break' }[st.phase] + ' · ' + U.plural(st.done, 'session') + ' done') : '';
      function setPhase(p) { st.phase = p; st.left = length(); st.total = st.left; draw(); }
      function draw() { const ms = st.running ? st.end - Date.now() : st.left; big.textContent = clock(Math.ceil(ms / 1000) * 1000); sub.textContent = label(); bar.style.width = st.total ? (100 - Math.max(0, ms) / st.total * 100) + '%' : '0%'; }
      function finish() {
        beep(pomodoro ? 2 : 4); st.running = false; go.lastChild.textContent = 'Start';
        if (pomodoro) { if (st.phase === 'work') { st.done++; setPhase(st.done % Math.max(1, saved.every) === 0 ? 'long' : 'short'); } else setPhase('work'); st.end = Date.now() + st.left; st.running = true; go.lastChild.textContent = 'Pause'; }
        else { st.left = 0; draw(); PW.toast('Time is up'); }
      }
      go.addEventListener('click', () => { unlockAudio(); if (st.running) { st.left = st.end - Date.now(); st.running = false; go.lastChild.textContent = 'Start'; } else { if (st.left <= 0) setPhase(st.phase); if (st.left <= 0) return; st.end = Date.now() + st.left; st.running = true; go.lastChild.textContent = 'Pause'; } draw(); });
      reset.addEventListener('click', () => { st.running = false; go.lastChild.textContent = 'Start'; if (pomodoro) st.done = 0; setPhase('work'); });
      if (skip) skip.addEventListener('click', () => { const was = st.running; st.end = Date.now(); if (!was) { st.running = true; } finish(); if (!was) { st.left = st.end - Date.now(); st.running = false; go.lastChild.textContent = 'Start'; draw(); } });
      const presets = pomodoro ? null : h('div', { class: 'ut-actions' }, ...[1, 3, 5, 10, 15, 30, 60].map((m) => { const b = h('button', { type: 'button', class: 'btn btn-soft btn-sm' }, m + ' min'); b.addEventListener('click', () => { Object.assign(saved, { h: Math.floor(m / 60), m: m % 60, s: 0 }); ['h', 'm', 's'].forEach((k) => { inputs[k].value = String(saved[k]); }); store.set('timer', saved); st.running = false; go.lastChild.textContent = 'Start'; setPhase('work'); }); return b; }));
      s.main.appendChild(h('div', { class: 'out-card' }, big, sub, h('div', { class: 'ut-ring' }, bar), h('div', { class: 'ut-actions', style: 'justify-content:center' }, go, reset, skip), h('div', { style: 'margin-top:14px' }, grid, presets)));
      setPhase('work');
      loop(root, () => { if (st.running) { if (Date.now() >= st.end) finish(); draw(); } });
      return { st, go: () => go.click(), finish };
    });
  }

  /* ---------- Countdown to a date ---------- */
  function mountCountdown(root) {
    const def = () => { const d = new Date(new Date().getFullYear() + 1, 0, 1); return { title: 'New Year', t: U.ymd(d) + 'T00:00' }; };
    const saved = Object.assign(def(), store.get('countdown', {}));
    return shellMain(root, 'Counts down to a date and time on this device’s clock. The event is remembered here.', (s) => {
      const title = h('input', { class: 'input', id: 'ut-title', type: 'text', value: saved.title }), when = h('input', { class: 'input', id: 'ut-when', type: 'datetime-local', value: saved.t });
      const head = h('div', { class: 'ut-sub', style: 'font-size:16px;color:inherit;font-weight:600' }), big = h('div', { class: 'ut-big' }), sub = h('div', { class: 'ut-sub' });
      const units = h('div');
      const save = () => { saved.title = title.value; saved.t = when.value; store.set('countdown', saved); };
      title.addEventListener('input', save); when.addEventListener('input', save); when.addEventListener('change', save);
      let lastSec = -1;
      const draw = () => { const ms = new Date(saved.t).getTime(), d = ms - Date.now(), sec = Math.floor(d / 1000); if (sec === lastSec) return; lastSec = sec;
        head.textContent = saved.title ? (d >= 0 ? 'Until ' : 'Since ') + saved.title : '';
        if (!ok(ms)) { big.textContent = '–'; sub.textContent = 'Pick a date and time.'; return; }
        const a = Math.abs(d), D = Math.floor(a / 86400000), H = Math.floor(a % 86400000 / 3600000), M = Math.floor(a % 3600000 / 60000), S = Math.floor(a % 60000 / 1000);
        big.textContent = (D ? D + 'd ' : '') + String(H).padStart(2, '0') + ':' + String(M).padStart(2, '0') + ':' + String(S).padStart(2, '0');
        sub.textContent = longDate(new Date(ms)) + ', ' + new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) + (d < 0 ? ' (passed)' : '');
        PW.clear(units); units.appendChild(resultEl([['Days', a / 86400000, 'd2'], ['Hours', Math.floor(a / 3600000), 'int'], ['Minutes', Math.floor(a / 60000), 'int'], ['Weeks', a / 604800000, 'd2']])); };
      s.main.appendChild(h('div', { class: 'out-card' }, head, big, sub, units, h('div', { class: 'ut-grid', style: 'margin-top:14px' }, h('div', { class: 'ut-f' }, h('label', { for: 'ut-title' }, 'Event'), title), h('div', { class: 'ut-f' }, h('label', { for: 'ut-when' }, 'Date and time'), when))));
      loop(root, draw); draw();
      return { draw, big };
    });
  }

  /* ---------- World Clock ---------- */
  function mountWorldClock(root) {
    let list = store.get('clocks', ['America/Los_Angeles', 'America/New_York', 'Europe/London', 'Europe/Paris', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Sydney']);
    return shellMain(root, 'Times come from this device’s clock and your browser’s time zone rules, so they keep working offline.', (s) => {
      const grid = h('div', { class: 'ut-clocks' }), sel = h('select', { class: 'input', id: 'ut-addzone' }, ...zoneOpts().map(([z, l]) => h('option', { value: z }, l))), add = btn('plus', 'Add');
      sel.value = 'Europe/Berlin';
      const here = U.localZone();
      const draw = () => { PW.clear(grid); const ms = Date.now(), mine = U.tzOffset(here, ms);
        [here].concat(list.filter((z) => z !== here)).forEach((z, i) => { let t, off; try { t = new Intl.DateTimeFormat(undefined, { timeZone: z, hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(ms); off = U.tzOffset(z, ms); } catch (e) { return; }
          const d = new Intl.DateTimeFormat(undefined, { timeZone: z, weekday: 'short', month: 'short', day: 'numeric' }).format(ms), diff = (off - mine) / 60;
          const x = i ? h('button', { type: 'button', class: 'btn btn-soft btn-sm x', 'aria-label': 'Remove ' + z }, PW.icon('x', 14)) : null;
          if (x) x.addEventListener('click', () => { list = list.filter((q) => q !== z); store.set('clocks', list); draw(); });
          grid.appendChild(h('div', { class: 'ut-clock' }, x, h('div', { class: 'z' }, (i ? '' : 'Here · ') + z.split('/').pop().replace(/_/g, ' ')), h('div', { class: 't' }, t), h('div', { class: 'z' }, d + ' · UTC' + U.offsetStr(-off) + (i ? ' · ' + (diff === 0 ? 'same time' : (diff > 0 ? '+' : '−') + dec(Math.abs(diff), 2) + ' h') : '')))); }); };
      add.addEventListener('click', () => { if (!list.includes(sel.value)) { list.push(sel.value); store.set('clocks', list); draw(); } });
      s.main.appendChild(h('div', { class: 'out-card' }, grid, h('div', { class: 'ut-actions' }, h('div', { class: 'ut-f', style: 'flex:1;min-width:200px' }, h('label', { for: 'ut-addzone' }, 'Add a city or time zone'), sel), h('div', { style: 'align-self:end' }, add))));
      draw(); const t = setInterval(() => { if (!root.isConnected) return clearInterval(t); draw(); }, 1000);
      return { draw, grid };
    });
  }

  /* ---------- Scientific Calculator ---------- */
  function mountSci(root) {
    const st = store.get('sci', { deg: true, hist: [] }); let ans = 0;
    return shellMain(root, 'Type an expression or use the keys. You can write 2pi, 5!, 3^2, sqrt(16), sin 30, log 100, 10 mod 3 and use Ans for the last answer. Tap a line in the history to reuse it.', (s) => {
      const inp = h('input', { type: 'text', id: 'ut-expr', 'aria-label': 'Expression', inputmode: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: '2 + 3 × 4' }), val = h('div', { class: 'val', 'aria-live': 'polite' }), hist = h('ul', { class: 'ut-hist' });
      const mode = h('button', { type: 'button', class: 'btn btn-soft btn-sm' });
      const live = () => { try { const r = U.evaluate(inp.value, { deg: st.deg, ans }); val.textContent = ok(r) ? nice(r, 12) : inp.value.trim() ? (isNaN(r) ? 'Not a number' : r > 0 ? '∞' : '−∞') : ''; val.style.opacity = '.55'; } catch (e) { val.textContent = ''; } };
      const drawHist = () => { PW.clear(hist); st.hist.slice(-30).reverse().forEach((x) => { const li = h('li', null, x.e + ' = ' + x.r); li.addEventListener('click', () => { inp.value = x.e; live(); }); hist.appendChild(li); }); };
      const equals = () => { try { const r = U.evaluate(inp.value, { deg: st.deg, ans }); if (!ok(r)) throw new Error(isNaN(r) ? 'That has no real answer.' : 'The answer is too large.'); ans = r; st.hist.push({ e: inp.value, r: nice(r, 12) }); st.hist = st.hist.slice(-50); store.set('sci', st); val.textContent = nice(r, 12); val.style.opacity = '1'; inp.value = nice(r, 12).replace(/,/g, ''); drawHist(); } catch (e) { val.textContent = e.message; val.style.opacity = '1'; } };
      const setMode = () => { mode.textContent = st.deg ? 'Degrees' : 'Radians'; };
      mode.addEventListener('click', () => { st.deg = !st.deg; store.set('sci', st); setMode(); live(); });
      inp.addEventListener('input', live); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); equals(); } });
      const insert = (t) => { const a = inp.selectionStart == null ? inp.value.length : inp.selectionStart, b = inp.selectionEnd == null ? a : inp.selectionEnd; inp.value = inp.value.slice(0, a) + t + inp.value.slice(b); const p = a + t.length; try { inp.setSelectionRange(p, p); } catch (e) { /* ignore */ } live(); };
      const KEYS = [['sin', 'sin('], ['cos', 'cos('], ['tan', 'tan('], ['(', '('], [')', ')'], ['asin', 'asin('], ['acos', 'acos('], ['atan', 'atan('], ['xʸ', '^'], ['x!', '!'], ['ln', 'ln('], ['log', 'log('], ['√', 'sqrt('], ['π', 'π'], ['e', 'e'],
        ['7', '7'], ['8', '8'], ['9', '9'], ['÷', '÷', 'op'], ['AC', 'AC', 'op'], ['4', '4'], ['5', '5'], ['6', '6'], ['×', '×', 'op'], ['⌫', 'BS', 'op'], ['1', '1'], ['2', '2'], ['3', '3'], ['−', '−', 'op'], ['Ans', 'Ans'], ['0', '0'], ['.', '.'], ['%', '%'], ['+', '+', 'op'], ['=', '=', 'eq']];
      const keys = h('div', { class: 'ut-keys' }, ...KEYS.map(([l, t, c]) => { const b = h('button', { type: 'button', class: c || '', 'aria-label': l === '⌫' ? 'Delete' : l }, l); b.addEventListener('click', () => { if (t === '=') equals(); else if (t === 'AC') { inp.value = ''; val.textContent = ''; } else if (t === 'BS') { inp.value = inp.value.slice(0, -1); live(); } else insert(t); }); return b; }));
      const clr = btn('trash-2', 'Clear history'); clr.addEventListener('click', () => { st.hist = []; store.set('sci', st); drawHist(); });
      setMode();
      s.main.appendChild(h('div', { class: 'out-card' }, h('div', { class: 'ut-actions', style: 'margin-top:0;justify-content:space-between;align-items:center' }, h('span', { class: 'ut-note', style: 'margin:0' }, 'Angles in'), mode), h('div', { class: 'ut-calc-screen', style: 'margin-top:8px' }, inp, val), keys));
      s.panelBody.appendChild(h('div', null, h('h3', { style: 'font-size:14px;margin:12px 0 4px' }, 'History'), hist, h('div', { style: 'margin-top:8px' }, clr)));
      drawHist();
      return { inp, equals, val };
    });
  }

  /* ---------- QR Scanner (decodes on this device with vendor/jsqr) ---------- */
  function mountQrScanner(root) {
    const U = PW.utilCore;
    return shellMain(root, 'Point the camera at a QR code, or choose a photo of one. Reading happens on this device with the jsQR library that ships with the site, so it works offline and nothing is uploaded. The camera needs your permission; on iPhone, open the site in Safari, since some in-app browsers block the camera.', (s) => {
      const video = h('video', { playsinline: '', muted: '', autoplay: '', class: 'ut-cam' }); video.muted = true; video.setAttribute('playsinline', '');
      const cam = PW.createCanvas(2, 2), cx = PW.ctx2d(cam, { willReadFrequently: true });
      const status = h('p', { class: 'ut-note' }, 'Not scanning yet.'), out = h('div'), hist = h('table', { class: 'ut-laps' });
      const startB = btn('camera', 'Start camera', 'btn-primary'), stopB = btn('camera-off', 'Stop camera'), pick = btn('image-up', 'Choose a photo');
      const file = h('input', { type: 'file', accept: 'image/*', style: 'display:none' });
      const seen = []; let stream = null, timer = 0, last = '';
      const decode = (img) => { const r = window.jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' }); return r ? r.data : null; };
      const show = (text, from) => {
        PW.clear(out);
        const rows = U.qrMeaning(text), card = h('div', { class: 'out-card' }), copy = btn('copy', 'Copy text');
        copy.addEventListener('click', () => PW.copyText(text));
        const acts = h('div', { class: 'ut-actions' }, copy), isWeb = /^https?:\/\//i.test(text);
        if (isWeb) acts.appendChild(h('a', { class: 'btn', href: text, target: '_blank', rel: 'noopener noreferrer' }, PW.icon('link'), h('span', null, 'Open link')));
        card.appendChild(resultEl(rows.map((r) => [r[0], r[1], 'text']))); card.appendChild(acts); card.appendChild(h('pre', { class: 'ut-qrtext' }, text));
        if (isWeb) card.appendChild(h('p', { class: 'ut-note' }, 'Check the address above before you open it. Nothing opens unless you tap.'));
        out.appendChild(card);
        status.textContent = 'Found a QR code' + (from ? ' in ' + from : '') + '.';
        if (!seen.length || seen[seen.length - 1] !== text) { seen.push(text); PW.clear(hist); seen.slice().reverse().forEach((t, i) => { const tr = h('tr', null, h('td', null, String(seen.length - i)), h('td', null, t.length > 60 ? t.slice(0, 60) + '…' : t)); tr.style.cursor = 'pointer'; tr.addEventListener('click', () => show(t)); hist.appendChild(tr); }); }
      };
      const stop = () => { clearInterval(timer); timer = 0; if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; video.srcObject = null; video.style.display = 'none'; };
      const tick = () => {
        if (!root.isConnected) return stop();
        if (video.readyState < 2 || !video.videoWidth) return;
        const k = Math.min(1, 800 / Math.max(video.videoWidth, video.videoHeight)), w = Math.round(video.videoWidth * k), hh = Math.round(video.videoHeight * k);
        if (cam.width !== w) { cam.width = w; cam.height = hh; }
        cx.drawImage(video, 0, 0, w, hh);
        const t = decode(cx.getImageData(0, 0, w, hh));
        if (t && t !== last) { last = t; show(t, 'the camera'); if (navigator.vibrate) navigator.vibrate(60); }
      };
      startB.addEventListener('click', () => {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { status.textContent = 'This browser can’t open the camera here. Choose a photo instead.'; return; }
        status.textContent = 'Asking for the camera…';
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then((st) => {
          stop(); stream = st; video.srcObject = st; video.style.display = ''; last = '';
          const p = video.play(); if (p && p.catch) p.catch(() => {});
          status.textContent = 'Scanning. Hold the code steady in view.'; timer = setInterval(tick, 150);
        }).catch((e) => { status.textContent = (e && e.name === 'NotAllowedError') ? 'The camera was not allowed. You can allow it in the browser’s settings, or choose a photo instead.' : 'The camera could not start. Choose a photo instead.'; });
      });
      stopB.addEventListener('click', () => { stop(); status.textContent = 'Camera stopped.'; });
      pick.addEventListener('click', () => file.click());
      const fromFile = (f) => {
        if (!f) return; status.textContent = 'Reading the photo…';
        const url = URL.createObjectURL(f), im = new Image();
        im.onload = () => {
          let found = null;
          for (const max of [1600, 800, 2400]) { const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.max(1, Math.round(im.naturalWidth * k)), hh = Math.max(1, Math.round(im.naturalHeight * k)); const c = PW.createCanvas(w, hh), x = PW.ctx2d(c); x.drawImage(im, 0, 0, w, hh); found = decode(x.getImageData(0, 0, w, hh)); if (found || k === 1) break; }
          URL.revokeObjectURL(url);
          if (found) show(found, 'the photo'); else { PW.clear(out); status.textContent = 'No QR code found in that photo. Try a sharper, closer photo with the whole code in view.'; }
        };
        im.onerror = () => { URL.revokeObjectURL(url); status.textContent = 'That file could not be opened as a picture.'; };
        im.src = url;
      };
      file.addEventListener('change', () => { fromFile(file.files[0]); file.value = ''; });
      video.style.display = 'none';
      s.main.appendChild(h('div', { class: 'out-card' }, h('div', { class: 'ut-actions' }, startB, stopB, pick), video, status, file));
      s.main.appendChild(out);
      s.main.appendChild(h('div', { class: 'out-card' }, h('b', null, 'Scanned this visit'), hist));
      return { show, decode, fromFile, stop, seen };
    });
  }

  const LIVE = { 'scientific-calculator': mountSci, stopwatch: mountStopwatch, timer: (r) => mountTimer(r, false), 'pomodoro-timer': (r) => mountTimer(r, true), 'countdown-timer': mountCountdown, 'world-clock': mountWorldClock, 'qr-scanner': mountQrScanner };
  PW.utilKit = { C, LIVE, mount: (root, id, opt) => (LIVE[id] ? LIVE[id](root) : mountCalc(root, id, opt)), digits: (s) => String(s).replace(/\D/g, ''), calc: mountCalc, fmt, rowsText, money };
})(window.PW);
