/* hex-encoder: a Developer tool. Screen and logic in tools/_dev-kit.js and tools/_dev-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_dev-kit.js';
  PW.define('hex-encoder', {
    mountWait: 300,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.devKit.mount(root, 'hex-encoder'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.devKit.selfTest('hex-encoder', (C) => C.hexEncode('Hi', ' ', '') === '48 69');
    },
  });
})(window.PW);
