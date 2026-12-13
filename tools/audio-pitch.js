/* Audio Pitch Shift: raise or lower the pitch by semitones and keep the length. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';

  const spec = (K) => ({
    id: 'audio-pitch', title: 'Drop a sound file to change its pitch', icon: 'music',
    defaults: { semis: 2, cents: 0 },
    controls: [
      { type: 'slider', key: 'semis', label: 'Semitones', min: -12, max: 12, step: 1, fmt: (v) => (v > 0 ? '+' : '') + v, reset: 0 },
      { type: 'slider', key: 'cents', label: 'Fine tune', min: -50, max: 50, step: 1, unit: ' cents', reset: 0 },
    ],
    note: '12 semitones is one octave. The length stays the same; to change both, use Audio Speed.',
    process: (b, o) => K.pitch(b, o.semis + o.cents / 100),
    suffix: (o) => '-pitch' + (o.semis >= 0 ? '+' : '') + o.semis,
    summary: (api) => { const v = api.o.semis + api.o.cents / 100; return (v > 0 ? 'Up ' : v < 0 ? 'Down ' : 'No change, ') + (v ? Math.abs(v).toFixed(2).replace(/\.00$/, '') + ' semitones, same length.' : ''); },
  });
  PW.define('audio-pitch', {
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.mountWith(root, spec).ready);
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [], def = this;

      const tone = K.tone({ type: 'sine', freq: 440, dur: 2, sampleRate: 22050 }), f = new File([K.encodeWav(tone)], 'a.wav', { type: 'audio/wav' });
      const m = await K.mountForTest(t, def, f), api = m.api;
      api.o.semis = 12; api.o.cents = 0; await api.run();
      const hz = K.dominant(api.out, 8000, 8192);
      out.push({ name: '+12 semitones: 880 Hz, same 2 s', ok: Math.abs(K.duration(api.out) - 2) < 0.01 && Math.abs(hz - 880) < 10, info: hz.toFixed(1) + ' Hz' });
      m.done();
      return out;
    },
  });
})(window.PW);
