/* Aspect Ratio: Find a ratio from width and height and work out new sizes. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('aspect-ratio', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'aspect-ratio')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: '1920 × 1080 is 16:9', ok: D.ratioOf(1920, 1080).label === '16:9' });
      return out;
    },
  });
})(window.PW);
