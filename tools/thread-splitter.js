/* Thread Splitter: Split a long draft into numbered posts that each fit. Built on tools/_social-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_social-kit.js';
  PW.define('thread-splitter', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.socialKit.mount(root, 'thread-splitter')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.socialKit, out = [];
      const long = Array.from({ length: 40 }, (_, i) => 'Sentence number ' + i + ' is here.').join(' '); const p = K.splitThread(long, { limit: 280 }); out.push({ name: 'every post fits with its number', ok: p.length > 1 && p.every((x) => K.xLength(x) <= 280) && p[p.length - 1].endsWith(' ' + p.length + '/' + p.length) }); out.push({ name: 'keeps all the words', ok: p.map((x) => x.replace(/ \d+\/\d+$/, '')).join(' ') === long });
      return out;
    },
  });
})(window.PW);
