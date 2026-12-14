/* Passphrase Generator: Memorable passphrases of random words, with strength shown. Built on tools/_sec-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_sec-kit.js';
  PW.define('passphrase-generator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.secKit.mount(root, 'passphrase-generator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.secKit, out = [];
      await PW.loadScript('vendor/eff-wordlist/wordlist.js'); const p = K.passphrase(PW.EFF_WORDS, { words: 6, sep: '-' }); out.push({ name: 'wordlist has 7,776 words', ok: PW.EFF_WORDS.length === 7776 }); out.push({ name: 'six words', ok: p.split('-').length === 6 });
      return out;
    },
  });
})(window.PW);
