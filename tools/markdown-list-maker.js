/* markdown-list-maker: a Markdown tool in Developer tools. Screen in tools/_md-kit.js, logic in tools/_md-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_md-kit.js';
  PW.define('markdown-list-maker', {
    mountWait: 300,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.mdKit.mount(root, 'markdown-list-maker'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.mdKit.selfTest('markdown-list-maker', (M) => M.makeList('a\nb', { style: 'number' }) === '1. a\n2. b');
    },
  });
})(window.PW);
