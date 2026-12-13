/* Upside Down Text: Flip text upside down or mirror it. Built on tools/_social-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_social-kit.js';
  PW.define('upside-down-text', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.socialKit.mount(root, 'upside-down-text')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.socialKit, out = [];
      out.push({ name: 'flips and reverses', ok: K.flipText('Hi!', 'flip') === '¡ᴉH' });
      return out;
    },
  });
})(window.PW);
