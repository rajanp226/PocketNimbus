/* ZIP Extractor: open a ZIP, TAR, TAR.GZ or GZ file and save what is inside, one file at a time or all of them.
 * Only the archive's index is read at first; each file is unpacked when it is saved, so big archives stay
 * light on phones. A TAR or GZ archive can also be turned into a ZIP. Uses tools/_file-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_file-kit.js', h = (...a) => PW.h(...a);

  function mountTool(root) {
    const K = PW.fileKit;
    let arc = null, file = null, list, info, sum, filter = { q: '' };
    const files = () => (arc ? arc.entries.filter((e) => !e.dir) : []);
    const short = (n) => n.split('/').pop() || n;

    async function save(e) {
      try { const b = await e.read(); PW.download(new Blob([b], { type: K.mimeOfName(e.name) }), short(e.name)); }
      catch (er) { PW.toast(er.message, 'error'); }
    }
    async function saveAll() {
      const fs = files().filter((e) => !e.encrypted);
      if (!fs.length) return;
      if (fs.length > 20 && !confirm('Save ' + fs.length + ' files one by one? Your browser may ask to allow several downloads.')) return;
      for (const e of fs) { await save(e); await PW.sleep(350); }
    }
    async function asZip() {
      const fs = files(), items = [];
      info.textContent = 'Packing ' + K.plural(fs.length, 'file') + '…';
      try { for (const e of fs) items.push({ name: e.name, data: await e.read(), date: e.date || undefined }); }
      catch (er) { PW.toast(er.message, 'error'); info.textContent = ''; return; }
      const blob = await K.zip.make(items, 6, true);
      PW.download(blob, K.baseOf(K.baseOf(file.name)) + '.zip');
      info.textContent = 'Saved ' + K.plural(items.length, 'file') + ' as a ZIP (' + PW.formatBytes(blob.size) + ').';
      return blob;
    }
    function render() {
      if (!list) return;
      PW.clear(list); PW.clear(sum);
      if (!arc) return;
      const fs = files(), q = filter.q.trim().toLowerCase(), shown = q ? fs.filter((e) => e.name.toLowerCase().includes(q)) : fs;
      const total = fs.reduce((s, e) => s + e.size, 0), locked = fs.filter((e) => e.encrypted).length;
      sum.append(h('div', { class: 'fk-big' }, K.plural(fs.length, 'file')),
        h('p', { class: 'fk-muted' }, arc.kind + ' · ' + PW.formatBytes(file.size) + ' packed, ' + PW.formatBytes(total) + ' unpacked' + (locked ? ' · ' + locked + ' with a password (can not be opened here)' : '')));
      const tb = h('tbody');
      shown.slice(0, 500).forEach((e) => tb.appendChild(h('tr', null,
        h('td', { class: 'fk-name' }, short(e.name), e.name.includes('/') ? h('div', { class: 'fk-muted' }, e.name.slice(0, e.name.lastIndexOf('/') + 1)) : null, e.encrypted ? h('div', { class: 'fk-bad' }, 'Password protected') : null),
        h('td', { class: 'num' }, PW.formatBytes(e.size)), h('td', { class: 'fk-hide-sm fk-muted' }, K.fmtDate(e.date)),
        h('td', { style: 'width:44px' }, e.encrypted ? null : K.btn('', 'download', () => save(e))))));
      list.appendChild(h('div', { class: 'fk-scroll' }, h('table', { class: 'fk-table' }, h('thead', null, h('tr', null, h('th', null, 'File'), h('th', { class: 'num' }, 'Size'), h('th', { class: 'fk-hide-sm' }, 'Changed'), h('th'))), tb)));
      if (shown.length > 500) list.appendChild(h('p', { class: 'fk-muted' }, 'Showing the first 500. Type in the filter to find others.'));
      info.textContent = '';
    }
    const api = { get arc() { return arc; }, files, asZip, save, load: (f, s) => sh.load(f, s) };
    const sh = K.frame(root, {
      multiple: false, title: 'Drop a ZIP to unpack it', icon: 'folder-down',
      hint: 'ZIP, TAR, TAR.GZ and GZ. Unpacked here on your device, nothing is uploaded.',
      accept: '.zip,.tar,.gz,.tgz,.docx,.xlsx,.pptx,.epub,.jar,.apk,application/zip,application/gzip,application/x-tar,*/*',
      samples: (all) => [all[3]],
      onReady(s) {
        sum = h('div'); list = h('div');
        const q = h('input', { class: 'input', type: 'search', placeholder: 'Filter by name', style: 'max-width:220px' });
        q.addEventListener('input', () => { filter.q = q.value; render(); });
        s.main.appendChild(K.card('Inside', [q], sum, list));
        s.panelBody.appendChild(PW.ui.panel([{ type: 'note', text: 'Tap the arrow beside a file to save it. On iPhone, saved files go to Downloads in the Files app.' },
          { type: 'note', text: 'Password-protected ZIPs and 7z or RAR files can not be opened here.' }], {}, () => {}));
        info = h('div', { class: 'fk-result' });
        s.footer.appendChild(K.exportBox('Save', info,
          K.bigBtn('Save every file', 'download', saveAll, true),
          K.bigBtn('Download as one ZIP', 'file-archive', asZip)));
      },
      async onLoad(fs) {
        file = fs[0];
        try { arc = await K.openArchive(file); } catch (e) { arc = null; PW.toast(e.message, 'error'); }
        render();
      },
      onReset() { arc = null; file = null; },
    });
    return api;
  }

  PW.define('zip-extract', {
    testFiles: ['logo.png'], mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => mountTool(root)); return { load: async (f, s) => (await ready).load(f, s), ready }; },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.fileKit, out = [], f = await K.lib(), enc = new TextEncoder();
      const z = f.zipSync({ 'a.txt': enc.encode('hello'), 'dir/b.json': [enc.encode('{"x":1}'.repeat(50)), { level: 9 }], 'dir/': new Uint8Array(0) });
      const root = h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready;
      t.downloads.length = 0;
      await api.load([new File([z], 'pack.zip')]);
      const fs = api.files();
      out.push({ name: 'ZIP index read: 2 files, folder skipped', ok: fs.length === 2 && fs[1].name === 'dir/b.json' && fs[1].method === 8, info: fs.map((e) => e.name + ':' + e.method).join(' ') });
      await api.save(fs[1]);
      const d = t.downloads[t.downloads.length - 1];
      const txt = d ? new TextDecoder().decode(await t.blobBytes(d.blob)) : '';
      out.push({ name: 'a deflated file comes out whole, named without its folder', ok: d && d.name === 'b.json' && txt === '{"x":1}'.repeat(50) });
      // tar.gz turns into a zip
      const tar = new Uint8Array(1536), hdr = (name, size, o) => { tar.set(enc.encode(name), o); tar.set(enc.encode(size.toString(8).padStart(11, '0')), o + 124); tar[o + 156] = 48; tar.set(enc.encode('ustar'), o + 257); };
      hdr('notes/hi.txt', 2, 0); tar.set(enc.encode('hi'), 512);
      await api.load([new File([await K.gzip(tar, 'pack.tar')], 'pack.tar.gz')]);
      out.push({ name: 'TAR.GZ read', ok: api.arc && api.arc.kind === 'TAR.GZ' && api.files().length === 1 && api.files()[0].name === 'notes/hi.txt' });
      const zb = await api.asZip(), back = f.unzipSync(await t.blobBytes(zb));
      out.push({ name: 'TAR.GZ saved as a ZIP with the same file', ok: new TextDecoder().decode(back['notes/hi.txt'] || new Uint8Array()) === 'hi' });
      let err = '';
      try { await K.openArchive(t.files['logo.png']); } catch (e) { err = e.message; }
      out.push({ name: 'a PNG is refused with a clear message', ok: /not an archive/.test(err), info: err });
      root.remove();
      return out;
    },
  });
})(window.PW);
