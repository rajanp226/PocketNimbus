/* SVG Optimizer: Make SVG files smaller by removing editor data and rounding numbers. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('svg-optimizer', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'svg-optimizer')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      const r = D.optimizeSvg('<!-- c --><svg xmlns="http://www.w3.org/2000/svg"><path d="M 1.00000 2.00000 L 3 4"/></svg>', { comments: true, precision: 2 }); out.push({ name: 'Comment and zeros removed', ok: !/<!--/.test(r.out) && /M1 2L3 4/.test(r.out) });
      return out;
    },
  });
})(window.PW);
