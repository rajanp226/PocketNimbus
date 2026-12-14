/* CSS Button: Design a button with hover, press and focus styles. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('css-button', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'css-button')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      const b = D.button({ bg: '#000', text: 'auto', py: 10, px: 20, weight: 600, size: 16, radius: 8, border: 0, shadow: 0 }); out.push({ name: 'White text on black', ok: b.base.some(([k, v]) => k === 'color' && v === '#ffffff') });
      return out;
    },
  });
})(window.PW);
