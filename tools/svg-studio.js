/* SVG Studio: Preview, export to PNG, optimize, inspect and tidy SVG in one place. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('svg-studio', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'svg-studio')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: 'Reads the size', ok: D.svgSize('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"/>').w === 30 });
      return out;
    },
  });
})(window.PW);
