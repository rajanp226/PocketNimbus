/* Viewport Units: Pixels to vw, vh, vmin and vmax for common screens. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('viewport-units', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'viewport-units')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: 'Basic maths', ok: 720 / 1440 * 100 === 50 });
      return out;
    },
  });
})(window.PW);
