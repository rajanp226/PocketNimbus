/* ZIP Creator: pack files, or a whole folder on a computer, into one ZIP. Choose how hard to compress, keep or
 * flatten folder paths, and let photos, videos and other already-packed files go in as they are (faster, and
 * no bigger). Uses tools/_file-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_file-kit.js', h = (...a) => PW.h(...a);

  function mountTool(root) {
    const K = PW.fileKit;
    const st = Object.assign({ level: '6', smart: true, paths: true, name: 'files' }, PW.store.get('opts:zip-create', {}));
    let items = [], list, info, panel;
    const pathOf = (it) => (st.paths ? it.path : it.path.split('/').pop());
    function render() {
      if (!list) return;
      PW.clear(list);
      const tb = h('tbody');
      items.forEach((it) => tb.appendChild(h('tr', null, h('td', { class: 'fk-name' }, pathOf(it)), h('td', { class: 'num' }, PW.formatBytes(it.file.size)),
        h('td', { style: 'width:44px' }, K.btn('', 'x', () => { items.splice(items.indexOf(it), 1); render(); })))));
      list.appendChild(h('div', { class: 'fk-scroll' }, h('table', { class: 'fk-table' }, tb,
        h('tfoot', null, h('tr', null, h('td', null, K.plural(items.length, 'file')), h('td', { class: 'num' }, PW.formatBytes(items.reduce((s, it) => s + it.file.size, 0))), h('td'))))));
      info.textContent = items.length ? 'Ready to pack ' + K.plural(items.length, 'file') + '.' : 'Add some files.';
    }
    async function build() {
      if (!items.length) { PW.toast('Add some files first.', 'error'); return null; }
      info.textContent = 'Packing…'; await PW.nextFrame();
      const data = [];
      for (const it of items) data.push({ name: pathOf(it), data: await K.bytesOf(it.file), date: it.file.lastModified ? new Date(it.file.lastModified) : undefined });
      const blob = await K.zip.make(data, +st.level, st.smart);
      const before = items.reduce((s, it) => s + it.file.size, 0);
      info.textContent = 'ZIP is ' + PW.formatBytes(blob.size) + (before ? ', ' + Math.round(100 - (blob.size / before) * 100) + '% smaller than the files on their own.' : '.');
      return blob;
    }
    async function save() { const b = await build(); if (b) PW.download(b, (String(st.name || 'files').trim().replace(/[\\/:*?"<>|]+/g, '-') || 'files').replace(/\.zip$/i, '') + '.zip'); return b; }
    const api = { get items() { return items; }, st, build, save, load: (f, s) => sh.load(f, s) };
    const sh = K.frame(root, {
      title: 'Drop files to pack into a ZIP', icon: 'file-archive', folder: true,
      hint: 'Any files, as many as you like. On a computer you can pick a whole folder. Packed here, nothing is uploaded.',
      samples: (all) => all.slice(0, 3),
      onReady(s) {
        list = h('div');
        const folderBtn = h('span');
        const fb = K.addFolderButton({ querySelector: () => folderBtn }, (fs) => s.load(fs));
        s.main.appendChild(K.card('Files to pack', [K.btn('Add files', 'plus', () => s.pick()), fb ? folderBtn : null], list));
        if (fb) { fb.className = 'btn btn-ghost btn-sm'; }
        panel = PW.ui.panel([
          { type: 'text', key: 'name', label: 'ZIP name', placeholder: 'files' },
          { type: 'seg', key: 'level', label: 'Compression', options: [['0', 'None'], ['1', 'Fast'], ['6', 'Normal'], ['9', 'Most']] },
          { type: 'toggle', key: 'smart', label: 'Store photos and videos as they are', hint: 'They are already compressed, so this is faster and the ZIP is no bigger.' },
          { type: 'toggle', key: 'paths', label: 'Keep folders', hint: 'Off puts every file at the top of the ZIP.' },
          { type: 'note', text: 'ZIP files have no strong password here. To lock a ZIP, run it through Encrypt File after.' },
        ], st, () => { PW.store.set('opts:zip-create', st); render(); });
        s.panelBody.appendChild(panel);
        info = h('div', { class: 'fk-result' });
        s.footer.appendChild(K.exportBox('ZIP', info, K.bigBtn('Download ZIP', 'download', save, true)));
      },
      async onLoad(fs) {
        fs.forEach((f) => items.push({ file: f, path: (f.webkitRelativePath || f.name).replace(/^\/+/, '') }));
        if (items.length === fs.length && fs[0] && fs[0].webkitRelativePath) { st.name = fs[0].webkitRelativePath.split('/')[0]; if (panel) panel.refresh(); }
        render();
      },
      onReset() { items = []; },
    });
    return api;
  }

  PW.define('zip-create', {
    testFiles: ['logo.png', 'photo.jpg'], mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => mountTool(root)); return { load: async (f, s) => (await ready).load(f, s), ready }; },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.fileKit, out = [], f = await K.lib(), enc = new TextEncoder();
      const root = h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready;
      const txt = new File([enc.encode('repeat '.repeat(2000))], 'notes.txt');
      const nested = new File([enc.encode('inside')], 'b.txt'); Object.defineProperty(nested, 'webkitRelativePath', { value: 'proj/sub/b.txt' });
      await api.load([txt, t.files['photo.jpg'], nested]);
      t.downloads.length = 0;
      const zb = await api.save(), back = f.unzipSync(await t.blobBytes(zb));
      out.push({ name: 'ZIP holds all three files, folders kept', ok: Object.keys(back).sort().join() === 'notes.txt,photo.jpg,proj/sub/b.txt' && new TextDecoder().decode(back['proj/sub/b.txt']) === 'inside', info: Object.keys(back).join() });
      out.push({ name: 'download named files.zip', ok: t.downloads.length === 1 && /\.zip$/.test(t.downloads[0].name), info: t.downloads[0] && t.downloads[0].name });
      const list = await K.zip.list(new File([zb], 'x.zip')), jpg = list.find((e) => e.name === 'photo.jpg'), tx = list.find((e) => e.name === 'notes.txt');
      out.push({ name: 'the photo is stored as is, the text is compressed', ok: jpg.method === 0 && tx.method === 8 && tx.csize < tx.size / 10, info: jpg.method + ' ' + tx.csize });
      api.st.paths = false;
      const flat = f.unzipSync(await t.blobBytes(await api.build()));
      out.push({ name: 'folders can be flattened', ok: !!flat['b.txt'] && !flat['proj/sub/b.txt'] });
      root.remove();
      return out;
    },
  });
})(window.PW);
