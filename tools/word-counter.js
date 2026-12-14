/* Word Counter: Count words, characters, sentences, paragraphs and reading time. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('word-counter', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'word-counter')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.stats('One two. Three!').words === 3 }, { name: 'has a screen', ok: !!K.TOOLS['word-counter'] }];
    },
  });
})(window.PW);
