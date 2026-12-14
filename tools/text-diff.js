/* Text Diff: Compare two texts and see added, removed and changed lines and words. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('text-diff', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'text-diff')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.diffLines('a\nb', 'a\nc').count.changed === 1 }, { name: 'has a screen', ok: !!K.TOOLS['text-diff'] }];
    },
  });
})(window.PW);
