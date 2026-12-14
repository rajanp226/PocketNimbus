/* Reverse Lines: Flip the order of lines so the last comes first. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('reverse-lines', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'reverse-lines')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.reverseLines('1\n2') === '2\n1' }, { name: 'has a screen', ok: !!K.TOOLS['reverse-lines'] }];
    },
  });
})(window.PW);
