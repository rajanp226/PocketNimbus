/* markdown-builder: a Markdown tool in Developer tools. Screen in tools/_md-kit.js, logic in tools/_md-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_md-kit.js';
  PW.define('markdown-builder', {
    mountWait: 900,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.mdKit.mount(root, 'markdown-builder'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.mdKit.selfTest('markdown-builder', (M) => /^# T\n\n- a$/m.test(M.buildMd([{ type: 'heading', level: 1, text: 'T' }, { type: 'bullets', items: 'a' }])));
    },
  });
})(window.PW);
