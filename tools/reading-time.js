/* Reading Time: Estimate how long a text takes to read or say out loud. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('reading-time', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'reading-time')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.stats(Array(239).join('w ')).readSec === 60 }, { name: 'has a screen', ok: !!K.TOOLS['reading-time'] }];
    },
  });
})(window.PW);
