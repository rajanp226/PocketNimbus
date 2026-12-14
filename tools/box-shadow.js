/* Box Shadow: Soft layered CSS box shadows with a live preview. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('box-shadow', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'box-shadow')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: 'Three layers', ok: D.boxShadow({ x: 0, y: 10, blur: 30, spread: 0, color: '#000', opacity: 30, layers: 3 }).split('),').length === 3 });
      return out;
    },
  });
})(window.PW);
