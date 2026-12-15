/* Video Compressor: make a video file smaller by lowering its size and quality. Uses tools/_video-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_video-kit.js';
  const BPP = { small: 0.05, medium: 0.09, high: 0.15 };

  /** Settings for V.reencode from the panel. */
  const encOpts = (V, api) => ({ height: +api.o.height || 0, format: api.o.format, audio: api.o.audio !== false, abps: api.o.quality === 'small' ? 64000 : 128000 });
  const spec = (V) => ({
    id: 'video-compress', title: 'Drop a video to make it smaller', icon: 'file-video', trim: false, needsEncoder: true,
    defaults: { quality: 'medium', height: 720, format: V.formats()[0] || 'webm', audio: true },
    controls: () => [{ type: 'seg', key: 'quality', label: 'Quality', options: [['small', 'Smallest'], ['medium', 'Balanced'], ['high', 'Sharper']] }, V.sizeControl(), V.formatControl(), { type: 'toggle', key: 'audio', label: 'Keep the sound' }],
    note: V.encodeNote,
    button: 'Make it smaller', buttonIcon: 'clapperboard', working: 'Making the video…',
    estimate: (api) => { const e = encOpts(V, api), s = api.selOf(), sz = V.outSize(api.src.width, api.src.height, e), fps = e.fps || 30;
      const secs = (s[1] - s[0]) / (e.rate || 1), bits = (e.vbps || sz.width * sz.height * fps * BPP[api.o.quality || 'medium']) + (e.audio === false ? 0 : 128000);
      return sz.width + '×' + sz.height + ' · about ' + V.fmtBytes(bits * secs / 8); },
    
    async run(api, progress, isStale) {
      const s = api.selOf(), e = encOpts(V, api);
      if (!api.live) { api.live = PW.h('div', { class: 'out-card vk-card' }, PW.h('div', { class: 'vk-head' }, PW.h('h3', null, 'Recording the new video'), PW.h('span', { class: 'vk-meta' }, 'keep this tab open'))); api.main.appendChild(api.live); }
      api.live.hidden = false;
      const box = PW.h('div'); PW.clear(api.live); api.live.append(PW.h('div', { class: 'vk-head' }, PW.h('h3', null, 'Recording the new video'), PW.h('span', { class: 'vk-meta' }, 'keep this tab open')), box);
      const sz = V.outSize(api.src.width, api.src.height, e), fps = e.fps || 30;
      e.vbps = e.vbps || Math.round(sz.width * sz.height * fps * BPP[api.o.quality || 'medium']);
      try {
        const r = await V.reencode(api.file, Object.assign({ start: s[0], end: s[1], preview: box }, e), (v) => progress(v, 'Making the video… ' + Math.round(v * 100) + '%'), isStale);
        const g = PW.notBigger(r.blob, api.file);
        if (g.kept) return { blob: g.blob, kind: 'video', name: api.file.name, summary: 'This video was already as small as these settings can make it, so your original (' + V.fmtBytes(api.file.size) + ') is kept unchanged. Try Smallest or a lower size.' };
        return { blob: r.blob, kind: 'video', name: V.outName(api, '-small', r.ext), summary: 'From ' + V.fmtBytes(api.file.size) + ' to ' + V.fmtBytes(r.blob.size) + ' (' + Math.max(1, Math.round(100 - r.blob.size / api.file.size * 100)) + '% smaller).' };
      } finally { api.live.hidden = true; }
    },
  });
  PW.define('video-compress', {
    needsVideo: true,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.videoKit.mountWith(root, spec).ready);
      return { load: async (f) => (await ready).load(f), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const V = PW.videoKit, out = [];
      const m = await V.mountForTest(t, this), api = m.api, doc = t.document;
      const choose = Array.from(m.host.querySelectorAll('button')).find((b) => /Choose a video/.test(b.textContent));
      out.push({ name: 'shows a Choose a video button', ok: !!choose });
      const fake = { width: 1920, height: 1080, duration: 10 };
      api.src = fake;
      api.o.height = 720; api.o.quality = 'small';
      const e = (await PW.loadScript(KIT), null);
      const sz = V.outSize(1920, 1080, { height: 720 });
      out.push({ name: '1080p becomes 1280×720 at 720p', ok: sz.width === 1280 && sz.height === 720, info: sz.width + 'x' + sz.height });
      const big = V.outSize(1280, 720, { height: 1080 });
      out.push({ name: 'it never makes a video bigger', ok: big.width === 1280 && big.height === 720 });
      const odd = V.outSize(641, 361, {});
      out.push({ name: 'sizes are even numbers, which video encoders need', ok: odd.width % 2 === 0 && odd.height % 2 === 0 });
      api.src = null; m.done();
      return out;
    },
  });
})(window.PW);
