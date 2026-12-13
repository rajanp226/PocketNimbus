/* Video Trimmer: keep just the part of a video you want. Uses tools/_video-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_video-kit.js';
  const BPP = { small: 0.05, medium: 0.09, high: 0.15 };

  /** Settings for V.reencode from the panel. */
  const encOpts = (V, api) => ({ format: api.o.format });
  const spec = (V) => ({
    id: 'video-trim', title: 'Drop a video to trim it', icon: 'scissors', trim: true, needsEncoder: true,
    defaults: { quality: 'high', format: V.formats()[0] || 'webm' },
    controls: () => [{ type: 'section', label: 'New file' }, V.formatControl(), { type: 'seg', key: 'quality', label: 'Quality', options: [['medium', 'Balanced'], ['high', 'Sharper']] }],
    note: V.encodeNote,
    button: 'Make the trimmed video', buttonIcon: 'clapperboard', working: 'Making the video…',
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
        return { blob: r.blob, kind: 'video', name: V.outName(api, '-trimmed', r.ext), summary: 'Kept ' + V.fmtTime(s[0], true) + ' to ' + V.fmtTime(s[1], true) + ' (' + V.fmtTime(s[1] - s[0], true) + ').' };
      } finally { api.live.hidden = true; }
    },
  });
  PW.define('video-trim', {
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
      api.sel = [2, 5];
      out.push({ name: 'the part to keep is remembered', ok: api.selOf()[0] === 2 && api.selOf()[1] === 5 });
      out.push({ name: 'times are read as minutes and seconds', ok: V.parseTime('1:02.5') === 62.5 && V.parseTime('7') === 7 && V.parseTime('x') === null });
      out.push({ name: 'times are written as minutes and seconds', ok: V.fmtTime(62.5, true) === '1:02.5' && V.fmtTime(3725) === '1:02:05' });
      api.src = null; m.done();
      return out;
    },
  });
})(window.PW);
