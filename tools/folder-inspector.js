/* Folder Inspector: a list of every file in a folder (picked on a computer) or a set of files (on a phone), with
 * its path, size, real type from its bytes, a warning when the extension does not fit, the last change date and,
 * if wanted, a SHA-256 for each. Sort by any column and save the list as CSV, or as a checksum manifest you can
 * use later to see whether anything changed. Uses tools/_file-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_file-kit.js', h = (...a) => PW.h(...a);

  function mountTool(root) {
    const K = PW.fileKit;
    const st = Object.assign({ sha: true, sort: 'path' }, PW.store.get('opts:folder-inspector', {}));
    let rows = [], box, info, busy = false;
    async function hashAll() {
      if (busy || !st.sha) return; busy = true;
      for (const r of rows) if (!r.sha) { try { r.sha = await K.sha256(r.file); } catch (e) { r.sha = '–'; } render(); }
      busy = false;
    }
    function sorted() {
      const s = rows.slice();
      if (st.sort === 'size') s.sort((a, b) => b.file.size - a.file.size);
      else if (st.sort === 'type') s.sort((a, b) => a.d.label.localeCompare(b.d.label) || a.path.localeCompare(b.path));
      else if (st.sort === 'date') s.sort((a, b) => (b.file.lastModified || 0) - (a.file.lastModified || 0));
      else s.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
      return s;
    }
    function render() {
      if (!box) return;
      PW.clear(box);
      if (!rows.length) return;
      const T = rows.reduce((s, r) => s + r.file.size, 0), bad = rows.filter((r) => r.d.match === false).length;
      const folders = new Set(rows.map((r) => r.path.includes('/') ? r.path.slice(0, r.path.lastIndexOf('/')) : '')).size;
      box.append(h('p', null, h('b', null, K.plural(rows.length, 'file')), ' in ' + K.plural(folders, 'folder') + ' · ' + PW.formatBytes(T) + (bad ? ' · ' : ''), bad ? h('span', { class: 'fk-bad' }, K.plural(bad, 'name does', 'names do') + ' not fit the contents') : ''));
      const list = sorted().slice(0, 1000);
      box.appendChild(h('div', { class: 'fk-scroll' }, h('table', { class: 'fk-table' },
        h('thead', null, h('tr', null, h('th', null, 'Path'), h('th', { class: 'num' }, 'Size'), h('th', null, 'Type'), h('th', { class: 'fk-hide-sm' }, 'Changed'), st.sha ? h('th', { class: 'fk-hide-sm' }, 'SHA-256') : null)),
        h('tbody', null, ...list.map((r) => h('tr', null, h('td', { class: 'fk-name' }, r.path), h('td', { class: 'num' }, PW.formatBytes(r.file.size)),
          h('td', null, r.d.label, r.d.match === false ? h('div', { class: 'fk-bad' }, r.d.goodExt ? 'should be .' + r.d.goodExt : 'name does not fit') : null),
          h('td', { class: 'fk-hide-sm fk-muted' }, r.file.lastModified ? K.fmtDate(new Date(r.file.lastModified)) : ''),
          st.sha ? h('td', { class: 'fk-hash fk-hide-sm' }, r.sha ? r.sha.slice(0, 16) + '…' : '…') : null))))));
      if (rows.length > 1000) box.appendChild(h('p', { class: 'fk-muted' }, 'Showing 1,000 of ' + rows.length.toLocaleString() + '. The CSV has them all.'));
      info.textContent = busy ? 'Working out checksums…' : 'Nothing was changed or uploaded.';
    }
    const csvText = () => K.csv([['Path', 'Bytes', 'Type', 'MIME', 'Name fits', 'Last changed'].concat(st.sha ? ['SHA-256'] : [])].concat(sorted().map((r) => [r.path, r.file.size, r.d.label, r.d.mime, r.d.match == null ? '' : r.d.match ? 'yes' : 'no', r.file.lastModified ? K.fmtDate(new Date(r.file.lastModified)) : ''].concat(st.sha ? [r.sha || ''] : []))));
    const manifest = () => sorted().filter((r) => r.sha && r.sha !== '–').map((r) => r.sha + '  ' + r.path).join('\n') + '\n';
    const api = { get rows() { return rows; }, st, csv: csvText, manifest, hashAll, load: (f, s) => sh.load(f, s) };
    const sh = K.frame(root, {
      title: 'Pick a folder, or drop files', icon: 'files', folder: true,
      hint: 'On a computer, choose a whole folder. On iPhone, choose several files from the Files app. Nothing is uploaded.',
      onReady(s) {
        box = h('div');
        s.main.appendChild(K.card('Contents', [K.btn('Add files', 'plus', () => s.pick())], box));
        s.panelBody.appendChild(PW.ui.panel([
          { type: 'seg', key: 'sort', label: 'Order', options: [['path', 'Path'], ['size', 'Size'], ['type', 'Type'], ['date', 'Newest']] },
          { type: 'toggle', key: 'sha', label: 'SHA-256 for each file', hint: 'Reads every file in full. Slower for big folders.' },
        ], st, (k) => { PW.store.set('opts:folder-inspector', st); render(); if (k === 'sha') hashAll(); }));
        info = h('div', { class: 'fk-result' });
        s.footer.appendChild(K.exportBox('Save', info, K.bigBtn('Download list (CSV)', 'file-spreadsheet', () => rows.length && PW.download(new Blob([csvText()], { type: 'text/csv' }), 'folder-list.csv'), true),
          K.bigBtn('Download checksum manifest', 'hash', () => { if (!st.sha) return PW.toast('Turn on SHA-256 first.', 'error'); PW.download(new Blob([manifest()], { type: 'text/plain' }), 'manifest.sha256'); })));
      },
      async onLoad(fs) {
        for (const f of fs) rows.push({ file: f, path: K.pathOf(f), d: await K.detectFile(f), sha: '' });
        render(); await hashAll(); render();
      },
      onReset() { rows = []; },
    });
    return api;
  }

  PW.define('folder-inspector', {
    testFiles: ['photo.jpg', 'logo.png'], mountWait: 400,
    mount(root) { const ready = PW.loadScript(KIT).then(() => mountTool(root)); return { load: async (f, s) => (await ready).load(f, s), ready }; },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const out = [], root = h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready;
      const mk = (bytes, path) => { const f = new File([bytes], path.split('/').pop()); Object.defineProperty(f, 'webkitRelativePath', { value: path }); return f; };
      api.st.sha = true;
      await api.load([mk(await t.blobBytes(t.files['logo.png']), 'site/img/logo.png'), mk('abc', 'site/a.txt'), mk(await t.blobBytes(t.files['photo.jpg']), 'site/img/cover.png')]);
      const r = api.rows;
      out.push({ name: 'three files with their folder paths and real types', ok: r.length === 3 && r[0].path === 'site/img/logo.png' && /PNG/.test(r[0].d.label) && /JPEG/.test(r[2].d.label) && r[2].d.match === false });
      out.push({ name: 'SHA-256 for each', ok: r[1].sha === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' && r.every((x) => /^[0-9a-f]{64}$/.test(x.sha)) });
      out.push({ name: 'manifest lists "hash  path", sorted by path', ok: api.manifest().split('\n')[0].endsWith('  site/a.txt') && api.manifest().trim().split('\n').length === 3 });
      api.st.sort = 'size';
      out.push({ name: 'CSV sorted by size, with SHA column', ok: /^site\/img\/cover\.png,/.test(api.csv().split('\r\n')[1]) && /SHA-256$/.test(api.csv().split('\r\n')[0]) });
      root.remove();
      return out;
    },
  });
})(window.PW);
