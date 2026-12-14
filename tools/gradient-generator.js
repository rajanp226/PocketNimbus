/* Gradient Generator: Linear, radial and conic CSS gradients with up to five colours, plus PNG. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('gradient-generator', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'gradient-generator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: 'Two-colour linear gradient', ok: /^linear-gradient\(90deg/.test(D.gradient({ type: 'linear', angle: 90, count: 2, c1: '#000', c2: '#fff' })) });
      return out;
    },
  });
})(window.PW);
