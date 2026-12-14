/* Clamp Generator: Fluid clamp() values that grow between two screen widths. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('clamp-generator', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'clamp-generator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      const f = D.fluid(16, 32, 400, 1200, 16, 'rem'); out.push({ name: 'Ends at the right sizes', ok: Math.round(f.at(400)) === 16 && Math.round(f.at(1200)) === 32 });
      return out;
    },
  });
})(window.PW);
