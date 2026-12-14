/* CSV Cleaner: Trim spaces, remove empty rows and columns, fix capitals and invisible characters. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('csv-cleaner', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'csv-cleaner')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      const r = D.cleanTable(['a','b'], [[' x  y ',''],['','']], { trim: true, collapse: true, blankRows: true, blankCols: true }); out.push({ name: 'trims and drops empty rows and columns', ok: r.body.length === 1 && r.head.length === 1 && r.body[0][0] === 'x y' });
      return out;
    },
  });
})(window.PW);
