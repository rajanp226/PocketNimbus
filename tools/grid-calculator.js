/* Grid Calculator: Column widths, gutters and spans for a layout grid. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('grid-calculator', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'grid-calculator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: '12 columns in 1200px', ok: D.gridCalc({ width: 1200, columns: 12, gutter: 24, margin: 24 }).col === 74 });
      return out;
    },
  });
})(window.PW);
