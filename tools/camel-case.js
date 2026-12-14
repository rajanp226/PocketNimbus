/* camelCase Converter: Turn phrases into camelCase names. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('camel-case', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'camel-case')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.CASES.camel('hello big world') === 'helloBigWorld' }, { name: 'has a screen', ok: !!K.TOOLS['camel-case'] }];
    },
  });
})(window.PW);
