/* JSON to SQL: Turn a list of JSON objects into CREATE TABLE and INSERT statements. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('json-to-sql', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'json-to-sql')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      const r = D.toSQL(['a'], [['x']], { dialect: 'mysql', table: 't' }); out.push({ name: 'quotes names for MySQL', ok: /`t`/.test(r.sql) });
      return out;
    },
  });
})(window.PW);
