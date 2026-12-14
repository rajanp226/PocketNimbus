/* Extract URLs: List every web address in a text or log. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('extract-urls', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'extract-urls')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.extractUrls('see https://a.co/x.')[0] === 'https://a.co/x' }, { name: 'has a screen', ok: !!K.TOOLS['extract-urls'] }];
    },
  });
})(window.PW);
