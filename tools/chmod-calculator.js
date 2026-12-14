/* chmod-calculator: a Developer tool. Screen and logic in tools/_dev-kit.js and tools/_dev-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_dev-kit.js';
  PW.define('chmod-calculator', {
    mountWait: 300,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.devKit.mount(root, 'chmod-calculator'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.devKit.selfTest('chmod-calculator', (C) => C.chmodInfo(C.chmodParse('rwxr-xr-x')).octal === '755');
    },
  });
})(window.PW);
