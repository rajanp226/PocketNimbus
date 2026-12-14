/* Unicode Inspector: See code points, bytes and names of every character. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('unicode-inspector', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'unicode-inspector')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.inspect('\u00E9').rows[0].utf8 === 'C3 A9' }, { name: 'has a screen', ok: !!K.TOOLS['unicode-inspector'] }];
    },
  });
})(window.PW);
