/* Statistics Calculator: Mean, median, mode, quartiles, standard deviation and more from a list of numbers. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('statistics-calculator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'statistics-calculator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      const s = D.stats([2,4,4,4,5,5,7,9]); out.push({ name: 'mean, median and SD', ok: s.mean === 5 && s.median === 4.5 && s.populationSD === 2 });
      return out;
    },
  });
})(window.PW);
