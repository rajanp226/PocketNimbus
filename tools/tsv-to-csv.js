/* TSV to CSV: Turn tab-separated text into a CSV that opens correctly. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('tsv-to-csv', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'tsv-to-csv')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      out.push({ name: 'tabs to commas with quotes', ok: D.toCSV(D.parseCSV('a\tb,c', { delim: 'tab' }).rows) === 'a,"b,c"\n' });
      return out;
    },
  });
})(window.PW);
