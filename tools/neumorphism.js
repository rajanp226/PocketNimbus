/* Neumorphism: Soft UI shapes with matching light and dark shadows. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('neumorphism', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'neumorphism')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      const r = D.neumorph({ color: '#e0e5ec', distance: 10, blur: 20, intensity: 50, radius: 20, shape: 'flat', light: 'top-left' }); out.push({ name: 'Two shadows', ok: r.dark !== r.light && /,/.test(r.decls[2][1]) });
      return out;
    },
  });
})(window.PW);
