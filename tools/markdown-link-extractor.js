/* Markdown Link Extractor: List all links and pictures in a Markdown file. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('markdown-link-extractor', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'markdown-link-extractor')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.mdLinks('[a](https://x.io)')[0].url === 'https://x.io' }, { name: 'has a screen', ok: !!K.TOOLS['markdown-link-extractor'] }];
    },
  });
})(window.PW);
