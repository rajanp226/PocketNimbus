/* Profit Margin: Profit, margin and markup from a cost and a price. Built on tools/_biz-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_biz-kit.js';
  PW.define('profit-margin', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.bizKit.calc(root, 'profit-margin')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const out = [], root = PW.h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready, r = api.results();
      out.push({ name: 'cost 60, price 100 gives a 40% margin', ok: Math.abs(r[1][1] - 40) < 1e-9 && Math.abs(r[2][1] - 66.6666) < 0.01 });
      out.push({ name: 'shows its results', ok: api.out().querySelectorAll('.bz-r').length === r.length });
      root.remove();
      return out;
    },
  });
})(window.PW);
