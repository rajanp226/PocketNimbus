/* Security kit: shared code for the Security tools (passwords, passphrases, PINs, random strings and
 * secrets, hashes, Base64, UUIDs, TOTP codes, text encryption, JWTs, SSH, RSA and other key pairs,
 * and a text redactor). Everything runs in this browser with the Web Crypto API and
 * crypto.getRandomValues. Only option choices (lengths, character sets and the like) are kept on this
 * device (localStorage pw:sec:*). Passwords, keys, tokens, secrets and text you type are never saved. */
(function (PW) {
  'use strict';
  const enc = new TextEncoder(), dec = new TextDecoder();
  const subtle = () => (typeof crypto !== 'undefined' && crypto.subtle) || null;
  const needSubtle = () => { const s = subtle(); if (!s) throw new Error('This browser only allows this on secure (https) pages. Open the site over https, or use it from the installed app.'); return s; };
  const store = {
    get(k, d) { try { const v = localStorage.getItem('pw:sec:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('pw:sec:' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };

  /* ---------- randomness ---------- */
  function randomBytes(n) {
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i += 65536) crypto.getRandomValues(out.subarray(i, Math.min(n, i + 65536)));
    return out;
  }
  // Uniform integer in [0, n) with rejection sampling, so no value is more likely than another.
  const u32 = new Uint32Array(1);
  function randInt(n) {
    if (n <= 1) return 0;
    const lim = Math.floor(0x100000000 / n) * n;
    for (;;) { crypto.getRandomValues(u32); if (u32[0] < lim) return u32[0] % n; }
  }
  const pick = (chars) => chars[randInt(chars.length)];
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const randomFrom = (chars, len) => { const c = Array.from(chars); let s = ''; for (let i = 0; i < len; i++) s += pick(c); return s; };

  /* ---------- encodings ---------- */
  const toHex = (u8, upper) => { let s = ''; for (const b of u8) s += (b < 16 ? '0' : '') + b.toString(16); return upper ? s.toUpperCase() : s; };
  function fromHex(s) {
    s = String(s).replace(/^0x/i, '').replace(/[\s:-]/g, '');
    if (s.length % 2 || /[^0-9a-f]/i.test(s)) throw new Error('That is not valid hex.');
    const out = new Uint8Array(s.length / 2); for (let i = 0; i < out.length; i++) out[i] = parseInt(s.substr(i * 2, 2), 16); return out;
  }
  function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
  const b64url = (u8) => b64(u8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function fromB64(s) {
    s = String(s).replace(/^data:[^,]*,/, '').replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
    if (/[^A-Za-z0-9+/]/.test(s) || s.length % 4 === 1) throw new Error('That is not valid Base64.');
    const bin = atob(s + '='.repeat((4 - s.length % 4) % 4)), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  function fromB32(s) {
    s = String(s).toUpperCase().replace(/[\s-]/g, '').replace(/=+$/, '');
    if (!s || /[^A-Z2-7]/.test(s)) throw new Error('The secret should be Base32: letters A to Z and digits 2 to 7.');
    const out = []; let bits = 0, val = 0;
    for (const c of s) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
    return new Uint8Array(out);
  }
  function toB32(u8) { let s = '', bits = 0, val = 0; for (const b of u8) { val = (val << 8) | b; bits += 8; while (bits >= 5) { s += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } } if (bits) s += B32[(val << (5 - bits)) & 31]; return s; }
  const wrap = (s, n) => s.replace(new RegExp('(.{' + n + '})', 'g'), '$1\n').replace(/\n$/, '');
  const pem = (label, der) => '-----BEGIN ' + label + '-----\n' + wrap(b64(der), 64) + '\n-----END ' + label + '-----\n';
  function unpem(text) {
    const m = String(text).match(/-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/);
    if (!m) return null;
    if (/Proc-Type:.*ENCRYPTED/.test(m[2])) throw new Error('This key is locked with a passphrase. Remove the passphrase first, or use an unlocked copy.');
    return { label: m[1], der: fromB64(m[2].replace(/^[A-Za-z-]+:.*$/gm, '')) };
  }

  /* ---------- character sets and generators ---------- */
  const SETS = { lower: 'abcdefghijklmnopqrstuvwxyz', upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', digits: '0123456789', symbols: '!@#$%^&*()-_=+[]{};:,.?/~' };
  const SIMILAR = /[Il1|O0o`'"]/g;
  const bitsOf = (pool, len) => len * Math.log2(Math.max(1, pool));
  function strength(bits) {
    return bits < 36 ? { label: 'Weak', tone: 'bad', pct: Math.max(8, bits / 128 * 100) } : bits < 60 ? { label: 'Fair', tone: 'warn', pct: bits / 128 * 100 }
      : bits < 80 ? { label: 'Strong', tone: 'good', pct: bits / 128 * 100 } : { label: 'Very strong', tone: 'good', pct: Math.min(100, bits / 128 * 100) };
  }
  // How long a guesser at 10 billion tries a second would need, on average, to find it.
  function crackTime(bits) {
    const sec = Math.pow(2, bits - 1) / 1e10;
    if (sec < 1) return 'less than a second';
    const units = [['seconds', 60], ['minutes', 60], ['hours', 24], ['days', 365], ['years', 1000], ['thousand years', 1000], ['million years', 1000], ['billion years', 1000]];
    let v = sec;
    for (let i = 0; i < units.length; i++) { if (v < units[i][1] || i === units.length - 1) return (v >= 100 ? Math.round(v).toLocaleString('en') : v.toFixed(v < 10 ? 1 : 0)) + ' ' + units[i][0]; v /= units[i][1]; }
    return 'longer than the universe has existed';
  }

  function passwordPool(o) {
    let pools = ['lower', 'upper', 'digits', 'symbols'].filter((k) => o[k]).map((k) => SETS[k]);
    if (!pools.length) pools = [SETS.lower];
    let ex = new Set(Array.from(String(o.exclude || '')));
    pools = pools.map((p) => Array.from(o.similar ? p.replace(SIMILAR, '') : p).filter((c) => !ex.has(c)).join('')).filter(Boolean);
    if (!pools.length) throw new Error('Every character is excluded. Allow at least one kind of character.');
    return pools;
  }
  function password(o) {
    const len = Math.max(4, Math.min(256, o.length | 0 || 16)), pools = passwordPool(o), all = pools.join('');
    for (let tries = 0; tries < 1000; tries++) {
      const s = randomFrom(all, len);
      if (!o.each || len < pools.length || pools.every((p) => Array.from(p).some((c) => s.includes(c)))) return s;
    }
    return randomFrom(all, len);
  }
  const passwordBits = (o) => bitsOf(passwordPool(o).join('').length, Math.max(4, Math.min(256, o.length | 0 || 16)));

  function passphrase(words, o) {
    const n = Math.max(3, Math.min(20, o.words | 0 || 6));
    let list = Array.from({ length: n }, () => pick(words));
    const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
    list = list.map((w) => o.case === 'title' ? cap(w) : o.case === 'upper' ? w.toUpperCase() : o.case === 'random' ? (randInt(2) ? w.toUpperCase() : w) : w);
    if (o.number) { const i = randInt(n); list[i] = list[i] + randInt(10); }
    if (o.symbol) { const i = randInt(n), s = '!@#$%&*?'; list[i] = list[i] + pick(s); }
    return list.join(o.sep == null ? '-' : o.sep);
  }
  const passphraseBits = (count, o) => { const n = Math.max(3, Math.min(20, o.words | 0 || 6)); return n * Math.log2(count) + (o.case === 'random' ? n : 0) + (o.number ? Math.log2(10 * n) : 0) + (o.symbol ? Math.log2(8 * n) : 0); };

  const COMMON_PINS = ['1234', '1111', '0000', '1212', '7777', '1004', '2000', '4444', '2222', '6969', '9999', '3333', '5555', '6666', '1122', '1313', '8888', '4321', '2001', '1010', '123456', '654321', '111111', '000000', '121212', '112233', '123123', '696969', '159753'];
  function weakPin(p) {
    if (/^(\d)\1+$/.test(p) || COMMON_PINS.includes(p)) return true;
    let up = true, down = true;
    for (let i = 1; i < p.length; i++) { const d = (+p[i] - +p[i - 1] + 10) % 10; if (d !== 1) up = false; if (d !== 9) down = false; }
    if (up || down) return true;
    if (p.length === 4 && /^(19|20)\d\d$/.test(p)) return true; // looks like a year
    if (p.length >= 4 && p.length % 2 === 0 && p.slice(0, p.length / 2) === p.slice(p.length / 2)) return true;
    return false;
  }
  function pins(o) {
    const len = Math.max(3, Math.min(16, o.length | 0 || 4)), n = Math.max(1, Math.min(1000, o.count | 0 || 1));
    if (o.noRepeat && len > 10) throw new Error('A PIN longer than 10 digits must repeat a digit. Turn off "No digit twice" or make it shorter.');
    const out = [], seen = new Set();
    for (let guard = 0; out.length < n && guard < n * 200; guard++) {
      const p = o.noRepeat ? shuffle(SETS.digits.split('')).slice(0, len).join('') : randomFrom(SETS.digits, len);
      if (o.avoidWeak && weakPin(p)) continue;
      if (o.unique && seen.has(p)) continue;
      seen.add(p); out.push(p);
    }
    if (out.length < n) throw new Error('There are not enough different PINs of that length. Ask for fewer or make them longer.');
    return out;
  }

  const CHARSETS = { alnum: SETS.lower + SETS.upper + SETS.digits, letters: SETS.lower + SETS.upper, lower: SETS.lower, upper: SETS.upper, digits: SETS.digits, lowdig: SETS.lower + SETS.digits, hex: '0123456789abcdef', all: SETS.lower + SETS.upper + SETS.digits + SETS.symbols };
  function randomStrings(o) {
    const len = Math.max(1, Math.min(4096, o.length | 0 || 16)), n = Math.max(1, Math.min(1000, o.count | 0 || 1));
    let chars = o.set === 'custom' ? Array.from(new Set(Array.from(String(o.custom || '')))).join('') : CHARSETS[o.set] || CHARSETS.alnum;
    if (o.similar) chars = chars.replace(SIMILAR, '');
    if (!chars) throw new Error('Type the characters to use in "Your characters".');
    const out = [], seen = new Set();
    for (let guard = 0; out.length < n && guard < n * 100; guard++) { const s = randomFrom(chars, len); if (o.unique && seen.has(s)) continue; seen.add(s); out.push(s); }
    if (out.length < n) throw new Error('There are not enough different strings of that length. Make them longer or use more characters.');
    return { list: out, bits: bitsOf(Array.from(chars).length, len), pool: Array.from(chars).length };
  }
  function randomHex(o) {
    const bytes = Math.max(1, Math.min(1024, o.bytes | 0 || 32)), n = Math.max(1, Math.min(1000, o.count | 0 || 1));
    return Array.from({ length: n }, () => { let s = toHex(randomBytes(bytes), o.upper); if (o.sep === ':') s = s.match(/../g).join(':'); else if (o.sep === ' ') s = s.match(/../g).join(' '); return (o.prefix ? '0x' : '') + s; });
  }
  function randomB64(o) {
    const bytes = Math.max(1, Math.min(1024, o.bytes | 0 || 32)), n = Math.max(1, Math.min(1000, o.count | 0 || 1));
    return Array.from({ length: n }, () => { const u = randomBytes(bytes); let s = o.url ? b64url(u) : b64(u); if (o.url && o.pad) s += '='.repeat((4 - s.length % 4) % 4); if (!o.url && !o.pad) s = s.replace(/=+$/, ''); return s; });
  }
  const B62 = SETS.digits + SETS.upper + SETS.lower;
  const DJANGO = 'abcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*(-_=+)';
  const SECRET_KINDS = {
    api: { label: 'API key', name: 'API_KEY', bytes: 32, make: (o) => (o.prefix || '') + randomFrom(B62, Math.ceil(o.bytes * 8 / Math.log2(62))), bits: (o) => Math.ceil(o.bytes * 8 / Math.log2(62)) * Math.log2(62) },
    webhook: { label: 'Webhook signing secret', name: 'WEBHOOK_SECRET', bytes: 32, make: (o) => (o.prefix || '') + b64(randomBytes(o.bytes)), bits: (o) => o.bytes * 8 },
    jwt: { label: 'JWT or HMAC secret', name: 'JWT_SECRET', bytes: 64, make: (o) => b64url(randomBytes(o.bytes)), bits: (o) => o.bytes * 8 },
    session: { label: 'Session or cookie secret', name: 'SESSION_SECRET', bytes: 32, make: (o) => toHex(randomBytes(o.bytes)), bits: (o) => o.bytes * 8 },
    rails: { label: 'Rails secret_key_base (128 hex)', name: 'SECRET_KEY_BASE', bytes: 64, fixed: true, make: () => toHex(randomBytes(64)), bits: () => 512 },
    django: { label: 'Django SECRET_KEY (50 characters)', name: 'SECRET_KEY', bytes: 0, fixed: true, make: () => randomFrom(DJANGO, 50), bits: () => 50 * Math.log2(DJANGO.length) },
    aes: { label: 'AES-256 key (Base64)', name: 'ENCRYPTION_KEY', bytes: 32, fixed: true, make: () => b64(randomBytes(32)), bits: () => 256 },
    custom: { label: 'Your own (pick the encoding)', name: 'SECRET', bytes: 32, make: (o) => (o.prefix || '') + encodeBytes(randomBytes(o.bytes), o.encoding), bits: (o) => o.bytes * 8 },
  };
  function encodeBytes(u8, how) { return how === 'base64' ? b64(u8) : how === 'base64url' ? b64url(u8) : how === 'base32' ? toB32(u8) : toHex(u8); }
  function secret(o) {
    const k = SECRET_KINDS[o.kind] || SECRET_KINDS.api, opt = Object.assign({}, o, { bytes: k.fixed ? k.bytes : Math.max(16, Math.min(128, o.bytes | 0 || k.bytes)) });
    return { value: k.make(opt), bits: k.bits(opt), name: (o.varName || k.name).replace(/[^A-Za-z0-9_]/g, '_') };
  }

  /* ---------- UUIDs ---------- */
  function uuid4() { const b = randomBytes(16); b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80; return fmtUuid(b); }
  function uuid7(ms) {
    const b = randomBytes(16), t = ms == null ? Date.now() : ms;
    const hi = Math.floor(t / 0x100000000), lo = t >>> 0;
    b[0] = (hi >>> 8) & 255; b[1] = hi & 255; b[2] = lo >>> 24; b[3] = (lo >>> 16) & 255; b[4] = (lo >>> 8) & 255; b[5] = lo & 255;
    b[6] = (b[6] & 0x0f) | 0x70; b[8] = (b[8] & 0x3f) | 0x80;
    return fmtUuid(b);
  }
  const fmtUuid = (b) => { const x = toHex(b); return x.slice(0, 8) + '-' + x.slice(8, 12) + '-' + x.slice(12, 16) + '-' + x.slice(16, 20) + '-' + x.slice(20); };
  function uuids(o) {
    const n = Math.max(1, Math.min(10000, o.count | 0 || 1));
    let list = Array.from({ length: n }, () => o.version === 7 ? uuid7() : uuid4());
    if (o.version === 7) list.sort(); // same millisecond: sorted so the list stays in time order
    return list.map((u) => {
      let s = o.hyphens === false ? u.replace(/-/g, '') : u;
      if (o.upper) s = s.toUpperCase();
      return o.wrap === 'braces' ? '{' + s + '}' : o.wrap === 'urn' ? 'urn:uuid:' + s : o.wrap === 'quotes' ? '"' + s + '"' : s;
    });
  }
  function inspectUuid(s) {
    const x = String(s).trim().replace(/^urn:uuid:/i, '').replace(/[{}"]/g, '').replace(/-/g, '').toLowerCase();
    if (!/^[0-9a-f]{32}$/.test(x)) throw new Error('That is not a UUID. A UUID has 32 hex digits, usually in groups of 8-4-4-4-12.');
    const v = parseInt(x[12], 16), varBits = parseInt(x[16], 16);
    const variant = varBits < 8 ? 'NCS (old)' : varBits < 12 ? 'RFC 9562 (standard)' : varBits < 14 ? 'Microsoft (old)' : 'Future use';
    let time = null;
    if (x === '0'.repeat(32)) return { version: 'Nil UUID', variant: '-', time };
    if (x === 'f'.repeat(32)) return { version: 'Max UUID', variant: '-', time };
    if (v === 7) time = new Date(parseInt(x.slice(0, 12), 16));
    if (v === 1 || v === 6) {
      const ts = v === 1 ? BigInt('0x' + x.slice(13, 16) + x.slice(8, 12) + x.slice(0, 8)) : BigInt('0x' + x.slice(0, 12) + x.slice(13, 16));
      time = new Date(Number((ts - 122192928000000000n) / 10000n));
    }
    const names = { 1: 'Version 1 (time and MAC address)', 2: 'Version 2 (DCE security)', 3: 'Version 3 (name, MD5)', 4: 'Version 4 (random)', 5: 'Version 5 (name, SHA-1)', 6: 'Version 6 (sortable time)', 7: 'Version 7 (sortable time and random)', 8: 'Version 8 (custom)' };
    return { version: names[v] || 'Unknown version ' + v, variant, time, canonical: fmtUuid(fromHex(x)) };
  }

  /* ---------- hashes ---------- */
  async function fileKit() { await PW.loadScript('tools/_file-kit.js'); return PW.fileKit; }
  const SHA = { 'SHA-1': 'SHA-1', 'SHA-256': 'SHA-256', 'SHA-384': 'SHA-384', 'SHA-512': 'SHA-512' };
  async function hashBytes(u8, alg, key) {
    if (alg === 'MD5') { if (key) return null; return fromHex((await fileKit()).md5(u8)); }
    const s = needSubtle();
    if (key) { const k = await s.importKey('raw', key, { name: 'HMAC', hash: SHA[alg] }, false, ['sign']); return new Uint8Array(await s.sign('HMAC', k, u8)); }
    return new Uint8Array(await s.digest(SHA[alg], u8));
  }
  async function hashText(text, o) {
    o = o || {};
    const u8 = enc.encode(o.crlf ? String(text).replace(/\r?\n/g, '\r\n') : String(text)), key = o.hmac ? enc.encode(o.key || '') : null;
    const out = [];
    for (const alg of ['MD5', 'SHA-1', 'SHA-256', 'SHA-384', 'SHA-512']) {
      const r = await hashBytes(u8, alg, key);
      out.push({ alg: (o.hmac ? 'HMAC-' : '') + alg, value: r == null ? null : o.format === 'base64' ? b64(r) : toHex(r, o.format === 'HEX') });
    }
    return out;
  }

  /* ---------- text encryption (same format as Encrypt File, so either tool can open it) ---------- */
  const ARMOR = 'POCKETNIMBUS ENCRYPTED TEXT';
  async function encryptText(text, pass) {
    if (!pass) throw new Error('Type a passphrase first.');
    const fk = await fileKit(), blob = await fk.encrypt(enc.encode(String(text)), 'message.txt', pass);
    return '-----BEGIN ' + ARMOR + '-----\n' + wrap(b64(new Uint8Array(await blob.arrayBuffer())), 64) + '\n-----END ' + ARMOR + '-----';
  }
  async function decryptText(armored, pass) {
    if (!pass) throw new Error('Type the passphrase.');
    const body = String(armored).replace(/-----(BEGIN|END) [A-Z ]+-----/g, '').trim();
    if (!body) throw new Error('Paste the encrypted text first.');
    let u8; try { u8 = fromB64(body); } catch (e) { throw new Error('This does not look like text from Encrypt Text. Paste everything from BEGIN to END.'); }
    const fk = await fileKit();
    if (!fk.isEncrypted(u8)) throw new Error('This does not look like text from Encrypt Text. Paste everything from BEGIN to END.');
    const r = await fk.decrypt(u8, pass);
    return { text: dec.decode(r.bytes), name: r.name };
  }

  /* ---------- TOTP (RFC 6238) ---------- */
  function parseOtp(input) {
    const s = String(input || '').trim();
    if (/^otpauth:\/\//i.test(s)) {
      let u; try { u = new URL(s); } catch (e) { throw new Error('That otpauth link is not valid.'); }
      if (u.host.toLowerCase() !== 'totp') throw new Error('This link is for ' + u.host + ' codes. Only time-based (TOTP) codes are supported.');
      const p = u.searchParams, label = decodeURIComponent(u.pathname.replace(/^\//, ''));
      return { secret: p.get('secret') || '', issuer: p.get('issuer') || (label.includes(':') ? label.split(':')[0] : ''), account: label.includes(':') ? label.split(':').slice(1).join(':').trim() : label,
        algorithm: (p.get('algorithm') || '').toUpperCase().replace(/^SHA(\d)/, 'SHA-$1') || null, digits: p.get('digits') ? +p.get('digits') : null, period: p.get('period') ? +p.get('period') : null };
    }
    return { secret: s };
  }
  async function hotp(key, counter, digits, alg) {
    const s = needSubtle(), k = await s.importKey('raw', key, { name: 'HMAC', hash: alg || 'SHA-1' }, false, ['sign']);
    const msg = new Uint8Array(8); let c = counter; for (let i = 7; i >= 0; i--) { msg[i] = c & 255; c = Math.floor(c / 256); }
    const mac = new Uint8Array(await s.sign('HMAC', k, msg)), off = mac[mac.length - 1] & 15;
    const bin = ((mac[off] & 0x7f) << 24) | (mac[off + 1] << 16) | (mac[off + 2] << 8) | mac[off + 3];
    return String(bin % Math.pow(10, digits)).padStart(digits, '0');
  }
  async function totp(secretB32, o) {
    o = o || {};
    const period = o.period || 30, digits = o.digits || 6, t = (o.time == null ? Date.now() : o.time) / 1000, key = fromB32(secretB32);
    if (key.length < 10) throw new Error('This secret is too short. Most sites give at least 16 characters.');
    const counter = Math.floor(t / period);
    return { code: await hotp(key, counter, digits, o.algorithm), next: await hotp(key, counter + 1, digits, o.algorithm), left: period - (t % period), period };
  }

  /* ---------- DER and key formats ---------- */
  function derLen(n) { if (n < 128) return [n]; const b = []; while (n) { b.unshift(n & 255); n >>>= 8; } return [0x80 | b.length].concat(b); }
  function der(tag, ...parts) { const body = concat(parts.map((p) => p instanceof Uint8Array ? p : new Uint8Array(p))); return concat([new Uint8Array([tag].concat(derLen(body.length))), body]); }
  function concat(arr) { const n = arr.reduce((a, b) => a + b.length, 0), out = new Uint8Array(n); let o = 0; for (const a of arr) { out.set(a, o); o += a.length; } return out; }
  function readDer(u8, off) {
    off = off || 0; const tag = u8[off]; let len = u8[off + 1], p = off + 2;
    if (len & 0x80) { const n = len & 0x7f; len = 0; for (let i = 0; i < n; i++) len = len * 256 + u8[p++]; }
    if (p + len > u8.length) throw new Error('This key is damaged or cut short.');
    return { tag, start: p, end: p + len, body: u8.subarray(p, p + len) };
  }
  function derChildren(body) { const out = []; let o = 0; while (o < body.length) { const t = readDer(body, o); out.push(t); o = t.end; } return out; }
  const RSA_OID = new Uint8Array([0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01]);
  const NULL = new Uint8Array([0x05, 0x00]);
  const rsaAlgId = () => der(0x30, RSA_OID, NULL);
  const pkcs8ToPkcs1 = (p8) => derChildren(readDer(p8).body)[2].body; // RSA PrivateKeyInfo -> RSAPrivateKey
  const spkiToPkcs1 = (spki) => derChildren(readDer(spki).body)[1].body.subarray(1); // BIT STRING (skip unused-bits byte)
  const pkcs1ToPkcs8 = (p1) => der(0x30, der(0x02, [0]), rsaAlgId(), der(0x04, p1));
  const pkcs1PubToSpki = (p1) => der(0x30, rsaAlgId(), der(0x03, concat([new Uint8Array([0]), p1])));

  // SSH wire format
  const sshStr = (u8) => { const b = typeof u8 === 'string' ? enc.encode(u8) : u8, out = new Uint8Array(4 + b.length); new DataView(out.buffer).setUint32(0, b.length); out.set(b, 4); return out; };
  const sshU32 = (n) => { const out = new Uint8Array(4); new DataView(out.buffer).setUint32(0, n >>> 0); return out; };
  function sshMpint(u8) { let i = 0; while (i < u8.length - 1 && u8[i] === 0) i++; let b = u8.subarray(i); if (b.length && b[0] & 0x80) b = concat([new Uint8Array([0]), b]); if (b.length === 1 && b[0] === 0) b = new Uint8Array(0); return sshStr(b); }
  async function sshFingerprint(blob) { return 'SHA256:' + b64(new Uint8Array(await needSubtle().digest('SHA-256', blob))).replace(/=+$/, ''); }

  function supportsName(name) { return needSubtle().generateKey(name === 'Ed25519' ? { name: 'Ed25519' } : { name: 'X25519' }, true, name === 'Ed25519' ? ['sign', 'verify'] : ['deriveBits']).then(() => true, () => false); }
  async function genRsa(bits, name, hash) {
    return needSubtle().generateKey({ name: name || 'RSASSA-PKCS1-v1_5', modulusLength: bits, publicExponent: new Uint8Array([1, 0, 1]), hash: hash || 'SHA-256' }, true, name === 'RSA-OAEP' ? ['encrypt', 'decrypt'] : ['sign', 'verify']);
  }
  async function genEd25519() {
    try { return await needSubtle().generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']); }
    catch (e) { throw new Error('This browser cannot make Ed25519 keys yet. Update it (Safari 17, Chrome 137 or Firefox 129 and later can), or pick RSA.'); }
  }

  async function sshKey(o) {
    const s = needSubtle(), comment = String(o.comment || '').replace(/[\r\n]/g, ' ');
    let type, pubBlob, privPart;
    if (o.type === 'ed25519') {
      const kp = await genEd25519(), j = await s.exportKey('jwk', kp.privateKey), pub = fromB64(j.x), seed = fromB64(j.d);
      type = 'ssh-ed25519';
      pubBlob = concat([sshStr(type), sshStr(pub)]);
      privPart = concat([sshStr(type), sshStr(pub), sshStr(concat([seed, pub]))]);
    } else {
      const kp = await genRsa(o.bits || 4096), j = await s.exportKey('jwk', kp.privateKey), m = (k) => sshMpint(fromB64(j[k]));
      type = 'ssh-rsa';
      pubBlob = concat([sshStr(type), m('e'), m('n')]);
      privPart = concat([sshStr(type), m('n'), m('e'), m('d'), m('qi'), m('p'), m('q')]);
    }
    const check = randomBytes(4);
    let inner = concat([check, check, privPart, sshStr(comment)]);
    const pad = []; for (let i = 1; (inner.length + pad.length) % 8; i++) pad.push(i);
    inner = concat([inner, new Uint8Array(pad)]);
    const body = concat([enc.encode('openssh-key-v1\0'), sshStr('none'), sshStr('none'), sshStr(''), sshU32(1), sshStr(pubBlob), sshStr(inner)]);
    return {
      type, publicKey: type + ' ' + b64(pubBlob) + (comment ? ' ' + comment : '') + '\n',
      privateKey: '-----BEGIN OPENSSH PRIVATE KEY-----\n' + wrap(b64(body), 70) + '\n-----END OPENSSH PRIVATE KEY-----\n',
      fingerprint: await sshFingerprint(pubBlob), file: o.type === 'ed25519' ? 'id_ed25519' : 'id_rsa',
    };
  }

  async function rsaKey(o) {
    const s = needSubtle(), kp = await genRsa(o.bits || 2048), p8 = new Uint8Array(await s.exportKey('pkcs8', kp.privateKey)), spki = new Uint8Array(await s.exportKey('spki', kp.publicKey));
    const pkcs1 = o.format === 'pkcs1';
    return {
      privatePem: pkcs1 ? pem('RSA PRIVATE KEY', pkcs8ToPkcs1(p8)) : pem('PRIVATE KEY', p8),
      publicPem: pkcs1 ? pem('RSA PUBLIC KEY', spkiToPkcs1(spki)) : pem('PUBLIC KEY', spki),
      jwkPrivate: await s.exportKey('jwk', kp.privateKey), jwkPublic: await s.exportKey('jwk', kp.publicKey),
      fingerprint: 'SHA256:' + b64(new Uint8Array(await s.digest('SHA-256', spki))).replace(/=+$/, ''),
    };
  }

  const KEY_TYPES = {
    'ec-p256': { label: 'ECDSA P-256 (ES256)', alg: { name: 'ECDSA', namedCurve: 'P-256' }, use: ['sign', 'verify'] },
    'ec-p384': { label: 'ECDSA P-384 (ES384)', alg: { name: 'ECDSA', namedCurve: 'P-384' }, use: ['sign', 'verify'] },
    'ec-p521': { label: 'ECDSA P-521 (ES512)', alg: { name: 'ECDSA', namedCurve: 'P-521' }, use: ['sign', 'verify'] },
    ed25519: { label: 'Ed25519 (EdDSA)', alg: { name: 'Ed25519' }, use: ['sign', 'verify'] },
    x25519: { label: 'X25519 (key agreement)', alg: { name: 'X25519' }, use: ['deriveBits'] },
    'ecdh-p256': { label: 'ECDH P-256 (key agreement)', alg: { name: 'ECDH', namedCurve: 'P-256' }, use: ['deriveBits'] },
    'rsa-2048': { label: 'RSA 2048 (RS256)', alg: { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, use: ['sign', 'verify'] },
    'rsa-4096': { label: 'RSA 4096 (RS256)', alg: { name: 'RSASSA-PKCS1-v1_5', modulusLength: 4096, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, use: ['sign', 'verify'] },
  };
  async function keyPair(type) {
    const t = KEY_TYPES[type] || KEY_TYPES['ec-p256'], s = needSubtle();
    let kp; try { kp = await s.generateKey(t.alg, true, t.use); } catch (e) { throw new Error('This browser cannot make ' + t.label + ' keys. Update it, or pick another type.'); }
    const p8 = new Uint8Array(await s.exportKey('pkcs8', kp.privateKey)), spki = new Uint8Array(await s.exportKey('spki', kp.publicKey));
    const jwkPriv = await s.exportKey('jwk', kp.privateKey), jwkPub = await s.exportKey('jwk', kp.publicKey);
    delete jwkPriv.key_ops; delete jwkPub.key_ops; delete jwkPriv.ext; delete jwkPub.ext;
    const kid = b64url(new Uint8Array(await s.digest('SHA-256', spki))).slice(0, 16);
    jwkPub.kid = kid; jwkPriv.kid = kid;
    return { label: t.label, privatePem: pem('PRIVATE KEY', p8), publicPem: pem('PUBLIC KEY', spki), jwkPrivate: jwkPriv, jwkPublic: jwkPub, kid };
  }

  /* ---------- JWT ---------- */
  const JWT_ALGS = {
    HS256: { kind: 'hmac', hash: 'SHA-256' }, HS384: { kind: 'hmac', hash: 'SHA-384' }, HS512: { kind: 'hmac', hash: 'SHA-512' },
    RS256: { kind: 'rsa', name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, RS384: { kind: 'rsa', name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-384' }, RS512: { kind: 'rsa', name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-512' },
    PS256: { kind: 'rsa', name: 'RSA-PSS', hash: 'SHA-256', salt: 32 }, PS384: { kind: 'rsa', name: 'RSA-PSS', hash: 'SHA-384', salt: 48 }, PS512: { kind: 'rsa', name: 'RSA-PSS', hash: 'SHA-512', salt: 64 },
    ES256: { kind: 'ec', name: 'ECDSA', curve: 'P-256', hash: 'SHA-256', sig: 64 }, ES384: { kind: 'ec', name: 'ECDSA', curve: 'P-384', hash: 'SHA-384', sig: 96 }, ES512: { kind: 'ec', name: 'ECDSA', curve: 'P-521', hash: 'SHA-512', sig: 132 },
    EdDSA: { kind: 'ed', name: 'Ed25519', sig: 64 },
  };
  const TIME_CLAIMS = { exp: 'Expires', nbf: 'Not valid before', iat: 'Issued at', auth_time: 'Signed in at' };
  const CLAIM_NAMES = { iss: 'Issuer', sub: 'Subject', aud: 'Audience', exp: 'Expires', nbf: 'Not valid before', iat: 'Issued at', jti: 'Token ID', azp: 'Authorized party', scope: 'Scope', email: 'Email', name: 'Name', nonce: 'Nonce', auth_time: 'Signed in at', sid: 'Session ID', roles: 'Roles' };
  const HEADER_NAMES = { alg: 'Algorithm', typ: 'Type', kid: 'Key ID', cty: 'Content type', jku: 'Key set URL', x5u: 'Certificate URL', x5t: 'Certificate thumbprint', crit: 'Critical' };
  function decodeJwt(token) {
    const t = String(token || '').trim().replace(/^Bearer\s+/i, '');
    if (!t) throw new Error('Paste a token first.');
    const parts = t.split('.');
    if (parts.length === 5) throw new Error('This token has 5 parts, so it is an encrypted token (JWE). Only signed tokens (JWS, 3 parts) can be read without the key.');
    if (parts.length !== 3) throw new Error('A JWT has 3 parts separated by dots. This has ' + parts.length + '.');
    const part = (i, label) => { let u8; try { u8 = fromB64(parts[i]); } catch (e) { throw new Error('The ' + label + ' is not valid Base64url.'); } try { return JSON.parse(dec.decode(u8)); } catch (e) { throw new Error('The ' + label + ' is not valid JSON.'); } };
    const header = part(0, 'header'), payload = part(1, 'payload');
    let sig = new Uint8Array(0); if (parts[2]) { try { sig = fromB64(parts[2]); } catch (e) { throw new Error('The signature is not valid Base64url.'); } }
    return { token: t, parts, header, payload, signature: sig };
  }
  function jwtStatus(payload, now) {
    now = now == null ? Date.now() / 1000 : now;
    const out = [];
    if (typeof payload.exp === 'number') out.push(payload.exp < now ? { tone: 'bad', text: 'Expired ' + ago(now - payload.exp) + ' ago' } : { tone: 'good', text: 'Expires in ' + ago(payload.exp - now) });
    else out.push({ tone: 'warn', text: 'No expiry (exp), so it never runs out by itself' });
    if (typeof payload.nbf === 'number' && payload.nbf > now) out.push({ tone: 'warn', text: 'Not valid for another ' + ago(payload.nbf - now) });
    if (typeof payload.iat === 'number' && payload.iat > now + 60) out.push({ tone: 'warn', text: 'Issued in the future, so a clock is wrong' });
    return out;
  }
  function ago(sec) {
    sec = Math.abs(sec);
    const u = [['year', 31557600], ['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]];
    for (const [n, s] of u) if (sec >= s || n === 'second') { const v = Math.floor(sec / s); return v + ' ' + n + (v === 1 ? '' : 's'); }
    return '';
  }
  function fmtTime(sec) { const d = new Date(sec * 1000); return isNaN(d) ? String(sec) : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'medium' }) + ' (' + d.toISOString().replace('.000', '') + ')'; }

  async function importJwtKey(alg, keyText, usage, o) {
    const a = JWT_ALGS[alg]; if (!a) throw new Error('The algorithm ' + alg + ' is not supported here.');
    const s = needSubtle();
    if (a.kind === 'hmac') {
      if (!keyText) throw new Error('Type the secret.');
      const raw = o && o.b64 ? fromB64(keyText) : enc.encode(keyText);
      return s.importKey('raw', raw, { name: 'HMAC', hash: a.hash }, false, [usage]);
    }
    const params = a.kind === 'rsa' ? { name: a.name, hash: a.hash } : a.kind === 'ec' ? { name: 'ECDSA', namedCurve: a.curve } : { name: 'Ed25519' };
    const t = String(keyText || '').trim();
    if (!t) throw new Error(usage === 'sign' ? 'Paste the private key (PEM or JWK).' : 'Paste the public key (PEM or JWK).');
    try {
      if (t.startsWith('{')) {
        let j = JSON.parse(t); if (j.keys && j.keys[0]) j = j.keys[0];
        j = Object.assign({}, j); delete j.key_ops; delete j.alg; delete j.use;
        if (usage === 'verify') { delete j.d; delete j.p; delete j.q; delete j.dp; delete j.dq; delete j.qi; }
        return await s.importKey('jwk', j, params, false, [usage]);
      }
      const p = unpem(t); if (!p) throw new Error('fmt');
      if (/CERTIFICATE/.test(p.label)) throw new Error('A certificate was pasted. Paste its public key (BEGIN PUBLIC KEY) instead.');
      if (p.label === 'EC PRIVATE KEY') throw new Error('This is an older EC key format. Convert it with: openssl pkcs8 -topk8 -nocrypt -in key.pem');
      if (p.label === 'ENCRYPTED PRIVATE KEY') throw new Error('This key is locked with a passphrase. Use an unlocked copy.');
      if (usage === 'sign') {
        if (!/PRIVATE KEY/.test(p.label)) throw new Error('This is a public key. Signing needs the private key.');
        return await s.importKey('pkcs8', p.label === 'RSA PRIVATE KEY' ? pkcs1ToPkcs8(p.der) : p.der, params, false, ['sign']);
      }
      if (/PRIVATE KEY/.test(p.label)) throw new Error('This is a private key. Paste the public key to check the signature. Never share the private one.');
      return await s.importKey('spki', p.label === 'RSA PUBLIC KEY' ? pkcs1PubToSpki(p.der) : p.der, params, false, ['verify']);
    } catch (e) {
      if (e.message && e.message !== 'fmt' && !/^(Data|Not|Invalid|Operation)|import|key data|JWK|algorithm|SyntaxError|JSON/i.test(e.message)) throw e;
      throw new Error('This key could not be read for ' + alg + '. Use a PEM key (BEGIN PUBLIC KEY or BEGIN PRIVATE KEY) or a JWK that matches the algorithm.');
    }
  }
  const sigParams = (a) => a.kind === 'hmac' ? 'HMAC' : a.kind === 'rsa' ? (a.name === 'RSA-PSS' ? { name: 'RSA-PSS', saltLength: a.salt } : { name: a.name }) : a.kind === 'ec' ? { name: 'ECDSA', hash: a.hash } : { name: 'Ed25519' };
  async function verifyJwt(token, keyText, o) {
    const d = decodeJwt(token), alg = d.header.alg;
    if (!alg || alg === 'none') return { ok: false, reason: 'This token says alg "none", so it has no signature and anyone could have written it. Never accept one.' };
    const a = JWT_ALGS[alg]; if (!a) return { ok: false, reason: 'The algorithm ' + alg + ' is not supported here.' };
    if (o && o.expect && o.expect !== alg) return { ok: false, reason: 'The token uses ' + alg + ', not ' + o.expect + '.' };
    const key = await importJwtKey(alg, keyText, 'verify', o);
    const ok = await needSubtle().verify(sigParams(a), key, d.signature, enc.encode(d.parts[0] + '.' + d.parts[1]));
    return { ok, reason: ok ? 'The signature matches this ' + (a.kind === 'hmac' ? 'secret' : 'key') + '.' : 'The signature does not match. The ' + (a.kind === 'hmac' ? 'secret' : 'key') + ' is wrong or the token was changed.' };
  }
  async function signJwt(header, payload, keyText, o) {
    const alg = header.alg, a = JWT_ALGS[alg];
    if (!a) throw new Error('Pick a signing algorithm.');
    const key = await importJwtKey(alg, keyText, 'sign', o);
    const input = b64url(enc.encode(JSON.stringify(header))) + '.' + b64url(enc.encode(JSON.stringify(payload)));
    const sig = new Uint8Array(await needSubtle().sign(sigParams(a), key, enc.encode(input)));
    return input + '.' + b64url(sig);
  }
  function inspectJwt(d) {
    const a = JWT_ALGS[d.header.alg], notes = [];
    const alg = d.header.alg;
    if (!alg || alg === 'none') notes.push({ tone: 'bad', text: 'Algorithm "none": the token is not signed. Never trust it.' });
    else if (!a) notes.push({ tone: 'warn', text: 'Algorithm ' + alg + ' is unusual.' });
    else if (a.kind === 'hmac') notes.push({ tone: 'good', text: alg + ': signed with a shared secret (HMAC). The same secret makes and checks it.' });
    else notes.push({ tone: 'good', text: alg + ': signed with a private key. Anyone with the public key can check it.' });
    if (a && a.sig && d.signature.length && d.signature.length !== a.sig) notes.push({ tone: 'bad', text: 'The signature is ' + d.signature.length + ' bytes, but ' + alg + ' signatures are ' + a.sig + '.' });
    if (a && a.kind === 'hmac') { const need = { 'SHA-256': 32, 'SHA-384': 48, 'SHA-512': 64 }[a.hash]; if (d.signature.length && d.signature.length !== need) notes.push({ tone: 'bad', text: 'The signature is ' + d.signature.length + ' bytes, but ' + alg + ' signatures are ' + need + '.' }); }
    if (!d.parts[2]) notes.push({ tone: 'bad', text: 'There is no signature part.' });
    if (d.header.jku || d.header.x5u) notes.push({ tone: 'warn', text: 'The header points to a key URL (jku or x5u). Servers should only fetch keys from addresses they already trust.' });
    if (d.header.kid) notes.push({ tone: 'info', text: 'Key ID (kid): ' + d.header.kid });
    if (d.header.typ && !/^(JWT|at\+jwt|application\/jwt)$/i.test(d.header.typ)) notes.push({ tone: 'info', text: 'Type: ' + d.header.typ });
    for (const s of jwtStatus(d.payload)) notes.push(s);
    if (d.payload.exp && d.payload.iat && d.payload.exp - d.payload.iat > 86400 * 30) notes.push({ tone: 'warn', text: 'It lasts ' + ago(d.payload.exp - d.payload.iat) + '. Long-lived tokens are riskier if they leak.' });
    const sensitive = Object.keys(d.payload).filter((k) => /pass|secret|ssn|card|token|private/i.test(k));
    if (sensitive.length) notes.push({ tone: 'warn', text: 'The payload has fields named ' + sensitive.join(', ') + '. Anyone holding the token can read the payload, so it should not carry secrets.' });
    return notes;
  }

  /* ---------- text redaction ---------- */
  const luhn = (digits) => { let sum = 0, alt = false; for (let i = digits.length - 1; i >= 0; i--) { let n = +digits[i]; if (alt) { n *= 2; if (n > 9) n -= 9; } sum += n; alt = !alt; } return sum % 10 === 0; };
  const REDACT = [
    { id: 'email', label: 'Email addresses', tag: 'EMAIL', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g },
    { id: 'card', label: 'Card numbers', tag: 'CARD', re: /\b\d(?:[ -]?\d){12,18}\b/g, ok: (m) => { const d = m.replace(/\D/g, ''); return d.length >= 13 && d.length <= 19 && luhn(d); } },
    { id: 'iban', label: 'IBANs', tag: 'IBAN', re: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b/g },
    { id: 'ssn', label: 'US Social Security numbers', tag: 'SSN', re: /\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g },
    { id: 'sin', label: 'Canadian SINs', tag: 'SIN', re: /\b\d{3}[ -]?\d{3}[ -]?\d{3}\b/g, ok: (m) => luhn(m.replace(/\D/g, '')) },
    { id: 'phone', label: 'Phone numbers', tag: 'PHONE', re: /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{3}\)\s?|\b\d{3}[\s.-])\d{3}[\s.-]\d{4}\b|\+\d{1,3}(?:[\s.-]?\(?\d{1,4}\)?){2,5}\b/g, ok: (m) => { const n = m.replace(/\D/g, '').length; return n >= 9 && n <= 15; } },
    { id: 'ip', label: 'IP addresses', tag: 'IP', re: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b|\b(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}\b/gi },
    { id: 'url', label: 'Web links', tag: 'URL', re: /\bhttps?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]/g },
    { id: 'date', label: 'Dates (like 1990-04-12 or 12/04/1990)', tag: 'DATE', re: /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/.]\d{1,2}[/.]\d{2,4})\b/g },
  ];
  function findSensitive(text, o) {
    o = o || {}; const hits = [];
    const types = o.types || {};
    REDACT.forEach((r, pri) => {
      if (!types[r.id]) return;
      r.re.lastIndex = 0; let m;
      while ((m = r.re.exec(text))) { if (!m[0]) { r.re.lastIndex++; continue; } if (!r.ok || r.ok(m[0])) hits.push({ start: m.index, end: m.index + m[0].length, type: r.id, tag: r.tag, pri }); }
    });
    const words = String(o.words || '').split(/[\n,]/).map((w) => w.trim()).filter(Boolean);
    for (const w of words) { const re = new RegExp('(?<![\\p{L}\\p{N}])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{N}])', 'giu'); let m; while ((m = re.exec(text))) hits.push({ start: m.index, end: m.index + m[0].length, type: 'word', tag: 'REDACTED', pri: -1 }); }
    if (o.pattern) {
      let re; try { re = new RegExp(o.pattern, 'g' + (o.patternCase ? '' : 'i')); } catch (e) { throw new Error('Your pattern is not a valid regular expression: ' + e.message); }
      let m, guard = 0; while ((m = re.exec(text)) && guard++ < 100000) { if (!m[0]) { re.lastIndex++; continue; } hits.push({ start: m.index, end: m.index + m[0].length, type: 'pattern', tag: 'REDACTED', pri: -1 }); }
    }
    hits.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start) || a.pri - b.pri);
    const out = []; let end = -1;
    for (const h0 of hits) if (h0.start >= end) { out.push(h0); end = h0.end; }
    return out;
  }
  function maskOne(s, how, tag) {
    if (how === 'label') return '[' + tag + ']';
    if (how === 'redacted') return '[REDACTED]';
    if (how === 'block') return s.replace(/\S/g, '█');
    if (how === 'stars') return s.replace(/\S/g, '*');
    if (how === 'last4') { let keep = 4; return Array.from(s).reverse().map((c) => /[A-Za-z0-9]/.test(c) ? (keep-- > 0 ? c : '•') : c).reverse().join(''); }
    return '[REDACTED]';
  }
  function redact(text, o) {
    text = String(text || ''); const hits = findSensitive(text, o);
    let out = '', at = 0; const counts = {};
    for (const x of hits) { out += text.slice(at, x.start) + maskOne(text.slice(x.start, x.end), o.mask || 'label', x.tag); at = x.end; counts[x.type] = (counts[x.type] || 0) + 1; }
    return { text: out + text.slice(at), hits, counts };
  }

  /* ======================================================================
   * UI
   * ====================================================================== */
  const h = (...x) => PW.h(...x);
  function css() {
    if (document.getElementById('sec-css')) return;
    document.head.appendChild(h('style', { id: 'sec-css' }, `
    .sk-card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r-lg); padding: 14px; box-shadow: var(--sh-1); }
    .sk-lab { display: block; font-size: 12.5px; color: var(--muted); margin: 10px 0 4px; }
    .sk-lab:first-child { margin-top: 0; }
    .sk-in { width: 100%; font-size: 16px; }
    textarea.sk-in { min-height: 120px; resize: vertical; line-height: 1.45; }
    .sk-mono { font-family: var(--mono); font-size: 14px; }
    textarea.sk-mono { font-size: 13.5px; }
    .sk-big { font-family: var(--mono); font-size: clamp(18px, 4.6vw, 24px); line-height: 1.35; word-break: break-all; padding: 12px 14px; border-radius: var(--r); background: var(--paper-2, #f6f4ef); border: 1px solid var(--line); min-height: 54px; user-select: all; -webkit-user-select: all; }
    .sk-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-top: 10px; }
    .sk-row .grow { flex: 1; min-width: 0; }
    .sk-list { display: grid; gap: 6px; margin-top: 10px; }
    .sk-item { display: flex; gap: 8px; align-items: center; }
    .sk-item code { flex: 1; min-width: 0; font-family: var(--mono); font-size: 13.5px; background: var(--paper-2, #f6f4ef); border: 1px solid var(--line); border-radius: 10px; padding: 8px 10px; word-break: break-all; user-select: all; -webkit-user-select: all; }
    .sk-meter { height: 8px; border-radius: 4px; background: var(--line); overflow: hidden; margin-top: 10px; }
    .sk-meter i { display: block; height: 100%; border-radius: 4px; transition: width .25s var(--ease); }
    .sk-good { color: var(--pine-ink, #1f6b4f); } .sk-warn { color: var(--ochre-ink, #8a5a00); } .sk-bad { color: #b3261e; } .sk-info { color: var(--muted); }
    .sk-meter .sk-good { background: var(--pine, #2f8f6b); } .sk-meter .sk-warn { background: var(--ochre, #d49a1f); } .sk-meter .sk-bad { background: #c0392b; }
    .sk-meta { color: var(--muted); font-size: 12.5px; margin-top: 8px; line-height: 1.45; }
    .sk-notes { list-style: none; padding: 0; margin: 10px 0 0; display: grid; gap: 6px; font-size: 14px; }
    .sk-notes li { display: flex; gap: 8px; align-items: flex-start; }
    .sk-notes li::before { content: ''; flex: none; width: 8px; height: 8px; border-radius: 50%; margin-top: 6px; background: currentColor; }
    .sk-kv { display: grid; grid-template-columns: minmax(0, 11em) minmax(0, 1fr); gap: 4px 12px; font-size: 14px; margin-top: 8px; }
    .sk-kv dt { color: var(--muted); word-break: break-word; } .sk-kv dd { margin: 0; word-break: break-word; font-family: var(--mono); font-size: 13px; }
    .sk-kv dd small { display: block; font-family: var(--font); color: var(--muted); font-size: 12px; }
    .sk-json { font-family: var(--mono); font-size: 13px; white-space: pre-wrap; word-break: break-word; background: var(--paper-2, #f6f4ef); border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; margin: 6px 0 0; }
    .sk-seg { display: inline-flex; border: 1px solid var(--line); border-radius: 999px; padding: 3px; gap: 2px; background: var(--surface-2); }
    .sk-seg button { border: 0; background: none; padding: 7px 14px; border-radius: 999px; font: inherit; font-size: 14px; cursor: pointer; color: var(--ink-2); min-height: 36px; }
    .sk-seg button.on { background: var(--ink); color: var(--paper, #fff); }
    .sk-opts label.sk-chk { display: flex; gap: 8px; align-items: center; margin: 8px 0; font-size: 14px; }
    .sk-opts .sk-in { margin-bottom: 2px; }
    .sk-opts select.sk-in, .sk-opts input.sk-in { min-height: 40px; }
    .sk-tok { font-family: var(--mono); font-size: 13px; word-break: break-all; line-height: 1.5; }
    .sk-tok .h { color: #c0392b; } .sk-tok .p { color: #6b3fa0; } .sk-tok .s { color: #1f6b9a; }
    .sk-code { font-family: var(--mono); font-size: clamp(34px, 11vw, 52px); letter-spacing: .08em; font-weight: 600; font-variant-numeric: tabular-nums; }
    .sk-ring { height: 6px; background: var(--line); border-radius: 3px; overflow: hidden; margin-top: 6px; }
    .sk-ring i { display: block; height: 100%; background: var(--ink); }
    .sk-hl { background: #ffe58a; border-radius: 3px; }
    .sk-ok-box { border-radius: var(--r); padding: 10px 12px; margin-top: 10px; font-size: 14px; border: 1px solid var(--line); }
    .sk-ok-box.good { background: #e8f5ee; border-color: #b6dcc6; } .sk-ok-box.bad { background: #fdecea; border-color: #f3c1bb; }
    `));
  }
  async function copyText(t) {
    if (!t) return;
    const fallback = () => { const ta = h('textarea', { style: 'position:fixed;top:0;left:0;opacity:0' }); ta.value = t; document.body.appendChild(ta); ta.focus(); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ } ta.remove(); return ok; };
    try { await navigator.clipboard.writeText(t); PW.toast('Copied'); } catch (e) { if (fallback()) PW.toast('Copied'); else PW.toast('Could not copy. Select the text and copy it.', 'error'); }
  }
  const btn = (icon, label, onClick, primary) => { const b = h('button', { type: 'button', class: 'btn' + (primary ? ' btn-primary' : '') }, PW.icon(icon, 16), label || ''); if (!label) b.setAttribute('aria-label', icon === 'copy' ? 'Copy' : icon); b.addEventListener('click', onClick); return b; };
  const copyBtn = (get, label) => btn('copy', label, () => copyText(typeof get === 'function' ? get() : get), !!label);
  const saveText = (text, name, type) => PW.download(new Blob([text], { type: type || 'text/plain' }), name);
  const errBox = (msg) => h('div', { class: 'tool-error' }, PW.icon('circle-alert', 18), h('span', null, msg));
  const meter = (bits) => { const s = strength(bits), tone = s.tone === 'bad' ? 'sk-bad' : s.tone === 'warn' ? 'sk-warn' : 'sk-good'; return [h('div', { class: 'sk-meter' }, h('i', { class: tone, style: 'width:' + s.pct.toFixed(1) + '%' })), h('p', { class: 'sk-meta' }, h('b', { class: tone }, s.label), ' · about ' + Math.round(bits) + ' bits of randomness · a fast guesser would need ' + crackTime(bits) + ' on average')]; };
  const notesList = (notes) => h('ul', { class: 'sk-notes' }, ...notes.map((n) => h('li', { class: 'sk-' + n.tone }, h('span', { style: 'color:var(--ink)' }, n.text))));
  const field = (label, el) => [h('label', { class: 'sk-lab' }, label), el];
  function secretInput(placeholder, multiline) {
    const el = multiline ? h('textarea', { class: 'input sk-in sk-mono', placeholder, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' })
      : h('input', { class: 'input sk-in sk-mono', type: 'text', placeholder, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
    el.setAttribute('autocorrect', 'off'); el.setAttribute('data-1p-ignore', ''); el.setAttribute('data-lpignore', 'true');
    return el;
  }

  // Panel controls built from a schema. Only these option values are remembered.
  function buildPanel(panel, spec, opts, onChange) {
    for (const c of spec.controls || []) {
      if (c.when && !c.when(opts)) continue;
      if (c.type === 'check') {
        const el = h('input', { type: 'checkbox' }); el.checked = !!opts[c.key];
        el.addEventListener('change', () => { opts[c.key] = el.checked; onChange(c.key, true); });
        panel.appendChild(h('label', { class: 'sk-chk' }, el, c.label));
      } else if (c.type === 'select') {
        const el = h('select', { class: 'input sk-in', 'aria-label': c.label }, ...c.options.map(([v, l]) => h('option', { value: String(v) }, l)));
        el.value = String(opts[c.key]);
        el.addEventListener('change', () => { opts[c.key] = typeof c.options[0][0] === 'number' ? Number(el.value) : el.value; onChange(c.key, true); });
        panel.appendChild(h('div', null, h('span', { class: 'sk-lab' }, c.label), el));
      } else if (c.type === 'number') {
        const el = h('input', { type: 'number', class: 'input sk-in', min: c.min, max: c.max, step: c.step || 1, inputmode: 'numeric', 'aria-label': c.label });
        el.value = opts[c.key];
        const range = c.range ? h('input', { type: 'range', min: c.min, max: c.range, step: c.step || 1, 'aria-label': c.label, style: 'width:100%' }) : null;
        if (range) range.value = Math.min(c.range, opts[c.key]);
        const set = (v, from) => { v = Math.max(c.min, Math.min(c.max, Math.round(+v || c.min))); opts[c.key] = v; if (from !== el) el.value = v; if (range && from !== range) range.value = Math.min(c.range, v); onChange(c.key); };
        el.addEventListener('change', () => set(el.value, null));
        el.addEventListener('input', () => { if (el.value !== '' && +el.value >= c.min && +el.value <= c.max) set(el.value, el); });
        if (range) range.addEventListener('input', () => set(range.value, range));
        panel.appendChild(h('div', null, h('span', { class: 'sk-lab' }, c.label), el, range));
      } else if (c.type === 'text') {
        const el = h('input', { type: 'text', class: 'input sk-in', placeholder: c.placeholder || '', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': c.label });
        el.value = opts[c.key] == null ? '' : opts[c.key];
        el.addEventListener('input', PW.debounce(() => { opts[c.key] = el.value; onChange(c.key); }, 150));
        panel.appendChild(h('div', null, h('span', { class: 'sk-lab' }, c.label), el));
      }
    }
    if (spec.note) panel.appendChild(h('p', { class: 'sk-meta' }, spec.note));
    panel.appendChild(h('p', { class: 'sk-meta' }, spec.saveNote || 'Made with your browser’s secure random generator. Nothing you make or type here is saved or sent anywhere.'));
  }

  function mountTool(root, id, spec) {
    css();
    const opts = Object.assign({}, spec.defaults || {}, store.get(id, {}));
    const api = {};
    PW.shell(root, { start: true, stage: false, mode: 'file', panelTitle: spec.panelTitle || 'Options', onReady(s) {
      const out = h('div', { class: 'sk-card', 'aria-live': 'polite' });
      s.main.appendChild(out);
      const redrawPanel = () => { PW.clear(s.panelBody); buildPanel(s.panelBody, spec, opts, (key, picked) => { store.set(id, opts); if (picked && (spec.controls || []).some((c) => c.when)) redrawPanel(); api.update(key); }); };
      api.opts = opts; api.out = out; api.main = s.main;
      api.update = () => {};
      spec.mount(api);
      redrawPanel();
      api.update();
    } });
    return api;
  }

  // A list generator: options in the panel, results with Copy and Download in the main card.
  function mountList(root, id, spec) {
    return mountTool(root, id, Object.assign({}, spec, {
      mount(api) {
        let last = [];
        const body = h('div');
        const again = btn('refresh-cw', spec.againLabel || 'Generate again', () => api.update(), true);
        const all = btn('copy', 'Copy all', () => copyText(last.join('\n')));
        const save = btn('download', 'Save .txt', () => saveText(last.join('\n') + '\n', spec.fileName || id + '.txt'));
        api.out.appendChild(body);
        api.out.appendChild(h('div', { class: 'sk-row' }, again, all, save));
        api.update = () => {
          PW.clear(body);
          let r;
          try { r = spec.generate(api.opts); } catch (e) { body.appendChild(errBox(e.message)); last = []; return; }
          last = r.list;
          all.hidden = save.hidden = last.length < 2 && !spec.alwaysSave;
          if (last.length === 1) body.appendChild(h('div', { class: 'sk-row', style: 'margin-top:0' }, h('div', { class: 'sk-big grow' }, last[0]), copyBtn(last[0])));
          else if (last.length <= 25) body.appendChild(h('div', { class: 'sk-list' }, ...last.map((x) => h('div', { class: 'sk-item' }, h('code', null, x), copyBtn(x)))));
          else { const ta = h('textarea', { class: 'input sk-in sk-mono', readonly: true, rows: 12 }); ta.value = last.join('\n'); body.appendChild(ta); }
          if (r.bits != null) meter(r.bits).forEach((x) => body.appendChild(x));
          if (r.meta) body.appendChild(h('p', { class: 'sk-meta' }, r.meta));
        };
      },
    }));
  }

  /* ---------- tool specs ---------- */
  const count = (max) => ({ type: 'number', key: 'count', label: 'How many', min: 1, max: max || 1000 });
  const TOOLS = {
    'password-generator': {
      kind: 'list', defaults: { length: 20, lower: true, upper: true, digits: true, symbols: true, similar: false, each: true, exclude: '', count: 1 },
      controls: [
        { type: 'number', key: 'length', label: 'Length', min: 4, max: 256, range: 64 },
        { type: 'check', key: 'lower', label: 'Lowercase (a to z)' }, { type: 'check', key: 'upper', label: 'Capitals (A to Z)' },
        { type: 'check', key: 'digits', label: 'Numbers (0 to 9)' }, { type: 'check', key: 'symbols', label: 'Symbols (!@#$…)' },
        { type: 'check', key: 'each', label: 'Use every kind at least once' },
        { type: 'check', key: 'similar', label: 'Leave out look-alikes (I l 1 O 0 o)' },
        { type: 'text', key: 'exclude', label: 'Never use these characters', placeholder: 'for example \\ " \'' },
        count(100),
      ],
      note: 'Every character is picked at random from the ones you allow. 16 or more characters is a good minimum; use a password manager to remember them.',
      generate: (o) => ({ list: Array.from({ length: Math.max(1, Math.min(100, o.count | 0)) }, () => password(o)), bits: passwordBits(o) }),
    },
    'pin-generator': {
      kind: 'list', defaults: { length: 4, count: 1, avoidWeak: true, noRepeat: false, unique: true },
      controls: [
        { type: 'number', key: 'length', label: 'Digits', min: 3, max: 16 }, count(1000),
        { type: 'check', key: 'avoidWeak', label: 'Skip easy ones (1234, 1111, years, repeats)' },
        { type: 'check', key: 'noRepeat', label: 'No digit twice' },
        { type: 'check', key: 'unique', label: 'No two PINs the same' },
      ],
      note: 'Skipping easy PINs takes away a little randomness but stops the guesses people try first.',
      generate: (o) => { const list = pins(o); const pool = o.noRepeat ? Math.log2(Array.from({ length: Math.min(10, o.length) }, (_, i) => 10 - i).reduce((a, b) => a * b, 1)) : o.length * Math.log2(10); return { list, meta: 'About ' + Math.round(pool) + ' bits each: ' + Math.round(Math.pow(2, pool)).toLocaleString('en') + ' possible PINs of this length' + (o.avoidWeak ? ', fewer the easy ones' : '') + '. A PIN is only safe where wrong tries are limited, like a phone or a bank card.' }; },
    },
    'random-string': {
      kind: 'list', defaults: { length: 24, count: 5, set: 'alnum', custom: '', similar: false, unique: true },
      controls: [
        { type: 'number', key: 'length', label: 'Length', min: 1, max: 4096, range: 128 }, count(1000),
        { type: 'select', key: 'set', label: 'Characters', options: [['alnum', 'Letters and numbers'], ['letters', 'Letters only'], ['lower', 'Lowercase letters'], ['upper', 'Capital letters'], ['lowdig', 'Lowercase and numbers'], ['digits', 'Numbers only'], ['hex', 'Hex (0 to 9, a to f)'], ['all', 'Letters, numbers and symbols'], ['custom', 'Your own characters']] },
        { type: 'text', key: 'custom', label: 'Your characters', placeholder: 'abc123_-', when: (o) => o.set === 'custom' },
        { type: 'check', key: 'similar', label: 'Leave out look-alikes (I l 1 O 0 o)' },
        { type: 'check', key: 'unique', label: 'No two the same' },
      ],
      generate: (o) => { const r = randomStrings(o); return { list: r.list, bits: r.bits, meta: r.pool + ' different characters, picked evenly.' }; },
    },
    'random-hex': {
      kind: 'list', defaults: { bytes: 32, count: 1, upper: false, prefix: false, sep: '' },
      controls: [
        { type: 'number', key: 'bytes', label: 'Bytes (each byte is 2 hex digits)', min: 1, max: 1024, range: 128 }, count(1000),
        { type: 'select', key: 'sep', label: 'Between bytes', options: [['', 'Nothing'], [':', 'Colon (ab:cd)'], [' ', 'Space (ab cd)']] },
        { type: 'check', key: 'upper', label: 'Capital letters (A to F)' }, { type: 'check', key: 'prefix', label: 'Start with 0x' },
      ],
      note: '16 bytes (128 bits) is plenty for a salt or an ID. Use 32 bytes (256 bits) for keys.',
      generate: (o) => ({ list: randomHex(o), bits: Math.max(1, o.bytes | 0) * 8, meta: (o.bytes | 0) * 2 + ' hex digits each.' }),
    },
    'random-base64': {
      kind: 'list', defaults: { bytes: 32, count: 1, url: false, pad: true },
      controls: [
        { type: 'number', key: 'bytes', label: 'Random bytes', min: 1, max: 1024, range: 128 }, count(1000),
        { type: 'check', key: 'url', label: 'URL-safe (- and _ instead of + and /)' },
        { type: 'check', key: 'pad', label: 'Keep = padding at the end' },
      ],
      note: 'URL-safe Base64 can go in links, file names and cookies without escaping.',
      generate: (o) => { const list = randomB64(o); return { list, bits: Math.max(1, o.bytes | 0) * 8, meta: list[0].length + ' characters each.' }; },
    },
    'uuid-generator': {
      kind: 'custom', defaults: { version: 4, count: 10, upper: false, hyphens: true, wrap: 'none' },
      controls: [
        { type: 'select', key: 'version', label: 'Version', options: [[4, 'Version 4 (random)'], [7, 'Version 7 (sorts by time)']] }, count(10000),
        { type: 'select', key: 'wrap', label: 'Format', options: [['none', '0f8f…-…'], ['braces', '{…} (Microsoft)'], ['urn', 'urn:uuid:…'], ['quotes', '"…" (for code)']] },
        { type: 'check', key: 'hyphens', label: 'Hyphens' }, { type: 'check', key: 'upper', label: 'Capital letters' },
      ],
      note: 'Version 7 UUIDs start with the time, so new rows land at the end of a database index. Version 4 is fully random.',
      mount(api) {
        const list = h('div'), insp = secretInput('Paste a UUID to see its version and time'), info = h('div');
        let last = [];
        api.out.appendChild(list);
        const all = btn('copy', 'Copy all', () => copyText(last.join('\n'))), save = btn('download', 'Save .txt', () => saveText(last.join('\n') + '\n', 'uuids.txt'));
        api.out.appendChild(h('div', { class: 'sk-row' }, btn('refresh-cw', 'Generate again', () => api.update(), true), all, save));
        api.main.appendChild(h('div', { class: 'sk-card' }, h('label', { class: 'sk-lab' }, 'Check a UUID'), insp, info));
        insp.addEventListener('input', () => {
          PW.clear(info); if (!insp.value.trim()) return;
          try { const r = inspectUuid(insp.value); info.appendChild(h('dl', { class: 'sk-kv' }, h('dt', null, 'Version'), h('dd', null, r.version), h('dt', null, 'Variant'), h('dd', null, r.variant), ...(r.canonical ? [h('dt', null, 'Standard form'), h('dd', null, r.canonical)] : []), ...(r.time ? [h('dt', null, 'Made at'), h('dd', null, r.time.toISOString(), h('small', null, r.time.toLocaleString()))] : []))); }
          catch (e) { info.appendChild(errBox(e.message)); }
        });
        api.update = () => {
          PW.clear(list); last = uuids(api.opts);
          all.hidden = save.hidden = last.length < 2;
          if (last.length === 1) list.appendChild(h('div', { class: 'sk-row', style: 'margin-top:0' }, h('div', { class: 'sk-big grow' }, last[0]), copyBtn(last[0])));
          else if (last.length <= 25) list.appendChild(h('div', { class: 'sk-list' }, ...last.map((x) => h('div', { class: 'sk-item' }, h('code', null, x), copyBtn(x)))));
          else { const ta = h('textarea', { class: 'input sk-in sk-mono', readonly: true, rows: 12 }); ta.value = last.join('\n'); list.appendChild(ta); }
        };
      },
    },
    'passphrase-generator': {
      kind: 'custom', defaults: { words: 6, sep: '-', case: 'lower', number: false, symbol: false, count: 1 },
      controls: [
        { type: 'number', key: 'words', label: 'Words', min: 3, max: 20 },
        { type: 'select', key: 'sep', label: 'Between words', options: [['-', 'Hyphen (-)'], [' ', 'Space'], ['.', 'Dot (.)'], ['_', 'Underscore (_)'], ['', 'Nothing'], [',', 'Comma (,)']] },
        { type: 'select', key: 'case', label: 'Letters', options: [['lower', 'lowercase'], ['title', 'Title Case'], ['upper', 'UPPERCASE'], ['random', 'Random word in CAPITALS']] },
        { type: 'check', key: 'number', label: 'Add a number' }, { type: 'check', key: 'symbol', label: 'Add a symbol' },
        count(50),
      ],
      note: 'Words come from the EFF Large Wordlist (7,776 words, CC BY 3.0 US). Each word adds about 12.9 bits. Six words is a strong master password.',
      mount(api) {
        const body = h('div'); let last = [];
        api.out.appendChild(body);
        const all = btn('copy', 'Copy all', () => copyText(last.join('\n')));
        api.out.appendChild(h('div', { class: 'sk-row' }, btn('refresh-cw', 'Generate again', () => api.update(), true), all));
        const ready = PW.loadScript('vendor/eff-wordlist/wordlist.js');
        api.update = async () => {
          await ready; PW.clear(body);
          const W = PW.EFF_WORDS, o = api.opts, n = Math.max(1, Math.min(50, o.count | 0));
          last = Array.from({ length: n }, () => passphrase(W, o)); all.hidden = n < 2;
          if (n === 1) body.appendChild(h('div', { class: 'sk-row', style: 'margin-top:0' }, h('div', { class: 'sk-big grow' }, last[0]), copyBtn(last[0])));
          else body.appendChild(h('div', { class: 'sk-list' }, ...last.map((x) => h('div', { class: 'sk-item' }, h('code', null, x), copyBtn(x)))));
          meter(passphraseBits(W.length, o)).forEach((x) => body.appendChild(x));
          body.appendChild(h('p', { class: 'sk-meta' }, last[0].length + ' characters. Easier to type and remember than a random password of the same strength.'));
        };
      },
    },
    'secret-generator': {
      kind: 'custom', defaults: { kind: 'api', bytes: 32, prefix: '', encoding: 'hex', varName: '', count: 1 },
      controls: [
        { type: 'select', key: 'kind', label: 'What it is for', options: Object.entries(SECRET_KINDS).map(([k, v]) => [k, v.label]) },
        { type: 'number', key: 'bytes', label: 'Strength in bytes (32 = 256 bits)', min: 16, max: 128, when: (o) => !SECRET_KINDS[o.kind].fixed },
        { type: 'select', key: 'encoding', label: 'Encoding', options: [['hex', 'Hex'], ['base64', 'Base64'], ['base64url', 'Base64url'], ['base32', 'Base32']], when: (o) => o.kind === 'custom' },
        { type: 'text', key: 'prefix', label: 'Prefix (optional)', placeholder: 'sk_live_', when: (o) => ['api', 'webhook', 'custom'].includes(o.kind) },
        { type: 'text', key: 'varName', label: 'Variable name for .env', placeholder: 'API_KEY' },
        count(20),
      ],
      note: 'Keep secrets in a .env file or a secrets manager, never in code you commit. Make a new one for each place it is used.',
      mount(api) {
        const body = h('div'); let last = [];
        api.out.appendChild(body);
        const env = () => last.map((r, i) => r.name + (last.length > 1 ? '_' + (i + 1) : '') + '=' + r.value).join('\n');
        api.out.appendChild(h('div', { class: 'sk-row' }, btn('refresh-cw', 'Generate again', () => api.update(), true), btn('copy', 'Copy as .env', () => copyText(env())), btn('download', 'Save .env', () => saveText(env() + '\n', '.env.secret'))));
        api.update = () => {
          PW.clear(body); const n = Math.max(1, Math.min(20, api.opts.count | 0));
          last = Array.from({ length: n }, () => secret(api.opts));
          body.appendChild(h('div', { class: 'sk-list', style: 'margin-top:0' }, ...last.map((r) => h('div', { class: 'sk-item' }, h('code', null, r.value), copyBtn(r.value)))));
          meter(last[0].bits).forEach((x) => body.appendChild(x));
          body.appendChild(h('p', { class: 'sk-meta' }, last[0].value.length + ' characters. In a .env file: ' + last[0].name + '=…'));
        };
      },
    },
    'hash-generator': {
      kind: 'custom', defaults: { format: 'hex', hmac: false, crlf: false },
      controls: [
        { type: 'select', key: 'format', label: 'Show as', options: [['hex', 'hex (lowercase)'], ['HEX', 'HEX (capitals)'], ['base64', 'Base64']] },
        { type: 'check', key: 'hmac', label: 'HMAC with a key' },
        { type: 'check', key: 'crlf', label: 'Use Windows line endings (CRLF)' },
      ],
      note: 'MD5 and SHA-1 are broken for security. Use them only to match old checksums. For files, use File Hash.',
      mount(api) {
        const input = h('textarea', { class: 'input sk-in', placeholder: 'Type or paste text', spellcheck: 'false', autocapitalize: 'off' });
        input.value = 'hello world';
        const key = secretInput('HMAC key'), expect = secretInput('Paste a hash to check it (optional)'), res = h('div');
        const keyWrap = h('div', null, ...field('HMAC key', key));
        api.out.appendChild(h('label', { class: 'sk-lab' }, 'Text'));
        api.out.appendChild(input); api.out.appendChild(keyWrap); api.out.appendChild(h('div', null, ...field('Compare with', expect))); api.out.appendChild(res);
        let n = 0;
        api.update = async () => {
          const my = ++n; keyWrap.hidden = !api.opts.hmac;
          let r; try { r = await hashText(input.value, { format: api.opts.format, hmac: api.opts.hmac, key: key.value, crlf: api.opts.crlf }); } catch (e) { PW.clear(res); res.appendChild(errBox(e.message)); return; }
          if (my !== n) return;
          PW.clear(res);
          const want = expect.value.trim().replace(/\s/g, '').toLowerCase();
          const match = want && r.find((x) => x.value && x.value.toLowerCase() === want);
          res.appendChild(h('div', { class: 'sk-list' }, ...r.map((x) => h('div', null, h('span', { class: 'sk-lab' }, x.alg), x.value == null ? h('p', { class: 'sk-meta', style: 'margin:0' }, 'HMAC-MD5 is not offered.') : h('div', { class: 'sk-item' }, h('code', { class: match === x ? 'sk-hl' : '' }, x.value), copyBtn(x.value))))));
          if (want) res.appendChild(h('div', { class: 'sk-ok-box ' + (match ? 'good' : 'bad') }, match ? 'Match: this is the ' + match.alg + ' of the text.' : 'No match with any of these hashes. Check the text, spaces and line endings.'));
          res.appendChild(h('p', { class: 'sk-meta' }, new TextEncoder().encode(input.value).length + ' bytes of UTF-8 text.'));
        };
        [input, key, expect].forEach((el) => el.addEventListener('input', PW.debounce(() => api.update(), 120)));
      },
    },
    'base64-tool': {
      kind: 'custom', defaults: { mode: 'encode', url: false, wrap76: false },
      controls: [
        { type: 'check', key: 'url', label: 'URL-safe (- and _ instead of + and /, no =)' },
        { type: 'check', key: 'wrap76', label: 'Break lines every 76 characters (email style)' },
      ],
      note: 'Base64 is an encoding, not encryption: anyone can turn it back. Decoding accepts both standard and URL-safe Base64, with or without line breaks.',
      mount(api) {
        const seg = h('div', { class: 'sk-seg', role: 'tablist' });
        const modes = [['encode', 'Encode'], ['decode', 'Decode']];
        const bs = modes.map(([m, l]) => { const b = h('button', { type: 'button', role: 'tab' }, l); b.addEventListener('click', () => { api.opts.mode = m; store.set('base64-tool', api.opts); swap(); }); seg.appendChild(b); return [m, b]; });
        const input = h('textarea', { class: 'input sk-in sk-mono', spellcheck: 'false', autocapitalize: 'off' }), out = h('textarea', { class: 'input sk-in sk-mono', readonly: true }), msg = h('div');
        const fileIn = h('input', { type: 'file', hidden: true });
        let outBytes = null;
        const swap = () => { bs.forEach(([m, b]) => b.classList.toggle('on', m === api.opts.mode)); const enc0 = api.opts.mode === 'encode'; input.placeholder = enc0 ? 'Type or paste text' : 'Paste Base64'; lab1.textContent = enc0 ? 'Text' : 'Base64'; lab2.textContent = enc0 ? 'Base64' : 'Text'; fileBtn.lastChild.textContent = enc0 ? 'Encode a file' : 'Open a .txt with Base64'; api.update(); };
        const lab1 = h('label', { class: 'sk-lab' }), lab2 = h('label', { class: 'sk-lab' });
        const fileBtn = btn('file', 'Encode a file', () => fileIn.click());
        const dlBtn = btn('download', 'Save as file', async () => {
          if (!outBytes) return;
          let ext = 'bin', type = 'application/octet-stream';
          try { const fk = await fileKit(); const d = fk.detect(outBytes); if (d && d.ext) { ext = d.ext; type = d.mime || type; } } catch (e) { /* keep .bin */ }
          PW.download(new Blob([outBytes], { type }), 'decoded.' + ext);
        });
        fileIn.addEventListener('change', async () => {
          const f = fileIn.files[0]; fileIn.value = ''; if (!f) return;
          if (f.size > 50 * 1048576) { PW.toast('That file is over 50 MB. Base64 makes it a third bigger, which is too much to show here.', 'error'); return; }
          const u8 = new Uint8Array(await f.arrayBuffer());
          if (api.opts.mode === 'decode') { input.value = dec.decode(u8); api.update(); return; }
          let s = api.opts.url ? b64url(u8) : b64(u8); if (api.opts.wrap76) s = wrap(s, 76);
          input.value = ''; out.value = s; outBytes = null; dlBtn.hidden = true;
          PW.clear(msg); msg.appendChild(h('p', { class: 'sk-meta' }, f.name + ': ' + PW.formatBytes(f.size) + ' became ' + s.length.toLocaleString('en') + ' characters. As a data URL: data:' + (f.type || 'application/octet-stream') + ';base64,…'));
          dataBtn.hidden = false; dataBtn.onclick = () => copyText('data:' + (f.type || 'application/octet-stream') + ';base64,' + b64(u8));
        });
        const dataBtn = btn('link', 'Copy as data URL', () => {}); dataBtn.hidden = true;
        api.out.appendChild(h('div', { class: 'sk-row', style: 'margin:0 0 10px' }, seg));
        api.out.append(lab1, input, lab2, out, msg, h('div', { class: 'sk-row' }, copyBtn(() => out.value, 'Copy'), fileBtn, dlBtn, dataBtn), fileIn);
        input.value = 'Hello, world! 👋';
        api.update = () => {
          PW.clear(msg); dataBtn.hidden = true; outBytes = null; dlBtn.hidden = true;
          const v = input.value;
          if (api.opts.mode === 'encode') { const u8 = enc.encode(v); let s = api.opts.url ? b64url(u8) : b64(u8); if (api.opts.wrap76) s = wrap(s, 76); out.value = s; if (v) msg.appendChild(h('p', { class: 'sk-meta' }, u8.length + ' bytes became ' + s.length + ' characters.')); return; }
          if (!v.trim()) { out.value = ''; return; }
          try {
            const u8 = fromB64(v); outBytes = u8;
            const text = new TextDecoder('utf-8', { fatal: true });
            try { out.value = text.decode(u8); } catch (e) { out.value = ''; msg.appendChild(h('p', { class: 'sk-meta' }, 'This decodes to ' + PW.formatBytes(u8.length) + ' of binary data, not text. Save it as a file.')); }
            dlBtn.hidden = false;
          } catch (e) { out.value = ''; msg.appendChild(errBox(e.message)); }
        };
        input.addEventListener('input', PW.debounce(() => api.update(), 100));
        swap();
      },
    },
    'totp-generator': {
      kind: 'custom', defaults: { digits: 6, period: 30, algorithm: 'SHA-1' },
      controls: [
        { type: 'select', key: 'digits', label: 'Digits', options: [[6, '6'], [7, '7'], [8, '8']] },
        { type: 'select', key: 'period', label: 'New code every', options: [[30, '30 seconds'], [60, '60 seconds'], [15, '15 seconds']] },
        { type: 'select', key: 'algorithm', label: 'Algorithm', options: [['SHA-1', 'SHA-1 (almost every site)'], ['SHA-256', 'SHA-256'], ['SHA-512', 'SHA-512']] },
      ],
      note: 'An otpauth:// link sets these for you. Codes depend on this device’s clock, so keep it set automatically.',
      saveNote: 'The secret stays in this tab only and is forgotten when you close it. Anyone with the secret can make your codes, so keep it as safe as a password.',
      mount(api) {
        const sec = secretInput('Base32 secret, or an otpauth:// link');
        const code = h('div', { class: 'sk-code' }, '------'), bar = h('i', { style: 'width:0' }), left = h('span'), next = h('span'), who = h('p', { class: 'sk-meta' }), err = h('div');
        const codeBox = h('div', { style: 'margin-top:12px' }, who, h('div', { class: 'sk-row', style: 'margin-top:0' }, code, copyBtn(() => code.textContent.replace(/\s/g, ''))), h('div', { class: 'sk-ring' }, bar), h('p', { class: 'sk-meta' }, left, ' · ', next));
        api.out.append(h('label', { class: 'sk-lab' }, 'Secret key'), sec, h('div', { class: 'sk-row' }, btn('sparkles', 'Try an example secret', () => { sec.value = 'JBSWY3DPEHPK3PXP'; api.update(); }), btn('key-round', 'Make a new secret', () => { sec.value = toB32(randomBytes(20)).match(/.{1,4}/g).join(' '); api.update(); PW.toast('New 160-bit secret. Add it to your authenticator app and the service.'); })), err, codeBox);
        codeBox.hidden = true;
        let timer = null, cfg = null;
        const tick = async () => {
          if (!api.out.isConnected) { clearInterval(timer); timer = null; return; }
          if (!cfg) return;
          try {
            const r = await totp(cfg.secret, cfg);
            const g = r.code.length === 6 ? r.code.slice(0, 3) + ' ' + r.code.slice(3) : r.code.length === 8 ? r.code.slice(0, 4) + ' ' + r.code.slice(4) : r.code;
            code.textContent = g; bar.style.width = (r.left / r.period * 100).toFixed(1) + '%';
            left.textContent = 'Changes in ' + Math.ceil(r.left) + ' s'; next.textContent = 'Next: ' + r.next;
          } catch (e) { codeBox.hidden = true; PW.clear(err); err.appendChild(errBox(e.message)); cfg = null; }
        };
        api.update = () => {
          PW.clear(err); cfg = null; codeBox.hidden = true;
          if (!sec.value.trim()) return;
          try {
            const p = parseOtp(sec.value);
            fromB32(p.secret);
            cfg = { secret: p.secret, digits: p.digits || api.opts.digits, period: p.period || api.opts.period, algorithm: p.algorithm || api.opts.algorithm };
            who.textContent = (p.issuer || p.account) ? [p.issuer, p.account].filter(Boolean).join(' · ') + ' · ' + cfg.digits + ' digits, ' + cfg.period + ' s, ' + cfg.algorithm : cfg.digits + ' digits, every ' + cfg.period + ' s, ' + cfg.algorithm;
            codeBox.hidden = false; tick();
            if (!timer) timer = setInterval(tick, 250);
          } catch (e) { err.appendChild(errBox(e.message)); }
        };
        sec.addEventListener('input', PW.debounce(() => api.update(), 150));
      },
    },
    'encrypt-text': {
      kind: 'custom', defaults: {},
      note: 'AES-256-GCM with a key made from your passphrase (PBKDF2-SHA-256, 600,000 rounds). Without the passphrase nobody can read it, including us, and it cannot be recovered.',
      saveNote: 'Your text and passphrase stay on this device and are never saved.',
      mount(api) {
        const text = h('textarea', { class: 'input sk-in', placeholder: 'Type or paste the text to lock' }), pass = h('input', { class: 'input sk-in', type: 'password', autocomplete: 'new-password', placeholder: 'Passphrase' });
        const pass2 = h('input', { class: 'input sk-in', type: 'password', autocomplete: 'new-password', placeholder: 'Type it again' }), str = h('div'), out = h('textarea', { class: 'input sk-in sk-mono', readonly: true, rows: 8 }), msg = h('div');
        const show = h('input', { type: 'checkbox' }); show.addEventListener('change', () => { pass.type = pass2.type = show.checked ? 'text' : 'password'; });
        const go = btn('lock', 'Encrypt', async () => {
          PW.clear(msg);
          if (!text.value) { msg.appendChild(errBox('Type the text to lock first.')); return; }
          if (!pass.value) { msg.appendChild(errBox('Type a passphrase.')); return; }
          if (pass.value !== pass2.value) { msg.appendChild(errBox('The two passphrases are different.')); return; }
          go.disabled = true; go.lastChild.textContent = 'Encrypting…';
          try { out.value = await encryptText(text.value, pass.value); outWrap.hidden = false; } catch (e) { msg.appendChild(errBox(e.message)); }
          go.disabled = false; go.lastChild.textContent = 'Encrypt';
        }, true);
        const outWrap = h('div', null, h('label', { class: 'sk-lab' }, 'Encrypted text: send this, and share the passphrase another way'), out,
          h('div', { class: 'sk-row' }, copyBtn(() => out.value, 'Copy'), btn('download', 'Save .txt', () => saveText(out.value + '\n', 'encrypted.txt'))),
          h('p', { class: 'sk-meta' }, 'Open it with Decrypt Text. Saved as a file, Decrypt File can open it too.'));
        outWrap.hidden = true;
        pass.addEventListener('input', () => { PW.clear(str); if (pass.value) { const pool = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].reduce((a, re, i) => a + (re.test(pass.value) ? [26, 26, 10, 33][i] : 0), 0); meter(bitsOf(pool, Array.from(pass.value).length)).forEach((x) => str.appendChild(x)); str.appendChild(h('p', { class: 'sk-meta' }, 'This guess at strength assumes random characters. Real words are weaker; a passphrase from the Passphrase Generator is a good choice.')); } });
        api.out.append(h('label', { class: 'sk-lab' }, 'Text'), text, h('label', { class: 'sk-lab' }, 'Passphrase'), pass, h('label', { class: 'sk-lab' }, 'Passphrase again'), pass2, h('label', { class: 'sk-chk', style: 'display:flex;gap:8px;align-items:center;margin-top:8px;font-size:14px' }, show, 'Show passphrase'), str, h('div', { class: 'sk-row' }, go), msg, outWrap);
      },
    },
    'decrypt-text': {
      kind: 'custom', defaults: {},
      note: 'Opens text locked with Encrypt Text. The passphrase must match exactly, including capitals and spaces.',
      saveNote: 'Your text and passphrase stay on this device and are never saved.',
      mount(api) {
        const box = h('textarea', { class: 'input sk-in sk-mono', placeholder: '-----BEGIN POCKETNIMBUS ENCRYPTED TEXT-----', spellcheck: 'false', autocapitalize: 'off' }), pass = h('input', { class: 'input sk-in', type: 'password', autocomplete: 'off', placeholder: 'Passphrase' });
        const out = h('textarea', { class: 'input sk-in', readonly: true }), msg = h('div'), fileIn = h('input', { type: 'file', accept: '.txt,.pnenc,text/plain', hidden: true });
        const outWrap = h('div', null, h('label', { class: 'sk-lab' }, 'Unlocked text'), out, h('div', { class: 'sk-row' }, copyBtn(() => out.value, 'Copy'), btn('download', 'Save .txt', () => saveText(out.value, 'decrypted.txt'))));
        outWrap.hidden = true;
        fileIn.addEventListener('change', async () => { const f = fileIn.files[0]; fileIn.value = ''; if (!f) return; const u8 = new Uint8Array(await f.arrayBuffer()); const fk = await fileKit(); box.value = fk.isEncrypted(u8) ? wrap(b64(u8), 64) : dec.decode(u8); });
        const go = btn('lock-open', 'Decrypt', async () => {
          PW.clear(msg); outWrap.hidden = true; go.disabled = true; go.lastChild.textContent = 'Decrypting…';
          try { const r = await decryptText(box.value, pass.value); out.value = r.text; outWrap.hidden = false; } catch (e) { msg.appendChild(errBox(e.message)); }
          go.disabled = false; go.lastChild.textContent = 'Decrypt';
        }, true);
        pass.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); });
        api.out.append(h('label', { class: 'sk-lab' }, 'Encrypted text'), box, h('div', { class: 'sk-row' }, btn('file', 'Open a file', () => fileIn.click())), h('label', { class: 'sk-lab' }, 'Passphrase'), pass, h('div', { class: 'sk-row' }, go), msg, outWrap, fileIn);
      },
    },
    'jwt-decoder': {
      kind: 'custom', defaults: {},
      note: 'Decoding does not check the signature. Anyone can read a JWT, so never put secrets in one. To check the signature, use JWT Inspector.',
      saveNote: 'The token stays on this device and is never saved or sent anywhere.',
      mount(api) {
        const tok = secretInput('Paste a JWT (eyJ…)', true), res = h('div');
        tok.value = SAMPLE_JWT;
        api.out.append(h('label', { class: 'sk-lab' }, 'Token'), tok, res);
        api.update = () => {
          PW.clear(res); if (!tok.value.trim()) return;
          let d; try { d = decodeJwt(tok.value); } catch (e) { res.appendChild(errBox(e.message)); return; }
          res.appendChild(h('p', { class: 'sk-tok', style: 'margin-top:10px' }, h('span', { class: 'h' }, d.parts[0]), '.', h('span', { class: 'p' }, d.parts[1]), '.', h('span', { class: 's' }, d.parts[2])));
          res.appendChild(notesList(jwtStatus(d.payload)));
          res.append(...jsonBlock('Header', d.header, HEADER_NAMES), ...jsonBlock('Payload', d.payload, CLAIM_NAMES));
          res.appendChild(h('span', { class: 'sk-lab' }, 'Signature'));
          res.appendChild(h('p', { class: 'sk-meta', style: 'margin:0' }, d.signature.length ? d.signature.length + ' bytes, not checked' : 'None'));
        };
        tok.addEventListener('input', PW.debounce(() => api.update(), 100));
      },
    },
    'jwt-inspect': {
      kind: 'custom', defaults: { b64: false },
      controls: [{ type: 'check', key: 'b64', label: 'The HMAC secret is Base64' }],
      note: 'For HS256, HS384 and HS512 paste the shared secret. For RS, PS, ES and EdDSA tokens paste the public key as PEM or JWK (a JWKS with one key works too).',
      saveNote: 'The token and key stay on this device and are never saved or sent anywhere.',
      mount(api) {
        const tok = secretInput('Paste a JWT (eyJ…)', true), key = secretInput('Secret, or public key (PEM or JWK)', true), res = h('div'), ver = h('div');
        tok.value = SAMPLE_JWT; key.value = SAMPLE_SECRET; key.style.minHeight = '70px';
        api.out.append(h('label', { class: 'sk-lab' }, 'Token'), tok, h('label', { class: 'sk-lab' }, 'Secret or public key, to check the signature'), key, ver, res);
        let n = 0;
        api.update = async () => {
          const my = ++n; PW.clear(res); PW.clear(ver); if (!tok.value.trim()) return;
          let d; try { d = decodeJwt(tok.value); } catch (e) { res.appendChild(errBox(e.message)); return; }
          res.appendChild(notesList(inspectJwt(d)));
          const a = JWT_ALGS[d.header.alg];
          res.appendChild(h('dl', { class: 'sk-kv' }, h('dt', null, 'Algorithm'), h('dd', null, String(d.header.alg)), h('dt', null, 'Signature'), h('dd', null, d.signature.length + ' bytes'), h('dt', null, 'Header size'), h('dd', null, d.parts[0].length + ' characters'), h('dt', null, 'Payload size'), h('dd', null, d.parts[1].length + ' characters'), h('dt', null, 'Whole token'), h('dd', null, d.token.length + ' characters' + (d.token.length > 4000 ? ' (too big for some cookies)' : ''))));
          res.append(...jsonBlock('Claims', d.payload, CLAIM_NAMES));
          if (!key.value.trim()) { ver.appendChild(h('p', { class: 'sk-meta' }, 'Add the ' + (a && a.kind !== 'hmac' ? 'public key' : 'secret') + ' to check the signature.')); return; }
          try { const r = await verifyJwt(tok.value, key.value, { b64: api.opts.b64 }); if (my !== n) return; ver.appendChild(h('div', { class: 'sk-ok-box ' + (r.ok ? 'good' : 'bad') }, h('b', null, r.ok ? 'Signature checks out. ' : 'Signature not valid. '), r.reason)); }
          catch (e) { if (my === n) ver.appendChild(errBox(e.message)); }
        };
        [tok, key].forEach((el) => el.addEventListener('input', PW.debounce(() => api.update(), 150)));
      },
    },
    'jwt-generator': {
      kind: 'custom', defaults: { alg: 'HS256', b64: false },
      controls: [
        { type: 'select', key: 'alg', label: 'Algorithm', options: Object.keys(JWT_ALGS).map((k) => [k, k + (JWT_ALGS[k].kind === 'hmac' ? ' (secret)' : ' (private key)')]) },
        { type: 'check', key: 'b64', label: 'The HMAC secret is Base64', when: (o) => JWT_ALGS[o.alg].kind === 'hmac' },
      ],
      note: 'HS algorithms sign with a shared secret; use at least 32 random bytes (Secret Generator makes one). Others sign with a PKCS#8 private key (BEGIN PRIVATE KEY) or a JWK; Key Pair Generator and RSA Key Generator make them.',
      saveNote: 'Secrets, keys and tokens stay on this device and are never saved or sent anywhere.',
      mount(api) {
        const now = Math.floor(Date.now() / 1000);
        const hdr = h('textarea', { class: 'input sk-in sk-mono', spellcheck: 'false', autocapitalize: 'off', rows: 3 }), pay = h('textarea', { class: 'input sk-in sk-mono', spellcheck: 'false', autocapitalize: 'off', rows: 8 });
        hdr.value = JSON.stringify({ typ: 'JWT' }, null, 2);
        pay.value = JSON.stringify({ sub: 'user_123', name: 'Sam Example', role: 'editor', iat: now, exp: now + 3600 }, null, 2);
        const key = secretInput('Secret, or private key (PEM or JWK)', true); key.style.minHeight = '70px';
        const res = h('div'), out = h('div', { class: 'sk-tok sk-big', style: 'font-size:13px' });
        const time = (label, add) => btn('timer', label, () => { try { const p = JSON.parse(pay.value); const t = Math.floor(Date.now() / 1000); if (add === 0) p.iat = t; else p.exp = t + add; pay.value = JSON.stringify(p, null, 2); api.update(); } catch (e) { PW.toast('Fix the payload JSON first.', 'error'); } });
        const keyLab = h('label', { class: 'sk-lab' }); let makeKey, testPub = null;
        api.out.append(h('label', { class: 'sk-lab' }, 'Header (alg is added for you)'), hdr, h('label', { class: 'sk-lab' }, 'Payload (claims)'), pay,
          h('div', { class: 'sk-row' }, time('iat = now', 0), time('exp in 1 hour', 3600), time('exp in 1 day', 86400), time('exp in 30 days', 2592000)),
          keyLab, key, h('div', { class: 'sk-row' }, makeKey = btn('key-round', 'Make a random secret', async () => {
            const a = JWT_ALGS[api.opts.alg];
            if (a.kind === 'hmac') { key.value = b64url(randomBytes(32)); testPub = null; api.opts.b64 = false; store.set('jwt-generator', api.opts); api.update(); return; }
            const type = { ES256: 'ec-p256', ES384: 'ec-p384', ES512: 'ec-p521', EdDSA: 'ed25519' }[api.opts.alg] || 'rsa-2048';
            makeKey.disabled = true;
            try { const kp = await keyPair(type); key.value = kp.privatePem; testPub = { priv: kp.privatePem, pub: kp.publicPem }; api.update(); } catch (e) { PW.clear(res); res.appendChild(errBox(e.message)); }
            makeKey.disabled = false;
          })), res);
        let n = 0;
        api.update = async () => {
          const my = ++n, a = JWT_ALGS[api.opts.alg]; PW.clear(res);
          keyLab.textContent = a.kind === 'hmac' ? 'Secret' : 'Private key (PEM or JWK)';
          makeKey.lastChild.textContent = a.kind === 'hmac' ? 'Make a random secret' : 'Make a test key pair';
          if (a.kind !== 'hmac' && key.value && !/^\s*[{-]/.test(key.value)) { res.appendChild(h('p', { class: 'sk-meta' }, api.opts.alg + ' signs with a private key, not a shared secret. Paste a private key, or make a test key pair.')); return; }
          let header, payload;
          try { header = JSON.parse(hdr.value || '{}'); } catch (e) { res.appendChild(errBox('The header is not valid JSON: ' + e.message)); return; }
          try { payload = JSON.parse(pay.value || '{}'); } catch (e) { res.appendChild(errBox('The payload is not valid JSON: ' + e.message)); return; }
          if (typeof header !== 'object' || Array.isArray(header) || typeof payload !== 'object' || Array.isArray(payload)) { res.appendChild(errBox('The header and payload must each be a JSON object { … }.')); return; }
          header = Object.assign({ alg: api.opts.alg }, header, { alg: api.opts.alg });
          if (!key.value) { res.appendChild(h('p', { class: 'sk-meta' }, a.kind === 'hmac' ? 'Type a secret, or make a random one, to sign the token.' : 'Paste a private key to sign the token.')); return; }
          try {
            const t = await signJwt(header, payload, key.value, { b64: api.opts.b64 }); if (my !== n) return;
            const [x, y, z] = t.split('.');
            PW.clear(out); out.append(h('span', { class: 'h' }, x), '.', h('span', { class: 'p' }, y), '.', h('span', { class: 's' }, z));
            res.append(h('label', { class: 'sk-lab' }, 'Signed token'), out, h('div', { class: 'sk-row' }, copyBtn(t, 'Copy token'), btn('copy', 'Copy as header', () => copyText('Authorization: Bearer ' + t))));
            if (testPub && testPub.priv === key.value) res.append(h('label', { class: 'sk-lab' }, 'Public key, to check this token'), Object.assign(h('textarea', { class: 'input sk-in', readonly: true, rows: 5 }), { value: testPub.pub }), h('div', { class: 'sk-row' }, copyBtn(testPub.pub, 'Copy public key')), h('p', { class: 'sk-meta' }, 'This test key pair lives only on this page. Save the private key now if you need it again.'));
            if (a.kind === 'hmac' && !api.opts.b64 && enc.encode(key.value).length < 32) res.appendChild(h('p', { class: 'sk-meta sk-warn' }, 'This secret is shorter than 32 bytes, which is weak for HMAC. Use a random one.'));
          } catch (e) { if (my === n) res.appendChild(errBox(e.message)); }
        };
        [hdr, pay, key].forEach((el) => el.addEventListener('input', PW.debounce(() => api.update(), 200)));
      },
    },
    'ssh-key-generator': {
      kind: 'custom', defaults: { type: 'ed25519', bits: 4096, comment: '' },
      controls: [
        { type: 'select', key: 'type', label: 'Key type', options: [['ed25519', 'Ed25519 (recommended)'], ['rsa', 'RSA']] },
        { type: 'select', key: 'bits', label: 'RSA size', options: [[3072, '3072 bits'], [4096, '4096 bits'], [2048, '2048 bits (old servers)']], when: (o) => o.type === 'rsa' },
        { type: 'text', key: 'comment', label: 'Comment (often you@computer)', placeholder: 'me@laptop' },
      ],
      note: 'The private key is saved without a passphrase. To add one, run: ssh-keygen -p -f ~/.ssh/id_ed25519. Keep the private key file to yourself; put the .pub line on servers and in GitHub.',
      saveNote: 'Keys are made on this device and never saved or sent anywhere. Download them before you leave the page.',
      mount(api) { keyMount(api, async (o) => { const r = await sshKey(o); return { info: [['Type', r.type], ['Fingerprint', r.fingerprint]], files: [['Public key (paste this on servers)', r.publicKey, r.file + '.pub'], ['Private key (keep secret)', r.privateKey, r.file]], tip: 'On Mac or Linux: save both into ~/.ssh, then run chmod 600 ~/.ssh/' + r.file + '. On Windows: C:\\Users\\you\\.ssh. On an iPhone, save them to Files and import them into your SSH app.' }; }, 'Make SSH key'); },
    },
    'rsa-key-generator': {
      kind: 'custom', defaults: { bits: 2048, format: 'pkcs8' },
      controls: [
        { type: 'select', key: 'bits', label: 'Size', options: [[2048, '2048 bits'], [3072, '3072 bits'], [4096, '4096 bits (slower)']] },
        { type: 'select', key: 'format', label: 'PEM format', options: [['pkcs8', 'PKCS#8 and SPKI (BEGIN PRIVATE KEY)'], ['pkcs1', 'PKCS#1 (BEGIN RSA PRIVATE KEY)']] },
      ],
      note: 'PKCS#8 works with almost everything. Pick PKCS#1 only when older software asks for "RSA PRIVATE KEY". Public exponent 65537.',
      saveNote: 'Keys are made on this device and never saved or sent anywhere. Download them before you leave the page.',
      mount(api) { keyMount(api, async (o) => { const r = await rsaKey(o); return { info: [['Size', o.bits + ' bits'], ['Public key SHA-256', r.fingerprint]], files: [['Public key', r.publicPem, 'rsa-' + o.bits + '-public.pem'], ['Private key (keep secret)', r.privatePem, 'rsa-' + o.bits + '-private.pem'], ['Public key as JWK', JSON.stringify(r.jwkPublic, null, 2), 'rsa-' + o.bits + '-public.jwk.json']] }; }, 'Make RSA keys'); },
    },
    'key-pair-generator': {
      kind: 'custom', defaults: { type: 'ec-p256' },
      controls: [{ type: 'select', key: 'type', label: 'Key type', options: Object.entries(KEY_TYPES).map(([k, v]) => [k, v.label]) }],
      note: 'Files are PEM (PKCS#8 private, SPKI public), plus JWK for web apps. ES256 (P-256) and Ed25519 keys are small and fast; X25519 and ECDH keys are for agreeing on a shared secret, not for signing.',
      saveNote: 'Keys are made on this device and never saved or sent anywhere. Download them before you leave the page.',
      mount(api) { keyMount(api, async (o) => { const r = await keyPair(o.type); const base = o.type; return { info: [['Type', r.label], ['Key ID (kid)', r.kid]], files: [['Public key', r.publicPem, base + '-public.pem'], ['Private key (keep secret)', r.privatePem, base + '-private.pem'], ['Public JWK', JSON.stringify(r.jwkPublic, null, 2), base + '-public.jwk.json'], ['Private JWK (keep secret)', JSON.stringify(r.jwkPrivate, null, 2), base + '-private.jwk.json']] }; }, 'Make key pair'); },
    },
    'text-redactor': {
      kind: 'custom', defaults: { email: true, phone: true, card: true, ssn: true, sin: true, iban: true, ip: false, url: false, date: false, mask: 'label', words: '', pattern: '' },
      controls: [
        { type: 'select', key: 'mask', label: 'Replace with', options: [['label', '[EMAIL], [PHONE]…'], ['redacted', '[REDACTED]'], ['block', '████ (same length)'], ['stars', '**** (same length)'], ['last4', 'Keep the last 4 (••••1234)']] },
        ...REDACT.map((r) => ({ type: 'check', key: r.id, label: r.label })),
      ],
      note: 'Patterns catch the usual formats, not every one. Read the result before you share it. Card numbers and SINs are only hidden when their check digit is right, which skips most random numbers.',
      saveNote: 'Your text stays on this device and is never saved or sent anywhere.',
      mount(api) {
        const input = h('textarea', { class: 'input sk-in', rows: 8, placeholder: 'Paste text with personal details' }), out = h('textarea', { class: 'input sk-in', readonly: true, rows: 8 }), meta = h('div');
        input.value = 'Hi team, please call Dana Price at (416) 555-0199 or email dana.price@example.com.\nCard on file: 4111 1111 1111 1111, SIN 046 454 286.\nServer 192.168.1.20 logs are at https://intranet.example.com/logs?id=88';
        const words = h('textarea', { class: 'input sk-in', rows: 2, placeholder: 'Names or words to hide, one per line or separated by commas' }), pattern = secretInput('Your own pattern (regular expression), optional');
        words.value = 'Dana Price';
        api.out.append(h('label', { class: 'sk-lab' }, 'Text'), input, h('label', { class: 'sk-lab' }, 'Also hide these words'), words, h('label', { class: 'sk-lab' }, 'Your own pattern'), pattern, h('label', { class: 'sk-lab' }, 'Redacted text'), out, meta,
          h('div', { class: 'sk-row' }, copyBtn(() => out.value, 'Copy'), btn('download', 'Save .txt', () => saveText(out.value, 'redacted.txt'))));
        api.update = () => {
          PW.clear(meta);
          const types = {}; REDACT.forEach((r) => { types[r.id] = !!api.opts[r.id]; });
          let r; try { r = redact(input.value, { types, mask: api.opts.mask, words: words.value, pattern: pattern.value }); } catch (e) { meta.appendChild(errBox(e.message)); out.value = ''; return; }
          out.value = r.text;
          const NAMES = { email: ['email address', 'email addresses'], card: ['card number', 'card numbers'], iban: ['IBAN', 'IBANs'], ssn: ['US Social Security number', 'US Social Security numbers'], sin: ['Canadian SIN', 'Canadian SINs'], phone: ['phone number', 'phone numbers'], ip: ['IP address', 'IP addresses'], url: ['web link', 'web links'], date: ['date', 'dates'], word: ['word', 'words'] };
          const parts = Object.entries(r.counts).map(([k, v]) => { const nm = NAMES[k] || ['pattern match', 'pattern matches']; return v + ' ' + nm[v === 1 ? 0 : 1]; });
          meta.appendChild(h('p', { class: 'sk-meta' }, r.hits.length ? 'Hidden: ' + parts.join(', ') + '.' : 'Nothing found to hide.'));
        };
        [input, words, pattern].forEach((el) => el.addEventListener('input', PW.debounce(() => api.update(), 120)));
      },
    },
  };
  const SAMPLE_SECRET = 'pocketnimbus-sample-secret-change-me-0123456789';
  const SAMPLE_JWT = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyXzEyMyIsIm5hbWUiOiJTYW0gRXhhbXBsZSIsInJvbGUiOiJlZGl0b3IiLCJpYXQiOjE3OTYwMDAwMDAsImV4cCI6MTc5NjAwMzYwMH0.bNGkmdP8JBbrrp8kkGKrq7xckLHQ9DP7KkOeWSst_1Y';

  function jsonBlock(title, obj, names) {
    const rows = [];
    for (const [k, v] of Object.entries(obj)) {
      const label = names[k] ? names[k] + ' (' + k + ')' : k;
      const val = typeof v === 'string' ? v : JSON.stringify(v);
      rows.push(h('dt', null, label), h('dd', null, val, TIME_CLAIMS[k] && typeof v === 'number' ? h('small', null, fmtTime(v)) : null));
    }
    const pretty = JSON.stringify(obj, null, 2);
    return [h('div', { class: 'sk-row', style: 'justify-content:space-between;margin-top:14px' }, h('b', null, title), copyBtn(pretty)), h('dl', { class: 'sk-kv' }, ...rows), h('details', null, h('summary', { class: 'sk-meta' }, 'JSON'), h('pre', { class: 'sk-json' }, pretty))];
  }

  function keyMount(api, make, label) {
    const res = h('div'), go = btn('key-round', label, run, true);
    api.out.append(h('div', { class: 'sk-row', style: 'margin-top:0' }, go), res);
    let busy = false;
    async function run() {
      if (busy) return; busy = true; go.disabled = true; const was = go.lastChild.textContent; go.lastChild.textContent = 'Making keys…';
      PW.clear(res);
      const t0 = Date.now();
      try {
        const r = await make(api.opts);
        res.appendChild(h('dl', { class: 'sk-kv' }, ...r.info.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)])));
        for (const [title, text, name] of r.files) {
          const ta = h('textarea', { class: 'input sk-in sk-mono', readonly: true, rows: Math.min(12, text.split('\n').length + 1) }); ta.value = text;
          res.append(h('label', { class: 'sk-lab', style: 'margin-top:14px' }, title), ta, h('div', { class: 'sk-row', style: 'margin-top:6px' }, copyBtn(text, 'Copy'), btn('download', 'Save ' + name, () => saveText(text, name, 'application/octet-stream'))));
        }
        const all = btn('download', 'Save all as ZIP', async () => { const z = await PW.zip(r.files.map(([, text, name]) => ({ name, blob: new Blob([text], { type: 'text/plain' }) }))); PW.download(z, 'keys.zip'); });
        res.appendChild(h('div', { class: 'sk-row', style: 'margin-top:14px' }, all));
        if (r.tip) res.appendChild(h('p', { class: 'sk-meta' }, r.tip));
        res.appendChild(h('p', { class: 'sk-meta' }, 'Made in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s.'));
      } catch (e) { res.appendChild(errBox(e.message)); }
      busy = false; go.disabled = false; go.lastChild.textContent = was;
    }
    api.update = (key) => { if (key) { PW.clear(res); res.appendChild(h('p', { class: 'sk-meta' }, 'Press "' + label + '" to make new keys with these settings.')); } };
    run();
  }

  function mount(root, id) {
    const spec = TOOLS[id];
    if (!spec) throw new Error('Unknown security tool ' + id);
    return spec.kind === 'list' ? mountList(root, id, spec) : mountTool(root, id, spec);
  }

  PW.secKit = {
    mount, TOOLS, randomBytes, randInt, toHex, fromHex, b64, b64url, fromB64, toB32, fromB32, password, passwordBits, passphrase, passphraseBits, pins, weakPin, randomStrings, randomHex, randomB64,
    secret, SECRET_KINDS, uuid4, uuid7, uuids, inspectUuid, hashText, encryptText, decryptText, parseOtp, hotp, totp, sshKey, rsaKey, keyPair, KEY_TYPES, decodeJwt, verifyJwt, signJwt, inspectJwt, jwtStatus,
    findSensitive, redact, luhn, strength, crackTime, pem, unpem, pkcs8ToPkcs1, spkiToPkcs1, pkcs1ToPkcs8, pkcs1PubToSpki, JWT_ALGS, SAMPLE_JWT, SAMPLE_SECRET,
  };
})(window.PW);
