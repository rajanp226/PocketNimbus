/* Shared code for the audio tools (PW.audioKit). Loaded on demand by each audio tool.
 * Sound is kept as { sampleRate, channels: [Float32Array, ...] }. Everything here is plain JavaScript
 * on those arrays, so it runs the same in every browser (Safari included) and needs no library:
 *   - WAV reading and writing (16-bit, 24-bit, 32-bit float), and decoding other formats with the browser
 *   - editing: trim, cut, gain, fades, normalize, reverse, mono, speed, tempo (pitch kept), pitch (length kept),
 *     silence removal, joining, resampling
 *   - measuring: peaks for waveforms, levels, a spectrogram (FFT)
 *   - making sound: tones, noise, sweeps, binaural beats, phone keypad tones, click tracks
 *   - K.tool(spec): the "audio file in -> settings -> WAV out" workspace most audio tools use. */
(function (PW) {
  'use strict';
  const h = PW.h;
  const K = PW.audioKit = {};
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* ------------------------------------------------------------------ *
   * Buffers
   * ------------------------------------------------------------------ */
  K.make = (sampleRate, nch, len) => ({ sampleRate, channels: Array.from({ length: Math.max(1, nch) }, () => new Float32Array(Math.max(0, Math.round(len)))) });
  K.len = (b) => (b.channels[0] ? b.channels[0].length : 0);
  K.duration = (b) => K.len(b) / b.sampleRate;
  K.map = (b, fn) => ({ sampleRate: b.sampleRate, channels: b.channels.map((c, i) => fn(c, i)) });
  K.copy = (b) => K.map(b, (c) => c.slice());
  K.slice = (b, s, e) => K.map(b, (c) => c.slice(clamp(Math.round(s), 0, c.length), clamp(Math.round(e), 0, c.length)));
  K.db = (v) => (v > 0 ? 20 * Math.log10(v) : -Infinity);
  K.fromDb = (d) => Math.pow(10, d / 20);
  K.fmtTime = function (sec, fine) {
    if (!isFinite(sec)) return '0:00';
    sec = Math.max(0, sec);
    const m = Math.floor(sec / 60), s = sec - m * 60;
    const hh = Math.floor(m / 60), mm = m % 60;
    const ss = fine ? s.toFixed(2).padStart(5, '0') : String(Math.floor(s)).padStart(2, '0');
    return (hh ? hh + ':' + String(mm).padStart(2, '0') : mm) + ':' + ss;
  };
  K.fmtDb = (d) => (isFinite(d) ? (d > 0 ? '+' : '') + d.toFixed(1) + ' dB' : '-∞ dB');

  /* ------------------------------------------------------------------ *
   * WAV
   * ------------------------------------------------------------------ */
  K.isWav = (u8) => u8.length >= 12 && u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46 && u8[8] === 0x57 && u8[9] === 0x41 && u8[10] === 0x56 && u8[11] === 0x45;

  /** Read a WAV file (PCM 8, 16, 24 or 32-bit, or 32/64-bit float). */
  K.decodeWav = function (ab) {
    const dv = new DataView(ab), u8 = new Uint8Array(ab);
    if (!K.isWav(u8)) throw new Error('Not a WAV file');
    const id = (o) => String.fromCharCode(u8[o], u8[o + 1], u8[o + 2], u8[o + 3]);
    let p = 12, fmt = null, data = null;
    while (p + 8 <= u8.length) {
      const cid = id(p), size = dv.getUint32(p + 4, true), body = p + 8;
      if (cid === 'fmt ') {
        let code = dv.getUint16(body, true);
        if (code === 0xfffe && size >= 26) code = dv.getUint16(body + 24, true);
        fmt = { code, nch: dv.getUint16(body + 2, true), rate: dv.getUint32(body + 4, true), bits: dv.getUint16(body + 14, true) };
      } else if (cid === 'data') { data = [body, Math.min(size, u8.length - body)]; if (fmt) break; }
      p = body + size + (size & 1);
    }
    if (!fmt || !data) throw new Error('This WAV file has no sound data');
    const { code, nch, rate, bits } = fmt, bps = bits >> 3, frame = bps * nch;
    if (!nch || !rate || !bps) throw new Error('This WAV file has an unknown layout');
    const n = Math.floor(data[1] / frame), out = K.make(rate, nch, n);
    let o = data[0];
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < nch; c++, o += bps) {
        let v;
        if (code === 3) v = bps === 8 ? dv.getFloat64(o, true) : dv.getFloat32(o, true);
        else if (bps === 1) v = (u8[o] - 128) / 128;
        else if (bps === 2) v = dv.getInt16(o, true) / 32768;
        else if (bps === 3) { let x = u8[o] | (u8[o + 1] << 8) | (u8[o + 2] << 16); if (x & 0x800000) x -= 0x1000000; v = x / 8388608; }
        else v = dv.getInt32(o, true) / 2147483648;
        out.channels[c][i] = v;
      }
    }
    return out;
  };

  /** Write a WAV file. bits: 16, 24 or 32 (32 = float). Returns a Blob. */
  K.encodeWav = function (b, bits) {
    bits = bits === 24 || bits === 32 ? bits : 16;
    const nch = b.channels.length, n = K.len(b), bps = bits >> 3, dataSize = n * nch * bps;
    const ab = new ArrayBuffer(44 + dataSize), dv = new DataView(ab);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); dv.setUint32(4, 36 + dataSize, true); w(8, 'WAVE'); w(12, 'fmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, bits === 32 ? 3 : 1, true); dv.setUint16(22, nch, true);
    dv.setUint32(24, b.sampleRate, true); dv.setUint32(28, b.sampleRate * nch * bps, true); dv.setUint16(32, nch * bps, true); dv.setUint16(34, bits, true);
    w(36, 'data'); dv.setUint32(40, dataSize, true);
    let o = 44;
    const ch = b.channels;
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < nch; c++, o += bps) {
        const v = ch[c][i];
        if (bits === 32) dv.setFloat32(o, v, true);
        else if (bits === 16) { const s = clamp(v, -1, 1); dv.setInt16(o, s < 0 ? Math.round(s * 32768) : Math.round(s * 32767), true); }
        else { const s = clamp(v, -1, 1); let x = s < 0 ? Math.round(s * 8388608) : Math.round(s * 8388607); if (x < 0) x += 0x1000000; dv.setUint8(o, x & 255); dv.setUint8(o + 1, (x >> 8) & 255); dv.setUint8(o + 2, (x >> 16) & 255); }
      }
    }
    return new Blob([ab], { type: 'audio/wav' });
  };

  /* ------------------------------------------------------------------ *
   * Decoding with the browser (MP3, AAC/M4A, OGG, FLAC, the sound of MP4/WebM videos)
   * ------------------------------------------------------------------ */
  K.context = function () {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!K._ac || K._ac.state === 'closed') K._ac = new AC();
    return K._ac;
  };
  K.fromAudioBuffer = (ab) => ({ sampleRate: ab.sampleRate, channels: Array.from({ length: ab.numberOfChannels }, (_, i) => new Float32Array(ab.getChannelData(i))) });

  /** Any audio or video file (File or Blob) -> buffer. */
  K.decode = async function (file) {
    const ab = await (file.arrayBuffer ? file.arrayBuffer() : new Response(file).arrayBuffer());
    if (K.isWav(new Uint8Array(ab, 0, Math.min(12, ab.byteLength)))) { try { return K.decodeWav(ab); } catch (e) { /* let the browser try */ } }
    const ac = K.context();
    if (!ac) throw new Error('This browser cannot read this kind of sound file here. A WAV file will work.');
    try {
      const decoded = await new Promise((res, rej) => {
        const p = ac.decodeAudioData(ab, res, rej);
        if (p && p.then) p.then(res, rej);
      });
      return K.fromAudioBuffer(decoded);
    } catch (e) {
      const ext = PW.extOf(file.name || '');
      throw new Error('The sound in ' + (file.name || 'this file') + ' could not be read. ' +
        (/^(ogg|oga|opus|webm)$/.test(ext) ? 'Some browsers, Safari on older iPhones among them, cannot open this format. ' : '') +
        (/^(mp4|mov|m4v|webm|mkv)$/.test(ext) ? 'The video may have no sound track. ' : '') + 'MP3, M4A and WAV files work almost everywhere.');
    }
  };

  /* ------------------------------------------------------------------ *
   * Editing
   * ------------------------------------------------------------------ */
  K.gain = (b, g) => K.map(b, (c) => { const o = new Float32Array(c.length); for (let i = 0; i < c.length; i++) o[i] = c[i] * g; return o; });

  /** Fade in and out. shape: 'linear' | 'smooth' | 'exp'. Seconds. */
  K.fade = function (b, inSec, outSec, shape) {
    const out = K.copy(b), n = K.len(b);
    const fi = Math.min(n, Math.round((inSec || 0) * b.sampleRate)), fo = Math.min(n, Math.round((outSec || 0) * b.sampleRate));
    const curve = (x) => (shape === 'exp' ? x * x * x : shape === 'smooth' ? 0.5 - 0.5 * Math.cos(Math.PI * x) : x);
    for (const c of out.channels) {
      for (let i = 0; i < fi; i++) c[i] *= curve(i / fi);
      for (let i = 0; i < fo; i++) c[n - 1 - i] *= curve(i / fo);
    }
    return out;
  };

  K.reverse = (b) => K.map(b, (c) => c.slice().reverse());

  /** Mix to one channel. mode: 'mix' | 'left' | 'right'. */
  K.toMono = function (b, mode) {
    const n = K.len(b), ch = b.channels;
    if (mode === 'left') return { sampleRate: b.sampleRate, channels: [ch[0].slice()] };
    if (mode === 'right') return { sampleRate: b.sampleRate, channels: [(ch[1] || ch[0]).slice()] };
    const o = new Float32Array(n), k = 1 / ch.length;
    for (const c of ch) for (let i = 0; i < n; i++) o[i] += c[i] * k;
    return { sampleRate: b.sampleRate, channels: [o] };
  };
  /** Same sound in `nch` channels (mono is copied to both sides; extra channels are mixed down). */
  K.toChannels = function (b, nch) {
    if (b.channels.length === nch) return b;
    if (nch === 1) return K.toMono(b);
    const m = b.channels.length === 1 ? b : K.toMono(b);
    return { sampleRate: b.sampleRate, channels: Array.from({ length: nch }, () => m.channels[0].slice()) };
  };

  /** Levels: peak and RMS for each channel and overall, clipping and DC offset. */
  K.stats = function (b) {
    const per = b.channels.map((c) => {
      let pk = 0, sq = 0, sum = 0, clip = 0;
      for (let i = 0; i < c.length; i++) { const v = c[i], a = v < 0 ? -v : v; if (a > pk) pk = a; sq += v * v; sum += v; if (a >= 0.999) clip++; }
      const n = c.length || 1;
      return { peak: pk, rms: Math.sqrt(sq / n), dc: sum / n, clipped: clip };
    });
    const peak = Math.max(0, ...per.map((p) => p.peak)), rms = Math.sqrt(per.reduce((a, p) => a + p.rms * p.rms, 0) / (per.length || 1));
    return { per, peak, rms, peakDb: K.db(peak), rmsDb: K.db(rms), clipped: per.reduce((a, p) => a + p.clipped, 0) };
  };

  /** Make the loudest point (mode 'peak') or the average level (mode 'rms') reach `targetDb`. */
  K.normalize = function (b, targetDb, mode) {
    const s = K.stats(b), level = mode === 'rms' ? s.rms : s.peak;
    if (!level) return { buf: K.copy(b), gainDb: 0 };
    let g = K.fromDb(targetDb) / level;
    if (mode === 'rms' && s.peak * g > 1) g = 1 / s.peak; // never clip
    return { buf: K.gain(b, g), gainDb: K.db(g) };
  };

  /** Change speed and pitch together (a tape sped up). rate 2 = twice as fast. Cubic interpolation. */
  K.resample = function (b, rate) {
    const n = K.len(b), m = Math.max(1, Math.floor((n - 1) / rate) + 1);
    return K.map(b, (c) => {
      const o = new Float32Array(m), last = n - 1;
      for (let j = 0; j < m; j++) {
        const x = j * rate, i = Math.floor(x), f = x - i;
        const p0 = c[i > 0 ? i - 1 : 0], p1 = c[i], p2 = c[i + 1 <= last ? i + 1 : last], p3 = c[i + 2 <= last ? i + 2 : last];
        o[j] = p1 + 0.5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)));
      }
      return o;
    });
  };
  /** Convert to another sample rate (sound unchanged). */
  K.resampleTo = function (b, rate) {
    if (b.sampleRate === rate) return b;
    const r = K.resample(b, b.sampleRate / rate);
    r.sampleRate = rate;
    return r;
  };

  /**
   * Time-stretch without changing pitch (WSOLA). tempo 2 = twice as fast, same pitch.
   * The search for the best joint runs on a lighter, mono, every-4th-sample copy to stay quick on phones.
   */
  K.stretch = function (b, tempo) {
    if (Math.abs(tempo - 1) < 1e-4) return K.copy(b);
    const sr = b.sampleRate, n = K.len(b);
    const N = Math.max(64, Math.round(sr * 0.046) & ~1), Hs = N >> 1, Ha = Hs * tempo;
    const delta = Math.round(sr * 0.012), outLen = Math.max(1, Math.round(n / tempo));
    const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(TAU * i / N);
    const D = 4, mono = new Float32Array(Math.ceil(n / D) + 1), nc = b.channels.length;
    for (let i = 0, j = 0; i < n; i += D, j++) { let s = 0; for (const c of b.channels) s += c[i]; mono[j] = s / nc; }
    const outs = b.channels.map(() => new Float32Array(outLen + N)), wsum = new Float32Array(outLen + N);
    const L = Hs / D | 0;
    let prev = 0;
    for (let k = 0; k * Hs < outLen; k++) {
      const op = k * Hs, nominal = Math.round(k * Ha);
      let pos = nominal;
      if (k > 0) {
        const nat = prev + Hs, lo = Math.max(0, nominal - delta), hi = Math.min(n - N, nominal + delta);
        if (hi > lo) {
          let best = -Infinity, bp = nominal;
          const a0 = (nat / D) | 0;
          for (let p = lo; p <= hi; p += 2) {
            const b0 = (p / D) | 0; let s = 0;
            for (let i = 0; i < L; i++) s += mono[a0 + i] * mono[b0 + i];
            if (s > best) { best = s; bp = p; }
          }
          pos = bp;
        } else pos = clamp(nominal, 0, Math.max(0, n - 1));
      }
      for (let c = 0; c < nc; c++) {
        const src = b.channels[c], dst = outs[c];
        for (let i = 0; i < N; i++) { const si = pos + i; if (si >= n) break; dst[op + i] += src[si] * win[i]; }
      }
      for (let i = 0; i < N; i++) wsum[op + i] += win[i];
      prev = pos;
    }
    return { sampleRate: sr, channels: outs.map((o) => { const r = new Float32Array(outLen); for (let i = 0; i < outLen; i++) r[i] = wsum[i] > 1e-3 ? o[i] / wsum[i] : o[i]; return r; }) };
  };
  /** Shift pitch by semitones, keeping the length. */
  K.pitch = function (b, semis) {
    if (!semis) return K.copy(b);
    const r = Math.pow(2, semis / 12), n = K.len(b);
    const out = K.resample(K.stretch(b, 1 / r), r);
    return K.map(out, (c) => { if (c.length === n) return c; const o = new Float32Array(n); o.set(c.subarray(0, n)); return o; });
  };

  /** Remove (start, end) seconds and join what is left with a short crossfade. */
  K.cut = function (b, s, e) {
    const sr = b.sampleRate, n = K.len(b), a = clamp(Math.round(s * sr), 0, n), z = clamp(Math.round(e * sr), a, n);
    return K.join([K.slice(b, 0, a), K.slice(b, z, n)], 0, 0.004);
  };

  /** Join buffers one after another. gap (seconds of silence) or crossfade (seconds of overlap). */
  K.join = function (list, gap, xfade) {
    list = list.filter((x) => K.len(x) > 0);
    if (!list.length) return K.make(44100, 1, 0);
    const sr = Math.max(...list.map((x) => x.sampleRate)), nch = Math.max(...list.map((x) => x.channels.length));
    const parts = list.map((x) => K.toChannels(K.resampleTo(x, sr), nch));
    const g = Math.round((gap || 0) * sr);
    let total = 0;
    const xs = parts.map((p, i) => (i && !g ? Math.min(Math.round((xfade || 0) * sr), K.len(p), K.len(parts[i - 1])) : 0));
    parts.forEach((p, i) => { total += K.len(p) + (i ? g - xs[i] : 0); });
    const out = K.make(sr, nch, total);
    let at = 0;
    parts.forEach((p, i) => {
      if (i) at += g - xs[i];
      const x = xs[i], n = K.len(p);
      for (let c = 0; c < nch; c++) {
        const src = p.channels[c], dst = out.channels[c];
        for (let j = 0; j < n; j++) {
          if (j < x) { const t = (j + 0.5) / x; dst[at + j] = dst[at + j] * (1 - t) + src[j] * t; } else dst[at + j] = src[j];
        }
      }
      at += n;
    });
    return out;
  };

  /**
   * Find and remove quiet stretches. o = { threshold (dB), minSilence (s), keep (s of quiet kept at each edge) }.
   * Returns { buf, removed (s), cuts }.
   */
  K.removeSilence = function (b, o) {
    const sr = b.sampleRate, n = K.len(b), fr = Math.max(1, Math.round(sr * 0.01)), nf = Math.ceil(n / fr);
    const thr = K.fromDb(o.threshold == null ? -45 : o.threshold), quiet = new Uint8Array(nf);
    for (let f = 0; f < nf; f++) {
      let pk = 0;
      for (const c of b.channels) for (let i = f * fr, e = Math.min(n, i + fr); i < e; i++) { const a = c[i] < 0 ? -c[i] : c[i]; if (a > pk) pk = a; }
      quiet[f] = pk < thr ? 1 : 0;
    }
    const minF = Math.max(1, Math.round((o.minSilence == null ? 0.5 : o.minSilence) / 0.01)), keepF = Math.round((o.keep == null ? 0.1 : o.keep) / 0.01);
    const keepRanges = []; let cur = 0, f = 0, cuts = 0;
    while (f < nf) {
      if (!quiet[f]) { f++; continue; }
      let g = f; while (g < nf && quiet[g]) g++;
      if (g - f >= minF) {
        const a = f === 0 ? 0 : f + keepF, z = g === nf ? nf : g - keepF;
        if (z > a) { keepRanges.push([cur, a * fr]); cur = Math.min(n, z * fr); cuts++; }
      }
      f = g;
    }
    keepRanges.push([cur, n]);
    const parts = keepRanges.filter(([a, z]) => z > a).map(([a, z]) => K.slice(b, a, Math.min(z, n)));
    const out = parts.length ? K.join(parts, 0, 0.005) : K.make(sr, b.channels.length, 0);
    return { buf: out, removed: (n - K.len(out)) / sr, cuts };
  };

  /* ------------------------------------------------------------------ *
   * Measuring
   * ------------------------------------------------------------------ */
  /** Min and max of every slice, for drawing a waveform `cols` wide. Channels mixed unless `channel` given. */
  K.peaks = function (b, cols, s, e, channel) {
    const n = K.len(b); s = s || 0; e = e == null ? n : e;
    const mins = new Float32Array(cols), maxs = new Float32Array(cols), span = (e - s) / cols;
    const chs = channel == null ? b.channels : [b.channels[channel]];
    for (let x = 0; x < cols; x++) {
      const a = Math.floor(s + x * span), z = Math.max(a + 1, Math.floor(s + (x + 1) * span));
      let mn = 1, mx = -1;
      const step = Math.max(1, ((z - a) / 64) | 0);
      for (const c of chs) for (let i = a; i < z && i < n; i += step) { const v = c[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
      if (mn > mx) mn = mx = 0;
      mins[x] = mn; maxs[x] = mx;
    }
    return { mins, maxs };
  };

  /** In-place radix-2 FFT of re/im arrays (length a power of 2). */
  K.fft = function (re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
      if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = -TAU / len, wr = Math.cos(ang), wi = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let j = 0; j < len / 2; j++) {
          const a = i + j, bb = a + len / 2, xr = re[bb] * cr - im[bb] * ci, xi = re[bb] * ci + im[bb] * cr;
          re[bb] = re[a] - xr; im[bb] = im[a] - xi; re[a] += xr; im[a] += xi;
          const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
        }
      }
    }
  };
  /** Magnitude spectra (dB) for `cols` evenly spaced windows of `size` samples. Returns { cols, bins, data: Float32Array[cols * bins] }. */
  K.spectrogram = function (b, size, cols) {
    const mono = b.channels.length === 1 ? b.channels[0] : K.toMono(b).channels[0];
    const n = mono.length, bins = size >> 1, data = new Float32Array(cols * bins);
    const win = new Float32Array(size); for (let i = 0; i < size; i++) win[i] = 0.5 - 0.5 * Math.cos(TAU * i / size);
    const re = new Float32Array(size), im = new Float32Array(size), scale = 2 / (size * 0.5);
    for (let x = 0; x < cols; x++) {
      const start = Math.round((cols > 1 ? x / (cols - 1) : 0) * Math.max(0, n - size));
      for (let i = 0; i < size; i++) { re[i] = (mono[start + i] || 0) * win[i]; im[i] = 0; }
      K.fft(re, im);
      for (let k = 0; k < bins; k++) data[x * bins + k] = K.db(Math.hypot(re[k], im[k]) * scale + 1e-12);
    }
    return { cols, bins, data };
  };
  /** The strongest frequency (Hz) in the first `size` samples from `start`. */
  K.dominant = function (b, start, size) {
    size = size || 8192;
    const sp = K.spectrogram(K.slice(b, start || 0, (start || 0) + size), size, 1);
    let bk = 1; for (let k = 2; k < sp.bins; k++) if (sp.data[k] > sp.data[bk]) bk = k;
    return bk * b.sampleRate / size;
  };

  /* ------------------------------------------------------------------ *
   * Making sound
   * ------------------------------------------------------------------ */
  K.wave = function (type, ph) { // ph in cycles
    const x = ph - Math.floor(ph);
    if (type === 'square') return x < 0.5 ? 1 : -1;
    if (type === 'sawtooth') return 2 * x - 1;
    if (type === 'triangle') return x < 0.5 ? 4 * x - 1 : 3 - 4 * x;
    return Math.sin(TAU * x);
  };
  /** A steady tone. o = { type, freq, dur, vol (0..1), sampleRate, fade (s), stereo, freqR } */
  K.tone = function (o) {
    const sr = o.sampleRate || 44100, n = Math.round(o.dur * sr), out = K.make(sr, o.stereo ? 2 : 1, n);
    out.channels.forEach((c, ci) => {
      const f = ci && o.freqR ? o.freqR : o.freq, v = o.vol == null ? 0.5 : o.vol;
      for (let i = 0; i < n; i++) c[i] = v * K.wave(o.type, f * i / sr);
    });
    return K.fade(out, o.fade == null ? 0.01 : o.fade, o.fade == null ? 0.01 : o.fade, 'smooth');
  };
  /** White, pink or brown noise. o = { color, dur, vol, sampleRate, stereo, seed } */
  K.noise = function (o) {
    const sr = o.sampleRate || 44100, n = Math.round(o.dur * sr), out = K.make(sr, o.stereo ? 2 : 1, n);
    let seed = (o.seed || 12345) >>> 0;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
    const v = o.vol == null ? 0.5 : o.vol;
    for (const c of out.channels) {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
      for (let i = 0; i < n; i++) {
        const w = rnd();
        if (o.color === 'pink') {
          b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
          b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
          c[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
        } else if (o.color === 'brown') { last = (last + 0.02 * w) / 1.02; c[i] = last * 3.5; }
        else c[i] = w;
      }
    }
    const nrm = K.normalize(out, K.db(v), 'peak').buf;
    return K.fade(nrm, 0.02, 0.02, 'smooth');
  };
  /** A tone that glides from f0 to f1. o = { f0, f1, dur, log, type, vol, sampleRate } */
  K.sweep = function (o) {
    const sr = o.sampleRate || 44100, n = Math.round(o.dur * sr), out = K.make(sr, 1, n), c = out.channels[0];
    const v = o.vol == null ? 0.5 : o.vol, T = o.dur;
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr, f = o.log ? o.f0 * Math.pow(o.f1 / o.f0, t / T) : o.f0 + (o.f1 - o.f0) * t / T;
      c[i] = v * K.wave(o.type || 'sine', ph); ph += f / sr;
    }
    return K.fade(out, 0.01, 0.01, 'smooth');
  };
  K.sweepFreqAt = (o, t) => (o.log ? o.f0 * Math.pow(o.f1 / o.f0, t / o.dur) : o.f0 + (o.f1 - o.f0) * t / o.dur);
  /** Telephone keypad tones. */
  K.DTMF = { 1: [697, 1209], 2: [697, 1336], 3: [697, 1477], A: [697, 1633], 4: [770, 1209], 5: [770, 1336], 6: [770, 1477], B: [770, 1633], 7: [852, 1209], 8: [852, 1336], 9: [852, 1477], C: [852, 1633], '*': [941, 1209], 0: [941, 1336], '#': [941, 1477], D: [941, 1633] };
  K.dtmfClean = (s) => String(s || '').toUpperCase().split('').filter((c) => K.DTMF[c] || c === ',').join('');
  /** o = { digits, toneMs, gapMs, vol, sampleRate }; a comma is a 0.5 s pause. */
  K.dtmf = function (o) {
    const sr = o.sampleRate || 8000, tn = Math.round((o.toneMs || 120) / 1000 * sr), gp = Math.round((o.gapMs || 80) / 1000 * sr);
    const keys = K.dtmfClean(o.digits).split('');
    const len = keys.reduce((a, k) => a + (k === ',' ? Math.round(sr * 0.5) : tn + gp), 0);
    const out = K.make(sr, 1, len), c = out.channels[0], v = (o.vol == null ? 0.6 : o.vol) / 2;
    let at = 0;
    const ramp = Math.max(1, Math.round(sr * 0.004));
    for (const k of keys) {
      if (k === ',') { at += Math.round(sr * 0.5); continue; }
      const [lo, hi] = K.DTMF[k];
      for (let i = 0; i < tn; i++) { const env = Math.min(1, i / ramp, (tn - i) / ramp); c[at + i] = v * env * (Math.sin(TAU * lo * i / sr) + Math.sin(TAU * hi * i / sr)); }
      at += tn + gp;
    }
    return out;
  };
  /** One metronome click into `c` at sample `at`. accent: louder and higher. sound: 'click' | 'beep' | 'wood' */
  K.click = function (c, at, sr, accent, sound, vol) {
    const f = sound === 'wood' ? (accent ? 1300 : 900) : sound === 'beep' ? (accent ? 1760 : 1320) : (accent ? 2600 : 1800);
    const dur = sound === 'beep' ? 0.06 : 0.03, n = Math.round(dur * sr), v = (vol == null ? 0.8 : vol) * (accent ? 1 : 0.7);
    for (let i = 0; i < n && at + i < c.length; i++) {
      const t = i / sr, env = Math.exp(-t * (sound === 'beep' ? 40 : 120));
      c[at + i] += v * env * (sound === 'wood' ? Math.sin(TAU * f * t) * 0.8 + Math.sin(TAU * f * 2.7 * t) * 0.2 : Math.sin(TAU * f * t));
    }
  };
  /** A click track. o = { bpm, beats (per bar), bars, accent, sound, vol, sampleRate } */
  K.clickTrack = function (o) {
    const sr = o.sampleRate || 44100, per = 60 / o.bpm, total = o.beats * o.bars, out = K.make(sr, 1, Math.round((total * per + 0.1) * sr)), c = out.channels[0];
    for (let i = 0; i < total; i++) K.click(c, Math.round(i * per * sr), sr, o.accent !== false && i % o.beats === 0, o.sound, o.vol);
    return out;
  };

  /* ------------------------------------------------------------------ *
   * Drawing
   * ------------------------------------------------------------------ */
  K.css = (name, fallback) => { try { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback; } catch (e) { return fallback; } };
  /** Draw a waveform into a canvas. o = { color, bg, sel: [s, e] seconds, s, e (samples shown), channel, mid } */
  K.drawWave = function (canvas, b, o) {
    o = o || {};
    const W = canvas.width, H = canvas.height, x = PW.ctx2d(canvas);
    x.clearRect(0, 0, W, H);
    if (o.bg) { x.fillStyle = o.bg; x.fillRect(0, 0, W, H); }
    if (!b || !K.len(b)) return;
    const n = K.len(b), s = o.s || 0, e = o.e == null ? n : o.e;
    if (o.sel) {
      const a = (o.sel[0] * b.sampleRate - s) / (e - s) * W, z = (o.sel[1] * b.sampleRate - s) / (e - s) * W;
      x.fillStyle = o.selBg || 'rgba(224, 85, 46, .14)'; x.fillRect(a, 0, Math.max(1, z - a), H);
    }
    const lanes = o.split && b.channels.length > 1 ? b.channels.length : 1;
    for (let l = 0; l < lanes; l++) {
      const p = K.peaks(b, W, s, e, lanes > 1 ? l : o.channel), lh = H / lanes, mid = lh * l + lh / 2, amp = lh / 2 - 2;
      x.fillStyle = o.color || '#e0552e';
      for (let i = 0; i < W; i++) { const y1 = mid - p.maxs[i] * amp, y2 = mid - p.mins[i] * amp; x.fillRect(i, y1, 1, Math.max(1, y2 - y1)); }
      if (o.mid !== false) { x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(0, Math.round(mid), W, 1); }
    }
    if (o.sel) {
      x.fillStyle = o.selLine || '#b23d1b';
      [o.sel[0], o.sel[1]].forEach((t) => { const xx = (t * b.sampleRate - s) / (e - s) * W; x.fillRect(Math.round(xx) - 1, 0, 2, H); });
    }
  };
  /** A spectrogram picture. palette 'fire' | 'ocean' | 'mono'. Returns a canvas. */
  K.drawSpectrogram = function (b, o) {
    o = o || {};
    const W = o.width || 900, H = o.height || 300, size = o.size || 2048, floor = o.floor == null ? -100 : o.floor;
    const sp = K.spectrogram(b, size, W), c = PW.createCanvas(W, H), x = PW.ctx2d(c), img = x.createImageData(W, H), d = img.data;
    const maxF = Math.min(o.maxFreq || b.sampleRate / 2, b.sampleRate / 2), fmin = 20;
    const col = (t) => {
      if (o.palette === 'mono') { const v = t * 255; return [v, v, v]; }
      if (o.palette === 'ocean') return [20 + 40 * t, 30 + 200 * t * t, 60 + 190 * Math.sqrt(t)];
      return [Math.min(255, 30 + 400 * t), Math.max(0, Math.min(255, 500 * (t - 0.35))), Math.max(0, Math.min(255, t < 0.25 ? 300 * t : 600 * (t - 0.8)))];
    };
    for (let yy = 0; yy < H; yy++) {
      const fr = 1 - yy / (H - 1);
      const f = o.log ? fmin * Math.pow(maxF / fmin, fr) : fr * maxF;
      const k = Math.min(sp.bins - 1, Math.max(0, Math.round(f / (b.sampleRate / 2) * sp.bins)));
      for (let xx = 0; xx < W; xx++) {
        const t = clamp((sp.data[xx * sp.bins + k] - floor) / -floor, 0, 1), cc = col(t), i = (yy * W + xx) * 4;
        d[i] = cc[0]; d[i + 1] = cc[1]; d[i + 2] = cc[2]; d[i + 3] = 255;
      }
    }
    x.putImageData(img, 0, 0);
    c.maxFreq = maxF; c.log = !!o.log;
    return c;
  };

  /* ------------------------------------------------------------------ *
   * UI pieces
   * ------------------------------------------------------------------ */
  PW.addStyle('audio-kit', `
    .ak-card { display: grid; gap: 10px; }
    .ak-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px; }
    .ak-head h3 { margin: 0; font-size: 15px; overflow-wrap: anywhere; }
    .ak-meta { color: var(--muted); font-size: 12.5px; font-family: var(--mono); }
    .ak-wave { display: block; width: 100%; height: 120px; border-radius: 12px; background: var(--paper-2); touch-action: none; cursor: crosshair; }
    .ak-wave.small { height: 84px; cursor: default; }
    .ak-card audio { width: 100%; height: 40px; }
    .ak-note { margin: 0; font-size: 13px; color: var(--muted); }
    .ak-sum { margin: 0; font-size: 13.5px; }
    .ak-sum b { font-weight: 650; }
    .ak-kv { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    .ak-kv th { text-align: left; font-weight: 550; color: var(--muted); padding: 6px 10px 6px 0; width: 42%; vertical-align: top; }
    .ak-kv td { padding: 6px 0; font-family: var(--mono); font-size: 13px; overflow-wrap: anywhere; }
    .ak-kv tr + tr th, .ak-kv tr + tr td { border-top: 1px solid var(--line); }
    .ak-list { display: grid; gap: 8px; }
    .ak-item { display: grid; grid-template-columns: auto 1fr auto; gap: 10px; align-items: center; padding: 8px 10px; border: 1px solid var(--line); border-radius: 12px; background: #fff; }
    .ak-item .n { font-family: var(--mono); color: var(--muted); font-size: 12px; }
    .ak-item .nm { min-width: 0; } .ak-item .nm b { display: block; font-size: 13.5px; font-weight: 550; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ak-item .nm span { font-size: 12px; color: var(--muted); font-family: var(--mono); }
    .ak-item .ops { display: flex; gap: 4px; }
    .ak-play { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .ak-big { font: 650 clamp(34px, 7vw, 56px)/1.05 var(--display, system-ui); letter-spacing: -.02em; margin: 0; }
    .ak-big small { font-size: .4em; color: var(--muted); font-weight: 500; margin-left: 4px; }
    .ak-busy { opacity: .55; transition: opacity .2s; }
  `);

  /** A <audio> player that shows `blob`; .set(blob) swaps it. */
  K.player = function () {
    const a = h('audio', { controls: true, preload: 'metadata' });
    let url = null;
    a.set = (blob) => { if (url) URL.revokeObjectURL(url); url = blob ? URL.createObjectURL(blob) : null; if (url) a.src = url; else a.removeAttribute('src'); };
    return a;
  };
  /** Play a buffer once through Web Audio (for generators). Returns a stop() function. */
  K.play = function (b, loop) {
    const ac = K.context(); if (!ac) { PW.toast('This browser cannot play sound here.', 'error'); return () => {}; }
    if (ac.state === 'suspended' && ac.resume) ac.resume();
    const ab = ac.createBuffer(b.channels.length, Math.max(1, K.len(b)), b.sampleRate);
    b.channels.forEach((c, i) => { if (ab.copyToChannel) ab.copyToChannel(c, i); else ab.getChannelData(i).set(c); });
    const src = ac.createBufferSource(); src.buffer = ab; src.loop = !!loop; src.connect(ac.destination); src.start();
    let stopped = false;
    const stop = () => { if (stopped) return; stopped = true; try { src.stop(); } catch (e) { /* already */ } src.disconnect(); };
    src.onended = () => { stopped = true; if (stop.onend) stop.onend(); };
    return stop;
  };
  K.describe = (b) => K.fmtTime(K.duration(b), true) + ' · ' + (b.sampleRate / 1000).toFixed(1).replace(/\.0$/, '') + ' kHz · ' + (b.channels.length === 1 ? 'mono' : b.channels.length === 2 ? 'stereo' : b.channels.length + ' channels');
  K.ACCEPT = 'audio/*,video/*,.wav,.mp3,.m4a,.aac,.ogg,.oga,.opus,.flac,.webm,.mp4,.mov,.m4v,.weba,.caf,.aif,.aiff';

  /** A short sample: a little tune with a quiet gap, so every tool has something to show. */
  K.sampleBuffer = function () {
    const sr = 22050, notes = [[523.25, 0.3], [659.25, 0.3], [783.99, 0.3], [0, 0.9], [659.25, 0.3], [523.25, 0.5]];
    const parts = notes.map(([f, d]) => (f ? K.fade(K.tone({ type: 'triangle', freq: f, dur: d, vol: 0.55, sampleRate: sr, stereo: true, freqR: f * 1.002, fade: 0.03 }), 0, 0.12, 'exp') : K.make(sr, 2, d * sr)));
    return K.join(parts, 0, 0);
  };
  K.sampleFile = () => new File([K.encodeWav(K.sampleBuffer(), 16)], 'sample-tune.wav', { type: 'audio/wav' });

  /** Waveform canvas sized to its box (device pixels), redrawn on resize. */
  K.waveCanvas = function (cls, draw) {
    const c = PW.createCanvas(900, 120); c.className = 'ak-wave' + (cls ? ' ' + cls : '');
    const fit = () => { const r = c.getBoundingClientRect ? c.getBoundingClientRect() : null, d = Math.min(2, window.devicePixelRatio || 1); if (r && r.width) { const w = Math.round(r.width * d), hh = Math.round(r.height * d); if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; } } draw(); };
    c.redraw = fit;
    if (window.ResizeObserver) new ResizeObserver(() => fit()).observe(c);
    return c;
  };

  /**
   * K.tool(spec): an audio file in, settings, WAV out.
   * spec = {
   *   id, title, hint, icon,
   *   multiple: false,          // several files in a list (joiner)
   *   select: false,            // drag on the waveform to pick a stretch of time (o.sel = [start, end] seconds)
   *   defaults, controls,       // ui.panel settings, remembered between visits
   *   process(buf, o, api) -> buf | { buf, note }   // multiple: process(list, o, api)
   *   output: 'audio' | 'none', // 'none' for tools that only show something
   *   view(api)                 // add custom cards to api.main (shown above the result)
   *   update(api)               // redraw custom views after a load or a change
   *   suffix: '-edited', summary(api) -> string, note: 'a line under the settings'
   * }
   */
  K.tool = function (spec) {
    return {
      mountWait: spec.mountWait || 300,
      mount(root) {
        const o = Object.assign({}, spec.defaults || {}, PW.store.get('opts:' + spec.id, {}));
        if (!o.bits) o.bits = 16;
        const save = PW.debounce(() => PW.store.set('opts:' + spec.id, o), 300);
        const api = { o, spec, list: [], buf: null, out: null, name: 'audio', main: null, refresh: () => run(), redrawInput: () => inWave && inWave.redraw() };
        let inWave, inPlayer, outWave, outPlayer, sumEl, metaEl, titleEl, panel, dl, listEl, outCard, gen = 0, outBlob = null;

        function selOf() { return spec.select && api.buf ? o.sel || [0, K.duration(api.buf)] : null; }
        const sh = PW.shell(root, {
          mode: 'file', multiple: !!spec.multiple, accept: K.ACCEPT, title: spec.title, icon: spec.icon || 'audio-lines', stage: false,
          hint: spec.hint || 'MP3, WAV, M4A, OGG, FLAC, or a video’s sound. Nothing is uploaded.',
          chooseLabel: spec.multiple ? 'Choose audio files' : 'Choose an audio file', sampleLabel: 'or try a sample',
          onSample: () => sh.load([K.sampleFile()]),
          onReady(sh) {
            api.main = sh.main;
            if (sh.ws.reset && sh.ws.reset.lastChild) sh.ws.reset.lastChild.textContent = spec.multiple ? 'Start over' : 'New file';
            titleEl = h('h3'); metaEl = h('span', { class: 'ak-meta' });
            const inCard = h('div', { class: 'out-card ak-card' }, h('div', { class: 'ak-head' }, titleEl, metaEl));
            if (spec.multiple) {
              listEl = h('div', { class: 'ak-list' });
              const add = h('button', { type: 'button', class: 'btn btn-soft btn-sm' }, PW.icon('plus', 15), 'Add files');
              add.addEventListener('click', async () => { const f = await PW.ui.pickFiles({ multiple: true, accept: K.ACCEPT }); if (f.length) sh.load(f); });
              inCard.append(listEl, h('div', null, add));
            } else {
              inWave = K.waveCanvas('', () => K.drawWave(inWave, api.buf, { sel: selOf(), split: true }));
              inPlayer = K.player();
              inCard.append(inWave, inPlayer);
              if (spec.select) { inCard.appendChild(h('p', { class: 'ak-note' }, 'Drag across the waveform to pick the part you want, or type the times in the settings.')); dragSelect(); }
            }
            sh.main.appendChild(inCard);
            if (spec.view) spec.view(api);
            if (spec.output !== 'none') {
              outWave = K.waveCanvas('small', () => K.drawWave(outWave, api.out, { split: true, color: '#2f7a64' }));
              outPlayer = K.player(); sumEl = h('p', { class: 'ak-sum' });
              outCard = h('div', { class: 'out-card ak-card' }, h('div', { class: 'ak-head' }, h('h3', null, spec.resultTitle || 'Result')), sumEl, outWave, outPlayer);
              sh.main.appendChild(outCard);
            }
            const ctrls = (spec.controls || []).slice();
            if (spec.select) ctrls.unshift({ type: 'section', label: 'Part of the file' }, { type: 'custom', render: (s, set) => selFields(), sync: (el) => el.sync && el.sync() });
            if (ctrls.length) { panel = PW.ui.panel(ctrls, o, (k) => { save(); if (k !== 'bits') run(); else bytesNote(); }); sh.panelBody.appendChild(panel); }
            if (spec.note) sh.panelBody.appendChild(h('p', { class: 'panel-note' }, spec.note));
            if (spec.output !== 'none') {
              const bitsPanel = PW.ui.panel([{ type: 'seg', key: 'bits', label: 'WAV quality', options: [[16, '16-bit'], [24, '24-bit'], [32, '32-bit float']] }], o, () => { save(); bytesNote(); });
              dl = h('button', { type: 'button', class: 'btn btn-primary btn-block btn-download' }, PW.icon('download', 18), h('span', null, 'Download WAV'));
              dl.addEventListener('click', download);
              api.sizeEl = h('span', { class: 'est mono' });
              sh.footer.appendChild(h('div', { class: 'export' }, h('div', { class: 'export-head' }, h('span', null, 'Export'), api.sizeEl), bitsPanel, h('div', { class: 'export-actions' }, dl)));
            } else if (spec.footer) spec.footer(api, sh.footer);
          },
          async onLoad(files) { await open(files); },
          onReset() { api.list = []; api.buf = api.out = null; o.sel = null; },
        });
        api.shell = sh;

        function selFields() {
          const mk = (k, label) => {
            const inp = h('input', { type: 'text', class: 'input', inputmode: 'decimal', id: 'ak-' + k + '-' + spec.id });
            inp.addEventListener('change', () => {
              const v = parseTime(inp.value), d = api.buf ? K.duration(api.buf) : 0, s = selOf() || [0, d];
              if (v == null) { inp.value = K.fmtTime(s[k === 'a' ? 0 : 1], true); return; }
              const ns = k === 'a' ? [clamp(v, 0, s[1]), s[1]] : [s[0], clamp(v, s[0], d)];
              o.sel = ns; save(); inWave.redraw(); run(); wrap.sync();
            });
            return [h('div', { class: 'field' }, h('label', { class: 'field-label', for: inp.id }, h('span', null, label)), inp), inp];
          };
          const [fa, ia] = mk('a', 'Start'), [fz, iz] = mk('z', 'End');
          const all = h('button', { type: 'button', class: 'btn btn-ghost btn-sm' }, 'Whole file');
          all.addEventListener('click', () => { o.sel = null; save(); inWave.redraw(); run(); wrap.sync(); });
          const wrap = h('div', { class: 'ak-sel' }, h('div', { class: 'field-row', style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' } }, fa, fz), all);
          wrap.sync = () => { const s = selOf(); if (s) { ia.value = K.fmtTime(s[0], true); iz.value = K.fmtTime(s[1], true); } };
          api.syncSel = wrap.sync;
          return wrap;
        }
        function dragSelect() {
          let a = null;
          const at = (e) => { const r = inWave.getBoundingClientRect(); return clamp((e.clientX - r.left) / (r.width || 1), 0, 1) * K.duration(api.buf); };
          inWave.addEventListener('pointerdown', (e) => { if (!api.buf) return; a = at(e); o.sel = [a, a]; inWave.setPointerCapture && inWave.setPointerCapture(e.pointerId); inWave.redraw(); });
          inWave.addEventListener('pointermove', (e) => { if (a == null) return; const b = at(e); o.sel = [Math.min(a, b), Math.max(a, b)]; inWave.redraw(); if (api.syncSel) api.syncSel(); });
          const end = () => { if (a == null) return; a = null; if (o.sel && o.sel[1] - o.sel[0] < 0.02) o.sel = null; save(); inWave.redraw(); if (api.syncSel) api.syncSel(); run(); };
          inWave.addEventListener('pointerup', end); inWave.addEventListener('pointercancel', end);
        }
        function parseTime(s) {
          s = String(s).trim(); if (!s) return null;
          const parts = s.split(':').map(Number); if (parts.some((x) => !isFinite(x))) return null;
          return parts.reduce((acc, x) => acc * 60 + x, 0);
        }
        api.parseTime = parseTime;

        async function open(files) {
          const my = ++gen;
          for (const f of files) {
            try {
              if (titleEl) titleEl.textContent = 'Reading ' + (f.name || 'file') + '…';
              const b = await K.decode(f);
              if (my !== gen && !spec.multiple) return;
              api.list.push({ file: f, name: f.name || 'audio', buf: b });
            } catch (e) { PW.toast(e.message, 'error'); }
          }
          if (!spec.multiple) api.list = api.list.slice(-1);
          if (!api.list.length) { titleEl.textContent = 'Nothing could be read'; return; }
          const first = api.list[api.list.length - 1];
          api.buf = spec.multiple ? null : first.buf; api.name = PW.baseName(first.name);
          if (!spec.multiple) { o.sel = null; if (api.syncSel) api.syncSel(); }
          paintInput(); if (spec.update) spec.update(api); await run();
        }
        api.open = open;
        function paintInput() {
          if (spec.multiple) {
            titleEl.textContent = api.list.length + (api.list.length === 1 ? ' file' : ' files');
            metaEl.textContent = K.fmtTime(api.list.reduce((a, x) => a + K.duration(x.buf), 0), true) + ' in all';
            PW.clear(listEl);
            api.list.forEach((it, i) => {
              const up = h('button', { type: 'button', class: 'icon-btn', title: 'Move up', disabled: i === 0 }, PW.icon('arrow-up', 15));
              const down = h('button', { type: 'button', class: 'icon-btn', title: 'Move down', disabled: i === api.list.length - 1 }, PW.icon('arrow-down', 15));
              const rm = h('button', { type: 'button', class: 'icon-btn', title: 'Remove' }, PW.icon('x', 15));
              up.addEventListener('click', () => { api.list.splice(i - 1, 0, api.list.splice(i, 1)[0]); paintInput(); run(); });
              down.addEventListener('click', () => { api.list.splice(i + 1, 0, api.list.splice(i, 1)[0]); paintInput(); run(); });
              rm.addEventListener('click', () => { api.list.splice(i, 1); paintInput(); run(); });
              listEl.appendChild(h('div', { class: 'ak-item' }, h('span', { class: 'n' }, i + 1), h('div', { class: 'nm' }, h('b', null, it.name), h('span', null, K.describe(it.buf))), h('div', { class: 'ops' }, up, down, rm)));
            });
            return;
          }
          titleEl.textContent = api.list[0].name; metaEl.textContent = K.describe(api.buf);
          inWave.redraw();
          inPlayer.set(api.list[0].file);
        }
        const run = PW.debounce(async () => {
          if (!api.main) return;
          if (spec.update) spec.update(api);
          if (spec.output === 'none') return;
          const my = ++gen;
          if (spec.multiple ? !api.list.length : !api.buf) { api.out = null; outCard.hidden = true; return; }
          outCard.hidden = false; outCard.classList.add('ak-busy'); sumEl.textContent = 'Working…';
          await PW.sleep(16);
          try {
            let input = spec.multiple ? api.list.map((x) => x.buf) : api.buf;
            const s = selOf();
            api.selStart = 0;
            if (s && !spec.wholeFile && !spec.multiple) { input = K.slice(input, s[0] * input.sampleRate, s[1] * input.sampleRate); api.selStart = s[0]; }
            const r = await spec.process(input, o, api);
            if (my !== gen) return;
            const out = r && r.channels ? r : r && r.buf;
            api.out = out; api.note = r && r.note;
            outBlob = K.encodeWav(out, 16);
            outPlayer.set(outBlob); outWave.redraw();
            sumEl.textContent = (spec.summary ? spec.summary(api) : '') || (api.note || '') || K.describe(out);
            bytesNote();
          } catch (e) { sumEl.textContent = ''; PW.toast(e.message || String(e), 'error'); }
          outCard.classList.remove('ak-busy');
          if (api.onRun) api.onRun();
        }, 220);
        api.run = async () => { run(); await PW.sleep(260); while (outCard && outCard.classList.contains('ak-busy')) await PW.sleep(30); };
        function bytesNote() { if (api.sizeEl && api.out) api.sizeEl.textContent = PW.formatBytes(44 + K.len(api.out) * api.out.channels.length * (o.bits >> 3)); }
        function download() {
          if (!api.out) { PW.toast('Open a file first.', 'error'); return; }
          PW.download(K.encodeWav(api.out, o.bits), api.name + (typeof spec.suffix === 'function' ? spec.suffix(o) : spec.suffix || '-edited') + '.wav');
        }
        api.download = download;
        api.load = (files, sample) => sh.load(files && files.length ? files : [K.sampleFile()]);
        api.set = (k, v) => { o[k] = v; if (panel) panel.refresh(); run(); };
        return api;
      },
    };
  };

  /**
   * K.gen(spec): tools that make sound from settings (tone, noise, sweep, keypad tones, metronome, binaural beats).
   * spec = { id, icon, defaults, controls, render(o) -> buf (what is downloaded, and played when there is no live()),
   *          live(o, ac, out) -> { update(o), stop() } (optional: sound that follows the settings while it plays),
   *          loop: false, readout(o) -> [big, small], name(o) -> file name, note }
   */
  K.gen = function (spec) {
    return {
      mount(root) {
        const o = Object.assign({}, spec.defaults || {}, PW.store.get('opts:' + spec.id, {}));
        if (!o.bits) o.bits = 16;
        const save = PW.debounce(() => PW.store.set('opts:' + spec.id, o), 300);
        const api = { o, playing: false };
        let big, small, playBtn, stopFn = null, liveH = null, panel, wave, sizeEl, wavBuf = null;
        const paint = () => {
          if (spec.readout) { const r = spec.readout(o); PW.clear(big).append(r[0], r[1] ? h('small', null, r[1]) : null); small.textContent = r[2] || ''; }
          wavBuf = null; wave.redraw();
          if (sizeEl) { const b = buf(); sizeEl.textContent = PW.formatBytes(44 + K.len(b) * b.channels.length * (o.bits >> 3)); }
        };
        const buf = () => wavBuf || (wavBuf = spec.render(o));
        function setBtn() { PW.clear(playBtn).append(PW.icon(api.playing ? 'square' : 'play', 18), h('span', null, api.playing ? 'Stop' : 'Play')); playBtn.classList.toggle('btn-primary', !api.playing); playBtn.classList.toggle('btn-soft', api.playing); }
        function stop() { if (liveH) { liveH.stop(); liveH = null; } if (stopFn) { const f = stopFn; stopFn = null; f(); } api.playing = false; if (playBtn) setBtn(); }
        function play() {
          stop();
          const ac = K.context(); if (!ac) { PW.toast('This browser cannot play sound here. You can still download the WAV.', 'error'); return; }
          if (ac.state === 'suspended' && ac.resume) ac.resume();
          if (spec.live) liveH = spec.live(o, ac, ac.destination);
          else { stopFn = K.play(buf(), spec.loop && spec.loop(o)); stopFn.onend = () => { stopFn = null; api.playing = false; setBtn(); }; }
          api.playing = true; setBtn();
        }
        api.play = play; api.stop = stop;
        PW.shell(root, {
          start: true, stage: false, panelTitle: spec.panelTitle || 'Sound',
          onReady(sh) {
            big = h('p', { class: 'ak-big' }); small = h('p', { class: 'ak-note' });
            playBtn = h('button', { type: 'button', class: 'btn btn-primary btn-lg' });
            playBtn.addEventListener('click', () => (api.playing ? stop() : play()));
            setBtn();
            wave = K.waveCanvas('small', () => { const b = buf(), max = Math.min(K.len(b), Math.round(b.sampleRate * (spec.previewSec || 0.02))); K.drawWave(wave, b, { split: true, color: '#e0552e', e: spec.previewSec ? max : undefined }); });
            const card = h('div', { class: 'out-card ak-card' }, big, small, h('div', { class: 'ak-play' }, playBtn, spec.extraButtons ? spec.extraButtons(api) : null), wave,
              h('p', { class: 'ak-note' }, spec.note || 'Start low and turn the volume up slowly. On an iPhone, sound from this page follows the ring and silent switch.'));
            sh.main.appendChild(card);
            if (spec.view) { const v = spec.view(api, sh.main); if (v) sh.main.appendChild(v); }
            panel = PW.ui.panel(spec.controls, o, (k) => { if (spec.onChange && spec.onChange(o, k)) panel.refresh(); save(); paint(); if (api.playing) { if (liveH && liveH.update) liveH.update(o); else if (!spec.live) play(); } });
            sh.panelBody.appendChild(panel);
            const bitsPanel = PW.ui.panel([{ type: 'seg', key: 'bits', label: 'WAV quality', options: [[16, '16-bit'], [24, '24-bit'], [32, '32-bit float']] }], o, () => { save(); paint(); });
            const dl = h('button', { type: 'button', class: 'btn btn-primary btn-block btn-download' }, PW.icon('download', 18), h('span', null, 'Download WAV'));
            dl.addEventListener('click', api.download);
            sizeEl = h('span', { class: 'est mono' });
            sh.footer.appendChild(h('div', { class: 'export' }, h('div', { class: 'export-head' }, h('span', null, 'Export'), sizeEl), bitsPanel, h('div', { class: 'export-actions' }, dl)));
            paint();
            const watch = setInterval(() => { if (!document.body.contains(root)) { clearInterval(watch); stop(); } }, 1000);
          },
        });
        api.download = () => PW.download(K.encodeWav(buf(), o.bits), (spec.name ? spec.name(o) : spec.id) + '.wav');
        api.buffer = () => buf();
        api.set = (k, v) => { o[k] = v; panel.refresh(); paint(); };
        api.load = async () => {};
        return api;
      },
    };
  };
  /** Live oscillators: o.freq / o.freqR / o.type / o.vol. Returns { update(o), stop() }. */
  K.liveOsc = function (ac, dest, o, stereo) {
    const g = ac.createGain(); g.gain.value = 0; g.connect(dest);
    const mk = () => { const x = ac.createOscillator(); x.type = o.type || 'sine'; return x; };
    const L = mk(), R = stereo ? mk() : null;
    if (stereo) { const m = ac.createChannelMerger(2); L.connect(m, 0, 0); R.connect(m, 0, 1); m.connect(g); } else L.connect(g);
    const set = (o2) => {
      const t = ac.currentTime;
      L.type = o2.type || 'sine'; L.frequency.setTargetAtTime(o2.freq, t, 0.01);
      if (R) { R.type = o2.type || 'sine'; R.frequency.setTargetAtTime(o2.freqR, t, 0.01); }
      g.gain.setTargetAtTime(o2.vol, t, 0.02);
    };
    L.start(); if (R) R.start(); set(o);
    return { update: set, stop() { const t = ac.currentTime; g.gain.setTargetAtTime(0, t, 0.015); setTimeout(() => { try { L.stop(); if (R) R.stop(); } catch (e) { /* done */ } g.disconnect(); }, 120); } };
  };

  /** The wrapper each audio tool uses so the kit loads only when the tool opens. */
  K.mountWith = (root, specFn) => {
    const ready = Promise.resolve(PW.audioKit.tool(specFn(PW.audioKit)).mount(root));
    return { load: async (f, s) => (await ready).load(f, s), ready };
  };
  /** Mount a tool for a self-test with a WAV file, wait for the result. */
  K.mountForTest = async (t, def, file) => {
    const host = t.document.createElement('div'); t.document.body.appendChild(host);
    const outer = def.mount(host), api = outer.ready ? await outer.ready : outer;
    await api.load(file ? [].concat(file) : null);
    await api.run();
    return { host, api, done: () => host.remove() };
  };
  /** Bytes of a Blob (for tests). */
  K.wavOf = async (blob) => K.decodeWav(await blob.arrayBuffer());
})(window.PW);
