/* JSON to CSV: Turn a list of JSON objects into a CSV, with nested keys as columns. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('json-to-csv', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'json-to-csv')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      const r = D.jsonToRows([{ a: 1, b: { c: 2 } }]); out.push({ name: 'flattens into columns', ok: r.head.join() === 'a,b.c' && r.body[0].join() === '1,2' });
      return out;
    },
  });
})(window.PW);
