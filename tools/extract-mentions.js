/* Extract Mentions: Pull every unique @handle out of posts or comments. Built on tools/_social-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_social-kit.js';
  PW.define('extract-mentions', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.socialKit.mount(root, 'extract-mentions')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.socialKit, out = [];
      const r = K.extractMentions('Thanks @maya_d and @Maya_D, mail me at me@site.com, cc @ben@mastodon.social.'); out.push({ name: 'finds handles and skips emails', ok: r.map((x) => x.handle).join(' ') === '@maya_d @ben@mastodon.social' && r[0].n === 2 });
      return out;
    },
  });
})(window.PW);
