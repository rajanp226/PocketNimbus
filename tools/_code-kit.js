/* Code kit: QR codes and barcodes made in the browser, for QR Generator, vCard QR and Barcode Generator.
 * - qr(text, level) -> { size, get(x, y) }: QR Code Model 2, byte mode (UTF-8), versions 1 to 40, L/M/Q/H error correction,
 *   mask chosen by the usual penalty score. Written from the published QR Code standard (ISO/IEC 18004).
 * - code128(text), ean13(digits), upca(digits) -> { bars: [widths...], text }
 * - svg/canvas output with a quiet zone. Loads after tools/_biz-kit.js (shared form styles). */
(function (PW) {
  'use strict';
  const h = (...a) => PW.h(...a);

  /* ---------------- QR ---------------- */
  const ECC = { // codewords per block, then number of blocks; index = version
    L: [[-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
      [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25]],
    M: [[-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
      [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49]],
    Q: [[-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
      [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68]],
    H: [[-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
      [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]],
  };
  const FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };
  function rawModules(v) {
    let r = (16 * v + 128) * v + 64;
    if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
    return r;
  }
  const dataCodewords = (v, l) => Math.floor(rawModules(v) / 8) - ECC[l][0][v] * ECC[l][1][v];
  function gmul(x, y) { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z & 0xff; }
  function rsDivisor(deg) {
    const r = new Array(deg).fill(0); r[deg - 1] = 1; let root = 1;
    for (let i = 0; i < deg; i++) { for (let j = 0; j < deg; j++) { r[j] = gmul(r[j], root); if (j + 1 < deg) r[j] ^= r[j + 1]; } root = gmul(root, 2); }
    return r;
  }
  function rsRemainder(data, div) {
    const r = div.map(() => 0);
    for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= gmul(c, f); }); }
    return r;
  }
  function alignPositions(v) {
    if (v === 1) return [];
    const n = Math.floor(v / 7) + 2, size = v * 4 + 17, step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, out = [6];
    for (let p = size - 7; out.length < n; p -= step) out.splice(1, 0, p);
    return out;
  }
  function qr(text, level, minVersion) {
    level = level || 'M';
    const bytes = Array.from(new TextEncoder().encode(String(text)));
    let v = Math.max(1, minVersion || 1);
    for (; ; v++) {
      if (v > 40) throw new Error('Too much text for a QR code. Try fewer characters or a lower error correction level.');
      if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= dataCodewords(v, level) * 8) break;
    }
    // data bits
    const bits = [];
    const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach((b) => put(b, 8));
    const cap = dataCodewords(v, level) * 8;
    put(0, Math.min(4, cap - bits.length)); put(0, (8 - bits.length % 8) % 8);
    for (let p = 0xec; bits.length < cap; p ^= 0xec ^ 0x11) put(p, 8);
    const data = []; for (let i = 0; i < bits.length; i += 8) { let b = 0; for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j]; data.push(b); }
    // error correction and interleaving
    const nb = ECC[level][1][v], el = ECC[level][0][v], raw = Math.floor(rawModules(v) / 8), nShort = nb - raw % nb, shortLen = Math.floor(raw / nb), div = rsDivisor(el), blocks = [];
    for (let i = 0, k = 0; i < nb; i++) {
      const d = data.slice(k, k + shortLen - el + (i < nShort ? 0 : 1)); k += d.length;
      const ecc = rsRemainder(d, div); if (i < nShort) d.push(0); blocks.push(d.concat(ecc));
    }
    const cw = [];
    for (let i = 0; i < blocks[0].length; i++) blocks.forEach((b, j) => { if (i !== shortLen - el || j >= nShort) cw.push(b[i]); });
    // matrix
    const size = v * 4 + 17, mod = [], fn = [];
    for (let y = 0; y < size; y++) { mod.push(new Array(size).fill(false)); fn.push(new Array(size).fill(false)); }
    const setF = (x, y, d) => { mod[y][x] = d; fn[y][x] = true; };
    for (let i = 0; i < size; i++) { setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }
    const finder = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy; if (x >= 0 && x < size && y >= 0 && y < size) setF(x, y, d !== 2 && d !== 4); } };
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    const al = alignPositions(v), n = al.length;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setF(al[i] + dx, al[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
    const drawFormat = (mask) => {
      const d = (FORMAT_BITS[level] << 3) | mask; let r = d;
      for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const b = ((d << 10) | r) ^ 0x5412, bit = (i) => ((b >>> i) & 1) !== 0;
      for (let i = 0; i <= 5; i++) setF(8, i, bit(i));
      setF(8, 7, bit(6)); setF(8, 8, bit(7)); setF(7, 8, bit(8));
      for (let i = 9; i < 15; i++) setF(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) setF(size - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) setF(8, size - 15 + i, bit(i));
      setF(8, size - 8, true);
    };
    drawFormat(0);
    if (v >= 7) {
      let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
      const b = (v << 12) | r;
      for (let i = 0; i < 18; i++) { const d = ((b >>> i) & 1) !== 0, a = size - 11 + i % 3, c = Math.floor(i / 3); setF(a, c, d); setF(c, a, d); }
    }
    for (let i = 0, right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
        const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
        if (!fn[y][x] && i < cw.length * 8) { mod[y][x] = ((cw[i >>> 3] >>> (7 - (i & 7))) & 1) !== 0; i++; }
      }
    }
    const MASKS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0, (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];
    const applyMask = (m) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && MASKS[m](x, y)) mod[y][x] = !mod[y][x]; };
    const penalty = () => {
      let p = 0, dark = 0;
      const line = (get) => {
        for (let a = 0; a < size; a++) {
          let run = 1, s = '';
          for (let b = 0; b < size; b++) {
            const c = get(a, b); s += c ? '1' : '0';
            if (b > 0) { if (c === get(a, b - 1)) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; }
          }
          s = '0000' + s + '0000';
          for (let k = s.indexOf('1011101'); k !== -1; k = s.indexOf('1011101', k + 1)) { if (s.substr(k - 4, 4) === '0000' || s.substr(k + 7, 4) === '0000') p += 40; }
        }
      };
      line((a, b) => mod[a][b]); line((a, b) => mod[b][a]);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        if (mod[y][x]) dark++;
        if (x < size - 1 && y < size - 1) { const c = mod[y][x]; if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) p += 3; }
      }
      const total = size * size;
      return p + (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
    };
    let best = 0, bestP = Infinity;
    for (let m = 0; m < 8; m++) { applyMask(m); drawFormat(m); const pp = penalty(); if (pp < bestP) { bestP = pp; best = m; } applyMask(m); }
    applyMask(best); drawFormat(best);
    return { size, version: v, level, mask: best, get: (x, y) => x >= 0 && y >= 0 && x < size && y < size && mod[y][x] };
  }

  function qrSvg(q, o) {
    o = o || {}; const qz = o.quiet == null ? 4 : o.quiet, n = q.size + qz * 2; let d = '';
    for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.get(x, y)) d += 'M' + (x + qz) + ',' + (y + qz) + 'h1v1h-1z';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n + ' ' + n + '" shape-rendering="crispEdges"><rect width="' + n + '" height="' + n + '" fill="' + (o.bg || '#ffffff') + '"/><path d="' + d + '" fill="' + (o.fg || '#000000') + '"/></svg>';
  }
  function qrCanvas(q, o) {
    o = o || {}; const qz = o.quiet == null ? 4 : o.quiet, n = q.size + qz * 2, s = Math.max(1, Math.floor((o.px || 1024) / n)), c = PW.createCanvas(n * s, n * s), g = PW.ctx2d(c);
    g.fillStyle = o.bg || '#ffffff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = o.fg || '#000000';
    for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.get(x, y)) g.fillRect((x + qz) * s, (y + qz) * s, s, s);
    return c;
  }

  /* ---------------- Barcodes ---------------- */
  const C128 = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ');
  function code128(text) {
    text = String(text);
    if (!text) throw new Error('Type something to encode.');
    for (const ch of text) { const c = ch.charCodeAt(0); if (c < 32 || c > 126) throw new Error('Code 128 here takes plain letters, digits and symbols (no accents or emoji).'); }
    const codes = [];
    let i = 0, set = '';
    const digitsAt = (k) => { let n = 0; while (k + n < text.length && /\d/.test(text[k + n])) n++; return n; };
    while (i < text.length) {
      const run = digitsAt(i);
      const useC = run >= 4 && (i === 0 || i + run === text.length ? true : run >= 6);
      if (useC) {
        const pairs = Math.floor(run / 2);
        if (set !== 'C') { codes.push(set ? 99 : 105); set = 'C'; }
        for (let p = 0; p < pairs; p++, i += 2) codes.push(+text.substr(i, 2));
      }
      if (i < text.length && !(useC && digitsAt(i) >= 2)) {
        if (set !== 'B') { codes.push(set ? 100 : 104); set = 'B'; }
        codes.push(text.charCodeAt(i) - 32); i++;
      }
    }
    let sum = codes[0];
    for (let k = 1; k < codes.length; k++) sum += codes[k] * k;
    codes.push(sum % 103, 106);
    return { bars: codes.map((c) => C128[c]).join('').split('').map(Number), text, quiet: 10 };
  }
  const EAN_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  const EAN_PAR = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  const eanCheck = (d12) => { let s = 0; for (let i = 0; i < 12; i++) s += +d12[i] * (i % 2 ? 3 : 1); return (10 - s % 10) % 10; };
  function ean13(input) {
    let d = String(input).replace(/\s|-/g, '');
    if (!/^\d{12,13}$/.test(d)) throw new Error('EAN-13 needs 12 digits (the 13th, the check digit, is worked out for you).');
    const c = eanCheck(d);
    if (d.length === 13 && +d[12] !== c) throw new Error('The last digit should be ' + c + ' for these first 12 digits. Check the number, or leave the last digit off.');
    d = d.slice(0, 12) + c;
    const R = (k) => EAN_L[k].replace(/./g, (b) => (b === '0' ? '1' : '0')), G = (k) => R(k).split('').reverse().join('');
    let m = '101';
    for (let i = 1; i <= 6; i++) m += EAN_PAR[+d[0]][i - 1] === 'L' ? EAN_L[+d[i]] : G(+d[i]);
    m += '01010';
    for (let i = 7; i <= 12; i++) m += R(+d[i]);
    m += '101';
    const bars = []; let run = 1;
    for (let i = 1; i <= m.length; i++) { if (i < m.length && m[i] === m[i - 1]) run++; else { bars.push(run); run = 1; } }
    return { bars, text: d, quiet: 11, guard: true };
  }
  function upca(input) {
    const d = String(input).replace(/\s|-/g, '');
    if (!/^\d{11,12}$/.test(d)) throw new Error('UPC-A needs 11 digits (the 12th, the check digit, is worked out for you).');
    const r = ean13('0' + d);
    return Object.assign(r, { text: r.text.slice(1) });
  }
  function barSvg(b, o) {
    o = o || {}; const mw = o.module || 2, hgt = o.height || 80, qz = b.quiet * mw, total = b.bars.reduce((a, x) => a + x, 0) * mw + qz * 2, fs = o.text === false ? 0 : Math.max(12, mw * 7), H = hgt + (fs ? fs + 6 : 0);
    let x = qz, rects = '';
    b.bars.forEach((w, i) => { if (i % 2 === 0) rects += '<rect x="' + x + '" y="0" width="' + w * mw + '" height="' + hgt + '"/>'; x += w * mw; });
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' ' + H + '" width="' + total + '" height="' + H + '"><rect width="' + total + '" height="' + H + '" fill="' + (o.bg || '#ffffff') + '"/><g fill="' + (o.fg || '#000000') + '">' + rects + '</g>' +
      (fs ? '<text x="' + total / 2 + '" y="' + (hgt + fs + 2) + '" font-family="monospace" font-size="' + fs + '" text-anchor="middle" fill="' + (o.fg || '#000000') + '">' + esc(b.text) + '</text>' : '') + '</svg>';
  }
  function barCanvas(b, o) {
    o = o || {}; const mw = o.module || 4, hgt = o.height || 200, qz = b.quiet * mw, W = b.bars.reduce((a, x) => a + x, 0) * mw + qz * 2, fs = o.text === false ? 0 : mw * 7, c = PW.createCanvas(W, hgt + (fs ? fs + 10 : 0)), g = PW.ctx2d(c);
    g.fillStyle = o.bg || '#ffffff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = o.fg || '#000000';
    let x = qz; b.bars.forEach((w, i) => { if (i % 2 === 0) g.fillRect(x, 0, w * mw, hgt); x += w * mw; });
    if (fs) { g.font = fs + 'px monospace'; g.textAlign = 'center'; g.fillText(b.text, W / 2, hgt + fs + 2); }
    return c;
  }

  /* ---------------- payloads ---------------- */
  const wifiEsc = (s) => String(s || '').replace(/([\\;,:"])/g, '\\$1');
  const vEsc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([;,])/g, '\\$1');
  const PAYLOADS = {
    link: { label: 'Link', fields: [['url', 'Web address', 'https://example.com']], make: (v) => v.url.trim() },
    text: { label: 'Text', fields: [['text', 'Text', 'Hello from PocketNimbus', 'area']], make: (v) => v.text },
    wifi: { label: 'Wi-Fi', fields: [['ssid', 'Network name', 'MyNetwork'], ['pass', 'Password', ''], ['sec', 'Security', 'WPA', 'select:WPA|WEP|nopass'], ['hidden', 'Hidden network', 'no', 'select:no|yes']],
      make: (v) => 'WIFI:T:' + v.sec + ';S:' + wifiEsc(v.ssid) + ';' + (v.sec !== 'nopass' ? 'P:' + wifiEsc(v.pass) + ';' : '') + (v.hidden === 'yes' ? 'H:true;' : '') + ';' },
    email: { label: 'Email', fields: [['to', 'To', 'hello@example.com'], ['subject', 'Subject', ''], ['body', 'Message', '', 'area']],
      make: (v) => { const q = []; if (v.subject) q.push('subject=' + encodeURIComponent(v.subject)); if (v.body) q.push('body=' + encodeURIComponent(v.body)); return 'mailto:' + v.to.trim() + (q.length ? '?' + q.join('&') : ''); } },
    phone: { label: 'Phone', fields: [['tel', 'Phone number', '+1 416 555 0123']], make: (v) => 'tel:' + v.tel.replace(/[^\d+]/g, '') },
    sms: { label: 'Text message', fields: [['tel', 'Phone number', '+1 416 555 0123'], ['msg', 'Message', '', 'area']], make: (v) => 'SMSTO:' + v.tel.replace(/[^\d+]/g, '') + ':' + v.msg },
    vcard: { label: 'Contact', fields: [['first', 'First name', 'Alex'], ['last', 'Last name', 'Morgan'], ['org', 'Company', ''], ['title', 'Job title', ''], ['tel', 'Phone', '+1 416 555 0123'], ['email', 'Email', 'alex@example.com'], ['url', 'Website', ''], ['street', 'Street', ''], ['city', 'City', ''], ['region', 'Province or state', ''], ['zip', 'Postal code', ''], ['country', 'Country', ''], ['note', 'Note', '', 'area']],
      make: (v) => {
        const L = ['BEGIN:VCARD', 'VERSION:3.0', 'N:' + vEsc(v.last) + ';' + vEsc(v.first) + ';;;', 'FN:' + vEsc([v.first, v.last].filter(Boolean).join(' ') || v.org)];
        if (v.org) L.push('ORG:' + vEsc(v.org)); if (v.title) L.push('TITLE:' + vEsc(v.title));
        if (v.tel) L.push('TEL;TYPE=CELL:' + v.tel.trim()); if (v.email) L.push('EMAIL:' + v.email.trim()); if (v.url) L.push('URL:' + v.url.trim());
        if (v.street || v.city || v.region || v.zip || v.country) L.push('ADR;TYPE=WORK:;;' + [v.street, v.city, v.region, v.zip, v.country].map(vEsc).join(';'));
        if (v.note) L.push('NOTE:' + vEsc(v.note));
        L.push('END:VCARD'); return L.join('\r\n');
      } },
  };

  const store = { get(k, d) { try { const x = localStorage.getItem('pw:code:' + k); return x == null ? d : JSON.parse(x); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('pw:code:' + k, JSON.stringify(v)); } catch (e) { /* ignore */ } } };
  const fieldEl = ([k, l, , kind], v, on) => {
    let el;
    if (kind && kind.startsWith('select:')) { el = h('select', { class: 'input', id: 'cd-' + k }, ...kind.slice(7).split('|').map((o) => h('option', { value: o }, o))); el.value = v[k]; el.addEventListener('change', () => { v[k] = el.value; on(); }); }
    else { el = h(kind === 'area' ? 'textarea' : 'input', { class: 'input', id: 'cd-' + k, autocapitalize: 'off', spellcheck: 'false' }); el.value = v[k]; el.addEventListener('input', () => { v[k] = el.value; on(); }); }
    return h('div', { class: 'bz-f', style: kind === 'area' ? 'grid-column:1/-1' : '' }, h('label', { for: 'cd-' + k }, l), el);
  };
  const colorEl = (label, val, set) => { const el = h('input', { type: 'color', value: val, 'aria-label': label, style: 'width:100%;height:42px;border:1px solid var(--line);border-radius:10px;background:#fff' }); el.addEventListener('input', () => set(el.value)); return h('div', { class: 'bz-f' }, h('label', null, label), el); };

  /* QR Generator and vCard QR share one screen; vCard starts (and stays) on the contact form. */
  function mountQr(root, onlyVcard) {
    const key = onlyVcard ? 'vcard' : 'qr';
    const st = Object.assign({ type: onlyVcard ? 'vcard' : 'link', level: 'M', fg: '#000000', bg: '#ffffff', size: 1024 }, store.get(key, {}));
    const vals = {};
    Object.keys(PAYLOADS).forEach((t) => { vals[t] = {}; PAYLOADS[t].fields.forEach((f) => { vals[t][f[0]] = f[2]; }); Object.assign(vals[t], (store.get(key + ':v', {}))[t] || {}); });
    let form, view, info, last = null;
    const render = () => {
      store.set(key, st); const keep = {}; Object.keys(vals).forEach((t) => { keep[t] = Object.assign({}, vals[t]); if (keep[t].pass) delete keep[t].pass; }); store.set(key + ':v', keep);
      PW.clear(view);
      try {
        const payload = PAYLOADS[st.type].make(vals[st.type]);
        if (!payload) throw new Error('Fill in the form to make a code.');
        last = { q: qr(payload, st.level), payload };
        const img = h('div', { style: 'max-width:320px;margin:0 auto' }); img.innerHTML = qrSvg(last.q, st);
        view.appendChild(img);
        const low = contrast(st.fg, st.bg) < 3;
        info.textContent = 'Size ' + last.q.size + ' × ' + last.q.size + ' squares, ' + new TextEncoder().encode(payload).length + ' bytes, error correction ' + st.level + '.' + (low ? ' The colours are close together, so some phones may not read it.' : '') + (luma(st.fg) > luma(st.bg) ? ' Light-on-dark codes do not scan on every phone.' : '');
      } catch (e) { last = null; view.appendChild(h('p', { class: 'bz-note' }, e.message)); info.textContent = ''; }
    };
    const build = () => {
      PW.clear(form);
      const kinds = onlyVcard ? null : h('div', { class: 'bz-f' }, h('label', { for: 'cd-type' }, 'What the code holds'), (() => { const s = h('select', { class: 'input', id: 'cd-type' }, ...Object.keys(PAYLOADS).map((t) => h('option', { value: t }, PAYLOADS[t].label))); s.value = st.type; s.addEventListener('change', () => { st.type = s.value; build(); render(); }); return s; })());
      form.appendChild(h('div', { class: 'bz-grid' }, kinds, ...PAYLOADS[st.type].fields.map((f) => fieldEl(f, vals[st.type], render))));
    };
    const api = {
      png: async () => { if (!last) return null; const b = await PW.encode(qrCanvas(last.q, { fg: st.fg, bg: st.bg, px: st.size }), 'png'); return b; },
      svg: () => (last ? qrSvg(last.q, st) : null), last: () => last, st, vals, render, build,
    };
    PW.shell(root, { start: true, stage: false, mode: 'file', onReady(s) {
      form = h('div'); view = h('div', { style: 'padding:14px;background:#fff;border:1px solid var(--line);border-radius:12px;margin-top:14px' }); info = h('p', { class: 'bz-note' });
      s.main.appendChild(h('div', { class: 'out-card' }, form, view, info));
      const lv = h('select', { class: 'input', id: 'cd-level' }, ...[['L', 'L, most room (7%)'], ['M', 'M, standard (15%)'], ['Q', 'Q, sturdier (25%)'], ['H', 'H, sturdiest (30%)']].map(([v, l]) => h('option', { value: v }, l)));
      lv.value = st.level; lv.addEventListener('change', () => { st.level = lv.value; render(); });
      const sz = h('select', { class: 'input', id: 'cd-size' }, ...[512, 1024, 2048].map((n) => h('option', { value: String(n) }, n + ' px')));
      sz.value = String(st.size); sz.addEventListener('change', () => { st.size = +sz.value; });
      const name = () => (onlyVcard ? 'contact' : st.type) + '-qr';
      const dl = h('button', { type: 'button', class: 'btn btn-primary btn-block btn-download' }, PW.icon('download', 18), h('span', null, 'Download PNG'));
      dl.addEventListener('click', async () => { const b = await api.png(); if (b) PW.download(b, name() + '.png'); });
      const dls = h('button', { type: 'button', class: 'btn btn-soft btn-block', style: 'margin-top:8px' }, PW.icon('download', 16), 'Download SVG (for print)');
      dls.addEventListener('click', () => { const t = api.svg(); if (t) PW.download(new Blob([t], { type: 'image/svg+xml' }), name() + '.svg'); });
      const extra = onlyVcard ? [] : [h('p', { class: 'bz-note' }, 'Wi-Fi passwords are not saved on this device. Test the code with your phone camera before you print it.')];
      s.panelBody.appendChild(h('div', { style: 'display:grid;gap:10px' }, h('div', { class: 'bz-f' }, h('label', { for: 'cd-level' }, 'Error correction'), lv), h('div', { class: 'bz-grid' }, colorEl('Code colour', st.fg, (c) => { st.fg = c; render(); }), colorEl('Background', st.bg, (c) => { st.bg = c; render(); })), h('div', { class: 'bz-f' }, h('label', { for: 'cd-size' }, 'PNG size'), sz), dl, dls, ...extra,
        onlyVcard ? h('p', { class: 'bz-note' }, 'Phones open the code as a new contact, ready to save. Fewer fields make a smaller, easier code.') : null));
      build(); render();
    } });
    return api;
  }
  const luma = (hex) => { const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const contrast = (a, b) => { const x = luma(a), y = luma(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

  const FORMATS = { code128: ['Code 128 (letters and numbers)', code128, 'PN-000123'], ean13: ['EAN-13 (shop products)', ean13, '590123412345'], upca: ['UPC-A (shop products, North America)', upca, '03600029145'] };
  function mountBarcode(root) {
    const st = Object.assign({ fmt: 'code128', text: FORMATS.code128[2], height: 80, showText: true, fg: '#000000', bg: '#ffffff' }, store.get('bar', {}));
    let view, info, input, last = null;
    const render = () => {
      store.set('bar', st); PW.clear(view);
      try { last = FORMATS[st.fmt][1](st.text); const d = h('div', { style: 'overflow-x:auto;text-align:center' }); d.innerHTML = barSvg(last, { height: st.height, text: st.showText, fg: st.fg, bg: st.bg }); const svg = d.firstChild; svg.removeAttribute('width'); svg.removeAttribute('height'); svg.style.maxWidth = '100%'; svg.style.height = 'auto'; view.appendChild(d); info.textContent = st.fmt === 'code128' ? '' : 'Encoded with check digit: ' + last.text + '. Product barcodes for real shops need numbers issued to you by GS1.'; }
      catch (e) { last = null; view.appendChild(h('p', { class: 'bz-note' }, e.message)); info.textContent = ''; }
    };
    const api = { set(k, v) { st[k] = v; render(); }, last: () => last, png: async () => (last ? PW.encode(barCanvas(last, { height: st.height * 2.5, text: st.showText, fg: st.fg, bg: st.bg }), 'png') : null), svg: () => (last ? barSvg(last, { height: st.height, text: st.showText, fg: st.fg, bg: st.bg }) : null) };
    PW.shell(root, { start: true, stage: false, mode: 'file', onReady(s) {
      const fmt = h('select', { class: 'input', id: 'cd-fmt' }, ...Object.keys(FORMATS).map((k) => h('option', { value: k }, FORMATS[k][0])));
      fmt.value = st.fmt; fmt.addEventListener('change', () => { st.fmt = fmt.value; st.text = FORMATS[st.fmt][2]; input.value = st.text; render(); });
      input = h('input', { class: 'input', id: 'cd-text', value: st.text, autocapitalize: 'off', spellcheck: 'false', inputmode: st.fmt === 'code128' ? 'text' : 'numeric' });
      input.addEventListener('input', () => { st.text = input.value; render(); });
      view = h('div', { style: 'padding:14px;background:#fff;border:1px solid var(--line);border-radius:12px;margin-top:14px' }); info = h('p', { class: 'bz-note' });
      s.main.appendChild(h('div', { class: 'out-card' }, h('div', { class: 'bz-grid' }, h('div', { class: 'bz-f' }, h('label', { for: 'cd-fmt' }, 'Type'), fmt), h('div', { class: 'bz-f' }, h('label', { for: 'cd-text' }, 'Value'), input)), view, info));
      const hs = h('input', { type: 'range', min: '30', max: '200', value: String(st.height), id: 'cd-h', style: 'width:100%' }); hs.addEventListener('input', () => { st.height = +hs.value; render(); });
      const tx = h('input', { type: 'checkbox', id: 'cd-tx' }); tx.checked = st.showText; tx.addEventListener('change', () => { st.showText = tx.checked; render(); });
      const dl = h('button', { type: 'button', class: 'btn btn-primary btn-block btn-download' }, PW.icon('download', 18), h('span', null, 'Download SVG'));
      dl.addEventListener('click', () => { const t = api.svg(); if (t) PW.download(new Blob([t], { type: 'image/svg+xml' }), 'barcode-' + (last.text.replace(/[^\w-]+/g, '') || 'code') + '.svg'); });
      const dp = h('button', { type: 'button', class: 'btn btn-soft btn-block', style: 'margin-top:8px' }, PW.icon('download', 16), 'Download PNG');
      dp.addEventListener('click', async () => { const b = await api.png(); if (b) PW.download(b, 'barcode-' + (last.text.replace(/[^\w-]+/g, '') || 'code') + '.png'); });
      s.panelBody.appendChild(h('div', { style: 'display:grid;gap:10px' }, h('div', { class: 'bz-f' }, h('label', { for: 'cd-h' }, 'Bar height'), hs), h('label', { style: 'display:flex;gap:8px;align-items:center' }, tx, 'Show the value under the bars'), h('div', { class: 'bz-grid' }, colorEl('Bars', st.fg, (c) => { st.fg = c; render(); }), colorEl('Background', st.bg, (c) => { st.bg = c; render(); })), dl, dp, h('p', { class: 'bz-note' }, 'SVG stays sharp at any size, which is best for labels and print. Dark bars on a light background scan best.')));
      render();
    } });
    return api;
  }

  PW.codeKit = { qr, qrSvg, qrCanvas, code128, ean13, upca, barSvg, barCanvas, PAYLOADS, qrTool: mountQr, barcodeTool: mountBarcode, C128 };
})(window.PW);
