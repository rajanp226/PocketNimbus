/* CSV Merge Columns: Join two or more columns into one, with a space or any separator. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('csv-merge-columns', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'csv-merge-columns')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      const r = D.mergeColumns(['f','l'], [['Ana','Silva']], { cols: ['f','l'], sep: ' ', name: 'name' }); out.push({ name: 'joins two columns', ok: r.head.join() === 'name' && r.body[0][0] === 'Ana Silva' });
      return out;
    },
  });
})(window.PW);
