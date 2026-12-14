/* X Header Maker: Make a 1500 × 500 header for your X profile. Built on tools/_card-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_card-kit.js';
  PW.define('x-header', {
    mountWait: 300,
    mount(root) { let api = { load: async () => {} }; const ready = PW.loadScript(KIT).then(() => { api = PW.cardKit.design(root, 'x-header'); }); return { load: async (...a) => api.load(...a), ready, get state() { return api.state; } }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.cardKit, out = [];
      const c = K.renderDesign(Object.assign({}, K.BASE, K.DESIGNS['x-header'].d), K.DESIGNS['x-header'].size, 1, false), s = K.SIZES[K.DESIGNS['x-header'].size];
      out.push({ name: 'image is exactly ' + s[1] + ' × ' + s[2], ok: c.width === s[1] && c.height === s[2] });
      return out;
    },
  });
})(window.PW);
