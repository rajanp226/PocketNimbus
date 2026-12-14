/* Text Shadow: Drop, neon, long, outline and retro CSS text shadows. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('text-shadow', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'text-shadow')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: 'Neon has a glow', ok: /0 0 20px/.test(D.textShadow({ style: 'neon', color: '#f0f', opacity: 100 })) });
      return out;
    },
  });
})(window.PW);
