/* Duplicate Word Finder: Find repeated and overused words, and doubled words like 'the the'. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('duplicate-word-finder', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'duplicate-word-finder')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.doubledWords('the the end').length === 1 }, { name: 'has a screen', ok: !!K.TOOLS['duplicate-word-finder'] }];
    },
  });
})(window.PW);
