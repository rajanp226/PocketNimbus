/* Type Scale: Font sizes from a base and ratio, as CSS variables. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('type-scale', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'type-scale')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      const s = D.typeScale(16, 1.25, 2, 1); out.push({ name: '16px at 1.25 gives 20 and 25', ok: Math.round(s[1].size) === 20 && Math.round(s[0].size) === 25 });
      return out;
    },
  });
})(window.PW);
