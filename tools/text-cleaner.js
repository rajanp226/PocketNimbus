/* Text Cleaner: Remove extra spaces, blank lines, invisible characters and odd formatting. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('text-cleaner', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'text-cleaner')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.cleanText('a\u200B  b\n\n\n\nc ') === 'a b\n\nc' }, { name: 'has a screen', ok: !!K.TOOLS['text-cleaner'] }];
    },
  });
})(window.PW);
