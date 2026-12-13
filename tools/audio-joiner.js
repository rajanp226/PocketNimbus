/* Audio Joiner: put several sound files one after another in one WAV, with gaps or crossfades. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';

  const spec = (K) => ({
    id: 'audio-joiner', title: 'Drop sound files to join them', icon: 'combine', multiple: true,
    defaults: { gap: 0, xfade: 0, level: false },
    controls: [
      { type: 'slider', key: 'gap', label: 'Silence between files', min: 0, max: 5, step: 0.1, unit: ' s', reset: 0 },
      { type: 'slider', key: 'xfade', label: 'Crossfade', min: 0, max: 5, step: 0.1, unit: ' s', reset: 0, when: (o) => !o.gap, hint: 'Each file fades into the next.' },
      { type: 'toggle', key: 'level', label: 'Even out the levels', hint: 'Brings every file to the same peak level before joining.' },
    ],
    note: 'Use the arrows to change the order. Files with different sample rates are matched to the highest one.',
    process(list, o) {
      const parts = o.level ? list.map((b) => K.normalize(b, -1, 'peak').buf) : list;
      return K.join(parts, o.gap, o.gap ? 0 : o.xfade);
    },
    suffix: '-joined',
    summary: (api) => api.list.length + ' files joined: ' + K.describe(api.out) + '.',
  });
  PW.define('audio-joiner', {
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.mountWith(root, spec).ready);
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [], def = this;

      const a = K.tone({ type: 'sine', freq: 300, dur: 1, sampleRate: 22050 }), b = K.tone({ type: 'sine', freq: 500, dur: 2, sampleRate: 44100, stereo: true });
      const fa = new File([K.encodeWav(a)], 'one.wav', { type: 'audio/wav' }), fb = new File([K.encodeWav(b)], 'two.wav', { type: 'audio/wav' });
      const m = await K.mountForTest(t, def, [fa, fb]), api = m.api;
      api.o.gap = 0.5; api.o.xfade = 0; await api.run();
      const g = K.duration(api.out);
      api.o.gap = 0; api.o.xfade = 0.5; await api.run();
      const x = K.duration(api.out);
      out.push({ name: '1 s + 0.5 s gap + 2 s = 3.5 s, stereo at 44.1 kHz', ok: Math.abs(g - 3.5) < 0.01 && api.out.channels.length === 2 && api.out.sampleRate === 44100, info: g.toFixed(3) });
      out.push({ name: '0.5 s crossfade gives 2.5 s', ok: Math.abs(x - 2.5) < 0.01, info: x.toFixed(3) });
      m.done();
      return out;
    },
  });
})(window.PW);
