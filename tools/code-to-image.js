/* Code to Image: Turn a code snippet into a clean picture to share. Built on tools/_card-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_card-kit.js';
  PW.define('code-to-image', {
    mountWait: 300,
    mount(root) { let api = { load: async () => {} }; const ready = PW.loadScript(KIT).then(() => { api = PW.cardKit.code(root); }); return { load: async (...a) => api.load(...a), ready, get state() { return api.state; } }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.cardKit, out = [];
      const t = K.tokenize('const a = "hi"; // note', 'auto');
      out.push({ name: 'colours keywords, text and comments', ok: t[0][1] === 'kw' && t.some((x) => x[1] === 'str') && t[t.length - 1][1] === 'com' });
      const c = K.renderCode({ code: 'x = 1', lang: 'python', theme: 'night', backdrop: 'none', title: '', chrome: false, numbers: false, fontSize: 18, pad: 0, scale: 2, width: 0 });
      out.push({ name: 'saves at double size', ok: c.width > 300 && c.height > 40 });
      return out;
    },
  });
})(window.PW);
