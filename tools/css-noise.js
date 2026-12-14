/* CSS Noise: Grain and noise backgrounds in pure CSS, no image file. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('css-noise', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'css-noise')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: 'Uses feTurbulence', ok: /feTurbulence/.test(D.noiseSvg({ size: 100, type: 'fractal', freq: 80, octaves: 3, seed: 1, mono: true, opacity: 30 })) });
      return out;
    },
  });
})(window.PW);
