/* UUID Generator: Make version 4 or 7 UUIDs in bulk, or check one. Built on tools/_sec-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_sec-kit.js';
  PW.define('uuid-generator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.secKit.mount(root, 'uuid-generator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.secKit, out = [];
      const u = K.uuids({ version: 7, count: 3 }); out.push({ name: 'version 7 in time order', ok: u.every((x) => x[14] === '7') && u.join() === u.slice().sort().join() }); out.push({ name: 'reads the time of a v1 UUID', ok: K.inspectUuid('c232ab00-9414-11ec-b3c8-9f6bdeced846').time.toISOString() === '2022-02-22T19:22:22.000Z' });
      return out;
    },
  });
})(window.PW);
