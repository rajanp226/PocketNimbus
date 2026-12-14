/* JWT Inspector: Check a JWT’s signature with a secret or public key, and spot risky settings. Built on tools/_sec-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_sec-kit.js';
  PW.define('jwt-inspect', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.secKit.mount(root, 'jwt-inspect')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.secKit, out = [];
      out.push({ name: 'sample signature checks out', ok: (await K.verifyJwt(K.SAMPLE_JWT, K.SAMPLE_SECRET)).ok && !(await K.verifyJwt(K.SAMPLE_JWT, 'wrong')).ok });
      return out;
    },
  });
})(window.PW);
