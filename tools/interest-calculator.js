/* Interest Calculator: Simple and compound interest side by side. Built on tools/_biz-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_biz-kit.js';
  PW.define('interest-calculator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.bizKit.calc(root, 'interest-calculator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const out = [], root = PW.h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready, r = api.results();
      out.push({ name: '10000 at 5% for 10 years: 5000 simple, 16470.09 compound monthly', ok: Math.abs(r[0][1] - 5000) < 1e-9 && Math.abs(r[2][1] - 16470.09) < 0.01 });
      out.push({ name: 'shows its results', ok: api.out().querySelectorAll('.bz-r').length === r.length });
      root.remove();
      return out;
    },
  });
})(window.PW);
