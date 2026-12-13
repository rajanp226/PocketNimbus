/* Extract Hashtags: Pull every unique hashtag out of posts or captions. Built on tools/_social-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_social-kit.js';
  PW.define('extract-hashtags', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.socialKit.mount(root, 'extract-hashtags')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.socialKit, out = [];
      const r = K.extractTags('Love it #Sun and #sun, see a.com/#x and #2026tour'); out.push({ name: 'finds unique tags', ok: r.map((x) => x.tag).join(' ') === '#Sun #2026tour' && r[0].n === 2 });
      return out;
    },
  });
})(window.PW);
