/* path/case Converter: Turn words into names joined by slashes. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('path-case', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'path-case')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.CASES.path('a b c') === 'a/b/c' }, { name: 'has a screen', ok: !!K.TOOLS['path-case'] }];
    },
  });
})(window.PW);
