/* Extract Phone Numbers: List phone numbers found in a text. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('extract-phone-numbers', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'extract-phone-numbers')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.extractPhones('call 416-555-0199')[0] === '416-555-0199' }, { name: 'has a screen', ok: !!K.TOOLS['extract-phone-numbers'] }];
    },
  });
})(window.PW);
