/* JSON Studio: Check, format, minify, sort, query and explore JSON in one place. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('json-studio', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'json-studio')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      out.push({ name: 'finds the error line', ok: (() => { try { D.parseJSONStrict('{\n"a": 1,\n}'); return false; } catch (e) { return e.line === 3; } })() });
      return out;
    },
  });
})(window.PW);
