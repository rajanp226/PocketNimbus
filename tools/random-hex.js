/* Random Hex: Random hex strings for keys, salts and tokens. Built on tools/_sec-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_sec-kit.js';
  PW.define('random-hex', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.secKit.mount(root, 'random-hex')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.secKit, out = [];
      out.push({ name: '16 bytes is 32 hex digits', ok: /^[0-9a-f]{32}$/.test(K.randomHex({ bytes: 16 })[0]) });
      return out;
    },
  });
})(window.PW);
