/* Markdown Table of Contents: Make a linked table of contents from Markdown headings. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('markdown-toc', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'markdown-toc')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.mdToc('# A\n## B', { min: 1 }) === '- [A](#a)\n  - [B](#b)' }, { name: 'has a screen', ok: !!K.TOOLS['markdown-toc'] }];
    },
  });
})(window.PW);
