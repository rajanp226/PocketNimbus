/* Video to GIF: turn part of a video into an animated GIF. Frames are taken one by one
   (no real-time playback needed), then written with gifenc. Uses tools/_video-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_video-kit.js';
  const MAX_FRAMES = 300;

  const plan = (V, api) => {
    const s = api.selOf(), o = api.o, fps = +o.fps || 10, speed = +o.speed || 1;
    const sz = V.outSize(api.src.width, api.src.height, { width: +o.width || 480 });
    let times = V.times(s[0], s[1], { every: speed / fps, max: MAX_FRAMES });
    return { times, sz, delay: 1000 / fps, capped: times.length >= MAX_FRAMES };
  };
  const spec = (V) => ({
    id: 'video-to-gif', title: 'Drop a video to make a GIF', icon: 'image-play', trim: true,
    defaults: { fps: 10, width: 480, colors: 128, speed: 1, loop: true },
    controls: () => [
      { type: 'section', label: 'GIF' },
      { type: 'select', key: 'width', label: 'Width', options: [[240, '240 px'], [320, '320 px'], [400, '400 px'], [480, '480 px'], [640, '640 px'], [800, '800 px']] },
      { type: 'seg', key: 'fps', label: 'Frames per second', options: [[5, '5'], [8, '8'], [10, '10'], [15, '15'], [20, '20']] },
      { type: 'seg', key: 'speed', label: 'Speed', options: [[0.5, '½×'], [1, '1×'], [1.5, '1½×'], [2, '2×'], [4, '4×']] },
      { type: 'seg', key: 'colors', label: 'Colours', options: [[32, '32'], [64, '64'], [128, '128'], [256, '256']] },
      { type: 'toggle', key: 'loop', label: 'Loop forever' },
    ],
    note: () => 'GIFs get big fast. Keep it short (under 10 seconds), narrow and at 10 frames a second for a file that shares easily. Up to ' + MAX_FRAMES + ' frames.',
    button: 'Make the GIF', buttonIcon: 'image-play', working: 'Taking frames…',
    onOpen(api) { if (api.src.duration > 6) api.sel = [0, Math.min(5, api.src.duration)]; },
    estimate(api) { const p = plan(V, api); return p.times.length + ' frames · ' + p.sz.width + '×' + p.sz.height + (p.capped ? ' · cut at ' + MAX_FRAMES : ''); },
    async run(api, progress, isStale) {
      const p = plan(V, api), src = await V.open(api.file);
      try {
        const frames = await V.frames(src.video, p.times, p.sz.width, p.sz.height, {}, (v) => progress(v * 0.6, 'Taking frames… ' + Math.round(v * 100) + '%'), isStale);
        if (!frames) return null;
        const blob = await V.gifFrom(frames, { colors: +api.o.colors, delay: p.delay, loop: api.o.loop !== false }, (v) => progress(0.6 + v * 0.4, 'Writing the GIF… ' + Math.round(v * 100) + '%'), isStale);
        if (!blob) return null;
        return { blob, kind: 'gif', name: V.outName(api, '', 'gif'), summary: frames.length + ' frames, ' + p.sz.width + '×' + p.sz.height + (p.capped ? ', stopped at ' + MAX_FRAMES + ' frames' : '') + '.' };
      } finally { src.close(); }
    },
  });
  PW.define('video-to-gif', {
    needsVideo: true,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.videoKit.mountWith(root, spec).ready);
      return { load: async (f) => (await ready).load(f), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const V = PW.videoKit, out = [];
      const m = await V.mountForTest(t, this), api = m.api;
      api.src = { width: 1920, height: 1080, duration: 20 }; api.sel = [2, 5]; api.o.fps = 10; api.o.width = 480; api.o.speed = 1;
      const p = plan(V, api);
      out.push({ name: '3 seconds at 10 fps is 30 frames of 480×270', ok: p.times.length === 30 && p.sz.width === 480 && p.sz.height === 270, info: p.times.length + ' ' + p.sz.width + 'x' + p.sz.height });
      api.o.speed = 2;
      out.push({ name: 'double speed takes half the frames', ok: plan(V, api).times.length === 15 });
      api.sel = [0, 20]; api.o.fps = 20; api.o.speed = 1;
      out.push({ name: 'long clips stop at ' + MAX_FRAMES + ' frames', ok: plan(V, api).capped && plan(V, api).times.length === MAX_FRAMES });
      const fr = [0, 1, 2].map((i) => { const c = PW.createCanvas(20, 10), x = PW.ctx2d(c, true); x.fillStyle = ['#f00', '#0f0', '#00f'][i]; x.fillRect(0, 0, 20, 10); return c; });
      const blob = await V.gifFrom(fr, { colors: 16, delay: 100 });
      const b = new Uint8Array(await blob.arrayBuffer());
      const gifuct = await PW.lib('gifuct'), g = gifuct.parseGIF(b.buffer), frames = gifuct.decompressFrames(g, true);
      out.push({ name: 'the GIF has 3 frames of 20×10', ok: String.fromCharCode(b[0], b[1], b[2]) === 'GIF' && frames.length === 3 && g.lsd.width === 20, info: frames.length + ' frames' });
      out.push({ name: 'frame 2 is green', ok: frames[1].patch[1] > 200 && frames[1].patch[0] < 60 });
      api.src = null; m.done();
      return out;
    },
  });
})(window.PW);
