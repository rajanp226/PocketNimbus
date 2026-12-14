/* CSS Formatter: Make CSS readable or minify it. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('css-formatter', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'css-formatter')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: 'Minifies', ok: D.formatCss('a {\n  color: red;\n}', { minify: true }) === 'a{color:red}' });
      return out;
    },
  });
})(window.PW);
