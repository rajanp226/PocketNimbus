/* CSV Duplicates: Find, count, mark or remove duplicate rows, by all columns or the ones you pick. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('csv-duplicates', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'csv-duplicates')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      const r = D.dedupeRows(['a','b'], [['1','x'],['1','X'],['2','y']], { cols: ['a','b'], caseless: true, mode: 'remove' }); out.push({ name: 'removes duplicates ignoring capitals', ok: r.body.length === 2 && r.extra === 1 });
      return out;
    },
  });
})(window.PW);
