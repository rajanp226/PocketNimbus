/* Sentence Case: Capitalize only the first word of each sentence. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('sentence-case', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'sentence-case')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.sentenceCase('hello. bye', { keepCaps: false }) === 'Hello. Bye' }, { name: 'has a screen', ok: !!K.TOOLS['sentence-case'] }];
    },
  });
})(window.PW);
