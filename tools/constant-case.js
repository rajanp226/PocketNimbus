/* CONSTANT_CASE Converter: Turn phrases into UPPER_SNAKE_CASE names, like settings keys. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('constant-case', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'constant-case')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.CASES.constant('max size') === 'MAX_SIZE' }, { name: 'has a screen', ok: !!K.TOOLS['constant-case'] }];
    },
  });
})(window.PW);
