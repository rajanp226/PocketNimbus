/* Uppercase: Change all text to capitals. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('uppercase', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'uppercase')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.CASES.upper('abc') === 'ABC' }, { name: 'has a screen', ok: !!K.TOOLS['uppercase'] }];
    },
  });
})(window.PW);
