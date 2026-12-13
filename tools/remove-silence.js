/* Remove Silence: find the quiet stretches in a recording and take them out. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';

  const spec = (K) => ({
    id: 'remove-silence', title: 'Drop a recording to remove its silences', icon: 'volume-x',
    defaults: { threshold: -45, minSilence: 0.5, keep: 0.15 },
    controls: [
      { type: 'slider', key: 'threshold', label: 'Quieter than', min: -80, max: -10, step: 1, unit: ' dB', reset: -45, hint: 'Sound below this level counts as silence. Raise it if background hiss is not caught.' },
      { type: 'slider', key: 'minSilence', label: 'Shortest gap to remove', min: 0.1, max: 5, step: 0.1, unit: ' s', reset: 0.5 },
      { type: 'slider', key: 'keep', label: 'Quiet kept at each edge', min: 0, max: 1, step: 0.05, unit: ' s', reset: 0.15, hint: 'A little quiet keeps speech from sounding rushed.' },
    ],
    process(b, o) {
      const r = K.removeSilence(b, o);
      return { buf: r.buf, note: r.cuts ? 'Removed ' + r.cuts + (r.cuts === 1 ? ' quiet stretch' : ' quiet stretches') + ', ' + r.removed.toFixed(1) + ' s in all. New length ' + K.fmtTime(K.duration(r.buf), true) + '.' : 'No quiet stretches were found at this level.' };
    },
    suffix: '-trimmed-silence',
  });
  PW.define('remove-silence', {
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.mountWith(root, spec).ready);
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [], def = this;

      const sr = 22050, tone = K.tone({ type: 'sine', freq: 300, dur: 1, sampleRate: sr }), b = K.join([tone, K.make(sr, 1, sr * 2), tone], 0, 0);
      const f = new File([K.encodeWav(b)], 'gap.wav', { type: 'audio/wav' });
      const m = await K.mountForTest(t, def, f), api = m.api;
      api.o.threshold = -45; api.o.minSilence = 0.5; api.o.keep = 0.1; await api.run();
      const d = K.duration(api.out);
      out.push({ name: '2 s gap shrinks to about 0.2 s', ok: Math.abs(d - 2.2) < 0.06, info: d.toFixed(3) + ' s, ' + api.note });
      m.done();
      return out;
    },
  });
})(window.PW);
