/* Rotate Video: turn a video a quarter or half turn, or flip it. Uses tools/_video-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_video-kit.js';
  const BPP = { small: 0.05, medium: 0.09, high: 0.15 };

  /** Settings for V.reencode from the panel. */
  const encOpts = (V, api) => ({ rotate: +api.o.rotate || 0, flipH: !!api.o.flipH, flipV: !!api.o.flipV, format: api.o.format });
  const spec = (V) => ({
    id: 'video-rotate', title: 'Drop a video to turn it', icon: 'rotate-cw', trim: false, needsEncoder: true,
    defaults: { rotate: 90, flipH: false, flipV: false, format: V.formats()[0] || 'webm', quality: 'high' },
    controls: () => [{ type: 'seg', key: 'rotate', label: 'Turn', options: [[0, 'None'], [90, '90° right'], [180, '180°'], [270, '90° left']] }, { type: 'toggle', key: 'flipH', label: 'Flip left to right' }, { type: 'toggle', key: 'flipV', label: 'Flip upside down' }, V.formatControl()],
    note: V.encodeNote,
    button: 'Make the turned video', buttonIcon: 'clapperboard', working: 'Making the video…',
    estimate: (api) => { const e = encOpts(V, api), s = api.selOf(), sz = V.outSize(api.src.width, api.src.height, e), fps = e.fps || 30;
      const secs = (s[1] - s[0]) / (e.rate || 1), bits = (e.vbps || sz.width * sz.height * fps * BPP[api.o.quality || 'medium']) + (e.audio === false ? 0 : 128000);
      return sz.width + '×' + sz.height + ' · about ' + V.fmtBytes(bits * secs / 8); },
    update(api) { const v = api.preview; if (v) v.style.transform = 'rotate(' + (+api.o.rotate || 0) + 'deg) scale(' + (api.o.flipH ? -1 : 1) + ',' + (api.o.flipV ? -1 : 1) + ')' + ((+api.o.rotate || 0) % 180 ? ' scale(0.5625)' : ''); },
    async run(api, progress, isStale) {
      const s = api.selOf(), e = encOpts(V, api);
      if (!api.live) { api.live = PW.h('div', { class: 'out-card vk-card' }, PW.h('div', { class: 'vk-head' }, PW.h('h3', null, 'Recording the new video'), PW.h('span', { class: 'vk-meta' }, 'keep this tab open'))); api.main.appendChild(api.live); }
      api.live.hidden = false;
      const box = PW.h('div'); PW.clear(api.live); api.live.append(PW.h('div', { class: 'vk-head' }, PW.h('h3', null, 'Recording the new video'), PW.h('span', { class: 'vk-meta' }, 'keep this tab open')), box);
      const sz = V.outSize(api.src.width, api.src.height, e), fps = e.fps || 30;
      e.vbps = e.vbps || Math.round(sz.width * sz.height * fps * BPP[api.o.quality || 'medium']);
      try {
        const r = await V.reencode(api.file, Object.assign({ start: s[0], end: s[1], preview: box }, e), (v) => progress(v, 'Making the video… ' + Math.round(v * 100) + '%'), isStale);
        return { blob: r.blob, kind: 'video', name: V.outName(api, '-rotated', r.ext), summary: 'Turned ' + (+api.o.rotate || 0) + '°' + (api.o.flipH ? ', flipped left to right' : '') + (api.o.flipV ? ', flipped upside down' : '') + '.' };
      } finally { api.live.hidden = true; }
    },
  });
  PW.define('video-rotate', {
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
      const a = V.outSize(1920, 1080, { rotate: 90 });
      out.push({ name: 'a quarter turn swaps width and height', ok: a.width === 1080 && a.height === 1920 });
      const c = PW.createCanvas(4, 2), x = PW.ctx2d(c, true); x.fillStyle = '#f00'; x.fillRect(0, 0, 2, 2); x.fillStyle = '#00f'; x.fillRect(2, 0, 2, 2);
      c.videoWidth = 4; c.videoHeight = 2;
      const r = PW.createCanvas(2, 4), rx = PW.ctx2d(r, true); V.drawFrame(rx, c, 2, 4, { rotate: 90 });
      const top = rx.getImageData(1, 0, 1, 1).data, bottom = rx.getImageData(1, 3, 1, 1).data;
      out.push({ name: 'turning right puts the left side on top', ok: top[0] > 200 && bottom[2] > 200, info: top.join(',') + ' / ' + bottom.join(',') });
      api.src = null; m.done();
      return out;
    },
  });
})(window.PW);
