/* Developer core: pure logic for the Developer tools (encoders, regex, SQL/XML/HTML formatting, HTTP helpers,
 * URL and query tools, user agents, git and SemVer, IP and subnet maths, chmod and cron).
 * Nothing here talks to the network. Works in the browser and in Node (for tests). */
(function (PW) {
  'use strict';
  const C = (PW.devCore = {});
  const te = (s) => new TextEncoder().encode(String(s));
  const td = (b) => new TextDecoder('utf-8', { fatal: false }).decode(b instanceof Uint8Array ? b : new Uint8Array(b));
  C.utf8 = te; C.fromUtf8 = td;

  /* ================= encoders ================= */
  C.urlEncode = (s, mode) => mode === 'uri' ? encodeURI(s) : mode === 'form' ? encodeURIComponent(s).replace(/%20/g, '+').replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()) : mode === 'all' ? Array.from(te(s), (b) => '%' + b.toString(16).toUpperCase().padStart(2, '0')).join('') : encodeURIComponent(s);
  C.urlDecode = (s, plus) => {
    s = plus ? String(s).replace(/\+/g, ' ') : String(s);
    // Decode run by run so one bad % sequence does not spoil the rest.
    return s.replace(/(%[0-9a-f]{2})+/gi, (m) => { try { return decodeURIComponent(m); } catch (e) { return m; } });
  };
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ', copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', bull: '•', middot: '·', deg: '°', plusmn: '±', times: '×', divide: '÷', euro: '€', pound: '£', yen: '¥', cent: '¢', sect: '§', para: '¶', frac12: '½', frac14: '¼', frac34: '¾', sup2: '²', sup3: '³', micro: 'µ', larr: '←', rarr: '→', uarr: '↑', darr: '↓', harr: '↔', hearts: '♥', check: '✓', iexcl: '¡', iquest: '¿', shy: '­', zwj: '‍', zwnj: '‌', ensp: ' ', emsp: ' ', thinsp: ' ', le: '≤', ge: '≥', ne: '≠', infin: '∞', alpha: 'α', beta: 'β', pi: 'π', sigma: 'σ', omega: 'ω', Omega: 'Ω', delta: 'δ', Delta: 'Δ', mu: 'μ', lambda: 'λ', theta: 'θ', eacute: 'é', egrave: 'è', ecirc: 'ê', aacute: 'á', agrave: 'à', acirc: 'â', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', ccedil: 'ç', ntilde: 'ñ', oacute: 'ó', iacute: 'í', uacute: 'ú', aring: 'å', oslash: 'ø', aelig: 'æ' };
  const ENT_REV = {}; for (const k in ENT) if (!ENT_REV[ENT[k]]) ENT_REV[ENT[k]] = k;
  C.htmlEncode = (s, mode) => {
    s = String(s);
    const basic = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' };
    if (mode === 'all') return Array.from(s, (c) => '&#' + c.codePointAt(0) + ';').join('');
    return Array.from(s, (c) => {
      if (basic[c]) return basic[c];
      const cp = c.codePointAt(0);
      if (cp < 128 || mode === 'basic') return c;
      if (mode === 'named' && ENT_REV[c]) return '&' + ENT_REV[c] + ';';
      return '&#x' + cp.toString(16).toUpperCase() + ';';
    }).join('');
  };
  C.htmlDecode = (s) => String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);?/gi, (m, e) => {
    if (e[0] === '#') { const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return cp > 0 && cp <= 0x10FFFF ? String.fromCodePoint(cp) : m; }
    if (Object.prototype.hasOwnProperty.call(ENT, e) && (m.endsWith(';') || /^(amp|lt|gt|quot|nbsp|copy|reg)$/.test(e))) return ENT[e];
    if (typeof document !== 'undefined') { const t = document.createElement('textarea'); t.innerHTML = m; return t.value; }
    return m;
  });
  const bytesOut = (s, base, pad, sep, prefix) => Array.from(te(s), (b) => (prefix || '') + b.toString(base).toUpperCase().padStart(pad, '0')).join(sep);
  const bytesIn = (s, base, re) => {
    const parts = String(s).replace(/0x|\\x|0b|0o/gi, ' ').split(/[\s,;:]+/).filter(Boolean);
    const w = base === 16 ? 2 : base === 2 ? 8 : 3;
    const toks = parts.flatMap((x) => x.length > w && x.length % w === 0 ? x.match(new RegExp('.{' + w + '}', 'g')) : [x]);
    const out = [];
    for (const t of toks) { if (!re.test(t)) throw new Error('“' + t.slice(0, 20) + '” is not a valid byte here.'); const v = parseInt(t, base); if (v > 255) throw new Error('“' + t + '” is bigger than one byte (255).'); out.push(v); }
    return td(new Uint8Array(out));
  };
  C.hexEncode = (s, sep, prefix) => bytesOut(s, 16, 2, sep == null ? ' ' : sep, prefix);
  C.hexDecode = (s) => bytesIn(s, 16, /^[0-9a-f]{1,2}$/i);
  C.binEncode = (s, sep) => bytesOut(s, 2, 8, sep == null ? ' ' : sep);
  C.binDecode = (s) => bytesIn(s, 2, /^[01]{1,8}$/);
  C.octEncode = (s, sep) => bytesOut(s, 8, 3, sep == null ? ' ' : sep);
  C.octDecode = (s) => bytesIn(s, 8, /^[0-7]{1,3}$/);
  C.asciiEncode = (s, sep) => Array.from(String(s), (c) => c.codePointAt(0)).join(sep == null ? ' ' : sep);
  C.asciiDecode = (s) => String(s).split(/[\s,;]+/).filter(Boolean).map((t) => { const v = /^0x/i.test(t) ? parseInt(t, 16) : Number(t); if (!Number.isInteger(v) || v < 0 || v > 0x10FFFF) throw new Error('“' + t + '” is not a character code.'); return String.fromCodePoint(v); }).join('');
  C.unicodeEncode = (s, style, all) => Array.from(String(s), (c) => {
    const cp = c.codePointAt(0);
    if (!all && cp >= 32 && cp < 127) return c;
    const hx = (n, w) => n.toString(16).toUpperCase().padStart(w, '0');
    switch (style) {
      case 'es6': return '\\u{' + hx(cp, 1) + '}';
      case 'uplus': return 'U+' + hx(cp, 4) + ' ';
      case 'html': return '&#x' + hx(cp, 1) + ';';
      case 'css': return '\\' + hx(cp, 1) + ' ';
      case 'python': return cp > 0xFFFF ? '\\U' + hx(cp, 8) : '\\u' + hx(cp, 4);
      default: return c.length === 2 ? '\\u' + hx(c.charCodeAt(0), 4) + '\\u' + hx(c.charCodeAt(1), 4) : '\\u' + hx(cp, 4);
    }
  }).join('').replace(/ $/, '');
  C.unicodeDecode = (s) => String(s)
    .replace(/\\u\{([0-9a-f]{1,6})\}|\\U([0-9a-f]{8})|\\u([0-9a-f]{4})|U\+([0-9a-f]{4,6}) ?|&#x([0-9a-f]+);|&#(\d+);|\\x([0-9a-f]{2})/gi, (m, a, b, c, d, e, f, g) => {
      const cp = parseInt(a || b || c || d || e || g, 16) || (f ? parseInt(f, 10) : NaN);
      return cp >= 0 && cp <= 0x10FFFF ? String.fromCharCode.apply(null, cp > 0xFFFF && !c ? [0xD800 + ((cp - 0x10000) >> 10), 0xDC00 + ((cp - 0x10000) & 0x3FF)] : [cp]) : m;
    });
  C.codePoints = (s) => Array.from(String(s), (c) => { const cp = c.codePointAt(0); return { ch: c, cp, hex: 'U+' + cp.toString(16).toUpperCase().padStart(4, '0'), utf8: bytesOut(c, 16, 2, ' '), utf16: Array.from({ length: c.length }, (_, i) => c.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')).join(' ') }; });
  C.parseCodePoints = (s) => String(s).split(/[\s,;]+/).filter(Boolean).map((t) => {
    const m = t.match(/^(?:U\+|0x|\\u\{?|&#x)?([0-9a-f]+)\}?;?$/i); let v;
    if (/^\d+$/.test(t)) v = parseInt(t, 10); else if (m && /^(U\+|0x|\\u|&#x)/i.test(t)) v = parseInt(m[1], 16); else throw new Error('“' + t + '” is not a code point. Use 65, U+0041 or 0x41.');
    if (v > 0x10FFFF) throw new Error(t + ' is past the last code point (U+10FFFF).');
    return String.fromCodePoint(v);
  }).join('');
  const B32 = { rfc: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', hex: '0123456789ABCDEFGHIJKLMNOPQRSTUV', crockford: '0123456789ABCDEFGHJKMNPQRSTVWXYZ' };
  C.base32Encode = (input, v, pad) => {
    const A = B32[v || 'rfc'], b = input instanceof Uint8Array ? input : te(input);
    let out = '', bits = 0, val = 0;
    for (const x of b) { val = (val << 8) | x; bits += 8; while (bits >= 5) { out += A[(val >>> (bits - 5)) & 31]; bits -= 5; } }
    if (bits) out += A[(val << (5 - bits)) & 31];
    if (pad !== false && v !== 'crockford') while (out.length % 8) out += '=';
    return out;
  };
  C.base32Decode = (s, v, asBytes) => {
    const A = B32[v || 'rfc'];
    let t = String(s).toUpperCase().replace(/[\s=-]/g, '');
    if (v === 'crockford') t = t.replace(/O/g, '0').replace(/[IL]/g, '1');
    let bits = 0, val = 0; const out = [];
    for (const c of t) { const i = A.indexOf(c); if (i < 0) throw new Error('“' + c + '” is not a Base32 letter.'); val = (val << 5) | i; bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
    const u = new Uint8Array(out); return asBytes ? u : td(u);
  };
  C.rot = (s, n, mode) => String(s).replace(mode === 'rot47' ? /[!-~]/g : /[a-z]/gi, (c) => {
    const x = c.charCodeAt(0);
    if (mode === 'rot47') return String.fromCharCode(33 + ((x - 33 + 47) % 94));
    const base = x < 97 ? 65 : 97; return String.fromCharCode(base + (((x - base + n) % 26) + 26) % 26);
  });
  const MORSE = { A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..', 0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.', '.': '.-.-.-', ',': '--..--', '?': '..--..', '\'': '.----.', '!': '-.-.--', '/': '-..-.', '(': '-.--.', ')': '-.--.-', '&': '.-...', ':': '---...', ';': '-.-.-.', '=': '-...-', '+': '.-.-.', '-': '-....-', '_': '..--.-', '"': '.-..-.', '$': '...-..-', '@': '.--.-.' };
  const MORSE_REV = {}; for (const k in MORSE) MORSE_REV[MORSE[k]] = k;
  C.MORSE = MORSE;
  C.morseEncode = (s) => { const skipped = new Set(); const r = String(s).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim().split(/\s+/).map((w) => Array.from(w).map((c) => MORSE[c] || (skipped.add(c), '')).filter(Boolean).join(' ')).filter(Boolean).join(' / '); return { text: r, skipped: [...skipped] }; };
  C.morseDecode = (s) => String(s).replace(/[•·∙]/g, '.').replace(/[−–—_]/g, '-').trim().split(/\s*(?:\/|\|| {3,}|\n)\s*/).map((w) => w.split(/\s+/).filter(Boolean).map((c) => MORSE_REV[c] || '�').join('')).join(' ');

  /* ================= regex ================= */
  C.makeRegex = (pattern, flags) => {
    let p = String(pattern), f = flags || '';
    const lit = p.match(/^\/([\s\S]*)\/([dgimsuyv]*)$/);
    if (lit) { p = lit[1]; f = lit[2] || f; }
    f = Array.from(new Set(f.replace(/[^dgimsuyv]/g, ''))).join('');
    return new RegExp(p, f);
  };
  C.matchAll = (re, text, limit) => {
    limit = limit || 5000;
    const g = re.global ? re : new RegExp(re.source, re.flags + 'g');
    const out = []; let m; g.lastIndex = 0;
    while ((m = g.exec(text)) && out.length < limit) {
      out.push({ index: m.index, end: m.index + m[0].length, text: m[0], groups: m.slice(1), named: m.groups ? Object.assign({}, m.groups) : null });
      if (m[0] === '') g.lastIndex += (re.unicode || re.unicodeSets) && text.codePointAt(m.index) > 0xFFFF ? 2 : 1;
      if (!re.global) break;
    }
    return out;
  };
  C.regexEscape = (s, flavor) => flavor === 'posix' ? String(s).replace(/[.[\]\\*^$]/g, '\\$&') : flavor === 'class' ? String(s).replace(/[\]\\^-]/g, '\\$&') : String(s).replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');
  C.REGEX_LIBRARY = [
    ['Email address', '[\\w.%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}', 'g', 'Write to sam@example.com or info@shop.co.uk.', 'Good for finding addresses. No pattern can fully check one.'],
    ['Web address (URL)', 'https?:\\/\\/[^\\s<>"\']+', 'g', 'See https://example.com/docs?x=1 and http://test.org.', 'Starts with http:// or https://.'],
    ['Domain name', '\\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,}\\b', 'gi', 'example.com, mail.example.co.uk, localhost', ''],
    ['IPv4 address', '\\b(?:(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\b', 'g', 'Server 192.168.1.10, gateway 10.0.0.1, bad 300.1.1.1', 'Each part is 0 to 255.'],
    ['IPv6 address (simple)', '\\b(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}\\b|\\b(?:[0-9a-f]{1,4}:){1,7}:(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){0,6})?', 'gi', '2001:db8::1 and fe80:0:0:0:0:0:0:1', 'Covers the full and :: short forms.'],
    ['Phone number (North America)', '(?:\\+?1[ .-]?)?\\(?\\d{3}\\)?[ .-]?\\d{3}[ .-]?\\d{4}\\b', 'g', 'Call (416) 555-0199 or +1 647.555.0123.', ''],
    ['International phone (E.164)', '\\+[1-9]\\d{7,14}\\b', 'g', '+14165550199 and +442071234567', 'A + then 8 to 15 digits, no spaces.'],
    ['Date (YYYY-MM-DD)', '\\b\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])\\b', 'g', 'Due 2026-12-19, sent 2026-02-31.', 'Checks the shape, not the calendar (Feb 31 passes).'],
    ['Date (DD/MM/YYYY)', '\\b(?:0?[1-9]|[12]\\d|3[01])\\/(?:0?[1-9]|1[0-2])\\/\\d{4}\\b', 'g', 'On 19/12/2026 and 1/2/2027', ''],
    ['Time (24-hour)', '\\b(?:[01]?\\d|2[0-3]):[0-5]\\d(?::[0-5]\\d)?\\b', 'g', 'Meet at 09:30, leave at 17:45:10.', ''],
    ['Time (12-hour)', '\\b(?:1[0-2]|0?[1-9]):[0-5]\\d ?[AaPp][Mm]\\b', 'g', 'Starts 9:30 am, ends 12:15PM.', ''],
    ['Hex colour', '#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\\b', 'gi', 'color: #ff6600; background: #FFF; border: #12345680', ''],
    ['UUID', '\\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\b', 'gi', 'id 3f2b6c1e-8d4a-4b7e-9c2d-1a2b3c4d5e6f', 'Versions 1 to 8.'],
    ['Canadian postal code', '\\b[ABCEGHJ-NPRSTVXY]\\d[ABCEGHJ-NPRSTV-Z] ?\\d[ABCEGHJ-NPRSTV-Z]\\d\\b', 'gi', 'M5V 3L9 and K1A0B1', ''],
    ['US ZIP code', '\\b\\d{5}(?:-\\d{4})?\\b', 'g', '90210 and 10001-1234', ''],
    ['UK postcode', '\\b[A-Z]{1,2}\\d[A-Z\\d]? ?\\d[A-Z]{2}\\b', 'gi', 'SW1A 1AA and M1 1AE', ''],
    ['Whole number', '-?\\b\\d+\\b', 'g', 'Take 3 of 12, not -4.', ''],
    ['Decimal number', '-?\\d+(?:\\.\\d+)?', 'g', 'Pi is 3.14159, temp -2.5', ''],
    ['Money ($)', '\\$\\s?\\d{1,3}(?:,\\d{3})*(?:\\.\\d{2})?', 'g', 'It costs $1,299.00 or $45', ''],
    ['Hashtag', '(?<![\\w#])#[\\p{L}\\p{N}_]+', 'gu', 'Loving #summer and #café_life', 'Needs the u flag.'],
    ['@mention', '(?<![\\w@])@[A-Za-z0-9_]{1,30}', 'g', 'Thanks @sam_k and @Example!', ''],
    ['Slug', '^[a-z0-9]+(?:-[a-z0-9]+)*$', 'gm', 'my-first-post\nNot A Slug\nhello-world-2', 'One per line (m flag).'],
    ['Strong password', '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^\\w\\s]).{12,}$', 'gm', 'Password1\nCorrect-Horse-9-battery', '12+ characters with lower, upper, digit and symbol.'],
    ['Username', '^[a-zA-Z][a-zA-Z0-9_.-]{2,19}$', 'gm', 'sam_k\n9lives\nok', 'Starts with a letter, 3 to 20 characters.'],
    ['HTML tag', '<\\/?[a-zA-Z][\\w:-]*(?:\\s[^<>]*)?\\/?>', 'g', '<p class="x">Hi <b>there</b></p><br/>', 'Finds tags. Use a parser to read HTML properly.'],
    ['Empty or blank line', '^\\s*$', 'gm', 'one\n\n   \ntwo', ''],
    ['Trailing spaces', '[ \\t]+$', 'gm', 'line with spaces   \nclean line', ''],
    ['Repeated word', '\\b(\\w+)\\s+\\1\\b', 'gi', 'This is is a test of the the pattern.', 'Uses a back-reference.'],
    ['SemVer version', '\\bv?(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(?:-([\\w.-]+))?(?:\\+([\\w.-]+))?\\b', 'g', 'Bumped v1.4.2 to 2.0.0-beta.1+build.5', ''],
    ['Credit card shape', '\\b(?:\\d[ -]?){13,19}\\b', 'g', '4111 1111 1111 1111', 'Shape only. Never paste a real card number anywhere.'],
    ['Quoted text', '"([^"\\\\]|\\\\.)*"|\'([^\'\\\\]|\\\\.)*\'', 'g', 'He said "hi \\"there\\"" and \'bye\'.', ''],
    ['MAC address', '\\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\\b', 'g', '00:1A:2B:3C:4D:5E and 00-1a-2b-3c-4d-5e', ''],
  ].map(([name, pattern, flags, sample, note]) => ({ name, pattern, flags, sample, note }));

  /* ================= SQL ================= */
  const SQL_KW = new Set(('select from where and or not in is null like ilike between exists as on join inner left right full outer cross natural using group by order having limit offset fetch first next rows only union all intersect except distinct insert into values update set delete merge returning with recursive case when then else end create table view index unique primary key foreign references drop alter add column constraint default check if replace truncate asc desc nulls last top over partition window grant revoke begin commit rollback transaction cast true false lateral filter within materialized temporary temp database schema procedure function trigger return returns declare do nothing conflict collate escape any some current_date current_timestamp interval').split(' '));
  const SQL_FN = new Set('count sum avg min max coalesce nullif upper lower length substring substr trim round floor ceil abs now date extract concat row_number rank dense_rank lag lead first_value last_value string_agg array_agg json_agg to_char to_date cast ifnull isnull greatest least'.split(' '));
  C.sqlTokens = (src) => {
    const s = String(src), out = []; let i = 0;
    const push = (t, v) => out.push({ t, v });
    while (i < s.length) {
      const c = s[i], rest = s.slice(i);
      let m;
      if (/\s/.test(c)) { m = rest.match(/^\s+/); push('ws', m[0]); }
      else if (rest.startsWith('--') || c === '#') { m = rest.match(/^(--|#)[^\n]*/); push('comment', m[0]); }
      else if (rest.startsWith('/*')) { const e = s.indexOf('*/', i + 2); const v = e < 0 ? rest : s.slice(i, e + 2); push('comment', v); i += v.length; continue; }
      else if (c === '\'' || c === '"' || c === '`') { let j = i + 1; while (j < s.length) { if (s[j] === c) { if (s[j + 1] === c) { j += 2; continue; } break; } if (s[j] === '\\' && c === '\'') j++; j++; } push(c === '\'' ? 'string' : 'ident', s.slice(i, j + 1)); i = j + 1; continue; }
      else if (c === '[') { const e = s.indexOf(']', i); const v = e < 0 ? rest : s.slice(i, e + 1); push('ident', v); i += v.length; continue; }
      else if ((m = rest.match(/^\$(\w*)\$[\s\S]*?\$\1\$/))) push('string', m[0]);
      else if ((m = rest.match(/^(?:\d+\.?\d*(?:e[+-]?\d+)?|\.\d+)/i))) push('num', m[0]);
      else if ((m = rest.match(/^[\p{L}_][\p{L}\p{N}_$]*/u))) push(SQL_KW.has(m[0].toLowerCase()) ? 'kw' : 'word', m[0]);
      else if ((m = rest.match(/^(?:[:@?$]\w+|\?)/))) push('param', m[0]);
      else if ((m = rest.match(/^(<>|<=|>=|!=|\|\||::|->>|->|=>|[-+*\/%=<>!~^&|])/))) push('op', m[0]);
      else push(c === '(' ? 'open' : c === ')' ? 'close' : c === ',' ? 'comma' : c === ';' ? 'semi' : c === '.' ? 'dot' : 'other', c);
      i += out[out.length - 1].v.length;
    }
    return out;
  };
  const CLAUSE = ['select', 'from', 'where', 'group by', 'order by', 'having', 'limit', 'offset', 'union', 'union all', 'intersect', 'except', 'insert into', 'values', 'update', 'set', 'delete from', 'returning', 'with', 'window', 'on conflict', 'fetch'];
  const JOINS = /^(?:(?:natural\s+)?(?:left|right|full|inner|cross)?\s*(?:outer\s+)?join)$/;
  C.sqlFormat = (src, o) => {
    o = Object.assign({ indent: '  ', upper: true, comma: 'end' }, o);
    const toks = C.sqlTokens(src).filter((t) => t.t !== 'ws');
    const ind = typeof o.indent === 'number' ? ' '.repeat(o.indent) : o.indent;
    let out = '', level = 0, line = '';
    const stack = []; // paren kinds
    let clause = '', inCase = 0;
    const nl = (extra) => { out += line.replace(/\s+$/, '') + '\n'; line = ind.repeat(Math.max(0, level + (extra || 0))); };
    const put = (v) => { if (line && !/[\s(.]$/.test(line) && !/^[,).]/.test(v) && !/::$/.test(line) && v !== '::') line += ' '; line += v; };
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i]; let v = t.v; const lv = v.toLowerCase();
      if (t.t === 'kw' || (t.t === 'word' && SQL_FN.has(lv) && toks[i + 1] && toks[i + 1].t === 'open')) v = o.upper ? v.toUpperCase() : v.toLowerCase();
      const next = toks[i + 1] ? toks[i + 1].v.toLowerCase() : '', next2 = toks[i + 2] ? toks[i + 2].v.toLowerCase() : '';
      if (t.t === 'comment') { if (line.trim()) put(v); else line += v; if (v.startsWith('--') || v.startsWith('#')) nl(1); continue; }
      if (t.t === 'kw') {
        let phrase = lv, take = 0;
        if ((lv === 'group' || lv === 'order' || lv === 'partition') && next === 'by') { phrase = lv + ' by'; take = 1; }
        else if (lv === 'union' && next === 'all') { phrase = 'union all'; take = 1; }
        else if (lv === 'insert' && next === 'into') { phrase = 'insert into'; take = 1; }
        else if (lv === 'delete' && next === 'from') { phrase = 'delete from'; take = 1; }
        else if (lv === 'on' && next === 'conflict') { phrase = 'on conflict'; take = 1; }
        else if (/^(left|right|full|inner|cross|natural)$/.test(lv)) { let j = i + 1; const parts = [lv]; while (toks[j] && /^(outer|join|left|right|full|inner)$/i.test(toks[j].v)) { parts.push(toks[j].v.toLowerCase()); if (/^join$/i.test(toks[j].v)) break; j++; } if (parts[parts.length - 1] === 'join') { phrase = parts.join(' '); take = j - i; } }
        const words = phrase.split(' ').length > 1 ? toks.slice(i, i + take + 1).map((x) => o.upper ? x.v.toUpperCase() : x.v.toLowerCase()).join(' ') : v;
        const inOver = stack.length && stack[stack.length - 1] === 'call';
        if (!inOver && (CLAUSE.includes(phrase) || JOINS.test(phrase) || phrase === 'join')) {
          if (phrase === 'set' && clause !== 'update') { put(words); i += take; continue; }
          if (line.trim()) nl();
          line = ind.repeat(level) + words; clause = phrase; i += take;
          if (/^(select|set|group by|order by|values|returning|with)$/.test(phrase) && !/^(distinct|all|recursive)$/.test(next)) nl(1);
          else if (phrase === 'select' || phrase === 'with') { i++; put(o.upper ? toks[i].v.toUpperCase() : toks[i].v.toLowerCase()); nl(1); }
          else if (/^(from|where|having|limit|offset|update|delete from|insert into|fetch|window|on conflict)$/.test(phrase) || JOINS.test(phrase) || phrase === 'join') { line += ' '; }
          else if (/^(union|union all|intersect|except)$/.test(phrase)) nl();
          continue;
        }
        if (!inOver && (lv === 'and' || lv === 'or') && /^(where|having|on|join)$/.test(clause === 'from' ? 'join' : clause) && !inCase && stack.filter((x) => x === 'call').length === 0) { nl(1); line += v + ' '; continue; }
        if (!inOver && lv === 'on' && (JOINS.test(clause) || clause === 'join' || clause === 'from')) { nl(1); line += v + ' '; clause = 'on'; continue; }
        if (lv === 'case') inCase++;
        if (lv === 'end' && inCase) inCase--;
        put(v); continue;
      }
      if (t.t === 'open') {
        const isSub = next === 'select' || next === 'with';
        const call = !isSub && i > 0 && (toks[i - 1].t === 'word' || toks[i - 1].t === 'ident' || (toks[i - 1].t === 'kw' && /^(in|values|exists|over|any|some|cast|filter|within|using|into|table|key|references|conflict)$/i.test(toks[i - 1].v) === false && false)) || (toks[i - 1] && /^(over|in|values|exists|cast|filter|any|some)$/i.test(toks[i - 1].v) && !isSub);
        if (call) { if (toks[i - 1] && (toks[i - 1].t === 'word' || toks[i - 1].t === 'ident')) line += '('; else put('('); stack.push('call'); continue; }
        put('('); stack.push(isSub ? 'sub' : 'group'); if (isSub) { level++; nl(); } continue;
      }
      if (t.t === 'close') { const k = stack.pop(); if (k === 'sub') { level = Math.max(0, level - 1); nl(); line += ')'; } else line += ')'; continue; }
      if (t.t === 'comma') {
        line += ',';
        const top = stack[stack.length - 1];
        if (!top && /^(select|group by|order by|set|returning|values|with)$/.test(clause)) nl(1);
        else if (top === 'group' && clause === 'insert into' ) line += ' ';
        else line += ' ';
        continue;
      }
      if (t.t === 'semi') { line += ';'; nl(); out += '\n'; line = ''; level = 0; clause = ''; stack.length = 0; continue; }
      if (t.t === 'dot') { line += '.'; continue; }
      if (i > 0 && toks[i - 1].t === 'dot') { line += v; continue; }
      put(v);
    }
    out += line;
    return out.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').replace(/\(\s+\)/g, '()').trim() + '\n';
  };
  C.sqlMinify = (src, keepComments) => {
    const toks = C.sqlTokens(src); let out = '';
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (t.t === 'comment') { if (keepComments && t.v.startsWith('/*')) out += t.v; continue; }
      if (t.t === 'ws') { const p = out[out.length - 1], n = (toks[i + 1] || {}).v || ''; if (p && n && /[\w$"`\]'@:?]/.test(p) && /^[\w$"`\['@:?]/.test(n)) out += ' '; continue; }
      out += t.v;
    }
    out = out.trim(); return C.utf8(out).length < C.utf8(String(src)).length ? out : String(src); // never bigger than the original
  };
  C.sqlLiteral = (v, o) => {
    o = o || {};
    if (v == null || (o.nullWord && /^null$/i.test(v)) || (o.emptyNull && v === '')) return 'NULL';
    if (o.quote !== 'always' && /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(String(v).trim())) return String(v).trim();
    return '\'' + String(v).replace(/'/g, '\'\'') + '\'';
  };
  C.inClause = (src, o) => {
    o = Object.assign({ column: 'id', chunk: 0, unique: true, quote: 'auto', trim: true }, o);
    let vals = String(src).split(o.split === 'comma' ? /[,\n]/ : o.split === 'space' ? /\s+/ : /[\n,\t]/).map((x) => o.trim ? x.trim().replace(/^(['"])(.*)\1$/, '$2') : x).filter((x) => x !== '');
    if (o.unique) vals = [...new Set(vals)];
    const lits = vals.map((v) => C.sqlLiteral(v, { quote: o.quote }));
    const size = o.chunk > 0 ? o.chunk : lits.length || 1, parts = [];
    for (let i = 0; i < lits.length; i += size) parts.push(lits.slice(i, i + size));
    const col = o.column || 'id';
    const one = (p) => col + (o.not ? ' NOT IN (' : ' IN (') + p.join(', ') + ')';
    return { count: vals.length, sql: parts.length > 1 ? '(' + parts.map(one).join(o.not ? '\n AND ' : '\n  OR ') + ')' : parts.length ? one(parts[0]) : '' };
  };

  /* ================= XML and HTML ================= */
  C.markupTokens = (src, html) => {
    const s = String(src), out = []; let i = 0, line = 1, col = 1;
    const adv = (v) => { for (const ch of v) { if (ch === '\n') { line++; col = 1; } else col++; } };
    const RAW = /^(script|style|textarea|title|pre|xmp)$/i;
    while (i < s.length) {
      const at = { line, col }; let v, t, m;
      const rest = s.slice(i, i + 12);
      if (s.startsWith('<!--', i)) { const e = s.indexOf('-->', i + 4); v = e < 0 ? s.slice(i) : s.slice(i, e + 3); t = e < 0 ? 'bad-comment' : 'comment'; }
      else if (s.startsWith('<![CDATA[', i)) { const e = s.indexOf(']]>', i); v = e < 0 ? s.slice(i) : s.slice(i, e + 3); t = e < 0 ? 'bad-cdata' : 'cdata'; }
      else if (/^<!doctype/i.test(rest)) { const e = s.indexOf('>', i); v = e < 0 ? s.slice(i) : s.slice(i, e + 1); t = 'doctype'; }
      else if (s.startsWith('<?', i)) { const e = s.indexOf('?>', i); v = e < 0 ? s.slice(i) : s.slice(i, e + 2); t = e < 0 ? 'bad-pi' : 'pi'; }
      else if ((m = s.slice(i).match(/^<\/([^\s>\/]+)\s*>/))) { v = m[0]; t = 'close'; }
      else if ((m = s.slice(i).match(/^<([A-Za-z_:][\w:.-]*)((?:\s+[^\s=>\/"']+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>"']+))?)*)\s*(\/?)>/))) { v = m[0]; t = m[3] ? 'empty' : 'open'; }
      else if (s[i] === '<' && /[A-Za-z_\/!?]/.test(s[i + 1] || '')) { const e = s.indexOf('>', i); v = e < 0 ? s.slice(i) : s.slice(i, e + 1); t = 'bad-tag'; }
      else { let e = s.indexOf('<', i + 1); while (e >= 0 && !/[A-Za-z_\/!?]/.test(s[e + 1] || '')) e = s.indexOf('<', e + 1); v = e < 0 ? s.slice(i) : s.slice(i, e); t = 'text'; }
      const tok = { t, v, line: at.line, col: at.col };
      if (t === 'open' || t === 'empty' || t === 'close') tok.name = (m[1]);
      if (t === 'open' || t === 'empty') tok.attrs = m[2];
      out.push(tok); adv(v); i += v.length;
      if (html && t === 'open' && RAW.test(tok.name)) {
        const re = new RegExp('</' + tok.name + '\\s*>', 'i'); const rel = s.slice(i).search(re);
        const body = rel < 0 ? s.slice(i) : s.slice(i, i + rel);
        if (body) { out.push({ t: 'raw', v: body, line, col }); adv(body); i += body.length; }
      }
    }
    return out;
  };
  const attrList = (a) => { const out = []; const re = /([^\s=>\/"']+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s>"']+))?/g; let m; while ((m = re.exec(a || ''))) out.push([m[1], m[2]]); return out; };
  C.attrList = attrList;
  C.xmlValidate = (src) => {
    const toks = C.markupTokens(src, false), errs = [], stack = []; let roots = 0, seenRoot = false;
    const err = (t, msg) => errs.push({ line: t.line, col: t.col, msg });
    toks.forEach((t, k) => {
      if (/^bad/.test(t.t)) err(t, t.t === 'bad-tag' ? 'This tag is not written correctly: ' + t.v.slice(0, 40) : 'This ' + t.t.slice(4) + ' is never closed.');
      if (t.t === 'pi' && /^<\?xml\b/i.test(t.v) && k > 0 && toks.slice(0, k).some((x) => x.t !== 'text' || x.v.trim())) err(t, 'The <?xml ?> line must come first.');
      if (t.t === 'text') {
        if (stack.length === 0 && t.v.trim()) err(t, 'Text outside the root element: “' + t.v.trim().slice(0, 30) + '”.');
        const bad = t.v.match(/&(?!(?:[A-Za-z_][\w.-]*|#\d+|#x[0-9a-fA-F]+);)/); if (bad) err(t, 'A bare & must be written &amp;.');
        if (/</.test(t.v)) err(t, 'A bare < must be written &lt;.');
      }
      if (t.t === 'open' || t.t === 'empty') {
        if (!stack.length) { if (seenRoot) err(t, 'A second root element <' + t.name + '>. XML allows only one.'); seenRoot = true; roots++; }
        const seen = new Set();
        for (const [k2, v] of attrList(t.attrs)) { if (v == null) err(t, 'The attribute ' + k2 + ' on <' + t.name + '> needs a value in quotes.'); else if (!/^["']/.test(v)) err(t, 'The value of ' + k2 + ' on <' + t.name + '> needs quotes.'); if (seen.has(k2)) err(t, 'The attribute ' + k2 + ' is repeated on <' + t.name + '>.'); seen.add(k2); if (v && /</.test(v)) err(t, 'A < inside the value of ' + k2 + '.'); }
        if (t.t === 'open') stack.push(t);
      }
      if (t.t === 'close') {
        const top = stack[stack.length - 1];
        if (!top) err(t, 'The closing tag </' + t.name + '> has no opening tag.');
        else if (top.name !== t.name) { err(t, 'Expected </' + top.name + '> (opened on line ' + top.line + ') but found </' + t.name + '>.'); const j = stack.map((x) => x.name).lastIndexOf(t.name); if (j >= 0) stack.length = j; }
        else stack.pop();
      }
      if (t.t === 'doctype' && seenRoot) err(t, 'The DOCTYPE must come before the root element.');
    });
    stack.forEach((t) => err(t, '<' + t.name + '> is never closed.'));
    if (!roots && !errs.length) errs.push({ line: 1, col: 1, msg: 'There is no root element.' });
    return { ok: !errs.length, errors: errs, elements: toks.filter((t) => t.t === 'open' || t.t === 'empty').length };
  };
  const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr|command|keygen)$/i;
  const INLINE = /^(a|abbr|b|bdi|bdo|br|cite|code|data|dfn|em|i|img|kbd|label|mark|q|s|samp|small|span|strong|sub|sup|time|u|var|wbr|del|ins|button|input|select|textarea|svg|path|circle|rect|line|g|use|tspan)$/i;
  function buildTree(src, html) {
    const root = { name: '#root', kids: [] }, stack = [root];
    for (const t of C.markupTokens(src, html)) {
      const top = stack[stack.length - 1];
      if (t.t === 'open' && !(html && VOID.test(t.name))) { const n = { name: t.name, open: t.v, kids: [], tok: t }; top.kids.push(n); stack.push(n); }
      else if (t.t === 'open' || t.t === 'empty') top.kids.push({ name: t.name, open: t.v, empty: true, kids: [] });
      else if (t.t === 'close') { const j = stack.map((x) => html ? String(x.name).toLowerCase() : x.name).lastIndexOf(html ? t.name.toLowerCase() : t.name); if (j > 0) { stack[j].closed = t.v; stack.length = j; } }
      else top.kids.push({ text: t.v, kind: t.t });
    }
    return root;
  }
  C.markupFormat = (src, o) => {
    o = Object.assign({ indent: '  ', html: false, width: 100 }, o);
    const ind = o.indent;
    const one = (n) => n.text != null ? (n.kind === 'text' ? n.text.replace(/\s+/g, ' ') : n.text) : n.open + n.kids.map(one).join('') + (n.empty ? '' : n.closed || '</' + n.name + '>');
    const inlineOnly = (n) => n.kids.every((k) => k.text != null ? k.kind === 'text' || k.kind === 'raw' && !/\n/.test(k.text) : (o.html ? INLINE.test(k.name) : false) && inlineOnly(k));
    const lines = [];
    const walk = (n, d) => {
      const pad = ind.repeat(d);
      for (const k of n.kids) {
        if (k.text != null) {
          if (k.kind === 'text') { const t = k.text.replace(/\s+/g, ' ').trim(); if (t) lines.push(pad + t); }
          else if (k.kind === 'raw') lines.push(k.text.replace(/^\n+|\s+$/g, ''));
          else lines.push(pad + k.text.trim());
          continue;
        }
        if (k.empty) { lines.push(pad + k.open); continue; }
        const raw = o.html && /^(pre|textarea|script|style)$/i.test(k.name);
        if (raw) {
          const body = k.kids.map((x) => x.text != null ? x.text : one(x)).join('');
          if (/^(script|style)$/i.test(k.name) && body.trim()) { lines.push(pad + k.open); const b = body.replace(/^\s*\n|\s+$/g, '').split('\n'); const min = Math.min(...b.filter((x) => x.trim()).map((x) => x.match(/^\s*/)[0].length)); b.forEach((x) => lines.push(x.trim() ? pad + ind + x.slice(min) : '')); lines.push(pad + (k.closed || '</' + k.name + '>')); }
          else lines.push(pad + k.open + body + (k.closed || '</' + k.name + '>'));
          continue;
        }
        const flat = one(k).replace(/>\s+</g, (m) => m).trim();
        if (inlineOnly(k) && (pad + flat).length <= o.width && !/\n/.test(flat)) { lines.push(pad + k.open + k.kids.map(one).join('').replace(/\s+/g, ' ').trim() + (k.closed || '</' + k.name + '>')); continue; }
        lines.push(pad + k.open); walk(k, d + 1); lines.push(pad + (k.closed || (o.html && !k.closed && /^(p|li|td|th|tr|option|dt|dd)$/i.test(k.name) ? '</' + k.name + '>' : '</' + k.name + '>')));
      }
    };
    walk(buildTree(src, o.html), 0);
    return lines.join('\n') + '\n';
  };
  C.xmlMinify = (src, keepComments) => C.markupTokens(src, false).map((t) => t.t === 'comment' ? (keepComments ? t.v : '') : t.t === 'text' ? (t.v.trim() ? t.v.replace(/\s+/g, ' ') : '') : t.v).join('').trim();
  C.htmlMinify = (src, o) => {
    o = Object.assign({ comments: false, quotes: false }, o);
    const toks = C.markupTokens(src, true); let out = '';
    const BLOCK = /^(html|head|body|div|p|ul|ol|li|table|thead|tbody|tfoot|tr|td|th|section|article|header|footer|nav|main|aside|h[1-6]|meta|link|title|script|style|form|fieldset|figure|figcaption|blockquote|hr|br|dl|dt|dd|option|select|template|noscript|!doctype)$/i;
    let inPre = 0;
    toks.forEach((t, i) => {
      if (t.t === 'comment') { if (o.comments || /^<!--\[if|<!--!/.test(t.v)) out += t.v; return; }
      if (t.t === 'raw') { out += /^\s*$/.test(t.v) ? '' : t.v; return; }
      if (t.t === 'text') {
        if (inPre) { out += t.v; return; }
        let v = t.v.replace(/\s+/g, ' ');
        const prev = toks[i - 1], next = toks[i + 1];
        const nb = (x) => x && (x.t === 'open' || x.t === 'close' || x.t === 'empty') && BLOCK.test(x.name);
        if (v === ' ' && (!prev || !next || nb(prev) || nb(next) || prev.t === 'doctype' || prev.t === 'comment')) return;
        if (nb(prev) || !prev || prev.t === 'doctype') v = v.replace(/^ /, '');
        if (nb(next) || !next) v = v.replace(/ $/, '');
        out += v; return;
      }
      if (t.t === 'open' || t.t === 'empty') {
        if (/^(pre|textarea)$/i.test(t.name) && t.t === 'open') inPre++;
        const attrs = attrList(t.attrs).map(([k, v]) => { if (v == null) return k; if (o.quotes && /^["'][^\s"'=<>`]+["']$/.test(v)) v = v.slice(1, -1); return k + '=' + v; });
        out += '<' + t.name + (attrs.length ? ' ' + attrs.join(' ') : '') + (t.t === 'empty' && !VOID.test(t.name) ? '/>' : '>');
        return;
      }
      if (t.t === 'close' && /^(pre|textarea)$/i.test(t.name)) inPre = Math.max(0, inPre - 1);
      out += t.t === 'doctype' ? t.v.replace(/\s+/g, ' ') : t.v;
    });
    out = out.trim(); return C.utf8(out).length < C.utf8(String(src)).length ? out : String(src); // never bigger than the original
  };

  /* ================= HTTP ================= */
  C.parseHttpMessage = (text) => {
    const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    while (lines.length && (!lines[0].trim() || /^\s*(#|\/\/)/.test(lines[0]))) lines.shift();
    if (!lines.length) throw new Error('Type a request line like: GET https://api.example.com/users');
    const first = lines.shift().trim().replace(/\s+HTTP\/[\d.]+$/i, '');
    const m = first.match(/^([A-Za-z]+)\s+(\S+)$/) || [null, 'GET', first];
    if (!m[2]) throw new Error('The first line needs a web address.');
    const headers = []; let i = 0;
    for (; i < lines.length; i++) {
      const l = lines[i];
      if (!l.trim()) { i++; break; }
      const c = l.indexOf(':');
      if (c < 1) throw new Error('Line ' + (i + 2) + ' should be a header like Name: value, or leave a blank line before the body.');
      headers.push([l.slice(0, c).trim(), l.slice(c + 1).trim()]);
    }
    const body = lines.slice(i).join('\n').replace(/\s+$/, '');
    let url = m[2]; if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) { const host = headers.find((h) => /^host$/i.test(h[0])); url = (host ? 'https://' + host[1] : 'https://example.com') + (url.startsWith('/') ? '' : '/') + url; }
    return { method: m[1].toUpperCase(), url, headers, body };
  };
  C.HTTP_STATUS = [
    [100, 'Continue', 'The server got the headers; send the body.'], [101, 'Switching Protocols', 'The server agrees to switch, for example to WebSocket.'], [102, 'Processing', 'WebDAV: still working, no answer yet.'], [103, 'Early Hints', 'Hints (like files to preload) before the real answer.'],
    [200, 'OK', 'It worked. The answer is in the body.'], [201, 'Created', 'A new item was made. Location often points to it.'], [202, 'Accepted', 'Taken in, but the work is not done yet.'], [203, 'Non-Authoritative Information', 'A proxy changed the answer from the origin.'], [204, 'No Content', 'It worked, and there is no body.'], [205, 'Reset Content', 'It worked; clear the form.'], [206, 'Partial Content', 'Only the requested byte range is sent.'], [207, 'Multi-Status', 'WebDAV: several results in one body.'], [208, 'Already Reported', 'WebDAV: listed earlier in this answer.'], [226, 'IM Used', 'Delta encoding was applied.'],
    [300, 'Multiple Choices', 'There is more than one version to pick from.'], [301, 'Moved Permanently', 'The address changed for good. Update your links.'], [302, 'Found', 'Temporarily somewhere else. Browsers often switch to GET.'], [303, 'See Other', 'Get the result at another address with GET.'], [304, 'Not Modified', 'Your cached copy is still good.'], [307, 'Temporary Redirect', 'Temporarily somewhere else; keep the same method and body.'], [308, 'Permanent Redirect', 'Moved for good; keep the same method and body.'],
    [400, 'Bad Request', 'The request is malformed, like broken JSON or a missing field.'], [401, 'Unauthorized', 'You need to sign in or send valid credentials.'], [402, 'Payment Required', 'Reserved; some APIs use it for billing limits.'], [403, 'Forbidden', 'The server knows who you are but says no.'], [404, 'Not Found', 'Nothing at this address.'], [405, 'Method Not Allowed', 'This address does not accept that method. See the Allow header.'], [406, 'Not Acceptable', 'No version matches your Accept headers.'], [407, 'Proxy Authentication Required', 'Sign in to the proxy first.'], [408, 'Request Timeout', 'The server stopped waiting for your request.'], [409, 'Conflict', 'It clashes with the current state, like an edit conflict.'], [410, 'Gone', 'It was here and was removed on purpose.'], [411, 'Length Required', 'Send a Content-Length header.'], [412, 'Precondition Failed', 'An If-* header did not match.'], [413, 'Content Too Large', 'The body is bigger than the server accepts.'], [414, 'URI Too Long', 'The address is too long.'], [415, 'Unsupported Media Type', 'The server does not accept this Content-Type.'], [416, 'Range Not Satisfiable', 'The byte range is outside the file.'], [417, 'Expectation Failed', 'The Expect header cannot be met.'], [418, 'I\'m a teapot', 'An old joke code (RFC 2324). Some APIs use it.'], [421, 'Misdirected Request', 'This server cannot answer for that host.'], [422, 'Unprocessable Content', 'Well formed but the values are not valid.'], [423, 'Locked', 'WebDAV: the item is locked.'], [424, 'Failed Dependency', 'WebDAV: an earlier step failed.'], [425, 'Too Early', 'The server will not risk a replayed request.'], [426, 'Upgrade Required', 'Switch to another protocol, given in Upgrade.'], [428, 'Precondition Required', 'Send an If-Match style header so edits do not clash.'], [429, 'Too Many Requests', 'Rate limited. Wait; see Retry-After.'], [431, 'Request Header Fields Too Large', 'The headers are too big.'], [451, 'Unavailable For Legal Reasons', 'Blocked for legal reasons.'],
    [500, 'Internal Server Error', 'Something broke on the server.'], [501, 'Not Implemented', 'The server does not support this.'], [502, 'Bad Gateway', 'A proxy got a bad answer from the server behind it.'], [503, 'Service Unavailable', 'Down or overloaded for now. See Retry-After.'], [504, 'Gateway Timeout', 'A proxy waited too long for the server behind it.'], [505, 'HTTP Version Not Supported', 'The server does not support that HTTP version.'], [506, 'Variant Also Negotiates', 'A server setup loop.'], [507, 'Insufficient Storage', 'WebDAV: the server is out of space.'], [508, 'Loop Detected', 'WebDAV: an endless loop was found.'], [510, 'Not Extended', 'More extensions are needed.'], [511, 'Network Authentication Required', 'Sign in to the network, like hotel Wi-Fi.'],
  ];
  C.HTTP_HEADERS = [
    ['Accept', 'request', 'The response types you can read.', 'Accept: application/json'], ['Accept-Encoding', 'request', 'Compression you accept.', 'Accept-Encoding: gzip, br'], ['Accept-Language', 'request', 'Preferred languages.', 'Accept-Language: en-CA,en;q=0.9'], ['Authorization', 'request', 'Credentials, such as a bearer token.', 'Authorization: Bearer <token>'], ['Cache-Control', 'both', 'Caching rules.', 'Cache-Control: no-cache'], ['Connection', 'both', 'Keep the connection open or close it.', 'Connection: keep-alive'], ['Content-Disposition', 'response', 'Show inline or download with a file name.', 'Content-Disposition: attachment; filename="a.pdf"'], ['Content-Encoding', 'both', 'Compression used on the body.', 'Content-Encoding: gzip'], ['Content-Length', 'both', 'Body size in bytes.', 'Content-Length: 348'], ['Content-Type', 'both', 'What the body is.', 'Content-Type: application/json; charset=utf-8'], ['Cookie', 'request', 'Cookies sent back to the server.', 'Cookie: session=abc'], ['Date', 'both', 'When the message was made.', 'Date: Mon, 14 Dec 2026 16:00:00 GMT'], ['ETag', 'response', 'A version tag for caching.', 'ETag: "33a64df5"'], ['Expect', 'request', 'Ask for 100 Continue before the body.', 'Expect: 100-continue'], ['Expires', 'response', 'When the cached copy goes stale.', 'Expires: Wed, 21 Oct 2026 07:28:00 GMT'], ['Forwarded', 'request', 'Client details added by proxies.', 'Forwarded: for=192.0.2.60;proto=https'], ['Host', 'request', 'The site name being asked for.', 'Host: api.example.com'], ['If-Match', 'request', 'Only act if the ETag matches.', 'If-Match: "33a64df5"'], ['If-Modified-Since', 'request', 'Send only if changed since this date.', 'If-Modified-Since: Mon, 14 Dec 2026 00:00:00 GMT'], ['If-None-Match', 'request', 'Send only if the ETag differs.', 'If-None-Match: "33a64df5"'], ['Last-Modified', 'response', 'When the item last changed.', 'Last-Modified: Mon, 14 Dec 2026 10:00:00 GMT'], ['Link', 'response', 'Related addresses, like next page.', 'Link: <https://api.example.com/p2>; rel="next"'], ['Location', 'response', 'Where to go next (redirects, created items).', 'Location: /users/42'], ['Origin', 'request', 'The site a request comes from (CORS).', 'Origin: https://app.example.com'], ['Range', 'request', 'Ask for part of a file.', 'Range: bytes=0-1023'], ['Referer', 'request', 'The page that linked here.', 'Referer: https://example.com/page'], ['Retry-After', 'response', 'How long to wait before trying again.', 'Retry-After: 120'], ['Server', 'response', 'Server software.', 'Server: nginx'], ['Set-Cookie', 'response', 'Store a cookie.', 'Set-Cookie: id=a3f; Secure; HttpOnly; SameSite=Lax'], ['Transfer-Encoding', 'both', 'How the body is sent, like chunked.', 'Transfer-Encoding: chunked'], ['Upgrade', 'both', 'Switch protocols, for example to WebSocket.', 'Upgrade: websocket'], ['User-Agent', 'request', 'The client app and version.', 'User-Agent: Mozilla/5.0 …'], ['Vary', 'response', 'Request headers that change the answer.', 'Vary: Accept-Encoding'], ['WWW-Authenticate', 'response', 'How to sign in after a 401.', 'WWW-Authenticate: Bearer realm="api"'], ['X-Forwarded-For', 'request', 'Client IP added by proxies.', 'X-Forwarded-For: 203.0.113.5'], ['X-Request-ID', 'both', 'An id to trace one request.', 'X-Request-ID: 7f3c…'], ['Access-Control-Allow-Origin', 'response', 'CORS: which sites may read the answer.', 'Access-Control-Allow-Origin: *'], ['Access-Control-Allow-Methods', 'response', 'CORS: allowed methods.', 'Access-Control-Allow-Methods: GET, POST'], ['Access-Control-Allow-Headers', 'response', 'CORS: allowed request headers.', 'Access-Control-Allow-Headers: Content-Type, Authorization'], ['Access-Control-Allow-Credentials', 'response', 'CORS: allow cookies and auth.', 'Access-Control-Allow-Credentials: true'], ['Access-Control-Expose-Headers', 'response', 'CORS: headers scripts may read.', 'Access-Control-Expose-Headers: X-Total-Count'], ['Access-Control-Max-Age', 'response', 'CORS: how long to cache the preflight.', 'Access-Control-Max-Age: 600'], ['Access-Control-Request-Method', 'request', 'CORS preflight: the method to be used.', 'Access-Control-Request-Method: PUT'], ['Content-Security-Policy', 'response', 'Limits what a page may load and run.', 'Content-Security-Policy: default-src \'self\''], ['Strict-Transport-Security', 'response', 'Always use HTTPS for this site.', 'Strict-Transport-Security: max-age=31536000; includeSubDomains'], ['X-Content-Type-Options', 'response', 'Stop browsers guessing the type.', 'X-Content-Type-Options: nosniff'], ['X-Frame-Options', 'response', 'Allow or block showing the page in frames.', 'X-Frame-Options: DENY'], ['Referrer-Policy', 'response', 'How much of the address to send as Referer.', 'Referrer-Policy: strict-origin-when-cross-origin'], ['Permissions-Policy', 'response', 'Turn browser features like camera on or off.', 'Permissions-Policy: camera=()'], ['Cross-Origin-Opener-Policy', 'response', 'Isolate the page from popups.', 'Cross-Origin-Opener-Policy: same-origin'], ['Cross-Origin-Resource-Policy', 'response', 'Who may embed this file.', 'Cross-Origin-Resource-Policy: same-site'], ['Age', 'response', 'Seconds the copy has sat in a cache.', 'Age: 24'], ['Allow', 'response', 'Methods this address accepts.', 'Allow: GET, HEAD, POST'], ['Accept-Ranges', 'response', 'Whether byte ranges work.', 'Accept-Ranges: bytes'], ['Content-Range', 'response', 'Which part of the file is sent.', 'Content-Range: bytes 0-1023/146515'], ['Idempotency-Key', 'request', 'Lets a retry not repeat a payment or order.', 'Idempotency-Key: 8e03978e-…'], ['If-Unmodified-Since', 'request', 'Only act if unchanged since this date.', 'If-Unmodified-Since: Mon, 14 Dec 2026 00:00:00 GMT'], ['Prefer', 'request', 'Hints, like return=minimal.', 'Prefer: return=representation'], ['Sec-Fetch-Site', 'request', 'Browser says where the request came from.', 'Sec-Fetch-Site: same-origin'], ['Server-Timing', 'response', 'Timing details for developer tools.', 'Server-Timing: db;dur=53'], ['Via', 'both', 'Proxies the message went through.', 'Via: 1.1 varnish'], ['X-RateLimit-Remaining', 'response', 'Common: requests left in this window.', 'X-RateLimit-Remaining: 57'],
  ].map(([name, kind, what, example]) => ({ name, kind, what, example }));

  /* ================= URLs ================= */
  C.parseUrl = (s) => {
    s = String(s).trim();
    let u; try { u = new URL(s); } catch (e) { try { u = new URL('https://' + s.replace(/^\/\//, '')); } catch (e2) { throw new Error('This is not a web address the browser can read.'); } }
    const params = []; for (const [k, v] of u.searchParams) params.push([k, v]);
    const defPort = { 'http:': '80', 'https:': '443', 'ftp:': '21', 'ws:': '80', 'wss:': '443' }[u.protocol];
    return { href: u.href, protocol: u.protocol, username: decodeURIComponent(u.username), password: u.password ? '•'.repeat(Math.min(8, u.password.length)) : '', host: u.host, hostname: u.hostname, port: u.port || (defPort ? defPort + ' (default)' : ''), origin: u.origin, pathname: u.pathname, segments: u.pathname.split('/').filter(Boolean).map((x) => C.urlDecode(x)), search: u.search, hash: u.hash, params, tld: /^\[|^\d+\.\d+\.\d+\.\d+$/.test(u.hostname) ? '' : u.hostname.split('.').pop() };
  };
  C.parseQuery = (s) => {
    s = String(s).trim(); const q = s.includes('?') ? s.slice(s.indexOf('?') + 1) : s;
    const body = q.split('#')[0];
    return body.split(/[&;]/).filter(Boolean).map((p) => { const e = p.indexOf('='); const k = e < 0 ? p : p.slice(0, e), v = e < 0 ? '' : p.slice(e + 1); return { key: C.urlDecode(k, true), value: C.urlDecode(v, true), raw: p, noEq: e < 0 }; });
  };
  C.queryToObject = (list, brackets) => {
    const o = {};
    for (const { key, value } of list) {
      if (brackets) {
        const parts = key.replace(/\]/g, '').split('['); let cur = o;
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i], last = i === parts.length - 1;
          if (last) { if (p === '') { /* a[] */ } if (p === '' && Array.isArray(cur)) cur.push(value); else if (Object.prototype.hasOwnProperty.call(cur, p)) cur[p] = [].concat(cur[p], value); else cur[p] = value; }
          else { const nextEmpty = parts[i + 1] === ''; if (cur[p] == null || typeof cur[p] !== 'object') cur[p] = nextEmpty ? [] : {}; cur = cur[p]; }
        }
      } else if (Object.prototype.hasOwnProperty.call(o, key)) o[key] = [].concat(o[key], value); else o[key] = value;
    }
    return o;
  };
  C.buildQuery = (rows, o) => {
    o = Object.assign({ space: '%20', skipEmpty: false }, o);
    const enc = (x) => { const e = encodeURIComponent(x); return o.space === '+' ? e.replace(/%20/g, '+') : e; };
    const q = rows.filter((r) => r.key && (!o.skipEmpty || r.value !== '')).map((r) => enc(r.key) + (r.value === '' && o.bare ? '' : '=' + enc(r.value))).join('&');
    if (!o.base) return q;
    const b = String(o.base).trim().split('#'); const sep = b[0].includes('?') ? (/[?&]$/.test(b[0]) ? '' : '&') : '?';
    return b[0] + (q ? sep + q : '') + (b[1] != null ? '#' + b[1] : '');
  };
  C.parseGithubUrl = (s) => {
    s = String(s).trim();
    let m = s.match(/^(?:git\+)?(?:ssh:\/\/)?git@github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?\/?$/i);
    if (m) return ghResult(m[1], m[2], { kind: 'SSH clone address' });
    m = s.match(/^https?:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/(?:refs\/heads\/)?([^/]+)\/(.+)$/i);
    if (m) return ghResult(m[1], m[2], { kind: 'Raw file', ref: m[3], path: m[4] });
    m = s.match(/^https?:\/\/gist\.github\.com\/(?:([^/]+)\/)?([0-9a-f]+)/i);
    if (m) return { kind: 'Gist', owner: m[1] || '', id: m[2], links: [['Gist page', 'https://gist.github.com/' + (m[1] ? m[1] + '/' : '') + m[2]], ['Clone', 'https://gist.github.com/' + m[2] + '.git']] };
    m = s.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/?#]+)(?:\/([^/?#]+))?(?:\/([^?#]*))?(?:[?#].*)?$/i);
    if (!m) throw new Error('This does not look like a GitHub address.');
    const owner = m[1], repo = (m[2] || '').replace(/\.git$/, ''), rest = (m[3] || '').split('/').filter(Boolean);
    if (!repo) return { kind: 'User or organisation', owner, links: [['Profile', 'https://github.com/' + owner]] };
    const info = { kind: 'Repository' };
    const [a, b, ...c] = rest;
    if (a === 'tree' || a === 'blob') { info.kind = a === 'blob' ? 'File' : 'Folder'; info.ref = b; info.path = c.join('/'); }
    else if (a === 'commit') { info.kind = 'Commit'; info.sha = b; }
    else if (a === 'pull' || a === 'issues') { info.kind = a === 'pull' ? 'Pull request' : 'Issue'; info.number = b; }
    else if (a === 'releases' && b === 'tag') { info.kind = 'Release'; info.ref = c[0]; }
    else if (a === 'compare') { info.kind = 'Comparison'; info.ref = [b].concat(c).join('/'); }
    else if (a) { info.kind = a.charAt(0).toUpperCase() + a.slice(1) + ' page'; }
    const hash = s.match(/#L(\d+)(?:-L(\d+))?/); if (hash) info.lines = hash[2] ? hash[1] + ' to ' + hash[2] : hash[1];
    return ghResult(owner, repo, info);
  };
  function ghResult(owner, repo, info) {
    const base = 'https://github.com/' + owner + '/' + repo;
    const r = Object.assign({ owner, repo }, info);
    r.links = [['Repository', base], ['HTTPS clone', base + '.git'], ['SSH clone', 'git@github.com:' + owner + '/' + repo + '.git'], ['API (for reference)', 'https://api.github.com/repos/' + owner + '/' + repo]];
    if (r.path && (r.kind === 'File' || r.kind === 'Raw file')) { r.links.push(['Page', base + '/blob/' + r.ref + '/' + r.path], ['Raw file', 'https://raw.githubusercontent.com/' + owner + '/' + repo + '/' + r.ref + '/' + r.path]); }
    if (r.ref && r.kind === 'Folder') r.links.push(['Folder', base + '/tree/' + r.ref + (r.path ? '/' + r.path : '')]);
    if (r.sha) r.links.push(['Commit', base + '/commit/' + r.sha], ['Patch', base + '/commit/' + r.sha + '.patch']);
    if (r.number) r.links.push([r.kind, base + '/' + (r.kind === 'Issue' ? 'issues' : 'pull') + '/' + r.number]);
    if (r.kind === 'Pull request') r.links.push(['Diff', base + '/pull/' + r.number + '.diff']);
    return r;
  }

  /* ================= user agents ================= */
  C.parseUA = (ua) => {
    ua = String(ua || '').trim();
    const r = { browser: 'Unknown', version: '', engine: 'Unknown', os: 'Unknown', osVersion: '', device: 'Desktop', bot: false };
    const v = (re) => { const m = ua.match(re); return m ? m[1].replace(/_/g, '.') : ''; };
    const BOT = ua.match(/(googlebot|bingbot|duckduckbot|baiduspider|yandex(?:bot)?|slurp|applebot|facebookexternalhit|twitterbot|linkedinbot|slackbot|discordbot|telegrambot|whatsapp|gptbot|claudebot|ccbot|ahrefsbot|semrushbot|petalbot|curl|wget|python-requests|python-urllib|httpie|postmanruntime|insomnia|axios|node-fetch|undici|go-http-client|okhttp|java\/|libwww-perl|headlesschrome|lighthouse|bot|crawler|spider)/i);
    if (BOT) { r.bot = true; r.device = 'Bot or script'; r.browser = BOT[1]; r.version = v(new RegExp(BOT[1].replace(/[/]/g, '\\/') + '[/ ]([\\d.]+)', 'i')); }
    const B = [[/Edg(?:e|A|iOS)?\/([\d.]+)/, 'Microsoft Edge'], [/OPR\/([\d.]+)|Opera\/([\d.]+)/, 'Opera'], [/SamsungBrowser\/([\d.]+)/, 'Samsung Internet'], [/YaBrowser\/([\d.]+)/, 'Yandex Browser'], [/Vivaldi\/([\d.]+)/, 'Vivaldi'], [/UCBrowser\/([\d.]+)/, 'UC Browser'], [/FxiOS\/([\d.]+)/, 'Firefox (iOS)'], [/CriOS\/([\d.]+)/, 'Chrome (iOS)'], [/Firefox\/([\d.]+)/, 'Firefox'], [/(?:Chromium)\/([\d.]+)/, 'Chromium'], [/Chrome\/([\d.]+)/, 'Chrome'], [/MSIE ([\d.]+)|Trident\/.*rv:([\d.]+)/, 'Internet Explorer'], [/Version\/([\d.]+).*Safari\//, 'Safari'], [/AppleWebKit\/([\d.]+)/, 'WebKit app view']];
    if (!r.bot) for (const [re, name] of B) { const m = ua.match(re); if (m) { r.browser = name; r.version = m[1] || m[2] || ''; break; } }
    if (/\b(FBAN|FBAV|Instagram|Line\/|MicroMessenger|GSA\/)/.test(ua)) r.inApp = (ua.match(/FBAN|FBAV/) ? 'Facebook' : ua.match(/Instagram/) ? 'Instagram' : ua.match(/GSA\//) ? 'Google app' : ua.match(/MicroMessenger/) ? 'WeChat' : 'Line') + ' in-app browser';
    r.engine = /Trident|MSIE/.test(ua) ? 'Trident' : /Edge\/\d/.test(ua) ? 'EdgeHTML' : /(iPhone|iPad|iPod)/.test(ua) ? 'WebKit (all iOS browsers)' : /Chrome\/|Chromium/.test(ua) ? 'Blink' : /Gecko\/\d/.test(ua) && /Firefox/.test(ua) ? 'Gecko' : /AppleWebKit/.test(ua) ? 'WebKit' : r.engine;
    const WIN = { '10.0': '10 or 11', '6.3': '8.1', '6.2': '8', '6.1': '7', '6.0': 'Vista', '5.1': 'XP' };
    if (/iPad/.test(ua)) { r.os = 'iPadOS'; r.osVersion = v(/OS ([\d_]+)/); r.device = 'Tablet'; }
    else if (/iPhone|iPod/.test(ua)) { r.os = 'iOS'; r.osVersion = v(/OS ([\d_]+)/); r.device = 'Phone'; }
    else if (/Android/.test(ua)) { r.os = 'Android'; r.osVersion = v(/Android ([\d.]+)/); r.device = /Mobile/.test(ua) ? 'Phone' : 'Tablet'; const model = ua.match(/Android [\d.]+;(?: [a-z]{2}[-_][a-z]{2};)? ([^;)]+?)(?: Build|\))/i); if (model && !/^(K|wv)$/.test(model[1].trim())) r.model = model[1].trim(); }
    else if (/Windows NT ([\d.]+)/.test(ua)) { r.os = 'Windows'; const w = v(/Windows NT ([\d.]+)/); r.osVersion = WIN[w] || w; }
    else if (/CrOS/.test(ua)) r.os = 'ChromeOS';
    else if (/Mac OS X/.test(ua)) { r.os = 'macOS'; r.osVersion = v(/Mac OS X ([\d_.]+)/); }
    else if (/Linux/.test(ua)) r.os = /Ubuntu/.test(ua) ? 'Ubuntu Linux' : 'Linux';
    if (/Mobile|Phone/.test(ua) && r.device === 'Desktop' && !r.bot) r.device = 'Phone';
    if (/Macintosh/.test(ua) && r.os === 'macOS') r.note = 'iPads asking for desktop sites also report macOS.';
    if (r.os === 'macOS' && /10[._]15[._]7/.test(ua)) r.osVersion = '10.15.7 or newer (frozen in the user agent)';
    if (r.browser === 'Safari' && r.os === 'iOS' || r.browser === 'Safari' && r.os === 'iPadOS') r.version = r.version || r.osVersion;
    return r;
  };

  /* ================= git ================= */
  C.GIT = [
    ['Start', 'git init', 'Make a new repository in this folder.'], ['Start', 'git clone <url>', 'Copy a repository to your computer.'], ['Start', 'git config --global user.name "Your Name"', 'Set your name for commits.'], ['Start', 'git config --global user.email you@example.com', 'Set your email for commits.'],
    ['Daily', 'git status', 'What changed and what is staged.'], ['Daily', 'git add <file>', 'Stage a file for the next commit.'], ['Daily', 'git add -p', 'Stage parts of files, piece by piece.'], ['Daily', 'git commit -m "message"', 'Save staged changes with a message.'], ['Daily', 'git commit --amend', 'Change the last commit (only if not pushed).'], ['Daily', 'git diff', 'Changes not staged yet.'], ['Daily', 'git diff --staged', 'Changes that are staged.'], ['Daily', 'git log --oneline --graph --all', 'Short history with branches drawn.'], ['Daily', 'git show <commit>', 'One commit and its changes.'],
    ['Branches', 'git branch', 'List branches.'], ['Branches', 'git switch -c <name>', 'Make a branch and move to it.'], ['Branches', 'git switch <name>', 'Move to a branch.'], ['Branches', 'git merge <branch>', 'Bring another branch into this one.'], ['Branches', 'git rebase <branch>', 'Replay your commits on top of another branch.'], ['Branches', 'git branch -d <name>', 'Delete a merged branch.'], ['Branches', 'git branch -m <new-name>', 'Rename this branch.'], ['Branches', 'git cherry-pick <commit>', 'Copy one commit onto this branch.'],
    ['Remote', 'git remote -v', 'List remotes.'], ['Remote', 'git fetch', 'Download new commits without changing your files.'], ['Remote', 'git pull --rebase', 'Fetch and put your commits on top.'], ['Remote', 'git push -u origin <branch>', 'Push a new branch and track it.'], ['Remote', 'git push', 'Upload your commits.'], ['Remote', 'git push --force-with-lease', 'Force push, but stop if someone else pushed.'],
    ['Undo', 'git restore <file>', 'Throw away unstaged changes in a file.'], ['Undo', 'git restore --staged <file>', 'Unstage a file and keep the changes.'], ['Undo', 'git reset --soft HEAD~1', 'Undo the last commit, keep changes staged.'], ['Undo', 'git reset --hard HEAD~1', 'Delete the last commit and its changes. Careful.'], ['Undo', 'git revert <commit>', 'Make a new commit that undoes an old one.'], ['Undo', 'git reflog', 'Every place HEAD has been. Finds “lost” commits.'], ['Undo', 'git clean -n', 'List untracked files that clean -f would delete.'],
    ['Stash', 'git stash', 'Put changes aside for later.'], ['Stash', 'git stash list', 'List stashes.'], ['Stash', 'git stash pop', 'Bring back the last stash.'],
    ['Tags', 'git tag v1.2.0', 'Mark this commit.'], ['Tags', 'git tag -a v1.2.0 -m "Release"', 'Annotated tag with a message.'], ['Tags', 'git push --tags', 'Upload tags.'],
    ['Inspect', 'git blame <file>', 'Who last changed each line.'], ['Inspect', 'git log -S "text"', 'Commits that added or removed some text.'], ['Inspect', 'git bisect start', 'Find the commit that broke something by halving.'], ['Inspect', 'git shortlog -sn', 'Commit counts per author.'],
  ].map(([group, cmd, what]) => ({ group, cmd, what }));
  C.GITIGNORE = {
    macOS: '.DS_Store\n.AppleDouble\n.LSOverride\n._*\n.Spotlight-V100\n.Trashes',
    Windows: 'Thumbs.db\nehthumbs.db\nDesktop.ini\n$RECYCLE.BIN/\n*.lnk',
    Linux: '*~\n.directory\n.Trash-*\n.nfs*',
    'VS Code': '.vscode/*\n!.vscode/settings.json\n!.vscode/extensions.json\n*.code-workspace',
    JetBrains: '.idea/\n*.iml\nout/',
    'Environment files': '.env\n.env.*\n!.env.example',
    Node: 'node_modules/\nnpm-debug.log*\nyarn-debug.log*\nyarn-error.log*\npnpm-debug.log*\n.npm/\n.yarn/cache\n.pnp.*\ncoverage/\ndist/\nbuild/\n.cache/\n*.tsbuildinfo',
    'Next.js': '.next/\nout/\nnext-env.d.ts\n.vercel',
    Python: '__pycache__/\n*.py[cod]\n*.so\n.venv/\nvenv/\nenv/\nbuild/\ndist/\n*.egg-info/\n.pytest_cache/\n.mypy_cache/\n.ruff_cache/\n.coverage\nhtmlcov/\n.ipynb_checkpoints/',
    Java: '*.class\n*.jar\n*.war\ntarget/\n.gradle/\nbuild/\nhs_err_pid*',
    Kotlin: '*.class\n.gradle/\nbuild/\nlocal.properties',
    Android: '*.apk\n*.aab\n.gradle/\nbuild/\nlocal.properties\ncaptures/\n.externalNativeBuild/\n.cxx/\n*.keystore',
    'Xcode / iOS': 'build/\nDerivedData/\n*.xcuserstate\nxcuserdata/\n*.ipa\n*.dSYM.zip\nPods/\nCarthage/Build/\n.swiftpm/\n.build/',
    Go: '*.exe\n*.test\n*.out\nvendor/\ngo.work\ngo.work.sum',
    Rust: 'target/\n**/*.rs.bk\n*.pdb',
    'C / C++': '*.o\n*.obj\n*.so\n*.dylib\n*.dll\n*.a\n*.lib\n*.exe\n*.out\nbuild/\nCMakeFiles/\nCMakeCache.txt',
    '.NET': 'bin/\nobj/\n*.user\n*.suo\n.vs/\nTestResults/\n*.nupkg',
    Ruby: '*.gem\n.bundle/\nvendor/bundle/\nlog/\ntmp/\ncoverage/',
    PHP: 'vendor/\ncomposer.phar\n.phpunit.result.cache',
    Laravel: 'vendor/\nnode_modules/\npublic/storage\npublic/hot\nstorage/*.key\n.env\nHomestead.*',
    Unity: '[Ll]ibrary/\n[Tt]emp/\n[Oo]bj/\n[Bb]uild/\n[Bb]uilds/\n[Ll]ogs/\n[Uu]ser[Ss]ettings/\n*.csproj\n*.sln',
    Terraform: '.terraform/\n*.tfstate\n*.tfstate.*\ncrash.log\n*.tfvars\n.terraform.lock.hcl',
    Jekyll: '_site/\n.sass-cache/\n.jekyll-cache/\n.jekyll-metadata',
    Logs: '*.log\nlogs/',
  };
  C.gitignore = (names, extra) => names.filter((n) => C.GITIGNORE[n]).map((n) => '# ' + n + '\n' + C.GITIGNORE[n]).join('\n\n') + (extra && extra.trim() ? '\n\n# Your own\n' + extra.trim() : '') + '\n';
  C.COMMIT_TYPES = [['feat', 'A new feature'], ['fix', 'A bug fix'], ['docs', 'Documentation only'], ['style', 'Formatting, no code change'], ['refactor', 'Code change that is neither a fix nor a feature'], ['perf', 'Faster or lighter'], ['test', 'Adding or fixing tests'], ['build', 'Build system or dependencies'], ['ci', 'CI setup'], ['chore', 'Other upkeep'], ['revert', 'Reverts a commit']];
  C.commitLint = (msg) => {
    const lines = String(msg).replace(/\r/g, '').split('\n'), head = lines[0] || '', issues = [];
    const m = head.match(/^(\w+)(?:\(([^()]+)\))?(!)?: (.+)$/);
    if (!m) issues.push('The first line should look like “type(scope): description”, for example “fix(login): handle empty password”.');
    else {
      if (!C.COMMIT_TYPES.some(([t]) => t === m[1])) issues.push('“' + m[1] + '” is not a usual type. Common ones: ' + C.COMMIT_TYPES.map(([t]) => t).join(', ') + '.');
      if (m[1] !== m[1].toLowerCase()) issues.push('Write the type in lower case.');
      if (/\.$/.test(m[4])) issues.push('Leave off the full stop at the end of the description.');
      if (/^[A-Z][a-z]/.test(m[4])) issues.push('Many projects start the description in lower case.');
    }
    if (head.length > 72) issues.push('The first line is ' + head.length + ' characters. Keep it to 72 or fewer (50 is ideal).');
    if (lines.length > 1 && lines[1].trim()) issues.push('Leave a blank line after the first line.');
    const breaking = !!(m && m[3]) || lines.some((l) => /^BREAKING[ -]CHANGE: /.test(l));
    return { ok: !issues.length, issues, type: m && m[1], scope: m && m[2], breaking, description: m && m[4] };
  };
  C.commitBuild = (o) => {
    const head = o.type + (o.scope ? '(' + o.scope.trim() + ')' : '') + (o.breaking ? '!' : '') + ': ' + String(o.desc || '').trim().replace(/\.$/, '');
    const parts = [head];
    if (o.body && o.body.trim()) parts.push(o.body.trim());
    const foot = [];
    if (o.breaking && o.breakingText && o.breakingText.trim()) foot.push('BREAKING CHANGE: ' + o.breakingText.trim());
    if (o.issues && o.issues.trim()) o.issues.split(/[\s,]+/).filter(Boolean).forEach((x) => foot.push((o.closes ? 'Closes ' : 'Refs ') + (/^\d+$/.test(x) ? '#' + x : x)));
    if (foot.length) parts.push(foot.join('\n'));
    return parts.join('\n\n');
  };
  C.branchName = (o) => {
    o = Object.assign({ prefix: 'feature', sep: '/', max: 60, lower: true }, o);
    let d = String(o.desc || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (o.lower) d = d.toLowerCase();
    d = d.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    const t = String(o.ticket || '').trim().replace(/[^A-Za-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
    let name = (o.prefix ? o.prefix + o.sep : '') + (t ? (o.lower ? t.toLowerCase() : t.toUpperCase()) + (d ? '-' : '') : '') + d;
    if (name.length > o.max) name = name.slice(0, o.max).replace(/-[^-]*$/, '').replace(/[-/]+$/, '');
    return name;
  };
  C.checkRef = (n) => {
    const bad = [];
    if (!n) bad.push('It is empty.');
    if (/(^|\/)\./.test(n)) bad.push('No part may start with a dot.');
    if (/\.\./.test(n)) bad.push('It cannot contain “..”.');
    if (/[\x00-\x20\x7f~^:?*[\\]/.test(n)) bad.push('It cannot contain spaces or any of ~ ^ : ? * [ \\.');
    if (/\/$|^\/|\/\//.test(n)) bad.push('No slash at the start or end, and no double slashes.');
    if (/\.lock$|\.lock\//.test(n)) bad.push('No part may end in .lock.');
    if (/\.$/.test(n)) bad.push('It cannot end with a dot.');
    if (/@\{/.test(n) || n === '@') bad.push('It cannot contain “@{” or be just “@”.');
    if (/^-/.test(n)) bad.push('Starting with - confuses many git commands.');
    return bad;
  };

  /* ================= SemVer ================= */
  const SV = /^\s*[v=]?\s*(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?\s*$/;
  C.semverParse = (s) => { const m = String(s).match(SV); if (!m) return null; return { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ? m[4].split('.') : [], build: m[5] ? m[5].split('.') : [], version: m[1] + '.' + m[2] + '.' + m[3] + (m[4] ? '-' + m[4] : '') }; };
  C.semverWhy = (s) => {
    const t = String(s).trim();
    if (!/^[v=]?\d+\.\d+\.\d+/.test(t)) return 'A version needs three numbers: MAJOR.MINOR.PATCH, like 1.4.2.';
    if (/(^|\.)0\d/.test(t.split(/[-+]/)[0])) return 'Numbers cannot have leading zeros (use 1.2.3, not 01.2.3).';
    return 'The part after - (pre-release) or + (build) may use only letters, digits, dots and hyphens, with no empty parts or leading zeros in numbers.';
  };
  const cmpId = (a, b) => { const na = /^\d+$/.test(a), nb = /^\d+$/.test(b); if (na && nb) return Math.sign(+a - +b); if (na) return -1; if (nb) return 1; return a < b ? -1 : a > b ? 1 : 0; };
  C.semverCompare = (a, b) => {
    const x = typeof a === 'string' ? C.semverParse(a) : a, y = typeof b === 'string' ? C.semverParse(b) : b;
    for (const k of ['major', 'minor', 'patch']) if (x[k] !== y[k]) return Math.sign(x[k] - y[k]);
    if (!x.pre.length && !y.pre.length) return 0; if (!x.pre.length) return 1; if (!y.pre.length) return -1;
    for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) { if (x.pre[i] == null) return -1; if (y.pre[i] == null) return 1; const c = cmpId(x.pre[i], y.pre[i]); if (c) return c; }
    return 0;
  };
  C.semverInc = (s, kind, id) => {
    const v = C.semverParse(s); if (!v) return null; id = (id || '').trim();
    const pre = (base) => base + '-' + (id ? id + '.0' : '0');
    const core = (M, m, p) => M + '.' + m + '.' + p;
    switch (kind) {
      case 'major': return v.pre.length && v.minor === 0 && v.patch === 0 ? core(v.major, 0, 0) : core(v.major + 1, 0, 0);
      case 'minor': return v.pre.length && v.patch === 0 ? core(v.major, v.minor, 0) : core(v.major, v.minor + 1, 0);
      case 'patch': return v.pre.length ? core(v.major, v.minor, v.patch) : core(v.major, v.minor, v.patch + 1);
      case 'premajor': return pre(core(v.major + 1, 0, 0));
      case 'preminor': return pre(core(v.major, v.minor + 1, 0));
      case 'prepatch': return pre(core(v.major, v.minor, v.patch + 1));
      case 'prerelease': {
        if (!v.pre.length) return pre(core(v.major, v.minor, v.patch + 1));
        const p = v.pre.slice();
        if (id && p[0] !== id) return core(v.major, v.minor, v.patch) + '-' + id + '.0';
        let i = p.length - 1; while (i >= 0 && !/^\d+$/.test(p[i])) i--;
        if (i < 0) p.push('0'); else p[i] = String(+p[i] + 1);
        return core(v.major, v.minor, v.patch) + '-' + p.join('.');
      }
    }
    return null;
  };
  // Ranges: npm style (^ ~ x * < <= > >= = hyphen ||).
  const xr = (s) => { const m = String(s).trim().replace(/^[v=]/, '').match(/^(\*|x|X|\d+)(?:\.(\*|x|X|\d+))?(?:\.(\*|x|X|\d+))?(?:-([\w.-]+))?(?:\+[\w.-]+)?$/); if (!m) return null; const w = (x) => x == null || /^[*xX]$/.test(x) ? null : +x; return { M: w(m[1]), m: w(m[2]), p: w(m[3]), pre: m[4] || '' }; };
  const vs = (M, m, p, pre) => M + '.' + m + '.' + p + (pre ? '-' + pre : '');
  function comparators(r) {
    r = r.trim(); if (r === '' || r === '*' || /^[xX]$/.test(r)) return [['>=', '0.0.0']];
    const hy = r.match(/^(\S+)\s+-\s+(\S+)$/);
    if (hy) { const a = xr(hy[1]), b = xr(hy[2]); if (!a || !b) throw new Error('Bad range: ' + r); const lo = ['>=', vs(a.M || 0, a.m || 0, a.p || 0, a.pre)]; const hi = b.p != null ? ['<=', vs(b.M, b.m, b.p, b.pre)] : b.m != null ? ['<', vs(b.M, b.m + 1, 0, '0')] : ['<', vs(b.M + 1, 0, 0, '0')]; return [lo, hi]; }
    const out = [];
    for (const part of r.replace(/(<=|>=|<|>|=|\^|~>?)\s+/g, '$1').split(/\s+/)) {
      const m = part.match(/^(<=|>=|<|>|=|\^|~>?)?(.*)$/); const op = m[1] || '', x = xr(m[2]);
      if (!x) throw new Error('“' + part + '” is not a version or range.');
      const { M, m: mi, p, pre } = x;
      if (op === '^') {
        if (M == null) out.push(['>=', '0.0.0']);
        else if (M > 0 || mi == null) out.push(['>=', vs(M, mi || 0, p || 0, pre)], ['<', vs(M + 1, 0, 0, '0')]);
        else if (mi > 0 || p == null) out.push(['>=', vs(0, mi, p || 0, pre)], ['<', vs(0, mi + 1, 0, '0')]);
        else out.push(['>=', vs(0, 0, p, pre)], ['<', vs(0, 0, p + 1, '0')]);
      } else if (op === '~' || op === '~>') {
        if (M == null) out.push(['>=', '0.0.0']); else if (mi == null) out.push(['>=', vs(M, 0, 0, '')], ['<', vs(M + 1, 0, 0, '0')]); else out.push(['>=', vs(M, mi, p || 0, pre)], ['<', vs(M, mi + 1, 0, '0')]);
      } else if (M == null) out.push(['>=', '0.0.0']);
      else if (mi == null || p == null) {
        const lo = vs(M, mi || 0, 0, ''), hi = mi == null ? vs(M + 1, 0, 0, '0') : vs(M, mi + 1, 0, '0');
        if (op === '' || op === '=') out.push(['>=', lo], ['<', hi]); else if (op === '>') out.push(['>=', hi]); else if (op === '>=') out.push(['>=', lo]); else if (op === '<') out.push(['<', lo]); else if (op === '<=') out.push(['<', hi]);
      } else out.push([op || '=', vs(M, mi, p, pre)]);
    }
    return out;
  }
  C.semverRange = (range) => String(range).split('||').map((r) => comparators(r));
  C.semverSatisfies = (version, range, includePre) => {
    const v = C.semverParse(version); if (!v) return false;
    return C.semverRange(range).some((set) => {
      const ok = set.every(([op, c]) => { const k = C.semverCompare(v, C.semverParse(c)); return op === '>=' ? k >= 0 : op === '>' ? k > 0 : op === '<' ? k < 0 : op === '<=' ? k <= 0 : k === 0; });
      if (!ok || !v.pre.length || includePre) return ok;
      // A pre-release only matches if a comparator in the set has a pre-release on the same core version.
      return set.some(([op, c]) => { const x = C.semverParse(c); return x.pre.length && !(x.pre.length === 1 && x.pre[0] === '0' && op === '<') && x.major === v.major && x.minor === v.minor && x.patch === v.patch; });
    });
  };
  C.semverRangeText = (range) => C.semverRange(range).map((set) => set.map(([op, c]) => op + c.replace(/-0$/, '-0')).join(' ')).join('  or  ');

  /* ================= IP maths ================= */
  C.ip4Parse = (s) => {
    s = String(s).trim();
    if (/^\d+$/.test(s) && +s <= 0xFFFFFFFF) return +s >>> 0;
    if (/^0x[0-9a-f]{1,8}$/i.test(s)) return parseInt(s, 16) >>> 0;
    if (/^[01]{32}$/.test(s.replace(/[.\s]/g, '')) && /^[01.\s]+$/.test(s)) return parseInt(s.replace(/[.\s]/g, ''), 2) >>> 0;
    const p = s.split('.');
    if (p.length !== 4) throw new Error('“' + s + '” is not an IPv4 address.');
    let n = 0;
    for (const x of p) { const v = /^0x[0-9a-f]+$/i.test(x) ? parseInt(x, 16) : /^\d+$/.test(x) ? +x : NaN; if (!(v >= 0 && v <= 255)) throw new Error('“' + x + '” must be 0 to 255.'); n = n * 256 + v; }
    return n >>> 0;
  };
  C.ip4Str = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
  const maskOf = (pre) => pre === 0 ? 0 : (0xFFFFFFFF << (32 - pre)) >>> 0;
  C.prefixFromMask = (s) => { const m = C.ip4Parse(s); const inv = (~m) >>> 0; if ((inv & (inv + 1)) !== 0) throw new Error(s + ' is not a valid subnet mask.'); let c = 0; for (let x = m; x; x = (x << 1) >>> 0) c++; return c; };
  C.ip4Cidr = (s) => {
    s = String(s).trim(); let ip = s, pre = 32;
    const m = s.match(/^(.+?)\s*(?:\/\s*(\d{1,2})|\s+(\d+\.\d+\.\d+\.\d+))$/);
    if (m) { ip = m[1]; pre = m[2] != null ? +m[2] : C.prefixFromMask(m[3]); }
    if (pre > 32) throw new Error('A prefix is 0 to 32.');
    const a = C.ip4Parse(ip), mask = maskOf(pre), net = (a & mask) >>> 0, bc = (net | (~mask >>> 0)) >>> 0;
    const size = 2 ** (32 - pre);
    const first = pre >= 31 ? net : net + 1, last = pre >= 31 ? bc : bc - 1;
    const o1 = a >>> 24;
    const kind = (net & 0xFF000000) === 0x0A000000 || (a & 0xFFF00000) >>> 0 === 0xAC100000 || (a & 0xFFFF0000) >>> 0 === 0xC0A80000 ? 'Private' : o1 === 127 ? 'Loopback' : (a & 0xFFFF0000) >>> 0 === 0xA9FE0000 ? 'Link-local' : (a & 0xFFC00000) >>> 0 === 0x64400000 ? 'Carrier-grade NAT (shared)' : o1 >= 224 && o1 <= 239 ? 'Multicast' : o1 >= 240 ? 'Reserved' : o1 === 0 ? '“This network”' : /^(192\.0\.2|198\.51\.100|203\.0\.113)\./.test(C.ip4Str(a)) ? 'Documentation' : 'Public';
    return { ip: C.ip4Str(a), prefix: pre, mask: C.ip4Str(mask), wildcard: C.ip4Str(~mask >>> 0), network: C.ip4Str(net), broadcast: C.ip4Str(bc), first: C.ip4Str(first), last: C.ip4Str(last), size, hosts: pre >= 31 ? size : Math.max(0, size - 2), cls: o1 < 128 ? 'A' : o1 < 192 ? 'B' : o1 < 224 ? 'C' : o1 < 240 ? 'D (multicast)' : 'E (reserved)', kind, netInt: net, bcInt: bc, binMask: (mask >>> 0).toString(2).padStart(32, '0').replace(/(.{8})(?!$)/g, '$1.'), binIp: (a >>> 0).toString(2).padStart(32, '0').replace(/(.{8})(?!$)/g, '$1.') };
  };
  C.cidrSplit = (s, newPrefix, limit) => {
    const c = C.ip4Cidr(s); limit = limit || 4096;
    if (newPrefix < c.prefix || newPrefix > 32) throw new Error('The new prefix must be between /' + c.prefix + ' and /32.');
    const step = 2 ** (32 - newPrefix), count = 2 ** (newPrefix - c.prefix), out = [];
    for (let i = 0; i < Math.min(count, limit); i++) out.push(C.ip4Cidr(C.ip4Str(c.netInt + i * step) + '/' + newPrefix));
    return { total: count, list: out };
  };
  C.rangeToCidrs = (a, b) => {
    let lo = C.ip4Parse(a), hi = C.ip4Parse(b); if (lo > hi) [lo, hi] = [hi, lo];
    const out = [];
    while (lo <= hi) {
      let size = 32; // largest block that starts at lo and fits
      while (size > 0) { const pre = size - 1, blk = 2 ** (32 - pre); if (lo % blk !== 0 || lo + blk - 1 > hi) break; size = pre; }
      out.push(C.ip4Str(lo) + '/' + size); lo += 2 ** (32 - size);
      if (lo > 0xFFFFFFFF) break;
    }
    return out;
  };
  C.ip6Parse = (s) => {
    s = String(s).trim().replace(/^\[|\]$/g, '').replace(/%.*$/, '');
    let v4 = null; const m4 = s.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
    if (m4) { v4 = C.ip4Parse(m4[2]); s = m4[1] + (v4 >>> 16).toString(16) + ':' + (v4 & 0xFFFF).toString(16); }
    const dbl = s.split('::'); if (dbl.length > 2) throw new Error('“::” can appear only once.');
    const head = dbl[0] ? dbl[0].split(':') : [], tail = dbl.length === 2 && dbl[1] ? dbl[1].split(':') : [];
    const fill = dbl.length === 2 ? 8 - head.length - tail.length : 0;
    if (dbl.length === 2 && fill < 1) throw new Error('Too many groups for “::”.');
    const groups = head.concat(Array(fill).fill('0'), tail);
    if (groups.length !== 8) throw new Error('An IPv6 address has 8 groups of hex digits.');
    let n = 0n; for (const g of groups) { if (!/^[0-9a-f]{1,4}$/i.test(g)) throw new Error('“' + g + '” is not a group of 1 to 4 hex digits.'); n = (n << 16n) | BigInt(parseInt(g, 16)); }
    return n;
  };
  C.ip6Groups = (n) => Array.from({ length: 8 }, (_, i) => Number((n >> BigInt(112 - i * 16)) & 0xFFFFn));
  C.ip6Full = (n) => C.ip6Groups(n).map((g) => g.toString(16).padStart(4, '0')).join(':');
  C.ip6Short = (n) => {
    const g = C.ip6Groups(n); let best = -1, len = 0;
    for (let i = 0; i < 8;) { if (g[i] !== 0) { i++; continue; } let j = i; while (j < 8 && g[j] === 0) j++; if (j - i > len && j - i > 1) { best = i; len = j - i; } i = j; }
    const hx = g.map((x) => x.toString(16));
    if ((n >> 32n) === 0xFFFFn) return '::ffff:' + C.ip4Str(Number(n & 0xFFFFFFFFn));
    if (best < 0) return hx.join(':');
    return hx.slice(0, best).join(':') + '::' + hx.slice(best + len).join(':');
  };
  C.ip6Info = (s) => {
    let pre = 128; const m = String(s).trim().match(/^(.+)\/(\d{1,3})$/); if (m) { s = m[1]; pre = +m[2]; }
    if (pre > 128) throw new Error('An IPv6 prefix is 0 to 128.');
    const n = C.ip6Parse(s), all = (1n << 128n) - 1n, mask = pre === 0 ? 0n : (all << BigInt(128 - pre)) & all, net = n & mask, last = net | (~mask & all);
    const t = (p, len) => (n >> BigInt(128 - len)) === p;
    const kind = n === 1n ? 'Loopback (::1)' : n === 0n ? 'Unspecified (::)' : t(0xFFFFn, 96) ? 'IPv4-mapped' : t(0xFE80n >> 6n, 10) ? 'Link-local' : t(0xFCn >> 1n, 7) ? 'Unique local (private)' : t(0xFFn, 8) ? 'Multicast' : t(0x20010DB8n, 32) ? 'Documentation' : t(0x2002n, 16) ? '6to4' : t(1n, 3) ? 'Global unicast' : 'Reserved or other';
    const size = 1n << BigInt(128 - pre);
    return { full: C.ip6Full(n), short: C.ip6Short(n), prefix: pre, network: C.ip6Short(net) + '/' + pre, first: C.ip6Short(net), last: C.ip6Short(last), size, kind, mask: C.ip6Short(mask), ptr: C.ip6Full(n).replace(/:/g, '').split('').reverse().join('.') + '.ip6.arpa', binary: n.toString(2).padStart(128, '0').replace(/(.{16})(?!$)/g, '$1 ') };
  };
  C.bigCount = (b) => { const s = b.toString(); if (s.length <= 15) return Number(b).toLocaleString('en-US'); return '2^' + (s.length ? Math.round(Math.log2(Number(b))) : 0) + ' (about ' + Number(b).toExponential(2) + ')'; };

  /* ================= chmod ================= */
  C.chmodParse = (s) => {
    s = String(s).trim();
    if (/^[0-7]{3,4}$/.test(s)) return parseInt(s, 8);
    const sym = s.replace(/^[-dlbcps](?=[r-][w-])/, '');
    if (/^([r-][w-][xsS-]){2}[r-][w-][xtT-]$/.test(sym)) {
      let n = 0; const c = sym.split('');
      [[0, 0o400], [1, 0o200], [3, 0o40], [4, 0o20], [6, 0o4], [7, 0o2]].forEach(([i, b]) => { if (c[i] !== '-') n |= b; });
      [[2, 0o100, 0o4000, 's'], [5, 0o10, 0o2000, 's'], [8, 0o1, 0o1000, 't']].forEach(([i, b, sp, l]) => { if (c[i] === 'x') n |= b; else if (c[i] === l) n |= b | sp; else if (c[i] === l.toUpperCase()) n |= sp; });
      return n;
    }
    if (/^[ugoa]*[+=-][rwxst]*(,[ugoa]*[+=-][rwxst]*)*$/.test(s)) {
      let n = 0;
      for (const part of s.split(',')) {
        const m = part.match(/^([ugoa]*)([+=-])([rwxst]*)$/); const who = m[1] === '' || m[1].includes('a') ? 'ugo' : m[1];
        let bits = 0;
        for (const w of who) { const sh = w === 'u' ? 6 : w === 'g' ? 3 : 0; for (const p of m[3]) { if (p === 'r') bits |= 4 << sh; if (p === 'w') bits |= 2 << sh; if (p === 'x') bits |= 1 << sh; if (p === 's' && w === 'u') bits |= 0o4000; if (p === 's' && w === 'g') bits |= 0o2000; if (p === 't') bits |= 0o1000; } }
        const clear = [...who].reduce((a, w) => a | (7 << (w === 'u' ? 6 : w === 'g' ? 3 : 0)), 0);
        if (m[2] === '+') n |= bits; else if (m[2] === '-') n &= ~bits; else n = (n & ~clear) | bits;
      }
      return n;
    }
    throw new Error('Type a number like 755, letters like rwxr-xr-x, or a change like u=rwx,go=rx.');
  };
  C.chmodInfo = (n) => {
    const tri = (v, sp, l) => (v & 4 ? 'r' : '-') + (v & 2 ? 'w' : '-') + (sp ? (v & 1 ? l : l.toUpperCase()) : (v & 1 ? 'x' : '-'));
    const u = (n >> 6) & 7, g = (n >> 3) & 7, o = n & 7;
    const sym = tri(u, n & 0o4000, 's') + tri(g, n & 0o2000, 's') + tri(o, n & 0o1000, 't');
    const words = (v) => [v & 4 && 'read', v & 2 && 'write', v & 1 && 'run'].filter(Boolean).join(', ') || 'nothing';
    const oct = (n & 0o7000 ? (n >> 9).toString(8) : '') + [u, g, o].join('');
    const warn = [];
    if (o & 2) warn.push('Everyone can change this. That is rarely what you want.');
    if (n & 0o4000) warn.push('setuid: runs as the file’s owner.');
    if (n & 0o2000) warn.push('setgid: runs as the group, or new files in a folder take its group.');
    if (n & 0o1000) warn.push('sticky: in a shared folder, only owners can delete their files.');
    return { octal: oct, symbolic: sym, owner: words(u), group: words(g), others: words(o), command: 'chmod ' + oct + ' file', u, g, o, warn };
  };

  /* ================= cron ================= */
  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], DOW = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MACROS = { '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *' };
  function cronField(src, lo, hi, names, label) {
    const set = new Set(); src = src.toLowerCase();
    const num = (x) => { const i = names ? names.indexOf(x.slice(0, 3)) : -1; const v = i >= 0 ? i + (lo === 1 ? 1 : 0) : /^\d+$/.test(x) ? +x : NaN; if (!(v >= lo && v <= (label === 'weekday' ? 7 : hi))) throw new Error('“' + x + '” is out of range for ' + label + ' (' + lo + '–' + hi + ').'); return label === 'weekday' && v === 7 ? 0 : v; };
    for (const part of src.split(',')) {
      const m = part.match(/^(\*|[a-z0-9]+(?:-[a-z0-9]+)?)(?:\/(\d+))?$/); if (!m) throw new Error('“' + part + '” is not understood in the ' + label + ' field.');
      const step = m[2] ? +m[2] : 1; if (!step) throw new Error('A step of 0 is not allowed.');
      let a = lo, b = hi;
      if (m[1] !== '*') { const r = m[1].split('-'); a = num(r[0]); b = r[1] != null ? num(r[1]) : (m[2] ? hi : a); if (label === 'weekday' && r[1] === '7') b = 6, set.add(0); }
      if (a > b) throw new Error('The range ' + m[1] + ' runs backwards.');
      for (let v = a; v <= b; v += step) set.add(v);
    }
    return { set, star: src === '*', src };
  }
  C.cronParse = (expr) => {
    const raw = String(expr).trim().replace(/\s+/g, ' ');
    if (/^@reboot$/i.test(raw)) return { reboot: true, raw };
    const e = MACROS[raw.toLowerCase()] || raw;
    const f = e.split(' ');
    if (f.length === 6) f.shift(); // allow a leading seconds field: treat as minutes-level
    if (f.length !== 5) throw new Error('A cron line has 5 parts: minute hour day-of-month month weekday.');
    return { raw, min: cronField(f[0], 0, 59, null, 'minute'), hour: cronField(f[1], 0, 23, null, 'hour'), dom: cronField(f[2], 1, 31, null, 'day of month'), mon: cronField(f[3], 1, 12, MON, 'month'), dow: cronField(f[4], 0, 6, DOW, 'weekday'), seconds: e.split(' ').length === 6 };
  };
  const list = (a) => a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const pad2 = (n) => String(n).padStart(2, '0');
  C.cronDescribe = (c) => {
    if (c.reboot) return 'Once, each time the computer starts.';
    const mins = [...c.min.set].sort((a, b) => a - b), hrs = [...c.hour.set].sort((a, b) => a - b);
    const stepOf = (f) => { const m = f.src.match(/^\*\/(\d+)$/); return m ? +m[1] : 0; };
    let when;
    if (c.min.star && c.hour.star) when = 'Every minute';
    else if (stepOf(c.min) && c.hour.star) when = 'Every ' + stepOf(c.min) + ' minutes';
    else if (c.hour.star) when = 'At minute ' + list(mins.map(String)) + ' of every hour';
    else if (c.min.star) when = 'Every minute during hour ' + list(hrs.map((h) => pad2(h) + ':00–' + pad2(h) + ':59'));
    else if (mins.length * hrs.length <= 6) when = 'At ' + list(hrs.flatMap((h) => mins.map((m) => pad2(h) + ':' + pad2(m))));
    else when = 'At minute ' + list(mins.map(String)) + ' past ' + (stepOf(c.hour) ? 'every ' + stepOf(c.hour) + ' hours' : 'hour ' + list(hrs.map(String)));
    const parts = [when];
    const dom = [...c.dom.set].sort((a, b) => a - b), dow = [...c.dow.set].sort((a, b) => a - b), mon = [...c.mon.set].sort((a, b) => a - b);
    const days = [];
    if (!c.dom.star) days.push('on day ' + list(dom.map(String)) + ' of the month');
    if (!c.dow.star) days.push((dow.join() === '1,2,3,4,5' ? 'on weekdays (Monday to Friday)' : dow.join() === '0,6' ? 'on weekends' : 'on ' + list(dow.map((d) => DAY_NAMES[d]))));
    if (days.length) parts.push(days.join(' or '));
    if (!c.mon.star) parts.push('in ' + list(mon.map((m) => MONTH_NAMES[m - 1])));
    return parts.join(', ') + '.' + (!c.dom.star && !c.dow.star ? ' When both a day of month and a weekday are set, cron runs on either one.' : '');
  };
  C.cronNext = (c, from, n) => {
    const out = []; if (c.reboot) return out;
    const d = new Date(from.getTime()); d.setSeconds(0, 0); d.setMinutes(d.getMinutes() + 1);
    const dayOk = (x) => { const a = c.dom.set.has(x.getDate()), b = c.dow.set.has(x.getDay()); if (c.dom.star && c.dow.star) return true; if (c.dom.star) return b; if (c.dow.star) return a; return a || b; };
    let guard = 0;
    while (out.length < n && guard++ < 200000) {
      if (!c.mon.set.has(d.getMonth() + 1)) { d.setMonth(d.getMonth() + 1, 1); d.setHours(0, 0, 0, 0); continue; }
      if (!dayOk(d)) { d.setDate(d.getDate() + 1); d.setHours(0, 0, 0, 0); continue; }
      if (!c.hour.set.has(d.getHours())) { d.setHours(d.getHours() + 1, 0, 0, 0); continue; }
      if (!c.min.set.has(d.getMinutes())) { d.setMinutes(d.getMinutes() + 1, 0, 0); continue; }
      out.push(new Date(d.getTime())); d.setMinutes(d.getMinutes() + 1, 0, 0);
    }
    return out;
  };
  C.CRON_PRESETS = [['*/5 * * * *', 'Every 5 minutes'], ['0 * * * *', 'Every hour'], ['0 9 * * *', 'Every day at 9:00'], ['30 8 * * 1-5', 'Weekdays at 8:30'], ['0 0 * * 0', 'Sundays at midnight'], ['0 0 1 * *', 'First of each month'], ['0 */6 * * *', 'Every 6 hours'], ['15 14 1 1,7 *', '14:15 on 1 January and 1 July']];

  /* ================= IDs and ASCII ================= */
  C.NANO_ALPHABETS = { url: 'useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict', alnum: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', lower: '0123456789abcdefghijklmnopqrstuvwxyz', hex: '0123456789abcdef', numbers: '0123456789', nolook: '346789ABCDEFGHJKLMNPQRTUVWXYabcdefghijkmnpqrtwxyz' };
  C.nanoid = (size, alphabet, rand) => {
    const a = Array.from(new Set(Array.from(alphabet))); if (a.length < 2) throw new Error('Use at least 2 different characters.');
    if (a.length > 256) throw new Error('Use 256 characters or fewer.');
    const mask = (2 << Math.floor(Math.log2(a.length - 1))) - 1, step = Math.ceil(1.6 * mask * size / a.length);
    let id = ''; const R = rand || ((k) => crypto.getRandomValues(new Uint8Array(k)));
    while (true) { const bytes = R(step); for (let i = 0; i < step; i++) { const x = bytes[i] & mask; if (x < a.length) { id += a[x]; if (id.length === size) return id; } } }
  };
  C.collisionCount = (alphabetLen, size, p) => Math.sqrt(2 * Math.log(1 / (1 - (p || 0.01)))) * Math.exp(size * Math.log(alphabetLen) / 2);
  C.ASCII_NAMES = ['NUL Null', 'SOH Start of heading', 'STX Start of text', 'ETX End of text', 'EOT End of transmission', 'ENQ Enquiry', 'ACK Acknowledge', 'BEL Bell', 'BS Backspace', 'HT Horizontal tab', 'LF Line feed (new line)', 'VT Vertical tab', 'FF Form feed', 'CR Carriage return', 'SO Shift out', 'SI Shift in', 'DLE Data link escape', 'DC1 Device control 1 (XON)', 'DC2 Device control 2', 'DC3 Device control 3 (XOFF)', 'DC4 Device control 4', 'NAK Negative acknowledge', 'SYN Synchronous idle', 'ETB End of block', 'CAN Cancel', 'EM End of medium', 'SUB Substitute', 'ESC Escape', 'FS File separator', 'GS Group separator', 'RS Record separator', 'US Unit separator'];
  C.asciiRows = () => Array.from({ length: 128 }, (_, i) => { const ctl = i < 32 ? C.ASCII_NAMES[i].split(' ') : i === 127 ? ['DEL', 'Delete'] : null; return { dec: i, hex: i.toString(16).toUpperCase().padStart(2, '0'), oct: i.toString(8).padStart(3, '0'), bin: i.toString(2).padStart(8, '0'), ch: ctl ? ctl[0] : i === 32 ? 'Space' : String.fromCharCode(i), name: ctl ? ctl.slice(1).join(' ') : i === 32 ? 'Space' : /[A-Z]/.test(String.fromCharCode(i)) ? 'Capital ' + String.fromCharCode(i) : /[a-z]/.test(String.fromCharCode(i)) ? 'Small ' + String.fromCharCode(i) : /\d/.test(String.fromCharCode(i)) ? 'Digit ' + String.fromCharCode(i) : 'Symbol', html: ctl ? '' : '&#' + i + ';', control: !!ctl }; });
})(typeof window !== 'undefined' ? (window.PW = window.PW || {}) : (globalThis.PW = globalThis.PW || {}));
