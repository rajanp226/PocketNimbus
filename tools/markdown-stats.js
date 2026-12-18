/* markdown-stats: a Markdown tool in Developer tools. Screen in tools/_md-kit.js, logic in tools/_md-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_md-kit.js';
  PW.define('markdown-stats', {
    mountWait: 300,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.mdKit.mount(root, 'markdown-stats'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.mdKit.selfTest('markdown-stats', (M) => M.mdStats('# A\n\nOne two three.').words === 4);
    },
  });
})(window.PW);
