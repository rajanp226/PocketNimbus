/* Text Redactor: Hide emails, phone and card numbers and other details in text. Built on tools/_sec-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_sec-kit.js';
  PW.define('text-redactor', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.secKit.mount(root, 'text-redactor')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.secKit, out = [];
      const r = K.redact('Mail a@b.co or call (416) 555-0199', { types: { email: 1, phone: 1 }, mask: 'label' }); out.push({ name: 'hides email and phone', ok: r.text === 'Mail [EMAIL] or call [PHONE]' });
      return out;
    },
  });
})(window.PW);
