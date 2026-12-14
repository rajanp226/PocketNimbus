/* DPI Calculator: Print sizes from pixels, and screen pixel density. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('dpi-calculator', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'dpi-calculator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: '1920 × 1080 at 24in is about 92 PPI', ok: Math.round(D.screenPpi(1920, 1080, 24).ppi) === 92 });
      return out;
    },
  });
})(window.PW);
