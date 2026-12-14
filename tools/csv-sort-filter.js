/* CSV Sort & Filter: Filter rows by conditions and sort by one or two columns. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('csv-sort-filter', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'csv-sort-filter')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      const r = D.sortFilter(['n'], [['10'],['2'],['33']], { filters: [{ col: 'n', op: 'gt', value: '5' }], sorts: [{ col: 'n', desc: false }] }); out.push({ name: 'filters and sorts numbers', ok: r.body.map((x) => x[0]).join() === '10,33' });
      return out;
    },
  });
})(window.PW);
