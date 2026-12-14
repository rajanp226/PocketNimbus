/* Fancy to Plain Text: Turn styled Unicode letters back into normal text. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('fancy-to-plain', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'fancy-to-plain')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.fancyToPlain('\uD835\uDC00') === 'A' }, { name: 'has a screen', ok: !!K.TOOLS['fancy-to-plain'] }];
    },
  });
})(window.PW);
