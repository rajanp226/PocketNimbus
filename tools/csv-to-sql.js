/* CSV to SQL: Turn a CSV into CREATE TABLE and INSERT statements. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('csv-to-sql', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'csv-to-sql')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      const r = D.toSQL(['id','name'], [['1',"O'Neil"]], { dialect: 'postgres', table: 't', create: true }); out.push({ name: 'escapes quotes and types columns', ok: /O''Neil/.test(r.sql) && r.cols[0].kind === 'int' });
      return out;
    },
  });
})(window.PW);
