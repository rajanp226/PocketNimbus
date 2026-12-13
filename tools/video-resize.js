/* Video Resizer: change a video’s width and height. Uses tools/_video-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_video-kit.js';
  const BPP = { small: 0.05, medium: 0.09, high: 0.15 };

  /** Settings for V.reencode from the panel. */
  const encOpts = (V, api) => ({ height: api.o.by === 'width' ? 0 : +api.o.height || 0, width: api.o.by === 'width' ? +api.o.width || 0 : 0, upscale: !!api.o.upscale, format: api.o.format });
  const spec = (V) => ({
    id: 'video-resize', title: 'Drop a video to resize it', icon: 'scaling', trim: false, needsEncoder: true,
    defaults: { height: 720, width: 0, by: 'preset', format: V.formats()[0] || 'webm', quality: 'high' },
    controls: () => [{ type: 'seg', key: 'by', label: 'Choose by', options: [['preset', 'Preset'], ['width', 'Width']] }, Object.assign(V.sizeControl(), { show: (o) => o.by !== 'width' }), { type: 'number', key: 'width', label: 'Width (px)', min: 16, max: 7680, step: 2, show: (o) => o.by === 'width' }, { type: 'toggle', key: 'upscale', label: 'Allow making it bigger' }, V.formatControl()],
    note: V.encodeNote + ' The height follows the width so the picture keeps its shape.',
    button: 'Resize', buttonIcon: 'clapperboard', working: 'Making the video…',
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
        return { blob: r.blob, kind: 'video', name: V.outName(api, '-' + sz.width + 'x' + sz.height, r.ext), summary: 'New size ' + r.width + '×' + r.height + '.' };
      } finally { api.live.hidden = true; }
    },
  });
  PW.define('video-resize', {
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
      const a = V.outSize(1920, 1080, { width: 640 }), b = V.outSize(640, 360, { width: 1280, upscale: true });
      out.push({ name: 'width 640 gives 640×360', ok: a.width === 640 && a.height === 360, info: a.width + 'x' + a.height });
      out.push({ name: 'making it bigger works when allowed', ok: b.width === 1280 && b.height === 720 });
      api.src = null; m.done();
      return out;
    },
  });
})(window.PW);
