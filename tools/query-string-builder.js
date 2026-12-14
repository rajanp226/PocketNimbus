/* query-string-builder: a Developer tool. Screen and logic in tools/_dev-kit.js and tools/_dev-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_dev-kit.js';
  PW.define('query-string-builder', {
    mountWait: 300,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.devKit.mount(root, 'query-string-builder'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.devKit.selfTest('query-string-builder', (C) => C.buildQuery([{ key: 'a', value: 'b c' }], { space: '%20' }) === 'a=b%20c');
    },
  });
})(window.PW);
