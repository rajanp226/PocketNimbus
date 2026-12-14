/* sql-in-clause: a Developer tool. Screen and logic in tools/_dev-kit.js and tools/_dev-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_dev-kit.js';
  PW.define('sql-in-clause', {
    mountWait: 300,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.devKit.mount(root, 'sql-in-clause'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.devKit.selfTest('sql-in-clause', (C) => C.inClause('1\nb', { column: 'id', quote: 'auto' }).sql.includes("IN (1, 'b')"));
    },
  });
})(window.PW);
