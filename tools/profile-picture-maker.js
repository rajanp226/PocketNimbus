/* Profile Picture Maker: Put your photo on a colour background with a ring, ready for any profile. Built on tools/_card-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_card-kit.js';
  PW.define('profile-picture-maker', {
    mountWait: 300,
    mount(root) { let api = { load: async () => {} }; const ready = PW.loadScript(KIT).then(() => { api = PW.cardKit.avatar(root); }); return { load: async (...a) => api.load(...a), ready, get state() { return api.state; } }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.cardKit, out = [];
      const c = K.renderAvatar(Object.assign({}, { shape: 'circle', bg: 'solid', c1: '#123456', ring: 0, out: 400, fill: 90, zoom: 100, px: 50, py: 50 }));
      const p = Array.from(PW.ctx2d(c).getImageData(200, 200, 1, 1).data), corner = PW.ctx2d(c).getImageData(1, 1, 1, 1).data[3];
      out.push({ name: '400 × 400 with colour in the middle and see-through corners', ok: c.width === 400 && p.slice(0, 3).join() === '18,52,86' && corner === 0 });
      return out;
    },
  });
})(window.PW);
