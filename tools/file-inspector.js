/* File Inspector: one file, looked at closely. Exact size, dates, the type the name and browser claim next to
 * the type its first bytes show, the first bytes themselves, whether it is text (and which encoding, how many
 * lines) or binary, how random the bytes look (compressed or encrypted data looks very random), and its
 * SHA-256. The report can be copied or saved as text. Uses tools/_file-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_file-kit.js', h = (...a) => PW.h(...a);

  async function inspect(K, file) {
    const d = await K.detectFile(file), first = await K.head(file, 64 * 1024), r = [];
    r.push(['Name', file.name], ['Size', K.exact(file.size) + ' (' + PW.formatBytes(file.size) + ')']);
    if (file.lastModified) r.push(['Last changed', K.fmtDate(new Date(file.lastModified))]);
    r.push(['What it really is', d.label + (d.mime ? ' · ' + d.mime : '')]);
    r.push(['Type the browser reports', d.reported || '(none)']);
    r.push(['Extension', d.extName ? '.' + d.extName + (d.match === false ? '  ⚠ does not match the contents' + (d.goodExt ? ', expected .' + d.goodExt : '') : d.match ? '  ✓ matches' : '') : '(none)']);
    r.push(['First 16 bytes', K.toHex(first.subarray(0, 16), ' ') || '(empty)']);
    const ti = K.textInfo(first);
    if (ti.text) {
      const all = file.size <= 20e6 ? K.textInfo(await K.bytesOf(file)).sample || ti.sample : ti.sample;
      const lines = all ? all.split(/\r\n|\r|\n/).length - (/(\r\n|\r|\n)$/.test(all) ? 1 : 0) : 0;
      const ends = /\r\n/.test(all) ? (/[^\r]\n/.test(all) ? 'Mixed' : 'Windows (CRLF)') : /\n/.test(all) ? 'Unix and Mac (LF)' : /\r/.test(all) ? 'Old Mac (CR)' : 'One line';
      r.push(['Content', 'Text · ' + (ti.encoding || 'UTF-8')], ['Lines', (lines || 0).toLocaleString() + (file.size > 20e6 ? ' in the first 64 KB' : '')], ['Line endings', ends], ['Characters', file.size > 20e6 ? '' : all.length.toLocaleString()]);
    } else r.push(['Content', 'Binary']);
    const e = K.entropy(first);
    r.push(['Randomness', e.toFixed(2) + ' of 8 bits per byte' + (e > 7.5 ? ' (looks compressed or encrypted)' : e < 5 ? ' (plenty of repeats, would zip well)' : '')]);
    let sha = '';
    try { sha = await K.sha256(file); } catch (er) { sha = er.message; }
    r.push(['SHA-256', sha]);
    return { rows: r.filter((x) => x[1] !== ''), d };
  }

  function mountTool(root) {
    const K = PW.fileKit;
    let rep = null, box, info;
    const text = () => (rep ? rep.rows.map(([a, b]) => a + ': ' + b).join('\n') + '\n' : '');
    function render() {
      PW.clear(box); if (!rep) return;
      box.appendChild(h('table', { class: 'fk-table kv' }, h('tbody', null, ...rep.rows.map(([a, b]) => h('tr', null, h('th', { style: 'width:38%' }, a),
        h('td', { class: /SHA|bytes/.test(a) ? 'fk-hash' : /⚠/.test(b) ? 'fk-bad' : 'fk-name' }, b))))));
      info.textContent = rep.d.match === false ? 'The name says .' + rep.d.extName + ' but the contents are ' + rep.d.label + '. File Type Detector can fix the name.' : 'Nothing was changed or uploaded.';
    }
    const api = { get rep() { return rep; }, text, load: (f, s) => sh.load(f, s) };
    const sh = K.frame(root, {
      multiple: false, title: 'Drop a file to inspect it', icon: 'scan-search',
      samples: (all) => [all[4]],
      onReady(s) {
        box = h('div');
        s.main.appendChild(K.card('Report', [K.btn('Another file', 'plus', () => s.pick())], box));
        info = h('div', { class: 'fk-result' });
        s.footer.appendChild(K.exportBox('Report', info, K.bigBtn('Copy report', 'copy', () => K.copy(text()), true), K.bigBtn('Download as text', 'download', () => rep && PW.download(new Blob([text()], { type: 'text/plain' }), K.baseOf(rep.rows[0][1]) + '-report.txt'))));
      },
      async onLoad(fs) { box.textContent = 'Reading…'; rep = await inspect(K, fs[0]); render(); },
      onReset() { rep = null; },
    });
    return api;
  }

  PW.define('file-inspector', {
    testFiles: ['photo.jpg'], mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => mountTool(root)); return { load: async (f, s) => (await ready).load(f, s), ready }; },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const out = [], root = h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready;
      const get = (k) => (api.rep.rows.find((r) => r[0] === k) || [])[1] || '';
      await api.load([t.files['photo.jpg']]);
      out.push({ name: 'JPEG seen, extension matches, binary, SHA-256 given', ok: /JPEG/.test(get('What it really is')) && /✓/.test(get('Extension')) && get('Content') === 'Binary' && /^[0-9a-f]{64}$/.test(get('SHA-256')), info: get('What it really is') });
      await api.load([new File([await t.blobBytes(t.files['logo.png'])], 'logo.jpg', { type: 'image/jpeg' })]);
      out.push({ name: 'a PNG named .jpg is flagged', ok: /PNG/.test(get('What it really is')) && /expected \.png/.test(get('Extension')), info: get('Extension') });
      await api.load([new File(['one\r\ntwo\r\nthree\r\n'], 'a.txt')]);
      out.push({ name: 'text: 3 lines, Windows line endings, ASCII', ok: get('Lines') === '3' && /CRLF/.test(get('Line endings')) && /ASCII/.test(get('Content')), info: get('Lines') + ' ' + get('Line endings') });
      out.push({ name: 'report text has every row', ok: api.text().split('\n').length >= 10 && /^Name: a\.txt/.test(api.text()) });
      root.remove();
      return out;
    },
  });
})(window.PW);
