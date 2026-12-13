/* Shared code for the video tools and the recorders (PW.videoKit).
 *
 * No big video library: the browser plays the video, a canvas grabs its frames,
 * and the browser's own recorder (MediaRecorder) writes the new file. That keeps the
 * site small enough to work offline on a phone. The catch: making a new video file
 * runs in real time (a 30 second clip takes about 30 seconds) and the tab has to stay
 * open and in front while it runs. Chrome, Edge and Firefox write WebM (newer Chrome
 * also MP4); Safari writes MP4.
 *
 * Sound for a new video is decoded with tools/_audio-kit.js and played into the
 * recording next to the picture, so it never has to come out of the speakers.
 */
(function (PW) {
  'use strict';
  const h = PW.h;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const V = PW.videoKit = {};
  const AUDIO_KIT = 'tools/_audio-kit.js';

  V.ACCEPT = 'video/*,.mp4,.m4v,.mov,.webm,.mkv,.ogv,.3gp';

  /* ------------------------------------------------------------------ *
   * Small helpers
   * ------------------------------------------------------------------ */
  V.fmtTime = function (s, tenths) {
    if (!isFinite(s)) return '–';
    s = Math.max(0, s);
    const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
    const sec = tenths ? ss.toFixed(1).padStart(4, '0') : String(Math.floor(ss)).padStart(2, '0');
    return (hh ? hh + ':' + String(mm).padStart(2, '0') : mm) + ':' + sec;
  };
  /** "1:23.5", "83.5" or "1:02:03" -> seconds, or null. */
  V.parseTime = function (str) {
    const p = String(str || '').trim().replace(',', '.').split(':');
    if (!p[0] && p.length === 1) return null;
    let s = 0;
    for (const x of p) { if (!/^\d*\.?\d*$/.test(x) || x === '.') return null; s = s * 60 + (+x || 0); }
    return s;
  };
  V.fmtBytes = (n) => (n >= 1073741824 ? (n / 1073741824).toFixed(2) + ' GB' : n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  V.even = (n) => Math.max(2, Math.round(n / 2) * 2);
  V.base = (name) => (name || 'video').replace(/\.[^.]+$/, '') || 'video';
  const once = (el, ev, ms) => new Promise((res) => {
    let t = 0;
    const done = (ok) => { el.removeEventListener(ev, on); clearTimeout(t); res(ok); };
    const on = () => done(true);
    el.addEventListener(ev, on);
    t = setTimeout(() => done(false), ms || 5000);
  });

  /* ------------------------------------------------------------------ *
   * Opening a video
   * ------------------------------------------------------------------ */
  function cantPlay(file) {
    const e = PW.extOf ? PW.extOf(file.name || '') : '';
    if (/^(mkv|avi|wmv|flv)$/i.test(e)) return 'This browser can’t play .' + e + ' files. Most phones and browsers play MP4, MOV and WebM.';
    return 'This browser can’t play this video. It may use a format it doesn’t support, such as HEVC (H.265) in Chrome or Firefox, or VP9 in an older Safari. An MP4 (H.264) file plays everywhere.';
  }
  function makeVideo(url) {
    const v = document.createElement('video');
    v.muted = true; v.defaultMuted = true; v.playsInline = true;
    v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); v.setAttribute('webkit-playsinline', '');
    v.preload = 'auto';
    if (url) v.src = url;
    return v;
  }
  /** Open a video file. Resolves { video, url, file, duration, width, height, close() }. */
  V.open = function (file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file), v = makeVideo();
      let done = false;
      const fail = (msg) => { if (done) return; done = true; clearTimeout(tm); v.removeAttribute('src'); try { v.load(); } catch (e) { /* ignore */ } URL.revokeObjectURL(url); reject(new Error(msg)); };
      const tm = setTimeout(() => fail('This video took too long to open. ' + cantPlay(file)), 25000);
      v.addEventListener('error', () => fail(cantPlay(file)));
      v.addEventListener('loadedmetadata', async () => {
        if (done) return;
        // Files from a browser recorder often report no length until you seek to the end.
        if (!isFinite(v.duration) || !v.duration) {
          v.currentTime = 1e7;
          await once(v, 'durationchange', 4000);
          v.currentTime = 0; await once(v, 'seeked', 3000);
        }
        if (!v.videoWidth) { await once(v, 'loadeddata', 3000); }
        if (!v.videoWidth) return fail('This file has no picture. For a sound file, use the audio tools.');
        // iPhone Safari only decodes a frame after play or a seek.
        if (v.readyState < 2) { try { await v.play(); } catch (e) { /* ignore */ } v.pause(); }
        if (v.readyState < 2) await once(v, 'loadeddata', 4000);
        clearTimeout(tm); done = true;
        resolve({
          video: v, url, file, duration: v.duration || 0, width: v.videoWidth, height: v.videoHeight,
          close() { v.pause(); v.removeAttribute('src'); try { v.load(); } catch (e) { /* ignore */ } URL.revokeObjectURL(url); },
        });
      });
      v.src = url;
      try { v.load(); } catch (e) { /* ignore */ }
    });
  };
  /** Seek and wait until the frame is there. */
  V.seek = function (v, t) {
    return new Promise((res) => {
      t = clamp(t, 0, Math.max(0, (v.duration || 0) - 0.001));
      if (Math.abs(v.currentTime - t) < 1e-4 && v.readyState >= 2) return res();
      let tm = 0;
      const done = () => { v.removeEventListener('seeked', done); clearTimeout(tm); res(); };
      tm = setTimeout(done, 5000);
      v.addEventListener('seeked', done);
      v.currentTime = t;
    }).then(() => PW.nextFrame ? PW.nextFrame() : null);
  };

  /* ------------------------------------------------------------------ *
   * Size, crop, turn and draw
   * ------------------------------------------------------------------ */
  /** o: { crop:{x,y,w,h} (0..1), rotate 0|90|180|270, height (target, 0 = same), width, maxSide }.
   *  Returns the output size, both numbers even. */
  V.outSize = function (vw, vh, o) {
    o = o || {};
    const c = o.crop || { x: 0, y: 0, w: 1, h: 1 };
    let w = vw * c.w, hh = vh * c.h;
    if ((o.rotate || 0) % 180) { const t = w; w = hh; hh = t; }
    let s = 1;
    if (o.width) s = o.width / w;
    else if (o.height) s = o.height / hh;
    if (o.maxSide) s = Math.min(s, o.maxSide / Math.max(w, hh));
    if (!o.upscale) s = Math.min(s, 1);
    return { width: V.even(w * s), height: V.even(hh * s) };
  };
  /** Draw the current frame into ctx (W x H) with crop, turn and flip. */
  V.drawFrame = function (ctx, v, W, H, o) {
    o = o || {};
    const vw = v.videoWidth || v.width, vh = v.videoHeight || v.height, c = o.crop || { x: 0, y: 0, w: 1, h: 1 };
    const rot = ((o.rotate || 0) % 360 + 360) % 360;
    ctx.save();
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    ctx.translate(W / 2, H / 2);
    if (rot) ctx.rotate(rot * Math.PI / 180);
    if (o.flipH || o.flipV) ctx.scale(o.flipH ? -1 : 1, o.flipV ? -1 : 1);
    const rw = rot % 180 ? H : W, rh = rot % 180 ? W : H;
    try { ctx.drawImage(v, c.x * vw, c.y * vh, c.w * vw, c.h * vh, -rw / 2, -rh / 2, rw, rh); } catch (e) { /* a frame not ready yet */ }
    ctx.restore();
  };
  V.grab = function (v, W, H, o) {
    const c = PW.createCanvas(W, H);
    V.drawFrame(PW.ctx2d(c), v, W, H, o);
    return c;
  };
  /** Evenly spread times: { start, end, count } or { start, end, every }. */
  V.times = function (start, end, o) {
    const span = Math.max(0, end - start), out = [];
    if (o.every) { for (let t = start; t < end - 1e-6 && out.length < (o.max || 2000); t += o.every) out.push(+t.toFixed(4)); if (!out.length) out.push(start); return out; }
    const n = Math.max(1, Math.round(o.count || 1));
    for (let i = 0; i < n; i++) out.push(+(start + span * (n === 1 ? 0.5 : (i + 0.5) / n)).toFixed(4));
    return out;
  };
  /** Grab frames at the given times. */
  V.frames = async function (v, times, W, H, o, onProgress, isStale) {
    const out = [];
    for (let i = 0; i < times.length; i++) {
      if (isStale && isStale()) return null;
      await V.seek(v, times[i]);
      out.push(V.grab(v, W, H, o));
      if (onProgress) onProgress((i + 1) / times.length);
    }
    return out;
  };

  /* ------------------------------------------------------------------ *
   * What the browser can record
   * ------------------------------------------------------------------ */
  const VIDEO_TYPES = [
    ['mp4', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2'], ['mp4', 'video/mp4;codecs=avc1,mp4a.40.2'], ['mp4', 'video/mp4;codecs=avc1'], ['mp4', 'video/mp4'],
    ['webm', 'video/webm;codecs=vp9,opus'], ['webm', 'video/webm;codecs=vp8,opus'], ['webm', 'video/webm'],
  ];
  const AUDIO_TYPES = [
    ['m4a', 'audio/mp4;codecs=mp4a.40.2'], ['m4a', 'audio/mp4'], ['webm', 'audio/webm;codecs=opus'], ['webm', 'audio/webm'], ['ogg', 'audio/ogg;codecs=opus'],
  ];
  const supported = (mime) => { try { return typeof MediaRecorder !== 'undefined' && (!MediaRecorder.isTypeSupported || MediaRecorder.isTypeSupported(mime)); } catch (e) { return false; } };
  V.hasRecorder = () => typeof MediaRecorder !== 'undefined';
  V.canEncode = () => V.hasRecorder() && typeof HTMLCanvasElement !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream;
  /** Best type for 'mp4', 'webm' or '' (any). Returns { ext, mime } or null. */
  V.pickType = function (want, audioOnly) {
    if (!V.hasRecorder()) return null;
    for (const [ext, mime] of audioOnly ? AUDIO_TYPES : VIDEO_TYPES) if ((!want || want === ext) && supported(mime)) return { ext, mime };
    return want ? V.pickType('', audioOnly) : null;
  };
  /** The video formats this browser can write: ['mp4', 'webm'], ['webm'] … */
  V.formats = () => ['mp4', 'webm'].filter((e) => { const p = V.pickType(e); return p && p.ext === e; });
  V.formatOptions = () => { const f = V.formats(); return (f.length ? f : ['webm']).map((e) => [e, e.toUpperCase()]); };
  V.whyNot = () => 'This browser can’t make video files. Chrome, Edge, Firefox and Safari 14.1 or newer can.';

  /* ------------------------------------------------------------------ *
   * Sound for a new video
   * ------------------------------------------------------------------ */
  /** Decode the sound of `file` between start and end, changed by `rate`. null when it has none. */
  V.audioOf = async function (file, start, end, rate, keepPitch, duration) {
    if (duration && duration > 40 * 60) return null; // too much memory on a phone
    await PW.loadScript(AUDIO_KIT);
    const K = PW.audioKit;
    let b;
    try { b = await K.decode(file); } catch (e) { return null; }
    if (!b || !K.len(b)) return null;
    b = K.slice(b, start * b.sampleRate, end * b.sampleRate);
    if (rate && Math.abs(rate - 1) > 1e-3) b = keepPitch ? K.stretch(b, rate) : K.resample(b, rate);
    return b;
  };

  /* ------------------------------------------------------------------ *
   * Making a new video (real time)
   * ------------------------------------------------------------------ */
  /**
   * o: { start, end, rate, keepPitch, crop, rotate, flipH, flipV, height, width, maxSide, fps, vbps, abps, audio, format, preview (element to show the canvas in) }
   * Resolves { blob, ext, mime, width, height, hasAudio, seconds }.
   */
  V.reencode = async function (file, o, onProgress, isStale) {
    if (!V.canEncode()) throw new Error(V.whyNot());
    const type = V.pickType(o.format || '');
    if (!type) throw new Error(V.whyNot());
    const AC = window.AudioContext || window.webkitAudioContext;
    // Make the audio context while the press still counts, so Safari lets it run.
    const actx = o.audio !== false && AC ? new AC() : null;
    if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
    const src = await V.open(file), v = src.video;
    const start = clamp(o.start || 0, 0, src.duration), end = clamp(o.end == null ? src.duration : o.end, start, src.duration);
    const rate = o.rate || 1, span = Math.max(0.05, end - start);
    const size = V.outSize(src.width, src.height, o), W = size.width, H = size.height;
    const canvas = PW.createCanvas(W, H), ctx = PW.ctx2d(canvas);
    if (o.preview) { PW.clear(o.preview); canvas.className = 'vk-live'; o.preview.appendChild(canvas); }
    const fps = o.fps || 30;
    const stream = canvas.captureStream(fps);
    let asrc = null;
    if (actx) {
      const b = await V.audioOf(file, start, end, rate, o.keepPitch, src.duration);
      if (b) {
        const dest = actx.createMediaStreamDestination();
        const ab = actx.createBuffer(b.channels.length, b.channels[0].length, b.sampleRate);
        b.channels.forEach((c, i) => (ab.copyToChannel ? ab.copyToChannel(c, i) : ab.getChannelData(i).set(c)));
        asrc = actx.createBufferSource(); asrc.buffer = ab; asrc.connect(dest);
        dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      }
    }
    const opts = { mimeType: type.mime, videoBitsPerSecond: o.vbps || Math.round(W * H * fps * 0.12) };
    if (asrc) opts.audioBitsPerSecond = o.abps || 128000;
    let rec;
    try { rec = new MediaRecorder(stream, opts); } catch (e) { delete opts.mimeType; rec = new MediaRecorder(stream, opts); }
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const stopped = new Promise((r) => { rec.onstop = r; });
    try {
      await V.seek(v, start);
      V.drawFrame(ctx, v, W, H, o);
      v.playbackRate = rate;
      if (actx && actx.state === 'suspended') await actx.resume().catch(() => {});
      rec.start(1000);
      try { await v.play(); } catch (e) { throw new Error('The browser stopped the video from playing. Tap the button again and keep this tab open.'); }
      if (asrc) asrc.start();
      await new Promise((resolve, reject) => {
        let last = -1, still = 0, over = false;
        const finish = (err) => { if (over) return; over = true; clearInterval(dog); v.removeEventListener('ended', onEnd); err ? reject(err) : resolve(); };
        const onEnd = () => finish();
        v.addEventListener('ended', onEnd);
        const dog = setInterval(() => {
          if (v.currentTime === last && !document.hidden) { if (++still >= 8) finish(new Error('The video stopped playing part way. Try again, or try a shorter part.')); }
          else still = 0;
          last = v.currentTime;
        }, 1000);
        const tick = () => {
          if (over) return;
          V.drawFrame(ctx, v, W, H, o);
          const t = v.currentTime;
          if (onProgress) onProgress(clamp((t - start) / span, 0, 1));
          if (t >= end - 0.01 || v.ended) return finish();
          if (isStale && isStale()) return finish(new Error('stale'));
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    } finally {
      v.pause();
      if (asrc) { try { asrc.stop(); } catch (e) { /* ignore */ } }
      if (rec.state !== 'inactive') rec.stop();
      await stopped;
      stream.getTracks().forEach((t) => t.stop());
      if (actx && actx.close) actx.close().catch(() => {});
      src.close();
    }
    const mime = (rec.mimeType || type.mime).split(';')[0];
    return { blob: new Blob(chunks, { type: mime }), ext: /mp4/.test(mime) ? 'mp4' : 'webm', mime, width: W, height: H, hasAudio: !!asrc, seconds: span / rate };
  };

  /* ------------------------------------------------------------------ *
   * GIF from frames
   * ------------------------------------------------------------------ */
  /** frames: canvases of one size. o: { colors, delay (ms), loop (true) }. */
  V.gifFrom = async function (frames, o, onProgress, isStale) {
    const gifenc = await PW.lib('gifenc');
    const enc = gifenc.GIFEncoder(), W = frames[0].width, H = frames[0].height;
    const delay = Math.max(20, Math.round((o.delay || 100) / 10) * 10);
    for (let i = 0; i < frames.length; i++) {
      if (isStale && isStale()) return null;
      const g = PW.ctx2d(frames[i], true).getImageData(0, 0, W, H).data, d = new Uint8Array(g.buffer, g.byteOffset, g.length);
      const pal = gifenc.quantize(d, clamp(o.colors || 256, 2, 256));
      enc.writeFrame(gifenc.applyPalette(d, pal), W, H, { palette: pal, delay, repeat: o.loop === false ? -1 : 0 });
      if (onProgress) { onProgress((i + 1) / frames.length); if (i % 4 === 3) await PW.nextFrame(); }
    }
    enc.finish();
    return new Blob([enc.bytes()], { type: 'image/gif' });
  };

  /* ------------------------------------------------------------------ *
   * Reading an MP4 or MOV header (for the inspector)
   * ------------------------------------------------------------------ */
  const CODECS = { avc1: 'H.264', avc3: 'H.264', hvc1: 'H.265 (HEVC)', hev1: 'H.265 (HEVC)', av01: 'AV1', vp09: 'VP9', vp08: 'VP8', mp4v: 'MPEG-4 Part 2', mp4a: 'AAC', opus: 'Opus', Opus: 'Opus', 'ac-3': 'Dolby Digital (AC-3)', 'ec-3': 'Dolby Digital Plus', alac: 'Apple Lossless', fLaC: 'FLAC', lpcm: 'PCM', sowt: 'PCM', twos: 'PCM', 'apcn': 'ProRes 422', apch: 'ProRes 422 HQ', apcs: 'ProRes 422 LT', apco: 'ProRes 422 Proxy', ap4h: 'ProRes 4444', jpeg: 'Motion JPEG', 'mjpa': 'Motion JPEG' };
  V.codecName = (fourcc) => CODECS[fourcc] || fourcc;
  /** Parse the boxes of an MP4/MOV (only the header parts are read). Resolves info or null. */
  V.mp4Info = async function (file) {
    const read = async (a, b) => new Uint8Array(await file.slice(a, b).arrayBuffer());
    const u32 = (d, i) => ((d[i] << 24) >>> 0) + (d[i + 1] << 16) + (d[i + 2] << 8) + d[i + 3];
    const u64 = (d, i) => u32(d, i) * 4294967296 + u32(d, i + 4);
    const s4 = (d, i) => String.fromCharCode(d[i], d[i + 1], d[i + 2], d[i + 3]);
    let pos = 0, ftyp = null, moov = null, guard = 0;
    const size = file.size;
    while (pos + 8 <= size && guard++ < 200) {
      const hd = await read(pos, pos + 16);
      let len = u32(hd, 0); const type = s4(hd, 4); let hl = 8;
      if (len === 1) { len = u64(hd, 8); hl = 16; } else if (len === 0) len = size - pos;
      if (len < 8 || !/^[\x20-\x7e]{4}$/.test(type)) break;
      if (type === 'ftyp') ftyp = await read(pos + 8, pos + Math.min(len, 64));
      if (type === 'moov') { if (len > 64 * 1048576) return null; moov = await read(pos + hl, pos + len); break; }
      pos += len;
    }
    if (!moov) return null;
    const info = { brand: ftyp ? s4(ftyp, 0).trim() : '', tracks: [] };
    const kids = (d, a, b, fn) => { let i = a; while (i + 8 <= b) { let n = u32(d, i); const t = s4(d, i + 4); let hl = 8; if (n === 1) { n = u64(d, i + 8); hl = 16; } if (n < 8 || i + n > b) n = b - i; fn(t, i + hl, i + n); i += n; } };
    const matrixAngle = (d, i) => { const a = (u32(d, i) | 0) / 65536, b = (u32(d, i + 4) | 0) / 65536; return ((Math.round(Math.atan2(b, a) * 180 / Math.PI) % 360) + 360) % 360; };
    kids(moov, 0, moov.length, (t, a, b) => {
      if (t === 'mvhd') {
        const v1 = moov[a] === 1, c = a + 4;
        const created = v1 ? u64(moov, c) : u32(moov, c), ts = u32(moov, c + (v1 ? 16 : 8)), du = v1 ? u64(moov, c + 20) : u32(moov, c + 12);
        info.timescale = ts; info.duration = ts ? du / ts : 0;
        if (created > 0) info.created = new Date((created - 2082844800) * 1000);
      }
      if (t === 'trak') {
        const tr = {};
        const walk = (a2, b2) => kids(moov, a2, b2, (t2, x, y) => {
          if (t2 === 'tkhd') {
            const v1 = moov[x] === 1, c = x + 4 + (v1 ? 32 : 20) + 8 + 8;
            tr.rotation = matrixAngle(moov, c);
            tr.width = u32(moov, c + 36) / 65536; tr.height = u32(moov, c + 40) / 65536;
          } else if (t2 === 'mdhd') {
            const v1 = moov[x] === 1, c = x + 4;
            tr.timescale = u32(moov, c + (v1 ? 16 : 8)); tr.mdur = v1 ? u64(moov, c + 20) : u32(moov, c + 12);
            const lang = (moov[c + (v1 ? 28 : 16)] << 8) | moov[c + (v1 ? 29 : 17)];
            const L = String.fromCharCode(((lang >> 10) & 31) + 96, ((lang >> 5) & 31) + 96, (lang & 31) + 96);
            if (/^[a-z]{3}$/.test(L) && L !== 'und') tr.language = L;
          } else if (t2 === 'hdlr') tr.kind = s4(moov, x + 8);
          else if (t2 === 'stsd') {
            const e = x + 8; tr.codec = s4(moov, e + 4);
            if (tr.kind === 'vide') { tr.codedW = (moov[e + 32] << 8) | moov[e + 33]; tr.codedH = (moov[e + 34] << 8) | moov[e + 35]; }
            if (tr.kind === 'soun') { tr.channels = (moov[e + 24] << 8) | moov[e + 25]; tr.sampleRate = u32(moov, e + 32) / 65536; }
          } else if (t2 === 'stts') {
            let n = 0; const cnt = u32(moov, x + 4);
            for (let k = 0; k < cnt && x + 8 + k * 8 + 8 <= y; k++) n += u32(moov, x + 8 + k * 8);
            tr.samples = n;
          } else if (t2 === 'stsz') tr.sampleCount = u32(moov, x + 8);
          else if (/^(mdia|minf|stbl|edts)$/.test(t2)) walk(x, y);
        });
        walk(a, b);
        if (tr.timescale && tr.mdur) tr.duration = tr.mdur / tr.timescale;
        if (tr.kind === 'vide' && tr.samples && tr.duration) tr.fps = tr.samples / tr.duration;
        info.tracks.push(tr);
      }
    });
    return info;
  };

  /* ------------------------------------------------------------------ *
   * Recording a live stream
   * ------------------------------------------------------------------ */
  /** A recorder with pause and a clock. type from V.pickType. */
  V.recorder = function (stream, type, opts) {
    const o = Object.assign({}, opts || {});
    if (type && type.mime) o.mimeType = type.mime;
    let rec;
    try { rec = new MediaRecorder(stream, o); } catch (e) { delete o.mimeType; rec = new MediaRecorder(stream, o); }
    const chunks = []; let t0 = 0, paused = 0, pausedAt = 0;
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const stopped = new Promise((r) => { rec.onstop = r; });
    const R = {
      rec,
      get state() { return rec.state; },
      start() { chunks.length = 0; t0 = performance.now(); paused = 0; rec.start(1000); },
      pause() { if (rec.state === 'recording') { rec.pause(); pausedAt = performance.now(); } },
      resume() { if (rec.state === 'paused') { rec.resume(); paused += performance.now() - pausedAt; } },
      elapsed() { return t0 ? ((rec.state === 'paused' ? pausedAt : performance.now()) - t0 - paused) / 1000 : 0; },
      async stop() {
        if (rec.state !== 'inactive') rec.stop();
        await stopped;
        const mime = (rec.mimeType || (type && type.mime) || 'video/webm').split(';')[0];
        return new Blob(chunks, { type: mime });
      },
    };
    return R;
  };
  V.extFor = (mime) => (/mp4/.test(mime) ? (/^audio/.test(mime) ? 'm4a' : 'mp4') : /ogg/.test(mime) ? 'ogg' : 'webm');
  /** A live level meter for an audio stream: returns { el, stop() }. */
  V.meter = function (stream) {
    const el = h('div', { class: 'vk-meter', role: 'meter', 'aria-label': 'Input level', 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('span'));
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || !stream || !stream.getAudioTracks().length) { el.hidden = true; return { el, stop() {} }; }
    const ctx = new AC(), an = ctx.createAnalyser(); an.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(an);
    const d = new Float32Array(an.fftSize); let run = true;
    const bar = el.firstChild;
    const loop = () => {
      if (!run) return;
      an.getFloatTimeDomainData(d);
      let p = 0; for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i]));
      const v = clamp(Math.round((1 + Math.log10(p + 1e-4) / 3) * 100), 0, 100);
      bar.style.width = v + '%'; el.setAttribute('aria-valuenow', v);
      requestAnimationFrame(loop);
    };
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    loop();
    return { el, stop() { run = false; ctx.close().catch(() => {}); } };
  };

  /* ------------------------------------------------------------------ *
   * Styles
   * ------------------------------------------------------------------ */
  PW.addStyle('video-kit', `
    .vk-card { display: grid; gap: 10px; }
    .vk-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px; }
    .vk-head h3 { margin: 0; font-size: 15px; overflow-wrap: anywhere; }
    .vk-meta { color: var(--muted); font-size: 12.5px; font-family: var(--mono); }
    .vk-player { position: relative; background: #000; border-radius: 12px; overflow: hidden; display: grid; place-items: center; }
    .vk-player video, .vk-player canvas, .vk-player img { display: block; max-width: 100%; max-height: min(62vh, 560px); width: auto; height: auto; }
    .vk-live { max-width: 100%; max-height: min(50vh, 420px); border-radius: 12px; background: #000; display: block; margin: 0 auto; }
    .vk-note { margin: 0; font-size: 13px; color: var(--muted); }
    .vk-warn { margin: 0; font-size: 13px; color: var(--warn, #a15c00); }
    .vk-sum { margin: 0; font-size: 13.5px; }
    .vk-sum b { font-weight: 650; }
    .vk-trim { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .vk-trim .field { min-width: 0; }
    .vk-trim .btn { margin-top: 6px; }
    .vk-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 8px; }
    .vk-grid figure { margin: 0; display: grid; gap: 4px; }
    .vk-grid canvas, .vk-grid img { width: 100%; height: auto; border-radius: 8px; background: #000; display: block; }
    .vk-grid figcaption { font-family: var(--mono); font-size: 11.5px; color: var(--muted); display: flex; justify-content: space-between; align-items: center; gap: 4px; }
    .vk-facts { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    .vk-facts th { text-align: left; font-weight: 550; color: var(--muted); padding: 6px 10px 6px 0; vertical-align: top; width: 40%; }
    .vk-facts td { padding: 6px 0; font-family: var(--mono); font-size: 12.5px; overflow-wrap: anywhere; }
    .vk-facts tr + tr th, .vk-facts tr + tr td { border-top: 1px solid var(--line); }
    .vk-facts .vk-sec th { color: var(--ink); font-weight: 650; padding-top: 14px; }
    .vk-meter { height: 8px; border-radius: 99px; background: var(--line); overflow: hidden; }
    .vk-meter span { display: block; height: 100%; width: 0; background: var(--accent, #2f7a64); transition: width 60ms linear; }
    .vk-rec-bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    .vk-clock { font-family: var(--mono); font-size: 22px; font-weight: 600; min-width: 5ch; }
    .vk-dot { width: 10px; height: 10px; border-radius: 50%; background: #c0392b; display: inline-block; margin-right: 6px; }
    .vk-dot.off { background: var(--line); }
    .vk-mirror { transform: scaleX(-1); }
    .vk-crop { position: absolute; border: 2px solid #fff; box-shadow: 0 0 0 9999px rgba(0,0,0,.45); pointer-events: none; }
  `);

  /* ------------------------------------------------------------------ *
   * A tool that takes one video: preview, part to use, settings, a button that makes the result.
   * spec: { id, title, icon, hint, defaults, controls(api) -> panel schema, trim, note, button, buttonIcon,
   *         run(api, progress, isStale) -> { blob, name, kind:'video'|'image'|'zip'|'gif', show? , summary? },
   *         view(api), onOpen(api), onChange(api, key), footer(api, el), output ('none') }
   * api: { o, src (V.open result), file, sel [a,b], main, preview (video el), result (el), run(), download(), progress }
   * ------------------------------------------------------------------ */
  V.tool = function (spec) {
    return {
      mount(root) {
        const o = Object.assign({}, spec.defaults || {}, PW.store.get('opts:' + spec.id, {}));
        const save = PW.debounce(() => PW.store.set('opts:' + spec.id, o), 300);
        const api = { o, spec, src: null, file: null, sel: null, result: null, busy: false };
        let titleEl, metaEl, preview, outCard, outBody, sumEl, btn, dl, progress, panel, warnEl, gen = 0, last = null, trimSync = null;
        api.selOf = () => api.sel || [0, api.src ? api.src.duration : 0];
        const sh = PW.shell(root, {
          mode: 'file', multiple: false, accept: V.ACCEPT, title: spec.title, icon: spec.icon || 'film', stage: false, sample: false,
          hint: spec.hint || 'MP4, MOV, WebM or any video this browser can play. Nothing is uploaded.',
          chooseLabel: 'Choose a video',
          onReady(s) {
            api.main = s.main;
            if (s.ws.reset && s.ws.reset.lastChild) s.ws.reset.lastChild.textContent = 'New video';
            titleEl = h('h3'); metaEl = h('span', { class: 'vk-meta' });
            preview = makeVideo(); preview.controls = true; preview.muted = false; preview.removeAttribute('muted');
            api.preview = preview;
            api.stage = h('div', { class: 'vk-player' }, preview);
            const inCard = h('div', { class: 'out-card vk-card' }, h('div', { class: 'vk-head' }, titleEl, metaEl), api.stage);
            s.main.appendChild(inCard);
            api.inCard = inCard;
            if (spec.view) spec.view(api);
            if (spec.output !== 'none') {
              sumEl = h('p', { class: 'vk-sum' }); outBody = h('div', { class: 'vk-out' });
              outCard = h('div', { class: 'out-card vk-card', hidden: true }, h('div', { class: 'vk-head' }, h('h3', null, spec.resultTitle || 'Result')), outBody, sumEl);
              s.main.appendChild(outCard);
            }
            const ctrls = [];
            if (spec.trim) ctrls.push({ type: 'section', label: 'Part of the video' }, { type: 'custom', render: () => trimFields(), sync: (el) => el.sync && el.sync() });
            ctrls.push(...(typeof spec.controls === 'function' ? spec.controls(api) : spec.controls || []));
            if (ctrls.length) { panel = PW.ui.panel(ctrls, o, (k) => { save(); if (spec.onChange) spec.onChange(api, k); stale(); }); s.panelBody.appendChild(panel); api.panel = panel; }
            if (spec.note) s.panelBody.appendChild(h('p', { class: 'panel-note' }, typeof spec.note === 'function' ? spec.note() : spec.note));
            if (spec.output !== 'none') {
              warnEl = h('p', { class: 'vk-warn', hidden: true });
              btn = h('button', { type: 'button', class: 'btn btn-soft btn-block' }, PW.icon(spec.buttonIcon || 'play', 17), h('span', null, spec.button || 'Make it'));
              btn.addEventListener('click', () => run());
              dl = h('button', { type: 'button', class: 'btn btn-primary btn-block btn-download', disabled: true }, PW.icon('download', 18), h('span', null, 'Download'));
              dl.addEventListener('click', () => download());
              progress = PW.ui.progress(); api.progress = progress;
              api.sizeEl = h('span', { class: 'est mono' });
              const box = h('div', { class: 'export' }, h('div', { class: 'export-head' }, h('span', null, 'Export'), api.sizeEl), warnEl, btn, progress, dl);
              s.footer.appendChild(box);
              if (spec.footer) spec.footer(api, box);
            } else if (spec.footer) spec.footer(api, s.footer);
          },
          async onLoad(files) { if (files && files[0]) await open(files[0]); },
          onReset() { if (api.src) api.src.close(); api.src = api.file = api.sel = last = null; gen++; },
        });
        api.shell = sh;

        function trimFields() {
          const mk = (k, label) => {
            const inp = h('input', { type: 'text', class: 'input', inputmode: 'decimal', id: 'vk-' + k + '-' + spec.id, placeholder: '0:00.0' });
            inp.addEventListener('change', () => {
              const v = V.parseTime(inp.value), d = api.src ? api.src.duration : 0, s = api.selOf();
              if (v == null) { wrap.sync(); return; }
              api.sel = k === 'a' ? [clamp(v, 0, s[1]), s[1]] : [s[0], clamp(v, s[0], d)];
              wrap.sync(); stale();
            });
            const now = h('button', { type: 'button', class: 'btn btn-ghost btn-sm' }, 'Use the time shown');
            now.addEventListener('click', () => {
              const t = preview.currentTime || 0, s = api.selOf();
              api.sel = k === 'a' ? [Math.min(t, s[1]), s[1]] : [s[0], Math.max(t, s[0])];
              wrap.sync(); stale();
            });
            return [h('div', { class: 'field' }, h('label', { class: 'field-label', for: inp.id }, h('span', null, label)), inp, now), inp];
          };
          const [fa, ia] = mk('a', 'Start'), [fz, iz] = mk('z', 'End');
          const all = h('button', { type: 'button', class: 'btn btn-ghost btn-sm' }, 'Whole video');
          all.addEventListener('click', () => { api.sel = null; wrap.sync(); stale(); });
          const lenEl = h('p', { class: 'vk-note' });
          const wrap = h('div', null, h('div', { class: 'vk-trim' }, fa, fz), h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', marginTop: '6px' } }, all, lenEl));
          wrap.sync = () => { const s = api.selOf(); ia.value = V.fmtTime(s[0], true); iz.value = V.fmtTime(s[1], true); lenEl.textContent = 'Length ' + V.fmtTime(s[1] - s[0], true); };
          trimSync = wrap.sync;
          return wrap;
        }
        function stale() {
          gen++;
          if (dl) dl.disabled = !last;
          if (spec.estimate && api.sizeEl) api.sizeEl.textContent = api.src ? spec.estimate(api) : '';
          if (spec.update) spec.update(api);
        }
        api.stale = stale;
        async function open(file) {
          if (api.src) api.src.close();
          api.file = file; api.sel = null; last = null; gen++;
          titleEl.textContent = file.name || 'video'; metaEl.textContent = 'Opening…';
          if (outCard) outCard.hidden = true;
          try { api.src = await V.open(file); }
          catch (e) { metaEl.textContent = ''; api.src = null; PW.toast ? PW.toast(e.message) : null; titleEl.textContent = e.message; return; }
          preview.src = api.src.url;
          metaEl.textContent = V.fmtTime(api.src.duration, true) + ' · ' + api.src.width + '×' + api.src.height + ' · ' + V.fmtBytes(file.size || 0);
          if (trimSync) trimSync();
          if (warnEl) {
            const why = spec.needsEncoder && !V.canEncode() ? V.whyNot() : '';
            warnEl.textContent = why; warnEl.hidden = !why; if (btn) btn.disabled = !!why;
          }
          if (spec.onOpen) await spec.onOpen(api);
          if (trimSync) trimSync();
          stale();
        }
        async function run() {
          if (!api.src || api.busy) return;
          const my = ++gen; api.busy = true; btn.disabled = true; dl.disabled = true;
          const isStale = () => my !== gen;
          progress.set(0, spec.working || 'Working…');
          try {
            const r = await spec.run(api, (v, text) => progress.set(v, text || (spec.working || 'Working…') + ' ' + Math.round(v * 100) + '%'), isStale);
            if (!r || isStale()) return;
            last = r; showResult(r);
            progress.set(1, 'Done'); progress.done();
            dl.disabled = false;
          } catch (e) {
            if (e && e.message === 'stale') { progress.done(); return; }
            progress.set(0, e && e.message ? e.message : 'Something went wrong.');
          } finally { api.busy = false; btn.disabled = !!(spec.needsEncoder && !V.canEncode()); }
        }
        function showResult(r) {
          PW.clear(outBody); outCard.hidden = false;
          if (r.show) outBody.appendChild(r.show);
          else if (r.kind === 'video') { const v = makeVideo(URL.createObjectURL(r.blob)); v.controls = true; v.muted = false; outBody.appendChild(h('div', { class: 'vk-player' }, v)); }
          else if (r.kind === 'gif' || r.kind === 'image') { const im = h('img', { src: URL.createObjectURL(r.blob), alt: 'Result' }); outBody.appendChild(h('div', { class: 'vk-player' }, im)); }
          sumEl.textContent = '';
          if (r.summary) sumEl.append(r.summary);
          if (r.blob) sumEl.append((r.summary ? ' ' : '') + 'File size ' + V.fmtBytes(r.blob.size) + '.');
          if (api.sizeEl && r.blob) api.sizeEl.textContent = V.fmtBytes(r.blob.size);
        }
        function download() { if (last && last.blob) PW.download(last.blob, last.name); }
        Object.assign(api, {
          run, download, open,
          load: async (files) => { if (files && files.length) await sh.load(files); },
          last: () => last,
        });
        return api;
      },
    };
  };
  /** Common result names. */
  V.outName = (api, suffix, ext) => V.base(api.file && api.file.name) + (suffix || '') + '.' + ext;
  /** Panel rows for the output size. */
  V.sizeControl = (key) => ({ type: 'select', key: key || 'height', label: 'Size', options: [[0, 'Same as the video'], [2160, '4K (2160p)'], [1440, '1440p'], [1080, '1080p'], [720, '720p'], [480, '480p'], [360, '360p'], [240, '240p']] });
  V.formatControl = () => ({ type: 'seg', key: 'format', label: 'Format', options: V.formatOptions() });
  V.encodeNote = 'Making a video plays it through once, so it takes about as long as the part you picked. Keep this tab open and in front until it’s done.';

  /* ------------------------------------------------------------------ *
   * A recorder tool (screen, voice, camera).
   * spec: { id, icon, intro, defaults, controls, audioOnly, unsupported() -> message or '',
   *         getStream(o) -> { stream, done() }, mirror(o), extra(api, box) }
   * ------------------------------------------------------------------ */
  V.mediaError = function (e, what) {
    const n = e && e.name;
    if (n === 'NotAllowedError' || n === 'SecurityError') return what === 'screen' ? 'Screen sharing was cancelled or blocked. Press Start and pick a screen, window or tab to share.' : 'Access to the ' + what + ' was blocked. Allow it for this page in your browser settings, then press Start again.';
    if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'No ' + what + ' was found.';
    if (n === 'NotReadableError' || n === 'AbortError') return 'The ' + what + ' is busy. Close other apps that use it, then try again.';
    return 'Recording could not start here. ' + ((e && e.message) || '');
  };
  V.recTool = function (spec) {
    return {
      mount(root) {
        const o = Object.assign({}, spec.defaults || {}, PW.store.get('opts:' + spec.id, {}));
        const save = PW.debounce(() => PW.store.set('opts:' + spec.id, o), 300);
        const api = { o, spec, blob: null, name: '', state: 'idle' };
        let live, clock, dot, stateEl, startBtn, pauseBtn, stopBtn, msgEl, outCard, outBody, sumEl, dl, recR = null, got = null, meter = null, tick = 0, panel;
        const typeOf = () => (spec.audioOnly ? V.pickType(o.format || '', true) : V.pickType(o.format || ''));
        function setState(st) {
          api.state = st;
          const rec = st === 'recording' || st === 'paused';
          startBtn.hidden = rec; pauseBtn.hidden = !rec; stopBtn.hidden = !rec;
          pauseBtn.lastChild.textContent = st === 'paused' ? 'Resume' : 'Pause';
          dot.classList.toggle('off', st !== 'recording');
          stateEl.textContent = st === 'recording' ? 'Recording' : st === 'paused' ? 'Paused' : st === 'starting' ? 'Starting…' : api.blob ? 'Recorded' : 'Ready';
          if (panel) panel.querySelectorAll('input,select,button').forEach((el) => { el.disabled = rec || st === 'starting'; });
        }
        function cleanup() {
          clearInterval(tick); tick = 0;
          if (meter) { meter.stop(); meter = null; }
          if (got) { got.stream.getTracks().forEach((t) => t.stop()); if (got.done) got.done(); got = null; }
          PW.clear(live);
        }
        async function start() {
          const why = spec.unsupported ? spec.unsupported() : '';
          if (why) { msgEl.textContent = why; msgEl.hidden = false; return; }
          msgEl.hidden = true; setState('starting');
          try { got = await spec.getStream(o); }
          catch (e) { got = null; msgEl.textContent = V.mediaError(e, spec.what || 'device'); msgEl.hidden = false; setState('idle'); return; }
          const stream = got.stream;
          if (!spec.audioOnly && stream.getVideoTracks().length) {
            const v = makeVideo(); v.srcObject = stream; v.autoplay = true; v.className = spec.mirror && spec.mirror(o) ? 'vk-live vk-mirror' : 'vk-live';
            live.appendChild(v); try { await v.play(); } catch (e) { /* the picture shows once it can */ }
          }
          if (stream.getAudioTracks().length) { meter = V.meter(stream); live.appendChild(meter.el); }
          stream.getTracks().forEach((t) => t.addEventListener('ended', () => { if (api.state === 'recording' || api.state === 'paused') stop(); }));
          const type = typeOf();
          const opts = spec.audioOnly ? { audioBitsPerSecond: +o.abps || 128000 } : { videoBitsPerSecond: +o.vbps || 5000000, audioBitsPerSecond: 128000 };
          recR = V.recorder(stream, type, opts);
          recR.start(); setState('recording');
          tick = setInterval(() => { clock.textContent = V.fmtTime(recR.elapsed()); }, 250);
        }
        async function stop() {
          if (!recR) return;
          const r = recR; recR = null;
          const secs = r.elapsed();
          const blob = await r.stop();
          cleanup();
          clock.textContent = V.fmtTime(secs);
          const ext = V.extFor(blob.type || '');
          api.blob = blob; api.name = (spec.base || spec.id) + '-' + new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-') + '.' + ext;
          setState('done');
          PW.clear(outBody); outCard.hidden = false;
          const url = URL.createObjectURL(blob);
          if (spec.audioOnly) { const a = h('audio', { controls: true, src: url }); a.style.width = '100%'; outBody.appendChild(a); }
          else { const v = makeVideo(url); v.controls = true; v.muted = false; outBody.appendChild(h('div', { class: 'vk-player' }, v)); }
          sumEl.textContent = V.fmtTime(secs, true) + ' · ' + ext.toUpperCase() + ' · ' + V.fmtBytes(blob.size) + '. It stays on this device until you download it.';
          dl.disabled = false;
          if (spec.onDone) spec.onDone(api);
        }
        PW.shell(root, {
          start: true, stage: false, panelTitle: 'Recording',
          onReady(sh) {
            api.main = sh.main;
            live = h('div', { class: 'vk-card' });
            clock = h('span', { class: 'vk-clock' }, '0:00'); dot = h('span', { class: 'vk-dot off' }); stateEl = h('span', { class: 'vk-meta' }, 'Ready');
            startBtn = h('button', { type: 'button', class: 'btn btn-primary btn-lg' }, PW.icon(spec.icon || 'circle', 18), h('span', null, spec.startLabel || 'Start recording'));
            pauseBtn = h('button', { type: 'button', class: 'btn btn-soft', hidden: true }, PW.icon('pause', 16), h('span', null, 'Pause'));
            stopBtn = h('button', { type: 'button', class: 'btn btn-primary', hidden: true }, PW.icon('square', 16), h('span', null, 'Stop'));
            startBtn.addEventListener('click', start);
            pauseBtn.addEventListener('click', () => { if (!recR) return; if (recR.state === 'paused') { recR.resume(); setState('recording'); } else { recR.pause(); setState('paused'); } });
            stopBtn.addEventListener('click', stop);
            msgEl = h('p', { class: 'vk-warn', hidden: true, role: 'status' });
            api.startBtn = startBtn; api.msgEl = msgEl;
            sh.main.appendChild(h('div', { class: 'out-card vk-card' },
              h('div', { class: 'vk-head' }, h('h3', null, h('span', null, dot), spec.heading || 'Recorder'), stateEl),
              h('p', { class: 'vk-note' }, spec.intro || ''), live,
              h('div', { class: 'vk-rec-bar' }, clock, startBtn, pauseBtn, stopBtn), msgEl));
            sumEl = h('p', { class: 'vk-sum' }); outBody = h('div');
            outCard = h('div', { class: 'out-card vk-card', hidden: true }, h('div', { class: 'vk-head' }, h('h3', null, 'Your recording')), outBody, sumEl);
            sh.main.appendChild(outCard);
            const ctrls = (spec.controls || []).slice();
            const fmts = spec.audioOnly ? [['m4a', 'M4A'], ['webm', 'WebM'], ['ogg', 'OGG']].filter(([e]) => { const p = V.pickType(e, true); return p && p.ext === e; }) : V.formatOptions();
            if (fmts.length > 1) ctrls.push({ type: 'seg', key: 'format', label: 'Format', options: fmts });
            if (ctrls.length) { panel = PW.ui.panel(ctrls, o, () => save()); sh.panelBody.appendChild(panel); }
            if (spec.note) sh.panelBody.appendChild(h('p', { class: 'panel-note' }, spec.note));
            dl = h('button', { type: 'button', class: 'btn btn-primary btn-block btn-download', disabled: true }, PW.icon('download', 18), h('span', null, 'Download'));
            dl.addEventListener('click', () => { if (api.blob) PW.download(api.blob, api.name); });
            const box = h('div', { class: 'export' }, h('div', { class: 'export-head' }, h('span', null, 'Export')), dl);
            sh.footer.appendChild(box);
            if (spec.extra) spec.extra(api, box);
            const why = spec.unsupported ? spec.unsupported() : '';
            if (why) { msgEl.textContent = why; msgEl.hidden = false; startBtn.disabled = true; }
            setState('idle');
            const watch = setInterval(() => { if (!document.body.contains(root)) { clearInterval(watch); if (recR) { recR.stop(); recR = null; } cleanup(); } }, 1000);
          },
        });
        api.start = start; api.stop = stop; api.load = async () => {};
        /** Open the recording in another tool. */
        api.openIn = (id) => { if (!api.blob) return; PW.handoff = [new File([api.blob], api.name, { type: api.blob.type })]; location.hash = '#/t/' + id; };
        return api;
      },
    };
  };
  V.noRecorder = () => (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia ? 'Recording needs a secure page (https) and a recent browser.' : !V.hasRecorder() ? 'This browser can’t record. Chrome, Edge, Firefox and Safari 14.1 or newer can.' : '');

  /** Mount a video tool in a test and return its api. */
  V.mountForTest = async (t, def) => {
    const host = t.document.createElement('div'); t.document.body.appendChild(host);
    const outer = def.mount(host), api = outer.ready ? await outer.ready : outer;
    return { host, api, done: () => host.remove() };
  };
  V.mountWith = (root, specFn) => {
    const ready = Promise.resolve(V.tool(specFn(V)).mount(root));
    return { load: async (f) => (await ready).load(f), ready };
  };
})(window.PW);
