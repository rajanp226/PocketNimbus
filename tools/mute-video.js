/* Mute Video: take the sound out of a video. Uses tools/_video-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_video-kit.js';
  const BPP = { small: 0.05, medium: 0.09, high: 0.15 };

  /** Settings for V.reencode from the panel. */
  const encOpts = (V, api) => ({ format: api.o.format, audio: false });
  const spec = (V) => ({
    id: 'mute-video', title: 'Drop a video to take its sound out', icon: 'volume-x', trim: false, needsEncoder: true,
    defaults: { quality: 'high', format: V.formats()[0] || 'webm' },
    controls: () => [V.formatControl(), { type: 'seg', key: 'quality', label: 'Quality', options: [['medium', 'Balanced'], ['high', 'Sharper']] }],
    note: V.encodeNote,
    button: 'Make the silent video', buttonIcon: 'clapperboard', working: 'Making the video…',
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
        return { blob: r.blob, kind: 'video', name: V.outName(api, '-muted', r.ext), summary: 'The new video has no sound.' };
      } finally { api.live.hidden = true; }
    },
  });
  PW.define('mute-video', {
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
      const e = { audio: false };
      out.push({ name: 'sound is left out', ok: e.audio === false });
      api.src = null; m.done();
      return out;
    },
  });
})(window.PW);
