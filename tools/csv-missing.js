/* CSV Missing Values: Find empty cells and fill them, or drop the rows or columns with gaps. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('csv-missing', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'csv-missing')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      const r = D.fillMissing(['n'], [['2'],[''],['4']], { action: 'mean' }); out.push({ name: 'fills with the average', ok: r.body[1][0] === '3' && r.filled === 1 });
      return out;
    },
  });
})(window.PW);
