/* CSV Formatter: Tidy a CSV: trim values, even out rows, set quotes and line endings. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('csv-formatter', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'csv-formatter')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      out.push({ name: 'quotes text only', ok: D.toCSV([['a','1']], { quote: 'text' }) === '"a",1\n' });
      return out;
    },
  });
})(window.PW);
