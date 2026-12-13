/* Barcode Generator: Code 128, EAN-13 and UPC-A barcodes as SVG or PNG. Built on tools/_code-kit.js. */
(function (PW) {
  'use strict';
  const load = () => PW.loadScript('tools/_biz-kit.js').then(() => PW.loadScript('tools/_code-kit.js'));
  PW.define('barcode-generator', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.codeKit.barcodeTool(root)); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const out = [];
      out.push({ name: 'EAN-13 adds the check digit', ok: PW.codeKit.ean13('590123412345').text === '5901234123457' });
      out.push({ name: 'EAN-13 has 95 modules', ok: PW.codeKit.ean13('590123412345').bars.reduce((a, b) => a + b, 0) === 95 });
      out.push({ name: 'Code 128 refuses emoji', ok: (() => { try { PW.codeKit.code128('hi ✓'); return false; } catch (e) { return true; } })() });
      return out;
    },
  });
})(window.PW);
