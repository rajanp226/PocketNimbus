/* xml-formatter: a Developer tool. Screen and logic in tools/_dev-kit.js and tools/_dev-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_dev-kit.js';
  PW.define('xml-formatter', {
    mountWait: 300,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.devKit.mount(root, 'xml-formatter'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.devKit.selfTest('xml-formatter', (C) => C.markupFormat('<a><b>x</b></a>', { indent: '  ' }).includes('\n  <b>x</b>'));
    },
  });
})(window.PW);
