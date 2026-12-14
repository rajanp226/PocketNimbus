/* Sentence Counter: Count sentences and spot long ones. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('sentence-counter', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'sentence-counter')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.sentences('One. Two? Three!').length === 3 }, { name: 'has a screen', ok: !!K.TOOLS['sentence-counter'] }];
    },
  });
})(window.PW);
