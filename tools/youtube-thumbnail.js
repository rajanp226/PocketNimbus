/* YouTube Thumbnail Maker: Make a bold 1280 × 720 thumbnail with outlined text. Built on tools/_card-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_card-kit.js';
  PW.define('youtube-thumbnail', {
    mountWait: 300,
    mount(root) { let api = { load: async () => {} }; const ready = PW.loadScript(KIT).then(() => { api = PW.cardKit.design(root, 'youtube-thumbnail'); }); return { load: async (...a) => api.load(...a), ready, get state() { return api.state; } }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.cardKit, out = [];
      const c = K.renderDesign(Object.assign({}, K.BASE, K.DESIGNS['youtube-thumbnail'].d), K.DESIGNS['youtube-thumbnail'].size, 1, false), s = K.SIZES[K.DESIGNS['youtube-thumbnail'].size];
      out.push({ name: 'image is exactly ' + s[1] + ' × ' + s[2], ok: c.width === s[1] && c.height === s[2] });
      return out;
    },
  });
})(window.PW);
