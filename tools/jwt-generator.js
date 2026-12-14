/* JWT Generator: Sign your own claims into a JWT with a secret or private key. Built on tools/_sec-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_sec-kit.js';
  PW.define('jwt-generator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.secKit.mount(root, 'jwt-generator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.secKit, out = [];
      const kp = await K.keyPair('ec-p256'); const t = await K.signJwt({ alg: 'ES256' }, { a: 1 }, kp.privatePem); out.push({ name: 'ES256 token verifies', ok: (await K.verifyJwt(t, kp.publicPem)).ok });
      return out;
    },
  });
})(window.PW);
