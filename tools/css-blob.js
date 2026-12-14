/* CSS Blob: Organic blob shapes as SVG or CSS border-radius. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('css-blob', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'css-blob')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: 'Same number, same shape', ok: D.blobPath(5, 6, 50, 400) === D.blobPath(5, 6, 50, 400) && /Z$/.test(D.blobPath(5, 6, 50, 400)) });
      return out;
    },
  });
})(window.PW);
