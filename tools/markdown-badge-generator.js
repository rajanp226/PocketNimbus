/* markdown-badge-generator: a Markdown tool in Developer tools. Screen in tools/_md-kit.js, logic in tools/_md-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_md-kit.js';
  PW.define('markdown-badge-generator', {
    mountWait: 400,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.mdKit.mount(root, 'markdown-badge-generator'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.mdKit.selfTest('markdown-badge-generator', (M) => M.shieldsUrl('build', 'passing', 'green', {}) === 'https://img.shields.io/badge/build-passing-green');
    },
  });
})(window.PW);
