/* Reverse Audio: play a sound backwards and save it. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';

  const spec = (K) => ({
    id: 'reverse-audio', title: 'Drop a sound file to reverse it', icon: 'rewind',
    defaults: {}, controls: [],
    note: 'The whole file plays from the end to the start.',
    process: (b) => K.reverse(b), suffix: '-reversed',
    summary: () => 'Reversed: the end now comes first.',
  });
  PW.define('reverse-audio', {
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.mountWith(root, spec).ready);
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [], def = this;

      const m = await K.mountForTest(t, def), api = m.api;
      const a = api.buf.channels[0], b = api.out.channels[0];
      out.push({ name: 'last sample comes first', ok: b.length === a.length && b[0] === a[a.length - 1] && b[b.length - 1] === a[0] && b[1000] === a[a.length - 1001] });
      m.done();
      return out;
    },
  });
})(window.PW);
