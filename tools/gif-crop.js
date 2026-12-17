/* GIF Cropper: crop animated GIFs with a drag box or exact pixels. The work is shared with the other GIF tools in tools/_gif-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_gif-kit.js';
  PW.define('gif-crop', {
    testFiles: ['animation.gif'],
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.gifKit.tool('gif-crop').mount(root));
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) { await PW.loadScript(KIT); return PW.gifKit.selfTest(t, PW.gifKit.tool('gif-crop'), 'gif-crop'); },
  });
})(window.PW);
