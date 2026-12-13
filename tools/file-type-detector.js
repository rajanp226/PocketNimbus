/* File Type Detector: finds out what files really are from their first bytes, not their names. Good for files
 * with no extension, a wrong one, or a strange one from an email or a download. Fixes the names in one go:
 * one file downloads with the right extension, several come back in a ZIP. Uses tools/_file-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_file-kit.js', h = (...a) => PW.h(...a);

  function fixedName(K, r) {
    if (!r.d.goodExt || r.d.match !== false) return r.file.name;
    const base = r.d.extName && K.typeFor(r.d.extName) ? K.baseOf(r.file.name) : r.file.name;
    return base + '.' + r.d.goodExt;
  }

  function mountTool(root) {
    const K = PW.fileKit;
    let rows = [], table, info;
    const wrong = () => rows.filter((r) => r.d.match === false && r.d.goodExt);
    function render() {
      if (!table) return;
      PW.clear(table);
      const tb = h('tbody');
      rows.forEach((r) => tb.appendChild(h('tr', null,
        h('td', { class: 'fk-name' }, r.file.name, h('div', { class: 'fk-muted' }, PW.formatBytes(r.file.size))),
        h('td', null, h('b', null, r.d.label), h('div', { class: 'fk-muted' }, r.d.mime)),
        h('td', null, r.d.match === true ? h('span', { class: 'fk-ok' }, '✓ Name fits') : r.d.match === false ? h('span', { class: 'fk-bad' }, r.d.goodExt ? 'Should be .' + r.d.goodExt : 'Name does not fit') : h('span', { class: 'fk-muted' }, r.d.empty ? 'Empty file' : 'Unknown kind')),
        h('td', { style: 'width:44px' }, r.d.match === false && r.d.goodExt ? K.btn('', 'download', () => PW.download(r.file, fixedName(K, r))) : null))));
      table.appendChild(h('div', { class: 'fk-scroll' }, h('table', { class: 'fk-table' }, h('thead', null, h('tr', null, h('th', null, 'File'), h('th', null, 'Really is'), h('th', null, 'Name'), h('th'))), tb)));
      const w = wrong().length;
      info.textContent = rows.length ? (w ? K.plural(w, 'file has', 'files have') + ' the wrong extension.' : 'Every name fits its contents.') : '';
    }
    async function fixAll() {
      const w = wrong();
      if (!w.length) return PW.toast('No names need fixing.', 'ok');
      if (w.length === 1) { PW.download(w[0].file, fixedName(K, w[0])); return null; }
      const blob = await K.zip.make(await Promise.all(w.map(async (r) => ({ name: fixedName(K, r), data: await K.bytesOf(r.file) }))), 0);
      PW.download(blob, 'fixed-names.zip');
      return blob;
    }
    const csvText = () => K.csv([['File', 'Bytes', 'Detected', 'MIME', 'Name fits', 'Better name']].concat(rows.map((r) => [r.file.name, r.file.size, r.d.label, r.d.mime, r.d.match == null ? '' : r.d.match ? 'yes' : 'no', fixedName(K, r)])));
    const api = { get rows() { return rows; }, fixAll, csv: csvText, fixedName: (r) => fixedName(K, r), load: (f, s) => sh.load(f, s) };
    const sh = K.frame(root, {
      title: 'Drop files to find out what they are', icon: 'file-scan',
      hint: 'Files with no extension, a wrong one, or one you do not know. Only the first bytes are read.',
      samples: async (all) => [all[4], all[3], new File([await all[2].arrayBuffer()], 'mystery', { type: '' }), all[1]],
      onReady(s) {
        table = h('div');
        s.main.appendChild(K.card('Results', [K.btn('Add files', 'plus', () => s.pick())], table));
        info = h('div', { class: 'fk-result' });
        s.footer.appendChild(K.exportBox('Fix names', info, K.bigBtn('Download with fixed names', 'download', fixAll, true), K.bigBtn('Download list (CSV)', 'file-spreadsheet', () => rows.length && PW.download(new Blob([csvText()], { type: 'text/csv' }), 'file-types.csv'))));
      },
      async onLoad(fs) { for (const f of fs) { rows.push({ file: f, d: await K.detectFile(f) }); render(); } },
      onReset() { rows = []; },
    });
    return api;
  }

  PW.define('file-type-detector', {
    testFiles: ['logo.png', 'document.pdf', 'animation.gif', 'sample.webp', 'vector.svg'], mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => mountTool(root)); return { load: async (f, s) => (await ready).load(f, s), ready }; },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.fileKit, out = [], f = await K.lib(), enc = new TextEncoder();
      const det = async (bytes, name) => (await K.detectFile(new File([bytes], name))).ext;
      const b = async (n) => t.blobBytes(t.files[n]);
      const got = [await det(await b('logo.png'), 'x'), await det(await b('photo.jpg'), 'x'), await det(await b('document.pdf'), 'x'), await det(await b('animation.gif'), 'x'), await det(await b('sample.webp'), 'x'), await det(await b('vector.svg'), 'x'), await det(await b('sample.bmp'), 'x')];
      out.push({ name: 'images and PDF told apart by their bytes', ok: got.join() === 'png,jpg,pdf,gif,webp,svg,bmp', info: got.join() });
      const docx = f.zipSync({ '[Content_Types].xml': enc.encode('<Types/>'), 'word/document.xml': enc.encode('<w/>') });
      const more = [await det(docx, 'report'), await det(f.zipSync({ 'a.txt': enc.encode('a') }), 'a'), await det(enc.encode('{"a":[1,2]}'), 'data'), await det(enc.encode('<!DOCTYPE html><p>hi'), 'page'), await det(enc.encode('plain words\n'), 'readme'), await det(new Uint8Array([0x1f, 0x8b, 8, 0]), 'x'), await det(enc.encode('%!PS-Adobe'), 'x')];
      out.push({ name: 'Word inside a ZIP, plain ZIP, JSON, HTML, text, GZ, PostScript', ok: more.join() === 'docx,zip,json,html,txt,gz,ps', info: more.join() });
      const root = h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready;
      await api.load([new File([await b('logo.png')], 'logo.jpg'), new File([await b('photo.jpg')], 'photo.jpg'), new File([await b('document.pdf')], 'scan')]);
      out.push({ name: 'wrong and missing extensions flagged, a right one not', ok: api.rows[0].d.match === false && api.rows[1].d.match === true && api.rows[2].d.match === false && api.fixedName(api.rows[0]) === 'logo.png' && api.fixedName(api.rows[2]) === 'scan.pdf' });
      const zb = await api.fixAll(), back = f.unzipSync(await t.blobBytes(zb));
      out.push({ name: 'fixed names come back in a ZIP', ok: Object.keys(back).sort().join() === 'logo.png,scan.pdf' });
      root.remove();
      return out;
    },
  });
})(window.PW);
