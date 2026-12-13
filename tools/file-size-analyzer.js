/* File Size Analyzer: exact sizes for a set of files in bytes, KB and KiB, what kind of file takes the most
 * room, the biggest files, and a quick estimate of how much each would shrink in a ZIP (from a sample of up to
 * 2 MB of each file). Handy before emailing or uploading where there is a size limit. Uses tools/_file-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_file-kit.js', h = (...a) => PW.h(...a);
  const UNITS = (n) => [['Bytes', n.toLocaleString()], ['KB (1,000)', (n / 1e3).toLocaleString(undefined, { maximumFractionDigits: 2 })], ['KiB (1,024)', (n / 1024).toLocaleString(undefined, { maximumFractionDigits: 2 })], ['MB', (n / 1e6).toLocaleString(undefined, { maximumFractionDigits: 3 })], ['MiB', (n / 1048576).toLocaleString(undefined, { maximumFractionDigits: 3 })], ['GB', (n / 1e9).toLocaleString(undefined, { maximumFractionDigits: 4 })]];

  function mountTool(root) {
    const K = PW.fileKit;
    const st = Object.assign({ limit: '25' }, PW.store.get('opts:file-size-analyzer', {}));
    let rows = [], box, info;
    const total = () => rows.reduce((s, r) => s + r.file.size, 0);
    const zipped = () => rows.reduce((s, r) => s + (r.est == null ? r.file.size : r.est), 0);
    async function estimate(r) {
      const n = Math.min(r.file.size, 2 << 20);
      if (!n) { r.est = 0; return; }
      const part = new Uint8Array(await r.file.slice(0, n).arrayBuffer()), d = await K.deflateRaw(part, 6);
      r.est = Math.round(Math.min(1, (d.data.length + 30) / n) * r.file.size);
    }
    function render() {
      if (!box) return;
      PW.clear(box);
      if (!rows.length) return;
      const T = total(), Z = zipped(), lim = +st.limit * 1e6;
      const groups = new Map(); rows.forEach((r) => { const g = r.group; const c = groups.get(g) || { n: 0, size: 0 }; c.n++; c.size += r.file.size; groups.set(g, c); });
      box.append(
        h('div', { class: 'fk-big' }, PW.formatBytes(T)),
        h('p', { class: 'fk-muted' }, K.plural(rows.length, 'file') + ' · about ' + PW.formatBytes(Z) + ' in a ZIP' + (T ? ' (' + Math.max(0, Math.round(100 - (Z / T) * 100)) + '% smaller)' : '') + (lim ? (T > lim ? ' · over your ' + st.limit + ' MB limit by ' + PW.formatBytes(T - lim) : ' · fits under ' + st.limit + ' MB') : '')),
        h('table', { class: 'fk-table', style: 'max-width:420px' }, h('tbody', null, ...UNITS(T).map(([a, b]) => h('tr', null, h('th', null, a), h('td', { class: 'num' }, b))))),
        h('h4', { style: 'margin:16px 0 6px' }, 'By kind'),
        h('table', { class: 'fk-table' }, h('tbody', null, ...Array.from(groups).sort((a, b) => b[1].size - a[1].size).map(([g, c]) => h('tr', null, h('td', null, g, h('span', { class: 'fk-muted' }, ' · ' + c.n)), h('td', { style: 'width:40%' }, h('div', { class: 'fk-bar' }, h('i', { style: 'width:' + (T ? (100 * c.size / T).toFixed(1) : 0) + '%' }))), h('td', { class: 'num' }, PW.formatBytes(c.size), h('span', { class: 'fk-muted' }, ' ' + (T ? Math.round(100 * c.size / T) : 0) + '%')))))),
        h('h4', { style: 'margin:16px 0 6px' }, 'Files, biggest first'),
        h('div', { class: 'fk-scroll' }, h('table', { class: 'fk-table' }, h('thead', null, h('tr', null, h('th', null, 'File'), h('th', { class: 'num' }, 'Bytes'), h('th', { class: 'num' }, 'Size'), h('th', { class: 'num fk-hide-sm' }, 'Zipped about'))),
          h('tbody', null, ...rows.slice().sort((a, b) => b.file.size - a.file.size).slice(0, 300).map((r) => h('tr', null, h('td', { class: 'fk-name' }, K.pathOf(r.file)), h('td', { class: 'num' }, r.file.size.toLocaleString()), h('td', { class: 'num' }, PW.formatBytes(r.file.size)), h('td', { class: 'num fk-hide-sm' }, r.est == null ? '…' : PW.formatBytes(r.est))))))));
      info.textContent = 'ZIP sizes are estimates from a sample of each file.';
    }
    const csvText = () => K.csv([['File', 'Bytes', 'KB', 'KiB', 'Kind', 'Zipped estimate (bytes)']].concat(rows.map((r) => [K.pathOf(r.file), r.file.size, (r.file.size / 1000).toFixed(2), (r.file.size / 1024).toFixed(2), r.group, r.est == null ? '' : r.est])));
    const api = { get rows() { return rows; }, total, zipped, csv: csvText, st, load: (f, s) => sh.load(f, s) };
    const sh = K.frame(root, {
      title: 'Drop files to measure them', icon: 'scale', folder: true,
      hint: 'Exact sizes, what takes the most room, and how much a ZIP would save. Nothing is uploaded.',
      onReady(s) {
        box = h('div');
        s.main.appendChild(K.card('Sizes', [K.btn('Add files', 'plus', () => s.pick())], box));
        s.panelBody.appendChild(PW.ui.panel([{ type: 'select', key: 'limit', label: 'Size limit to check', options: [['0', 'None'], ['8', '8 MB (Discord)'], ['10', '10 MB'], ['20', '20 MB'], ['25', '25 MB (Gmail)'], ['100', '100 MB'], ['2000', '2 GB']] }], st, () => { PW.store.set('opts:file-size-analyzer', st); render(); }));
        info = h('div', { class: 'fk-result' });
        s.footer.appendChild(K.exportBox('Save', info, K.bigBtn('Download list (CSV)', 'file-spreadsheet', () => rows.length && PW.download(new Blob([csvText()], { type: 'text/csv' }), 'file-sizes.csv'), true), K.bigBtn('Copy total', 'copy', () => K.copy(PW.formatBytes(total()) + ' (' + K.exact(total()) + ')'))));
      },
      async onLoad(fs) {
        const add = [];
        for (const f of fs) { const d = K.detect(await K.head(f, 300), f.name); add.push({ file: f, group: (K.typeFor(K.extOf(f.name)) || {}).group || (d.unknown ? 'Other' : d.group) || 'Other', est: null }); }
        rows = rows.concat(add); render();
        for (const r of add) { try { await estimate(r); } catch (e) { r.est = r.file.size; } }
        render();
      },
      onReset() { rows = []; },
    });
    return api;
  }

  PW.define('file-size-analyzer', {
    testFiles: ['photo.jpg', 'logo.png', 'document.pdf'], mountWait: 400,
    mount(root) { const ready = PW.loadScript(KIT).then(() => mountTool(root)); return { load: async (f, s) => (await ready).load(f, s), ready }; },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const out = [], root = h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready;
      await api.load([new File(['x'.repeat(100000)], 'repeat.txt'), t.files['photo.jpg']]);
      const txt = api.rows[0], jpg = api.rows[1];
      out.push({ name: 'total is the exact sum of bytes', ok: api.total() === 100000 + t.files['photo.jpg'].size });
      out.push({ name: 'repetitive text would zip to almost nothing, a JPEG barely shrinks', ok: txt.est < 2000 && jpg.est > jpg.file.size * 0.9, info: txt.est + ' / ' + jpg.est });
      out.push({ name: 'kinds worked out', ok: txt.group === 'Text and code' && jpg.group === 'Images' });
      out.push({ name: 'CSV row per file', ok: api.csv().split('\r\n').length === 4 && /^repeat\.txt,100000,100\.00,97\.66,/.test(api.csv().split('\r\n')[1]) });
      root.remove();
      return out;
    },
  });
})(window.PW);
