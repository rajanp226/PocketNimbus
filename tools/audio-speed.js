/* Audio Speed: play a sound faster or slower, like a tape, so the pitch moves with the speed. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';

  const spec = (K) => ({
    id: 'audio-speed', title: 'Drop a sound file to change its speed', icon: 'gauge',
    defaults: { rate: 1.25 },
    controls: [
      { type: 'slider', key: 'rate', label: 'Speed', min: 0.25, max: 4, step: 0.05, fmt: (v) => v.toFixed(2) + '×', reset: 1 },
      { type: 'chips', key: 'rate', options: [0.5, 0.75, 1.25, 1.5, 2].map((v) => ({ value: v, label: v + '×' })) },
    ],
    note: 'Faster sounds higher and slower sounds lower. To keep the pitch, use Audio Tempo.',
    process: (b, o) => K.resample(b, o.rate),
    suffix: (o) => '-' + o.rate + 'x',
    summary: (api) => api.o.rate + '× speed, new length ' + K.fmtTime(K.duration(api.out), true) + '.',
  });
  PW.define('audio-speed', {
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.mountWith(root, spec).ready);
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [], def = this;

      const tone = K.tone({ type: 'sine', freq: 440, dur: 2, sampleRate: 22050 }), f = new File([K.encodeWav(tone)], 'a.wav', { type: 'audio/wav' });
      const m = await K.mountForTest(t, def, f), api = m.api;
      api.o.rate = 2; await api.run();
      const hz = K.dominant(api.out, 2000, 8192);
      out.push({ name: '2× halves the length and doubles 440 Hz', ok: Math.abs(K.duration(api.out) - 1) < 0.01 && Math.abs(hz - 880) < 8, info: K.duration(api.out).toFixed(3) + ' s, ' + hz.toFixed(1) + ' Hz' });
      m.done();
      return out;
    },
  });
})(window.PW);
