/* Secret Generator: API keys, webhook and JWT secrets, ready for your .env file. Built on tools/_sec-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_sec-kit.js';
  PW.define('secret-generator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.secKit.mount(root, 'secret-generator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.secKit, out = [];
      out.push({ name: 'Rails key is 128 hex', ok: /^[0-9a-f]{128}$/.test(K.secret({ kind: 'rails' }).value) }); out.push({ name: 'API key keeps its prefix', ok: K.secret({ kind: 'api', bytes: 32, prefix: 'sk_' }).value.startsWith('sk_') });
      return out;
    },
  });
})(window.PW);
