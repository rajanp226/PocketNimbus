/* Add Line Numbers: Number each line of text or code. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('line-numbers', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'line-numbers')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.lineNumbers('a\nb', {}) === '1. a\n2. b' }, { name: 'has a screen', ok: !!K.TOOLS['line-numbers'] }];
    },
  });
})(window.PW);
