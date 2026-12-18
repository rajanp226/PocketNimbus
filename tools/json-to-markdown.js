/* json-to-markdown: a Markdown tool in Developer tools. Screen in tools/_md-kit.js, logic in tools/_md-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_md-kit.js';
  PW.define('json-to-markdown', {
    mountWait: 300,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.mdKit.mount(root, 'json-to-markdown'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.mdKit.selfTest('json-to-markdown', (M) => /\|\s+a \|\s+b \|/.test(M.jsonToMd([{ a: 1, b: 2 }], {})));
    },
  });
})(window.PW);
