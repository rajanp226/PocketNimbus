/* Border Radius: Rounded corners for each side, in px, % or rem. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('border-radius', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'border-radius')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: 'Mixed corners', ok: D.borderRadius({ linked: false, tl: 10, tr: 20, br: 30, bl: 40, unit: 'px' }) === '10px 20px 30px 40px' });
      return out;
    },
  });
})(window.PW);
