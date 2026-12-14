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
      return out;
    },
  });
})(window.PW);
