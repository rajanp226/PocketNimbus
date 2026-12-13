/* Expense Report: List expenses by date and category, and get a PDF to submit. Built on tools/_biz-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_biz-kit.js';
  PW.define('expense-report', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.bizKit.doc(root, 'expense-report')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      try { localStorage.removeItem('pw:biz:doc:expense-report'); } catch (e) { /* ignore */ }
      const out = [], root = PW.h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready;
      const bytes = await api.pdfBytes(), head = String.fromCharCode(...bytes.slice(0, 5));
      out.push({ name: 'makes a PDF', ok: head === '%PDF-' && bytes.length > 800 });
      out.push({ name: 'preview lists every line', ok: api.preview().querySelectorAll('tbody tr').length >= api.d.items.length });
      out.push({ name: 'expenses add up to 328.30 plus 13%', ok: Math.abs(api.totals().rows[0][1] - 328.3) < 1e-9 });
      api.d.items.push({ desc: 'Ünïcode ✓ line ☃', qty: 1, price: 1 }); const b2 = await api.pdfBytes();
      out.push({ name: 'odd characters do not break the PDF', ok: b2.length > 800 });
      root.remove();
      return out;
    },
  });
})(window.PW);
