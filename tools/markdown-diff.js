/* Markdown Diff: Compare two Markdown versions and see what changed. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('markdown-diff', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'markdown-diff')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.diffLines('# A', '# B').count.changed === 1 }, { name: 'has a screen', ok: !!K.TOOLS['markdown-diff'] }];
    },
  });
})(window.PW);
