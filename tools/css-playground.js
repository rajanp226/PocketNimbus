/* CSS Playground: Write HTML and CSS and see it live, at phone or desktop width. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('css-playground', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'css-playground')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: 'Scopes preview styles', ok: K.scope('a{x:1}') === '.dkp a {x:1}' });
      return out;
    },
  });
})(window.PW);
