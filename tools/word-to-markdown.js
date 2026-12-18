/* word-to-markdown: a Markdown tool in Developer tools. Screen in tools/_md-kit.js, logic in tools/_md-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_md-kit.js';
  PW.define('word-to-markdown', {
    mountWait: 1200,
    mount(root) {
      let api = null;
      const ready = PW.loadScript(KIT).then(() => PW.mdKit.mount(root, 'word-to-markdown')).then((a) => { api = a; });
      return { load: async (files) => { await ready; if (api && api.load) await api.load(files); }, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.mdKit.selfTest('word-to-markdown', (M, K) => K.htmlToMd('<h2>Hi</h2><p><b>x</b></p>').trim() === '## Hi\n\n**x**');
    },
  });
})(window.PW);
