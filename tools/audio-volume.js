/* Audio Volume: make a sound louder or quieter, with an option to stop it from clipping. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';

  const spec = (K) => ({
    id: 'audio-volume', title: 'Drop a sound file to change its volume', icon: 'volume-2',
    defaults: { gain: 1.5, safe: true },
    controls: [
      { type: 'slider', key: 'gain', label: 'Volume', min: 0.1, max: 3, step: 0.05, fmt: (v) => v.toFixed(2) + '× (' + K.fmtDb(K.db(v)) + ')', reset: 1 },
      { type: 'toggle', key: 'safe', label: 'Stop it from clipping', hint: 'If the louder sound would go past full scale, the volume is held just under it.' },
    ],
    process(b, o) {
      let g = o.gain; const pk = K.stats(b).peak;
      let note = '';
      if (o.safe && pk * g > 0.999) { g = 0.999 / pk; note = 'Held at ' + g.toFixed(2) + '× so it does not clip.'; }
      const r = K.gain(b, g), clip = K.stats(r).clipped;
      return { buf: r, note: (note || g.toFixed(2) + '× volume.') + (clip ? ' ' + clip + ' samples clip.' : '') };
    },
    suffix: '-volume',
  });
  PW.define('audio-volume', {
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.mountWith(root, spec).ready);
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [], def = this;

      const tone = K.tone({ type: 'sine', freq: 440, dur: 1, vol: 0.5, sampleRate: 22050 }), f = new File([K.encodeWav(tone)], 'a.wav', { type: 'audio/wav' });
      const m = await K.mountForTest(t, def, f), api = m.api;
      api.o.gain = 0.5; api.o.safe = true; await api.run();
      const half = K.stats(api.out).peak;
      api.o.gain = 3; await api.run();
      const safe = K.stats(api.out).peak;
      api.o.safe = false; await api.run();
      out.push({ name: '0.5× halves the peak', ok: Math.abs(half - 0.25) < 0.01, info: half.toFixed(3) });
      out.push({ name: '3× with clipping guard stays under full scale', ok: safe < 1 && safe > 0.99, info: safe.toFixed(4) });
      out.push({ name: 'without the guard it reports clipping', ok: /clip/.test(api.note), info: api.note });
      m.done();
      return out;
    },
  });
})(window.PW);
