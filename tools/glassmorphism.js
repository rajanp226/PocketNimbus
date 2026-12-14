/* Glassmorphism: Frosted glass cards with backdrop blur, ready for Safari too. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('glassmorphism', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'glassmorphism')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: 'Includes the -webkit- line', ok: D.glass({ tint: '#fff', opacity: 20, radius: 16, border: 30, shadow: 20, blur: 12, saturate: 150 }).some(([k]) => k === '-webkit-backdrop-filter') });
      return out;
    },
  });
})(window.PW);
