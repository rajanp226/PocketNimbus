/* TIFF Splitter: split a multi-page TIFF into separate TIFFs: every page on its own, every few pages,
 * by page ranges you type, or the pages you pick into one new TIFF. Pages are copied exactly as stored
 * (no re-compression), so nothing loses quality and the parts add up to about the original size.
 * Uses tools/_tiff-ui.js and tools/_tiff-kit.js. */
(function (PW) {
  'use strict';

  /** The groups of 1-based page numbers each output file gets. */
  function plan(o, selected, count, groupsOf) {
    const sel = selected.map((i) => i + 1);
    if (o.mode === 'ranges') return groupsOf(o.ranges, count);
    if (o.mode === 'one') return sel.length ? [sel] : [];
    if (o.mode === 'every') { const n = Math.max(1, Math.round(+o.every || 1)), out = []; for (let i = 0; i < sel.length; i += n) out.push(sel.slice(i, i + n)); return out; }
    return sel.map((n) => [n]);
  }
  const label = (g) => (g.length === 1 ? String(g[0]) : g[0] + '-' + g[g.length - 1] + (g.length !== g[g.length - 1] - g[0] + 1 ? '…' : ''));

  const spec = (K, T) => {
    const groups = (c) => plan(c.o, c.selected, c.numPages, T.groups);
    return {
      id: 'tiff-split', icon: 'scissors',
      title: 'Drop a multi-page TIFF to split it', hint: 'Every page, every few pages, ranges or chosen pages. Pages are copied exactly, with no loss.',
      grid: { select: 'keep' },
      selWord: 'chosen',
      defaults: { mode: 'each', every: 2, ranges: '1-2, 3-', names: 'pages' },
      controls: [
        { type: 'select', key: 'mode', label: 'Split into', options: [['each', 'One TIFF for every page'], ['every', 'A new TIFF every few pages'], ['ranges', 'Page ranges I type'], ['one', 'Chosen pages in one new TIFF']] },
        { type: 'number', key: 'every', label: 'Pages in each TIFF', min: 1, max: 9999, when: (o) => o.mode === 'every' },
        { type: 'text', key: 'ranges', label: 'Ranges, one TIFF each', placeholder: 'For example 1-3, 4-6, 7-', when: (o) => o.mode === 'ranges' },
        { type: 'note', text: 'Type ranges split by commas. 7- means page 7 to the end.', when: (o) => o.mode === 'ranges' },
        { type: 'note', text: 'Tick or untick pages on the left to choose which go in.', when: (o) => o.mode !== 'ranges' },
        { type: 'seg', key: 'names', label: 'File names', options: [['pages', 'name-pages-1-3'], ['part', 'name-part-1']] },
      ],
      summary: (c) => {
        const g = groups(c);
        if (!g.length) return c.o.mode === 'ranges' ? 'Type at least one range.' : 'Pick at least one page.';
        const bad = g.bad && g.bad.length ? ' Left out: ' + g.bad.join(', ') + ' (there are ' + c.numPages + ' pages).' : '';
        return T.plural(g.length, 'TIFF') + ': ' + g.slice(0, 8).map((x) => (x.length === 1 ? 'page ' : 'pages ') + label(x)).join('; ') + (g.length > 8 ? '; …' : '') + '.' + bad;
      },
      actions: [{
        label: (c) => { const n = groups(c).length; return n > 1 ? 'Download ' + n + ' TIFFs (ZIP)' : 'Download TIFF'; },
        icon: 'download', primary: true, enabled: (c) => groups(c).length > 0,
        async run(c) {
          const g = groups(c), out = [], base = T.safe(c.files[0].base);
          let copied = 0, redrawn = 0;
          for (let k = 0; k < g.length; k++) {
            T.step(c, k, g.length, 'File');
            const parts = [];
            for (const n of g[k]) {
              const part = await T.part(c.pages[n - 1]);
              if (part.tif && K.canCopy(part.tif, part.index)) copied++; else redrawn++;
              parts.push(part);
            }
            const bytes = await K.assemble(parts);
            const name = c.o.names === 'part' ? base + '-part-' + (k + 1) : base + (g[k].length === 1 ? '-page-' + g[k][0] : '-pages-' + label(g[k]).replace('…', ''));
            out.push({ name: name + '.tif', blob: K.blob(bytes) });
            await PW.nextFrame();
          }
          const note = redrawn ? copied + ' pages copied exactly, ' + redrawn + ' saved again without loss' : 'all pages copied exactly';
          return { files: out, name: base + '-split.zip', note };
        },
      }],
    };
  };

  PW.define('tiff-split', {
    mountWait: 1500,
    mount(root) {
      const ready = PW.loadScript('tools/_tiff-ui.js').then(() => PW.tiffUi.ready()).then((T) => T.tool(spec(PW.tiffKit, T)).mount(root));
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    plan,
  });
})(window.PW);
