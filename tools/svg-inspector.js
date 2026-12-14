/* SVG Inspector: See the elements, colours, size and risky parts of an SVG. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('svg-inspector', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'svg-inspector')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      const r = D.inspectSvg('<svg xmlns="http://www.w3.org/2000/svg"><rect fill="#f00" onclick="x()"/></svg>'); out.push({ name: 'Finds the colour and the script', ok: r.colors.length === 1 && r.warn.length === 1 });
      return out;
    },
  });
})(window.PW);
