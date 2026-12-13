/* CPM Calculator: Cost per 1,000 impressions for an ad campaign. Built on tools/_biz-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_biz-kit.js';
  PW.define('cpm-calculator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.bizKit.calc(root, 'cpm-calculator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const out = [], root = PW.h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready, r = api.results();
      out.push({ name: '300 for 120000 views is 2.50 CPM', ok: Math.abs(r[0][1] - 2.5) < 1e-9 });
      out.push({ name: 'shows its results', ok: api.out().querySelectorAll('.bz-r').length === r.length });
      root.remove();
      return out;
    },
  });
})(window.PW);
