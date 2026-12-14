/* CSV Validator: Check a CSV for unclosed quotes, short or long rows and repeated headers. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('csv-validator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'csv-validator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      const r = D.validateCSV('a,b\n1\n'); out.push({ name: 'finds a short row', ok: r.issues.length === 1 && r.issues[0].line === 2 });
      return out;
    },
  });
})(window.PW);
