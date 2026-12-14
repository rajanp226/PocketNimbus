/* Markdown Preview: See pasted Markdown as a formatted page. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('markdown-preview', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'markdown-preview')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.mdToHtml('**b**').includes('<strong>b</strong>') }, { name: 'has a screen', ok: !!K.TOOLS['markdown-preview'] }];
    },
  });
})(window.PW);
