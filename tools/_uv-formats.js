/* More file types for the Universal File Viewer, read in the browser with no outside libraries:
 * ebooks (EPUB, MOBI and AZW, FB2, CBZ comics), OpenDocument text and slides (ODT, ODP, ODG), RTF, old Word and
 * PowerPoint files (DOC, PPT), Apple Pages, Numbers and Keynote previews, Jupyter notebooks, email (EML, MBOX,
 * Outlook MSG), contacts (VCF) and calendars (ICS), subtitles (SRT, VTT, ASS, SSA, SBV), GPS tracks and maps (GPX,
 * KML, KMZ, GeoJSON), SQLite databases, torrents, Apple binary property lists, HAR network logs, diffs and patches,
 * RAR listings, 3D models (STL, OBJ, PLY, OFF, glTF and GLB, 3MF), and pictures the browser cannot show by itself
 * (Photoshop PSD, camera RAW previews, TGA, QOI, Netpbm, SVGZ).
 * Loaded by tools/universal-viewer.js. Parsers are plain functions so they can be tested on their own. */
(function (PW) {
  'use strict';
  const h = (...a) => PW.h(...a);
  const td = (enc) => { try { return new TextDecoder(enc); } catch (e) { return new TextDecoder('utf-8'); } };
  const latin1 = (u8, a, b) => { let s = ''; const e = Math.min(u8.length, b == null ? u8.length : b); for (let i = a || 0; i < e; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, Math.min(e, i + 8192))); return s; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(s); };
  const dataUri = (u8, mime) => 'data:' + (mime || 'application/octet-stream') + ';base64,' + b64(u8);
  const MIME_OF = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp', avif: 'image/avif', css: 'text/css', ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2' };
  const mimeOf = (name) => MIME_OF[String(name).split('.').pop().toLowerCase()] || 'application/octet-stream';
  const imgMime = (u8) => (u8[0] === 0xff && u8[1] === 0xd8 ? 'image/jpeg' : u8[0] === 0x89 && u8[1] === 0x50 ? 'image/png' : u8[0] === 0x47 && u8[1] === 0x49 ? 'image/gif' : u8[0] === 0x42 && u8[1] === 0x4d ? 'image/bmp' : latin1(u8, 8, 12) === 'WEBP' ? 'image/webp' : /<svg/i.test(latin1(u8, 0, 300)) ? 'image/svg+xml' : '');
  const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
  const u16be = (u8, o) => (u8[o] << 8) | u8[o + 1], u32be = (u8, o) => ((u8[o] << 24) >>> 0) + (u8[o + 1] << 16) + (u8[o + 2] << 8) + u8[o + 3];
  const u16le = (u8, o) => u8[o] | (u8[o + 1] << 8), u32le = (u8, o) => (u8[o] | (u8[o + 1] << 8) | (u8[o + 2] << 16)) + u8[o + 3] * 16777216;
  const fileTime = (lo, hi) => { const ms = (hi * 4294967296 + lo) / 10000 - 11644473600000; return ms > 0 && ms < 4e12 ? new Date(ms) : null; };
  const fmtDate = (d) => (d && !isNaN(d) ? d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
  /** Parse XML text, without a DOM in tests if PW.xmlParser is set. */
  const parseXml = (s) => { const P = PW.xmlParser || (typeof DOMParser !== 'undefined' ? DOMParser : null); if (!P) throw new Error('No XML reader here.'); return new P().parseFromString(String(s).replace(/^\uFEFF/, ''), 'application/xml'); };
  const local = (n) => (n.localName || n.nodeName || '').replace(/^.*:/, '');
  const kidsOf = (n) => Array.from(n.childNodes || []).filter((c) => c.nodeType === 1);
  const byLocal = (n, name) => { const out = []; const walk = (x) => { for (const c of kidsOf(x)) { if (local(c) === name) out.push(c); walk(c); } }; walk(n); return out; };
  const attr = (n, name) => { if (!n || !n.attributes) return null; for (const a of Array.from(n.attributes)) if (a.name === name || a.name.replace(/^.*:/, '') === name) return a.value; return null; };
  const textOf = (n) => (n ? n.textContent || '' : '');

  /* ================================================================== *
   * Microsoft compound files (old Office: DOC, XLS, PPT, Outlook MSG)
   * ================================================================== */
  function cfb(u8) {
    if (!(u8[0] === 0xd0 && u8[1] === 0xcf && u8[2] === 0x11 && u8[3] === 0xe0)) throw new Error('This is not a Microsoft compound file.');
    const END = 0xfffffffa, ssz = 1 << u16le(u8, 30), mssz = 1 << u16le(u8, 32);
    const nFat = u32le(u8, 44), dirStart = u32le(u8, 48), miniCut = u32le(u8, 56), miniFatStart = u32le(u8, 60), difStart = u32le(u8, 68);
    const at = (s) => (s + 1) * ssz;
    const fatSecs = [];
    for (let i = 0; i < 109 && fatSecs.length < nFat; i++) { const v = u32le(u8, 76 + i * 4); if (v < END) fatSecs.push(v); }
    for (let d = difStart, g = 0; d < END && fatSecs.length < nFat && g < 100000; g++) {
      const o = at(d); if (o + ssz > u8.length) break;
      for (let i = 0; i < ssz / 4 - 1 && fatSecs.length < nFat; i++) { const v = u32le(u8, o + i * 4); if (v < END) fatSecs.push(v); }
      d = u32le(u8, o + ssz - 4);
    }
    const per = ssz / 4, fat = new Uint32Array(fatSecs.length * per);
    fatSecs.forEach((s, k) => { const o = at(s); for (let i = 0; i < per; i++) fat[k * per + i] = o + i * 4 + 4 <= u8.length ? u32le(u8, o + i * 4) : 0xfffffffe; });
    const chain = (start, tbl) => { const out = []; for (let s = start, g = 0; s < END && s < tbl.length && g < 2e6; g++) { out.push(s); s = tbl[s]; } return out; };
    const readChain = (start, size) => {
      const c = chain(start, fat), out = new Uint8Array(c.length * ssz);
      c.forEach((s, i) => out.set(u8.subarray(at(s), Math.min(u8.length, at(s) + ssz)), i * ssz));
      return size == null ? out : out.subarray(0, Math.min(size, out.length));
    };
    const dir = readChain(dirStart), entries = [];
    for (let o = 0; o + 128 <= dir.length; o += 128) {
      const nl = u16le(dir, o + 64);
      entries.push({ name: nl >= 2 && nl <= 64 ? td('utf-16le').decode(dir.subarray(o, o + nl - 2)) : '', type: dir[o + 66], left: u32le(dir, o + 68), right: u32le(dir, o + 72), child: u32le(dir, o + 76), start: u32le(dir, o + 116), size: u32le(dir, o + 120) });
    }
    const root = entries[0] || { start: END };
    const mini = root.start < END ? readChain(root.start) : new Uint8Array(0);
    let miniFat = new Uint32Array(0);
    if (miniFatStart < END) { const b = readChain(miniFatStart); miniFat = new Uint32Array(b.length >> 2); for (let i = 0; i < miniFat.length; i++) miniFat[i] = u32le(b, i * 4); }
    function read(e) {
      if (!e) return null;
      if (e.type === 2 && e.size < miniCut) {
        const c = chain(e.start, miniFat), out = new Uint8Array(c.length * mssz);
        c.forEach((s, i) => out.set(mini.subarray(s * mssz, (s + 1) * mssz), i * mssz));
        return out.subarray(0, e.size);
      }
      return readChain(e.start, e.size);
    }
    function kids(idx) {
      const out = [], seen = new Set();
      const walk = (i) => { if (i >= entries.length || seen.has(i)) return; seen.add(i); const e = entries[i]; walk(e.left); out.push(i); walk(e.right); };
      if (entries[idx]) walk(entries[idx].child);
      return out.map((i) => entries[i]);
    }
    /** Every stream, by path ('Storage/Stream'). */
    const paths = new Map();
    const walkDir = (idx, pre, depth) => { if (depth > 12) return; for (const e of kids(idx)) { const p = pre + e.name; e.path = p; paths.set(p, e); if (e.type === 1) walkDir(entries.indexOf(e), p + '/', depth + 1); } };
    walkDir(0, '', 0);
    return { entries, paths, read, get: (p) => read(paths.get(p)), has: (p) => paths.has(p), list: (pre) => Array.from(paths.keys()).filter((p) => p.startsWith(pre || '')) };
  }

  /** Text of an old Word file (Word 97 to 2003), from its piece table. */
  function docText(u8) {
    const c = cfb(u8), wd = c.get('WordDocument');
    if (!wd || wd.length < 0x1aa) throw new Error('This old Office file has no Word text in it.');
    if (u16le(wd, 0) !== 0xa5ec) throw new Error('This Word file is older than Word 97, which is not supported.');
    const flags = u16le(wd, 0x0a);
    if (flags & 0x0100) throw new Error('This Word file is protected with a password.');
    const table = c.get(flags & 0x0200 ? '1Table' : '0Table');
    const fcClx = u32le(wd, 0x01a2), lcbClx = u32le(wd, 0x01a6);
    let out = '';
    if (table && lcbClx && fcClx + lcbClx <= table.length) {
      let p = fcClx;
      while (table[p] === 1) p += 3 + u16le(table, p + 1);
      if (table[p] !== 2) throw new Error('The text table of this Word file is damaged.');
      const lcb = u32le(table, p + 1), pl = p + 5, n = Math.floor((lcb - 4) / 12);
      for (let i = 0; i < n; i++) {
        const cp0 = u32le(table, pl + i * 4), cp1 = u32le(table, pl + (i + 1) * 4), pcd = pl + (n + 1) * 4 + i * 8;
        let fc = u32le(table, pcd + 2); const cnt = cp1 - cp0;
        if (cnt <= 0 || cnt > 5e7) continue;
        if (fc & 0x40000000) { fc = (fc & 0x3fffffff) / 2; out += td('windows-1252').decode(wd.subarray(fc, fc + cnt)); }
        else out += td('utf-16le').decode(wd.subarray(fc, fc + cnt * 2));
      }
    } else { // fallback: the text starts right after the FIB in simple files
      const ccp = u32le(wd, 0x4c), fcMin = u32le(wd, 0x18);
      out = td('windows-1252').decode(wd.subarray(fcMin, fcMin + ccp));
    }
    return cleanWordText(out);
  }
  function cleanWordText(s) {
    let r = '', depth = 0, inst = [];
    for (const ch of s) {
      const c = ch.charCodeAt(0);
      if (c === 0x13) { depth++; inst.push(true); continue; }
      if (c === 0x14) { if (inst.length) inst[inst.length - 1] = false; continue; }
      if (c === 0x15) { depth = Math.max(0, depth - 1); inst.pop(); continue; }
      if (inst.length && inst[inst.length - 1]) continue; // field instructions are skipped, their results kept
      if (c === 13) r += '\n'; else if (c === 7) r += '\t'; else if (c === 11) r += '\n'; else if (c === 12) r += '\n\n'; else if (c === 9) r += '\t';
      else if (c === 0x1e) r += '-'; else if (c === 0x1f) { /* soft hyphen */ } else if (c === 0xa0) r += ' '; else if (c >= 32 || c === 10) r += ch;
    }
    return r.replace(/\t\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  /** Text of each slide of an old PowerPoint file (97 to 2003). */
  function pptText(u8) {
    const c = cfb(u8), s = c.get('PowerPoint Document');
    if (!s) throw new Error('This old Office file has no PowerPoint slides in it.');
    if (c.has('EncryptedSummary')) throw new Error('This PowerPoint file is protected with a password.');
    const list = [], draw = [];
    let curList = null, curDraw = null;
    const atomText = (type, o, len) => (type === 0x0fa0 ? td('utf-16le').decode(s.subarray(o, o + len)) : td('windows-1252').decode(s.subarray(o, o + len)));
    function walk(start, end, ctx, depth) {
      let p = start;
      while (p + 8 <= end && depth < 30) {
        const vi = u16le(s, p), type = u16le(s, p + 2), len = u32le(s, p + 4), body = p + 8;
        if (body + len > end + 8 && len > end - body) break;
        const inst = vi >> 4;
        if ((vi & 0xf) === 0xf) {
          let c2 = ctx;
          if (type === 0x03ee) { curDraw = []; draw.push(curDraw); c2 = 'slide'; }
          else if (type === 0x03f8 || type === 0x0fc9 || type === 0x03f0 || type === 0x0ff5) c2 = 'skip';
          else if (type === 0x0ff0) c2 = inst === 0 ? 'list' : 'skip';
          walk(body, Math.min(end, body + len), c2, depth + 1);
        } else if (type === 0x03f3 && ctx === 'list') { curList = []; list.push(curList); }
        else if ((type === 0x0fa0 || type === 0x0fa8) && ctx !== 'skip') {
          const t = atomText(type, body, len).replace(/\r/g, '\n').replace(/\x0b/g, '\n').trim();
          if (t && !/^\*$/.test(t)) { if (ctx === 'list' && curList) curList.push(t); else if (ctx === 'slide' && curDraw) curDraw.push(t); }
        }
        p = body + len;
      }
    }
    walk(0, s.length, '', 0);
    const n = Math.max(list.length, draw.length), slides = [];
    for (let i = 0; i < n; i++) { const seen = new Set(), t = []; for (const x of (list[i] || []).concat(draw[i] || [])) if (!seen.has(x)) { seen.add(x); t.push(x); } slides.push(t); }
    return slides;
  }

  /** An Outlook .msg email. */
  function msgParse(u8) {
    const c = cfb(u8);
    const str = (pre, id) => {
      const u = c.get(pre + '__substg1.0_' + id + '001F'); if (u) return td('utf-16le').decode(u).replace(/\0+$/, '');
      const a = c.get(pre + '__substg1.0_' + id + '001E'); if (a) return td('windows-1252').decode(a).replace(/\0+$/, '');
      return '';
    };
    const bin = (pre, id) => c.get(pre + '__substg1.0_' + id + '0102');
    const props = (pre, top) => { const out = {}; const p = c.get(pre + '__properties_version1.0'); if (!p) return out; for (let o = top ? 32 : 8; o + 16 <= p.length; o += 16) { const tag = u32le(p, o); out[(tag >>> 0).toString(16).padStart(8, '0').toUpperCase()] = [u32le(p, o + 8), u32le(p, o + 12)]; } return out; };
    if (!c.paths.has('__substg1.0_0037001F') && !c.paths.has('__substg1.0_0037001E') && !c.list('__substg1.0_').length) throw new Error('This compound file is not an Outlook email.');
    const P = props('', true), when = (k) => (P[k] ? fileTime(P[k][0], P[k][1]) : null);
    const date = when('00390040') || when('0E060040') || when('30070040');
    const recips = [];
    for (const p of c.list('__recip_version1.0_#')) if (/^__recip_version1\.0_#[0-9A-F]{8}$/i.test(p)) {
      const pre = p + '/', rp = props(pre, false), type = rp['0C150003'] ? rp['0C150003'][0] : 1;
      recips.push({ name: str(pre, '3001'), email: str(pre, '39FE') || str(pre, '3003'), type: type === 2 ? 'Cc' : type === 3 ? 'Bcc' : 'To' });
    }
    const atts = [];
    for (const p of c.list('__attach_version1.0_#')) if (/^__attach_version1\.0_#[0-9A-F]{8}$/i.test(p)) {
      const pre = p + '/', data = bin(pre, '3701');
      const nested = c.list(pre + '__substg1.0_3701000D/').length > 0;
      atts.push({ name: str(pre, '3707') || str(pre, '3704') || str(pre, '3001') || (nested ? 'attached email.msg' : 'attachment'), mime: str(pre, '370E'), cid: str(pre, '3712'), data: data || new Uint8Array(0), embedded: nested });
    }
    let html = '';
    const hb = bin('', '1013') || c.get('__substg1.0_1013001E') || c.get('__substg1.0_1013001F');
    if (hb) { const cp = P['3FDE0003'] ? P['3FDE0003'][0] : 0; html = c.paths.has('__substg1.0_1013001F') ? td('utf-16le').decode(hb) : td(cp === 65001 || !cp ? 'utf-8' : 'windows-' + cp).decode(hb); }
    const fromName = str('', '0C1A') || str('', '0042'), fromEmail = str('', '5D01') || str('', '0C1F') || str('', '0065');
    return {
      subject: str('', '0037'), from: fromName && fromEmail && fromName !== fromEmail ? fromName + ' <' + fromEmail + '>' : fromName || fromEmail,
      to: recips.filter((r) => r.type === 'To').map((r) => (r.name && r.email && r.name !== r.email ? r.name + ' <' + r.email + '>' : r.name || r.email)).join(', ') || str('', '0E04'),
      cc: recips.filter((r) => r.type === 'Cc').map((r) => r.name || r.email).join(', ') || str('', '0E03'),
      date, text: str('', '1000'), html, headers: str('', '007D'),
      attachments: atts,
    };
  }

  /* ================================================================== *
   * Email (MIME): EML and MBOX
   * ================================================================== */
  function decodeWords(s) {
    return String(s || '').replace(/(=\?[^?]+\?[bBqQ]\?[^?]*\?=)\s+(?==\?)/g, '$1').replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=/g, (m, cs, enc, txt) => {
      try {
        let bytes;
        if (enc.toUpperCase() === 'B') { const bin = atob(txt); bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0)); }
        else { const t = txt.replace(/_/g, ' '); bytes = qpBytes(t); }
        return td(cs.replace(/\*.*$/, '')).decode(bytes);
      } catch (e) { return m; }
    });
  }
  function qpBytes(s) {
    const out = []; s = s.replace(/=\r?\n/g, '');
    for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '=' && /^[0-9A-Fa-f]{2}$/.test(s.substr(i + 1, 2))) { out.push(parseInt(s.substr(i + 1, 2), 16)); i += 2; } else out.push(c.charCodeAt(0) & 255); }
    return new Uint8Array(out);
  }
  function headerParams(v) {
    const parts = [], re = /;\s*([^=;\s]+)\s*=\s*("(?:[^"\\]|\\.)*"|[^;]*)/g; let m;
    const main = String(v || '').split(';')[0].trim().toLowerCase();
    const p = {}, cont = {};
    while ((m = re.exec(v))) {
      let k = m[1].toLowerCase(), val = m[2].trim();
      if (val[0] === '"') val = val.slice(1, -1).replace(/\\(.)/g, '$1');
      const star = k.match(/^(.+?)\*(\d+)?\*?$/);
      if (star) { const name = star[1]; (cont[name] = cont[name] || []).push({ i: +(star[2] || 0), val, enc: /\*$/.test(k) }); }
      else p[k] = decodeWords(val);
      parts.push(k);
    }
    for (const [name, list] of Object.entries(cont)) {
      list.sort((a, b) => a.i - b.i);
      let charset = 'utf-8', raw = '';
      list.forEach((x, n) => { let v2 = x.val; if (x.enc && n === 0) { const mm = v2.match(/^([^']*)'[^']*'(.*)$/); if (mm) { charset = mm[1] || charset; v2 = mm[2]; } } raw += x.enc ? v2 : encodeURIComponent(v2); });
      try { p[name] = td(charset).decode(Uint8Array.from(unescape(raw.replace(/%(?![0-9A-Fa-f]{2})/g, '%25')), (ch) => ch.charCodeAt(0))); } catch (e) { p[name] = raw; }
    }
    return { value: main, params: p };
  }
  /** Parse a MIME message from bytes. Returns headers, the text and HTML bodies, and attachments. */
  function mimeParse(u8, depth) {
    const s = typeof u8 === 'string' ? u8 : latin1(u8);
    const m = s.match(/\r?\n\r?\n/);
    const hdrText = m ? s.slice(0, m.index) : s, body = m ? s.slice(m.index + m[0].length) : '';
    const headers = [];
    for (const line of hdrText.split(/\r?\n/)) { if (/^[ \t]/.test(line) && headers.length) headers[headers.length - 1][1] += ' ' + line.trim(); else { const i = line.indexOf(':'); if (i > 0) headers.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]); } }
    const get = (k) => { const x = headers.find((hh) => hh[0].toLowerCase() === k.toLowerCase()); return x ? x[1] : ''; };
    const out = { headers: headers.map(([k, v]) => [k, decodeWords(v)]), get: (k) => decodeWords(get(k)), text: '', html: '', parts: [], attachments: [] };
    walkPart(get, body, out, depth || 0);
    return out;
  }
  function partBytes(get, body) {
    const enc = get('content-transfer-encoding').toLowerCase().trim();
    if (enc === 'base64') { try { const bin = atob(body.replace(/[^A-Za-z0-9+/=]/g, '').replace(/=+[^=]*$/, (x) => x.replace(/[^=]/g, ''))); return Uint8Array.from(bin, (c) => c.charCodeAt(0)); } catch (e) { return new Uint8Array(0); } }
    if (enc === 'quoted-printable') return qpBytes(body);
    return Uint8Array.from(body, (c) => c.charCodeAt(0) & 255);
  }
  function walkPart(get, body, out, depth) {
    const ct = headerParams(get('content-type') || 'text/plain; charset=us-ascii'), cd = headerParams(get('content-disposition'));
    const type = ct.value || 'text/plain';
    if (/^multipart\//.test(type) && ct.params.boundary && depth < 20) {
      const bnd = '--' + ct.params.boundary;
      const pieces = body.split(new RegExp('(?:^|\\r?\\n)' + bnd.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:--)?[ \\t]*(?=\\r?\\n|$)'));
      for (const piece of pieces.slice(1)) {
        const p2 = piece.replace(/^\r?\n/, '');
        if (!p2.trim()) continue;
        const m = p2.match(/\r?\n\r?\n/);
        const ht = m ? p2.slice(0, m.index) : p2, b2 = m ? p2.slice(m.index + m[0].length) : '';
        if (/^\s*$/.test(ht) && !b2) continue;
        const hs = [];
        for (const line of ht.split(/\r?\n/)) { if (/^[ \t]/.test(line) && hs.length) hs[hs.length - 1][1] += ' ' + line.trim(); else { const i = line.indexOf(':'); if (i > 0) hs.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]); } }
        const g2 = (k) => { const x = hs.find((hh) => hh[0].toLowerCase() === k); return x ? x[1] : ''; };
        walkPart(g2, b2, out, depth + 1);
        if (type === 'multipart/alternative' && out._alt) delete out._alt;
      }
      return;
    }
    const bytes = partBytes(get, body);
    const name = cd.params.filename || ct.params.name || '';
    const cid = (get('content-id') || '').replace(/^<|>$/g, '').trim();
    const isAtt = cd.value === 'attachment' || (name && !/^text\/(plain|html)$/.test(type)) || (!/^text\//.test(type) && type !== 'message/delivery-status');
    if (!isAtt && (type === 'text/plain' || type === 'text/html')) {
      const text = td((ct.params.charset || 'utf-8').replace(/^(us-ascii|ascii)$/i, 'windows-1252')).decode(bytes);
      if (type === 'text/html' && !out.html) out.html = text; else if (type === 'text/plain' && !out.text) out.text = text;
      else out.attachments.push({ name: name || (type === 'text/html' ? 'part.html' : 'part.txt'), mime: type, data: bytes, cid });
      return;
    }
    out.attachments.push({ name: name || (type === 'message/rfc822' ? 'attached email.eml' : 'attachment' + (cid ? '-' + cid.replace(/[^\w.-]/g, '') : '') + '.' + (type.split('/')[1] || 'bin').replace(/[^\w]/g, '')), mime: type, data: bytes, cid, inline: cd.value === 'inline' || (!!cid && !cd.value) });
  }
  /** Split an MBOX file into messages (as strings). */
  function mboxSplit(s, max) {
    const out = [], re = /(?:^|\n)From [^\n]*\n/g; let m, last = -1;
    while ((m = re.exec(s))) { const start = m.index + (s[m.index] === '\n' ? 1 : 0); if (last >= 0) out.push(s.slice(last, start)); last = start + m[0].length - (s[m.index] === '\n' ? 1 : 0); if (out.length >= max) break; }
    if (last >= 0 && out.length < max) out.push(s.slice(last));
    return out.map((x) => x.replace(/^>(>*From )/gm, '$1'));
  }

  /* ================================================================== *
   * RTF
   * ================================================================== */
  const RTF_SKIP = new Set(['fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'object', 'header', 'footer', 'headerl', 'headerr', 'headerf', 'footerl', 'footerr', 'footerf', 'fldinst', 'themedata', 'colorschememapping', 'latentstyles', 'datastore', 'xmlnstbl', 'rsidtbl', 'generator', 'listtable', 'listoverridetable', 'revtbl', 'pgdsctbl', 'filetbl', 'mmathPr', 'listtext', 'pntext', 'pntxta', 'pntxtb', 'bkmkstart', 'bkmkend', 'xe', 'tc', 'shppict', 'nonshppict', 'blipuid', 'sp', 'sn', 'sv', 'author', 'operator', 'title', 'subject', 'keywords', 'comment', 'doccomm', 'company']);
  /** RTF to simple HTML: paragraphs, bold, italic, underline, tables as rows, pictures (PNG and JPEG). */
  function rtfToHtml(src) {
    let i = 0, cp = 'windows-1252';
    const st = [{ b: 0, i: 0, u: 0, skip: false, uc: 1 }];
    let cur = st[0], paras = [], para = '', run = '', runFmt = '', bytes = [], skipChars = 0, inTbl = false, row = [], rows = null;
    const closeTable = () => { flushRun(); if (row.length) { rows.push(row); row = []; } if (rows.length) paras.push('<table>' + rows.map((r) => '<tr>' + r.map((x) => '<td>' + x + '</td>').join('') + '</tr>').join('') + '</table>'); rows = null; };
    const fmtKey = () => (cur.b ? 'b' : '') + (cur.i ? 'i' : '') + (cur.u ? 'u' : '');
    const flushBytes = () => { if (bytes.length) { run += td(cp).decode(new Uint8Array(bytes)); bytes = []; } };
    const flushRun = () => {
      flushBytes(); if (!run) return;
      let t = esc(run); if (runFmt.includes('u')) t = '<u>' + t + '</u>'; if (runFmt.includes('i')) t = '<i>' + t + '</i>'; if (runFmt.includes('b')) t = '<b>' + t + '</b>';
      para += t; run = '';
    };
    const emit = (t) => { if (cur.skip) return; if (skipChars > 0) { skipChars--; return; } const k = fmtKey(); if (k !== runFmt) { flushRun(); runFmt = k; } flushBytes(); run += t; };
    const emitByte = (b) => { if (cur.skip) return; if (skipChars > 0) { skipChars--; return; } const k = fmtKey(); if (k !== runFmt) { flushRun(); runFmt = k; } bytes.push(b); };
    const endPara = () => { flushRun(); if (rows) row.push(para); else paras.push('<p>' + (para || '&nbsp;') + '</p>'); para = ''; };
    const pictures = [];
    while (i < src.length) {
      const c = src[i];
      if (c === '{') { st.push(Object.assign({}, cur)); cur = st[st.length - 1]; i++; if (src.startsWith('\\*', i)) { cur.skip = true; } continue; }
      if (c === '}') { flushRun(); const was = cur; st.pop(); cur = st[st.length - 1] || st[0] || was; if (!st.length) { st.push(was); cur = was; } i++; continue; }
      if (c === '\\') {
        const n = src[i + 1];
        if (n === '\'') { const hx = src.substr(i + 2, 2); emitByte(parseInt(hx, 16) || 0x3f); i += 4; continue; }
        if (n === '\\' || n === '{' || n === '}') { emit(n); i += 2; continue; }
        if (n === '~') { emit('\u00a0'); i += 2; continue; }
        if (n === '_') { emit('-'); i += 2; continue; }
        if (n === '-' || n === '*' || n === ':') { i += 2; continue; }
        if (n === '\n' || n === '\r') { if (!cur.skip) endPara(); i += 2; continue; }
        const m = /^([a-zA-Z]{1,32})(-?\d{1,10})? ?/.exec(src.slice(i + 1, i + 50));
        if (!m) { i += 2; continue; }
        i += 1 + m[0].length;
        const w = m[1], num = m[2] == null ? null : +m[2];
        if (RTF_SKIP.has(w)) {
          if (w === 'pict' && !cur.skip) { // picture: keep PNG and JPEG data
            let depth = 1, j = i; while (j < src.length && depth) { if (src[j] === '{') depth++; else if (src[j] === '}') depth--; j++; }
            const grp = src.slice(i, j - 1), kind = /\\pngblip/.test(grp) ? 'image/png' : /\\jpegblip/.test(grp) ? 'image/jpeg' : '';
            const hex = grp.replace(/\\[a-z]+-?\d* ?/g, '').replace(/\{[^}]*\}/g, '').replace(/[^0-9a-fA-F]/g, '');
            if (kind && hex.length > 16) { const u = new Uint8Array(hex.length >> 1); for (let k = 0; k < u.length; k++) u[k] = parseInt(hex.substr(k * 2, 2), 16); flushRun(); para += '<img src="' + dataUri(u, kind) + '" alt="">'; pictures.push(kind); }
          }
          cur.skip = true; continue;
        }
        if (cur.skip) continue;
        switch (w) {
          case 'ansicpg': if (num && num !== 1252) cp = num === 65001 ? 'utf-8' : num === 932 ? 'shift_jis' : num === 936 ? 'gbk' : num === 949 ? 'euc-kr' : num === 950 ? 'big5' : 'windows-' + num; break;
          case 'par': case 'sect': if (rows && !inTbl) closeTable(); endPara(); break;
          case 'intbl': inTbl = true; break;
          case 'line': emit('\n'); flushRun(); para += '<br>'; break;
          case 'page': endPara(); paras.push('<hr>'); break;
          case 'tab': emit('\t'); break;
          case 'b': flushRun(); cur.b = num === 0 ? 0 : 1; break;
          case 'i': flushRun(); cur.i = num === 0 ? 0 : 1; break;
          case 'ul': flushRun(); cur.u = num === 0 ? 0 : 1; break;
          case 'ulnone': flushRun(); cur.u = 0; break;
          case 'plain': flushRun(); cur.b = cur.i = cur.u = 0; break;
          case 'uc': cur.uc = num || 0; break;
          case 'u': { let v = num; if (v < 0) v += 65536; emit(String.fromCharCode(v)); skipChars = cur.uc; break; }
          case 'emdash': emit('\u2014'); break; case 'endash': emit('\u2013'); break; case 'bullet': emit('\u2022'); break;
          case 'lquote': emit('\u2018'); break; case 'rquote': emit('\u2019'); break; case 'ldblquote': emit('\u201c'); break; case 'rdblquote': emit('\u201d'); break;
          case 'emspace': case 'enspace': case 'qmspace': emit(' '); break;
          case 'trowd': if (!rows) { flushRun(); if (para) endPara(); rows = []; } row = []; break;
          case 'cell': if (!rows) rows = []; endPara(); break;
          case 'row': if (rows) { rows.push(row); row = []; } break;
          case 'pard': inTbl = false; break;
          default: break;
        }
        continue;
      }
      if (c === '\r' || c === '\n') { i++; continue; }
      // plain text run
      let j = i; while (j < src.length && !'\\{}\r\n'.includes(src[j])) j++;
      const txt = src.slice(i, j);
      if (skipChars > 0) { const k = Math.min(skipChars, txt.length); skipChars -= k; if (txt.length > k) emit(txt.slice(k)); } else emit(txt);
      i = j;
    }
    flushRun(); if (rows) closeTable(); else if (para) endPara();
    return paras.join('\n');
  }

  /* ================================================================== *
   * MOBI / AZW / PalmDOC
   * ================================================================== */
  function palmUnpack(src) {
    const out = []; let i = 0;
    while (i < src.length) {
      const c = src[i++];
      if (c >= 1 && c <= 8) { for (let k = 0; k < c && i < src.length; k++) out.push(src[i++]); }
      else if (c < 0x80) out.push(c);
      else if (c >= 0xc0) out.push(32, c ^ 0x80);
      else { const m = (c << 8) | src[i++], dist = (m >> 3) & 0x7ff, len = (m & 7) + 3; for (let k = 0; k < len; k++) out.push(out[out.length - dist]); }
    }
    return out;
  }
  function trailingSize(rec, flags) {
    let num = 0, size = rec.length;
    for (let f = flags >> 1; f; f >>= 1) if (f & 1) { let bit = 0, res = 0, p = size - num; for (;;) { const v = rec[p - 1]; res |= (v & 0x7f) << bit; bit += 7; p--; if ((v & 0x80) || bit >= 28 || p === 0) break; } num += res; }
    if (flags & 1) num += (rec[size - num - 1] & 3) + 1;
    return num;
  }
  function mobiParse(u8) {
    const type = latin1(u8, 60, 68), n = u16be(u8, 76);
    if (!/^(BOOKMOBI|TEXtREAd)$/.test(type)) throw new Error('This is not a MOBI or PalmDOC ebook.');
    const offs = []; for (let k = 0; k < n; k++) offs.push(u32be(u8, 78 + k * 8));
    const rec = (k) => u8.subarray(offs[k], k + 1 < n ? offs[k + 1] : u8.length);
    const r0 = rec(0), comp = u16be(r0, 0), count = u16be(r0, 8), encr = u16be(r0, 12);
    if (encr) throw new Error('This ebook is locked with DRM, so it cannot be opened here.');
    if (comp === 17480) throw new Error('This ebook uses Huffman compression, which this viewer cannot read yet.');
    let enc = 'windows-1252', title = latin1(u8, 0, 32).replace(/\0.*$/, ''), first = 0, flags = 0, author = '';
    if (latin1(r0, 16, 20) === 'MOBI') {
      const hl = u32be(r0, 20); enc = u32be(r0, 28) === 65001 ? 'utf-8' : 'windows-1252';
      const tOff = u32be(r0, 84), tLen = u32be(r0, 88); if (tLen && tOff + tLen <= r0.length) title = td(enc).decode(r0.subarray(tOff, tOff + tLen));
      first = u32be(r0, 108); if (hl >= 0xe4 && r0.length >= 244) flags = u16be(r0, 242);
      if (u32be(r0, 128) & 0x40) { const ex = 16 + hl; if (latin1(r0, ex, ex + 4) === 'EXTH') { const cnt = u32be(r0, ex + 8); let p = ex + 12; for (let k = 0; k < cnt && p + 8 <= r0.length; k++) { const t = u32be(r0, p), l = u32be(r0, p + 4); if (t === 100) author = td(enc).decode(r0.subarray(p + 8, p + l)); p += l; } } }
    }
    const parts = [];
    for (let k = 1; k <= count && k < n; k++) {
      let r = rec(k); if (flags) r = r.subarray(0, Math.max(0, r.length - trailingSize(r, flags)));
      parts.push(comp === 2 ? Uint8Array.from(palmUnpack(r)) : r);
    }
    let len = 0; parts.forEach((p) => { len += p.length; });
    const all = new Uint8Array(len); let o = 0; parts.forEach((p) => { all.set(p, o); o += p.length; });
    let text = td(enc).decode(all);
    const images = [];
    if (first && first < n) for (let k = first; k < n; k++) { const r = rec(k), m = imgMime(r); if (m) images[k - first + 1] = { data: r, mime: m }; else if (/^(FLIS|FCIS|SRCS|RESC|BOUN|FDST|DATP|AUDI|VIDE|CRES|CMET|kind|\xe9\x8e\r\n)/.test(latin1(r, 0, 4))) continue; }
    const isHtml = /<(html|body|p|div|h\d)[\s>]/i.test(text.slice(0, 5000));
    if (!isHtml) text = text.split(/\r?\n/).map((l) => '<p>' + esc(l) + '</p>').join('');
    return { title, author, html: text, images, kind: type === 'TEXtREAd' ? 'PalmDOC' : 'MOBI' };
  }

  /* ================================================================== *
   * SQLite
   * ================================================================== */
  function sqliteOpen(u8) {
    if (latin1(u8, 0, 16) !== 'SQLite format 3\0') throw new Error('This is not a SQLite database.');
    let ps = u16be(u8, 16); if (ps === 1) ps = 65536;
    const U = ps - u8[20], encN = u32be(u8, 56), dec = td(encN === 2 ? 'utf-16le' : encN === 3 ? 'utf-16be' : 'utf-8');
    const pageAt = (n) => (n - 1) * ps;
    function varint(p) { let v = 0; for (let k = 0; k < 8; k++) { const b = u8[p + k]; v = v * 128 + (b & 0x7f); if (!(b & 0x80)) return [v, k + 1]; } return [v * 256 + u8[p + 8], 9]; }
    function payload(p, P) {
      const X = U - 35;
      if (P <= X) return u8.subarray(p, p + P);
      const M = Math.floor(((U - 12) * 32) / 255) - 23, Kk = M + ((P - M) % (U - 4)), loc = Kk <= X ? Kk : M;
      const out = new Uint8Array(P); out.set(u8.subarray(p, p + loc)); let got = loc, next = u32be(u8, p + loc), g = 0;
      while (next && got < P && g++ < 1e6) { const o = pageAt(next); const take = Math.min(U - 4, P - got); out.set(u8.subarray(o + 4, o + 4 + take), got); got += take; next = u32be(u8, o); }
      return out;
    }
    function record(b) {
      const vals = []; let [hs, l] = varint2(b, 0); let p = l; const types = [];
      while (p < hs) { const [t, l2] = varint2(b, p); types.push(t); p += l2; }
      let o = hs;
      for (const t of types) {
        if (t === 0) vals.push(null);
        else if (t >= 1 && t <= 6) { const n = [0, 1, 2, 3, 4, 6, 8][t]; let v = 0; for (let k = 0; k < n; k++) v = v * 256 + b[o + k]; if (b[o] & 0x80) v -= Math.pow(2, n * 8); vals.push(v); o += n; }
        else if (t === 7) { vals.push(new DataView(b.buffer, b.byteOffset + o, 8).getFloat64(0, false)); o += 8; }
        else if (t === 8) vals.push(0); else if (t === 9) vals.push(1);
        else if (t >= 12 && t % 2 === 0) { const n = (t - 12) / 2; vals.push(b.subarray(o, o + n)); o += n; }
        else if (t >= 13) { const n = (t - 13) / 2; vals.push(dec.decode(b.subarray(o, o + n))); o += n; }
        else vals.push(null);
      }
      return vals;
    }
    function varint2(b, p) { let v = 0; for (let k = 0; k < 8; k++) { const x = b[p + k]; v = v * 128 + (x & 0x7f); if (!(x & 0x80)) return [v, k + 1]; } return [v * 256 + b[p + 8], 9]; }
    /** Walk a table b-tree. fn(rowid, values) returns false to stop. */
    function walk(root, fn) {
      const stack = [root]; let seen = 0, stop = false;
      while (stack.length && !stop) {
        const pg = stack.pop(); if (!pg || pg > u8.length / ps + 1) continue;
        const base = pageAt(pg), hd = base + (pg === 1 ? 100 : 0), type = u8[hd], nc = u16be(u8, hd + 3);
        if (type === 0x05) {
          const kids = []; for (let k = 0; k < nc; k++) { const cp = base + u16be(u8, hd + 12 + k * 2); kids.push(u32be(u8, cp)); }
          kids.push(u32be(u8, hd + 8)); for (let k = kids.length - 1; k >= 0; k--) stack.push(kids[k]);
        } else if (type === 0x0d) {
          for (let k = 0; k < nc; k++) {
            const cp = base + u16be(u8, hd + 8 + k * 2); const [P, l1] = varint(cp), [rowid, l2] = varint(cp + l1);
            if (fn(rowid, record(payload(cp + l1 + l2, P))) === false) { stop = true; break; }
            if (++seen > 2e6) { stop = true; break; }
          }
        } else break;
      }
    }
    const master = [];
    walk(1, (rowid, v) => { master.push({ type: v[0], name: v[1], tbl: v[2], root: v[3], sql: v[4] || '' }); });
    const tables = master.filter((m) => m.type === 'table').map((m) => {
      const cols = [], pk = [];
      const body = (m.sql.match(/\(([\s\S]*)\)/) || [])[1] || '';
      let depth = 0, cur2 = ''; const defs = [];
      for (const ch of body) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && depth === 0) { defs.push(cur2); cur2 = ''; } else cur2 += ch; }
      if (cur2.trim()) defs.push(cur2);
      for (const d of defs) {
        const t = d.trim(); if (/^(constraint|primary\s+key|unique|check|foreign\s+key)\b/i.test(t)) continue;
        const nm = (t.match(/^("([^"]+)"|`([^`]+)`|\[([^\]]+)\]|'([^']+)'|(\S+))/) || []);
        const name = nm[2] || nm[3] || nm[4] || nm[5] || nm[6] || '?';
        cols.push(name); if (/^\S+\s+integer\s+primary\s+key\b/i.test(t.replace(/^("[^"]+"|`[^`]+`|\[[^\]]+\])/, 'x'))) pk.push(cols.length - 1);
      }
      return { name: m.name, root: m.root, sql: m.sql, cols, rowidCol: pk.length === 1 ? pk[0] : -1, withoutRowid: /without\s+rowid\s*$/i.test(m.sql.trim()), virtual: /^create\s+virtual/i.test(m.sql) };
    });
    function rows(t, max) {
      const out = []; let count = 0;
      if (t.withoutRowid || t.virtual || !t.root) return { rows: out, count: 0, cut: false };
      walk(t.root, (rowid, v) => { count++; if (out.length < max) { if (t.rowidCol >= 0 && v[t.rowidCol] == null) v[t.rowidCol] = rowid; out.push(v); } });
      return { rows: out, count, cut: count > out.length };
    }
    return { pageSize: ps, pages: Math.floor(u8.length / ps), wal: u8[18] === 2, master, tables, rows, encoding: encN === 2 ? 'UTF-16 LE' : encN === 3 ? 'UTF-16 BE' : 'UTF-8' };
  }

  /* ================================================================== *
   * Small formats: torrent, binary plist, RAR listing, subtitles, ICS, VCF
   * ================================================================== */
  function bdecode(u8) {
    let p = 0, infoSpan = null;
    function val(depth) {
      const c = u8[p];
      if (c === 0x69) { p++; let e = p; while (u8[e] !== 0x65 && e < u8.length) e++; const v = +latin1(u8, p, e); p = e + 1; return v; }
      if (c === 0x6c) { p++; const a = []; while (u8[p] !== 0x65 && p < u8.length) a.push(val(depth + 1)); p++; return a; }
      if (c === 0x64) { p++; const o = {}; while (u8[p] !== 0x65 && p < u8.length) { const k = td('utf-8').decode(str()); const st = p; o[k] = val(depth + 1); if (k === 'info' && depth === 0) infoSpan = [st, p]; } p++; return o; }
      if (c >= 0x30 && c <= 0x39) return str();
      throw new Error('This torrent file is damaged.');
    }
    function str() { let e = p; while (u8[e] !== 0x3a && e < u8.length) e++; const n = +latin1(u8, p, e); const s = u8.subarray(e + 1, e + 1 + n); p = e + 1 + n; return s; }
    const v = val(0);
    return { value: v, info: infoSpan ? u8.subarray(infoSpan[0], infoSpan[1]) : null };
  }
  function bplist(u8) {
    if (latin1(u8, 0, 8) !== 'bplist00') throw new Error('This is not a binary property list.');
    const T = u8.length - 32, offSize = u8[T + 6], refSize = u8[T + 7];
    const num = (o, n) => { let v = 0; for (let k = 0; k < n; k++) v = v * 256 + u8[o + k]; return v; };
    const nObj = num(T + 8, 8), top = num(T + 16, 8), table = num(T + 24, 8);
    const offs = []; for (let k = 0; k < nObj; k++) offs.push(num(table + k * offSize, offSize));
    const seen = new Set();
    function obj(i, depth) {
      if (depth > 64 || seen.has(i)) return '(loop)';
      const o = offs[i], m = u8[o], hi = m >> 4, lo = m & 15;
      const count = () => { if (lo !== 15) return [lo, o + 1]; const im = u8[o + 1], n = 1 << (im & 15); return [num(o + 2, n), o + 2 + n]; };
      if (m === 0x00) return null; if (m === 0x08) return false; if (m === 0x09) return true;
      if (hi === 1) { const n = 1 << lo; let v = num(o + 1, n); if (n === 8 && u8[o + 1] & 0x80) v -= Math.pow(2, 64); return v; }
      if (hi === 2) { const dv = new DataView(u8.buffer, u8.byteOffset + o + 1, 1 << lo); return lo === 2 ? dv.getFloat32(0) : dv.getFloat64(0); }
      if (m === 0x33) { const s = new DataView(u8.buffer, u8.byteOffset + o + 1, 8).getFloat64(0); return new Date((s + 978307200) * 1000).toISOString(); }
      if (hi === 4) { const [n, st] = count(); return { data: b64(u8.subarray(st, st + n)).slice(0, 2000) + (n > 1500 ? '…' : ''), bytes: n }; }
      if (hi === 5) { const [n, st] = count(); return latin1(u8, st, st + n); }
      if (hi === 6) { const [n, st] = count(); return td('utf-16be').decode(u8.subarray(st, st + n * 2)); }
      if (hi === 8) return { uid: num(o + 1, lo + 1) };
      seen.add(i);
      let r;
      if (hi === 0xa || hi === 0xc) { const [n, st] = count(); r = []; for (let k = 0; k < n; k++) r.push(obj(num(st + k * refSize, refSize), depth + 1)); }
      else if (hi === 0xd) { const [n, st] = count(); r = {}; for (let k = 0; k < n; k++) r[String(obj(num(st + k * refSize, refSize), depth + 1))] = obj(num(st + (n + k) * refSize, refSize), depth + 1); }
      else r = '(unknown)';
      seen.delete(i);
      return r;
    }
    return obj(top, 0);
  }
  function dosDate(v) { const d = v >>> 16, t = v & 0xffff; return new Date(1980 + (d >> 9), ((d >> 5) & 15) - 1, d & 31, t >> 11, (t >> 5) & 63, (t & 31) * 2); }
  function rarList(u8) {
    const out = { version: 0, files: [], encrypted: false };
    if (latin1(u8, 0, 8) === 'Rar!\x1a\x07\x01\x00') {
      out.version = 5;
      let p = 8;
      const vint = () => { let v = 0, mul = 1; for (let k = 0; k < 10; k++) { const b = u8[p++]; v += (b & 0x7f) * mul; mul *= 128; if (!(b & 0x80)) break; } return v; };
      for (let g = 0; g < 1e6 && p + 7 < u8.length; g++) {
        const start = p; p += 4; const size = vint(), hs = p, type = vint(), flags = vint();
        if (flags & 1) vint(); const dataSize = flags & 2 ? vint() : 0;
        if (type === 4) { out.encrypted = true; break; }
        if (type === 2) {
          const ff = vint(), usize = vint(); vint(); let mtime = null; if (ff & 2) { mtime = new Date(u32le(u8, p) * 1000); p += 4; } if (ff & 4) p += 4;
          const ci = vint(); vint(); const nl = vint(); const name = td('utf-8').decode(u8.subarray(p, p + nl));
          out.files.push({ name, dir: !!(ff & 1), size: usize, packed: dataSize, date: mtime, method: (ci >> 7) & 7, solid: !!(ci & 0x40) });
        }
        if (type === 5) break;
        p = hs + size + dataSize; if (p <= start) break;
      }
    } else if (latin1(u8, 0, 7) === 'Rar!\x1a\x07\x00') {
      out.version = 4;
      let p = 7;
      for (let g = 0; g < 1e6 && p + 7 <= u8.length; g++) {
        const type = u8[p + 2], flags = u16le(u8, p + 3), hsize = u16le(u8, p + 5);
        if (hsize < 7) break;
        let add = flags & 0x8000 ? u32le(u8, p + 7) : 0;
        if (type === 0x73 && flags & 0x80) { out.encrypted = true; break; }
        if (type === 0x74) {
          const pack = u32le(u8, p + 7), unp = u32le(u8, p + 11), ft = u32le(u8, p + 20), nsize = u16le(u8, p + 26);
          let hp = 0, hu = 0, no = p + 32; if (flags & 0x100) { hp = u32le(u8, p + 32); hu = u32le(u8, p + 36); no += 8; }
          let raw = u8.subarray(no, no + nsize); const z = raw.indexOf(0); if (z >= 0) raw = raw.subarray(0, z);
          const name = flags & 0x200 && z < 0 ? td('utf-8').decode(raw) : td('windows-1252').decode(raw);
          out.files.push({ name: name.replace(/\\/g, '/'), dir: (flags & 0xe0) === 0xe0, size: hu * 4294967296 + unp, packed: hp * 4294967296 + pack, date: dosDate(ft), method: u8[p + 25] - 0x30 });
          add = hp * 4294967296 + pack;
        }
        if (type === 0x7b) break;
        p += hsize + add;
      }
    } else throw new Error('This is not a RAR archive.');
    return out;
  }
  const tc = (s) => { const m = String(s).trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,:](\d{1,3}))?$/); if (!m) return NaN; return (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) + (m[4] ? +('0.' + m[4].padEnd(3, '0')) : 0); };
  const fmtTc = (s) => { if (!isFinite(s)) return ''; const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60; return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + ':' + ss.toFixed(3).padStart(6, '0'); };
  /** Subtitles: SRT, WebVTT, ASS/SSA, SBV. Returns cues { start, end, text }. */
  function subsParse(text, ext) {
    const t = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'), cues = [];
    if (/^\[script info\]/im.test(t) || /\n\[events\]/i.test(t) || ext === 'ass' || ext === 'ssa') {
      let fmt = null;
      for (const line of t.split('\n')) {
        const f = line.match(/^format:\s*(.*)$/i); if (f && /start/i.test(f[1])) { fmt = f[1].split(',').map((x) => x.trim().toLowerCase()); continue; }
        const d = line.match(/^dialogue:\s*(.*)$/i);
        if (d && fmt) { const parts = d[1].split(','); const vals = parts.slice(0, fmt.length - 1).concat(parts.slice(fmt.length - 1).join(',')); const g = (k) => vals[fmt.indexOf(k)] || ''; cues.push({ start: tc(g('start')), end: tc(g('end')), text: g('text').replace(/\{[^}]*\}/g, '').replace(/\\N/gi, '\n').replace(/\\h/g, ' ') }); }
      }
      return { kind: 'ASS/SSA', cues };
    }
    const blocks = t.split(/\n{2,}/);
    const kind = /^WEBVTT/.test(t) ? 'WebVTT' : /^\d+:\d\d:\d\d\.\d{3},\d+:\d\d:\d\d\.\d{3}/m.test(t) && !/-->/.test(t) ? 'SBV' : 'SRT';
    for (const b of blocks) {
      const lines = b.split('\n').filter((x, k) => x.trim() || k > 0);
      const ti = lines.findIndex((l) => /-->/.test(l) || (kind === 'SBV' && /^\d+:\d\d:\d\d\.\d{3},\d+:\d\d:\d\d\.\d{3}/.test(l)));
      if (ti < 0) continue;
      const m = lines[ti].split(kind === 'SBV' ? ',' : '-->');
      const end = (m[1] || '').trim().split(/\s+/)[0];
      cues.push({ start: tc(m[0]), end: tc(end), text: lines.slice(ti + 1).join('\n').replace(/<[^>]+>/g, '').trim() });
    }
    return { kind, cues };
  }
  /** iCalendar and vCard share a line format. */
  function icalLines(text) {
    const lines = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
    const out = [];
    for (let k = 0; k < lines.length; k++) {
      let line = lines[k];
      while (/;ENCODING=QUOTED-PRINTABLE/i.test(line.split(':')[0]) && /=$/.test(line) && k + 1 < lines.length) line = line.slice(0, -1) + lines[++k];
      const i = line.search(/:(?=(?:[^"]*"[^"]*")*[^"]*$)/); if (i < 0) continue;
      const left = line.slice(0, i), value = line.slice(i + 1), bits = left.split(';');
      const params = {}; bits.slice(1).forEach((b2) => { const [pk, pv] = b2.split('='); params[pk.toUpperCase()] = pv == null ? pk : pv.replace(/^"|"$/g, ''); });
      let v = value;
      if (/quoted-printable/i.test(params.ENCODING || '')) v = td(params.CHARSET || 'utf-8').decode(qpBytes(v));
      out.push({ name: bits[0].replace(/^item\d+\./i, '').toUpperCase(), params, value: v });
    }
    return out;
  }
  const icalUnescape = (s) => String(s).replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
  function icalDate(v, params) {
    const m = String(v).match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/); if (!m) return { text: v, d: null };
    if (!m[4]) { const d = new Date(+m[1], m[2] - 1, +m[3]); return { d, text: d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', weekday: 'short' }), allDay: true }; }
    const d = m[7] ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0))) : new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
    return { d, text: fmtDate(d) + (!m[7] && params && params.TZID ? ' (' + params.TZID + ')' : '') };
  }
  function icsParse(text) {
    const events = [], todos = []; let cur = null, cal = '';
    for (const l of icalLines(text)) {
      if (l.name === 'BEGIN' && /^(VEVENT|VTODO)$/i.test(l.value)) { cur = { kind: l.value.toUpperCase(), props: {} }; continue; }
      if (l.name === 'END' && cur && /^(VEVENT|VTODO)$/i.test(l.value)) { (cur.kind === 'VEVENT' ? events : todos).push(cur); cur = null; continue; }
      if (!cur && l.name === 'X-WR-CALNAME') cal = icalUnescape(l.value);
      if (cur && !cur.props[l.name]) cur.props[l.name] = l;
    }
    const map = (e) => { const p = e.props, s = p.DTSTART ? icalDate(p.DTSTART.value, p.DTSTART.params) : { text: '' }, en = p.DTEND ? icalDate(p.DTEND.value, p.DTEND.params) : p.DUE ? icalDate(p.DUE.value, p.DUE.params) : { text: '' };
      return { title: icalUnescape(p.SUMMARY ? p.SUMMARY.value : '(no title)'), start: s, end: en, where: icalUnescape(p.LOCATION ? p.LOCATION.value : ''), repeat: p.RRULE ? p.RRULE.value : '', notes: icalUnescape(p.DESCRIPTION ? p.DESCRIPTION.value : ''), organizer: p.ORGANIZER ? (p.ORGANIZER.params.CN || p.ORGANIZER.value.replace(/^mailto:/i, '')) : '' }; };
    return { name: cal, events: events.map(map).sort((a, b) => ((a.start.d || 0) - (b.start.d || 0))), todos: todos.map(map) };
  }
  function vcfParse(text) {
    const cards = []; let cur = null;
    for (const l of icalLines(text)) {
      if (l.name === 'BEGIN' && /^VCARD$/i.test(l.value)) { cur = { name: '', tel: [], email: [], adr: [], org: '', title: '', photo: '', note: '', bday: '', url: [] }; continue; }
      if (l.name === 'END' && cur) { cards.push(cur); cur = null; continue; }
      if (!cur) continue;
      const v = icalUnescape(l.value), type = (l.params.TYPE || Object.keys(l.params).filter((k) => /^(HOME|WORK|CELL|MOBILE|FAX|VOICE|PREF|OTHER)$/.test(k)).join(',') || '').toLowerCase();
      if (l.name === 'FN') cur.name = v;
      else if (l.name === 'N' && !cur.name) cur.name = v.split(';').slice(0, 3).reverse().filter(Boolean).join(' ').trim();
      else if (l.name === 'TEL') cur.tel.push((type ? type + ': ' : '') + v.replace(/^tel:/i, ''));
      else if (l.name === 'EMAIL') cur.email.push(v);
      else if (l.name === 'ADR') cur.adr.push(v.split(';').filter(Boolean).join(', '));
      else if (l.name === 'ORG') cur.org = v.split(';').filter(Boolean).join(', ');
      else if (l.name === 'TITLE') cur.title = v;
      else if (l.name === 'NOTE') cur.note = v;
      else if (l.name === 'BDAY') cur.bday = v;
      else if (l.name === 'URL') cur.url.push(v);
      else if (l.name === 'PHOTO') {
        if (/^data:image\//.test(l.value)) cur.photo = l.value;
        else if (/b|base64/i.test(l.params.ENCODING || '') || /^b$/i.test(l.params.ENCODING || '')) { const t = (l.params.TYPE || 'jpeg').toLowerCase(); cur.photo = 'data:image/' + (t === 'jpg' ? 'jpeg' : t) + ';base64,' + l.value.replace(/\s+/g, ''); }
      }
    }
    return cards;
  }

  /* ================================================================== *
   * GPS: GPX, KML, GeoJSON
   * ================================================================== */
  function geoFromXml(text) {
    const doc = parseXml(text), root = doc.documentElement, kind = local(root);
    const lines = [], points = [];
    if (kind === 'gpx') {
      for (const trk of byLocal(root, 'trk').concat(byLocal(root, 'rte'))) {
        const name = textOf(kidsOf(trk).find((c) => local(c) === 'name'));
        const segs = byLocal(trk, 'trkseg'); const groups = segs.length ? segs : [trk];
        for (const sg of groups) {
          const pts = byLocal(sg, local(trk) === 'rte' ? 'rtept' : 'trkpt').map((p) => { const e = kidsOf(p).find((c) => local(c) === 'ele'), tm = kidsOf(p).find((c) => local(c) === 'time'); return [+attr(p, 'lon'), +attr(p, 'lat'), e ? +textOf(e) : null, tm ? Date.parse(textOf(tm)) : null]; }).filter((p) => isFinite(p[0]) && isFinite(p[1]));
          if (pts.length) lines.push({ name: name || (local(trk) === 'rte' ? 'Route' : 'Track'), pts });
        }
      }
      for (const w of byLocal(root, 'wpt')) { const nm = kidsOf(w).find((c) => local(c) === 'name'), e = kidsOf(w).find((c) => local(c) === 'ele'); points.push({ name: textOf(nm), lon: +attr(w, 'lon'), lat: +attr(w, 'lat'), ele: e ? +textOf(e) : null }); }
      return { kind: 'GPX', lines, points };
    }
    if (kind === 'kml') {
      for (const pm of byLocal(root, 'Placemark')) {
        const nm = textOf(kidsOf(pm).find((c) => local(c) === 'name'));
        const coordsOf = (s) => String(s).trim().split(/\s+/).map((c) => c.split(',').map(Number)).filter((c) => isFinite(c[0]) && isFinite(c[1])).map((c) => [c[0], c[1], c.length > 2 ? c[2] : null, null]);
        for (const ls of byLocal(pm, 'LineString').concat(byLocal(pm, 'LinearRing'))) { const c = byLocal(ls, 'coordinates')[0]; if (c) lines.push({ name: nm || 'Line', pts: coordsOf(textOf(c)) }); }
        for (const tr of byLocal(pm, 'Track')) { const when = byLocal(tr, 'when').map((w) => Date.parse(textOf(w))); const pts = byLocal(tr, 'coord').map((c, k) => { const v = textOf(c).trim().split(/\s+/).map(Number); return [v[0], v[1], v[2] == null ? null : v[2], when[k] || null]; }); if (pts.length) lines.push({ name: nm || 'Track', pts }); }
        for (const pt of byLocal(pm, 'Point')) { const c = byLocal(pt, 'coordinates')[0]; const v = c ? coordsOf(textOf(c))[0] : null; if (v) points.push({ name: nm, lon: v[0], lat: v[1], ele: v[2] }); }
      }
      return { kind: 'KML', lines, points };
    }
    throw new Error('This XML file is not GPX or KML.');
  }
  function geoFromJson(j) {
    const lines = [], points = [];
    const add = (g, name) => {
      if (!g) return; const t = g.type, c = g.coordinates;
      const pt = (x) => [x[0], x[1], x.length > 2 ? x[2] : null, null];
      if (t === 'Point') points.push({ name, lon: c[0], lat: c[1], ele: c[2] == null ? null : c[2] });
      else if (t === 'MultiPoint') c.forEach((x) => points.push({ name, lon: x[0], lat: x[1], ele: null }));
      else if (t === 'LineString') lines.push({ name, pts: c.map(pt) });
      else if (t === 'MultiLineString' || t === 'Polygon') c.forEach((r) => lines.push({ name, pts: r.map(pt), area: t === 'Polygon' }));
      else if (t === 'MultiPolygon') c.forEach((poly) => poly.forEach((r) => lines.push({ name, pts: r.map(pt), area: true })));
      else if (t === 'GeometryCollection') (g.geometries || []).forEach((x) => add(x, name));
    };
    const nameOf = (f) => (f.properties && (f.properties.name || f.properties.NAME || f.properties.title || f.properties.id)) || f.id || '';
    if (j.type === 'FeatureCollection') (j.features || []).forEach((f) => add(f.geometry, String(nameOf(f) || '')));
    else if (j.type === 'Feature') add(j.geometry, String(nameOf(j) || ''));
    else add(j, '');
    return { kind: 'GeoJSON', lines, points };
  }
  const hav = (a, b) => { const R = 6371008.8, r = Math.PI / 180, dLat = (b[1] - a[1]) * r, dLon = (b[0] - a[0]) * r; const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(x))); };
  function geoStats(g) {
    let dist = 0, up = 0, down = 0, eMin = Infinity, eMax = -Infinity, t0 = Infinity, t1 = -Infinity, n = 0;
    for (const l of g.lines) for (let k = 0; k < l.pts.length; k++) {
      const p = l.pts[k]; n++;
      if (k) { dist += hav(l.pts[k - 1], p); const e0 = l.pts[k - 1][2]; if (p[2] != null && e0 != null) { const d = p[2] - e0; if (d > 0) up += d; else down -= d; } }
      if (p[2] != null) { eMin = Math.min(eMin, p[2]); eMax = Math.max(eMax, p[2]); }
      if (p[3]) { t0 = Math.min(t0, p[3]); t1 = Math.max(t1, p[3]); }
    }
    return { dist, up, down, eMin: isFinite(eMin) ? eMin : null, eMax: isFinite(eMax) ? eMax : null, start: isFinite(t0) ? new Date(t0) : null, end: isFinite(t1) ? new Date(t1) : null, n };
  }

  /* ================================================================== *
   * Pictures the browser cannot show: PSD, RAW previews, TGA, QOI, Netpbm
   * Each returns { width, height, rgba } (or { blob } for an embedded JPEG).
   * ================================================================== */
  function packbits(src, p, n, out, o) { const end = o + n; while (o < end && p < src.length) { let c = src[p++]; if (c > 127) c -= 256; if (c >= 0) { for (let k = 0; k <= c; k++) out[o++] = src[p++]; } else if (c !== -128) { const v = src[p++]; for (let k = 0; k < 1 - c; k++) out[o++] = v; } } return p; }
  function psdDecode(u8) {
    if (latin1(u8, 0, 4) !== '8BPS') throw new Error('This is not a Photoshop file.');
    const ver = u16be(u8, 4), ch = u16be(u8, 12), H = u32be(u8, 14), W = u32be(u8, 18), depth = u16be(u8, 22), mode = u16be(u8, 24);
    if (W * H > 120e6) throw new Error('This Photoshop file is too big to show here (' + W + ' × ' + H + ').');
    if (depth !== 8 && depth !== 16 && depth !== 1) throw new Error('This Photoshop file uses ' + depth + '-bit colour, which this viewer cannot show yet.');
    let p = 26; const cmLen = u32be(u8, p), cmap = u8.subarray(p + 4, p + 4 + cmLen); p += 4 + cmLen;
    p += 4 + u32be(u8, p);
    p += ver === 2 ? 8 + u32be(u8, p) * 4294967296 + u32be(u8, p + 4) : 4 + u32be(u8, p);
    const comp = u16be(u8, p); p += 2;
    if (comp > 1) throw new Error('This Photoshop file saves its picture with ZIP compression, which this viewer cannot read yet.');
    const bps = depth === 16 ? 2 : 1, rowBytes = depth === 1 ? Math.ceil(W / 8) : W * bps, planes = [];
    const nUse = Math.min(ch, mode === 4 ? 5 : mode === 3 ? 4 : mode === 1 || mode === 8 ? 2 : 1);
    if (comp === 1) {
      const cntSize = ver === 2 ? 4 : 2, counts = []; for (let k = 0; k < ch * H; k++) counts.push(cntSize === 4 ? u32be(u8, p + k * 4) : u16be(u8, p + k * 2));
      p += ch * H * cntSize;
      for (let c = 0; c < ch; c++) { const pl = new Uint8Array(rowBytes * H); for (let y = 0; y < H; y++) { const n = counts[c * H + y]; if (c < nUse) packbits(u8, p, rowBytes, pl, y * rowBytes); p += n; } if (c < nUse) planes.push(pl); }
    } else for (let c = 0; c < nUse; c++) { planes.push(u8.subarray(p, p + rowBytes * H)); p += rowBytes * H; }
    const rgba = new Uint8ClampedArray(W * H * 4), px = (pl, i) => (bps === 2 ? pl[i * 2] : pl[i]);
    for (let i = 0; i < W * H; i++) {
      let r, g, b, a = 255;
      if (depth === 1) { const y = (i / W) | 0, x = i % W; r = g = b = (planes[0][y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1 ? 0 : 255; }
      else if (mode === 3) { r = px(planes[0], i); g = planes[1] ? px(planes[1], i) : r; b = planes[2] ? px(planes[2], i) : r; if (planes[3]) a = px(planes[3], i); }
      else if (mode === 4) { const c = px(planes[0], i), m = px(planes[1], i), yy = px(planes[2], i), k = px(planes[3], i); r = (c * k) / 255; g = (m * k) / 255; b = (yy * k) / 255; if (planes[4]) a = px(planes[4], i); }
      else if (mode === 2) { const v = px(planes[0], i); r = cmap[v]; g = cmap[v + 256]; b = cmap[v + 512]; }
      else if (mode === 9) { const L = px(planes[0], i) / 2.55, A = px(planes[1], i) - 128, B = px(planes[2], i) - 128; [r, g, b] = labToRgb(L, A, B); }
      else { r = g = b = px(planes[0], i); if (planes[1]) a = px(planes[1], i); }
      rgba[i * 4] = r; rgba[i * 4 + 1] = g; rgba[i * 4 + 2] = b; rgba[i * 4 + 3] = a;
    }
    return { width: W, height: H, rgba, note: ['Bitmap', 'Grayscale', 'Indexed', 'RGB', 'CMYK', '', '', 'Multichannel', 'Duotone', 'Lab'][mode] + ', ' + depth + '-bit, ' + ch + ' channel' + (ch === 1 ? '' : 's') };
  }
  function labToRgb(L, A, B) {
    let y = (L + 16) / 116, x = A / 500 + y, z = y - B / 200;
    const f = (t) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
    x = 0.95047 * f(x); y = f(y); z = 1.08883 * f(z);
    const g = (c) => 255 * (c > 0.0031308 ? 1.055 * c ** (1 / 2.4) - 0.055 : 12.92 * c);
    return [g(x * 3.2406 + y * -1.5372 + z * -0.4986), g(x * -0.9689 + y * 1.8758 + z * 0.0415), g(x * 0.0557 + y * -0.204 + z * 1.057)];
  }
  /** The largest ordinary JPEG stored inside a file (camera RAW files keep a full-size preview). */
  function largestJpeg(u8) {
    let best = null;
    for (let i = 0; i < u8.length - 4; i++) {
      if (u8[i] !== 0xff || u8[i + 1] !== 0xd8 || u8[i + 2] !== 0xff) continue;
      let p = i + 2, w = 0, hh = 0, ok = false, prec = 0, comps = 0, sof = 0;
      for (let g = 0; g < 2000 && p + 4 < u8.length; g++) {
        if (u8[p] !== 0xff) break;
        while (u8[p] === 0xff && p < u8.length) p++;
        const m = u8[p++];
        if (m === 0xd9) { ok = true; break; }
        if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) continue;
        const len = u16be(u8, p);
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { sof = m; prec = u8[p + 2]; hh = u16be(u8, p + 3); w = u16be(u8, p + 5); comps = u8[p + 7]; }
        p += len;
        if (m === 0xda) { while (p + 1 < u8.length && !(u8[p] === 0xff && u8[p + 1] !== 0 && !(u8[p + 1] >= 0xd0 && u8[p + 1] <= 0xd7))) p++; }
      }
      if (ok && (sof === 0xc0 || sof === 0xc1 || sof === 0xc2) && prec === 8 && (comps === 1 || comps === 3) && w && hh) {
        if (!best || w * hh > best.w * best.h) best = { start: i, end: p, w, h: hh };
        i = p - 1;
      }
    }
    return best ? { data: u8.subarray(best.start, best.end), width: best.w, height: best.h } : null;
  }
  function tgaDecode(u8) {
    const idLen = u8[0], cmType = u8[1], it = u8[2], cmFirst = u16le(u8, 3), cmLen = u16le(u8, 5), cmBits = u8[7], W = u16le(u8, 12), H = u16le(u8, 14), bpp = u8[16], desc = u8[17];
    if (![1, 2, 3, 9, 10, 11].includes(it) || !W || !H || ![8, 15, 16, 24, 32].includes(bpp)) throw new Error('This is not a TGA picture this viewer can read.');
    let p = 18 + idLen; const cmBytes = Math.ceil(cmBits / 8), cmap = cmType ? u8.subarray(p, p + cmLen * cmBytes) : null; if (cmType) p += cmLen * cmBytes;
    const Bp = Math.ceil(bpp / 8), n = W * H, raw = new Uint8Array(n * Bp);
    if (it >= 9) { let o = 0; while (o < raw.length && p < u8.length) { const c = u8[p++], cnt = (c & 0x7f) + 1; if (c & 0x80) { const px = u8.subarray(p, p + Bp); p += Bp; for (let k = 0; k < cnt; k++) { raw.set(px, o); o += Bp; } } else { raw.set(u8.subarray(p, p + cnt * Bp), o); p += cnt * Bp; o += cnt * Bp; } } } else raw.set(u8.subarray(p, p + raw.length));
    const rgba = new Uint8ClampedArray(n * 4), top = desc & 0x20, right = desc & 0x10, alphaBits = desc & 15;
    const col = (src, o, bits) => { if (bits === 32) return [src[o + 2], src[o + 1], src[o], alphaBits ? src[o + 3] : 255]; if (bits === 24) return [src[o + 2], src[o + 1], src[o], 255]; const v = src[o] | (src[o + 1] << 8); return [((v >> 10) & 31) * 8.226, ((v >> 5) & 31) * 8.226, (v & 31) * 8.226, 255]; };
    for (let i = 0; i < n; i++) {
      const x = i % W, y = (i / W) | 0, dy = top ? y : H - 1 - y, dx = right ? W - 1 - x : x, d = (dy * W + dx) * 4;
      let c;
      if (it === 1 || it === 9) { const idx = (Bp === 2 ? raw[i * 2] | (raw[i * 2 + 1] << 8) : raw[i]) - cmFirst; c = col(cmap, idx * cmBytes, cmBits); }
      else if (it === 3 || it === 11) c = [raw[i * Bp], raw[i * Bp], raw[i * Bp], Bp > 1 ? raw[i * Bp + 1] : 255];
      else c = col(raw, i * Bp, bpp);
      rgba[d] = c[0]; rgba[d + 1] = c[1]; rgba[d + 2] = c[2]; rgba[d + 3] = c[3];
    }
    return { width: W, height: H, rgba, note: bpp + '-bit' + (it >= 9 ? ', compressed' : '') };
  }
  function qoiDecode(u8) {
    if (latin1(u8, 0, 4) !== 'qoif') throw new Error('This is not a QOI picture.');
    const W = u32be(u8, 4), H = u32be(u8, 8), n = W * H; if (n > 120e6) throw new Error('This QOI picture is too big.');
    const out = new Uint8ClampedArray(n * 4), idx = new Uint8Array(256); let r = 0, g = 0, b = 0, a = 255, p = 14, run = 0;
    for (let i = 0; i < n; i++) {
      if (run) run--;
      else {
        const c = u8[p++];
        if (c === 0xfe) { r = u8[p++]; g = u8[p++]; b = u8[p++]; }
        else if (c === 0xff) { r = u8[p++]; g = u8[p++]; b = u8[p++]; a = u8[p++]; }
        else if ((c >> 6) === 0) { const k = c * 4; r = idx[k]; g = idx[k + 1]; b = idx[k + 2]; a = idx[k + 3]; }
        else if ((c >> 6) === 1) { r = (r + ((c >> 4) & 3) - 2) & 255; g = (g + ((c >> 2) & 3) - 2) & 255; b = (b + (c & 3) - 2) & 255; }
        else if ((c >> 6) === 2) { const c2 = u8[p++], dg = (c & 63) - 32; r = (r + dg - 8 + ((c2 >> 4) & 15)) & 255; g = (g + dg) & 255; b = (b + dg - 8 + (c2 & 15)) & 255; }
        else run = c & 63;
        const k = ((r * 3 + g * 5 + b * 7 + a * 11) % 64) * 4; idx[k] = r; idx[k + 1] = g; idx[k + 2] = b; idx[k + 3] = a;
      }
      out[i * 4] = r; out[i * 4 + 1] = g; out[i * 4 + 2] = b; out[i * 4 + 3] = a;
    }
    return { width: W, height: H, rgba: out, note: u8[12] === 4 ? 'RGBA' : 'RGB' };
  }
  function pnmDecode(u8) {
    const magic = latin1(u8, 0, 2); if (!/^P[1-7]$/.test(magic)) throw new Error('This is not a Netpbm picture.');
    let p = 2; const tok = () => { for (;;) { while (p < u8.length && /\s/.test(String.fromCharCode(u8[p]))) p++; if (u8[p] === 0x23) { while (p < u8.length && u8[p] !== 10) p++; continue; } break; } let s = ''; while (p < u8.length && !/\s/.test(String.fromCharCode(u8[p]))) s += String.fromCharCode(u8[p++]); return s; };
    let W, H, max = 1, depth;
    if (magic === 'P7') { const hd = {}; for (let g = 0; g < 20; g++) { const k = tok(); if (k === 'ENDHDR') break; hd[k] = tok(); } W = +hd.WIDTH; H = +hd.HEIGHT; depth = +hd.DEPTH; max = +hd.MAXVAL; }
    else { W = +tok(); H = +tok(); if (magic !== 'P1' && magic !== 'P4') max = +tok(); depth = magic === 'P3' || magic === 'P6' ? 3 : 1; }
    p++;
    if (!W || !H || W * H > 120e6) throw new Error('This Netpbm picture has a size this viewer cannot use.');
    const out = new Uint8ClampedArray(W * H * 4), wide = max > 255, sc = 255 / max;
    if (magic === 'P4') { const rb = Math.ceil(W / 8); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = (u8[p + y * rb + (x >> 3)] >> (7 - (x & 7))) & 1 ? 0 : 255, d = (y * W + x) * 4; out[d] = out[d + 1] = out[d + 2] = v; out[d + 3] = 255; } }
    else if (magic === 'P1' || magic === 'P2' || magic === 'P3') {
      for (let i = 0; i < W * H; i++) { const d = i * 4; if (magic === 'P1') { let t; do { t = String.fromCharCode(u8[p++]); } while (p < u8.length && !/[01]/.test(t)); const v = t === '1' ? 0 : 255; out[d] = out[d + 1] = out[d + 2] = v; } else if (depth === 1) { out[d] = out[d + 1] = out[d + 2] = +tok() * sc; } else { out[d] = +tok() * sc; out[d + 1] = +tok() * sc; out[d + 2] = +tok() * sc; } out[d + 3] = 255; }
    } else {
      const bs = wide ? 2 : 1, rd = (o) => (wide ? (u8[o] << 8) | u8[o + 1] : u8[o]) * sc;
      for (let i = 0; i < W * H; i++) { const s = p + i * depth * bs, d = i * 4; if (depth >= 3) { out[d] = rd(s); out[d + 1] = rd(s + bs); out[d + 2] = rd(s + 2 * bs); out[d + 3] = depth === 4 ? rd(s + 3 * bs) : 255; } else { out[d] = out[d + 1] = out[d + 2] = rd(s); out[d + 3] = depth === 2 ? rd(s + bs) : 255; } }
    }
    return { width: W, height: H, rgba: out, note: { P1: 'PBM text', P2: 'PGM text', P3: 'PPM text', P4: 'PBM', P5: 'PGM', P6: 'PPM', P7: 'PAM' }[magic] };
  }

  /* ================================================================== *
   * 3D models: STL, OBJ, PLY, OFF, glTF/GLB, 3MF -> triangles (z up)
   * ================================================================== */
  function stlParse(u8) {
    const n = u8.length >= 84 ? u32le(u8, 80) : 0;
    const binary = 84 + n * 50 === u8.length || !/^\s*solid[\s\S]*facet/.test(latin1(u8, 0, Math.min(u8.length, 2000)));
    if (binary) {
      if (84 + n * 50 > u8.length) throw new Error('This STL file is cut short.');
      const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), t = new Float32Array(n * 9);
      for (let k = 0; k < n; k++) { const o = 84 + k * 50 + 12; for (let j = 0; j < 9; j++) t[k * 9 + j] = dv.getFloat32(o + j * 4, true); }
      return { tris: t, note: 'Binary STL' };
    }
    const s = td('utf-8').decode(u8), t = [], re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g; let m;
    while ((m = re.exec(s))) t.push(+m[1], +m[2], +m[3]);
    return { tris: new Float32Array(t.slice(0, t.length - (t.length % 9))), note: 'Text STL' };
  }
  const yUp = (t) => { for (let i = 0; i < t.length; i += 3) { const y = t[i + 1]; t[i + 1] = -t[i + 2]; t[i + 2] = y; } return t; };
  function objParse(text) {
    const v = [], t = [], lines = []; let faces = 0;
    const idx = (s) => { const i = parseInt(s, 10); return i < 0 ? v.length / 3 + i : i - 1; };
    for (const line of text.split(/\r?\n/)) {
      const c = line.trim(); if (!c || c[0] === '#') continue;
      const parts = c.split(/\s+/);
      if (parts[0] === 'v') v.push(+parts[1], +parts[2], +parts[3]);
      else if (parts[0] === 'f') { const ids = parts.slice(1).map((x) => idx(x.split('/')[0])); for (let k = 1; k + 1 < ids.length; k++) for (const q of [ids[0], ids[k], ids[k + 1]]) t.push(v[q * 3], v[q * 3 + 1], v[q * 3 + 2]); faces++; }
      else if (parts[0] === 'l') { const ids = parts.slice(1).map((x) => idx(x.split('/')[0])); const pl = []; ids.forEach((q) => pl.push(v[q * 3], v[q * 3 + 1], v[q * 3 + 2])); lines.push(yUp(pl)); }
    }
    return { tris: yUp(new Float32Array(t.map((x) => (isFinite(x) ? x : 0)))), lines, note: 'OBJ, ' + faces.toLocaleString() + ' faces' };
  }
  function plyParse(u8) {
    const head = latin1(u8, 0, Math.min(u8.length, 4096)), end = head.indexOf('end_header');
    if (!/^ply\s/.test(head) || end < 0) throw new Error('This is not a PLY model.');
    const hdr = head.slice(0, end), format = (hdr.match(/format\s+(\S+)/) || [])[1];
    let p = end + 'end_header'.length; if (u8[p] === 13) p++; if (u8[p] === 10) p++;
    const els = []; let cur = null;
    for (const line of hdr.split(/\r?\n/)) { const w = line.trim().split(/\s+/); if (w[0] === 'element') { cur = { name: w[1], count: +w[2], props: [] }; els.push(cur); } else if (w[0] === 'property' && cur) cur.props.push(w[1] === 'list' ? { list: true, ct: w[2], it: w[3], name: w[4] } : { type: w[1], name: w[2] }); }
    const SZ = { char: 1, uchar: 1, int8: 1, uint8: 1, short: 2, ushort: 2, int16: 2, uint16: 2, int: 4, uint: 4, int32: 4, uint32: 4, float: 4, float32: 4, double: 8, float64: 8 };
    const le = format === 'binary_little_endian', dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const rd = (t) => { let v; switch (t) { case 'char': case 'int8': v = dv.getInt8(p); break; case 'uchar': case 'uint8': v = dv.getUint8(p); break; case 'short': case 'int16': v = dv.getInt16(p, le); break; case 'ushort': case 'uint16': v = dv.getUint16(p, le); break; case 'int': case 'int32': v = dv.getInt32(p, le); break; case 'uint': case 'uint32': v = dv.getUint32(p, le); break; case 'float': case 'float32': v = dv.getFloat32(p, le); break; default: v = dv.getFloat64(p, le); } p += SZ[t] || 4; return v; };
    const verts = [], cols = [], t = [];
    let words = null, wi = 0;
    if (format === 'ascii') { words = td('utf-8').decode(u8.subarray(p)).trim().split(/\s+/); }
    const next = (tp) => (words ? +words[wi++] : rd(tp));
    for (const el of els) {
      for (let k = 0; k < el.count; k++) {
        const rec = {};
        for (const pr of el.props) { if (pr.list) { const n = next(pr.ct); const a = []; for (let j = 0; j < n; j++) a.push(next(pr.it)); rec[pr.name] = a; } else rec[pr.name] = next(pr.type); }
        if (el.name === 'vertex') { verts.push(rec.x, rec.y, rec.z); if (rec.red != null) cols.push(rec.red, rec.green, rec.blue); }
        else if (el.name === 'face') { const ids = rec.vertex_indices || rec.vertex_index || []; for (let j = 1; j + 1 < ids.length; j++) for (const q of [ids[0], ids[j], ids[j + 1]]) t.push(verts[q * 3], verts[q * 3 + 1], verts[q * 3 + 2]); }
      }
    }
    let rgb = null; if (cols.length) { let r = 0, g = 0, b = 0; for (let k = 0; k < cols.length; k += 3) { r += cols[k]; g += cols[k + 1]; b += cols[k + 2]; } const n = cols.length / 3; rgb = [r / n, g / n, b / n]; }
    if (!t.length && verts.length) return { tris: new Float32Array(0), points: yUp(Float32Array.from(verts)), rgb, note: 'PLY point cloud, ' + (verts.length / 3).toLocaleString() + ' points' };
    return { tris: yUp(Float32Array.from(t)), rgb, note: 'PLY (' + (format || '').replace(/_/g, ' ') + ')' };
  }
  function offParse(text) {
    const w = text.replace(/#.*$/gm, '').trim().split(/\s+/); let i = 0;
    if (/^C?N?4?OFF$/.test(w[0])) i++;
    const nv = +w[i++], nf = +w[i++]; i++;
    const v = []; for (let k = 0; k < nv; k++) { v.push(+w[i], +w[i + 1], +w[i + 2]); i += 3; while (i < w.length && k < nv - 1 && false) i++; }
    const t = []; for (let k = 0; k < nf && i < w.length; k++) { const n = +w[i++]; const ids = w.slice(i, i + n).map(Number); i += n; for (let j = 1; j + 1 < ids.length; j++) for (const q of [ids[0], ids[j], ids[j + 1]]) t.push(v[q * 3], v[q * 3 + 1], v[q * 3 + 2]); }
    return { tris: yUp(Float32Array.from(t)), note: 'OFF, ' + nf.toLocaleString() + ' faces' };
  }
  const m4 = { id: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], mul(a, b) { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; },
    trs(t, q, s) { const [x, y, z, w] = q || [0, 0, 0, 1], [sx, sy, sz] = s || [1, 1, 1]; return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0, 2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, (t || [0, 0, 0])[0], (t || [0, 0, 0])[1], (t || [0, 0, 0])[2], 1]; } };
  function gltfParse(u8, extBuffers) {
    let json, bin = null;
    if (latin1(u8, 0, 4) === 'glTF') {
      const len = u32le(u8, 8); let p = 12;
      while (p + 8 <= Math.min(len, u8.length)) { const cl = u32le(u8, p), ct = u32le(u8, p + 4); const data = u8.subarray(p + 8, p + 8 + cl); if (ct === 0x4e4f534a) json = JSON.parse(td('utf-8').decode(data)); else if (ct === 0x004e4942) bin = data; p += 8 + cl; }
    } else json = JSON.parse(td('utf-8').decode(u8));
    if (!json || !json.asset) throw new Error('This is not a glTF model.');
    const used = (json.extensionsRequired || []).filter((e) => !/KHR_materials|KHR_texture_transform|KHR_mesh_quantization/.test(e));
    if (used.length) throw new Error('This model uses ' + used.join(', ') + ', which this viewer cannot read yet.');
    const buffers = (json.buffers || []).map((b, k) => {
      if (b.uri == null) return bin;
      const m = String(b.uri).match(/^data:[^,]*;base64,(.*)$/); if (m) { const s = atob(m[1]); return Uint8Array.from(s, (c) => c.charCodeAt(0)); }
      if (extBuffers && extBuffers[b.uri]) return extBuffers[b.uri];
      throw new Error('This glTF keeps its data in a separate file (' + b.uri + '). Open the .glb version, or the files together as a ZIP.');
    });
    const CT = { 5120: [1, 'getInt8'], 5121: [1, 'getUint8'], 5122: [2, 'getInt16'], 5123: [2, 'getUint16'], 5125: [4, 'getUint32'], 5126: [4, 'getFloat32'] }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
    function acc(i) {
      const a = json.accessors[i], bv = json.bufferViews[a.bufferView], buf = buffers[bv.buffer]; const [sz, fn] = CT[a.componentType], nc = NC[a.type];
      const stride = bv.byteStride || sz * nc, base = (bv.byteOffset || 0) + (a.byteOffset || 0), dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), out = new Float64Array(a.count * nc);
      const norm = a.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType] || 1 : 1;
      for (let k = 0; k < a.count; k++) for (let j = 0; j < nc; j++) out[k * nc + j] = dv[fn](base + k * stride + j * sz, true) / norm;
      return out;
    }
    const groups = []; let tri = 0;
    const meshOut = (mi, M) => {
      for (const pr of json.meshes[mi].primitives || []) {
        if (pr.extensions && pr.extensions.KHR_draco_mesh_compression) throw new Error('This model is compressed with Draco, which this viewer cannot read yet.');
        const mode = pr.mode == null ? 4 : pr.mode; if (pr.attributes.POSITION == null || ![4, 5, 6].includes(mode)) continue;
        const pos = acc(pr.attributes.POSITION), n = pos.length / 3, ids = pr.indices != null ? acc(pr.indices) : Float64Array.from({ length: n }, (_, k) => k);
        const P = (q) => { const x = pos[q * 3], y = pos[q * 3 + 1], z = pos[q * 3 + 2]; return [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]]; };
        const t = [];
        const add = (a, b, c) => { t.push(...P(a), ...P(b), ...P(c)); };
        if (mode === 4) for (let k = 0; k + 2 < ids.length; k += 3) add(ids[k], ids[k + 1], ids[k + 2]);
        else if (mode === 5) for (let k = 0; k + 2 < ids.length; k++) k % 2 ? add(ids[k + 1], ids[k], ids[k + 2]) : add(ids[k], ids[k + 1], ids[k + 2]);
        else for (let k = 1; k + 1 < ids.length; k++) add(ids[0], ids[k], ids[k + 1]);
        const mat = pr.material != null && json.materials ? json.materials[pr.material] : null, f = mat && mat.pbrMetallicRoughness && mat.pbrMetallicRoughness.baseColorFactor;
        groups.push({ name: (json.meshes[mi].name || 'Mesh ' + (mi + 1)) + (mat && mat.name ? ' · ' + mat.name : ''), tris: yUp(Float32Array.from(t)), rgb: f ? f.slice(0, 3).map((x) => Math.round(Math.pow(x, 1 / 2.2) * 255)) : null });
        tri += t.length / 9;
      }
    };
    const nodes = json.nodes || [];
    const visit = (ni, parent, depth) => { const nd = nodes[ni]; if (!nd || depth > 64) return; const L = nd.matrix || m4.trs(nd.translation, nd.rotation, nd.scale), M = m4.mul(parent, L); if (nd.mesh != null) meshOut(nd.mesh, M); (nd.children || []).forEach((c) => visit(c, M, depth + 1)); };
    const sc = json.scenes && json.scenes[json.scene || 0];
    if (sc && sc.nodes) sc.nodes.forEach((n) => visit(n, m4.id(), 0)); else (json.meshes || []).forEach((_, k) => meshOut(k, m4.id()));
    return { groups, note: 'glTF ' + (json.asset.version || '') + ', ' + (json.meshes || []).length + ' mesh' + ((json.meshes || []).length === 1 ? '' : 'es') + (json.asset.generator ? ', made with ' + json.asset.generator : '') };
  }
  function threeMfParse(xml) {
    const doc = parseXml(xml), objs = {};
    for (const ob of byLocal(doc.documentElement, 'object')) {
      const id = attr(ob, 'id'), mesh = kidsOf(ob).find((c) => local(c) === 'mesh');
      const o = { tris: [], comps: [] };
      if (mesh) { const v = byLocal(mesh, 'vertex').map((x) => [+attr(x, 'x'), +attr(x, 'y'), +attr(x, 'z')]); for (const t of byLocal(mesh, 'triangle')) { const a = v[+attr(t, 'v1')], b = v[+attr(t, 'v2')], c = v[+attr(t, 'v3')]; if (a && b && c) o.tris.push(...a, ...b, ...c); } }
      for (const c of byLocal(ob, 'component')) o.comps.push({ id: attr(c, 'objectid'), m: attr(c, 'transform') });
      objs[id] = o;
    }
    const mat = (s) => { if (!s) return null; const v = s.trim().split(/\s+/).map(Number); return [v[0], v[1], v[2], 0, v[3], v[4], v[5], 0, v[6], v[7], v[8], 0, v[9], v[10], v[11], 1]; };
    const out = [];
    const emit = (id, M, depth) => { const o = objs[id]; if (!o || depth > 16) return; for (let i = 0; i < o.tris.length; i += 3) { const x = o.tris[i], y = o.tris[i + 1], z = o.tris[i + 2]; out.push(M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]); } for (const c of o.comps) emit(c.id, c.m ? m4.mul(M, mat(c.m)) : M, depth + 1); };
    const items = byLocal(doc.documentElement, 'item');
    if (items.length) items.forEach((it) => emit(attr(it, 'objectid'), mat(attr(it, 'transform')) || m4.id(), 0)); else Object.keys(objs).forEach((k) => emit(k, m4.id(), 0));
    return { tris: Float32Array.from(out), note: '3MF, ' + Object.keys(objs).length + ' object' + (Object.keys(objs).length === 1 ? '' : 's') };
  }
  /** Turn a parsed model into the scene shape that PW.cad.viewer3d draws. */
  const PAL = [[96, 165, 250], [251, 146, 60], [74, 222, 128], [244, 114, 182], [250, 204, 21], [167, 139, 250]];
  function toScene(model) {
    const groups = (model.groups || [{ name: 'Model', tris: model.tris, rgb: model.rgb }]).map((g, k) => ({ layer: g.name || 'Part ' + (k + 1), rgb: (g.rgb || PAL[k % PAL.length]).map(Math.round), ink: false, lines: [], fills: [], tris: g.tris || [], texts: [], pts: [] }));
    if (model.lines && model.lines.length) groups.push({ layer: 'Lines', rgb: [200, 200, 200], ink: true, lines: model.lines, fills: [], tris: [], texts: [], pts: [] });
    if (model.points) groups.push({ layer: 'Points', rgb: (model.rgb || [96, 165, 250]).map(Math.round), ink: false, lines: [], fills: [], tris: [], texts: [], pts: model.points });
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]; let tris = 0;
    for (const g of groups) { for (const arr of [g.tris, g.pts].concat(g.lines)) for (let i = 0; i < arr.length; i += 3) for (let j = 0; j < 3; j++) { const v = arr[i + j]; if (isFinite(v)) { if (v < min[j]) min[j] = v; if (v > max[j]) max[j] = v; } } tris += g.tris.length / 9; }
    if (!isFinite(min[0])) throw new Error('This model has no shapes in it.');
    return { groups, bounds: { min, max }, layers: groups.map((g) => ({ name: g.layer })), stats: { triangles: tris } };
  }

  /** A plain canvas renderer for when the browser has no WebGL. Painter's order, flat shading. */
  function softViewer(canvas, scene) {
    const st = { yaw: -Math.PI / 4, pitch: 0.6155, zoom: 1 };
    const { min, max } = scene.bounds, c0 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2], R = Math.max(1e-9, Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2);
    const all = [];
    let total = 0; for (const g of scene.groups) total += g.tris.length / 9;
    const step = total > 120000 ? Math.ceil(total / 120000) : 1;
    for (const g of scene.groups) for (let i = 0; i < g.tris.length; i += 9 * step) all.push([g.tris.subarray ? g.tris.subarray(i, i + 9) : g.tris.slice(i, i + 9), g.rgb]);
    function draw() {
      const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
      ctx.fillStyle = '#1d2127'; ctx.fillRect(0, 0, W, H);
      const cy = Math.cos(st.yaw), sy = Math.sin(st.yaw), cp = Math.cos(st.pitch), sp = Math.sin(st.pitch), s = (Math.min(W, H) / 2 / R) * 0.9 * st.zoom;
      const proj = (x, y, z) => { x -= c0[0]; y -= c0[1]; z -= c0[2]; const X = -sy * x + cy * y, Y0 = cy * x + sy * y, Z = -sp * Y0 + cp * z, D = cp * Y0 + sp * z; return [W / 2 + X * s, H / 2 - Z * s, D]; };
      const L = [0.35, 0.55, 0.75], ln = Math.hypot(...L);
      const list = [];
      for (const [t, rgb] of all) {
        const a = proj(t[0], t[1], t[2]), b = proj(t[3], t[4], t[5]), c = proj(t[6], t[7], t[8]);
        const ux = t[3] - t[0], uy = t[4] - t[1], uz = t[5] - t[2], vx = t[6] - t[0], vy = t[7] - t[1], vz = t[8] - t[2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, nl = Math.hypot(nx, ny, nz) || 1;
        const lit = 0.38 + 0.62 * Math.abs((nx * L[0] + ny * L[1] + nz * L[2]) / nl / ln);
        list.push([(a[2] + b[2] + c[2]) / 3, a, b, c, rgb, lit]);
      }
      list.sort((p, q) => q[0] - p[0]);
      for (const [, a, b, c, rgb, lit] of list) {
        ctx.fillStyle = 'rgb(' + (rgb[0] * lit | 0) + ',' + (rgb[1] * lit | 0) + ',' + (rgb[2] * lit | 0) + ')'; ctx.strokeStyle = ctx.fillStyle;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.strokeStyle = '#ddd'; ctx.lineWidth = 1;
      for (const g of scene.groups) { for (const pl of g.lines) { ctx.beginPath(); for (let i = 0; i < pl.length; i += 3) { const q = proj(pl[i], pl[i + 1], pl[i + 2]); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); } ctx.stroke(); } ctx.fillStyle = 'rgb(' + g.rgb.join(',') + ')'; for (let i = 0; i < g.pts.length; i += 3 * Math.max(1, Math.floor(g.pts.length / 3 / 200000))) { const q = proj(g.pts[i], g.pts[i + 1], g.pts[i + 2]); ctx.fillRect(q[0], q[1], 1.5, 1.5); } }
    }
    let last = null;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => { last = { x: e.clientX, y: e.clientY }; try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ } });
    canvas.addEventListener('pointermove', (e) => { if (!last) return; st.yaw -= (e.clientX - last.x) * 0.008; st.pitch = Math.max(-1.55, Math.min(1.55, st.pitch + (e.clientY - last.y) * 0.008)); last = { x: e.clientX, y: e.clientY }; draw(); });
    canvas.addEventListener('pointerup', () => { last = null; });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); st.zoom *= e.deltaY > 0 ? 1 / 1.12 : 1.12; draw(); }, { passive: false });
    const VIEWS = { top: [-Math.PI / 2, Math.PI / 2 - 1e-3], front: [-Math.PI / 2, 0], right: [0, 0], iso: [-Math.PI / 4, 0.6155] };
    return { ok: true, soft: true, step, draw, view(n) { const v = VIEWS[n] || VIEWS.iso; st.yaw = v[0]; st.pitch = v[1]; st.zoom = 1; draw(); }, zoom(f) { st.zoom /= f; draw(); } };
  }

  PW.uvParse = { cfb, docText, pptText, msgParse, mimeParse, mboxSplit, decodeWords, headerParams, rtfToHtml, palmUnpack, mobiParse, sqliteOpen, bdecode, bplist, rarList, subsParse, fmtTc, icsParse, vcfParse, geoFromXml, geoFromJson, geoStats, psdDecode, largestJpeg, tgaDecode, qoiDecode, pnmDecode, stlParse, objParse, plyParse, offParse, gltfParse, threeMfParse, toScene, softViewer, esc, dataUri, imgMime, latin1, parseXml, byLocal, kidsOf, local, attr, textOf, natural, mimeOf, fmtDate };
})(window.PW);

