/* Spacing Scale: A spacing system from one base unit, as CSS or Tailwind. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('spacing-scale', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'spacing-scale')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: 'Even steps of 4', ok: D.spacing(4, 'linear', 4).map((x) => x.px).join() === '4,8,12,16' });
      return out;
    },
  });
})(window.PW);
