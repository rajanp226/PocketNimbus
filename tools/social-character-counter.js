/* Social Character Counter: Check a post against the limits on X, Threads, Instagram, LinkedIn and more. Built on tools/_social-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_social-kit.js';
  PW.define('social-character-counter', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.socialKit.mount(root, 'social-character-counter')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.socialKit, out = [];
      const r = K.countText('Hi https://example.com/a-very-long-link 🎉'); out.push({ name: 'X counts a link as 23 and emoji as 2', ok: r.platforms[0].used === 3 + 23 + 1 + 2 }); out.push({ name: 'counts what you see', ok: K.countText('👍🏽 ok').chars === 4 });
      return out;
    },
  });
})(window.PW);
