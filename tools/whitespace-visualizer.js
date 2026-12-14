/* Whitespace Visualizer: Show hidden spaces, tabs, no-break spaces and line endings. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('whitespace-visualizer', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'whitespace-visualizer')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.visualize('a\tb').counts.tabs === 1 }, { name: 'has a screen', ok: !!K.TOOLS['whitespace-visualizer'] }];
    },
  });
})(window.PW);
