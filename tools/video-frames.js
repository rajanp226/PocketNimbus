/* Video Frames: save still pictures from a video, one at a time or many at once as a ZIP.
   Uses tools/_video-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_video-kit.js';
  const MAX = 500;
  const h = PW.h;

  const plan = (V, api) => {
    const s = api.selOf(), o = api.o;
    const times = o.mode === 'count' ? V.times(s[0], s[1], { count: Math.min(MAX, +o.count || 10) }) : V.times(s[0], s[1], { every: Math.max(0.04, +o.every || 1), max: MAX });
    const sz = V.outSize(api.src.width, api.src.height, { width: +o.width || 0 });
    return { times, sz };
  };
  const ext = (o) => (o.format === 'jpg' ? 'jpg' : 'png');
  const stamp = (t) => t.toFixed(2).replace('.', 's') ;

  const spec = (V) => ({
    id: 'video-frames', title: 'Drop a video to save frames from it', icon: 'images', trim: true,
    defaults: { mode: 'every', every: 1, count: 12, width: 0, format: 'jpg', quality: 0.9 },
    controls: () => [
      { type: 'section', label: 'Which frames' },
      { type: 'seg', key: 'mode', label: 'Take', options: [['every', 'Every few seconds'], ['count', 'A set number']] },
      { type: 'slider', key: 'every', label: 'One frame every', min: 0.1, max: 30, step: 0.1, fmt: (v) => (+v).toFixed(1) + ' s', show: (o) => o.mode !== 'count' },
      { type: 'slider', key: 'count', label: 'Number of frames', min: 2, max: 100, step: 1, show: (o) => o.mode === 'count' },
      { type: 'section', label: 'Pictures' },
      { type: 'select', key: 'width', label: 'Width', options: [[0, 'Same as the video'], [1920, '1920 px'], [1280, '1280 px'], [640, '640 px'], [320, '320 px']] },
      { type: 'seg', key: 'format', label: 'Format', options: [['jpg', 'JPG'], ['png', 'PNG']] },
      { type: 'slider', key: 'quality', label: 'JPG quality', min: 0.5, max: 1, step: 0.01, fmt: (v) => Math.round(v * 100) + '%', show: (o) => o.format === 'jpg' },
    ],
    note: 'Play the video and press Save this frame to keep the picture you see, or set how many to take and get them all in a ZIP. Up to ' + MAX + ' at a time.',
    button: 'Take the frames', buttonIcon: 'images', working: 'Taking frames…', resultTitle: 'Frames',
    estimate(api) { const p = plan(V, api); return p.times.length + ' frames · ' + p.sz.width + '×' + p.sz.height; },
    footer(api, box) {
      const one = h('button', { type: 'button', class: 'btn btn-ghost btn-block' }, PW.icon('camera', 17), h('span', null, 'Save this frame'));
      one.addEventListener('click', async () => {
        if (!api.src) return;
        const t = api.preview.currentTime || 0, src = await V.open(api.file);
        try {
          await V.seek(src.video, t);
          const sz = V.outSize(src.width, src.height, { width: +api.o.width || 0 });
          const c = V.grab(src.video, sz.width, sz.height, {});
          PW.download(await PW.encode(c, api.o.format === 'jpg' ? 'jpeg' : 'png', { quality: +api.o.quality }), V.base(api.file.name) + '-' + stamp(t) + '.' + ext(api.o));
        } finally { src.close(); }
      });
      box.insertBefore(one, box.querySelector('.btn-soft'));
      api.saveOne = one;
    },
    async run(api, progress, isStale) {
      const p = plan(V, api), src = await V.open(api.file), o = api.o, base = V.base(api.file.name);
      try {
        const frames = await V.frames(src.video, p.times, p.sz.width, p.sz.height, {}, (v) => progress(v * 0.7, 'Taking frames… ' + Math.round(v * 100) + '%'), isStale);
        if (!frames) return null;
        const files = [];
        for (let i = 0; i < frames.length; i++) {
          if (isStale()) return null;
          files.push({ name: base + '-' + String(i + 1).padStart(3, '0') + '-' + stamp(p.times[i]) + '.' + ext(o), blob: await PW.encode(frames[i], o.format === 'jpg' ? 'jpeg' : 'png', { quality: +o.quality }) });
          progress(0.7 + 0.25 * (i + 1) / frames.length, 'Saving pictures…');
        }
        const grid = h('div', { class: 'vk-grid' });
        frames.slice(0, 60).forEach((c, i) => {
          const b = h('button', { type: 'button', class: 'icon-btn', title: 'Download this frame' }, PW.icon('download', 14));
          b.addEventListener('click', () => PW.download(files[i].blob, files[i].name));
          const th = V.outSize(c.width, c.height, { width: 240 }), small = PW.createCanvas(th.width, th.height);
          PW.ctx2d(small).drawImage(c, 0, 0, th.width, th.height);
          grid.appendChild(h('figure', null, small, h('figcaption', null, h('span', null, V.fmtTime(p.times[i], true)), b)));
        });
        const show = h('div', { class: 'vk-card' }, grid, frames.length > 60 ? h('p', { class: 'vk-note' }, 'Showing the first 60. The ZIP has all ' + frames.length + '.') : null);
        if (files.length === 1) return { blob: files[0].blob, name: files[0].name, show, summary: '1 frame.' };
        const blob = await PW.zip(files);
        return { blob, name: base + '-frames.zip', show, files, summary: frames.length + ' frames, ' + p.sz.width + '×' + p.sz.height + ', in one ZIP.' };
      } finally { src.close(); }
    },
  });
  PW.define('video-frames', {
    needsVideo: true,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.videoKit.mountWith(root, spec).ready);
      return { load: async (f) => (await ready).load(f), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const V = PW.videoKit, out = [];
      const m = await V.mountForTest(t, this), api = m.api;
      api.src = { width: 1280, height: 720, duration: 30 };
      api.o.mode = 'every'; api.o.every = 2; api.o.width = 640; api.sel = [0, 10];
      const p = plan(V, api);
      out.push({ name: 'every 2 s over 10 s is 5 frames of 640×360', ok: p.times.length === 5 && p.times[1] === 2 && p.sz.width === 640 && p.sz.height === 360, info: p.times.join(',') });
      api.o.mode = 'count'; api.o.count = 4;
      const q = plan(V, api);
      out.push({ name: '4 frames are spread evenly', ok: q.times.length === 4 && Math.abs(q.times[0] - 1.25) < 1e-6 && Math.abs(q.times[3] - 8.75) < 1e-6, info: q.times.join(',') });
      api.src = null; m.done();
      return out;
    },
  });
})(window.PW);
