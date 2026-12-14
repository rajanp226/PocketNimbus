/* YAML to JSON Converter: Convert YAML to JSON, or JSON to YAML. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('yaml-json', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'yaml-json')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      await PW.loadScript('vendor/js-yaml/js-yaml.min.js'); const v = window.jsyaml.load('a: 1\nb: [x, y]\nd: 2026-01-01', { schema: window.jsyaml.CORE_SCHEMA }); out.push({ name: 'reads YAML and keeps dates as text', ok: v.a === 1 && v.b[1] === 'y' && v.d === '2026-01-01' });
      return out;
    },
  });
})(window.PW);
