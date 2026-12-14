/* Text Analyzer: Word frequency, readability, sentence length and keyword density. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('text-analyzer', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'text-analyzer')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.wordFreq('cat cat dog', {}).list[0].word === 'cat' }, { name: 'has a screen', ok: !!K.TOOLS['text-analyzer'] }];
    },
  });
})(window.PW);
