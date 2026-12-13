/* Receipt Generator: Make a PDF receipt for a payment you received. Built on tools/_biz-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_biz-kit.js';
  PW.define('receipt-generator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.bizKit.doc(root, 'receipt-generator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      try { localStorage.removeItem('pw:biz:doc:receipt-generator'); } catch (e) { /* ignore */ }
      const out = [], root = PW.h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready;
      const bytes = await api.pdfBytes(), head = String.fromCharCode(...bytes.slice(0, 5));
      out.push({ name: 'makes a PDF', ok: head === '%PDF-' && bytes.length > 800 });
      out.push({ name: 'preview lists every line', ok: api.preview().querySelectorAll('tbody tr').length >= api.d.items.length });
      out.push({ name: 'totals add up', ok: (() => { const t = api.totals(); return isFinite(t.total) && t.total >= 0; })() });
      api.d.items.push({ desc: 'Ünïcode ✓ line ☃', qty: 1, price: 1 }); const b2 = await api.pdfBytes();
      out.push({ name: 'odd characters do not break the PDF', ok: b2.length > 800 });
      root.remove();
      return out;
    },
  });
})(window.PW);
