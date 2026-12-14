/* Hash Generator: MD5, SHA-1, SHA-256, SHA-384 and SHA-512 of text, with HMAC. Built on tools/_sec-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_sec-kit.js';
  PW.define('hash-generator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.secKit.mount(root, 'hash-generator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.secKit, out = [];
      const r = await K.hashText('abc'); out.push({ name: 'MD5 and SHA-256 of abc', ok: r[0].value === '900150983cd24fb0d6963f7d28e17f72' && r[2].value === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' });
      return out;
    },
  });
})(window.PW);
