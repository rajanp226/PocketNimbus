/* Amount in Words: Write a number out in words, for cheques and contracts. Built on tools/_biz-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_biz-kit.js';
  PW.define('amount-in-words', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.bizKit.words(root)); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const W = PW.bizKit.amountInWords, out = [];
      out.push({ name: 'cheque style', ok: W(1234.56, 'USD', 'cheque') === 'One thousand two hundred thirty-four and 56/100 dollars' });
      out.push({ name: 'spoken style', ok: W(21.01, 'CAD', 'spoken') === 'Twenty-one dollars and one cent' });
      out.push({ name: 'millions', ok: W(3000005, 'EUR', 'spoken') === 'Three million five euros' });
      out.push({ name: 'rounding 0.999 to the next whole', ok: W(0.999, 'USD', 'cheque') === 'One and 00/100 dollars' });
      out.push({ name: 'pounds and pence', ok: W(1.5, 'GBP', 'spoken') === 'One pound and fifty pence' });
      return out;
    },
  });
})(window.PW);
