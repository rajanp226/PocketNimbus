/* Case Converter: Switch text between upper, lower, title, sentence and 10 more cases. Built on tools/_text-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_text-kit.js';
  PW.define('case-converter', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.textKit.mount(root, 'case-converter')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.textKit;
      return [{ name: 'core', ok: K.CASES.upper('ab') === 'AB' }, { name: 'has a screen', ok: !!K.TOOLS['case-converter'] }];
    },
  });
})(window.PW);
