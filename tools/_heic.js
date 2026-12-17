/* HEIC reader: opens HEIC and HEIF photos (the format iPhones save) on this device with libheif.
 * Used by HEIC to JPG and by the shared converter engine, so the other converters open HEIC too.
 * PW.heic.decode(bytes) -> { images: [{ canvas, width, height, primary, alpha }], primary: index }
 * Pictures come out the right way up: libheif applies the rotation and mirroring stored in the file. */
(function (PW) {
  'use strict';
  if (PW.heic) return;

  let modP = null;
  /** Load libheif once. The .wasm file sits next to libheif.js in vendor/libheif/. */
  function lib() {
    if (!modP) {
      // this build compiles the engine without waiting, so it needs the engine's bytes handed over first
      const wasm = fetch(new URL('vendor/libheif/libheif.wasm', document.baseURI).href).then((r) => {
        if (!r.ok) throw new Error('The HEIC reader could not be loaded.');
        return r.arrayBuffer();
      });
      modP = Promise.all([PW.loadScript('vendor/libheif/libheif.js'), wasm])
        .then(([, bin]) => window.libheif({ wasmBinary: bin, locateFile: (f) => new URL('vendor/libheif/' + f, document.baseURI).href }))
        .catch((err) => { modP = null; throw err; });
    }
    return modP;
  }

  /** Turn premultiplied colours back into straight colours (rare in HEIC, but canvas expects straight). */
  function unpremultiply(d) {
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3];
      if (a && a < 255) { d[i] = Math.min(255, Math.round((d[i] * 255) / a)); d[i + 1] = Math.min(255, Math.round((d[i + 1] * 255) / a)); d[i + 2] = Math.min(255, Math.round((d[i + 2] * 255) / a)); }
    }
  }

  async function decode(bytes) {
    const m = await lib();
    const dec = new m.HeifDecoder();
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const handles = dec.decode(u8);
    if (!handles || !handles.length) {
      if (dec.decoder) m.heif_context_free(dec.decoder);
      throw new Error('This file could not be read as a HEIC picture. It may be damaged.');
    }
    const images = [];
    let primary = 0;
    try {
      for (let i = 0; i < handles.length; i++) {
        const im = handles[i], w = im.get_width(), hgt = im.get_height();
        if (!w || !hgt) continue;
        if (w * hgt > 200e6) throw new Error('This HEIC picture is ' + w + ' × ' + hgt + ' pixels, larger than a browser can hold.');
        const c = PW.createCanvas(w, hgt), x = PW.ctx2d(c, true);
        const img = x.createImageData(w, hgt);
        const out = await new Promise((res) => im.display({ data: img.data, width: w, height: hgt }, res));
        if (!out) throw new Error('A picture in this HEIC file could not be decoded.');
        const alpha = im.has_alpha_channel();
        if (alpha && im.is_premultiplied_alpha()) unpremultiply(img.data);
        x.putImageData(img, 0, 0);
        if (im.is_primary()) primary = images.length;
        images.push({ canvas: c, width: w, height: hgt, primary: im.is_primary(), alpha });
        await PW.nextFrame();
      }
    } finally {
      handles.forEach((im) => { try { im.free(); } catch (err) { /* already freed */ } });
      if (dec.decoder) { m.heif_context_free(dec.decoder); dec.decoder = null; }
    }
    if (!images.length) throw new Error('No pictures were found in this HEIC file.');
    return { images, primary };
  }

  /** True when the bytes start like a HEIC or HEIF file (an ISO box with a HEIF brand). */
  function isHeic(b) {
    if (!b || b.length < 12) return false;
    const s = (o, n) => String.fromCharCode.apply(null, b.subarray(o, o + n));
    if (s(4, 4) !== 'ftyp') return false;
    const size = Math.min(b.length, ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0 || 32);
    const brands = s(8, 4) + s(16, Math.max(0, size - 16));
    return /hei[cxms]|hev[cx]|mif1|msf1/.test(brands) && !/avi[fs]/.test(s(8, 4));
  }

  PW.heic = { decode, isHeic, lib };
})(window.PW);
