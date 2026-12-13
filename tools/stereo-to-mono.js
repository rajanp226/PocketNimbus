/* Stereo to Mono: mix both sides into one channel, or keep only the left or right side. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';

  const spec = (K) => ({
    id: 'stereo-to-mono', title: 'Drop a stereo file to make it mono', icon: 'merge',
    defaults: { mode: 'mix', out: 'mono' },
    controls: [
      { type: 'seg', key: 'mode', label: 'Use', options: [['mix', 'Both sides mixed'], ['left', 'Left only'], ['right', 'Right only']] },
      { type: 'seg', key: 'out', label: 'Save as', options: [['mono', 'One channel'], ['dual', 'Same sound on both sides']] },
    ],
    note: 'One channel makes the file half the size. "Same sound on both sides" suits players that expect stereo.',
    process(b, o) { const m = K.toMono(b, o.mode); return o.out === 'dual' ? K.toChannels(m, 2) : m; },
    suffix: '-mono',
  });
  PW.define('stereo-to-mono', {
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.mountWith(root, spec).ready);
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [], def = this;

      const sr = 8000, b = K.make(sr, 2, sr); b.channels[0].fill(0.6); b.channels[1].fill(0.2);
      const f = new File([K.encodeWav(b, 32)], 'lr.wav', { type: 'audio/wav' });
      const m = await K.mountForTest(t, def, f), api = m.api;
      api.o.mode = 'mix'; api.o.out = 'mono'; await api.run();
      const mix = api.out.channels.length === 1 && Math.abs(api.out.channels[0][100] - 0.4) < 1e-6;
      api.o.mode = 'right'; api.o.out = 'dual'; await api.run();
      out.push({ name: 'mix averages both sides into one channel', ok: mix });
      out.push({ name: 'right side copied to both channels', ok: api.out.channels.length === 2 && Math.abs(api.out.channels[0][5] - 0.2) < 1e-6 && Math.abs(api.out.channels[1][5] - 0.2) < 1e-6 });
      m.done();
      return out;
    },
  });
})(window.PW);
