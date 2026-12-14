/* Remove Duplicate Lines: Remove repeated lines and keep the first of each. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('remove-duplicate-lines', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'remove-duplicate-lines')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.dedupeLines('x\ny\nx').text === 'x\ny' }, { name: 'has a screen', ok: !!K.TOOLS['remove-duplicate-lines'] }];
    },
  });
})(window.PW);
