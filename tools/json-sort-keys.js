/* JSON Sort Keys: Sort the keys of every object in your JSON, A to Z or Z to A. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('json-sort-keys', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'json-sort-keys')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      out.push({ name: 'sorts nested keys', ok: JSON.stringify(D.sortKeys({ b: 1, a: { d: 1, c: 1 } })) === '{"a":{"c":1,"d":1},"b":1}' });
      return out;
    },
  });
})(window.PW);
