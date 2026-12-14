/* Title Case: Capitalize titles using English headline rules. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('title-case', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'title-case')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.titleCase('war and peace') === 'War and Peace' }, { name: 'has a screen', ok: !!K.TOOLS['title-case'] }];
    },
  });
})(window.PW);
