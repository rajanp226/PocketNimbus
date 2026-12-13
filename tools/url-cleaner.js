/* Link Cleaner: Remove tracking tags from links before you share them. Built on tools/_social-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_social-kit.js';
  PW.define('url-cleaner', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.socialKit.mount(root, 'url-cleaner')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.socialKit, out = [];
      out.push({ name: 'removes tracking tags and keeps the rest', ok: K.cleanUrl('https://a.com/p?id=7&utm_source=x&fbclid=1').url === 'https://a.com/p?id=7' }); out.push({ name: 'removes YouTube share tag', ok: K.cleanUrl('https://youtu.be/abc?si=zz').url === 'https://youtu.be/abc' });
      return out;
    },
  });
})(window.PW);
