/* markdown-table-to-csv: a Markdown tool in Developer tools. Screen in tools/_md-kit.js, logic in tools/_md-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_md-kit.js';
  PW.define('markdown-table-to-csv', {
    mountWait: 300,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.mdKit.mount(root, 'markdown-table-to-csv'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.mdKit.selfTest('markdown-table-to-csv', (M) => M.findTables('|a|b|\n|-|-|\n|1|2|')[0].rows[0][1] === '2');
    },
  });
})(window.PW);
