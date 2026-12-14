/* octal-converter: a Developer tool. Screen and logic in tools/_dev-kit.js and tools/_dev-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_dev-kit.js';
  PW.define('octal-converter', {
    mountWait: 300,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.devKit.mount(root, 'octal-converter'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.devKit.selfTest('octal-converter', (C) => C.octDecode(C.octEncode('Hi', ' ')) === 'Hi');
    },
  });
})(window.PW);
