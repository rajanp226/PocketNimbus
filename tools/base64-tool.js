/* Base64 Encoder & Decoder: Turn text or files into Base64 and back. Built on tools/_sec-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_sec-kit.js';
  PW.define('base64-tool', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.secKit.mount(root, 'base64-tool')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.secKit, out = [];
      out.push({ name: 'round trip with emoji', ok: new TextDecoder().decode(K.fromB64(K.b64url(new TextEncoder().encode('Hi 👋')))) === 'Hi 👋' && K.b64(new TextEncoder().encode('Man')) === 'TWFu' });
      return out;
    },
  });
})(window.PW);
