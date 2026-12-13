/* Invoice Generator: Make a clean PDF invoice with tax, discounts and what is still owed. Built on tools/_biz-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_biz-kit.js';
  PW.define('invoice-generator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.bizKit.doc(root, 'invoice-generator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      try { localStorage.removeItem('pw:biz:doc:invoice-generator'); } catch (e) { /* ignore */ }
      const out = [], root = PW.h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready;
      const bytes = await api.pdfBytes(), head = String.fromCharCode(...bytes.slice(0, 5));
      out.push({ name: 'makes a PDF', ok: head === '%PDF-' && bytes.length > 800 });
      out.push({ name: 'preview lists every line', ok: api.preview().querySelectorAll('tbody tr').length >= api.d.items.length });
      out.push({ name: 'invoice total is 1650 plus 13% tax', ok: Math.abs(api.totals().total - 1864.5) < 1e-9 });
      api.d.items.push({ desc: 'Ünïcode ✓ line ☃', qty: 1, price: 1 }); const b2 = await api.pdfBytes();
      out.push({ name: 'odd characters do not break the PDF', ok: b2.length > 800 });
      root.remove();
      return out;
    },
  });
})(window.PW);
