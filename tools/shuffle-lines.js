/* Shuffle Lines: Put lines in a random order. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('shuffle-lines', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'shuffle-lines')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.shuffleLines('1\n2\n3').split('\n').sort().join() === '1,2,3' }, { name: 'has a screen', ok: !!K.TOOLS['shuffle-lines'] }];
    },
  });
})(window.PW);
