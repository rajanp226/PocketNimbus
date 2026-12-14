/* Sort Lines: Sort lines A to Z, by number or by length, either way. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('sort-lines', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'sort-lines')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.sortLines('b\na\nc') === 'a\nb\nc' }, { name: 'has a screen', ok: !!K.TOOLS['sort-lines'] }];
    },
  });
})(window.PW);
