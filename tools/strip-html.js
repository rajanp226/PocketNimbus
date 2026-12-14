/* Strip HTML Tags: Remove HTML tags and keep the plain text. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('strip-html', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'strip-html')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.stripHtml('<p>Hi <b>there</b></p>') === 'Hi there' }, { name: 'has a screen', ok: !!K.TOOLS['strip-html'] }];
    },
  });
})(window.PW);
