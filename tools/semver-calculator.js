/* semver-calculator: a Developer tool. Screen and logic in tools/_dev-kit.js and tools/_dev-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_dev-kit.js';
  PW.define('semver-calculator', {
    mountWait: 300,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.devKit.mount(root, 'semver-calculator'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.devKit.selfTest('semver-calculator', (C) => C.semverInc('1.2.3', 'minor') === '1.3.0' && C.semverSatisfies('1.4.0', '^1.2.0'));
    },
  });
})(window.PW);
