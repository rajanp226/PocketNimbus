/* CSV Delimiter Converter: Change a CSV’s delimiter between comma, semicolon, tab, pipe or your own. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('csv-delimiter', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'csv-delimiter')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      out.push({ name: 'semicolon to comma', ok: D.toCSV(D.parseCSV('a;b\n1;2').rows, { delim: ',' }) === 'a,b\n1,2\n' && D.detectDelim('a;b\n1;2') === ';' });
      return out;
    },
  });
})(window.PW);
