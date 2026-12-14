/* Smart Quotes: Change straight quotes to curly ones, or back. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('smart-quotes', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'smart-quotes')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.curlyQuotes('"hi"') === '\u201Chi\u201D' }, { name: 'has a screen', ok: !!K.TOOLS['smart-quotes'] }];
    },
  });
})(window.PW);
