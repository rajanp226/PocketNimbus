/* Audio Fade: fade a sound in at the start and out at the end, with the curve you like. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';

  const spec = (K) => ({
    id: 'audio-fade', title: 'Drop a sound file to add fades', icon: 'trending-up',
    defaults: { fadeIn: 1, fadeOut: 2, shape: 'smooth' },
    controls: [
      { type: 'slider', key: 'fadeIn', label: 'Fade in', min: 0, max: 15, step: 0.1, unit: ' s', reset: 0.5 },
      { type: 'slider', key: 'fadeOut', label: 'Fade out', min: 0, max: 15, step: 0.1, unit: ' s', reset: 0.5 },
      { type: 'seg', key: 'shape', label: 'Curve', options: [['linear', 'Straight'], ['smooth', 'Smooth'], ['exp', 'Slow start']] },
    ],
    process: (b, o) => K.fade(b, Math.min(o.fadeIn, K.duration(b)), Math.min(o.fadeOut, K.duration(b)), o.shape),
    suffix: '-faded',
    summary: (api) => 'Fades in over ' + api.o.fadeIn + ' s and out over ' + api.o.fadeOut + ' s.',
  });
  PW.define('audio-fade', {
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.mountWith(root, spec).ready);
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [], def = this;

      const tone = K.tone({ type: 'square', freq: 200, dur: 3, vol: 0.5, sampleRate: 8000, fade: 0 }), f = new File([K.encodeWav(tone)], 'a.wav', { type: 'audio/wav' });
      const m = await K.mountForTest(t, def, f), api = m.api;
      api.o.fadeIn = 1; api.o.fadeOut = 1; api.o.shape = 'linear'; await api.run();
      const c = api.out.channels[0], at = (s) => Math.abs(c[Math.round(s * 8000)]);
      out.push({ name: 'silent at the ends, half at 0.5 s, full in the middle', ok: at(0) < 0.01 && Math.abs(at(0.5) - 0.25) < 0.02 && Math.abs(at(1.5) - 0.5) < 0.01 && Math.abs(c[c.length - 1]) < 0.01, info: [at(0), at(0.5), at(1.5)].map((v) => v.toFixed(3)).join(' ') });
      m.done();
      return out;
    },
  });
})(window.PW);
