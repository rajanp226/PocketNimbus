/* Slug Generator: Turn titles into short lowercase web addresses with hyphens. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('slug-generator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'slug-generator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.slugify('Hello World!') === 'hello-world' }, { name: 'has a screen', ok: !!K.TOOLS['slug-generator'] }];
    },
  });
})(window.PW);
