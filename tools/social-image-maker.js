/* Social Image Maker: Make a post image for any site, with a headline on colours or your photo. Built on tools/_card-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_card-kit.js';
  PW.define('social-image-maker', {
    mountWait: 300,
    mount(root) { let api = { load: async () => {} }; const ready = PW.loadScript(KIT).then(() => { api = PW.cardKit.design(root, 'social-image-maker'); }); return { load: async (...a) => api.load(...a), ready, get state() { return api.state; } }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.cardKit, out = [];
      const c = K.renderDesign(Object.assign({}, K.BASE, K.DESIGNS['social-image-maker'].d), K.DESIGNS['social-image-maker'].size, 1, false), s = K.SIZES[K.DESIGNS['social-image-maker'].size];
      out.push({ name: 'image is exactly ' + s[1] + ' × ' + s[2], ok: c.width === s[1] && c.height === s[2] });
      return out;
    },
  });
})(window.PW);
