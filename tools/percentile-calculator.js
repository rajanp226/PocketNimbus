/* Percentile Calculator: Find any percentile of your numbers, or where a value ranks. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('percentile-calculator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'percentile-calculator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      out.push({ name: 'matches Excel PERCENTILE.INC', ok: D.percentile([1,2,3,4], 25, 'inclusive') === 1.75 });
      return out;
    },
  });
})(window.PW);
