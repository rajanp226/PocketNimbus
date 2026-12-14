/* Relative Time: How long ago or how far away a date is, like 3 days ago. Built on tools/_util-kit.js. */
(function (PW) {
  'use strict';
  const load = () => PW.loadScript('tools/_util-core.js').then(() => PW.loadScript('tools/_util-kit.js'));
  PW.define('relative-time', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.utilKit.mount(root, 'relative-time')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const K = PW.utilKit, out = [], root = PW.h('div'); document.body.appendChild(root);
      const api = await K.mount(root, 'relative-time', { example: true }), r = api.results(); out.push({ name: 'example works', ok: !r.err && r.rows.length > 0 });
      if (K.C['relative-time'].expect) out.push({ name: 'example gives ' + K.C['relative-time'].expect, ok: !r.err && K.digits(K.fmt(r.rows[0][2], r.rows[0][1])) === K.digits(K.C['relative-time'].expect) });
      out.push({ name: 'shows its results', ok: !!api.out().querySelector('.ut-res') });
      root.remove();
      return out;
    },
  });
})(window.PW);
