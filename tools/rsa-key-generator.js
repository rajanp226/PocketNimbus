/* RSA Key Generator: Make a 2048, 3072 or 4096-bit RSA key pair as PEM files. Built on tools/_sec-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_sec-kit.js';
  PW.define('rsa-key-generator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.secKit.mount(root, 'rsa-key-generator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.secKit, out = [];
      const r = await K.rsaKey({ bits: 2048, format: 'pkcs1' }); out.push({ name: 'PKCS#1 PEM', ok: r.privatePem.includes('BEGIN RSA PRIVATE KEY') && r.publicPem.includes('BEGIN RSA PUBLIC KEY') });
      return out;
    },
  });
})(window.PW);
