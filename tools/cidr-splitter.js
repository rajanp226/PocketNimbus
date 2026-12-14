/* cidr-splitter: a Developer tool. Screen and logic in tools/_dev-kit.js and tools/_dev-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_dev-kit.js';
  PW.define('cidr-splitter', {
    mountWait: 300,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.devKit.mount(root, 'cidr-splitter'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.devKit.selfTest('cidr-splitter', (C) => C.cidrSplit('10.0.0.0/22', 24, 10).total === 4);
    },
  });
})(window.PW);
