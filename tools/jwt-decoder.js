/* JWT Decoder: Read a JWT’s header and claims, with expiry times in plain dates. Built on tools/_sec-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_sec-kit.js';
  PW.define('jwt-decoder', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.secKit.mount(root, 'jwt-decoder')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.secKit, out = [];
      const d = K.decodeJwt(K.SAMPLE_JWT); out.push({ name: 'reads the sample', ok: d.header.alg === 'HS256' && d.payload.sub === 'user_123' });
      return out;
    },
  });
})(window.PW);
