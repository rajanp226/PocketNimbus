/* snake_case Converter: Turn phrases into snake_case names. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('snake-case', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'snake-case')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.CASES.snake('helloWorld') === 'hello_world' }, { name: 'has a screen', ok: !!K.TOOLS['snake-case'] }];
    },
  });
})(window.PW);
