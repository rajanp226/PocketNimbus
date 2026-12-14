/* CSV Analyzer: See each column’s type, gaps, distinct values, min, max and average. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('csv-analyzer', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'csv-analyzer')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      const p = D.profile(['n','t'], [['1','a'],['3',''],['5','b']], { nulls: D.NULLS }); out.push({ name: 'profiles numbers and gaps', ok: p[0].numeric && p[0].mean === 3 && p[1].empty === 1 });
      return out;
    },
  });
})(window.PW);
