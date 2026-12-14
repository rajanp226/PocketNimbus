/* browser-info: a Developer tool. Screen and logic in tools/_dev-kit.js and tools/_dev-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_dev-kit.js';
  PW.define('browser-info', {
    mountWait: 300,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.devKit.mount(root, 'browser-info'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.devKit.selfTest('browser-info', (C) => !!C.parseUA(navigator.userAgent).browser);
    },
  });
})(window.PW);
