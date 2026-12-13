/* Fancy Text: Bold, italic, cursive, bubble, strikethrough and more Unicode styles to copy. Built on tools/_social-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_social-kit.js';
  PW.define('fancy-text', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.socialKit.mount(root, 'fancy-text')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.socialKit, out = [];
      const by = (n) => K.STYLES.find((s) => s[0] === n)[1]; out.push({ name: 'bold letters', ok: K.styleText('Ab1', by('Bold')) === '\u{1D400}\u{1D41B}\u{1D7CF}' }); out.push({ name: 'italic h uses the planck sign', ok: K.styleText('h', by('Italic')) === 'ℎ' });
      return out;
    },
  });
})(window.PW);
