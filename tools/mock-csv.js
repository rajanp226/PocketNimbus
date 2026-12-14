/* Mock CSV Generator: Make a fake CSV file of orders, people or anything you set up. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('mock-csv', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'mock-csv')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      const f = [{ name: 'a', type: 'word' }]; const t = D.mockOutput(f, D.mockRows(f, { rows: 3, seed: 1 }), { format: 'csv' }); out.push({ name: 'writes a header and rows', ok: t.split('\n').filter(Boolean).length === 4 });
      return out;
    },
  });
})(window.PW);
