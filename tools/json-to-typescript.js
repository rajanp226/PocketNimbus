/* JSON to TypeScript: Make TypeScript interfaces or types from a JSON example. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('json-to-typescript', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'json-to-typescript')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      const ts = D.toTypeScript({ id: 1, tags: ['a'] }, { name: 'Item' }); out.push({ name: 'writes an interface', ok: /interface Item/.test(ts) && /id: number/.test(ts) && /tags: string\[\]/.test(ts) });
      return out;
    },
  });
})(window.PW);
