/* Palette Generator: Shades, complementary, triadic and more from one colour, as CSS, Tailwind or JSON. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('palette-generator', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'palette-generator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      const p = D.palette('#3b82f6', 'shades'); out.push({ name: '11 shades from blue', ok: p.length === 11 && /^#/.test(p[0].hex) });
      return out;
    },
  });
})(window.PW);
