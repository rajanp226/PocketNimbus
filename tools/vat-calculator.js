/* Sales Tax Calculator: Add tax to a price, or take it out of a total. VAT, GST, HST. Built on tools/_biz-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_biz-kit.js';
  PW.define('vat-calculator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.bizKit.calc(root, 'vat-calculator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const out = [], root = PW.h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready, r = api.results();
      out.push({ name: '100 plus 13% is 113', ok: Math.abs(r[2][1] - 113) < 1e-9 }); api.set('mode', 'including tax'); const r2 = api.results(); out.push({ name: '113 including 13% is 100 before tax', ok: Math.abs(r2[0][1] - 100 / 1.13) < 1e-9 });
      out.push({ name: 'shows its results', ok: api.out().querySelectorAll('.bz-r').length === r.length });
      root.remove();
      return out;
    },
  });
})(window.PW);
