/* Markdown to HTML: Convert Markdown into clean HTML you can paste or save. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('markdown-to-html', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'markdown-to-html')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.mdToHtml('- a').includes('<li>a</li>') }, { name: 'has a screen', ok: !!K.TOOLS['markdown-to-html'] }];
    },
  });
})(window.PW);
