/* html-formatter: a Developer tool. Screen and logic in tools/_dev-kit.js and tools/_dev-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_dev-kit.js';
  PW.define('html-formatter', {
    mountWait: 300,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.devKit.mount(root, 'html-formatter'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.devKit.selfTest('html-formatter', (C) => C.markupFormat('<div><p>x</p></div>', { html: true, indent: '  ', width: 1 }).includes('\n'));
    },
  });
})(window.PW);
