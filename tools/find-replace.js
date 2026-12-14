/* Find and Replace: Search and replace text, with plain words or regular expressions. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('find-replace', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'find-replace')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.findReplace('a-a', 'a', 'b', {}).text === 'b-b' }, { name: 'has a screen', ok: !!K.TOOLS['find-replace'] }];
    },
  });
})(window.PW);
