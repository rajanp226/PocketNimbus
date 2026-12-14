/* Password Generator: Strong random passwords with the length and characters you choose. Built on tools/_sec-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_sec-kit.js';
  PW.define('password-generator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.secKit.mount(root, 'password-generator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.secKit, out = [];
      const p = K.password({ length: 24, lower: true, upper: true, digits: true, symbols: true, each: true }); out.push({ name: 'makes a 24-character password with every kind', ok: p.length === 24 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9]/.test(p) });
      return out;
    },
  });
})(window.PW);
