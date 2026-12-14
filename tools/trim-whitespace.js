/* Trim Whitespace: Remove spaces and tabs at the start and end of each line. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('trim-whitespace', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'trim-whitespace')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.trimLines('  a  ') === 'a' }, { name: 'has a screen', ok: !!K.TOOLS['trim-whitespace'] }];
    },
  });
})(window.PW);
