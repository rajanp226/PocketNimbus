/* ipv6-calculator: a Developer tool. Screen and logic in tools/_dev-kit.js and tools/_dev-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_dev-kit.js';
  PW.define('ipv6-calculator', {
    mountWait: 300,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.devKit.mount(root, 'ipv6-calculator'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.devKit.selfTest('ipv6-calculator', (C) => C.ip6Info('2001:db8:0:0:0:0:0:1').short === '2001:db8::1');
    },
  });
})(window.PW);
