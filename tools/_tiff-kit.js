/* TIFF kit: read every page of a TIFF (UTIF.js does the decoding, pako the Deflate parts) and write
 * multi-page TIFFs with our own small writer: no compression, LZW or Deflate, with the horizontal
 * predictor that makes photos and scans pack well; colour, colour with transparency, grey or
 * black and white; resolution in dots per inch. Shared by the TIFF tools and by PW.readImage,
 * so every image tool on the site can open a TIFF. Everything runs on this device. */
(function (PW) {
  'use strict';
  const K = PW.tiffKit = {};

  K.isTiffName = (f) => !!f && (/\.tiff?$/i.test(f.name || '') || /image\/tiff/i.test(f.type || ''));
  K.sniff = (b) => !!b && b.length > 4 && ((b[0] === 0x49 && b[1] === 0x49 && b[2] === 42 && b[3] === 0) || (b[0] === 0x4d && b[1] === 0x4d && b[2] === 0 && b[3] === 42));
  K.ACCEPT = '.tif,.tiff,image/tiff';

  let libP = null;
  K.lib = function () {
    if (!libP) libP = PW.loadScript('vendor/utif/pako.min.js').then(() => PW.loadScript('vendor/utif/UTIF.js')).then(() => {
      const U = (typeof self !== 'undefined' && self.UTIF) || window.UTIF;
      if (!U) throw new Error('The TIFF reader could not be loaded.');
      fixJpeg(U);
      return U;
    });
    return libP;
  };

  const COMP = { 1: 'None', 2: 'CCITT RLE', 3: 'CCITT Group 3 fax', 4: 'CCITT Group 4 fax', 5: 'LZW', 6: 'JPEG (old style)', 7: 'JPEG', 8: 'Deflate (ZIP)', 32773: 'PackBits', 32946: 'Deflate (ZIP)', 34712: 'JPEG 2000' };
  const PHOTO = { 0: 'Black and white', 1: 'Black and white', 2: 'Colour', 3: 'Colour with a palette', 4: 'Mask', 5: 'CMYK', 6: 'YCbCr colour', 8: 'Lab colour', 32844: 'LogL', 32845: 'LogLuv' };
  // UTIF's JPEG decoder treats every 3-colour JPEG without an Adobe marker as
  // YCbCr. libjpeg and browsers also look at the component ids: R, G, B means
  // the data is plain RGB. TIFF writers such as libtiff use that for RGB JPEG.
  function rgbIds(buf) {
    for (let i = 2; i + 9 < buf.length;) {
      if (buf[i] !== 0xFF) { i++; continue; }
      const m = buf[i + 1];
      if (m === 0xFF) { i++; continue; }
      if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
      if (m === 0xDA || m === 0xD9) return false;
      const len = (buf[i + 2] << 8) | buf[i + 3];
      if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) {
        return buf[i + 9] === 3 && buf[i + 10] === 82 && buf[i + 13] === 71 && buf[i + 16] === 66;
      }
      i += 2 + len;
    }
    return false;
  }
  function fixJpeg(U) {
    const J = U.JpegDecoder;
    if (!J || J._pnFixed) return;
    function W() { J.call(this); }
    W.prototype = Object.create(J.prototype);
    W.prototype.constructor = W;
    W.prototype.parse = function (buf) {
      J.prototype.parse.call(this, buf);
      if (rgbIds(buf)) this.B = 0; // colour transform off
    };
    W._pnFixed = true;
    U.JpegDecoder = W;
  }
  K._rgbIds = rgbIds;

  K.compressionName = (c) => COMP[c] || ('Type ' + c);
  const first = (v, d) => (v && v.length ? v[0] : d);

  function dpiOf(ifd) {
    const unit = first(ifd.t296, 2), x = first(ifd.t282, 0);
    if (!x) return 0;
    return unit === 3 ? Math.round(x * 2.54) : unit === 1 ? 0 : Math.round(x);
  }
  function infoOf(ifd) {
    const bits = ifd.t258 || [1], spp = first(ifd.t277, 1), ph = first(ifd.t262, 1);
    return {
      width: first(ifd.t256, 0), height: first(ifd.t257, 0),
      compression: first(ifd.t259, 1), compressionName: K.compressionName(first(ifd.t259, 1)),
      bits: bits[0] * spp, colour: (bits[0] === 1 && spp === 1 && ph <= 1) ? 'Black and white' : (ph <= 1 ? 'Grey' : PHOTO[ph] || 'Colour'),
      alpha: !!ifd.t338 || (ph === 2 && spp > 3), dpi: dpiOf(ifd),
    };
  }

  /** Bytes of a File, Blob, ArrayBuffer or Uint8Array. */
  K.bytes = async function (src) {
    if (ArrayBuffer.isView(src)) return new Uint8Array(src.buffer, src.byteOffset, src.byteLength);
    if (Object.prototype.toString.call(src) === '[object ArrayBuffer]') return new Uint8Array(src);
    return new Uint8Array(await (src.arrayBuffer ? src.arrayBuffer() : PW.readFileAs(src, 'buffer')));
  };

  /** Main pages only: skip thumbnails and reduced-size copies (NewSubfileType bit 0). */
  function mainIfds(ifds) {
    const out = ifds.filter((d) => d.t256 && d.t257 && !((first(d.t254, 0)) & 1));
    return out.length ? out : ifds.filter((d) => d.t256 && d.t257);
  }

  /** Page facts without decoding pictures: { count, pages: [info] }. */
  K.info = async function (src) {
    const U = await K.lib(), b = await K.bytes(src);
    if (!K.sniff(b)) throw new Error('This file is not a TIFF picture.');
    let ifds;
    try { ifds = U.decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); } catch (e) { throw new Error('This TIFF could not be read. It may be damaged.'); }
    const list = mainIfds(ifds);
    if (!list.length) throw new Error('This TIFF has no pages.');
    return { count: list.length, pages: list.map(infoOf) };
  };
  /** One page (0-based) as a canvas. */
  K.page = async function (src, index, o) {
    const r = await K.read(src, Object.assign({}, o || {}, { pages: [index], first: false }));
    if (!r.pages.length) throw new Error('Page ' + (index + 1) + ' could not be read.');
    return r.pages[0];
  };

  /** Count pages without decoding pictures. */
  K.count = async function (src) {
    const U = await K.lib(), b = await K.bytes(src);
    return mainIfds(U.decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))).length;
  };

  /**
   * read(src, { first, pages: [indexes], maxPixels, onProgress }) ->
   *   { count, pages: [{ index, canvas, width, height, info }] }
   * Pages larger than maxPixels (default 60 million) are scaled down to fit, and say so in info.scaled.
   */
  K.read = async function (src, o) {
    o = o || {};
    const U = await K.lib(), b = await K.bytes(src);
    if (!K.sniff(b)) throw new Error('This file is not a TIFF picture.');
    const buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
    let ifds;
    try { ifds = U.decode(buf); } catch (e) { throw new Error('This TIFF could not be read. It may be damaged.'); }
    const list = mainIfds(ifds);
    if (!list.length) throw new Error('This TIFF has no pages.');
    const want = o.first ? [0] : (o.pages || list.map((_, i) => i));
    const pages = [], max = o.maxPixels || 60e6;
    for (let n = 0; n < want.length; n++) {
      const i = want[n], ifd = list[i];
      if (!ifd) continue;
      const info = infoOf(ifd);
      try { U.decodeImage(buf, ifd, ifds); } catch (e) { throw new Error('Page ' + (i + 1) + ' uses ' + info.compressionName + ' compression, which could not be read.'); }
      const w = ifd.width, h = ifd.height;
      if (!w || !h || !ifd.data) throw new Error('Page ' + (i + 1) + ' could not be read.');
      const rgba = U.toRGBA8(ifd);
      let canvas = PW.createCanvas(w, h);
      PW.ctx2d(canvas).putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, w * h * 4), w, h), 0, 0);
      ifd.data = null; // free the raw page
      if (w * h > max) {
        const s = Math.sqrt(max / (w * h)), c2 = PW.createCanvas(Math.round(w * s), Math.round(h * s));
        PW.ctx2d(c2).drawImage(canvas, 0, 0, c2.width, c2.height); canvas = c2; info.scaled = true;
      }
      pages.push({ index: i, canvas, width: canvas.width, height: canvas.height, info });
      if (o.onProgress) o.onProgress((n + 1) / want.length);
      if (n % 2) await new Promise((r) => setTimeout(r, 0));
    }
    return { count: list.length, pages };
  };

  /* ------------------------------------------------------------------ *
   * Writing
   * ------------------------------------------------------------------ */

  /** TIFF LZW (MSB first, 9 to 12 bit codes, the same code-width timing as libtiff). */
  K.lzw = function (data) {
    let out = new Uint8Array(Math.max(1024, data.length + (data.length >> 1) + 64)), op = 0, acc = 0, nacc = 0;
    const grow = () => { const n = new Uint8Array(out.length * 2); n.set(out); out = n; };
    const put = (code, bits) => {
      acc = (acc << bits) | code; nacc += bits;
      while (nacc >= 8) { if (op >= out.length) grow(); out[op++] = (acc >>> (nacc - 8)) & 255; nacc -= 8; }
      acc &= (1 << nacc) - 1;
    };
    let dict = new Map(), next = 258, bits = 9, maxcode = 511, ent = -1;
    put(256, bits);
    for (let i = 0; i < data.length; i++) {
      const c = data[i];
      if (ent < 0) { ent = c; continue; }
      const key = ent * 256 + c, hit = dict.get(key);
      if (hit !== undefined) { ent = hit; continue; }
      put(ent, bits);
      ent = c;
      if (next === 4094) { put(256, bits); dict = new Map(); next = 258; bits = 9; maxcode = 511; }
      else { dict.set(key, next++); if (next > maxcode) { bits++; maxcode = (1 << bits) - 1; } }
    }
    if (ent >= 0) {
      put(ent, bits);
      if (next === 4094) { put(256, bits); next = 258; bits = 9; maxcode = 511; }
      else { next++; if (next > maxcode) { bits++; maxcode = (1 << bits) - 1; } }
    }
    put(257, bits);
    if (nacc > 0) { if (op >= out.length) grow(); out[op++] = (acc << (8 - nacc)) & 255; }
    return out.subarray(0, op);
  };

  /** Does this picture use transparency anywhere? */
  K.hasAlpha = function (d) { for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return true; return false; };
  /** Is this picture grey only (r = g = b everywhere)? */
  K.isGrey = function (d) { for (let i = 0; i < d.length; i += 4) if (d[i] !== d[i + 1] || d[i] !== d[i + 2]) return false; return true; };

  function imageDataOf(p) {
    if (p && p.data && p.width) return p;
    const c = p.canvas || p;
    return PW.ctx2d(c).getImageData(0, 0, c.width, c.height);
  }

  /** Pixel rows for one page in the chosen colour mode. Returns { rows: Uint8Array, rowBytes, spp, bps, photo, extra }. */
  function pack(img, mode, threshold, bg) {
    const w = img.width, h = img.height, d = img.data;
    const flat = (i, ch) => { const a = d[i + 3]; return a === 255 ? d[i + ch] : Math.round((d[i + ch] * a + bg * (255 - a)) / 255); };
    if (mode === 'bw') {
      const rowBytes = (w + 7) >> 3, rows = new Uint8Array(rowBytes * h), t = threshold == null ? 128 : threshold;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, l = 0.299 * flat(i, 0) + 0.587 * flat(i, 1) + 0.114 * flat(i, 2);
        if (l < t) rows[y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7); // 1 = black (WhiteIsZero)
      }
      return { rows, rowBytes, spp: 1, bps: 1, photo: 0 };
    }
    if (mode === 'gray') {
      const rows = new Uint8Array(w * h);
      for (let p = 0, i = 0; p < w * h; p++, i += 4) rows[p] = Math.round(0.299 * flat(i, 0) + 0.587 * flat(i, 1) + 0.114 * flat(i, 2));
      return { rows, rowBytes: w, spp: 1, bps: 8, photo: 1 };
    }
    if (mode === 'rgba') return { rows: new Uint8Array(d.buffer, d.byteOffset, w * h * 4).slice(), rowBytes: w * 4, spp: 4, bps: 8, photo: 2, extra: 2 };
    const rows = new Uint8Array(w * h * 3);
    for (let p = 0, i = 0, o = 0; p < w * h; p++, i += 4) { rows[o++] = flat(i, 0); rows[o++] = flat(i, 1); rows[o++] = flat(i, 2); }
    return { rows, rowBytes: w * 3, spp: 3, bps: 8, photo: 2 };
  }

  /**
   * encode(pages, o) -> Uint8Array (a little-endian TIFF, one IFD per page)
   *   pages: canvases, ImageData, or { canvas } objects
   *   o.compression: 'lzw' (default) | 'deflate' | 'none'
   *   o.color: 'auto' (default: keeps transparency and greys when the picture has them) | 'rgb' | 'rgba' | 'gray' | 'bw'
   *   o.dpi: number or array per page (default 300 for black and white, 150 otherwise; 0 leaves it out)
   *   o.threshold: 0..255 for black and white (default 128); o.background: grey level behind transparency (255)
   */
  K.encode = async function (pages, o) {
    o = o || {};
    const comp = o.compression || 'lzw', compCode = comp === 'none' ? 1 : comp === 'deflate' ? 8 : comp === 'jpeg' ? 7 : 5;
    let pako = null;
    if (compCode === 8) { await K.lib(); pako = (typeof self !== 'undefined' && self.pako) || window.pako; }
    const bg = o.background == null ? 255 : o.background;
    const chunks = [], ifdAt = [];
    let pos = 8;
    const add = (u8) => { chunks.push(u8); const at = pos; pos += u8.length; if (pos & 1) { chunks.push(new Uint8Array(1)); pos++; } return at; };
    const built = [];
    for (let n = 0; n < pages.length; n++) {
      if (compCode === 7) {
        // JPEG inside TIFF: the browser makes a baseline JPEG, which goes in as one strip
        let jb = o.jpegBytes && o.jpegBytes[n];
        if (!jb) {
          const cv = pages[n].canvas || pages[n];
          jb = new Uint8Array(await (await PW.encode(cv, 'jpeg', { quality: o.quality == null ? 0.8 : o.quality, background: '#ffffff' })).arrayBuffer());
        }
        const f = K.jpegFrame(jb);
        if (!f || f.progressive) throw new Error('This browser made a kind of JPEG that cannot go inside a TIFF.');
        const offs = [add(jb)], counts = [jb.length];
        const dpi = Array.isArray(o.dpi) ? o.dpi[n] : o.dpi;
        built.push({ w: f.width, h: f.height, jpeg: f, offs, counts, dpi: dpi == null ? 150 : dpi });
        if (o.onProgress) o.onProgress((n + 1) / pages.length * 0.95);
        continue;
      }
      const img = imageDataOf(pages[n]);
      let mode = o.color || 'auto';
      if (mode === 'auto') mode = K.hasAlpha(img.data) ? 'rgba' : K.isGrey(img.data) ? 'gray' : 'rgb';
      const pk = pack(img, mode, o.threshold, bg), w = img.width, h = img.height;
      const predictor = compCode !== 1 && pk.bps === 8;
      const rps = Math.max(1, Math.min(h, Math.floor(65536 / pk.rowBytes)));
      const offs = [], counts = [];
      for (let y = 0; y < h; y += rps) {
        const r = Math.min(rps, h - y);
        let strip = pk.rows.slice(y * pk.rowBytes, (y + r) * pk.rowBytes);
        if (predictor) for (let row = 0; row < r; row++) {
          const base = row * pk.rowBytes;
          for (let x = pk.rowBytes - 1; x >= pk.spp; x--) strip[base + x] = (strip[base + x] - strip[base + x - pk.spp]) & 255;
        }
        if (compCode === 5) strip = K.lzw(strip);
        else if (compCode === 8) strip = pako.deflate(strip, { level: o.level == null ? 9 : o.level });
        offs.push(add(strip)); counts.push(strip.length);
        await (y % (rps * 16) === 0 ? new Promise((res) => setTimeout(res, 0)) : null);
      }
      const dpi = Array.isArray(o.dpi) ? o.dpi[n] : o.dpi;
      built.push({ w, h, pk, offs, counts, predictor, dpi: dpi == null ? (mode === 'bw' ? 300 : 150) : dpi });
      if (o.onProgress) o.onProgress((n + 1) / pages.length * 0.95);
    }
    // IFDs come after all picture data, each followed by its own out-of-line values
    const software = 'PocketNimbus';
    for (const b of built) {
      const tags = [];
      const T = (tag, type, vals) => tags.push({ tag, type, vals: Array.isArray(vals) ? vals : [vals] });
      if (b.jpeg) {
        const nc = b.jpeg.comps;
        T(254, 4, 0); T(256, 4, b.w); T(257, 4, b.h);
        T(258, 3, new Array(nc).fill(8)); T(259, 3, 7); T(262, 3, nc === 3 ? 6 : 1);
        T(273, 4, b.offs); T(277, 3, nc); T(278, 4, b.h); T(279, 4, b.counts);
        if (b.dpi) { T(282, 5, [b.dpi, 1]); T(283, 5, [b.dpi, 1]); }
        T(284, 3, 1);
        if (b.dpi) T(296, 3, 2);
        T(305, 2, software);
        if (nc === 3) T(530, 3, [b.jpeg.hs, b.jpeg.vs]);
        ifdAt.push({ tags });
        continue;
      }
      T(254, 4, 0);
      T(256, 4, b.w); T(257, 4, b.h);
      T(258, 3, new Array(b.pk.spp).fill(b.pk.bps));
      T(259, 3, compCode); T(262, 3, b.pk.photo);
      T(273, 4, b.offs); T(277, 3, b.pk.spp); T(278, 4, Math.max(1, Math.min(b.h, Math.floor(65536 / b.pk.rowBytes)))); T(279, 4, b.counts);
      if (b.dpi) { T(282, 5, [b.dpi, 1]); T(283, 5, [b.dpi, 1]); }
      T(284, 3, 1);
      if (b.dpi) T(296, 3, 2);
      T(305, 2, software);
      if (b.predictor) T(317, 3, 2);
      if (b.pk.extra) T(338, 3, b.pk.extra);
      ifdAt.push({ tags });
    }
    // lay out IFDs
    const size = (t) => { if (t.type === 2) return t.vals[0].length + 1; const per = t.type === 3 ? 2 : t.type === 5 ? 8 : 4; return per * (t.type === 5 ? t.vals.length / 2 : t.vals.length); };
    const ifdStarts = [];
    let cur = pos;
    for (const ifd of ifdAt) {
      ifdStarts.push(cur);
      let extra = cur + 2 + ifd.tags.length * 12 + 4;
      for (const t of ifd.tags) { const s = size(t); if (s > 4) { t.at = extra; extra += s + (s & 1); } }
      ifd.end = extra; cur = extra;
    }
    const out = new Uint8Array(cur), dv = new DataView(out.buffer);
    out[0] = 0x49; out[1] = 0x49; dv.setUint16(2, 42, true); dv.setUint32(4, ifdStarts[0], true);
    let p = 8; for (const c of chunks) { out.set(c, p); p += c.length; }
    ifdAt.forEach((ifd, k) => {
      let q = ifdStarts[k];
      dv.setUint16(q, ifd.tags.length, true); q += 2;
      for (const t of ifd.tags) {
        const s = size(t), count = t.type === 2 ? s : t.type === 5 ? t.vals.length / 2 : t.vals.length;
        dv.setUint16(q, t.tag, true); dv.setUint16(q + 2, t.type, true); dv.setUint32(q + 4, count, true);
        const at = s > 4 ? t.at : q + 8;
        if (s > 4) dv.setUint32(q + 8, at, true);
        if (t.type === 2) { for (let i = 0; i < t.vals[0].length; i++) out[at + i] = t.vals[0].charCodeAt(i) & 127; out[at + t.vals[0].length] = 0; }
        else t.vals.forEach((v, i) => { if (t.type === 3) dv.setUint16(at + i * 2, v, true); else dv.setUint32(at + i * 4, v, true); });
        q += 12;
      }
      dv.setUint32(q, k + 1 < ifdAt.length ? ifdStarts[k + 1] : 0, true);
    });
    if (o.onProgress) o.onProgress(1);
    return out;
  };

  /* ------------------------------------------------------------------ *
   * Lossless page copying
   * ------------------------------------------------------------------ *
   * K.parse(bytes) reads a classic TIFF's page directories with their tags exactly as stored.
   * K.assemble(parts, o) builds a new TIFF from pages of one or more TIFFs (copied byte for byte,
   * so nothing is re-compressed) mixed with new pictures (encoded like K.encode).
   *   parts: [{ tif: K.parse(...) result, index } | { canvas, dpi, color }]
   */
  const TSIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };
  const ELEM = { 5: 4, 10: 4 }; // rationals swap as two 4-byte halves
  const DROP = new Set([330, 34665, 34853, 40965, 50740, 513, 514]); // pointers we cannot carry over
  K.parse = function (bytes) {
    if (!K.sniff(bytes)) throw new Error('This file is not a TIFF picture.');
    const le = bytes[0] === 0x49, dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const u16 = (o) => dv.getUint16(o, le), u32 = (o) => dv.getUint32(o, le);
    const ifds = [], seen = new Set();
    let off = u32(4);
    while (off && off + 2 <= bytes.length && !seen.has(off) && ifds.length < 10000) {
      seen.add(off);
      const n = u16(off), entries = new Map();
      for (let i = 0; i < n; i++) {
        const q = off + 2 + i * 12;
        if (q + 12 > bytes.length) break;
        const tag = u16(q), type = u16(q + 2), count = u32(q + 4), sz = TSIZE[type];
        if (!sz) continue;
        const len = sz * count, at = len > 4 ? u32(q + 8) : q + 8;
        if (at + len > bytes.length) continue;
        entries.set(tag, { tag, type, count, raw: bytes.subarray(at, at + len) });
      }
      ifds.push({ entries, at: off });
      off = off + 2 + n * 12 + 4 <= bytes.length ? u32(off + 2 + n * 12) : 0;
    }
    const num = (e, i) => (!e ? 0 : e.type === 3 ? new DataView(e.raw.buffer, e.raw.byteOffset).getUint16(i * 2, le) : new DataView(e.raw.buffer, e.raw.byteOffset).getUint32(i * 4, le));
    const nums = (e) => (e ? Array.from({ length: e.count }, (_, i) => num(e, i)) : []);
    const full = (d) => d.entries.has(256) && d.entries.has(257);
    const pages = ifds.filter((d) => full(d) && !(num(d.entries.get(254), 0) & 1));
    return { bytes, le, ifds, pages: pages.length ? pages : ifds.filter(full), nums, num };
  };
  function swapped(e) {
    const sz = ELEM[e.type] || TSIZE[e.type];
    if (sz === 1) return e.raw.slice();
    const out = new Uint8Array(e.raw.length);
    for (let i = 0; i < out.length; i += sz) for (let k = 0; k < sz; k++) out[i + k] = e.raw[i + sz - 1 - k];
    return out;
  }
  /** Can this page be copied as is into a little-endian file? */
  K.canCopy = function (tif, index) {
    const d = tif.pages[index];
    if (!d) return false;
    const E = d.entries;
    if (!(E.has(273) && E.has(279)) && !(E.has(324) && E.has(325))) return false;
    if (first(tif.nums(E.get(259)), 1) === 6) return false; // old-style JPEG needs pointers we drop
    if (!tif.le && tif.nums(E.get(258)).some((b) => b > 8)) return false;
    return true;
  };
  K.assemble = async function (parts, o) {
    o = o || {};
    const pieces = [];
    // new pictures become little TIFFs first, then everything is copied the same way
    for (let n = 0; n < parts.length; n++) {
      const p = parts[n];
      if (p.tif && K.canCopy(p.tif, p.index)) pieces.push({ tif: p.tif, d: p.tif.pages[p.index] });
      else {
        let canvas = p.canvas, dpi = p.dpi;
        if (!canvas) {
          const r = await K.read(p.tif.bytes, { pages: [p.index] });
          canvas = r.pages[0].canvas; dpi = r.pages[0].info.dpi || undefined;
        }
        const t = K.parse(await K.encode([canvas], { compression: p.compression || o.compression || 'lzw', color: p.color || o.color || 'auto', dpi }));
        pieces.push({ tif: t, d: t.pages[0] });
      }
      if (o.onProgress) o.onProgress((n + 1) / parts.length * 0.8);
    }
    const chunks = [];
    let pos = 8;
    const put = (u8) => { const at = pos; chunks.push(u8); pos += u8.length; if (pos & 1) { chunks.push(new Uint8Array(1)); pos++; } return at; };
    const built = [];
    for (const pc of pieces) {
      const { tif, d } = pc, E = d.entries, tiled = !E.has(273) && E.has(324);
      const offTag = tiled ? 324 : 273, cntTag = tiled ? 325 : 279;
      const offs = tif.nums(E.get(offTag)), cnts = tif.nums(E.get(cntTag)), newOffs = [];
      for (let i = 0; i < offs.length; i++) newOffs.push(put(tif.bytes.slice(offs[i], offs[i] + cnts[i])));
      const tags = [];
      for (const e of E.values()) {
        if (DROP.has(e.tag) || e.tag === offTag) continue;
        if (e.tag === 305 && o.software !== false) continue;
        tags.push({ tag: e.tag, type: e.type, count: e.count, raw: tif.le ? e.raw.slice() : swapped(e) });
      }
      const ob = new Uint8Array(newOffs.length * 4), odv = new DataView(ob.buffer);
      newOffs.forEach((v, i) => odv.setUint32(i * 4, v, true));
      tags.push({ tag: offTag, type: 4, count: newOffs.length, raw: ob });
      if (o.software !== false) { const sw = 'PocketNimbus\0'; tags.push({ tag: 305, type: 2, count: sw.length, raw: Uint8Array.from(sw, (c) => c.charCodeAt(0)) }); }
      const sub = tags.find((t) => t.tag === 254);
      if (sub) sub.raw = new Uint8Array(sub.raw.length); // every copied page is a full page
      tags.sort((a, b) => a.tag - b.tag);
      built.push(tags);
    }
    const starts = [];
    let cur = pos;
    for (const tags of built) {
      starts.push(cur);
      let extra = cur + 2 + tags.length * 12 + 4;
      for (const t of tags) if (t.raw.length > 4) { t.at = extra; extra += t.raw.length + (t.raw.length & 1); }
      cur = extra;
    }
    const out = new Uint8Array(cur), dv = new DataView(out.buffer);
    out[0] = 0x49; out[1] = 0x49; dv.setUint16(2, 42, true); dv.setUint32(4, built.length ? starts[0] : 0, true);
    let p = 8; for (const c of chunks) { out.set(c, p); p += c.length; }
    built.forEach((tags, k) => {
      let q = starts[k];
      dv.setUint16(q, tags.length, true); q += 2;
      for (const t of tags) {
        dv.setUint16(q, t.tag, true); dv.setUint16(q + 2, t.type, true); dv.setUint32(q + 4, t.count, true);
        if (t.raw.length > 4) { dv.setUint32(q + 8, t.at, true); out.set(t.raw, t.at); }
        else out.set(t.raw, q + 8);
        q += 12;
      }
      dv.setUint32(q, k + 1 < built.length ? starts[k + 1] : 0, true);
    });
    if (o.onProgress) o.onProgress(1);
    return out;
  };
  /** Size and colour layout of a JPEG: { width, height, comps, hs, vs, progressive } or null. */
  K.jpegFrame = function (b) {
    if (!(b[0] === 0xFF && b[1] === 0xD8)) return null;
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xFF) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xFF) { i++; continue; }
      if (m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
      const len = (b[i + 2] << 8) | b[i + 3];
      if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) {
        const comps = b[i + 9], y = b[i + 11];
        return { height: (b[i + 5] << 8) | b[i + 6], width: (b[i + 7] << 8) | b[i + 8], comps, hs: comps === 3 ? y >> 4 : 1, vs: comps === 3 ? y & 15 : 1, progressive: m === 0xC2 || m === 0xC6 || m === 0xCA || m === 0xCE };
      }
      if (m === 0xDA) return null;
      i += 2 + len;
    }
    return null;
  };

  K.blob = (bytes) => new Blob([bytes], { type: 'image/tiff' });
  K.fileName = (base, suffix) => (base || 'image') + (suffix || '') + '.tif';
})(window.PW);
