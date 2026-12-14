/* Responsive Font Size: Fluid body text with line height, plus a media query version. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('responsive-font', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'responsive-font')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      const f = D.fluid(16, 20, 360, 1280, 16, 'rem'); out.push({ name: 'Uses rem and vw', ok: /rem/.test(f.css) && /vw/.test(f.css) });
      return out;
    },
  });
})(window.PW);
