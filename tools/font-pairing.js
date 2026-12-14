/* Font Pairing: Try heading and body font pairs on a sample page. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('font-pairing', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'font-pairing')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: 'Ready pairs listed', ok: K.STACKS.length > 20 });
      return out;
    },
  });
})(window.PW);
