/* Loan Calculator: Monthly payment, total interest and how extra payments help. Built on tools/_util-kit.js. */
(function (PW) {
  'use strict';
  const load = () => PW.loadScript('tools/_util-core.js').then(() => PW.loadScript('tools/_util-kit.js'));
  PW.define('loan-calculator', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.utilKit.mount(root, 'loan-calculator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const K = PW.utilKit, out = [], root = PW.h('div'); document.body.appendChild(root);
      const api = await K.mount(root, 'loan-calculator', { example: true }), r = api.results(); out.push({ name: 'example works', ok: !r.err && r.rows.length > 0 });
      if (K.C['loan-calculator'].expect) out.push({ name: 'example gives ' + K.C['loan-calculator'].expect, ok: !r.err && K.digits(K.fmt(r.rows[0][2], r.rows[0][1])) === K.digits(K.C['loan-calculator'].expect) });
      out.push({ name: 'shows its results', ok: !!api.out().querySelector('.ut-res') });
      root.remove();
      return out;
    },
  });
})(window.PW);
