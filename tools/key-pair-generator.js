/* Key Pair Generator: ECDSA, Ed25519, X25519 or RSA key pairs as PEM and JWK. Built on tools/_sec-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_sec-kit.js';
  PW.define('key-pair-generator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.secKit.mount(root, 'key-pair-generator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.secKit, out = [];
      const r = await K.keyPair('ec-p384'); out.push({ name: 'P-384 PEM and JWK', ok: r.privatePem.includes('BEGIN PRIVATE KEY') && r.jwkPublic.crv === 'P-384' && !r.jwkPublic.d });
      return out;
    },
  });
})(window.PW);
