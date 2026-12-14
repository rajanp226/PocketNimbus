/* Random Base64: Random Base64 and URL-safe Base64 tokens. Built on tools/_sec-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_sec-kit.js';
  PW.define('random-base64', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.secKit.mount(root, 'random-base64')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.secKit, out = [];
      out.push({ name: 'URL-safe without padding', ok: /^[A-Za-z0-9_-]{43}$/.test(K.randomB64({ bytes: 32, url: true, pad: false })[0]) });
      return out;
    },
  });
})(window.PW);
