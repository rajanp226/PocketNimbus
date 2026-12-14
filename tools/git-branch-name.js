/* git-branch-name: a Developer tool. Screen and logic in tools/_dev-kit.js and tools/_dev-core.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_dev-kit.js';
  PW.define('git-branch-name', {
    mountWait: 300,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.devKit.mount(root, 'git-branch-name'));
      return { load: async () => {}, ready };
    },
    async selfTest() {
      await PW.loadScript(KIT);
      return PW.devKit.selfTest('git-branch-name', (C) => C.branchName({ prefix: 'feature', sep: '/', ticket: 'AB-1', desc: 'Add dark mode', max: 60, lower: true }) === 'feature/ab-1-add-dark-mode');
    },
  });
})(window.PW);
