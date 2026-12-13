/* Audio Tempo: make a sound faster or slower and keep its pitch, for practice or narration. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';

  const spec = (K) => ({
    id: 'audio-tempo', title: 'Drop a sound file to change its tempo', icon: 'timer',
    defaults: { tempo: 80 },
    controls: [
      { type: 'slider', key: 'tempo', label: 'Tempo', min: 50, max: 200, step: 1, unit: '%', reset: 100 },
      { type: 'chips', key: 'tempo', options: [50, 75, 90, 110, 125, 150].map((v) => ({ value: v, label: v + '%' })) },
    ],
    note: 'The pitch stays the same. Very big changes can sound a little watery; that is normal for this kind of stretching.',
    process: (b, o) => K.stretch(b, o.tempo / 100),
    suffix: (o) => '-tempo-' + o.tempo,
    summary: (api) => api.o.tempo + '% tempo, new length ' + K.fmtTime(K.duration(api.out), true) + ', same pitch.',
  });
  PW.define('audio-tempo', {
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.mountWith(root, spec).ready);
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [], def = this;

      const tone = K.tone({ type: 'sine', freq: 440, dur: 2, sampleRate: 22050 }), f = new File([K.encodeWav(tone)], 'a.wav', { type: 'audio/wav' });
      const m = await K.mountForTest(t, def, f), api = m.api;
      api.o.tempo = 50; await api.run();
      const hz = K.dominant(api.out, 8000, 8192);
      out.push({ name: '50% doubles the length and keeps 440 Hz', ok: Math.abs(K.duration(api.out) - 4) < 0.02 && Math.abs(hz - 440) < 8, info: K.duration(api.out).toFixed(3) + ' s, ' + hz.toFixed(1) + ' Hz' });
      m.done();
      return out;
    },
  });
})(window.PW);
