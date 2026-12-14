/* Golden Ratio: Split sizes by the golden ratio and build a golden type scale. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('golden-ratio', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'golden-ratio')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: 'Phi', ok: Math.abs(D.PHI - 1.6180339887) < 1e-9 });
      return out;
    },
  });
})(window.PW);
