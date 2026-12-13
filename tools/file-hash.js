/* File Hash: MD5, SHA-1, SHA-256, SHA-384, SHA-512 and CRC32 checksums for one file or many. Paste the checksum
 * a download page gives you and every matching value lights up. Save the results as a checksum list
 * (the "hash  name" format that sha256sum and similar tools read) or as CSV. Uses tools/_file-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_file-kit.js', h = (...a) => PW.h(...a);
  const ALGS = ['MD5', 'SHA-1', 'SHA-256', 'SHA-384', 'SHA-512', 'CRC32'];

  function mountTool(root) {
    const K = PW.fileKit;
    const st = Object.assign({ MD5: true, 'SHA-1': false, 'SHA-256': true, 'SHA-384': false, 'SHA-512': false, CRC32: false, upper: false, expect: '' }, PW.store.get('opts:file-hash', {}));
    st.expect = '';
    let rows = [], list, info, busy = false;
    const algs = () => ALGS.filter((a) => st[a]);
    const fmt = (v) => (st.upper ? v.toUpperCase() : v);
    const norm = (s) => String(s || '').trim().toLowerCase().replace(/^[a-z0-9-]+[:=]\s*/, '').replace(/[^0-9a-f]/g, '');

    async function fill(r) {
      const need = algs().filter((a) => !r.h[a]);
      if (!need.length) return;
      try { const u8 = await K.bytesOf(r.file); for (const a of need) r.h[a] = await K.digest(a, u8); }
      catch (e) { r.error = e.message || 'Could not read this file.'; }
    }
    async function refresh() {
      if (busy) return; busy = true;
      info.textContent = 'Working out checksums…';
      for (const r of rows) { await fill(r); render(); }
      busy = false; render();
    }
    function matches() { const e = norm(st.expect); if (e.length < 8) return null; const hits = []; rows.forEach((r) => algs().forEach((a) => { if (r.h[a] && r.h[a] === e) hits.push([r, a]); })); return hits; }
    function render() {
      if (!list) return;
      const hits = matches(), e = norm(st.expect);
      PW.clear(list);
      rows.forEach((r) => {
        list.appendChild(h('div', { class: 'fh-file' },
          h('div', { class: 'fk-head' }, h('b', { class: 'fk-name' }, r.file.name), h('span', { class: 'fk-muted' }, PW.formatBytes(r.file.size)),
            K.btn('', 'x', () => { rows.splice(rows.indexOf(r), 1); render(); }, 'btn-ghost btn-sm')),
          r.error ? h('div', { class: 'fk-bad' }, r.error) : h('table', { class: 'fk-table' }, h('tbody', null, ...algs().map((a) => {
            const v = r.h[a], hit = v && e.length >= 8 && v === e;
            return h('tr', { class: hit ? 'fh-hit' : '' }, h('th', { style: 'width:84px' }, a),
              h('td', { class: 'fk-hash' }, v ? fmt(v) : '…', hit ? h('span', { class: 'fk-ok' }, '  ✓ matches') : null),
              h('td', { style: 'width:40px' }, v ? K.btn('', 'copy', () => K.copy(fmt(v))) : null));
          })))));
      });
      if (!rows.length) { info.textContent = ''; return; }
      if (hits === null) info.textContent = K.plural(rows.length, 'file') + '. Paste a checksum above to check it.';
      else if (hits.length) info.innerHTML = '', info.append(h('span', { class: 'fk-ok' }, '✓ Match: '), hits.map(([r, a]) => r.file.name + ' (' + a + ')').join(', '));
      else info.innerHTML = '', info.append(h('span', { class: 'fk-bad' }, '✗ No match. '), 'The checksum you pasted is not one of these' + (algs().length < ALGS.length ? '. Turn on more kinds in case it uses another one.' : '.'));
    }
    const list_ = (alg) => rows.filter((r) => r.h[alg]).map((r) => fmt(r.h[alg]) + '  ' + r.file.name).join('\n') + '\n';
    const csvText = () => K.csv([['File', 'Bytes'].concat(algs())].concat(rows.map((r) => [r.file.name, r.file.size].concat(algs().map((a) => fmt(r.h[a] || ''))))));

    const api = { get rows() { return rows; }, st, list: list_, csv: csvText, matches, refresh, render, load: (f, s) => sh.load(f, s) };
    const sh = K.frame(root, {
      title: 'Drop files to get their checksums', icon: 'hash',
      hint: 'MD5, SHA-1, SHA-256, SHA-384, SHA-512 and CRC32. Files are only read here, never uploaded.',
      samples: (all) => all.slice(0, 3),
      onReady(s) {
        PW.addStyle('file-hash', '.fh-file{padding:8px 0 12px;border-bottom:1px solid var(--line)} .fh-file:last-child{border-bottom:0} .fh-hit td{background:var(--pine-soft,rgba(0,128,0,.08))}');
        list = h('div');
        s.main.appendChild(K.card('Checksums', [K.btn('Add files', 'plus', () => s.pick())], list));
        s.panelBody.appendChild(PW.ui.panel([
          { type: 'section', label: 'Kinds' },
          ...ALGS.map((a) => ({ type: 'toggle', key: a, label: a, hint: a === 'MD5' || a === 'SHA-1' ? 'Fine for spotting changes, not for security.' : a === 'CRC32' ? 'A short check used inside ZIP files.' : '' })),
          { type: 'toggle', key: 'upper', label: 'Capital letters' },
          { type: 'section', label: 'Check a download' },
          { type: 'textarea', key: 'expect', label: 'Checksum to compare', rows: 3, placeholder: 'Paste the checksum from the download page' },
        ], st, (k) => { PW.store.set('opts:file-hash', Object.assign({}, st, { expect: '' })); if (ALGS.includes(k)) refresh(); else render(); }));
        info = h('div', { class: 'fk-result' });
        s.footer.appendChild(K.exportBox('Save', info,
          K.bigBtn('Download checksum list', 'download', () => { const a = algs().find((x) => x !== 'CRC32') || algs()[0]; if (rows.length && a) PW.download(new Blob([list_(a)], { type: 'text/plain' }), 'checksums.' + a.toLowerCase().replace('-', '')); }, true),
          K.bigBtn('Download as CSV', 'file-spreadsheet', () => rows.length && PW.download(new Blob([csvText()], { type: 'text/csv' }), 'checksums.csv')),
          K.bigBtn('Copy all', 'copy', () => K.copy(algs().map((a) => a + '\n' + list_(a)).join('\n')))));
      },
      async onLoad(files) { files.forEach((f) => rows.push({ file: f, h: {} })); render(); await refresh(); },
      onReset() { rows = []; },
    });
    return api;
  }

  PW.define('file-hash', {
    testFiles: ['logo.png'], mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => mountTool(root)); return { load: async (f, s) => (await ready).load(f, s), ready }; },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.fileKit, out = [], enc = new TextEncoder();
      out.push({ name: 'MD5 of "abc" and of nothing', ok: K.md5(enc.encode('abc')) === '900150983cd24fb0d6963f7d28e17f72' && K.md5(new Uint8Array(0)) === 'd41d8cd98f00b204e9800998ecf8427e', info: K.md5(enc.encode('abc')) });
      const long = enc.encode('a'.repeat(1000));
      out.push({ name: 'MD5 over several blocks', ok: K.md5(long) === 'cabe45dcc9ae5b66ba86600cca6b8ba8', info: K.md5(long) });
      out.push({ name: 'CRC32 of "123456789"', ok: K.crc32(enc.encode('123456789')).toString(16) === 'cbf43926' });
      const s256 = await K.digest('SHA-256', enc.encode('abc'));
      out.push({ name: 'SHA-256 of "abc"', ok: s256 === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', info: s256 });
      const root = h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready;
      const f = new File([enc.encode('abc')], 'abc.txt');
      await api.load([f, t.files['logo.png']]);
      out.push({ name: 'two files hashed with MD5 and SHA-256', ok: api.rows.length === 2 && api.rows[0].h.MD5 === '900150983cd24fb0d6963f7d28e17f72' && /^[0-9a-f]{64}$/.test(api.rows[1].h['SHA-256'] || '') });
      api.st.expect = 'SHA256: BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD';
      const m = api.matches();
      out.push({ name: 'a pasted checksum (with a label, in capitals) matches the right file', ok: m && m.length === 1 && m[0][0].file.name === 'abc.txt' && m[0][1] === 'SHA-256' });
      out.push({ name: 'checksum list uses "hash  name" lines', ok: api.list('SHA-256').startsWith(s256 + '  abc.txt\n') });
      out.push({ name: 'CSV has a header and a row per file', ok: api.csv().split('\r\n')[0] === 'File,Bytes,MD5,SHA-256' && api.csv().split('\r\n').length === 4 });
      root.remove();
      return out;
    },
  });
})(window.PW);
