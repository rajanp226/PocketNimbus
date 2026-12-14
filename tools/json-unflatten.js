/* JSON Unflatten: Turn keys like owner.name back into nested JSON. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('json-unflatten', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'json-unflatten')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      out.push({ name: 'unflattens with lists', ok: JSON.stringify(D.unflatten({ 'a.0.b': 1 })) === '{"a":[{"b":1}]}' });
      return out;
    },
  });
})(window.PW);
