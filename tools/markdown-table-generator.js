/* markdown-table-generator: a Markdown tool in Developer tools. Screen in tools/_md-kit.js, logic in tools/_md-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_md-kit.js';
  PW.define('markdown-table-generator', {
    mountWait: 400,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.mdKit.mount(root, 'markdown-table-generator'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.mdKit.selfTest('markdown-table-generator', (M) => M.makeTable([['a', 'b'], ['1', '2']], { align: ['', 'right'] }).split('\n')[1] === '| --- | --: |');
    },
  });
})(window.PW);
