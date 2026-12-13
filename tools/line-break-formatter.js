/* Line Break Formatter: Keep the blank lines in a caption when Instagram would remove them. Built on tools/_social-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_social-kit.js';
  PW.define('line-break-formatter', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.socialKit.mount(root, 'line-break-formatter')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.socialKit, out = [];
      const r = K.keepBreaks('One  \n\nTwo'); out.push({ name: 'fills empty lines and trims line ends', ok: r === 'One\n' + K.BLANK + '\nTwo' });
      return out;
    },
  });
})(window.PW);
