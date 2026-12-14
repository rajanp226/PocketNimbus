/* CSV Chart: Make a bar, line, scatter or pie chart from a CSV. Built on tools/_data-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_data-core.js', KIT = 'tools/_data-kit.js';
  PW.define('csv-chart', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.dataKit.mount(root, 'csv-chart')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(CORE);
      const D = PW.dataCore, out = [];
      await PW.loadScript('tools/_data-kit.js'); const svg = PW.dataKit.chartSVG(['k','v'], [['a','1'],['b','3']], { type: 'bar', x: 'k', y: ['v'], agg: 'sum' }); out.push({ name: 'draws a bar chart', ok: svg.startsWith('<svg') && (svg.match(/<rect/g) || []).length === 3 });
      return out;
    },
  });
})(window.PW);
