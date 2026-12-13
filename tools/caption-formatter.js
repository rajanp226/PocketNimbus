/* Caption Formatter: Tidy a caption and gather its hashtags at the end. Built on tools/_social-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_social-kit.js';
  PW.define('caption-formatter', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.socialKit.mount(root, 'caption-formatter')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.socialKit, out = [];
      const r = K.formatCaption('Hello  world #a\n\n\n\nMore #b #A #c', {}); out.push({ name: 'collapses gaps and gathers tags', ok: r === 'Hello world #a\n\nMore\n\n#b #c' });
      return out;
    },
  });
})(window.PW);
