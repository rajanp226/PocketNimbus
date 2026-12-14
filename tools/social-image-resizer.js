/* Social Image Resizer: Fit photos to Instagram, X, LinkedIn, YouTube and more sizes at once. Built on tools/_card-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_card-kit.js';
  PW.define('social-image-resizer', {
    mountWait: 300,
    mount(root) { let api = { load: async () => {} }; const ready = PW.loadScript(KIT).then(() => { api = PW.cardKit.resizer(root); }); return { load: async (...a) => api.load(...a), ready, get state() { return api.state; } }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.cardKit, out = [];
      const src = PW.createCanvas(400, 300), c = K.fitImage(src, 1080, 1920, { fit: 'blur', fx: 50, fy: 50 });
      out.push({ name: 'fits a photo to a story', ok: c.width === 1080 && c.height === 1920 });
      return out;
    },
  });
})(window.PW);
