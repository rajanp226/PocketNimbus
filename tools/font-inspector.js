/* Font Inspector: Names, metrics, features, axes and characters in a TTF, OTF or WOFF file. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('font-inspector', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'font-inspector')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: 'Weight names', ok: D.weightName(700) === 'Bold' });
      return out;
    },
  });
})(window.PW);
