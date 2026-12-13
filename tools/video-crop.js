/* Crop Video: cut the edges off a video, for example to make it square or tall for a phone. Uses tools/_video-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_video-kit.js';
  const BPP = { small: 0.05, medium: 0.09, high: 0.15 };

  /** The crop box (0..1 of the frame) for the settings. */
  function cropOf(vw, vh, o) {
    let w, hh;
    if (o.ratio === 'free' || !o.ratio) { w = (o.w || 100) / 100; hh = (o.h || 100) / 100; }
    else {
      const [a, b] = String(o.ratio).split(':').map(Number), r = a / b, z = Math.max(1, (o.zoom || 100) / 100);
      if (vw / vh > r) { hh = 1; w = (vh * r) / vw; } else { w = 1; hh = (vw / r) / vh; }
      w /= z; hh /= z;
    }
    w = Math.min(1, w); hh = Math.min(1, hh);
    return { x: (1 - w) * (o.x == null ? 50 : o.x) / 100, y: (1 - hh) * (o.y == null ? 50 : o.y) / 100, w, h: hh };
  }

  /** Settings for V.reencode from the panel. */
  const encOpts = (V, api) => ({ crop: cropOf(api.src.width, api.src.height, api.o), format: api.o.format });
  const spec = (V) => ({
    id: 'video-crop', title: 'Drop a video to crop it', icon: 'crop', trim: false, needsEncoder: true,
    defaults: { ratio: '1:1', x: 50, y: 50, w: 100, h: 100, format: V.formats()[0] || 'webm', quality: 'high' },
    controls: () => [{ type: 'chips', key: 'ratio', label: 'Shape', options: [['free', 'Free'], ['1:1', 'Square'], ['9:16', 'Tall 9:16'], ['4:5', 'Portrait 4:5'], ['16:9', 'Wide 16:9'], ['4:3', '4:3']].map(([value, label]) => ({ value, label })) },
      { type: 'slider', key: 'w', label: 'Width', min: 10, max: 100, step: 1, fmt: (v) => v + '%', show: (o) => o.ratio === 'free' },
      { type: 'slider', key: 'h', label: 'Height', min: 10, max: 100, step: 1, fmt: (v) => v + '%', show: (o) => o.ratio === 'free' },
      { type: 'slider', key: 'zoom', label: 'Zoom in', min: 100, max: 400, step: 5, fmt: (v) => (v / 100).toFixed(2) + '×', show: (o) => o.ratio !== 'free' },
      { type: 'slider', key: 'x', label: 'Left to right', min: 0, max: 100, step: 1, fmt: (v) => v + '%' },
      { type: 'slider', key: 'y', label: 'Top to bottom', min: 0, max: 100, step: 1, fmt: (v) => v + '%' },
      V.formatControl()],
    note: V.encodeNote + ' The box on the video shows what stays.',
    button: 'Make the cropped video', buttonIcon: 'clapperboard', working: 'Making the video…',
    estimate: (api) => { const e = encOpts(V, api), s = api.selOf(), sz = V.outSize(api.src.width, api.src.height, e), fps = e.fps || 30;
      const secs = (s[1] - s[0]) / (e.rate || 1), bits = (e.vbps || sz.width * sz.height * fps * BPP[api.o.quality || 'medium']) + (e.audio === false ? 0 : 128000);
      return sz.width + '×' + sz.height + ' · about ' + V.fmtBytes(bits * secs / 8); },
    view(api) { api.box = PW.h('div', { class: 'vk-crop', hidden: true }); api.stage.appendChild(api.box); api.preview.addEventListener('loadedmetadata', () => this.update(api)); window.addEventListener('resize', () => this.update(api)); },
    update(api) { const b = api.box, v = api.preview; if (!b || !api.src || !v.clientWidth) { if (b) b.hidden = true; return; } const c = cropOf(api.src.width, api.src.height, api.o); b.hidden = false; Object.assign(b.style, { left: v.offsetLeft + c.x * v.clientWidth + 'px', top: v.offsetTop + c.y * v.clientHeight + 'px', width: c.w * v.clientWidth + 'px', height: c.h * v.clientHeight + 'px' }); },
    async run(api, progress, isStale) {
      const s = api.selOf(), e = encOpts(V, api);
      if (!api.live) { api.live = PW.h('div', { class: 'out-card vk-card' }, PW.h('div', { class: 'vk-head' }, PW.h('h3', null, 'Recording the new video'), PW.h('span', { class: 'vk-meta' }, 'keep this tab open'))); api.main.appendChild(api.live); }
      api.live.hidden = false;
      const box = PW.h('div'); PW.clear(api.live); api.live.append(PW.h('div', { class: 'vk-head' }, PW.h('h3', null, 'Recording the new video'), PW.h('span', { class: 'vk-meta' }, 'keep this tab open')), box);
      const sz = V.outSize(api.src.width, api.src.height, e), fps = e.fps || 30;
      e.vbps = e.vbps || Math.round(sz.width * sz.height * fps * BPP[api.o.quality || 'medium']);
      try {
        const r = await V.reencode(api.file, Object.assign({ start: s[0], end: s[1], preview: box }, e), (v) => progress(v, 'Making the video… ' + Math.round(v * 100) + '%'), isStale);
        return { blob: r.blob, kind: 'video', name: V.outName(api, '-cropped', r.ext), summary: 'Cropped to ' + r.width + '×' + r.height + '.' };
      } finally { api.live.hidden = true; }
    },
  });
  PW.define('video-crop', {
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
      const sq = cropOf(1920, 1080, { ratio: '1:1', x: 50, y: 50, zoom: 100 });
      out.push({ name: 'Square takes the full height from the middle', ok: Math.abs(sq.w * 1920 - 1080) < 1 && sq.h === 1 && Math.abs(sq.x - (1 - sq.w) / 2) < 1e-9 });
      const tall = cropOf(1920, 1080, { ratio: '9:16', x: 0, y: 50, zoom: 100 });
      out.push({ name: 'Tall 9:16 from the left edge', ok: tall.x === 0 && Math.abs(tall.w * 1920 / 1080 - 9 / 16) < 1e-6 });
      const sz = V.outSize(1920, 1080, { crop: sq });
      out.push({ name: 'a square crop of 1080p is 1080×1080', ok: sz.width === 1080 && sz.height === 1080, info: sz.width + 'x' + sz.height });
      api.src = null; m.done();
      return out;
    },
  });
})(window.PW);
