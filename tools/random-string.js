/* Random String: Random strings in bulk from letters, numbers or your own characters. Built on tools/_sec-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_sec-kit.js';
  PW.define('random-string', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.secKit.mount(root, 'random-string')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.secKit, out = [];
      const r = K.randomStrings({ length: 10, count: 5, set: 'custom', custom: 'ab' }); out.push({ name: 'uses only your characters', ok: r.list.every((s) => /^[ab]{10}$/.test(s)) });
      return out;
    },
  });
})(window.PW);
