/* TOTP Code Generator: Live 2FA codes from a secret key or otpauth link. Built on tools/_sec-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_sec-kit.js';
  PW.define('totp-generator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.secKit.mount(root, 'totp-generator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.secKit, out = [];
      const s = K.toB32(new TextEncoder().encode('12345678901234567890')); const r = await K.totp(s, { digits: 8, time: 59000 }); out.push({ name: 'RFC 6238 test code', ok: r.code === '94287082' });
      return out;
    },
  });
})(window.PW);
