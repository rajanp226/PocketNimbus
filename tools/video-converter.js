/* Video Converter: turn a video into MP4 or WebM. Uses tools/_video-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_video-kit.js';
  const BPP = { small: 0.05, medium: 0.09, high: 0.15 };

  /** Settings for V.reencode from the panel. */
  const encOpts = (V, api) => ({ format: api.o.format, fps: +api.o.fps || 30 });
  const spec = (V) => ({
    id: 'video-converter', title: 'Drop a video to convert it', icon: 'file-video', trim: false, needsEncoder: true,
    defaults: { quality: 'high', format: V.formats()[0] || 'webm', fps: 30 },
    controls: () => [V.formatControl(), { type: 'seg', key: 'quality', label: 'Quality', options: [['small', 'Smaller'], ['medium', 'Balanced'], ['high', 'Sharper']] }, { type: 'seg', key: 'fps', label: 'Frames per second', options: [[24, '24'], [30, '30'], [60, '60']] }],
    note: V.encodeNote + ' This browser can make ' + V.formats().map((f) => f.toUpperCase()).join(' and ') + (V.formats().length ? '.' : 'no video files.'),
    button: 'Convert', buttonIcon: 'clapperboard', working: 'Making the video…',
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
        return { blob: r.blob, kind: 'video', name: V.outName(api, '', r.ext), summary: 'Saved as ' + r.ext.toUpperCase() + '.' };
      } finally { api.live.hidden = true; }
    },
  });
  PW.define('video-converter', {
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
      out.push({ name: 'the formats this browser can make are listed', ok: Array.isArray(V.formats()) && V.formatOptions().length >= 1 });
      out.push({ name: 'MP4 or WebM is picked when asked', ok: V.pickType('mp4') === null || /mp4|webm/.test(V.pickType('mp4').mime) });
      api.src = null; m.done();
      return out;
    },
  });
})(window.PW);
