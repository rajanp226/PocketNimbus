/* PascalCase Converter: Turn phrases into PascalCase names. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('pascal-case', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'pascal-case')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.CASES.pascal('hello world') === 'HelloWorld' }, { name: 'has a screen', ok: !!K.TOOLS['pascal-case'] }];
    },
  });
})(window.PW);
