/* Paragraph Counter: Count paragraphs and words in each. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('paragraph-counter', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'paragraph-counter')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.paragraphs('a\n\nb').length === 2 }, { name: 'has a screen', ok: !!K.TOOLS['paragraph-counter'] }];
    },
  });
})(window.PW);
