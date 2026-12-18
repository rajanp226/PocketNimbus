/* markdown-merger: a Markdown tool in Developer tools. Screen in tools/_md-kit.js, logic in tools/_md-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_md-kit.js';
  PW.define('markdown-merger', {
    mountWait: 400,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.mdKit.mount(root, 'markdown-merger'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.mdKit.selfTest('markdown-merger', (M) => /# a/.test(M.mergeDocs([{ name: 'a.md', text: 'x' }, { name: 'b.md', text: 'y' }], { titles: true })));
    },
  });
})(window.PW);
