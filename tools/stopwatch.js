/* Stopwatch: A stopwatch with laps you can copy. Built on tools/_util-kit.js. */
(function (PW) {
  'use strict';
  const load = () => PW.loadScript('tools/_util-core.js').then(() => PW.loadScript('tools/_util-kit.js'));
  PW.define('stopwatch', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.utilKit.mount(root, 'stopwatch')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const K = PW.utilKit, out = [], root = PW.h('div'); document.body.appendChild(root);
      const api = await K.mount(root, 'stopwatch'); await PW.sleep(30); out.push({ name: 'shows its screen', ok: !!root.querySelector('.out-card') });
      root.remove();
      return out;
    },
  });
})(window.PW);
