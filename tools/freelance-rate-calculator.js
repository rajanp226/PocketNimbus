/* Freelance Rate: The hourly and day rate you need to earn what you want. Built on tools/_biz-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_biz-kit.js';
  PW.define('freelance-rate-calculator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.bizKit.calc(root, 'freelance-rate-calculator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const out = [], root = PW.h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready, r = api.results();
      out.push({ name: 'rate covers income, costs and tax', ok: Math.abs(r[0][1] - (76000 / 0.75) / (25 * 46)) < 1e-9 });
      out.push({ name: 'shows its results', ok: api.out().querySelectorAll('.bz-r').length === r.length });
      root.remove();
      return out;
    },
  });
})(window.PW);
