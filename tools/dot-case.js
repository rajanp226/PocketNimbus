/* dot.case Converter: Turn phrases into lowercase names joined by dots. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('dot-case', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'dot-case')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.CASES.dot('Server Port') === 'server.port' }, { name: 'has a screen', ok: !!K.TOOLS['dot-case'] }];
    },
  });
})(window.PW);
