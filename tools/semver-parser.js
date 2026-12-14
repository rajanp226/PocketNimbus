/* semver-parser: a Developer tool. Screen and logic in tools/_dev-kit.js and tools/_dev-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_dev-kit.js';
  PW.define('semver-parser', {
    mountWait: 300,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.devKit.mount(root, 'semver-parser'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.devKit.selfTest('semver-parser', (C) => C.semverCompare(C.semverParse('1.0.0-beta'), C.semverParse('1.0.0')) < 0);
    },
  });
})(window.PW);
