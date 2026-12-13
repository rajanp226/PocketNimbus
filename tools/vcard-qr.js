/* vCard QR: A QR code that saves your contact details to a phone. Built on tools/_code-kit.js. */
(function (PW) {
  'use strict';
  const load = () => PW.loadScript('tools/_biz-kit.js').then(() => PW.loadScript('tools/_code-kit.js'));
  PW.define('vcard-qr', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.codeKit.qrTool(root, true)); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const out = [];
      const v = PW.codeKit.PAYLOADS.vcard.make({ first: 'A', last: 'B', org: 'X, Y', tel: '1', email: '', url: '', title: '', street: '', city: '', region: '', zip: '', country: '', note: '' }); out.push({ name: 'vCard 3.0 with escaped commas', ok: v.startsWith('BEGIN:VCARD\r\nVERSION:3.0') && v.includes('ORG:X\\, Y') && v.endsWith('END:VCARD') });
      return out;
    },
  });
})(window.PW);
