/* Neo Brutalism: Bold blocky cards and buttons with thick borders and hard shadows. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('neo-brutalism', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'neo-brutalism')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: 'Hard shadow', ok: D.brutal({ bg: '#ff0', ink: '#000', shadow: '#000', border: 3, sx: 6, sy: 6, radius: 0 }).some(([k, v]) => k === 'box-shadow' && v === '6px 6px 0 #000') });
      return out;
    },
  });
})(window.PW);
