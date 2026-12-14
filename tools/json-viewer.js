/* JSON Viewer: Explore JSON as a tree you can open, search and copy from. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('json-viewer', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'json-viewer')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      await PW.loadScript('tools/_data-kit.js'); const t = PW.dataKit.tree({ a: { b: 1 } }, { search: 'b' }); out.push({ name: 'builds a searchable tree', ok: !!t.el && t.hits === 1 });
      return out;
    },
  });
})(window.PW);
