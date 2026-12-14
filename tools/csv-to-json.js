/* CSV to JSON: Turn a CSV into JSON objects, with real numbers and nested keys. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('csv-to-json', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'csv-to-json')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      out.push({ name: 'converts with types', ok: JSON.stringify(D.csvToJSON('a,b\n1,x').data) === '[{"a":1,"b":"x"}]' });
      return out;
    },
  });
})(window.PW);
