/* Repeated Phrase Finder: Find phrases you use more than once and how often. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('repeated-phrase-finder', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'repeated-phrase-finder')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.phrases('green tea. green tea.')[0].phrase === 'green tea' }, { name: 'has a screen', ok: !!K.TOOLS['repeated-phrase-finder'] }];
    },
  });
})(window.PW);
