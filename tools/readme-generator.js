/* readme-generator: a Markdown tool in Developer tools. Screen in tools/_md-kit.js, logic in tools/_md-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_md-kit.js';
  PW.define('readme-generator', {
    mountWait: 600,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.mdKit.mount(root, 'readme-generator'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.mdKit.selfTest('readme-generator', (M) => /## Installation/.test(M.buildMd(M.readme({ name: 'X', install: 'npm i x' }))));
    },
  });
})(window.PW);
