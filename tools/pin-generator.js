/* PIN Generator: Random PINs that skip easy ones like 1234 and 1111. Built on tools/_sec-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_sec-kit.js';
  PW.define('pin-generator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.secKit.mount(root, 'pin-generator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.secKit, out = [];
      const p = K.pins({ length: 4, count: 200, avoidWeak: true, unique: true }); out.push({ name: '200 different PINs, none easy', ok: new Set(p).size === 200 && !p.some(K.weakPin) && K.weakPin('1234') });
      return out;
    },
  });
})(window.PW);
