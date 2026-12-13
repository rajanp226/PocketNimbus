/* Audio Trimmer: keep one part of a sound file, or cut that part out, with optional fades. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';

  const spec = (K) => ({
    id: 'audio-trimmer', title: 'Drop a sound file to trim it', icon: 'scissors', select: true, wholeFile: true,
    defaults: { mode: 'keep', fadeIn: 0, fadeOut: 0 },
    controls: [
      { type: 'seg', key: 'mode', label: 'What to do with that part', options: [['keep', 'Keep it'], ['remove', 'Cut it out']] },
      { type: 'section', label: 'Fades' },
      { type: 'slider', key: 'fadeIn', label: 'Fade in', min: 0, max: 5, step: 0.1, unit: ' s', reset: 0 },
      { type: 'slider', key: 'fadeOut', label: 'Fade out', min: 0, max: 5, step: 0.1, unit: ' s', reset: 0 },
    ],
    process(b, o) {
      const s = o.sel || [0, K.duration(b)], sr = b.sampleRate;
      const r = o.mode === 'remove' ? K.cut(b, s[0], s[1]) : K.slice(b, s[0] * sr, s[1] * sr);
      return K.fade(r, o.fadeIn, o.fadeOut, 'smooth');
    },
    suffix: (o) => (o.mode === 'remove' ? '-cut' : '-trimmed'),
    summary: (api) => 'New length ' + K.fmtTime(K.duration(api.out), true) + ' (was ' + K.fmtTime(K.duration(api.buf), true) + ').',
  });
  PW.define('audio-trimmer', {
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.mountWith(root, spec).ready);
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [], def = this;

      const m = await K.mountForTest(t, def), api = m.api;
      api.o.sel = [0.5, 1.5]; api.o.mode = 'keep'; await api.run();
      const kept = K.duration(api.out);
      api.o.mode = 'remove'; await api.run();
      const cut = K.duration(api.out), full = K.duration(api.buf);
      api.download(); const dl = t.downloads[t.downloads.length - 1], back = await K.wavOf(dl.blob);
      out.push({ name: 'keep 0.5 to 1.5 s gives 1 s', ok: Math.abs(kept - 1) < 0.01, info: kept.toFixed(3) });
      out.push({ name: 'cutting it out leaves the rest', ok: Math.abs(cut - (full - 1)) < 0.01, info: cut.toFixed(3) + ' of ' + full.toFixed(3) });
      out.push({ name: 'download is a WAV of that length', ok: /-cut\.wav$/.test(dl.name) && Math.abs(K.duration(back) - cut) < 0.01, info: dl.name });
      m.done();
      return out;
    },
  });
})(window.PW);
