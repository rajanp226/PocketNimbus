/* Encrypt Text: Lock a message with a passphrase (AES-256) to send safely. Built on tools/_sec-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_sec-kit.js';
  PW.define('encrypt-text', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.secKit.mount(root, 'encrypt-text')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.secKit, out = [];
      const c = await K.encryptText('hi', 'pw'); out.push({ name: 'locks and opens', ok: (await K.decryptText(c, 'pw')).text === 'hi' });
      return out;
    },
  });
})(window.PW);