/* ====================================================================== *
 * Views for the Universal File Viewer: how each new kind is recognised and shown.
 * ====================================================================== */
(function (PW) {
  'use strict';
  const P = PW.uvParse, h = (...a) => PW.h(...a), { esc, dataUri, parseXml, byLocal, kidsOf, local, attr, textOf, natural, mimeOf, fmtDate, latin1, imgMime } = P;

  PW.addStyle('uv-formats', `
    .uv-doc-cards { display: grid; gap: 10px; padding: 12px; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); max-height: 75vh; overflow: auto; }
    .uv-doc-cards .c { border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; font-size: 13px; line-height: 1.45; word-break: break-word; }
    .uv-doc-cards .c b { font-size: 15px; display: block; margin-bottom: 2px; }
    .uv-doc-cards .c img { width: 56px; height: 56px; border-radius: 50%; object-fit: cover; float: right; margin-left: 8px; }
    .uv-doc-cards .c .m { color: var(--ink-2, #555); }
    .uv-slides { padding: 12px; display: grid; gap: 10px; max-height: 75vh; overflow: auto; }
    .uv-slides section { border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; }
    .uv-slides h4 { margin: 0 0 6px; font-size: 12px; color: var(--ink-2, #555); font-weight: 600; text-transform: uppercase; letter-spacing: .04em; }
    .uv-slides p { margin: 4px 0; white-space: pre-wrap; }
    .uv-slides p:first-of-type { font-weight: 600; font-size: 17px; }
    .uv-pre span.add { background: rgba(34,197,94,.16); } .uv-pre span.del { background: rgba(239,68,68,.16); }
    .uv-pre span.hunk { color: #2563eb; } .uv-pre span.fhead { font-weight: 700; }
    .uv-canvas { display: block; width: 100%; touch-action: none; background: #1d2127; }
    .uv-geo { display: block; width: 100%; background: var(--surface-2, #f4f4f5); }
    .uv-comic { display: grid; place-items: center; background: #111; min-height: 50vh; max-height: 78vh; overflow: auto; outline: none; }
    .uv-comic img { max-width: 100%; max-height: 78vh; display: block; }
    .uv-mail-head { padding: 10px 12px; border-bottom: 1px solid var(--line); font-size: 13px; }
    .uv-mail-head .s { font-size: 17px; font-weight: 600; margin-bottom: 4px; word-break: break-word; }
    .uv-mail-head .r { color: var(--ink-2, #555); word-break: break-word; }
    .uv-atts { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 12px; border-top: 1px solid var(--line); font-size: 13px; align-items: center; }
    .uv-atts .a { display: inline-flex; gap: 4px; align-items: center; border: 1px solid var(--line); border-radius: 10px; padding: 3px 4px 3px 9px; }
    .uv-table tr.pick { cursor: pointer; } .uv-table tr.pick:hover td { background: var(--surface-2, #f4f4f5); } .uv-table tr.on td { background: rgba(194,65,12,.12); }
    .uv-kv { width: 100%; border-collapse: collapse; font-size: 13px; } .uv-kv th, .uv-kv td { text-align: left; padding: 5px 12px; border-bottom: 1px solid var(--line); vertical-align: top; word-break: break-word; } .uv-kv th { width: 30%; color: var(--ink-2, #555); font-weight: 500; }
  `);

  const BOOK_CSS = 'body{font:17px/1.65 Georgia,"Iowan Old Style",serif;max-width:720px;margin:0 auto;padding:20px 22px;color:#222}img,svg{max-width:100%;height:auto}h1,h2,h3{font-family:system-ui,sans-serif;line-height:1.25}a{color:#0969da}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:4px 8px}pre{white-space:pre-wrap}';
  const DOC_CSS = 'body{font:15px/1.6 system-ui,-apple-system,Segoe UI,sans-serif;max-width:860px;margin:0 auto;padding:18px 22px;color:#1f2328}img{max-width:100%;height:auto}table{border-collapse:collapse;margin:8px 0}td,th{border:1px solid #d0d7de;padding:4px 8px;vertical-align:top}p{margin:.4em 0}.slide{border:1px solid #d0d7de;border-radius:12px;padding:12px 16px;margin:0 0 14px}.slide h6{margin:0 0 6px;font-size:11px;color:#57606a;text-transform:uppercase;letter-spacing:.05em}.pre{white-space:pre-wrap}.notes{font-size:13px;color:#57606a;border-top:1px solid #d0d7de;margin-top:16px;padding-top:8px}';
  const NB_CSS = DOC_CSS + '.cell{margin:0 0 14px}.in{display:flex;gap:8px}.in .n,.out .n{color:#888;font:12px ui-monospace,monospace;min-width:64px;text-align:right;padding-top:8px}pre{margin:0;background:#f6f8fa;border-radius:8px;padding:8px 10px;overflow:auto;font:13px/1.45 ui-monospace,Menlo,monospace;flex:1}.out{display:flex;gap:8px;margin-top:4px}.out .o{flex:1;overflow:auto}.out pre{background:none}.err pre{background:#fff0f0;color:#a40e26}.md{padding-left:72px}';

  const RAW_EXT = ['cr2', 'cr3', 'crw', 'nef', 'nrw', 'arw', 'srf', 'sr2', 'orf', 'rw2', 'raf', 'pef', 'dng', 'srw', 'x3f', '3fr', 'erf', 'kdc', 'mrw', 'rwl', 'iiq', 'mef', 'mos', 'dcr'];
  const VIEWS = {
    ebook: { label: 'Ebook reader' }, mobi: { label: 'Ebook reader' }, fb2: { label: 'Ebook reader' }, comic: { label: 'Comic reader' },
    odtext: { label: 'Document' }, odslides: { label: 'Slides' }, rtf: { label: 'Document' }, olddoc: { label: 'Text of the Word file' }, oldppt: { label: 'Text of each slide' },
    iwork: { label: 'Preview picture' }, notebook: { label: 'Notebook' },
    email: { label: 'Email' }, mbox: { label: 'Mailbox' }, contacts: { label: 'Contact cards' }, calendar: { label: 'Calendar events' },
    subtitles: { label: 'Subtitles' }, geo: { label: 'Map drawing' }, sqlite: { label: 'Database tables' }, torrent: { label: 'Torrent details' },
    plist: { label: 'Property list' }, har: { label: 'Network log' }, diff: { label: 'Changes (diff)' }, rarlist: { label: 'RAR contents' }, model: { label: '3D model' },
    psd: { label: 'Image viewer', tool: 'image-viewer', decode: 'psd' }, raw: { label: 'Image viewer', tool: 'image-viewer', decode: 'raw' },
    tga: { label: 'Image viewer', tool: 'image-viewer', decode: 'tga' }, qoi: { label: 'Image viewer', tool: 'image-viewer', decode: 'qoi' },
    pnm: { label: 'Image viewer', tool: 'image-viewer', decode: 'pnm' }, svgz: { label: 'Image viewer', tool: 'image-viewer', decode: 'svgz' },
  };

  /** Pick a view for the file, or null to let the main list decide. */
  async function classify(K, file, u8, head, ext, d) {
    const e = d.ext, r = (view, alts, label) => ({ view, alts: alts || [], label });
    const text = () => (K.textInfo(u8).text ? K.textInfo(u8).sample : '');
    if (e === 'epub') return r('ebook', ['archive'], 'EPUB ebook');
    if (latin1(u8, 60, 68) === 'BOOKMOBI' || latin1(u8, 60, 68) === 'TEXtREAd') return r('mobi', [], ext === 'azw3' || ext === 'azw' ? 'Kindle ebook (AZW)' : latin1(u8, 60, 68) === 'TEXtREAd' ? 'PalmDOC ebook' : 'MOBI ebook');
    if (ext === 'fb2' || /<FictionBook[\s>]/.test(head)) return r('fb2', ['text'], 'FictionBook ebook (FB2)');
    if (['zip'].includes(e) && ['cbz'].includes(ext)) return r('comic', ['archive'], 'Comic book (CBZ)');
    if (e === 'rar') return r('rarlist', [], ext === 'cbr' ? 'Comic book (CBR, a RAR archive)' : 'RAR archive');
    if (e === 'odt' || ext === 'odt' || ext === 'ott') { if (e === 'zip' || e === 'odt') return r('odtext', ['archive'], 'OpenDocument text (ODT)'); }
    if (e === 'odp' || ((ext === 'odp' || ext === 'odg' || ext === 'otp') && e === 'zip')) return r('odslides', ['archive'], ext === 'odg' ? 'OpenDocument drawing (ODG)' : 'OpenDocument slides (ODP)');
    if (e === 'zip' && ext === 'odg') return r('odslides', ['archive'], 'OpenDocument drawing (ODG)');
    if (e === 'rtf') return r('rtf', ['text'], 'Rich Text Format (RTF)');
    if (e === 'doc' || e === 'xls' || e === 'ppt' || e === 'msg' || e === 'msi') {
      if (file.size > 150 * 1048576) return null;
      let c; try { c = P.cfb(new Uint8Array(await file.arrayBuffer())); } catch (er) { return null; }
      if (c.has('WordDocument')) return r('olddoc', ['text'], 'Word 97–2003 document (DOC)');
      if (c.has('PowerPoint Document')) return r('oldppt', [], 'PowerPoint 97–2003 slides (PPT)');
      if (c.has('Workbook') || c.has('Book')) return r('excel', [], 'Excel 97–2003 workbook (XLS)');
      if (c.list('__substg1.0_').length) return r('email', [], 'Outlook email (MSG)');
      return null;
    }
    if (['pages', 'numbers', 'key'].includes(e)) return r('iwork', ['archive'], { pages: 'Apple Pages document', numbers: 'Apple Numbers spreadsheet', key: 'Apple Keynote slides' }[e]);
    if (ext === 'ipynb' && /"cells"\s*:/.test(text())) return r('notebook', ['json', 'text'], 'Jupyter notebook');
    if (ext === 'mbox' || ext === 'mbx' || (/^From \S+.*\n(?:[\w-]+:.*\n)+/.test(text().slice(0, 2000)) && /\n(subject|from|date):/i.test(text().slice(0, 4000)))) return r('mbox', ['text'], 'Mailbox (MBOX)');
    if (e === 'eml' || ext === 'eml' || ext === 'mht' || ext === 'mhtml') return r('email', ['text'], ext === 'mht' || ext === 'mhtml' ? 'Saved web page (MHTML)' : 'Email (EML)');
    if (e === 'vcf' || ext === 'vcf' || ext === 'vcard') return r('contacts', ['text'], 'Contacts (vCard)');
    if (e === 'ics' || ext === 'ics' || ext === 'ical') return r('calendar', ['text'], 'Calendar (iCalendar)');
    if (['srt', 'vtt'].includes(e) || ['srt', 'vtt', 'ass', 'ssa', 'sbv'].includes(ext)) return r('subtitles', ['text'], 'Subtitles (' + (ext || e).toUpperCase() + ')');
    if (ext === 'kmz' && e === 'zip') return r('geo', ['archive'], 'Map data (KMZ)');
    if (ext === 'gpx' || ext === 'kml' || /<(gpx|kml)[\s>]/.test(head)) return r('geo', ['text'], /<gpx[\s>]/.test(head) || ext === 'gpx' ? 'GPS track (GPX)' : 'Map data (KML)');
    if (ext === 'geojson' || ext === 'topojson' || (e === 'json' && /"type"\s*:\s*"(FeatureCollection|Feature)"/.test(text().slice(0, 3000)))) return r('geo', ['json', 'text'], 'Map data (GeoJSON)');
    if (e === 'sqlite') return r('sqlite', [], 'SQLite database');
    if (e === 'torrent') return r('torrent', [], 'Torrent file');
    if (latin1(u8, 0, 8) === 'bplist00') return r('plist', [], 'Apple property list (binary)');
    if (ext === 'har' && /"log"\s*:/.test(text())) return r('har', ['json', 'text'], 'Network log (HAR)');
    if (ext === 'diff' || ext === 'patch' || /^(diff --git |--- \S.*\n\+\+\+ \S)/.test(text().slice(0, 400))) return r('diff', ['text'], 'Changes (diff or patch)');
    if (ext === 'stl' && (e === 'bin' || e === 'txt' || d.unknown || d.group === 'Text and code')) return r('model', [], '3D model (STL)');
    if (ext === 'stl') return r('model', [], '3D model (STL)');
    if (ext === 'obj' && /^\s*(#|v |o |g |mtllib|vn |vt |f )/m.test(text().slice(0, 3000))) return r('model', ['text'], '3D model (OBJ)');
    if (/^ply\r?\n/.test(head)) return r('model', [], '3D model (PLY)');
    if (ext === 'off' && /^\s*C?N?OFF\b/.test(head)) return r('model', ['text'], '3D model (OFF)');
    if (latin1(u8, 0, 4) === 'glTF') return r('model', [], '3D model (GLB)');
    if (ext === 'gltf') return r('model', ['json', 'text'], '3D model (glTF)');
    if (ext === '3mf' && e === 'zip') return r('model', ['archive'], '3D print model (3MF)');
    if (e === 'psd' || ext === 'psb') return r('psd', [], 'Photoshop image (' + (ext === 'psb' ? 'PSB' : 'PSD') + ')');
    if (RAW_EXT.includes(ext)) return r('raw', e === 'tif' || e === 'dng' || e === 'cr2' || e === 'nef' ? ['tiff'] : [], 'Camera RAW photo (' + ext.toUpperCase() + ')');
    if (ext === 'tga' || ext === 'icb' || ext === 'vda' || ext === 'vst') return r('tga', [], 'TGA picture');
    if (latin1(u8, 0, 4) === 'qoif') return r('qoi', [], 'QOI picture');
    if (/^P[1-7]\s/.test(latin1(u8, 0, 3)) && ['pbm', 'pgm', 'ppm', 'pnm', 'pam', 'pfm'].includes(ext)) return r('pnm', ['text'], 'Netpbm picture (' + ext.toUpperCase() + ')');
    if (ext === 'svgz' && e === 'gz') return r('svgz', ['archive'], 'Compressed SVG picture (SVGZ)');
    return null;
  }

  /* ---------- picture decoders: give the Image Viewer an ordinary PNG or JPEG ---------- */
  async function toPng(file, r) {
    const c = PW.createCanvas(r.width, r.height); c.getContext('2d').putImageData(new ImageData(r.rgba, r.width, r.height), 0, 0);
    return new File([await PW.encode(c, 'png')], (file.name || 'picture').replace(/\.[^.]+$/, '') + '.png', { type: 'image/png' });
  }
  const bytes = async (file) => new Uint8Array(await file.arrayBuffer());
  const decode = {
    async psd(file) { const r = P.psdDecode(await bytes(file)); return { file: await toPng(file, r), note: 'The flattened picture saved in the Photoshop file: ' + r.width + ' × ' + r.height + ', ' + r.note + '. Layers are not shown separately.' }; },
    async raw(file) {
      const j = P.largestJpeg(await bytes(file));
      if (!j) throw new Error('This RAW file has no preview picture inside that the browser can show. The sensor data itself needs a photo editor such as Lightroom, darktable or RawTherapee.');
      return { file: new File([j.data], (file.name || 'photo').replace(/\.[^.]+$/, '') + '-preview.jpg', { type: 'image/jpeg' }), note: 'The preview picture the camera saved inside the RAW file: ' + j.width + ' × ' + j.height + '. Editing the raw sensor data needs a photo editor.' };
    },
    async tga(file) { const r = P.tgaDecode(await bytes(file)); return { file: await toPng(file, r), note: 'TGA, ' + r.width + ' × ' + r.height + ', ' + r.note + '.' }; },
    async qoi(file) { const r = P.qoiDecode(await bytes(file)); return { file: await toPng(file, r), note: 'QOI, ' + r.width + ' × ' + r.height + ', ' + r.note + '.' }; },
    async pnm(file) { const r = P.pnmDecode(await bytes(file)); return { file: await toPng(file, r), note: r.note + ', ' + r.width + ' × ' + r.height + '.' }; },
    async svgz(file) { const a = await PW.fileKit.openArchive(file); const u = await a.entries[0].read(); return { file: new File([u], (file.name || 'picture').replace(/\.svgz$/i, '') + '.svg', { type: 'image/svg+xml' }), note: 'Unpacked from the compressed SVGZ file.' }; },
  };

  /* ---------- small builders ---------- */
  const resolvePath = (from, href) => {
    href = String(href || '').split('#')[0].split('?')[0]; try { href = decodeURIComponent(href); } catch (e) { /* keep */ }
    if (!href || /^[a-z][a-z0-9+.-]*:/i.test(href)) return null;
    const parts = (href.startsWith('/') ? [] : String(from || '').split('/').slice(0, -1)).concat(href.replace(/^\/+/, '').split('/')), out = [];
    for (const p of parts) { if (p === '..') out.pop(); else if (p && p !== '.') out.push(p); }
    return out.join('/');
  };
  async function zipOf(K, file) {
    const list = await K.zip.list(file), map = new Map(list.map((e) => [e.name, e]));
    const lower = new Map(list.map((e) => [e.name.toLowerCase(), e]));
    const ent = (n) => map.get(n) || lower.get(String(n).toLowerCase());
    return { list, has: (n) => !!ent(n), read: async (n) => { const e = ent(n); return e ? K.zip.read(file, e) : null; }, text: async (n) => { const e = ent(n); return e ? new TextDecoder().decode(await K.zip.read(file, e)) : null; } };
  }
  const table = (head, rows, opts) => {
    opts = opts || {};
    const tb = h('tbody'), frag = document.createDocumentFragment();
    rows.forEach((rw, k) => frag.appendChild(h('tr', { class: opts.onPick ? 'pick' : '', onClick: opts.onPick ? (e) => { Array.from(tb.children).forEach((x) => x.classList.toggle('on', x === e.currentTarget)); opts.onPick(k); } : null }, opts.num === false ? null : h('td', { class: 'n' }, String(k + 1)), rw.map((v) => h('td', { title: typeof v === 'string' ? v.slice(0, 500) : '' }, v == null ? '' : v)))));
    tb.appendChild(frag);
    return h('div', { class: 'uv-tablewrap', style: opts.max ? 'max-height:' + opts.max : '' }, h('table', { class: 'uv-table' }, h('thead', null, h('tr', null, opts.num === false ? null : h('th', null, '#'), head.map((x) => h('th', null, x)))), tb));
  };
  const kv = (rows) => h('table', { class: 'uv-kv' }, h('tbody', null, rows.filter((r) => r && r[1] !== '' && r[1] != null).map(([k, v]) => h('tr', null, h('th', null, k), h('td', null, v)))));
  const bar = (...kids) => h('div', { class: 'uv-bar' }, ...kids);
  const grow = () => h('span', { style: 'flex:1' });
  const btn = (label, fn, cls) => h('button', { type: 'button', class: 'btn ' + (cls || 'btn-ghost') + ' btn-sm', onClick: fn }, label);
  const note = (t) => h('div', { class: 'uv-note' }, t);
  const frame = (x, html, css, title) => h('iframe', { class: 'uv-frame', sandbox: 'allow-popups allow-popups-to-escape-sandbox', referrerpolicy: 'no-referrer', title: title || 'Preview of ' + (x.file.name || 'the file'), srcdoc: x.safeDoc(html, css) });
  const csvOf = (head, rows) => [head].concat(rows).map((r) => r.map((v) => { const s = v == null ? '' : v instanceof Uint8Array ? '(' + v.length + ' bytes)' : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');
  const download = (text, name, type) => PW.download(new Blob([text], { type: (type || 'text/plain') + ';charset=utf-8' }), name);
  const baseName = (f) => (f.name || 'file').replace(/\.[^.]+$/, '');
  const MAXR = 2000;

  /** Inline the pictures (and style sheets) a document points to, as data: addresses, so the sealed frame can show them. */
  async function inlineAssets(doc, from, read) {
    const tasks = [];
    const imgs = [];
    const walk = (n) => { for (const c of kidsOf(n)) { const ln = local(c).toLowerCase(); if (ln === 'img') imgs.push([c, 'src']); else if (ln === 'image') imgs.push([c, attr(c, 'href') != null ? (c.hasAttribute('xlink:href') ? 'xlink:href' : 'href') : 'xlink:href']); if (ln === 'script') { c.parentNode.removeChild(c); continue; } walk(c); } };
    walk(doc.documentElement || doc);
    for (const [el, an] of imgs) {
      const v = el.getAttribute(an) || attr(el, 'href'); const p = resolvePath(from, v); if (!p) continue;
      tasks.push(read(p).then((u) => { if (u) el.setAttribute(an, dataUri(u, imgMime(u) || mimeOf(p))); else el.setAttribute(an, ''); }));
    }
    await Promise.all(tasks);
  }
  async function cssInline(css, from, read) {
    const urls = Array.from(new Set((css.match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g) || []).map((m) => m.replace(/^url\(\s*['"]?|['"]?\s*\)$/g, ''))));
    for (const u of urls) { const p = resolvePath(from, u); if (!p) continue; const b = await read(p); css = css.split(u).join(b ? dataUri(b, mimeOf(p)) : ''); }
    return css.replace(/@import[^;]+;/g, '');
  }
  const serialize = (n) => (typeof XMLSerializer !== 'undefined' ? new XMLSerializer().serializeToString(n) : n.outerHTML || '');

  /* ---------- renderers. x is the viewer's context: file, box, card, safeDoc, open, alive(my) ... ---------- */
  const render = {
    /* ===== ebooks ===== */
    async ebook(x, my) {
      const Z = await zipOf(x.K, x.file);
      const cont = await Z.text('META-INF/container.xml'); if (!cont) throw new Error('This EPUB is missing its container file, so its chapters cannot be found.');
      const enc = await Z.text('META-INF/encryption.xml');
      if (enc && /EncryptedData/.test(enc) && /\.(x?html?|xml)["']/i.test(enc)) throw new Error('This ebook is locked with DRM, so its chapters cannot be read here.');
      const opfPath = attr(byLocal(parseXml(cont).documentElement, 'rootfile')[0], 'full-path');
      const opf = parseXml(await Z.text(opfPath)), man = {};
      for (const it of byLocal(opf.documentElement, 'item')) man[attr(it, 'id')] = { href: resolvePath(opfPath, attr(it, 'href')), type: attr(it, 'media-type') || '', props: attr(it, 'properties') || '' };
      const spine = byLocal(opf.documentElement, 'itemref').filter((i) => attr(i, 'linear') !== 'no').map((i) => man[attr(i, 'idref')]).filter((m) => m && m.href);
      if (!spine.length) throw new Error('This EPUB lists no chapters.');
      const title = textOf(byLocal(opf.documentElement, 'title')[0]).trim(), author = textOf(byLocal(opf.documentElement, 'creator')[0]).trim();
      const names = {};
      try {
        const nav = Object.values(man).find((m) => /\bnav\b/.test(m.props));
        if (nav) { const nd = parseXml(await Z.text(nav.href)); for (const a of byLocal(nd.documentElement, 'a')) { const p = resolvePath(nav.href, attr(a, 'href')); if (p && !names[p]) names[p] = textOf(a).trim().replace(/\s+/g, ' '); } }
        else { const ncx = Object.values(man).find((m) => /ncx/.test(m.type)); if (ncx) { const nd = parseXml(await Z.text(ncx.href)); for (const np of byLocal(nd.documentElement, 'navPoint')) { const src = byLocal(np, 'content')[0], lab = byLocal(np, 'text')[0]; const p = src && resolvePath(ncx.href, attr(src, 'src')); if (p && !names[p]) names[p] = textOf(lab).trim(); } } }
      } catch (e) { /* no table of contents: chapters are numbered */ }
      if (!x.alive(my)) return;
      let idx = 0;
      const sel = h('select', { class: 'input', 'aria-label': 'Chapter', onChange: () => go(+sel.value) }, spine.map((s, k) => h('option', { value: k }, (k + 1) + '. ' + (names[s.href] || s.href.split('/').pop().replace(/\.x?html?$/i, '')).slice(0, 70))));
      const pos = h('span'), holder = h('div');
      const prev = btn('Previous', () => go(idx - 1)), next = btn('Next', () => go(idx + 1));
      x.box.appendChild(x.card(bar(h('b', null, title || x.file.name), author ? h('span', { class: 'uv-kind' }, 'by ' + author) : null, grow(), prev, sel, next, pos), holder,
        note('Formatted from the book itself. Links between chapters do not work here; use the chapter list.')));
      async function go(k) {
        if (k < 0 || k >= spine.length) return; idx = k; sel.value = k; pos.textContent = (k + 1) + ' of ' + spine.length; prev.disabled = k === 0; next.disabled = k === spine.length - 1;
        const path = spine[k].href, src = await Z.text(path) || '';
        let doc = parseXml(src); if (doc.getElementsByTagName('parsererror').length) doc = new DOMParser().parseFromString(src, 'text/html');
        await inlineAssets(doc, path, Z.read);
        let css = '';
        for (const l of Array.from(doc.getElementsByTagName('link'))) if (/stylesheet/i.test(l.getAttribute('rel') || '')) { const p = resolvePath(path, l.getAttribute('href')); const t = p && (await Z.text(p)); if (t) css += await cssInline(t, p, Z.read); }
        for (const s of Array.from(doc.getElementsByTagName('style'))) css += s.textContent;
        const body = doc.getElementsByTagName('body')[0];
        const html = body ? Array.from(body.childNodes).map(serialize).join('') : serialize(doc.documentElement);
        PW.clear(holder).appendChild(frame(x, html, BOOK_CSS + css.replace(/<\/style/gi, ''), 'Chapter ' + (k + 1)));
      }
      await go(0);
    },
    async mobi(x, my) {
      const m = P.mobiParse(await bytes(x.file));
      let html = m.html.replace(/<img([^>]*?)\brecindex=["']?0*(\d+)["']?([^>]*)>/gi, (all, a, n, b) => { const im = m.images[+n]; return im ? '<img' + a + ' src="' + dataUri(im.data, im.mime) + '"' + b + '>' : ''; });
      html = html.replace(/<mbp:pagebreak\s*\/?>/gi, '<hr>').replace(/<\/?mbp:[^>]*>/gi, '').replace(/<\/?(html|head|body)[^>]*>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '');
      if (!x.alive(my)) return;
      x.box.appendChild(x.card(bar(h('b', null, m.title || x.file.name), m.author ? h('span', { class: 'uv-kind' }, 'by ' + m.author) : null, grow(), h('span', null, m.kind)), frame(x, html, BOOK_CSS),
        note('The whole book is on one page; scroll to read. Newer Kindle formatting (KF8) may look plainer than on a Kindle.')));
    },
    async fb2(x, my) {
      const src = (await x.readText(60 * 1048576)).text, doc = parseXml(src), root = doc.documentElement;
      if (local(root) !== 'FictionBook') throw new Error('This file is not a FictionBook ebook.');
      const bins = {}; for (const b of byLocal(root, 'binary')) bins[attr(b, 'id')] = 'data:' + (attr(b, 'content-type') || 'image/jpeg') + ';base64,' + textOf(b).replace(/\s+/g, '');
      const ti = byLocal(root, 'title-info')[0], title = textOf(ti && byLocal(ti, 'book-title')[0]).trim();
      const au = ti && byLocal(ti, 'author')[0], author = au ? ['first-name', 'middle-name', 'last-name'].map((k) => textOf(byLocal(au, k)[0]).trim()).filter(Boolean).join(' ') : '';
      const MAP = { section: 'section', p: 'p', emphasis: 'em', strong: 'strong', strikethrough: 's', sup: 'sup', sub: 'sub', code: 'code', poem: 'blockquote', epigraph: 'blockquote', cite: 'blockquote', stanza: 'div', v: 'p', subtitle: 'h4', 'text-author': 'p', table: 'table', tr: 'tr', td: 'td', th: 'th' };
      const conv = (n, depth) => {
        if (n.nodeType === 3) return esc(n.nodeValue); if (n.nodeType !== 1) return '';
        const ln = local(n), inner = () => Array.from(n.childNodes).map((c) => conv(c, ln === 'section' ? depth + 1 : depth)).join('');
        if (ln === 'title') return '<h' + Math.min(6, depth + 1) + '>' + Array.from(n.childNodes).map((c) => (c.nodeType === 1 && local(c) === 'p' ? Array.from(c.childNodes).map((z) => conv(z, depth)).join('') + ' ' : conv(c, depth))).join('') + '</h' + Math.min(6, depth + 1) + '>';
        if (ln === 'empty-line') return '<br>';
        if (ln === 'image') { const href = (attr(n, 'href') || '').replace(/^#/, ''); return bins[href] ? '<img src="' + bins[href] + '" alt="">' : ''; }
        if (ln === 'a') return '<a href="' + esc(attr(n, 'href') || '') + '">' + inner() + '</a>';
        const tg = MAP[ln]; return tg ? '<' + tg + '>' + inner() + '</' + tg + '>' : inner();
      };
      const html = byLocal(root, 'body').map((b) => conv(b, 0)).join('<hr>');
      if (!x.alive(my)) return;
      const cover = ti && byLocal(ti, 'coverpage')[0], cimg = cover && byLocal(cover, 'image')[0], cid = cimg && (attr(cimg, 'href') || '').replace(/^#/, '');
      x.box.appendChild(x.card(bar(h('b', null, title || x.file.name), author ? h('span', { class: 'uv-kind' }, 'by ' + author) : null), frame(x, (bins[cid] ? '<p style="text-align:center"><img src="' + bins[cid] + '" style="max-height:60vh"></p>' : '') + html, BOOK_CSS)));
    },
    async comic(x, my) {
      const Z = await zipOf(x.K, x.file);
      const pages = Z.list.filter((e) => !e.dir && /\.(jpe?g|png|gif|webp|bmp|avif)$/i.test(e.name) && !/(^|\/)(__MACOSX|\.)/.test(e.name)).sort((a, b) => natural(a.name, b.name));
      if (!pages.length) throw new Error('This comic file has no pictures in it.');
      if (!x.alive(my)) return;
      let idx = 0, cur = null;
      const img = h('img', { alt: '' }), view = h('div', { class: 'uv-comic', tabindex: 0, onKeydown: (e) => { if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); go(idx + 1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(idx - 1); } }, onClick: (e) => { const r = view.getBoundingClientRect(); go(e.clientX - r.left < r.width / 3 ? idx - 1 : idx + 1); } }, img);
      const sel = h('select', { class: 'input', 'aria-label': 'Page', onChange: () => go(+sel.value) }, pages.map((p, k) => h('option', { value: k }, 'Page ' + (k + 1))));
      const prev = btn('Previous', () => go(idx - 1)), next = btn('Next', () => go(idx + 1));
      x.box.appendChild(x.card(bar(h('span', null, pages.length + ' pages'), grow(), prev, sel, next), view, note('Tap the right side of the page, or press the arrow keys, to turn pages.')));
      async function go(k) { if (k < 0 || k >= pages.length) return; idx = k; sel.value = k; prev.disabled = !k; next.disabled = k === pages.length - 1; const u = await Z.read(pages[k].name); if (cur) URL.revokeObjectURL(cur); cur = URL.createObjectURL(new Blob([u], { type: imgMime(u) || mimeOf(pages[k].name) })); img.src = cur; img.alt = 'Page ' + (k + 1); }
      await go(0);
    },
    /* ===== documents ===== */
    async odtext(x, my) { await odf(x, my, false); },
    async odslides(x, my) { await odf(x, my, true); },
    async rtf(x, my) {
      const r = await x.readText(40 * 1048576);
      const html = P.rtfToHtml(latin1(new Uint8Array(await (x.file.size > 40 * 1048576 ? x.file.slice(0, 40 * 1048576) : x.file).arrayBuffer())));
      if (!x.alive(my)) return;
      x.twoWay(x.safeDoc(html, DOC_CSS), r.text, 'Document', 'Text, bold, italic, tables and pictures are shown. Fonts, colours and page layout are left out.');
    },
    async olddoc(x, my) {
      const t = P.docText(await bytes(x.file));
      if (!x.alive(my)) return;
      const html = t.split(/\n/).map((l) => (l.includes('\t') ? '<p class="pre">' + esc(l) + '</p>' : '<p>' + (esc(l) || '&nbsp;') + '</p>')).join('');
      x.box.appendChild(x.card(bar(h('span', null, t.split(/\s+/).filter(Boolean).length.toLocaleString() + ' words'), grow(), btn('Copy text', () => x.K.copy(t)), btn('Save as .txt', () => download(t, baseName(x.file) + '.txt'))), frame(x, html, DOC_CSS),
        note('This is the text of the old Word file. Pictures and layout are not shown; Word or LibreOffice can save it as .docx, which the Word viewer shows in full.')));
    },
    async oldppt(x, my) {
      const slides = P.pptText(await bytes(x.file));
      if (!x.alive(my)) return;
      const all = slides.map((s, k) => 'Slide ' + (k + 1) + '\n' + s.join('\n')).join('\n\n');
      x.box.appendChild(x.card(bar(h('span', null, slides.length + ' slide' + (slides.length === 1 ? '' : 's')), grow(), btn('Copy text', () => x.K.copy(all))),
        h('div', { class: 'uv-slides' }, slides.map((s, k) => h('section', null, h('h4', null, 'Slide ' + (k + 1)), s.length ? s.map((t) => h('p', null, t)) : h('p', { class: 'm' }, '(no text)')))),
        note('This is the text of each slide in the old PowerPoint file. Pictures and layout are not shown; PowerPoint or LibreOffice can save it as .pptx, which the PowerPoint viewer shows in full.')));
    },
    async iwork(x, my) {
      const Z = await zipOf(x.K, x.file);
      const pics = Z.list.filter((e) => /(^|\/)(preview(-web|-micro)?\.(jpe?g|png)|QuickLook\/(Thumbnail|Preview)\.(jpe?g|png))$/i.test(e.name)).sort((a, b) => b.size - a.size);
      const pdf = Z.list.find((e) => /QuickLook\/Preview\.pdf$/i.test(e.name));
      if (!x.alive(my)) return;
      if (!pics.length && !pdf) throw new Error('This Apple file has no preview picture inside. Pages, Numbers or Keynote can export it as PDF or Office.');
      const kids = [];
      if (pics.length) { const u = await Z.read(pics[0].name); kids.push(h('div', { class: 'uv-comic' }, h('img', { src: x.url(new Blob([u], { type: imgMime(u) || 'image/jpeg' })), alt: 'Preview' }))); }
      x.box.appendChild(x.card(bar(h('span', null, 'The preview Apple saved inside the file'), grow(), pdf ? btn('Open the PDF preview', async () => x.open(new File([await Z.read(pdf.name)], baseName(x.file) + ' preview.pdf', { type: 'application/pdf' }))) : null), ...kids,
        note('Only the first page or slide is saved as a picture. For the whole document, export it from Pages, Numbers or Keynote as PDF, Word, Excel or PowerPoint.')));
    },
    async notebook(x, my) {
      const r = await x.readText(60 * 1048576), nb = JSON.parse(r.text.replace(/^\uFEFF/, ''));
      await PW.loadScript('tools/_text-kit.js');
      const src = (s) => (Array.isArray(s) ? s.join('') : String(s || ''));
      const ansi = (s) => s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
      const cells = nb.cells || (nb.worksheets && nb.worksheets[0] && nb.worksheets[0].cells) || [];
      const lang = ((nb.metadata && (nb.metadata.kernelspec || {}).language) || (nb.metadata && (nb.metadata.language_info || {}).name) || '');
      const outHtml = (o) => {
        if (o.output_type === 'stream') return '<div class="out"><span class="n"></span><div class="o"><pre>' + esc(ansi(src(o.text))) + '</pre></div></div>';
        if (o.output_type === 'error') return '<div class="out err"><span class="n"></span><div class="o"><pre>' + esc(ansi((o.traceback || []).join('\n') || (o.ename + ': ' + o.evalue))) + '</pre></div></div>';
        const d = o.data || {}; let b = '';
        if (d['image/png']) b = '<img src="data:image/png;base64,' + src(d['image/png']).replace(/\s/g, '') + '">';
        else if (d['image/jpeg']) b = '<img src="data:image/jpeg;base64,' + src(d['image/jpeg']).replace(/\s/g, '') + '">';
        else if (d['image/svg+xml']) b = '<img src="data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(src(d['image/svg+xml'])))) + '">';
        else if (d['text/html']) b = src(d['text/html']);
        else if (d['text/markdown']) b = PW.textKit.mdToHtml(src(d['text/markdown']), {});
        else if (d['text/plain']) b = '<pre>' + esc(ansi(src(d['text/plain']))) + '</pre>';
        return '<div class="out"><span class="n">' + (o.execution_count != null ? 'Out [' + o.execution_count + ']:' : '') + '</span><div class="o">' + b + '</div></div>';
      };
      const html = cells.map((c) => {
        if (c.cell_type === 'markdown') return '<div class="cell md">' + PW.textKit.mdToHtml(src(c.source), {}) + '</div>';
        if (c.cell_type === 'raw') return '<div class="cell"><pre>' + esc(src(c.source)) + '</pre></div>';
        return '<div class="cell"><div class="in"><span class="n">In [' + (c.execution_count == null ? ' ' : c.execution_count) + ']:</span><pre>' + esc(src(c.source || c.input)) + '</pre></div>' + (c.outputs || []).map(outHtml).join('') + '</div>';
      }).join('');
      if (!x.alive(my)) return;
      x.box.appendChild(x.card(bar(h('span', null, cells.length + ' cells' + (lang ? ' · ' + lang : ''))), frame(x, html, NB_CSS), note('Saved results are shown as they were when the notebook was saved. Nothing is run.')));
    },
    /* ===== email, contacts, calendars ===== */
    async email(x, my) {
      const u8 = await bytes(x.file);
      let m;
      if (u8[0] === 0xd0 && u8[1] === 0xcf) { const g = P.msgParse(u8); m = { subject: g.subject, from: g.from, to: g.to, cc: g.cc, date: g.date, text: g.text, html: g.html, attachments: g.attachments, headers: g.headers }; }
      else { const g = P.mimeParse(u8); const dt = Date.parse(g.get('date')); m = { subject: g.get('subject'), from: g.get('from'), to: g.get('to'), cc: g.get('cc'), date: isNaN(dt) ? g.get('date') : new Date(dt), text: g.text, html: g.html, attachments: g.attachments, headers: g.headers.map(([k, v]) => k + ': ' + v).join('\n') }; }
      if (!x.alive(my)) return;
      x.box.appendChild(mailView(x, m));
    },
    async mbox(x, my) {
      const r = await x.readText(150 * 1048576), msgs = P.mboxSplit(r.text, 5000);
      if (!msgs.length) throw new Error('No messages were found in this mailbox.');
      const hd = (s, k) => { const end = s.search(/\r?\n\r?\n/); const head = (end < 0 ? s : s.slice(0, end)).replace(/\r?\n[ \t]+/g, ' '); const mm = head.match(new RegExp('^' + k + ':[ \\t]*(.*)$', 'im')); return mm ? P.decodeWords(mm[1].trim()) : ''; };
      const rows = msgs.map((s) => { const d = Date.parse(hd(s, 'date')); return [isNaN(d) ? hd(s, 'date') : fmtDate(new Date(d)), hd(s, 'from'), hd(s, 'subject') || '(no subject)']; });
      if (!x.alive(my)) return;
      const holder = h('div');
      x.box.appendChild(x.card(bar(h('span', null, msgs.length.toLocaleString() + (msgs.length >= 5000 || r.cut ? '+' : '') + ' messages'), grow(), h('span', { class: 'uv-kind' }, 'Pick a message to read it')),
        table(['Date', 'From', 'Subject'], rows, { max: '40vh', onPick: (k) => { const g = P.mimeParse(msgs[k]), dt = Date.parse(g.get('date')); PW.clear(holder).appendChild(mailView(x, { subject: g.get('subject'), from: g.get('from'), to: g.get('to'), cc: g.get('cc'), date: isNaN(dt) ? g.get('date') : new Date(dt), text: g.text, html: g.html, attachments: g.attachments, headers: g.headers.map(([a, b]) => a + ': ' + b).join('\n') })); holder.scrollIntoView({ block: 'nearest' }); } }),
        r.cut ? note('Only the first 150 MB of this mailbox were read.') : null));
      x.box.appendChild(holder);
    },
    async contacts(x, my) {
      const cards = P.vcfParse((await x.readText(30 * 1048576)).text);
      if (!cards.length) throw new Error('No contacts were found in this file.');
      if (!x.alive(my)) return;
      const lines = (arr) => arr.map((t) => h('div', null, t));
      x.box.appendChild(x.card(bar(h('span', null, cards.length.toLocaleString() + ' contact' + (cards.length === 1 ? '' : 's')), grow(),
        btn('Save as CSV', () => download(csvOf(['Name', 'Organisation', 'Title', 'Phones', 'Emails', 'Addresses', 'Birthday', 'Note'], cards.map((c) => [c.name, c.org, c.title, c.tel.join('; '), c.email.join('; '), c.adr.join('; '), c.bday, c.note])), baseName(x.file) + '.csv', 'text/csv'))),
      h('div', { class: 'uv-doc-cards' }, cards.slice(0, 3000).map((c) => h('div', { class: 'c' }, c.photo ? h('img', { src: c.photo, alt: '' }) : null, h('b', null, c.name || '(no name)'), c.org || c.title ? h('div', { class: 'm' }, [c.title, c.org].filter(Boolean).join(', ')) : null, lines(c.tel), lines(c.email), lines(c.adr), c.bday ? h('div', null, 'Birthday: ' + c.bday) : null, c.note ? h('div', { class: 'm' }, c.note) : null))),
      cards.length > 3000 ? note('The first 3,000 contacts are shown. The CSV has all of them.') : null));
    },
    async calendar(x, my) {
      const c = P.icsParse((await x.readText(30 * 1048576)).text);
      if (!c.events.length && !c.todos.length) throw new Error('No events were found in this calendar file.');
      if (!x.alive(my)) return;
      const rep = (r) => (r ? (r.match(/FREQ=(\w+)/) || [])[1] ? { DAILY: 'Daily', WEEKLY: 'Weekly', MONTHLY: 'Monthly', YEARLY: 'Yearly' }[(r.match(/FREQ=(\w+)/) || [])[1]] || 'Repeats' : 'Repeats' : '');
      const rows = c.events.slice(0, MAXR).map((e) => [e.start.text + (e.end.text && !e.start.allDay ? ' – ' + e.end.text.replace(/^.*?, (\d{4}), /, (m0) => (e.end.d && e.start.d && e.end.d.toDateString() === e.start.d.toDateString() ? '' : m0)) : ''), e.title, e.where, rep(e.repeat), e.notes.slice(0, 200)]);
      x.box.appendChild(x.card(bar(h('span', null, (c.name ? c.name + ' · ' : '') + c.events.length.toLocaleString() + ' event' + (c.events.length === 1 ? '' : 's') + (c.todos.length ? ' · ' + c.todos.length + ' to-dos' : '')), grow(),
        btn('Save as CSV', () => download(csvOf(['Start', 'End', 'Title', 'Location', 'Repeats', 'Notes', 'Organiser'], c.events.map((e) => [e.start.text, e.end.text, e.title, e.where, e.repeat, e.notes, e.organizer])), baseName(x.file) + '.csv', 'text/csv'))),
      table(['When', 'Title', 'Where', 'Repeats', 'Notes'], rows), note('Times are shown in your time zone. Opening this file here does not add anything to your calendar.')));
    },
    async subtitles(x, my) {
      const s = P.subsParse((await x.readText(30 * 1048576)).text, x.K.extOf(x.file.name || ''));
      if (!s.cues.length) throw new Error('No subtitle lines were found in this file.');
      if (!x.alive(my)) return;
      const srt = s.cues.map((c, k) => (k + 1) + '\n' + P.fmtTc(c.start).replace('.', ',') + ' --> ' + P.fmtTc(c.end).replace('.', ',') + '\n' + c.text).join('\n\n') + '\n';
      const vtt = 'WEBVTT\n\n' + s.cues.map((c) => P.fmtTc(c.start) + ' --> ' + P.fmtTc(c.end) + '\n' + c.text).join('\n\n') + '\n';
      const last = Math.max(...s.cues.map((c) => c.end).filter(isFinite));
      x.box.appendChild(x.card(bar(h('span', null, s.kind + ' · ' + s.cues.length.toLocaleString() + ' lines · runs ' + P.fmtTc(last).replace(/\.\d+$/, '')), grow(),
        btn('Save as SRT', () => download(srt, baseName(x.file) + '.srt')), btn('Save as VTT', () => download(vtt, baseName(x.file) + '.vtt', 'text/vtt')), btn('Copy the words', () => x.K.copy(s.cues.map((c) => c.text).join('\n')))),
      table(['Start', 'End', 'Words'], s.cues.slice(0, 5000).map((c) => [P.fmtTc(c.start), P.fmtTc(c.end), c.text]))));
    },
    /* ===== maps ===== */
    async geo(x, my) {
      const ext = x.K.extOf(x.file.name || '');
      let g;
      if (ext === 'kmz' || (await x.K.head(x.file, 2))[0] === 0x50) { const Z = await zipOf(x.K, x.file); const k = Z.list.find((e) => /\.kml$/i.test(e.name)); if (!k) throw new Error('This KMZ has no KML map inside.'); g = P.geoFromXml(await Z.text(k.name)); g.kind = 'KMZ'; }
      else { const t = (await x.readText(80 * 1048576)).text.replace(/^\uFEFF/, ''); g = /^\s*[{[]/.test(t) ? P.geoFromJson(JSON.parse(t)) : P.geoFromXml(t); }
      if (!g.lines.length && !g.points.length) throw new Error('No tracks or places were found in this file.');
      const s = P.geoStats(g);
      if (!x.alive(my)) return;
      const cv = h('canvas', { class: 'uv-geo', width: 1000, height: 560, 'aria-label': 'Drawing of the tracks and places' });
      const prof = s.eMin != null && g.lines.length ? h('canvas', { class: 'uv-geo', width: 1000, height: 130, 'aria-label': 'Height along the track' }) : null;
      const km = (m) => (m >= 1000 ? (m / 1000).toFixed(2) + ' km (' + (m / 1609.344).toFixed(2) + ' mi)' : Math.round(m) + ' m');
      const dur = s.start && s.end ? (s.end - s.start) / 1000 : 0;
      const facts = [['Tracks and lines', String(g.lines.length)], ['Places', String(g.points.length)], s.dist ? ['Length', km(s.dist)] : null,
        s.eMin != null ? ['Height', Math.round(s.eMin) + ' to ' + Math.round(s.eMax) + ' m, ' + Math.round(s.up) + ' m up and ' + Math.round(s.down) + ' m down'] : null,
        s.start ? ['Start', fmtDate(s.start)] : null, dur ? ['Time taken', Math.floor(dur / 3600) + ' h ' + Math.round((dur % 3600) / 60) + ' min' + (s.dist ? ', ' + (s.dist / 1000 / (dur / 3600)).toFixed(1) + ' km/h on average' : '')] : null];
      x.box.appendChild(x.card(bar(h('span', null, g.kind), grow(), h('span', { class: 'uv-kind' }, 'Drawn without a background map, since map pictures would need the internet')), cv, prof, kv(facts),
        g.points.length ? table(['Place', 'Latitude', 'Longitude', 'Height (m)'], g.points.slice(0, MAXR).map((p) => [p.name || '', p.lat.toFixed(6), p.lon.toFixed(6), p.ele == null ? '' : String(Math.round(p.ele))]), { max: '40vh' }) : null));
      requestAnimationFrame(() => {
        // draw at the size it shows, so labels stay readable on a phone
        const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.max(300, cv.clientWidth || 1000);
        cv.width = Math.round(w * dpr); cv.height = Math.round(Math.min(560, Math.max(260, w * 0.62)) * dpr); cv.getContext('2d').scale(dpr, dpr); cv.__w = w; cv.__h = cv.height / dpr;
        if (prof) { prof.width = Math.round(w * dpr); prof.height = Math.round(120 * dpr); prof.getContext('2d').scale(dpr, dpr); prof.__w = w; prof.__h = 120; }
        drawGeo(cv, g); if (prof) drawProfile(prof, g);
      });
    },
    /* ===== data ===== */
    async sqlite(x, my) {
      if (x.file.size > 400 * 1048576) throw new Error('This database is over 400 MB, which is too big to open in the browser.');
      const db = P.sqliteOpen(await bytes(x.file));
      if (!x.alive(my)) return;
      const tables = db.tables.filter((t) => !/^sqlite_/.test(t.name));
      const holder = h('div'), sel = h('select', { class: 'input', 'aria-label': 'Table', onChange: () => show(+sel.value) });
      const counts = tables.map((t) => (t.withoutRowid || t.virtual ? null : db.rows(t, 0).count));
      tables.forEach((t, k) => sel.appendChild(h('option', { value: k }, t.name + (counts[k] == null ? '' : ' (' + counts[k].toLocaleString() + ' rows)'))));
      const cell = (v) => (v instanceof Uint8Array ? '(binary, ' + v.length + ' bytes)' : v == null ? '' : typeof v === 'number' ? String(v) : v);
      let cur = 0;
      const saveCsv = btn('Save table as CSV', () => { const t = tables[cur], r = db.rows(t, 1e7); download(csvOf(t.cols, r.rows), t.name.replace(/[^\w.-]+/g, '-') + '.csv', 'text/csv'); });
      const schema = h('details', { class: 'uv-details' }, h('summary', null, 'Schema (' + db.master.length + ' items: tables, indexes, views, triggers)'), h('pre', { class: 'uv-pre wrap', style: 'padding-left:12px' }, db.master.map((m) => m.sql).filter(Boolean).join(';\n\n') + ';'));
      x.box.appendChild(x.card(bar(h('span', null, tables.length + ' table' + (tables.length === 1 ? '' : 's') + ' · ' + db.encoding), grow(), tables.length ? sel : null, tables.length ? saveCsv : null), holder,
        db.wal ? note('This database uses a write-ahead log. Recent changes may be in a separate "-wal" file next to it, which is not read here.') : null, schema));
      function show(k) {
        cur = k; const t = tables[k]; if (!t) { PW.clear(holder).appendChild(h('div', { class: 'uv-empty' }, 'This database has no tables.')); return; }
        if (t.withoutRowid || t.virtual) { PW.clear(holder).appendChild(h('div', { class: 'uv-empty' }, 'This table is ' + (t.virtual ? 'a virtual table' : 'stored "WITHOUT ROWID"') + ', which this viewer cannot read yet.')); saveCsv.disabled = true; return; }
        saveCsv.disabled = false;
        const r = db.rows(t, MAXR), cols = Math.max(t.cols.length, ...r.rows.map((x2) => x2.length), 0);
        PW.clear(holder).append(table(Array.from({ length: cols }, (_, c) => t.cols[c] || 'column ' + (c + 1)), r.rows.map((row) => Array.from({ length: cols }, (_, c) => cell(row[c])))), r.cut ? note('The first ' + MAXR.toLocaleString() + ' of ' + r.count.toLocaleString() + ' rows are shown. The CSV has all of them.') : null);
      }
      show(0);
    },
    async torrent(x, my) {
      const u8 = await bytes(x.file), b = P.bdecode(u8), v = b.value, info = v.info || {};
      const s = (u) => (u instanceof Uint8Array ? new TextDecoder().decode(u) : u == null ? '' : String(u));
      const files = info.files ? info.files.map((f) => [(f['path.utf-8'] || f.path || []).map(s).join('/'), f.length]) : [[s(info['name.utf-8'] || info.name), info.length]];
      const total = files.reduce((a, f) => a + (f[1] || 0), 0);
      let hash = '';
      try { if (b.info && crypto.subtle) hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1', b.info))).map((z) => z.toString(16).padStart(2, '0')).join(''); } catch (e) { /* no hash */ }
      const trackers = Array.from(new Set([s(v.announce)].concat((v['announce-list'] || []).flat().map(s)).filter(Boolean)));
      if (!x.alive(my)) return;
      const name = s(info['name.utf-8'] || info.name);
      const magnet = hash ? 'magnet:?xt=urn:btih:' + hash + '&dn=' + encodeURIComponent(name) : '';
      x.box.appendChild(x.card(bar(h('b', null, name || x.file.name), grow(), magnet ? btn('Copy magnet link', () => x.K.copy(magnet)) : null),
        kv([['Total size', PW.formatBytes(total) + ' in ' + files.length.toLocaleString() + ' file' + (files.length === 1 ? '' : 's')], ['Piece size', info['piece length'] ? PW.formatBytes(info['piece length']) + ', ' + Math.round((info.pieces || []).length / 20).toLocaleString() + ' pieces' : ''],
          ['Info hash', hash], ['Trackers', trackers.join('\n')], ['Created', v['creation date'] ? fmtDate(new Date(v['creation date'] * 1000)) : ''], ['Made with', s(v['created by'])], ['Comment', s(v.comment)], ['Private', info.private ? 'Yes' : '']]),
        table(['File', 'Size'], files.slice(0, 5000).map((f) => [f[0], PW.formatBytes(f[1] || 0)]), { max: '45vh' }), note('This only shows what the torrent describes. Nothing is downloaded or shared.')));
    },
    async plist(x, my) {
      const j = P.bplist(await bytes(x.file)), out = JSON.stringify(j, null, 2);
      if (!x.alive(my)) return;
      const pre = h('pre', { class: 'uv-pre wrap' }); out.split('\n').slice(0, 50000).forEach((l) => pre.appendChild(h('span', null, l || ' ')));
      x.box.appendChild(x.card(bar(h('span', null, 'Shown as JSON'), grow(), btn('Copy', () => x.K.copy(out)), btn('Save as JSON', () => download(out, baseName(x.file) + '.json', 'application/json'))), pre));
    },
    async har(x, my) {
      const j = JSON.parse((await x.readText(150 * 1048576)).text.replace(/^\uFEFF/, '')), es = (j.log && j.log.entries) || [];
      if (!x.alive(my)) return;
      const size = es.reduce((a, e) => a + Math.max(0, (e.response && (e.response.bodySize > 0 ? e.response.bodySize : e.response.content && e.response.content.size)) || 0), 0);
      x.box.appendChild(x.card(bar(h('span', null, es.length.toLocaleString() + ' requests · ' + PW.formatBytes(size) + (j.log && j.log.creator ? ' · recorded with ' + j.log.creator.name : ''))),
        table(['Method', 'Status', 'Address', 'Type', 'Size', 'Time'], es.slice(0, 5000).map((e) => { const rq = e.request || {}, rs = e.response || {}; return [rq.method || '', String(rs.status || ''), rq.url || '', ((rs.content && rs.content.mimeType) || '').split(';')[0], PW.formatBytes(Math.max(0, rs.bodySize > 0 ? rs.bodySize : (rs.content && rs.content.size) || 0)), e.time != null ? Math.round(e.time) + ' ms' : '']; })),
        note('Network logs can hold passwords and sign-in cookies. Take care before sharing this file.')));
    },
    async diff(x, my) {
      const r = await x.readText(20 * 1048576), lines = r.text.split(/\r?\n/);
      if (!x.alive(my)) return;
      let add = 0, del = 0, files = 0;
      const pre = h('pre', { class: 'uv-pre wrap' }), frag = document.createDocumentFragment();
      for (const l of lines.slice(0, 50000)) {
        let c = '';
        if (/^(diff |index |\+\+\+ |--- )/.test(l)) { c = 'fhead'; if (/^diff /.test(l) || (/^\+\+\+ /.test(l) && !lines.some((z) => /^diff /.test(z)))) files++; }
        else if (/^@@/.test(l)) c = 'hunk'; else if (/^\+/.test(l)) { c = 'add'; add++; } else if (/^-/.test(l)) { c = 'del'; del++; }
        frag.appendChild(h('span', { class: c }, l || ' '));
      }
      pre.appendChild(frag);
      x.box.appendChild(x.card(bar(h('span', null, (files ? files + ' file' + (files === 1 ? '' : 's') + ' · ' : '') + add.toLocaleString() + ' lines added · ' + del.toLocaleString() + ' removed'), grow(), btn('Copy', () => x.K.copy(r.text))), pre));
    },
    async rarlist(x, my) {
      const r = P.rarList(await bytes(x.file));
      if (!x.alive(my)) return;
      if (r.encrypted) throw new Error('This RAR archive is locked with a password, so even its file list is hidden.');
      const files = r.files.filter((f) => !f.dir), total = files.reduce((a, f) => a + f.size, 0);
      x.box.appendChild(x.card(bar(h('span', null, 'RAR ' + r.version + ' · ' + files.length.toLocaleString() + ' files · ' + PW.formatBytes(total) + ' unpacked')),
        table(['Name', 'Size', 'Packed', 'Changed'], r.files.slice(0, 10000).map((f) => [f.name + (f.dir ? '/' : ''), f.dir ? '' : PW.formatBytes(f.size), f.dir ? '' : PW.formatBytes(f.packed), f.date ? fmtDate(f.date) : ''])),
        note('PocketNimbus can list what is inside a RAR archive but cannot unpack it. 7-Zip, The Unarchiver or WinRAR can.')));
    },
    /* ===== 3D ===== */
    async model(x, my) {
      const u8 = await bytes(x.file), ext = x.K.extOf(x.file.name || ''), dec = () => new TextDecoder().decode(u8);
      let m;
      if (latin1(u8, 0, 4) === 'glTF' || ext === 'gltf') m = P.gltfParse(u8);
      else if (/^ply\r?\n/.test(latin1(u8, 0, 5))) m = P.plyParse(u8);
      else if (ext === 'obj') m = P.objParse(dec());
      else if (ext === 'off') m = P.offParse(dec());
      else if (ext === '3mf') { const Z = await zipOf(x.K, x.file); const mp = Z.list.find((e) => /\.model$/i.test(e.name)); if (!mp) throw new Error('This 3MF file has no model inside.'); m = P.threeMfParse(await Z.text(mp.name)); }
      else m = P.stlParse(u8);
      const scene = P.toScene(m);
      await PW.loadScript('tools/_cad.js');
      if (!x.alive(my)) return;
      const cv = h('canvas', { class: 'uv-canvas', 'aria-label': '3D view of the model' });
      const { min, max } = scene.bounds, dims = [0, 1, 2].map((k) => max[k] - min[k]), fmt = (v) => (Math.abs(v) >= 100 ? v.toFixed(1) : +v.toPrecision(4)).toString();
      const info = h('span', null, scene.stats.triangles.toLocaleString() + (scene.stats.triangles === 1 ? ' triangle · ' : ' triangles · ') + dims.map(fmt).join(' × ') + ' (in the file\'s units)');
      let v = null;
      const views = ['iso', 'top', 'front', 'right'].map((n) => btn({ iso: 'Corner', top: 'Top', front: 'Front', right: 'Side' }[n], () => v && v.view(n)));
      const shot = btn('Save picture', () => cv.toBlob((b) => b && PW.download(b, baseName(x.file) + '.png'), 'image/png'));
      const foot = note(m.note + '. Drag to turn, use the wheel or pinch to zoom' + (scene.groups.length > 1 ? ', each part has its own colour' : '') + '.');
      x.box.appendChild(x.card(bar(info, grow(), ...views, btn('+', () => v && v.zoom(1 / 1.25)), btn('−', () => v && v.zoom(1.25)), shot), cv, foot));
      await new Promise((res) => requestAnimationFrame(res));
      const dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.max(320, cv.clientWidth || 800), H = Math.round(Math.min(620, Math.max(320, window.innerHeight * 0.6)));
      cv.width = W * dpr; cv.height = H * dpr; cv.style.height = H + 'px';
      const gl = PW.cad.viewer3d(cv, { bg: 'dark' });
      if (gl.ok) { v = gl; v.set(scene, new Set()); v.view('iso'); }
      else { const fresh = h('canvas', { class: 'uv-canvas', 'aria-label': '3D view of the model' }); fresh.width = cv.width; fresh.height = cv.height; fresh.style.height = cv.style.height; cv.replaceWith(fresh); v = P.softViewer(fresh, scene); v.view('iso'); foot.textContent += ' This browser has WebGL turned off, so a simpler drawing is used' + (v.step > 1 ? ' and only every ' + v.step + 'th triangle is drawn' : '') + '.'; x.box.__uvCanvas = fresh; }
      if (!x.box.__uvCanvas) x.box.__uvCanvas = cv;
    },
  };

  /* ---------- email view ---------- */
  function mailView(x, m) {
    const atts = m.attachments || [];
    let html = m.html || '';
    const used = new Set();
    if (html) {
      html = html.replace(/<meta[^>]+http-equiv[^>]*>/gi, '').replace(/<base[^>]*>/gi, '').replace(/(["'(])cid:([^"')\s>]+)/gi, (all, q, id) => { const a = atts.find((z) => z.cid && z.cid.replace(/^<|>$/g, '') === id); if (!a) return all; used.add(a); return q + dataUri(a.data, a.mime || imgMime(a.data) || 'image/png'); });
    }
    const date = m.date instanceof Date ? fmtDate(m.date) : m.date || '';
    const head = h('div', { class: 'uv-mail-head' }, h('div', { class: 's' }, m.subject || '(no subject)'),
      [['From', m.from], ['To', m.to], ['Cc', m.cc], ['Date', date]].filter((r) => r[1]).map(([k, v]) => h('div', { class: 'r' }, h('b', null, k + ': '), v)));
    const views = [], parts = {};
    if (html) { parts.f = frame(x, html, 'body{font:15px/1.5 system-ui,sans-serif;margin:12px;word-wrap:break-word}img{max-width:100%;height:auto}', 'Email body'); views.push(['f', 'Formatted']); }
    if (m.text || !html) { const pre = h('pre', { class: 'uv-pre wrap', style: 'padding-left:12px' }); pre.textContent = m.text || '(This email has no text.)'; parts.t = pre; views.push(['t', 'Plain text']); }
    if (m.headers) { const pre = h('pre', { class: 'uv-pre wrap', style: 'padding-left:12px' }); pre.textContent = m.headers; parts.hd = pre; views.push(['hd', 'All headers']); }
    const body = h('div');
    const showPart = (k) => PW.clear(body).appendChild(parts[k]);
    showPart(views[0][0]);
    const list = atts.filter((a) => !used.has(a));
    return x.card(head, views.length > 1 ? bar(x.seg(views, views[0][0], showPart)) : null, body,
      list.length ? h('div', { class: 'uv-atts' }, h('b', null, list.length + ' attachment' + (list.length === 1 ? '' : 's') + ':'), list.map((a) => h('span', { class: 'a' }, a.name + ' · ' + PW.formatBytes(a.data.length),
        a.data.length ? btn('View', () => x.open(new File([a.data], a.name, { type: a.mime || '' }))) : h('span', { class: 'uv-kind' }, '(an attached email, which cannot be opened on its own yet)'),
        a.data.length ? btn('Save', () => PW.download(new Blob([a.data], { type: a.mime || 'application/octet-stream' }), a.name)) : null))) : null,
      html ? note('Pictures and anything else the email would load from the internet are blocked, so the sender cannot tell that you opened it.') : null);
  }

  /* ---------- ODF (ODT, ODP, ODG) ---------- */
  async function odf(x, my, slides) {
    const Z = await zipOf(x.K, x.file);
    const cx = await Z.text('content.xml'); if (!cx) throw new Error('This OpenDocument file has no content.xml inside.');
    const doc = parseXml(cx), st = {};
    const addStyles = (d) => { for (const s of byLocal(d.documentElement, 'style')) { const tp = kidsOf(s).find((c) => local(c) === 'text-properties'); st[attr(s, 'name')] = { parent: attr(s, 'parent-style-name'), b: tp && /bold|[6-9]00/.test(attr(tp, 'font-weight') || ''), i: tp && /italic|oblique/.test(attr(tp, 'font-style') || ''), u: tp && (attr(tp, 'text-underline-style') || 'none') !== 'none' }; } };
    addStyles(doc); const sx = await Z.text('styles.xml'); if (sx) try { addStyles(parseXml(sx)); } catch (e) { /* keep going */ }
    const fmt = (name) => { const o = { b: false, i: false, u: false }; for (let n = name, g = 0; n && st[n] && g < 8; n = st[n].parent, g++) { o.b = o.b || st[n].b; o.i = o.i || st[n].i; o.u = o.u || st[n].u; } return o; };
    const notes = [], imgs = [];
    const wrap = (html, f) => { if (f.u) html = '<u>' + html + '</u>'; if (f.i) html = '<i>' + html + '</i>'; if (f.b) html = '<b>' + html + '</b>'; return html; };
    const conv = (n) => {
      if (n.nodeType === 3) return esc(n.nodeValue); if (n.nodeType !== 1) return '';
      const ln = local(n), inner = () => Array.from(n.childNodes).map(conv).join('');
      switch (ln) {
        case 'h': { const l = Math.min(6, +(attr(n, 'outline-level') || 1)); return '<h' + l + '>' + inner() + '</h' + l + '>'; }
        case 'p': return '<p>' + wrap(inner() || '&nbsp;', fmt(attr(n, 'style-name'))) + '</p>';
        case 'span': return wrap(inner(), fmt(attr(n, 'style-name')));
        case 'a': return '<a href="' + esc(attr(n, 'href') || '') + '">' + inner() + '</a>';
        case 's': return '&nbsp;'.repeat(Math.min(200, +(attr(n, 'c') || 1)));
        case 'tab': return '&emsp;'; case 'line-break': return '<br>';
        case 'list': return '<ul>' + inner() + '</ul>'; case 'list-item': case 'list-header': return '<li>' + inner() + '</li>';
        case 'table': return '<table>' + inner() + '</table>'; case 'table-row': return '<tr>' + inner() + '</tr>';
        case 'table-cell': { const cs = +(attr(n, 'number-columns-spanned') || 1); return '<td' + (cs > 1 ? ' colspan="' + cs + '"' : '') + '>' + inner() + '</td>'; }
        case 'covered-table-cell': case 'table-column': case 'annotation': case 'bookmark': case 'bookmark-start': case 'bookmark-end': case 'soft-page-break': case 'sequence-decls': case 'variable-decls': case 'forms': case 'notes': return '';
        case 'note': { const cit = byLocal(n, 'note-citation')[0], b2 = byLocal(n, 'note-body')[0]; notes.push(b2 ? Array.from(b2.childNodes).map(conv).join('') : ''); return '<sup>[' + (textOf(cit) || notes.length) + ']</sup>'; }
        case 'image': { const href = attr(n, 'href'); if (!href || /^https?:/i.test(href)) return ''; const id = 'odfimg' + imgs.length; imgs.push([id, href]); return '<img data-k="' + id + '" alt="">'; }
        default: return inner();
      }
    };
    const body = byLocal(doc.documentElement, 'body')[0];
    let html = '', count = 0;
    const isDraw = !!byLocal(body, 'drawing').length;
    if (slides) {
      const pages = byLocal(body, 'page');
      count = pages.length;
      html = pages.map((pg, k) => '<div class="slide"><h6>' + (isDraw ? 'Page ' : 'Slide ') + (k + 1) + (attr(pg, 'name') && !/^(page|slide)\s*\d+$/i.test(attr(pg, 'name')) ? ' · ' + esc(attr(pg, 'name')) : '') + '</h6>' + kidsOf(pg).filter((c) => local(c) !== 'notes').map(conv).join('') + '</div>').join('');
    } else html = kidsOf(body).map(conv).join('');
    if (notes.length) html += '<div class="notes">' + notes.map((t, k) => '<div>[' + (k + 1) + '] ' + t + '</div>').join('') + '</div>';
    for (const [id, href] of imgs) { const u = await Z.read(resolvePath('', href)); html = html.replace('data-k="' + id + '"', u ? 'src="' + dataUri(u, imgMime(u) || mimeOf(href)) + '"' : ''); }
    if (!x.alive(my)) return;
    x.box.appendChild(x.card(bar(h('span', null, slides ? count + (isDraw ? (count === 1 ? ' page' : ' pages') : (count === 1 ? ' slide' : ' slides')) : 'OpenDocument text'), grow(), btn('Copy text', () => { const d2 = new DOMParser().parseFromString(html, 'text/html'); x.K.copy(d2.body.innerText || d2.body.textContent); })),
      frame(x, html, DOC_CSS), note(slides ? 'The text and pictures of each slide are shown in order. Layout, shapes and animations are left out.' : 'Text, headings, lists, tables, pictures and footnotes are shown. Page layout and fonts are left out.')));
  }

  /* ---------- map drawing ---------- */
  function drawGeo(cv, g) {
    const ctx = cv.getContext('2d'), W = cv.__w || cv.width, H = cv.__h || cv.height, pad = 28;
    const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + Math.max(-85, Math.min(85, lat)) * Math.PI / 360));
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const take = (lon, lat) => { x0 = Math.min(x0, lon); x1 = Math.max(x1, lon); const y = merc(lat); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
    g.lines.forEach((l) => l.pts.forEach((p) => take(p[0], p[1]))); g.points.forEach((p) => take(p.lon, p.lat));
    const spanX = Math.max(1e-6, (x1 - x0) * Math.PI / 180), spanY = Math.max(1e-6, y1 - y0);
    const sc = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanY), ox = (W - spanX * sc) / 2, oy = (H - spanY * sc) / 2;
    const X = (lon) => ox + (lon - x0) * Math.PI / 180 * sc, Y = (lat) => H - oy - (merc(lat) - y0) * sc;
    const dark = matchMedia && matchMedia('(prefers-color-scheme: dark)').matches && getComputedStyle(cv).backgroundColor.match(/\d+/g).slice(0, 3).reduce((a, b) => a + +b, 0) < 200;
    ctx.clearRect(0, 0, W, H);
    // grid
    const lonSpan = x1 - x0 || 0.01, step = [0.0001, 0.0002, 0.0005, 0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 30, 45].find((s) => lonSpan / s < 8) || 60;
    ctx.strokeStyle = dark ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.08)'; ctx.fillStyle = dark ? 'rgba(255,255,255,.45)' : 'rgba(0,0,0,.45)'; ctx.font = '11px system-ui,sans-serif'; ctx.lineWidth = 1;
    const dp = Math.max(0, -Math.floor(Math.log10(step)));
    for (let lo = Math.ceil(x0 / step) * step; lo <= x1 + 1e-12; lo += step) { const px = X(lo); ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, H); ctx.stroke(); ctx.fillText(lo.toFixed(dp) + '°', px + 3, H - 6); }
    const latA = Math.atan(Math.sinh(y0)) * 180 / Math.PI, latB = Math.atan(Math.sinh(y1)) * 180 / Math.PI;
    for (let la = Math.ceil(latA / step) * step; la <= latB + 1e-12; la += step) { const py = Y(la); ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(W, py); ctx.stroke(); ctx.fillText(la.toFixed(dp) + '°', 4, py - 3); }
    const COLS = ['#2563eb', '#ea580c', '#16a34a', '#db2777', '#7c3aed', '#0891b2'];
    g.lines.forEach((l, k) => {
      ctx.beginPath(); l.pts.forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1]))));
      if (l.area) { ctx.closePath(); ctx.fillStyle = COLS[k % COLS.length] + '33'; ctx.fill(); }
      ctx.strokeStyle = COLS[k % COLS.length]; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
      if (!l.area && l.pts.length > 1) { const a = l.pts[0], b = l.pts[l.pts.length - 1]; ctx.fillStyle = '#16a34a'; ctx.beginPath(); ctx.arc(X(a[0]), Y(a[1]), 5, 0, 7); ctx.fill(); ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(X(b[0]), Y(b[1]), 5, 0, 7); ctx.fill(); }
    });
    ctx.font = '12px system-ui,sans-serif';
    g.points.slice(0, 3000).forEach((p, k) => { ctx.fillStyle = '#c2410c'; ctx.beginPath(); ctx.arc(X(p.lon), Y(p.lat), 4.5, 0, 7); ctx.fill(); if (p.name && k < 300) { ctx.fillStyle = dark ? '#eee' : '#222'; ctx.fillText(p.name.slice(0, 40), X(p.lon) + 7, Y(p.lat) - 6); } });
    // scale bar
    const midLat = (latA + latB) / 2, mPerPx = (6371008.8 * Math.cos(midLat * Math.PI / 180) * Math.PI / 180) / (sc * Math.PI / 180) ;
    const target = mPerPx * 120, nice = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000, 1e6, 2e6, 5e6].find((n) => n >= target * 0.5) || 1e7, len = nice / mPerPx;
    ctx.fillStyle = dark ? '#eee' : '#222'; ctx.fillRect(W - pad - len, 14, len, 3); ctx.fillText(nice >= 1000 ? nice / 1000 + ' km' : nice + ' m', W - pad - len, 32);
  }
  function drawProfile(cv, g) {
    const ctx = cv.getContext('2d'), W = cv.__w || cv.width, H = cv.__h || cv.height, pts = []; let d = 0;
    g.lines.forEach((l) => l.pts.forEach((p, i) => { if (i) d += hav2(l.pts[i - 1], p); if (p[2] != null) pts.push([d, p[2]]); }));
    if (pts.length < 2) return;
    const e0 = Math.min(...pts.map((p) => p[1])), e1 = Math.max(...pts.map((p) => p[1])), dMax = pts[pts.length - 1][0] || 1, span = Math.max(1, e1 - e0);
    ctx.clearRect(0, 0, W, H);
    ctx.beginPath(); ctx.moveTo(0, H);
    pts.forEach((p) => ctx.lineTo(p[0] / dMax * W, H - 14 - (p[1] - e0) / span * (H - 30)));
    ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = 'rgba(37,99,235,.18)'; ctx.fill(); ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(120,120,120,.9)'; ctx.font = '11px system-ui,sans-serif'; ctx.fillText('Height ' + Math.round(e0) + ' to ' + Math.round(e1) + ' m', 6, 13);
  }
  const hav2 = (a, b) => { const R = 6371008.8, r = Math.PI / 180, dLat = (b[1] - a[1]) * r, dLon = (b[0] - a[0]) * r; const q = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(q))); };

  PW.uvFormats = { VIEWS, classify, render, decode, RAW_EXT };
})(window.PW);
