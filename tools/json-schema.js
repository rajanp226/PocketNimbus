/* JSON Schema: Make a JSON Schema from your data, or check data against a schema. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('json-schema', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'json-schema')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      const sc = D.makeSchema([{ a: 1 }, { a: 2, b: 'x' }], { required: true, samples: true }); out.push({ name: 'makes and checks a schema', ok: D.validateSchema({ a: 3 }, sc).length === 0 && D.validateSchema({ b: 'x' }, sc).length > 0 });
      return out;
    },
  });
})(window.PW);
