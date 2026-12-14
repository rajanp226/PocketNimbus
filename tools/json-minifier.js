/* JSON Minifier: Remove spaces and line breaks from JSON to make it smaller. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('json-minifier', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'json-minifier')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      out.push({ name: 'minifies', ok: JSON.stringify(D.parseJSON('{ "a" : [ 1, 2 ] }').value) === '{"a":[1,2]}' });
      return out;
    },
  });
})(window.PW);
