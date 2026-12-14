/* regex-extractor: a Developer tool. Screen and logic in tools/_dev-kit.js and tools/_dev-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_dev-kit.js';
  PW.define('regex-extractor', {
    mountWait: 300,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.devKit.mount(root, 'regex-extractor'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.devKit.selfTest('regex-extractor', (C) => C.matchAll(C.makeRegex('\\d+', 'g'), 'a1 b22').map((m) => m.text).join() === '1,22');
    },
  });
})(window.PW);
