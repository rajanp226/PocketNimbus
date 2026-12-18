/* DICOM reader for the DICOM Viewer (and the Universal Viewer). Our own code, no library.
 *   PW.dicom.ready()            -> loads the data dictionary (tools/_dicom-dict.js)
 *   PW.dicom.parse(bytes)       -> { elements, get(tag), str(tag), num(tag), ts, tsName, image, ... }
 *   PW.dicom.frame(ds, i)       -> Promise of { data: typed array of stored values, w, h, spp, rgb? }
 *   PW.dicom.render(ds, frame, { center, width, invert }) -> ImageData
 *   PW.dicom.tagRows(ds)        -> flat rows for the tags table (sequences indented)
 *   PW.dicom.sampleSeries()     -> synthetic CT slices as real DICOM files (for the sample button and tests)
 * Reads implicit and explicit VR, little and big endian, deflated files, RLE, JPEG baseline (8-bit) and
 * JPEG lossless. JPEG-LS and JPEG 2000 pixel data are not decoded (their tags still show). */
(function (PW) {
  'use strict';
  if (PW.dicom) return;

  /* ------------------------------------------------------------------ *
   * Dictionary
   * ------------------------------------------------------------------ */
  let dict = null, repeat = [], uidNames = null, dictP = null;
  function ready() {
    if (!dictP) dictP = PW.loadScript('tools/_dicom-dict.js').then(() => {
      const D = PW.dicomDictData;
      dict = new Map();
      for (const ln of D.tags.split('\n')) { const p = ln.split('|'); dict.set(parseInt(p[0], 16), { vr: p[1], vm: p[2], name: p[3], retired: p[4] === 'R' }); }
      repeat = D.repeat.split('\n').map((ln) => { const p = ln.split('|'); return { re: new RegExp('^' + p[0].replace(/x/g, '[0-9A-F]') + '$'), vr: p[1], vm: p[2], name: p[3] }; });
      uidNames = new Map(D.uids.split('\n').map((ln) => { const i = ln.indexOf('|'); return [ln.slice(0, i), ln.slice(i + 1)]; }));
      return true;
    });
    return dictP;
  }
  const hex8 = (t) => (t >>> 0).toString(16).toUpperCase().padStart(8, '0');
  function info(tag) {
    if (dict && dict.has(tag)) return dict.get(tag);
    const g = tag >>> 16, e = tag & 0xffff;
    if (e === 0) return { vr: 'UL', name: 'Group Length' };
    if (g & 1) return { vr: 'UN', name: e >= 0x10 && e <= 0xff ? 'Private Creator' : 'Private tag', private: true, creator: e >= 0x10 && e <= 0xff };
    const h = hex8(tag);
    for (const r of repeat) if (r.re.test(h)) return r;
    return { vr: 'UN', name: 'Unknown tag' };
  }
  const uidName = (u) => (uidNames && uidNames.get(String(u || '').replace(/\0/g, '').trim())) || '';

  /* ------------------------------------------------------------------ *
   * Parsing
   * ------------------------------------------------------------------ */
  const LONG = new Set(['OB', 'OD', 'OF', 'OL', 'OV', 'OW', 'SQ', 'SV', 'UC', 'UN', 'UR', 'UT', 'UV']);
  const STRING = new Set(['AE', 'AS', 'CS', 'DA', 'DS', 'DT', 'IS', 'LO', 'LT', 'PN', 'SH', 'ST', 'TM', 'UC', 'UI', 'UR', 'UT']);
  const TS = {
    '1.2.840.10008.1.2': 'Implicit VR little endian', '1.2.840.10008.1.2.1': 'Explicit VR little endian', '1.2.840.10008.1.2.1.99': 'Deflated explicit VR little endian',
    '1.2.840.10008.1.2.2': 'Explicit VR big endian', '1.2.840.10008.1.2.5': 'RLE lossless', '1.2.840.10008.1.2.4.50': 'JPEG baseline (8-bit)',
    '1.2.840.10008.1.2.4.51': 'JPEG extended (12-bit)', '1.2.840.10008.1.2.4.57': 'JPEG lossless', '1.2.840.10008.1.2.4.70': 'JPEG lossless, first-order prediction',
    '1.2.840.10008.1.2.4.80': 'JPEG-LS lossless', '1.2.840.10008.1.2.4.81': 'JPEG-LS near-lossless', '1.2.840.10008.1.2.4.90': 'JPEG 2000 lossless',
    '1.2.840.10008.1.2.4.91': 'JPEG 2000', '1.2.840.10008.1.2.4.201': 'HTJ2K lossless', '1.2.840.10008.1.2.4.202': 'HTJ2K lossless RPCL', '1.2.840.10008.1.2.4.203': 'HTJ2K',
    '1.2.840.10008.1.2.4.100': 'MPEG-2 video', '1.2.840.10008.1.2.4.102': 'MPEG-4 AVC/H.264 video', '1.2.840.10008.1.2.4.103': 'MPEG-4 AVC/H.264 BD video',
    '1.2.840.10008.1.2.4.107': 'HEVC/H.265 video',
  };

  class Reader {
    constructor(u8, little) { this.u8 = u8; this.dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); this.p = 0; this.le = little; }
    u16() { const v = this.dv.getUint16(this.p, this.le); this.p += 2; return v; }
    u32() { const v = this.dv.getUint32(this.p, this.le); this.p += 4; return v; }
    get left() { return this.u8.length - this.p; }
  }
  const latin1 = new TextDecoder('latin1'), utf8 = new TextDecoder('utf-8');
  function decoderFor(charset) {
    const c = String(charset || '').toUpperCase();
    if (/ISO_IR 192|UTF-?8/.test(c)) return utf8;
    const map = { 'ISO_IR 100': 'iso-8859-1', 'ISO_IR 101': 'iso-8859-2', 'ISO_IR 109': 'iso-8859-3', 'ISO_IR 110': 'iso-8859-4', 'ISO_IR 144': 'iso-8859-5', 'ISO_IR 127': 'iso-8859-6',
      'ISO_IR 126': 'iso-8859-7', 'ISO_IR 138': 'iso-8859-8', 'ISO_IR 148': 'iso-8859-9', 'ISO_IR 13': 'shift_jis', 'ISO_IR 166': 'windows-874', 'GB18030': 'gb18030', GBK: 'gbk', 'ISO 2022 IR 149': 'euc-kr' };
    const k = Object.keys(map).find((k2) => c.includes(k2));
    try { return k ? new TextDecoder(map[k]) : latin1; } catch (e) { return latin1; }
  }

  /** Read one dataset (or a sequence item) from r until end (or an item delimiter). */
  function readSet(r, ctx, end, depth, onlyGroup) {
    const list = [];
    while (r.p + 8 <= end) {
      const start = r.p;
      if (onlyGroup != null && (r.u8[r.p] | (r.u8[r.p + 1] << 8)) !== onlyGroup) break;
      const g = r.u16(), e = r.u16(), tag = ((g << 16) | e) >>> 0;
      if (tag === 0xfffee00d) { r.u32(); break; } // item delimitation
      if (tag === 0xfffee0dd) { r.u32(); r.p = start; break; } // stray sequence end
      let vr, len;
      const little = r.le;
      const explicit = ctx.explicit && g !== 0xfffe;
      if (explicit) {
        vr = String.fromCharCode(r.u8[r.p], r.u8[r.p + 1]);
        if (!/^[A-Z]{2}$/.test(vr)) { // not a VR after all: this part of the file is implicit
          vr = info(tag).vr; len = r.u32();
        } else {
          r.p += 2;
          if (LONG.has(vr)) { r.p += 2; len = r.u32(); } else len = r.u16();
        }
      } else { vr = g === 0xfffe ? 'NA' : (info(tag).vr || 'UN'); len = r.u32(); }
      if (vr === 'xs' || vr === 'US or SS') vr = 'US';
      const el = { tag, vr, len, offset: r.p, depth };
      const undef = len === 0xffffffff;
      if (tag === 0x7fe00010 && undef) { // encapsulated pixel data
        el.fragments = []; el.encapsulated = true;
        while (r.p + 8 <= r.u8.length) {
          const ig = r.u16(), ie = r.u16(), il = r.u32();
          if (ig === 0xfffe && ie === 0xe0dd) break;
          if (ig !== 0xfffe || ie !== 0xe000) throw new Error('Damaged pixel data');
          el.fragments.push({ offset: r.p, length: il });
          r.p += il;
        }
        el.offsetTable = el.fragments.shift();
        el.len = r.p - el.offset;
      } else if (vr === 'SQ' || (undef && (vr === 'UN' || vr === 'OB' || vr === 'OW'))) {
        el.vr = 'SQ'; el.items = [];
        const sqEnd = undef ? r.u8.length : Math.min(r.u8.length, r.p + len);
        // a sequence of unknown type is always implicit little endian inside
        const sub = vr === 'SQ' ? ctx : { explicit: false };
        const saveLe = r.le; if (vr !== 'SQ') r.le = true;
        while (r.p + 8 <= sqEnd) {
          const ig = r.u16(), ie = r.u16(), il = r.u32();
          if (ig === 0xfffe && ie === 0xe0dd) break;
          if (ig !== 0xfffe || ie !== 0xe000) { r.p -= 8; break; }
          const iEnd = il === 0xffffffff ? sqEnd : Math.min(sqEnd, r.p + il);
          el.items.push(readSet(r, sub, iEnd, depth + 1));
          if (il !== 0xffffffff) r.p = iEnd;
        }
        r.le = saveLe;
        if (!undef) r.p = sqEnd;
        el.len = r.p - el.offset;
      } else {
        if (undef) throw new Error('Unexpected undefined length at ' + hex8(tag));
        if (r.p + len > r.u8.length) { el.truncated = true; len = el.len = r.u8.length - r.p; }
        el.le = little;
        r.p += len;
      }
      list.push(el);
      if (tag === 0x00080005 && depth === 0) ctx.dec = decoderFor(value({ ctx, u8: r.u8 }, el, true));
    }
    return list;
  }

  /** The value of an element: string, number, array of numbers, or a byte view for long binary values. */
  function value(ds, el, raw) {
    if (!el) return undefined;
    if (el.items) return el.items;
    const u8 = ds.u8, bytes = u8.subarray(el.offset, el.offset + el.len);
    const vr = el.vr;
    if (STRING.has(vr)) {
      let s = (vr === 'UI' || vr === 'AE' || vr === 'CS' || vr === 'DA' || vr === 'TM' || vr === 'DT' || vr === 'AS' || vr === 'IS' || vr === 'DS' || raw ? latin1 : (ds.ctx.dec || latin1)).decode(bytes);
      s = s.replace(/[\0 ]+$/, '');
      if (vr !== 'LT' && vr !== 'ST' && vr !== 'UT') s = s.replace(/^ +/, '');
      return s;
    }
    const dv = new DataView(u8.buffer, u8.byteOffset + el.offset, el.len), le = el.le !== false;
    const nums = (size, fn) => { const n = Math.floor(el.len / size), out = new Array(n); for (let i = 0; i < n; i++) out[i] = fn(i * size); return n === 1 ? out[0] : out; };
    switch (vr) {
      case 'US': return nums(2, (o) => dv.getUint16(o, le));
      case 'SS': return nums(2, (o) => dv.getInt16(o, le));
      case 'UL': return nums(4, (o) => dv.getUint32(o, le));
      case 'SL': return nums(4, (o) => dv.getInt32(o, le));
      case 'FL': return nums(4, (o) => dv.getFloat32(o, le));
      case 'FD': return nums(8, (o) => dv.getFloat64(o, le));
      case 'SV': return nums(8, (o) => Number(dv.getBigInt64(o, le)));
      case 'UV': return nums(8, (o) => Number(dv.getBigUint64(o, le)));
      case 'AT': return nums(4, (o) => '(' + dv.getUint16(o, le).toString(16).toUpperCase().padStart(4, '0') + ',' + dv.getUint16(o + 2, le).toString(16).toUpperCase().padStart(4, '0') + ')');
      default: return bytes; // OB, OW, OF, OD, OL, OV, UN
    }
  }

  async function inflate(u8) {
    if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot open deflated DICOM files.');
    const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }

  /** Does this look like DICOM? 'DICM' at 128, or a plausible first element at 0. */
  function sniff(u8) {
    if (u8.length >= 132 && u8[128] === 0x44 && u8[129] === 0x49 && u8[130] === 0x43 && u8[131] === 0x4d) return true;
    if (u8.length < 16) return false;
    const g = u8[0] | (u8[1] << 8), gb = (u8[0] << 8) | u8[1];
    return (g === 0x0008 || g === 0x0002 || gb === 0x0008 || gb === 0x0002) && (u8[2] < 0x80 || u8[3] === 0);
  }

  async function parse(input) {
    await ready();
    let u8 = input instanceof Uint8Array ? input : new Uint8Array(await input.arrayBuffer());
    let p = 0, hasMeta = false;
    if (u8.length >= 132 && u8[128] === 0x44 && u8[129] === 0x49 && u8[130] === 0x43 && u8[131] === 0x4d) { p = 132; hasMeta = true; }
    else if (!sniff(u8)) throw new Error('This does not look like a DICOM file.');
    const meta = { explicit: true };
    const r = new Reader(u8, true); r.p = p;
    // file meta information, group 0002, always explicit little endian
    let metaEls = [];
    if (u8[r.p] === 2 && u8[r.p + 1] === 0) metaEls = readSet(r, meta, u8.length, 0, 2);
    const tmp = { u8, ctx: meta };
    const tsEl = metaEls.find((e) => e.tag === 0x00020010);
    let ts = tsEl ? String(value(tmp, tsEl)).replace(/\0/g, '').trim() : '';
    // no meta: guess from the bytes
    if (!ts) {
      const vr = String.fromCharCode(u8[r.p + 4], u8[r.p + 5]);
      const big = u8[r.p] === 0 && u8[r.p + 1] !== 0;
      ts = big ? '1.2.840.10008.1.2.2' : /^[A-Z]{2}$/.test(vr) ? '1.2.840.10008.1.2.1' : '1.2.840.10008.1.2';
    }
    const explicit = ts !== '1.2.840.10008.1.2';
    const little = ts !== '1.2.840.10008.1.2.2';
    let body = u8, start = r.p;
    if (ts === '1.2.840.10008.1.2.1.99') {
      const inflated = await inflate(u8.subarray(r.p));
      body = new Uint8Array(start + inflated.length); body.set(u8.subarray(0, start)); body.set(inflated, start);
      u8 = body;
    }
    const ctx = { explicit, dec: latin1 };
    const r2 = new Reader(u8, little); r2.p = start;
    let els = [];
    let error = '';
    try { els = readSet(r2, ctx, u8.length, 0); } catch (e) { error = e.message; }
    // meta elements were read from the original bytes (the same as u8 up to start)
    const elements = metaEls.concat(els);
    const ds = { u8, ctx, elements, ts, tsName: TS[ts] || uidName(ts) || ts, little, explicit, hasMeta, error };
    const map = new Map(); elements.forEach((e) => { if (!map.has(e.tag)) map.set(e.tag, e); });
    ds.el = (tag) => map.get(tag);
    ds.get = (tag) => value(ds, map.get(tag));
    ds.str = (tag) => { const v = ds.get(tag); return v == null ? '' : Array.isArray(v) ? v.join('\\') : v instanceof Uint8Array ? '' : String(v); };
    ds.num = (tag, i) => { let v = ds.get(tag); if (v == null) return undefined; if (typeof v === 'string') v = v.split('\\').map(Number); const x = Array.isArray(v) ? v[i || 0] : v; return x == null || isNaN(x) ? undefined : +x; };
    ds.nums = (tag) => { let v = ds.get(tag); if (v == null) return []; if (typeof v === 'string') return v.split('\\').filter((s) => s.trim() !== '').map(Number); return Array.isArray(v) ? v : [v]; };
    ds.image = imageInfo(ds);
    return ds;
  }

  /* ------------------------------------------------------------------ *
   * Image description
   * ------------------------------------------------------------------ */
  function imageInfo(ds) {
    const px = ds.el(0x7fe00010) || ds.el(0x7fe00008) || ds.el(0x7fe00009);
    const rows = ds.num(0x00280010), cols = ds.num(0x00280011);
    if (!px || !rows || !cols) return null;
    const im = {
      rows, cols, px, spp: ds.num(0x00280002) || 1, bits: ds.num(0x00280100) || 16, stored: ds.num(0x00280101) || ds.num(0x00280100) || 16,
      high: ds.num(0x00280102), signed: ds.num(0x00280103) === 1, photometric: (ds.str(0x00280004) || 'MONOCHROME2').toUpperCase(),
      planar: ds.num(0x00280006) || 0, frames: Math.max(1, Math.round(ds.num(0x00280008) || 1)),
      slope: ds.num(0x00281053), intercept: ds.num(0x00281052),
      centers: ds.nums(0x00281050), widths: ds.nums(0x00281051),
      spacing: ds.nums(0x00280030).length === 2 ? ds.nums(0x00280030) : (ds.nums(0x00181164).length === 2 ? ds.nums(0x00181164) : null),
      thickness: ds.num(0x00180050), position: ds.nums(0x00200032), orientation: ds.nums(0x00200037),
      instance: ds.num(0x00200013), location: ds.num(0x00201041),
    };
    if (im.slope == null || im.slope === 0) im.slope = 1;
    if (im.intercept == null) im.intercept = 0;
    if (px.tag !== 0x7fe00010) { im.bits = px.tag === 0x7fe00008 ? 32 : 64; im.float = true; }
    const ts = ds.ts;
    im.codec = px.encapsulated ? (ts === '1.2.840.10008.1.2.5' ? 'rle' : /^1\.2\.840\.10008\.1\.2\.4\.(50|51)$/.test(ts) ? 'jpeg' : /^1\.2\.840\.10008\.1\.2\.4\.(57|70)$/.test(ts) ? 'jpegll'
      : /^1\.2\.840\.10008\.1\.2\.4\.(80|81)$/.test(ts) ? 'jpegls' : /^1\.2\.840\.10008\.1\.2\.4\.(9\d|20\d)$/.test(ts) ? 'j2k' : /^1\.2\.840\.10008\.1\.2\.4\.1\d\d$/.test(ts) ? 'video' : 'unknown') : 'native';
    if (im.codec === 'jpegll' || im.codec === 'jpeg') { // the JPEG stream itself says how many frames there are when fragments vary
      im.frames = Math.max(1, im.frames);
    }
    im.supported = ['native', 'rle', 'jpeg', 'jpegll'].includes(im.codec) && !(im.codec === 'jpeg' && ts.endsWith('.51') && im.stored > 8);
    im.why = im.supported ? '' : im.codec === 'jpegls' ? 'This image is compressed with JPEG-LS, which this viewer cannot decode yet.'
      : im.codec === 'j2k' ? 'This image is compressed with JPEG 2000, which this viewer cannot decode yet.'
        : im.codec === 'video' ? 'This file holds a video, which this viewer does not play.'
          : im.codec === 'jpeg' ? '12-bit JPEG images cannot be decoded in the browser yet.' : 'This image uses a compression this viewer does not know.';
    if (im.supported && im.bits === 1 && im.codec !== 'native') { im.supported = false; im.why = 'This compressed 1-bit image is not supported.'; }
    return im;
  }

  /* ------------------------------------------------------------------ *
   * Pixel data, one frame at a time
   * ------------------------------------------------------------------ */
  function fragmentsFor(ds, im, i) {
    const px = im.px, f = px.fragments, u8 = ds.u8;
    const cat = (list) => { const n = list.reduce((a, x) => a + x.length, 0), out = new Uint8Array(n); let o = 0; for (const x of list) { out.set(u8.subarray(x.offset, x.offset + x.length), o); o += x.length; } return out; };
    if (im.frames === 1) return cat(f);
    if (f.length === im.frames) return cat([f[i]]);
    const bot = px.offsetTable && px.offsetTable.length ? (() => { const dv = new DataView(u8.buffer, u8.byteOffset + px.offsetTable.offset, px.offsetTable.length); const o = []; for (let k = 0; k + 4 <= px.offsetTable.length; k += 4) o.push(dv.getUint32(k, true)); return o; })() : null;
    if (bot && bot.length === im.frames) {
      // offsets are counted from the first fragment's item tag
      const base = f[0].offset - 8, startAt = base + bot[i], endAt = i + 1 < bot.length ? base + bot[i + 1] : Infinity;
      return cat(f.filter((x) => x.offset - 8 >= startAt && x.offset - 8 < endAt));
    }
    // find frame starts by the JPEG start-of-image mark
    if (im.codec === 'jpeg' || im.codec === 'jpegll') {
      const starts = f.map((x, k) => (u8[x.offset] === 0xff && u8[x.offset + 1] === 0xd8 ? k : -1)).filter((k) => k >= 0);
      if (starts.length === im.frames) return cat(f.slice(starts[i], starts[i + 1]));
    }
    return cat([f[Math.min(i, f.length - 1)]]);
  }

  function decodeRle(src, im) {
    const dv = new DataView(src.buffer, src.byteOffset, src.byteLength);
    const nseg = dv.getUint32(0, true), offs = []; for (let k = 0; k < nseg; k++) offs.push(dv.getUint32(4 + k * 4, true));
    const n = im.rows * im.cols, bytesPer = im.bits / 8;
    const out = new Uint8Array(n * im.spp * bytesPer);
    for (let s = 0; s < nseg; s++) {
      const sample = Math.floor(s / bytesPer), byteIdx = bytesPer - 1 - (s % bytesPer); // segments come most significant byte first
      let p = offs[s], end = s + 1 < nseg ? offs[s + 1] : src.length, o = 0;
      const seg = new Uint8Array(n);
      while (p < end && o < n) {
        const c = src[p++] << 24 >> 24;
        if (c >= 0) { const len = c + 1; seg.set(src.subarray(p, p + len), o); o += len; p += len; }
        else if (c > -128) { const len = -c + 1, v = src[p++]; seg.fill(v, o, Math.min(n, o + len)); o += len; }
      }
      // RLE output is planar: sample by sample; store little endian, interleaved by pixel
      for (let k = 0; k < n; k++) out[(k * im.spp + sample) * bytesPer + byteIdx] = seg[k];
    }
    return { bytes: out, planar: 0, le: true };
  }

  async function decodeJpeg(src) {
    const blob = new Blob([src], { type: 'image/jpeg' });
    let bmp;
    if (typeof createImageBitmap === 'function') bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    else { const url = URL.createObjectURL(blob); bmp = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('JPEG could not be read')); im.src = url; }); URL.revokeObjectURL(url); }
    const c = PW.createCanvas(bmp.width, bmp.height), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(bmp, 0, 0);
    return x.getImageData(0, 0, c.width, c.height);
  }

  /* JPEG lossless (process 14), Huffman coded. */
  function decodeJpegLossless(src) {
    let p = 2, P = 0, Y = 0, X = 0, Nf = 0;
    const comps = [], H = {};
    let restart = 0, Ss = 1, Pt = 0, scomps = [];
    const u16 = (o) => (src[o] << 8) | src[o + 1];
    while (p < src.length) {
      if (src[p] !== 0xff) { p++; continue; }
      const m = src[p + 1]; p += 2;
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7) || m === 0xff) { if (m === 0xff) p--; continue; }
      const len = u16(p);
      if (m === 0xc3 || m === 0xc7) { P = src[p + 2]; Y = u16(p + 3); X = u16(p + 5); Nf = src[p + 7]; for (let k = 0; k < Nf; k++) comps.push({ id: src[p + 8 + k * 3] }); }
      else if (m === 0xc4) {
        let q = p + 2;
        while (q < p + len) {
          const tc = src[q] >> 4, th = src[q] & 15; q++;
          const counts = src.subarray(q, q + 16); q += 16;
          const total = counts.reduce((a, b) => a + b, 0), vals = src.subarray(q, q + total); q += total;
          // build lookup: code length -> (min code, max code, value index)
          const maxcode = new Int32Array(18).fill(-1), valptr = new Int32Array(17), mincode = new Int32Array(17);
          let code = 0, k = 0;
          for (let l = 1; l <= 16; l++) { valptr[l] = k; mincode[l] = code; code += counts[l - 1]; k += counts[l - 1]; maxcode[l] = counts[l - 1] ? code - 1 : -1; code <<= 1; }
          if (tc === 0) H[th] = { maxcode, valptr, mincode, vals };
        }
      } else if (m === 0xdd) restart = u16(p + 2);
      else if (m === 0xda) {
        const ns = src[p + 2];
        scomps = [];
        for (let k = 0; k < ns; k++) { const id = src[p + 3 + k * 2], tbl = src[p + 4 + k * 2] >> 4; scomps.push({ idx: Math.max(0, comps.findIndex((c) => c.id === id)), h: H[tbl] }); }
        Ss = src[p + 3 + ns * 2]; Pt = src[p + 5 + ns * 2] & 15;
        p += len;
        break;
      }
      p += len;
    }
    if (!X || !Y) throw new Error('Not a lossless JPEG');
    const n = Nf, out = new Int32Array(X * Y * n);
    // bit reader with byte stuffing and restart markers
    let bitBuf = 0, bitCnt = 0;
    const readBit = () => {
      if (bitCnt === 0) {
        const b = p < src.length ? src[p++] : 0;
        if (b === 0xff && src[p] === 0) p++; // a stuffed zero byte
        bitBuf = b; bitCnt = 8;
      }
      bitCnt--; return (bitBuf >> bitCnt) & 1;
    };
    const receive = (s) => { let v = 0; for (let k = 0; k < s; k++) v = (v << 1) | readBit(); return v; };
    const decodeHuff = (h) => { let code = readBit(), l = 1; while (l <= 16 && code > h.maxcode[l]) { code = (code << 1) | readBit(); l++; } if (l > 16) return 0; return h.vals[h.valptr[l] + code - h.mincode[l]]; };
    const diff = (h) => { const s = decodeHuff(h); if (s === 0) return 0; if (s === 16) return 32768; const v = receive(s); return v < (1 << (s - 1)) ? v - (1 << s) + 1 : v; };
    const init = 1 << (P - Pt - 1), mask = (1 << P) - 1;
    let mcu = 0, rstRow = 0, rstCol = 0;
    for (let y = 0; y < Y; y++) {
      for (let x = 0; x < X; x++) {
        if (restart && mcu > 0 && mcu % restart === 0) {
          bitCnt = 0; // the coded data for this interval ends here: find the restart mark and start afresh
          while (p < src.length - 1 && !(src[p] === 0xff && src[p + 1] >= 0xd0 && src[p + 1] <= 0xd7)) p++;
          p += 2; rstRow = y; rstCol = x;
        }
        for (let c = 0; c < n; c++) {
          const sc = scomps[c] || scomps[0];
          const i = (y * X + x) * n + c;
          let pred;
          if (y === rstRow && x === rstCol) pred = init; // first sample of the scan or of a restart interval
          else if (y === rstRow || (y === rstRow + 1 && x < rstCol)) pred = x > 0 ? out[i - n] : out[i - X * n];
          else if (x === 0) pred = out[i - X * n];
          else {
            const ra = out[i - n], rb = out[i - X * n], rc = out[i - X * n - n];
            switch (Ss) { case 2: pred = rb; break; case 3: pred = rc; break; case 4: pred = ra + rb - rc; break; case 5: pred = ra + ((rb - rc) >> 1); break; case 6: pred = rb + ((ra - rc) >> 1); break; case 7: pred = (ra + rb) >> 1; break; default: pred = ra; }
          }
          out[i] = (pred + diff(sc.h)) & mask;
        }
        mcu++;
      }
    }
    if (Pt) for (let i = 0; i < out.length; i++) out[i] <<= Pt;
    return { w: X, h: Y, n, data: out, bits: P };
  }

  /** Stored values of frame i as numbers (one per sample), plus layout. */
  async function frame(ds, i) {
    const im = ds.image;
    if (!im) throw new Error('This DICOM file has no image.');
    if (!im.supported) throw new Error(im.why);
    i = Math.max(0, Math.min(im.frames - 1, i | 0));
    const n = im.rows * im.cols, spp = im.spp;
    let bytes, le = ds.little, planar = im.planar, values = null, ybr = /^YBR/.test(im.photometric);
    if (im.codec === 'native') {
      const px = im.px;
      if (im.bits === 1) {
        const start = px.offset * 8 + i * n, out = new Uint8Array(n);
        for (let k = 0; k < n; k++) { const bit = start + k; out[k] = (ds.u8[bit >> 3] >> (bit & 7)) & 1; }
        return { data: out, w: im.cols, h: im.rows, spp: 1, min: 0, max: 1 };
      }
      if (im.photometric === 'YBR_FULL_422') {
        const fsz = n * 2, off = px.offset + i * fsz, src = ds.u8.subarray(off, off + fsz), rgb = new Uint8Array(n * 3);
        for (let k = 0, o = 0; k + 3 < src.length; k += 4, o += 6) { const y1 = src[k], y2 = src[k + 1], cb = src[k + 2], cr = src[k + 3]; ybrPix(y1, cb, cr, rgb, o); ybrPix(y2, cb, cr, rgb, o + 3); }
        return { data: rgb, w: im.cols, h: im.rows, spp: 3, rgb: true, min: 0, max: 255 };
      }
      const fsz = n * spp * im.bits / 8, off = px.offset + i * fsz;
      if (off + fsz > ds.u8.length) throw new Error('The image data is cut short.');
      bytes = ds.u8.subarray(off, off + fsz);
      if (px.le === false) le = false;
      if (px.vr === 'OB' && im.bits > 8) le = true; // OB is byte order free; values are little endian
      if (im.bits === 8 && px.vr === 'OW' && le === false) { const src = ds.u8.subarray(off, Math.min(ds.u8.length, off + fsz + (fsz & 1))), sw = new Uint8Array(src.length); for (let k = 0; k + 1 < src.length; k += 2) { sw[k] = src[k + 1]; sw[k + 1] = src[k]; } bytes = sw.subarray(0, fsz); }
    } else if (im.codec === 'rle') {
      const d = decodeRle(fragmentsFor(ds, im, i), im); bytes = d.bytes; le = true; planar = 0;
    } else if (im.codec === 'jpeg') {
      const img = await decodeJpeg(fragmentsFor(ds, im, i)), d = img.data;
      if (spp === 1) { const out = new Uint8Array(n); for (let k = 0; k < n; k++) out[k] = d[k * 4]; return { data: out, w: img.width, h: img.height, spp: 1, min: 0, max: 255 }; }
      const out = new Uint8Array(n * 3); for (let k = 0; k < n; k++) { out[k * 3] = d[k * 4]; out[k * 3 + 1] = d[k * 4 + 1]; out[k * 3 + 2] = d[k * 4 + 2]; }
      return { data: out, w: img.width, h: img.height, spp: 3, rgb: true, min: 0, max: 255 };
    } else if (im.codec === 'jpegll') {
      const d = decodeJpegLossless(fragmentsFor(ds, im, i));
      values = d.data;
      if (im.signed) { const sh = 32 - im.stored; for (let k = 0; k < values.length; k++) values[k] = (values[k] << sh) >> sh; }
      planar = 0;
    }
    if (!values) {
      const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), total = n * spp;
      if (im.float) { values = new Float32Array(total); for (let k = 0; k < total; k++) values[k] = im.bits === 32 ? dv.getFloat32(k * 4, le) : dv.getFloat64(k * 8, le); }
      else if (im.bits === 8) { values = im.signed ? new Int8Array(bytes.buffer, bytes.byteOffset, total).slice() : bytes.slice(); }
      else if (im.bits === 16) {
        values = im.signed ? new Int16Array(total) : new Uint16Array(total);
        const shift = 16 - im.stored, mask = (1 << im.stored) - 1, hb = im.high != null ? im.high - im.stored + 1 : 0;
        for (let k = 0; k < total; k++) {
          let v = dv.getUint16(k * 2, le);
          if (im.stored < 16) { v = (v >> hb) & mask; if (im.signed && v >> (im.stored - 1)) v -= 1 << im.stored; } else if (im.signed) v = v << 16 >> 16;
          values[k] = v;
        }
        void shift;
      } else if (im.bits === 32) {
        values = im.signed ? new Int32Array(total) : new Uint32Array(total);
        for (let k = 0; k < total; k++) values[k] = im.signed ? dv.getInt32(k * 4, le) : dv.getUint32(k * 4, le);
      } else throw new Error(im.bits + '-bit pixels are not supported.');
    }
    // colour: put samples side by side (interleaved)
    if (spp === 3 && planar === 1) { const out = new values.constructor(n * 3); for (let k = 0; k < n; k++) { out[k * 3] = values[k]; out[k * 3 + 1] = values[n + k]; out[k * 3 + 2] = values[2 * n + k]; } values = out; }
    if (spp === 3 && ybr && im.codec !== 'jpeg' && im.photometric !== 'YBR_RCT' && im.photometric !== 'YBR_ICT') { const out = new Uint8Array(n * 3); for (let k = 0; k < n; k++) ybrPix(values[k * 3], values[k * 3 + 1], values[k * 3 + 2], out, k * 3); values = out; }
    let min = Infinity, max = -Infinity;
    if (spp === 1) for (let k = 0; k < values.length; k++) { const v = values[k]; if (v < min) min = v; if (v > max) max = v; }
    else { min = 0; max = 255; }
    return { data: values, w: im.cols, h: im.rows, spp, rgb: spp === 3, min, max };
  }
  function ybrPix(y, cb, cr, out, o) {
    out[o] = clamp255(y + 1.402 * (cr - 128));
    out[o + 1] = clamp255(y - 0.344136 * (cb - 128) - 0.714136 * (cr - 128));
    out[o + 2] = clamp255(y + 1.772 * (cb - 128));
  }
  const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

  /** Default window (centre, width) in modality units. */
  function defaultWindow(ds, f) {
    const im = ds.image;
    if (im.centers.length && im.widths.length && im.widths[0] > 0) return { center: im.centers[0], width: im.widths[0] };
    const a = f.min * im.slope + im.intercept, b = f.max * im.slope + im.intercept;
    return { center: (a + b) / 2, width: Math.max(1, Math.abs(b - a)) };
  }
  function windowOptions(ds) {
    const im = ds.image, out = [];
    const ex = ds.str(0x00281055).split('\\');
    im.widths.forEach((w, k) => { if (im.centers[k] != null && w > 0) out.push({ label: (ex[k] || 'Stored ' + (k + 1)).trim() || 'Stored ' + (k + 1), center: im.centers[k], width: w }); });
    return out;
  }

  /** Grey or colour pixels for the screen. opts: { center, width, invert } */
  function render(ds, f, opts) {
    const im = ds.image, n = f.w * f.h;
    const img = new ImageData(f.w, f.h), o = img.data;
    const inv = (im.photometric === 'MONOCHROME1') !== !!opts.invert;
    if (f.rgb) {
      for (let k = 0; k < n; k++) { const r = f.data[k * 3], g = f.data[k * 3 + 1], b = f.data[k * 3 + 2]; o[k * 4] = inv ? 255 - r : r; o[k * 4 + 1] = inv ? 255 - g : g; o[k * 4 + 2] = inv ? 255 - b : b; o[k * 4 + 3] = 255; }
      return img;
    }
    if (im.photometric === 'PALETTE COLOR') {
      const lut = palette(ds);
      if (lut) {
        for (let k = 0; k < n; k++) { const v = f.data[k], idx = Math.max(0, Math.min(lut.n - 1, v - lut.first)); o[k * 4] = lut.r[idx]; o[k * 4 + 1] = lut.g[idx]; o[k * 4 + 2] = lut.b[idx]; o[k * 4 + 3] = 255; }
        return img;
      }
    }
    const c = opts.center, w = Math.max(1e-6, opts.width), lo = c - 0.5 - (w - 1) / 2, span = Math.max(1e-6, w - 1);
    // a look-up table over the stored range is fast for integer data
    const s = im.slope, b = im.intercept;
    if (!(f.data instanceof Float32Array) && f.max - f.min < 1 << 20) {
      const L = new Uint8Array(f.max - f.min + 1);
      for (let v = f.min; v <= f.max; v++) { const m = v * s + b; let g = ((m - lo) / span) * 255; g = g < 0 ? 0 : g > 255 ? 255 : g; L[v - f.min] = inv ? 255 - g : g; }
      for (let k = 0; k < n; k++) { const g = L[f.data[k] - f.min]; o[k * 4] = o[k * 4 + 1] = o[k * 4 + 2] = g; o[k * 4 + 3] = 255; }
    } else {
      for (let k = 0; k < n; k++) { const m = f.data[k] * s + b; let g = ((m - lo) / span) * 255; g = g < 0 ? 0 : g > 255 ? 255 : g; if (inv) g = 255 - g; o[k * 4] = o[k * 4 + 1] = o[k * 4 + 2] = g; o[k * 4 + 3] = 255; }
    }
    return img;
  }
  function palette(ds) {
    const d = ds.nums(0x00281101); if (d.length < 3) return null;
    const n = d[0] || 65536, first = d[1], bits = d[2];
    const get = (tag) => { const el = ds.el(tag); if (!el) return null; const dv = new DataView(ds.u8.buffer, ds.u8.byteOffset + el.offset, el.len), out = new Uint8Array(n); for (let k = 0; k < n; k++) { if (bits === 8 && el.len === n) out[k] = ds.u8[el.offset + k]; else { const v = k * 2 + 2 <= el.len ? dv.getUint16(k * 2, el.le !== false) : 0; out[k] = bits === 8 ? v & 255 : v >> 8; } } return out; };
    const r = get(0x00281201), g = get(0x00281202), b = get(0x00281203);
    return r && g && b ? { n, first, r, g, b } : null;
  }

  /* ------------------------------------------------------------------ *
   * Tags as rows and text
   * ------------------------------------------------------------------ */
  const DATE = (s) => /^\d{8}$/.test(s) ? s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8) : s;
  const TIME = (s) => /^\d{4,6}/.test(s) ? s.slice(0, 2) + ':' + s.slice(2, 4) + (s.length >= 6 ? ':' + s.slice(4) : '') : s;
  /** The value of an element as display text. */
  function show(ds, el) {
    if (el.items) return el.items.length + ' item' + (el.items.length === 1 ? '' : 's');
    if (el.encapsulated) return 'Compressed image data, ' + el.fragments.length + ' fragment' + (el.fragments.length === 1 ? '' : 's') + ', ' + PW.formatBytes(el.len);
    if (el.tag === 0x7fe00010) return 'Image data, ' + PW.formatBytes(el.len);
    const v = value(ds, el);
    if (v instanceof Uint8Array) {
      if (el.len <= 32) return Array.from(v, (b) => b.toString(16).padStart(2, '0')).join(' ');
      return 'Binary, ' + PW.formatBytes(el.len);
    }
    if (Array.isArray(v)) return v.length > 24 ? v.slice(0, 24).join(', ') + ' … (' + v.length + ' values)' : v.join(', ');
    let s = String(v);
    if (el.vr === 'UI') { const nm = uidName(s); if (nm) s += ' (' + nm + ')'; }
    else if (el.vr === 'DA') s = s.split('\\').map(DATE).join(', ');
    else if (el.vr === 'TM') s = s.split('\\').map(TIME).join(', ');
    else if (el.vr === 'PN') s = s.split('\\').map((p) => p.split('=')[0].split('^').filter(Boolean).reverse().join(' ') || p).join('; ');
    else if (el.vr !== 'LT' && el.vr !== 'ST' && el.vr !== 'UT') s = s.split('\\').join(', ');
    return s;
  }
  /** Flat list of rows: { tag, hex, name, vr, len, value, depth, isItem, el } with sequences opened up. */
  function tagRows(ds) {
    const rows = [];
    const creators = new Map();
    const walk = (list, depth) => {
      for (const el of list) {
        const g = el.tag >>> 16;
        let nm = info(el.tag).name;
        if (g & 1) {
          const e = el.tag & 0xffff;
          if (e >= 0x10 && e <= 0xff) creators.set(g + ':' + e, show(ds, el));
          else { const c = creators.get(g + ':' + (e >> 8)); nm = 'Private tag' + (c ? ' (' + c + ')' : ''); }
        }
        const hx = '(' + hex8(el.tag).slice(0, 4) + ',' + hex8(el.tag).slice(4) + ')';
        rows.push({ tag: el.tag, hex: hx, name: nm, vr: el.vr, len: el.len, value: show(ds, el), depth, el, retired: info(el.tag).retired });
        if (el.items) el.items.forEach((it, k) => { rows.push({ hex: '', name: 'Item ' + (k + 1), vr: '', len: '', value: it.length + ' element' + (it.length === 1 ? '' : 's'), depth: depth + 1, isItem: true }); walk(it, depth + 2); });
      }
    };
    walk(ds.elements, 0);
    return rows;
  }
  function tagText(ds, rows) {
    return (rows || tagRows(ds)).map((r) => '  '.repeat(r.depth) + (r.isItem ? '> ' + r.name + ' (' + r.value + ')' : r.hex + ' ' + (r.vr || '  ') + ' ' + r.name + ': ' + r.value)).join('\n');
  }
  function tagCsv(ds, rows) {
    const q = (s) => '"' + String(s).replace(/"/g, '""') + '"';
    return ['Tag,Name,VR,Length,Value,Level'].concat((rows || tagRows(ds)).map((r) => [r.hex, r.name, r.vr, r.len, r.value, r.depth].map(q).join(','))).join('\r\n');
  }
  /** Tags as DICOM JSON (PS3.18 F.2), without the image data. */
  function tagJson(ds) {
    const conv = (list) => {
      const o = {};
      for (const el of list) {
        const k = hex8(el.tag), item = { vr: el.vr };
        if (el.items) item.Value = el.items.map(conv);
        else if (el.tag === 0x7fe00010 || ['OB', 'OW', 'OF', 'OD', 'OL', 'OV', 'UN'].includes(el.vr)) { /* binary left out */ }
        else {
          const v = value(ds, el);
          if (v !== '' && v != null) {
            let vals = Array.isArray(v) ? v : typeof v === 'string' && !['LT', 'ST', 'UT'].includes(el.vr) ? v.split('\\') : [v];
            if (['IS', 'DS'].includes(el.vr)) vals = vals.map((x) => (x === '' ? null : +x));
            if (el.vr === 'PN') vals = vals.map((x) => ({ Alphabetic: x }));
            item.Value = vals;
          }
        }
        o[k] = item;
      }
      return o;
    };
    return JSON.stringify(conv(ds.elements), null, 1);
  }

  /** The handful of facts people look for first. */
  function summary(ds) {
    const s = (t) => ds.str(t), im = ds.image;
    const pn = (v) => v.split('=')[0].split('^').filter(Boolean).reverse().join(' ');
    return {
      patient: pn(s(0x00100010)), patientId: s(0x00100020), birth: DATE(s(0x00100030)), sex: s(0x00100040), age: s(0x00101010),
      studyDate: DATE(s(0x00080020)), studyTime: TIME(s(0x00080030)), studyDesc: s(0x00081030), accession: s(0x00080050), institution: s(0x00080080), referring: pn(s(0x00080090)),
      modality: s(0x00080060), seriesDesc: s(0x0008103e), seriesNo: s(0x00200011), instance: s(0x00200013), bodyPart: s(0x00180015), manufacturer: s(0x00080070), model: s(0x00081090),
      sopClass: uidName(s(0x00080016)) || s(0x00080016), seriesUid: s(0x0020000e), studyUid: s(0x0020000d),
      image: im ? im.cols + ' × ' + im.rows + (im.frames > 1 ? ' × ' + im.frames + ' frames' : '') : 'None',
    };
  }

  /* ------------------------------------------------------------------ *
   * Writing (for the sample series and the tests)
   * ------------------------------------------------------------------ */
  /** Explicit VR little endian file from [[tag, vr, value]] (value: string, number, array, Uint8Array/Int16Array). */
  function write(els) {
    const parts = [], enc = new TextEncoder();
    const elBytes = (tag, vr, v) => {
      let data;
      if (v instanceof Uint8Array) data = v;
      else if (ArrayBuffer.isView(v)) data = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
      else if (STRING.has(vr)) { data = enc.encode(String(v)); if (data.length & 1) { const d2 = new Uint8Array(data.length + 1); d2.set(data); d2[data.length] = vr === 'UI' ? 0 : 0x20; data = d2; } }
      else {
        const arr = Array.isArray(v) ? v : [v], size = { US: 2, SS: 2, UL: 4, SL: 4, FL: 4, FD: 8 }[vr];
        data = new Uint8Array(arr.length * size); const dv = new DataView(data.buffer);
        arr.forEach((x, k) => { const o = k * size; ({ US: () => dv.setUint16(o, x, true), SS: () => dv.setInt16(o, x, true), UL: () => dv.setUint32(o, x, true), SL: () => dv.setInt32(o, x, true), FL: () => dv.setFloat32(o, x, true), FD: () => dv.setFloat64(o, x, true) })[vr](); });
      }
      if (data.length & 1) { const d2 = new Uint8Array(data.length + 1); d2.set(data); data = d2; }
      const long = LONG.has(vr), head = new Uint8Array(long ? 12 : 8), dv = new DataView(head.buffer);
      dv.setUint16(0, tag >>> 16, true); dv.setUint16(2, tag & 0xffff, true); head[4] = vr.charCodeAt(0); head[5] = vr.charCodeAt(1);
      if (long) dv.setUint32(8, data.length, true); else dv.setUint16(6, data.length, true);
      return [head, data];
    };
    const meta = els.filter((e) => e[0] >>> 16 === 2), rest = els.filter((e) => e[0] >>> 16 !== 2).sort((a, b) => a[0] - b[0]);
    const metaParts = []; meta.sort((a, b) => a[0] - b[0]).forEach(([t, vr, v]) => metaParts.push(...elBytes(t, vr, v)));
    const metaLen = metaParts.reduce((a, p) => a + p.length, 0);
    parts.push(new Uint8Array(128), enc.encode('DICM'), ...elBytes(0x00020000, 'UL', metaLen), ...metaParts);
    rest.forEach(([t, vr, v]) => parts.push(...elBytes(t, vr, v)));
    const total = parts.reduce((a, p) => a + p.length, 0), out = new Uint8Array(total); let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }
  /** A synthetic CT series: a body-shaped phantom with lungs, a spine and ribs, 24 slices of 256 x 256. */
  function sampleSeries(count, size) {
    count = count || 24; size = size || 256;
    const study = '2.25.' + 1234567890123, series = study + '.1', files = [];
    for (let z = 0; z < count; z++) {
      const px = new Int16Array(size * size), zz = (z - count / 2) / count;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const u = (x - size / 2) / (size / 2), v = (y - size / 2) / (size / 2);
        let hu = -1000; // air
        const body = (u / 0.86) ** 2 + (v / 0.62) ** 2;
        if (body < 1) {
          hu = body > 0.9 ? -100 : 40; // fat at the edge, soft tissue inside
          const lungL = ((u + 0.38) / 0.28) ** 2 + ((v + 0.05) / (0.42 - zz * 0.2)) ** 2, lungR = ((u - 0.38) / 0.28) ** 2 + ((v + 0.05) / (0.42 - zz * 0.2)) ** 2;
          if (lungL < 1 || lungR < 1) hu = -850 + Math.round(30 * Math.sin(x * 0.7) * Math.cos(y * 0.5));
          const heart = ((u + 0.08) / 0.22) ** 2 + ((v + 0.02) / 0.2) ** 2;
          if (heart < 1 && zz > -0.25) hu = 45;
          const spine = (u / 0.1) ** 2 + ((v - 0.42) / 0.1) ** 2;
          if (spine < 1) hu = spine > 0.55 ? 900 : 300;
          const ring = Math.sqrt((u / 0.8) ** 2 + (v / 0.56) ** 2);
          if (ring > 0.9 && ring < 0.95 && Math.sin(Math.atan2(v, u) * 9 + z * 0.4) > 0.2) hu = 700;
        }
        px[y * size + x] = hu + 1024; // stored values with intercept -1024
      }
      const inst = String(z + 1), sop = series + '.' + (z + 1);
      files.push(new File([write([
        [0x00020001, 'OB', new Uint8Array([0, 1])], [0x00020002, 'UI', '1.2.840.10008.5.1.4.1.1.2'], [0x00020003, 'UI', sop], [0x00020010, 'UI', '1.2.840.10008.1.2.1'],
        [0x00020012, 'UI', '2.25.302949167372081830519487311829341'], [0x00020013, 'SH', 'POCKETNIMBUS'],
        [0x00080005, 'CS', 'ISO_IR 192'], [0x00080008, 'CS', 'ORIGINAL\\PRIMARY\\AXIAL'], [0x00080016, 'UI', '1.2.840.10008.5.1.4.1.1.2'], [0x00080018, 'UI', sop],
        [0x00080020, 'DA', '20240315'], [0x00080030, 'TM', '093000'], [0x00080060, 'CS', 'CT'], [0x00080070, 'LO', 'PocketNimbus sample'], [0x00081030, 'LO', 'Sample chest phantom'],
        [0x0008103e, 'LO', 'Axial 5 mm'], [0x00100010, 'PN', 'Sample^Phantom'], [0x00100020, 'LO', 'SAMPLE-001'], [0x00100030, 'DA', '19800101'], [0x00100040, 'CS', 'O'],
        [0x00180015, 'CS', 'CHEST'], [0x00180050, 'DS', '5'], [0x00180060, 'DS', '120'],
        [0x0020000d, 'UI', study], [0x0020000e, 'UI', series], [0x00200011, 'IS', '1'], [0x00200013, 'IS', inst],
        [0x00200032, 'DS', '-175\\-175\\' + (z * 5)], [0x00200037, 'DS', '1\\0\\0\\0\\1\\0'], [0x00201041, 'DS', String(z * 5)],
        [0x00280002, 'US', 1], [0x00280004, 'CS', 'MONOCHROME2'], [0x00280010, 'US', size], [0x00280011, 'US', size], [0x00280030, 'DS', (350 / size).toFixed(4) + '\\' + (350 / size).toFixed(4)],
        [0x00280100, 'US', 16], [0x00280101, 'US', 12], [0x00280102, 'US', 11], [0x00280103, 'US', 0],
        [0x00281050, 'DS', '40\\-600'], [0x00281051, 'DS', '400\\1500'], [0x00281052, 'DS', '-1024'], [0x00281053, 'DS', '1'], [0x00281054, 'LO', 'HU'], [0x00281055, 'LO', 'Soft tissue\\Lung'],
        [0x7fe00010, 'OW', px],
      ])], 'sample-ct-' + String(z + 1).padStart(2, '0') + '.dcm', { type: 'application/dicom' }));
    }
    return files;
  }

  PW.dicom = { ready, parse, sniff, frame, render, defaultWindow, windowOptions, tagRows, tagText, tagCsv, tagJson, summary, write, sampleSeries, info, uidName, TS, decodeJpegLossless, decodeRle };
})(window.PW);
