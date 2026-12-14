/* ip-range-to-cidr: a Developer tool. Screen and logic in tools/_dev-kit.js and tools/_dev-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_dev-kit.js';
  PW.define('ip-range-to-cidr', {
    mountWait: 300,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.devKit.mount(root, 'ip-range-to-cidr'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.devKit.selfTest('ip-range-to-cidr', (C) => C.rangeToCidrs('10.0.0.0', '10.0.0.255').join() === '10.0.0.0/24');
    },
  });
})(window.PW);
