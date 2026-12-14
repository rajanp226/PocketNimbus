/* Remove Empty Lines: Delete blank and space-only lines. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('remove-empty-lines', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'remove-empty-lines')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.removeEmpty('a\n\nb') === 'a\nb' }, { name: 'has a screen', ok: !!K.TOOLS['remove-empty-lines'] }];
    },
  });
})(window.PW);
