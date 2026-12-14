/* JSON Validator: Check JSON and see exactly where and why it is wrong. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('json-validator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'json-validator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      out.push({ name: 'explains a trailing comma', ok: (() => { try { D.parseJSONStrict('[1,]'); return false; } catch (e) { return /comma/.test(e.message); } })() });
      return out;
    },
  });
})(window.PW);
