/* GIF Editor: resize, crop, turn, change the speed, reverse, loop and compress animated GIFs. The work is shared with the other GIF tools in tools/_gif-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_gif-kit.js';
  PW.define('gif-editor', {
    testFiles: ['animation.gif'],
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.gifKit.tool('gif-editor').mount(root));
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) { await PW.loadScript(KIT); return PW.gifKit.selfTest(t, PW.gifKit.tool('gif-editor'), 'gif-editor'); },
  });
})(window.PW);
