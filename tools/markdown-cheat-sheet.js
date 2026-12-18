/* markdown-cheat-sheet: a Markdown tool in Developer tools. Screen in tools/_md-kit.js, logic in tools/_md-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_md-kit.js';
  PW.define('markdown-cheat-sheet', {
    mountWait: 300,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.mdKit.mount(root, 'markdown-cheat-sheet'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.mdKit.selfTest('markdown-cheat-sheet', (M, K) => /<kbd>/.test(K.mdToHtml('Press <kbd>Ctrl</kbd> + <kbd>C</kbd>')));
    },
  });
})(window.PW);
