/* File Compare: are these files exactly the same? The first file is the reference; every other file is checked
 * against it byte for byte, with SHA-256 for each. For files that differ it shows where the first difference is,
 * how many bytes differ and the bytes around that spot side by side. Uses tools/_file-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_file-kit.js', h = (...a) => PW.h(...a);

  /** Compare two byte arrays. Returns { same, first, diffBytes, common }. */
  function compare(a, b) {
    const n = Math.min(a.length, b.length); let first = -1, diff = 0;
    for (let i = 0; i < n; i++) if (a[i] !== b[i]) { if (first < 0) first = i; diff++; }
    if (first < 0 && a.length !== b.length) first = n;
    return { same: first < 0, first, diffBytes: diff + Math.abs(a.length - b.length), common: n };
  }

  function mountTool(root) {
    const K = PW.fileKit;
    let rows = [], box, info;
    async function analyse() {
      if (!rows.length) return;
      const ref = rows[0]; ref.bytes = ref.bytes || await K.bytesOf(ref.file); ref.sha = ref.sha || await K.sha256(ref.bytes);
      for (const r of rows.slice(1)) {
        if (r.res) continue;
        r.bytes = await K.bytesOf(r.file); r.sha = await K.sha256(r.bytes); r.res = compare(ref.bytes, r.bytes);
        if (!r.res.same) r.res.near = [ref.bytes.subarray(Math.max(0, r.res.first - 8), r.res.first + 8), r.bytes.subarray(Math.max(0, r.res.first - 8), r.res.first + 8), Math.max(0, r.res.first - 8)];
        r.bytes = null; // keep memory low; only the reference stays loaded
      }
    }
    function render() {
      if (!box) return;
      PW.clear(box);
      if (!rows.length) return;
      const ref = rows[0];
      box.appendChild(h('p', null, h('b', null, 'Reference: '), ref.file.name, ' · ', K.exact(ref.file.size), h('div', { class: 'fk-hash fk-muted' }, 'SHA-256 ' + (ref.sha || '…'))));
      if (rows.length < 2) box.appendChild(h('p', { class: 'fk-muted' }, 'Add at least one more file to compare.'));
      rows.slice(1).forEach((r) => {
        const x = r.res;
        const head = h('div', { class: 'fk-head', style: 'margin:12px 0 4px' }, h('b', { class: 'fk-name' }, r.file.name), x ? h('span', { class: x.same ? 'fk-ok' : 'fk-bad' }, x.same ? '✓ Identical' : '✗ Different') : h('span', { class: 'fk-muted' }, '…'));
        box.appendChild(head);
        if (!x) return;
        const facts = [['Size', K.exact(r.file.size) + (r.file.size !== ref.file.size ? ' (' + (r.file.size > ref.file.size ? '+' : '') + (r.file.size - ref.file.size).toLocaleString() + ')' : '')], ['SHA-256', r.sha]];
        if (!x.same) {
          facts.push(['First difference', 'at byte ' + x.first.toLocaleString() + ' (0x' + x.first.toString(16) + ')'], ['Bytes that differ', x.diffBytes.toLocaleString() + ' (' + (100 * x.diffBytes / Math.max(ref.file.size, r.file.size, 1)).toFixed(2) + '%)']);
          facts.push(['Around it', h('div', { class: 'fk-hash' }, 'ref:  ' + K.toHex(x.near[0], ' '), h('br'), 'this: ' + K.toHex(x.near[1], ' '), h('div', { class: 'fk-muted' }, 'from byte ' + x.near[2].toLocaleString()))]);
        }
        box.appendChild(h('table', { class: 'fk-table' }, h('tbody', null, ...facts.map(([a, b]) => h('tr', null, h('th', { style: 'width:34%' }, a), h('td', { class: a === 'SHA-256' ? 'fk-hash' : '' }, b))))));
      });
      const done = rows.slice(1).filter((r) => r.res), same = done.filter((r) => r.res.same).length;
      info.textContent = done.length ? same + ' of ' + done.length + ' match the reference exactly.' : '';
    }
    const report = () => rows.slice(1).filter((r) => r.res).map((r) => r.file.name + ': ' + (r.res.same ? 'identical' : 'different, first at byte ' + r.res.first + ', ' + r.res.diffBytes + ' bytes differ')).join('\n');
    const api = { get rows() { return rows; }, report, load: (f, s) => sh.load(f, s) };
    const sh = K.frame(root, {
      title: 'Drop two or more files to compare', icon: 'git-compare',
      hint: 'The first one is the reference. Checked byte for byte here, nothing is uploaded.',
      samples: (all) => [all[0], all[5], all[1]],
      onReady(s) {
        box = h('div');
        s.main.appendChild(K.card('Comparison', [K.btn('Add files', 'plus', () => s.pick())], box));
        s.panelBody.appendChild(PW.ui.panel([{ type: 'note', text: 'Files are compared by their bytes, so a renamed copy still counts as identical, and one changed letter counts as different.' }], {}, () => {}));
        info = h('div', { class: 'fk-result' });
        s.footer.appendChild(K.exportBox('Result', info, K.bigBtn('Copy result', 'copy', () => K.copy(report()), true), K.bigBtn('Use another reference', 'repeat', () => { if (rows.length > 1) { rows.push(rows.shift()); rows.forEach((r) => { r.res = null; r.bytes = null; }); analyse().then(render); } })));
      },
      async onLoad(fs) { fs.forEach((f) => rows.push({ file: f })); render(); try { await analyse(); } catch (e) { PW.toast(e.message, 'error'); } render(); },
      onReset() { rows = []; },
    });
    return api;
  }

  PW.define('file-compare', {
    testFiles: ['logo.png', 'logo.png', 'photo.jpg'], mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => mountTool(root)); return { load: async (f, s) => (await ready).load(f, s), ready }; },
    compare,
    async selfTest(t) {
      await PW.loadScript(KIT);
      const out = [], enc = new TextEncoder();
      const c = compare(enc.encode('hello world'), enc.encode('hello World!'));
      out.push({ name: 'first difference and count', ok: !c.same && c.first === 6 && c.diffBytes === 2, info: JSON.stringify(c) });
      const root = h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready;
      await api.load([new File(['same bytes'], 'a.txt'), new File(['same bytes'], 'copy.txt'), new File(['same bytez'], 'b.txt')]);
      const r = api.rows;
      out.push({ name: 'renamed copy is identical, changed file is not', ok: r[1].res.same && !r[2].res.same && r[2].res.first === 9 && r[1].sha === r[0].sha });
      out.push({ name: 'report text', ok: /copy\.txt: identical/.test(api.report()) && /b\.txt: different, first at byte 9/.test(api.report()) });
      root.remove();
      return out;
    },
  });
})(window.PW);
