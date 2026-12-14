/* Extract Emails: List every email address in a text, without repeats. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('extract-emails', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'extract-emails')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.extractEmails('to a@b.co.')[0] === 'a@b.co' }, { name: 'has a screen', ok: !!K.TOOLS['extract-emails'] }];
    },
  });
})(window.PW);
