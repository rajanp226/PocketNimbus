/* CSV Split Column: Split one column into several, at a comma, space or pattern. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('csv-split-column', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'csv-split-column')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      const r = D.splitColumn(['n'], [['Ana Silva']], { col: 'n', mode: 'space', names: 'first, last' }); out.push({ name: 'splits a name in two', ok: r.head.join() === 'first,last' && r.body[0].join() === 'Ana,Silva' });
      return out;
    },
  });
})(window.PW);
