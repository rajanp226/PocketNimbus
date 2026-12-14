/* Line Counter: Count lines, blank lines and repeats. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('line-counter', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'line-counter')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.stats('a\n\nb').blankLines === 1 }, { name: 'has a screen', ok: !!K.TOOLS['line-counter'] }];
    },
  });
})(window.PW);
