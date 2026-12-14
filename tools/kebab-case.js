/* kebab-case Converter: Turn phrases into lowercase names joined by hyphens. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('kebab-case', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'kebab-case')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.CASES.kebab('Hello World') === 'hello-world' }, { name: 'has a screen', ok: !!K.TOOLS['kebab-case'] }];
    },
  });
})(window.PW);
