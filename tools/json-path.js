/* JSON Path: Pick values out of JSON with a JSONPath query. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('json-path', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'json-path')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      const r = D.jsonPath({ a: [{ p: 1 }, { p: 9 }] }, '$.a[?(@.p > 5)].p'); out.push({ name: 'filters with an expression', ok: r.length === 1 && r[0].value === 9 });
      return out;
    },
  });
})(window.PW);
