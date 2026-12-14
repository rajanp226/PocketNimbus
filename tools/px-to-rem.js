/* PX to REM: Convert pixels and rem, or a whole stylesheet. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('px-to-rem', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'px-to-rem')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: '24px is 1.5rem', ok: D.convertCssPx('a{padding:24px;border:1px}', 16, true) === 'a{padding:1.5rem;border:1px}' });
      return out;
    },
  });
})(window.PW);
