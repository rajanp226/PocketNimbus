/* CSV to TSV: Turn a CSV into tab-separated text to paste into a spreadsheet. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('csv-to-tsv', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'csv-to-tsv')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      out.push({ name: 'commas to tabs', ok: D.toCSV(D.parseCSV('a,"b c"').rows, { delim: '\t' }) === 'a\tb c\n' });
      return out;
    },
  });
})(window.PW);
