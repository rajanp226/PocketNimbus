/* CSV Studio: Open a CSV and edit it in a grid: sort, search, add and delete rows and columns. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('csv-studio', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'csv-studio')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      out.push({ name: 'reads a CSV into rows', ok: D.table('a,b\n1,2\n3,4').body.length === 2 });
      return out;
    },
  });
})(window.PW);
