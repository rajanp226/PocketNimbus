/* Remove Extra Spaces: Turn runs of spaces and tabs into single spaces. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('remove-extra-spaces', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'remove-extra-spaces')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.extraSpaces('a   b') === 'a b' }, { name: 'has a screen', ok: !!K.TOOLS['remove-extra-spaces'] }];
    },
  });
})(window.PW);
