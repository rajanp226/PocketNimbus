/* Extract Numbers: Pull all numbers out of mixed text, with a total. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('extract-numbers', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'extract-numbers')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.extractNumbers('a 1,200.5 b -3').join() === '1200.5,-3' }, { name: 'has a screen', ok: !!K.TOOLS['extract-numbers'] }];
    },
  });
})(window.PW);
