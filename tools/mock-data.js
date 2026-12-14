/* Mock Data Generator: Make realistic fake test data as JSON, CSV or SQL. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('mock-data', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'mock-data')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      const r = D.mockRows([{ name: 'e', type: 'email' }, { name: 'n', type: 'int', min: 1, max: 3 }], { rows: 50, seed: 'x' }); out.push({ name: 'makes safe, repeatable data', ok: r.length === 50 && r.every((x) => /@example\./.test(x[0]) && x[1] >= 1 && x[1] <= 3) && JSON.stringify(r) === JSON.stringify(D.mockRows([{ name: 'e', type: 'email' }, { name: 'n', type: 'int', min: 1, max: 3 }], { rows: 50, seed: 'x' })) });
      return out;
    },
  });
})(window.PW);
