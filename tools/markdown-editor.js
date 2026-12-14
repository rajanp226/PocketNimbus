/* Markdown Editor: Write Markdown with a live preview beside it, then save it as Markdown or HTML. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('markdown-editor', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'markdown-editor')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.mdToHtml('# Hi').includes('<h1 id="hi">Hi</h1>') }, { name: 'has a screen', ok: !!K.TOOLS['markdown-editor'] }];
    },
  });
})(window.PW);
