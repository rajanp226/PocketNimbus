/* Decrypt Text: Open a message locked with Encrypt Text, using its passphrase. Built on tools/_sec-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_sec-kit.js';
  PW.define('decrypt-text', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.secKit.mount(root, 'decrypt-text')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.secKit, out = [];
      const c = await K.encryptText('hi', 'pw'); let wrong = false; try { await K.decryptText(c, 'no'); } catch (e) { wrong = true; } out.push({ name: 'wrong passphrase is refused', ok: wrong });
      return out;
    },
  });
})(window.PW);
