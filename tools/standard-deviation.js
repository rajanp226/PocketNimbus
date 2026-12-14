/* Standard Deviation Calculator: Sample or population standard deviation, with the working shown. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('standard-deviation', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'standard-deviation')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      const s = D.stats([2,4,4,4,5,5,7,9]); out.push({ name: 'sample SD', ok: Math.abs(s.sampleSD - 2.13809) < 1e-4 });
      return out;
    },
  });
})(window.PW);
