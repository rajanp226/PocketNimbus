/* Colour Converter: HEX, RGB, HSL, HWB, OKLCH, OKLab and CMYK for any colour, with lighter and darker steps. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('color-converter', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'color-converter')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      const c = D.parseColor('#ff8000'); out.push({ name: 'Orange to HSL', ok: D.formats(c).some(([k, v]) => k === 'HSL' && /30/.test(v)) });
      return out;
    },
  });
})(window.PW);
