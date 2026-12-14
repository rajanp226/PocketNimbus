/* JSON Diff: Compare two JSON files and list what was added, removed or changed. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('json-diff', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'json-diff')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      const d = D.diffJSON({ a: 1, b: 2 }, { a: 1, b: 3, c: 4 }); out.push({ name: 'finds a change and an addition', ok: d.length === 2 && d.some((x) => x.kind === 'changed') && d.some((x) => x.kind === 'added') });
      return out;
    },
  });
})(window.PW);
