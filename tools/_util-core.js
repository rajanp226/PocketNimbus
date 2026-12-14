/* Utilities core: the maths behind the Utilities tools (units, number bases, Roman numerals, fractions,
 * primes, dates, money, health and a safe expression parser). No DOM here, so it can be tested on its own.
 * Everything runs on this device. */
(function (G) {
  'use strict';
  const PW = G.PW = G.PW || {};
  const ok = (n) => typeof n === 'number' && isFinite(n);
  const num = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(/[, _]/g, '')); return isFinite(n) ? n : NaN; };

  /* ---------- units ---------- */
  const UNITS = {
    length: { name: 'Length', base: 'm', u: [['mm', 'Millimetres', 1e-3], ['cm', 'Centimetres', 1e-2], ['m', 'Metres', 1], ['km', 'Kilometres', 1e3], ['um', 'Micrometres', 1e-6], ['in', 'Inches', 0.0254], ['ft', 'Feet', 0.3048], ['yd', 'Yards', 0.9144], ['mi', 'Miles', 1609.344], ['nmi', 'Nautical miles', 1852]] },
    weight: { name: 'Weight', base: 'kg', u: [['mg', 'Milligrams', 1e-6], ['g', 'Grams', 1e-3], ['kg', 'Kilograms', 1], ['t', 'Tonnes', 1e3], ['oz', 'Ounces', 0.028349523125], ['lb', 'Pounds', 0.45359237], ['st', 'Stone', 6.35029318], ['ton', 'US tons', 907.18474], ['lton', 'UK tons', 1016.0469088], ['ct', 'Carats', 2e-4]] },
    temperature: { name: 'Temperature', base: 'C', u: [['C', 'Celsius (°C)'], ['F', 'Fahrenheit (°F)'], ['K', 'Kelvin (K)'], ['R', 'Rankine (°R)']] },
    speed: { name: 'Speed', base: 'm/s', u: [['m/s', 'Metres per second', 1], ['km/h', 'Kilometres per hour', 1 / 3.6], ['mph', 'Miles per hour', 0.44704], ['kn', 'Knots', 1852 / 3600], ['ft/s', 'Feet per second', 0.3048], ['min/km', 'Minutes per km (pace)', 'pace-km'], ['min/mi', 'Minutes per mile (pace)', 'pace-mi']] },
    area: { name: 'Area', base: 'm²', u: [['mm2', 'Square millimetres', 1e-6], ['cm2', 'Square centimetres', 1e-4], ['m2', 'Square metres', 1], ['ha', 'Hectares', 1e4], ['km2', 'Square kilometres', 1e6], ['in2', 'Square inches', 0.00064516], ['ft2', 'Square feet', 0.09290304], ['yd2', 'Square yards', 0.83612736], ['ac', 'Acres', 4046.8564224], ['mi2', 'Square miles', 2589988.110336]] },
    volume: { name: 'Volume', base: 'L', u: [['ml', 'Millilitres', 1e-3], ['l', 'Litres', 1], ['m3', 'Cubic metres', 1e3], ['cm3', 'Cubic centimetres', 1e-3], ['tsp', 'Teaspoons (US)', 0.00492892159375], ['tbsp', 'Tablespoons (US)', 0.01478676478125], ['floz', 'Fluid ounces (US)', 0.0295735295625], ['cup', 'Cups (US)', 0.2365882365], ['pt', 'Pints (US)', 0.473176473], ['qt', 'Quarts (US)', 0.946352946], ['gal', 'Gallons (US)', 3.785411784], ['ukfloz', 'Fluid ounces (UK)', 0.0284130625], ['ukpt', 'Pints (UK)', 0.56826125], ['ukgal', 'Gallons (UK)', 4.54609], ['in3', 'Cubic inches', 0.016387064], ['ft3', 'Cubic feet', 28.316846592]] },
    bytes: { name: 'Data size', base: 'B', u: [['bit', 'Bits', 0.125], ['B', 'Bytes', 1], ['KB', 'Kilobytes (1000)', 1e3], ['MB', 'Megabytes (1000²)', 1e6], ['GB', 'Gigabytes (1000³)', 1e9], ['TB', 'Terabytes (1000⁴)', 1e12], ['PB', 'Petabytes (1000⁵)', 1e15], ['KiB', 'Kibibytes (1024)', 1024], ['MiB', 'Mebibytes (1024²)', 1048576], ['GiB', 'Gibibytes (1024³)', 1073741824], ['TiB', 'Tebibytes (1024⁴)', 1099511627776], ['PiB', 'Pebibytes (1024⁵)', 1125899906842624], ['kbit', 'Kilobits', 125], ['Mbit', 'Megabits', 125e3], ['Gbit', 'Gigabits', 125e6]] },
    time: { name: 'Time', base: 's', u: [['ms', 'Milliseconds', 1e-3], ['s', 'Seconds', 1], ['min', 'Minutes', 60], ['h', 'Hours', 3600], ['d', 'Days', 86400], ['wk', 'Weeks', 604800], ['mo', 'Months (average)', 2629746], ['yr', 'Years (average)', 31556952]] },
    energy: { name: 'Energy', base: 'J', u: [['J', 'Joules', 1], ['kJ', 'Kilojoules', 1e3], ['cal', 'Calories (small)', 4.184], ['kcal', 'Kilocalories (food Calories)', 4184], ['Wh', 'Watt-hours', 3600], ['kWh', 'Kilowatt-hours', 3.6e6], ['BTU', 'BTU', 1055.05585262], ['eV', 'Electronvolts', 1.602176634e-19]] },
    pressure: { name: 'Pressure', base: 'Pa', u: [['Pa', 'Pascals', 1], ['kPa', 'Kilopascals', 1e3], ['bar', 'Bar', 1e5], ['psi', 'Pounds per sq inch', 6894.757293168], ['atm', 'Atmospheres', 101325], ['mmHg', 'Millimetres of mercury', 133.322387415], ['inHg', 'Inches of mercury', 3386.388640341]] },
  };
  function toBase(cat, unit, v) {
    if (cat === 'temperature') return unit === 'C' ? v : unit === 'F' ? (v - 32) * 5 / 9 : unit === 'K' ? v - 273.15 : (v - 491.67) * 5 / 9;
    const f = UNITS[cat].u.find((x) => x[0] === unit)[2];
    if (f === 'pace-km') return v ? 1000 / (v * 60) : NaN;
    if (f === 'pace-mi') return v ? 1609.344 / (v * 60) : NaN;
    return v * f;
  }
  function fromBase(cat, unit, b) {
    if (cat === 'temperature') return unit === 'C' ? b : unit === 'F' ? b * 9 / 5 + 32 : unit === 'K' ? b + 273.15 : b * 9 / 5 + 491.67;
    const f = UNITS[cat].u.find((x) => x[0] === unit)[2];
    if (f === 'pace-km') return b ? 1000 / b / 60 : NaN;
    if (f === 'pace-mi') return b ? 1609.344 / b / 60 : NaN;
    return b / f;
  }
  const convert = (cat, from, to, v) => fromBase(cat, to, toBase(cat, from, v));
  function nice(n, sig) {
    if (!ok(n)) return '–';
    if (n === 0) return '0';
    const a = Math.abs(n);
    if (a >= 1e15 || a < 1e-7) return n.toExponential((sig || 10) - 1).replace(/\.?0+e/, 'e');
    return parseFloat(n.toPrecision(sig || 10)).toLocaleString('en-US', { maximumFractionDigits: 12 });
  }

  /* ---------- number bases ---------- */
  const DIG = '0123456789abcdefghijklmnopqrstuvwxyz';
  function parseBig(str, base) {
    let s = String(str).trim().toLowerCase().replace(/[\s_,]/g, '');
    let neg = false;
    if (s[0] === '-') { neg = true; s = s.slice(1); } else if (s[0] === '+') s = s.slice(1);
    if (base === 16 && s.startsWith('0x')) s = s.slice(2);
    if (base === 2 && s.startsWith('0b')) s = s.slice(2);
    if (base === 8 && s.startsWith('0o')) s = s.slice(2);
    if (!s) throw new Error('Type a number.');
    const B = BigInt(base);
    let v = 0n;
    for (const ch of s) { const d = DIG.indexOf(ch); if (d < 0 || d >= base) throw new Error('"' + ch + '" is not a digit in base ' + base + '.'); v = v * B + BigInt(d); }
    return neg ? -v : v;
  }
  function detectBase(s) { s = s.trim().toLowerCase(); return /^-?0x/.test(s) ? 16 : /^-?0b/.test(s) ? 2 : /^-?0o/.test(s) ? 8 : 10; }
  const toBaseStr = (v, base) => (v < 0n ? '-' + (-v).toString(base) : v.toString(base));
  const group = (s, n) => { const neg = s[0] === '-'; if (neg) s = s.slice(1); let out = ''; for (let i = s.length; i > 0; i -= n) out = s.slice(Math.max(0, i - n), i) + (out ? ' ' + out : ''); return (neg ? '-' : '') + out; };

  /* ---------- Roman numerals ---------- */
  const ROM = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  function toRoman(n) { if (!Number.isInteger(n) || n < 1 || n > 3999) throw new Error('Roman numerals go from 1 to 3999.'); let s = ''; for (const [v, r] of ROM) while (n >= v) { s += r; n -= v; } return s; }
  function fromRoman(s) {
    s = s.trim().toUpperCase();
    if (!/^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(s) || !s) throw new Error('"' + s + '" is not a valid Roman numeral.');
    let n = 0, i = 0; for (const [v, r] of ROM) while (s.startsWith(r, i)) { n += v; i += r.length; } return n;
  }

  /* ---------- whole numbers (BigInt) ---------- */
  const babs = (a) => (a < 0n ? -a : a);
  const bgcd = (a, b) => { a = babs(a); b = babs(b); while (b) [a, b] = [b, a % b]; return a; };
  function modpow(b, e, m) { let r = 1n; b %= m; while (e > 0n) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; } return r; }
  function isPrime(n) {
    n = BigInt(n);
    if (n < 2n) return false;
    for (const p of [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n]) { if (n === p) return true; if (n % p === 0n) return false; }
    let d = n - 1n, s = 0; while (!(d & 1n)) { d >>= 1n; s++; }
    for (const a of [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n]) {
      let x = modpow(a, d, n); if (x === 1n || x === n - 1n) continue;
      let comp = true; for (let i = 1; i < s; i++) { x = x * x % n; if (x === n - 1n) { comp = false; break; } }
      if (comp) return false;
    }
    return true; // exact for n < 3.3e24, very likely above
  }
  function factorize(n, limit) {
    n = BigInt(n); const f = []; limit = limit || 2000000;
    if (n < 2n) return { factors: f, rest: n };
    for (let p = 2n; p * p <= n && p <= BigInt(limit); p += p === 2n ? 1n : 2n) while (n % p === 0n) { f.push(p); n /= p; }
    if (n > 1n && (isPrime(n) || n < BigInt(limit) * BigInt(limit))) { f.push(n); n = 1n; }
    return { factors: f, rest: n };
  }
  function nextPrime(n, dir) { n = BigInt(n); for (let i = 0; i < 100000; i++) { n += BigInt(dir); if (n < 2n) return null; if (isPrime(n)) return n; } return null; }
  function factorial(n) { let r = 1n; for (let i = 2n; i <= BigInt(n); i++) r *= i; return r; }

  /* ---------- fractions ---------- */
  function frac(n, d) { if (d === 0n) throw new Error('A fraction cannot have 0 below the line.'); if (d < 0n) { n = -n; d = -d; } const g = bgcd(n, d) || 1n; return [n / g, d / g]; }
  function parseFrac(s) {
    s = String(s).trim().replace(/\s+/g, ' ');
    let m;
    if ((m = s.match(/^(-?)(\d+) (\d+)\/(\d+)$/))) { const w = BigInt(m[2]), n = BigInt(m[3]), d = BigInt(m[4]); const r = frac(w * d + n, d); return m[1] ? [-r[0], r[1]] : r; }
    if ((m = s.match(/^(-?\d+)\s*\/\s*(-?\d+)$/))) return frac(BigInt(m[1]), BigInt(m[2]));
    if ((m = s.match(/^(-?)(\d*)\.?(\d*)$/)) && (m[2] || m[3])) { const dec = m[3] || ''; const d = 10n ** BigInt(dec.length); const r = frac(BigInt((m[2] || '0') + dec), d); return m[1] ? [-r[0], r[1]] : r; }
    throw new Error('Write fractions like 3/4, 1 1/2 or 0.75.');
  }
  function fracOp(a, op, b) {
    const [an, ad] = a, [bn, bd] = b;
    if (op === '+') return frac(an * bd + bn * ad, ad * bd);
    if (op === '−' || op === '-') return frac(an * bd - bn * ad, ad * bd);
    if (op === '×' || op === '*') return frac(an * bn, ad * bd);
    if (bn === 0n) throw new Error('You cannot divide by zero.');
    return frac(an * bd, ad * bn);
  }
  const fracStr = ([n, d]) => (d === 1n ? String(n) : n + '/' + d);
  function mixedStr([n, d]) { if (d === 1n || babs(n) < d) return fracStr([n, d]); const w = n / d, r = babs(n % d); return w + (r ? ' ' + r + '/' + d : ''); }

  /* ---------- lists ---------- */
  const numbers = (s) => (String(s).match(/-?\d[\d,]*\.?\d*(?:e[-+]?\d+)?|-?\.\d+/gi) || []).map((x) => parseFloat(x.replace(/,/g, ''))).filter(ok);
  function summary(a) {
    const n = a.length; if (!n) return null;
    const s = a.slice().sort((x, y) => x - y), sum = a.reduce((p, c) => p + c, 0), mean = sum / n;
    const med = n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
    const cnt = new Map(); a.forEach((x) => cnt.set(x, (cnt.get(x) || 0) + 1));
    const top = Math.max(...cnt.values()), modes = top > 1 ? [...cnt].filter(([, c]) => c === top).map(([x]) => x) : [];
    const pos = a.every((x) => x > 0);
    return { n, sum, mean, median: med, modes, min: s[0], max: s[n - 1], range: s[n - 1] - s[0],
      geo: pos ? Math.exp(a.reduce((p, c) => p + Math.log(c), 0) / n) : NaN, harm: pos ? n / a.reduce((p, c) => p + 1 / c, 0) : NaN };
  }

  /* ---------- money ---------- */
  function payment(P, ratePct, months) { const r = ratePct / 100 / 12; if (!months) return NaN; return r ? P * r / (1 - Math.pow(1 + r, -months)) : P / months; }
  function sip(monthly, ratePct, years, stepPct) {
    const i = ratePct / 100 / 12; let bal = 0, inv = 0, m = monthly;
    for (let k = 0; k < Math.round(years * 12); k++) { if (k && k % 12 === 0 && stepPct) m *= 1 + stepPct / 100; bal = (bal + m) * (1 + i); inv += m; }
    return { invested: inv, value: bal, gain: bal - inv };
  }
  function goalMonthly(goal, now, ratePct, years) {
    const i = ratePct / 100 / 12, n = Math.round(years * 12); if (!n) return NaN;
    const fvNow = now * Math.pow(1 + i, n), need = goal - fvNow; if (need <= 0) return 0;
    return i ? need * i / (Math.pow(1 + i, n) - 1) : need / n;
  }

  /* ---------- health ---------- */
  function bmiCat(b) { return !ok(b) ? '–' : b < 18.5 ? 'Underweight' : b < 25 ? 'Healthy weight' : b < 30 ? 'Overweight' : 'Obesity'; }
  function bmr(sex, kg, cm, age) { return 10 * kg + 6.25 * cm - 5 * age + (sex === 'male' ? 5 : -161); }
  function hms(str) { // "1:02:03", "45:10", "90" -> seconds
    const p = String(str).trim().split(':').map((x) => parseFloat(x)); if (!p.length || p.some((x) => !ok(x))) return NaN;
    return p.reduce((a, c) => a * 60 + c, 0);
  }
  function fmtHms(sec, withDays) {
    if (!ok(sec)) return '–';
    const neg = sec < 0; sec = Math.round(Math.abs(sec));
    let d = 0; if (withDays) { d = Math.floor(sec / 86400); sec %= 86400; }
    const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    return (neg ? '−' : '') + (d ? d + 'd ' : '') + (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(s).padStart(2, '0');
  }

  /* ---------- dates (calendar days, local) ---------- */
  function parseDate(s) { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return null; const d = new Date(+m[1], +m[2] - 1, +m[3]); return d.getMonth() === +m[2] - 1 ? d : null; }
  const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const dayNo = (d) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  const daysBetween = (a, b) => dayNo(b) - dayNo(a);
  function ymdDiff(a, b) { // whole years, months, days from a to b (a <= b)
    let sign = 1; if (b < a) { [a, b] = [b, a]; sign = -1; }
    let y = b.getFullYear() - a.getFullYear(), m = b.getMonth() - a.getMonth(), d = b.getDate() - a.getDate();
    if (d < 0) { m--; d += new Date(b.getFullYear(), b.getMonth(), 0).getDate(); }
    if (m < 0) { y--; m += 12; }
    return { y, m, d, sign };
  }
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const ymdText = (r) => [r.y ? plural(r.y, 'year') : '', r.m ? plural(r.m, 'month') : '', r.d || (!r.y && !r.m) ? plural(r.d, 'day') : ''].filter(Boolean).join(', ');
  function addMonths(d, n) { const r = new Date(d.getFullYear(), d.getMonth() + n, 1); r.setDate(Math.min(d.getDate(), new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate())); return r; }
  function workingDays(a, b, holidays, inclEnd) {
    const hs = new Set(holidays || []); let w = 0, we = 0, hol = 0;
    const step = a <= b ? 1 : -1, total = Math.abs(daysBetween(a, b)) + (inclEnd ? 1 : 0);
    const d = new Date(a);
    for (let i = 0; i < total; i++) { const wd = d.getDay(); if (wd === 0 || wd === 6) we++; else if (hs.has(ymd(d))) hol++; else w++; d.setDate(d.getDate() + step); }
    return { work: w, weekend: we, holidays: hol, total };
  }
  function addBusinessDays(d, n) { const r = new Date(d); const step = n < 0 ? -1 : 1; let left = Math.abs(n); while (left > 0) { r.setDate(r.getDate() + step); if (r.getDay() !== 0 && r.getDay() !== 6) left--; } return r; }
  function isoWeek(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return { week: Math.ceil(((t - y0) / 86400000 + 1) / 7), year: t.getUTCFullYear(), weekday: day };
  }
  const dayOfYear = (d) => daysBetween(new Date(d.getFullYear(), 0, 1), d) + 1;
  function usWeek(d) { const j1 = new Date(d.getFullYear(), 0, 1); return Math.floor((dayOfYear(d) - 1 + j1.getDay()) / 7) + 1; }
  function relTime(ms, now, locale) {
    const diff = (ms - now) / 1000, a = Math.abs(diff);
    const [n, u] = a < 45 ? [diff, 'second'] : a < 2700 ? [diff / 60, 'minute'] : a < 79200 ? [diff / 3600, 'hour'] : a < 26 * 86400 ? [diff / 86400, 'day'] : a < 320 * 86400 ? [diff / 2629746, 'month'] : [diff / 31556952, 'year'];
    try { return new Intl.RelativeTimeFormat(locale || 'en', { numeric: 'auto' }).format(Math.round(n), u); } catch (e) { const r = Math.round(Math.abs(n)); return diff < 0 ? plural(r, u) + ' ago' : 'in ' + plural(r, u); }
  }
  function offsetStr(min) { const s = min <= 0 ? '+' : '-'; min = Math.abs(min); return s + String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); }
  // Offset of a time zone at a moment, in minutes east of UTC.
  function tzOffset(zone, ms) {
    const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(ms)).forEach((x) => { p[x.type] = x.value; });
    const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
    return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60000);
  }
  // A wall-clock time in a zone ("2026-12-14T09:30") to a moment.
  function zonedToMs(local, zone) {
    const m = String(local).match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/); if (!m) return NaN;
    const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    let ms = guess - tzOffset(zone, guess) * 60000; ms = guess - tzOffset(zone, ms) * 60000; return ms;
  }
  function zones() {
    try { const z = Intl.supportedValuesOf('timeZone'); if (z && z.length) return z.includes('UTC') ? z : ['UTC'].concat(z); } catch (e) { /* older browsers */ }
    return ['UTC', 'America/Los_Angeles', 'America/Denver', 'America/Chicago', 'America/New_York', 'America/Toronto', 'America/Vancouver', 'America/Halifax', 'America/St_Johns', 'America/Mexico_City', 'America/Sao_Paulo', 'America/Argentina/Buenos_Aires', 'Europe/London', 'Europe/Dublin', 'Europe/Lisbon', 'Europe/Paris', 'Europe/Berlin', 'Europe/Madrid', 'Europe/Rome', 'Europe/Amsterdam', 'Europe/Stockholm', 'Europe/Athens', 'Europe/Istanbul', 'Europe/Moscow', 'Africa/Cairo', 'Africa/Lagos', 'Africa/Johannesburg', 'Africa/Nairobi', 'Asia/Dubai', 'Asia/Karachi', 'Asia/Kolkata', 'Asia/Kathmandu', 'Asia/Dhaka', 'Asia/Bangkok', 'Asia/Jakarta', 'Asia/Singapore', 'Asia/Hong_Kong', 'Asia/Shanghai', 'Asia/Manila', 'Asia/Seoul', 'Asia/Tokyo', 'Australia/Perth', 'Australia/Adelaide', 'Australia/Sydney', 'Pacific/Auckland', 'Pacific/Honolulu', 'America/Anchorage'];
  }
  function localZone() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; } }

  /* ---------- expression parser (Scientific Calculator) ---------- */
  const FN = { sin: 1, cos: 1, tan: 1, asin: 1, acos: 1, atan: 1, sinh: 1, cosh: 1, tanh: 1, asinh: 1, acosh: 1, atanh: 1, ln: 1, log: 1, log2: 1, sqrt: 1, cbrt: 1, abs: 1, exp: 1, floor: 1, ceil: 1, round: 1, sign: 1 };
  function gammaFact(x) {
    if (Number.isInteger(x)) { if (x < 0) return NaN; if (x > 170) return Infinity; let r = 1; for (let i = 2; i <= x; i++) r *= i; return r; }
    const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    const gamma = (z) => { if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z)); z -= 1; let a = c[0]; const t = z + g + 0.5; for (let i = 1; i < 9; i++) a += c[i] / (z + i); return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * a; };
    return gamma(x + 1);
  }
  function evaluate(src, opt) {
    opt = opt || {}; const deg = !!opt.deg, ans = opt.ans || 0;
    const s = String(src).replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi').replace(/√/g, 'sqrt').replace(/\s+/g, '');
    let i = 0;
    const peek = () => s[i], err = (m) => { throw new Error(m || 'Check the expression near "' + s.slice(i, i + 6) + '".'); };
    const toRad = (x) => (deg ? x * Math.PI / 180 : x), fromRad = (x) => (deg ? x * 180 / Math.PI : x);
    function call(f, x) {
      switch (f) {
        case 'sin': return Math.sin(toRad(x)); case 'cos': return Math.cos(toRad(x)); case 'tan': return Math.tan(toRad(x));
        case 'asin': return fromRad(Math.asin(x)); case 'acos': return fromRad(Math.acos(x)); case 'atan': return fromRad(Math.atan(x));
        case 'ln': return Math.log(x); case 'log': return Math.log10(x); case 'log2': return Math.log2(x);
        default: return Math[f](x);
      }
    }
    function primary() {
      const c = peek();
      if (c === '(') { i++; const v = expr(); if (peek() !== ')') err('A bracket is not closed.'); i++; return v; }
      const m = s.slice(i).match(/^(\d+\.?\d*(?:e[-+]?\d+)?|\.\d+(?:e[-+]?\d+)?)/i);
      if (m) { i += m[0].length; return parseFloat(m[0]); }
      const w = s.slice(i).match(/^(log2|[a-z]+)/i);
      if (w) {
        const name = w[0].toLowerCase(); i += w[0].length;
        if (name === 'pi') return Math.PI; if (name === 'e') return Math.E; if (name === 'ans') return ans; if (name === 'tau') return 2 * Math.PI;
        if (FN[name]) { let x; if (peek() === '(') x = primary(); else x = unary(); return call(name, x); }
        err('"' + name + '" is not something I know.');
      }
      err(c == null ? 'The expression ends too soon.' : undefined);
    }
    function postfix() { let v = primary(); for (;;) { if (peek() === '!') { i++; v = gammaFact(v); } else if (peek() === '%') { i++; v = v / 100; } else break; } return v; }
    function power() { const b = postfix(); if (peek() === '^') { i++; return Math.pow(b, unary()); } return b; }
    function unary() { if (peek() === '-') { i++; return -unary(); } if (peek() === '+') { i++; return unary(); } return power(); }
    function implicit() { let v = unary(); while (peek() && /[(a-z\d.]/i.test(peek()) && !s.startsWith('mod', i)) v *= unary(); return v; }
    function term() { let v = implicit(); for (;;) { const c = peek(); if (c === '*') { i++; v *= implicit(); } else if (c === '/') { i++; v /= implicit(); } else if (c === 'm' && s.startsWith('mod', i)) { i += 3; const d = implicit(); v = ((v % d) + d) % d; } else break; } return v; }
    function expr() { let v = term(); for (;;) { const c = peek(); if (c === '+') { i++; v += term(); } else if (c === '-') { i++; v -= term(); } else break; } return v; }
    if (!s) return NaN;
    const v = expr(); if (i < s.length) err(); return v;
  }

  /* ---------- names for Random Name ---------- */
  const FIRST = 'Ava Liam Olivia Noah Emma Oliver Amelia Elijah Sophia Lucas Mia Mateo Isla Leo Aria Ethan Maya Arjun Zara Kai Nora Omar Leila Hiro Yuki Priya Ravi Sofia Diego Lucia Chen Mei Amara Kofi Ines Jonas Freya Nils Hana Sami Aisha Malik Rosa Tomas Elena Ivan Anya Felix Clara Hugo Iris Owen Ruby Theo Luna Ezra Hazel Jude Ivy Milo Cora Silas Wren Rafael Nadia Dev Anika Kenji Sakura Tariq Layla Emeka Chloe Marco Giulia Pablo Carmen Sven Astrid Ali Fatima Yusuf Zainab Andre Simone Jin Soo Lars Ingrid Mateus Beatriz Kiran Asha Aditya Meera'.split(' ');
  const LAST = 'Smith Garcia Chen Patel Nguyen Kim Singh Silva Muller Rossi Dubois Kowalski Novak Jensen Larsen Tanaka Sato Park Lee Wong Khan Ahmed Okafor Mensah Diallo Haddad Cohen Ivanova Popescu Horvat Nielsen Berg Andersson Martin Bernard Lopez Gonzalez Hernandez Ramirez Torres Flores Rivera Morales Ortiz Sharma Gupta Reddy Iyer Das Bose Mehta Kapoor Joshi Ali Hassan Rahman Yilmaz Demir Kaya Costa Santos Pereira Ferreira Oliveira Murphy Kelly Walsh Byrne Campbell Stewart Taylor Brown Wilson Thompson White Harris Clark Lewis Walker Hall Allen Young King Wright Scott Green Baker Adams Nelson Hill Moore Wood Hughes Fischer Weber Wagner Becker Schulz'.split(' ');

  /* ---------- QR codes (decoding is done by vendor/jsqr) ---------- */
  // A QR image made from the site's own QR encoder, as RGBA pixels, for tests.
  function qrPixels(q, scale) {
    scale = scale || 4; const qz = 4, n = (q.size + qz * 2) * scale, d = new Uint8ClampedArray(n * n * 4).fill(255);
    for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.get(x, y)) for (let j = 0; j < scale; j++) for (let i = 0; i < scale; i++) { const o = (((y + qz) * scale + j) * n + (x + qz) * scale + i) * 4; d[o] = d[o + 1] = d[o + 2] = 0; }
    return { data: d, width: n, height: n };
  }
  // What a scanned QR code holds, as [label, value] rows.
  function qrMeaning(t) {
    const s = String(t), rows = [], esc = (v) => v.replace(/\\([\;,:"])/g, '$1');
    let m;
    if (/^WIFI:/i.test(s)) {
      const f = {}; s.slice(5).replace(/([STPH]):((?:\\.|[^;])*);/gi, (_, k, v) => { f[k.toUpperCase()] = esc(v); return ''; });
      rows.push(['Kind', 'Wi-Fi network'], ['Network name', f.S || '–'], ['Security', f.T || 'None'], ['Password', f.P || '(none)']); if (/^true$/i.test(f.H || '')) rows.push(['Hidden network', 'Yes']);
    } else if (/^BEGIN:VCARD/i.test(s)) {
      rows.push(['Kind', 'Contact card (vCard)']);
      s.split(/\r?\n/).forEach((l) => { const k = l.split(':')[0].split(';')[0].toUpperCase(), v = l.slice(l.indexOf(':') + 1); const L = { FN: 'Name', ORG: 'Organisation', TITLE: 'Job title', TEL: 'Phone', EMAIL: 'Email', URL: 'Website', ADR: 'Address', NOTE: 'Note' }[k]; if (L && v) rows.push([L, esc(v.replace(/;+/g, ', ').replace(/^, |, $/g, ''))]); });
    } else if ((m = s.match(/^mailto:([^?]*)(\?.*)?$/i))) { rows.push(['Kind', 'Email'], ['To', decodeURIComponent(m[1])]); const q = new URLSearchParams((m[2] || '').slice(1)); if (q.get('subject')) rows.push(['Subject', q.get('subject')]); if (q.get('body')) rows.push(['Message', q.get('body')]); }
    else if ((m = s.match(/^MATMSG:TO:([^;]*);SUB:([^;]*);BODY:([^;]*);/i))) rows.push(['Kind', 'Email'], ['To', m[1]], ['Subject', m[2]], ['Message', m[3]]);
    else if ((m = s.match(/^tel:(.+)$/i))) rows.push(['Kind', 'Phone number'], ['Number', m[1]]);
    else if ((m = s.match(/^(?:smsto|sms):([^:?]*)[:?]?(?:body=)?(.*)$/i))) rows.push(['Kind', 'Text message'], ['To', m[1]], ['Message', decodeURIComponent(m[2] || '')]);
    else if ((m = s.match(/^geo:(-?[\d.]+),(-?[\d.]+)/i))) rows.push(['Kind', 'Map location'], ['Latitude', m[1]], ['Longitude', m[2]]);
    else if (/^BEGIN:VEVENT/i.test(s)) { rows.push(['Kind', 'Calendar event']); s.split(/\r?\n/).forEach((l) => { const k = l.split(':')[0].split(';')[0].toUpperCase(), v = l.slice(l.indexOf(':') + 1); const L = { SUMMARY: 'Event', DTSTART: 'Starts', DTEND: 'Ends', LOCATION: 'Place' }[k]; if (L) rows.push([L, v]); }); }
    else if (/^https?:\/\//i.test(s)) { let host = ''; try { host = new URL(s).hostname; } catch (e) { /* not a full address */ } rows.push(['Kind', 'Web address'], ['Site', host || '–']); }
    else rows.push(['Kind', 'Text']);
    return rows;
  }

  PW.utilCore = { UNITS, toBase, fromBase, convert, nice, num, ok, parseBig, detectBase, toBaseStr, group, toRoman, fromRoman, bgcd, isPrime, factorize, nextPrime, factorial, frac, parseFrac, fracOp, fracStr, mixedStr, numbers, summary, payment, sip, goalMonthly, bmiCat, bmr, hms, fmtHms, parseDate, ymd, dayNo, daysBetween, ymdDiff, ymdText, plural, addMonths, workingDays, addBusinessDays, isoWeek, dayOfYear, usWeek, relTime, offsetStr, tzOffset, zonedToMs, zones, localZone, evaluate, gammaFact, FIRST, LAST, qrPixels, qrMeaning };
})(typeof window !== 'undefined' ? window : globalThis);
