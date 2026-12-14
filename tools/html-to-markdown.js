/* HTML to Markdown: Convert HTML into Markdown. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('html-to-markdown', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'html-to-markdown')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.htmlToMd('<h1>T</h1><p><b>x</b></p>') === '# T\n\n**x**\n' }, { name: 'has a screen', ok: !!K.TOOLS['html-to-markdown'] }];
    },
  });
})(window.PW);
