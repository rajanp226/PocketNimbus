/* JSON Formatter: Pretty-print JSON with the indent you choose, and see any error’s line. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('json-formatter', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'json-formatter')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      out.push({ name: 'indents with 2 spaces', ok: D.stringify({ a: [1] }, 2) === '{\n  "a": [\n    1\n  ]\n}' });
      const big = '{"id":12345678901234567890,"x":0.12345678901234567891}', k = D.keepNumbers(big);
      out.push({ name: 'very long numbers keep every digit', ok: D.restoreNumbers(D.stringify(JSON.parse(k.text), 2), k.nums) === '{\n  "id": 12345678901234567890,\n  "x": 0.12345678901234567891\n}' });
      return out;
    },
  });
})(window.PW);
