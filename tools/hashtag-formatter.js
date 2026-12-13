/* Hashtag Formatter: Turn a list of words into clean, unique hashtags. Built on tools/_social-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_social-kit.js';
  PW.define('hashtag-formatter', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.socialKit.mount(root, 'hashtag-formatter')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.socialKit, out = [];
      const r = K.formatTags('travel, Travel #sunset beach-life 2026', {}); out.push({ name: 'adds #, lowercases and removes repeats', ok: r.tags.join(' ') === '#travel #sunset #beachlife' });
      return out;
    },
  });
})(window.PW);
