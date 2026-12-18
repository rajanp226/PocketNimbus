/* csv-to-markdown: a Markdown tool in Developer tools. Screen in tools/_md-kit.js, logic in tools/_md-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_md-kit.js';
  PW.define('csv-to-markdown', {
    mountWait: 300,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.mdKit.mount(root, 'csv-to-markdown'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.mdKit.selfTest('csv-to-markdown', (M) => M.makeTable(M.parseDelimited('a,b\n"x, y",2', 'auto')).includes('x, y'));
    },
  });
})(window.PW);
