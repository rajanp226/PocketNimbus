/* Contrast Checker: WCAG AA and AAA checks for text and background colours, with fixes that pass. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('contrast-checker', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'contrast-checker')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: 'Black on white is 21:1', ok: Math.round(D.contrast(D.parseColor('#000'), D.parseColor('#fff'))) === 21 });
      return out;
    },
  });
})(window.PW);
