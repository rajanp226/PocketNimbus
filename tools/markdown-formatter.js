/* Markdown Formatter: Tidy Markdown headings, lists, spacing and code fences. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('markdown-formatter', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'markdown-formatter')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.mdFormat('#Title Here\n* a') === '# Title Here\n\n- a\n' }, { name: 'has a screen', ok: !!K.TOOLS['markdown-formatter'] }];
    },
  });
})(window.PW);
