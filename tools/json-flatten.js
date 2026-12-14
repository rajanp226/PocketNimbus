/* JSON Flatten: Turn nested JSON into one level of keys like owner.name. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('json-flatten', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'json-flatten')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      out.push({ name: 'flattens', ok: JSON.stringify(D.flatten({ a: { b: [1] } })) === '{"a.b.0":1}' });
      return out;
    },
  });
})(window.PW);
