/* markdown-merger: a Markdown tool in Developer tools. Screen in tools/_md-kit.js, logic in tools/_md-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_md-kit.js';
  PW.define('markdown-merger', {
    mountWait: 1200,
    mount(root) {
      let api = null;
      const ready = PW.loadScript(KIT).then(() => PW.mdKit.mount(root, 'markdown-merger')).then((a) => { api = a; });
      return { load: async (files) => { await ready; if (api && api.load) await api.load(files); }, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.mdKit.selfTest('markdown-merger', (M) => /# a/.test(M.mergeDocs([{ name: 'a.md', text: 'x' }, { name: 'b.md', text: 'y' }], { titles: true })));
    },
  });
})(window.PW);
