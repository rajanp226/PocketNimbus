/* Normalize Audio: bring a sound to a set level, by its loudest point or its average loudness. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';

  const spec = (K) => ({
    id: 'normalize-audio', title: 'Drop a sound file to normalize it', icon: 'chart-no-axes-column',
    defaults: { mode: 'peak', target: -1 },
    controls: [
      { type: 'seg', key: 'mode', label: 'Match', options: [['peak', 'Loudest point'], ['rms', 'Average loudness']] },
      { type: 'slider', key: 'target', label: 'Target level', min: -30, max: 0, step: 0.5, unit: ' dB', reset: -1 },
      { type: 'note', text: (o) => (o.mode === 'peak' ? 'Peak at -1 dB is a safe choice for most uses.' : 'Average around -16 dB suits podcasts and voice. The peak is never pushed past full scale.') },
    ],
    process(b, o) {
      const r = K.normalize(b, o.target, o.mode), s = K.stats(r.buf);
      return { buf: r.buf, note: (r.gainDb >= 0 ? 'Raised ' : 'Lowered ') + K.fmtDb(Math.abs(r.gainDb)).replace('+', '') + '. Peak now ' + K.fmtDb(s.peakDb) + ', average ' + K.fmtDb(s.rmsDb) + '.' };
    },
    suffix: '-normalized',
  });
  PW.define('normalize-audio', {
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.mountWith(root, spec).ready);
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [], def = this;

      const tone = K.tone({ type: 'sine', freq: 300, dur: 1, vol: 0.1, sampleRate: 22050 }), f = new File([K.encodeWav(tone, 32)], 'a.wav', { type: 'audio/wav' });
      const m = await K.mountForTest(t, def, f), api = m.api;
      api.o.mode = 'peak'; api.o.target = -3; await api.run();
      const pk = K.stats(api.out).peakDb;
      api.o.mode = 'rms'; api.o.target = -12; await api.run();
      const rm = K.stats(api.out).rmsDb;
      out.push({ name: 'peak lands on -3 dB', ok: Math.abs(pk + 3) < 0.05, info: pk.toFixed(2) });
      out.push({ name: 'average lands on -12 dB', ok: Math.abs(rm + 12) < 0.2, info: rm.toFixed(2) });
      m.done();
      return out;
    },
  });
})(window.PW);
