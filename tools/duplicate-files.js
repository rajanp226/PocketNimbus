/* Duplicate Finder: drop a pile of files (or pick a folder on a computer) and see which ones are exact copies,
 * whatever their names. Only files of the same size are hashed (SHA-256), so it stays quick. Shows the space
 * the extra copies take, and can download one copy of everything as a ZIP or the list as CSV.
 * Uses tools/_file-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_file-kit.js', h = (...a) => PW.h(...a);

  /** Group files that are byte-for-byte the same. hashOf(file) -> Promise<string>. */
  async function findGroups(files, hashOf) {
    const bySize = new Map();
    files.forEach((f) => { const a = bySize.get(f.size) || []; a.push(f); bySize.set(f.size, a); });
    const groups = [];
    for (const [, same] of bySize) {
      if (same.length < 2) continue;
      const byHash = new Map();
      for (const f of same) { const k = await hashOf(f); const a = byHash.get(k) || []; a.push(f); byHash.set(k, a); }
      for (const [hash, g] of byHash) if (g.length > 1) groups.push({ hash, files: g, size: g[0].size });
    }
    return groups.sort((a, b) => b.size * (b.files.length - 1) - a.size * (a.files.length - 1));
  }

  function mountTool(root) {
    const K = PW.fileKit;
    let files = [], groups = [], box, info, sum;
    const cache = new Map();
    const hashOf = async (f) => { if (!cache.has(f)) cache.set(f, await K.sha256(f)); return cache.get(f); };
    const wasted = () => groups.reduce((s, g) => s + g.size * (g.files.length - 1), 0);
    const P = (f) => K.pathOf(f);
    async function run() {
      sum.textContent = 'Checking ' + K.plural(files.length, 'file') + '…';
      groups = await findGroups(files, hashOf);
      render();
    }
    function render() {
      if (!box) return;
      PW.clear(box); PW.clear(sum);
      sum.append(h('div', { class: 'fk-big' }, groups.length ? K.plural(groups.reduce((s, g) => s + g.files.length - 1, 0), 'extra copy', 'extra copies') : 'No duplicates'),
        h('p', { class: 'fk-muted' }, K.plural(files.length, 'file') + ' checked' + (groups.length ? ' · ' + K.plural(groups.length, 'set') + ' of copies · ' + PW.formatBytes(wasted()) + ' could be freed' : '')));
      groups.forEach((g, i) => box.appendChild(h('div', { style: 'padding:8px 0;border-bottom:1px solid var(--line)' },
        h('div', { class: 'fk-head', style: 'margin:0 0 4px' }, h('b', null, 'Set ' + (i + 1) + ': ' + K.plural(g.files.length, 'copy', 'copies') + ' of ' + PW.formatBytes(g.size)), h('span', { class: 'fk-hash fk-muted' }, g.hash.slice(0, 16) + '…')),
        ...g.files.map((f, j) => h('div', { class: 'fk-name' }, j === 0 ? h('span', { class: 'fk-tag' }, 'keep') : h('span', { class: 'fk-tag', style: 'opacity:.7' }, 'copy'), P(f))))));
      info.textContent = groups.length ? 'The first file in each set is the one kept in the ZIP of unique files.' : files.length ? 'Every file is different.' : '';
    }
    async function uniqueZip() {
      const drop = new Set(); groups.forEach((g) => g.files.slice(1).forEach((f) => drop.add(f)));
      const keep = files.filter((f) => !drop.has(f));
      const items = []; for (const f of keep) items.push({ name: P(f), data: await K.bytesOf(f) });
      const blob = await K.zip.make(items, 6, true); PW.download(blob, 'unique-files.zip'); return blob;
    }
    const csvText = () => K.csv([['Set', 'File', 'Bytes', 'SHA-256', 'Keep']].concat(...groups.map((g, i) => g.files.map((f, j) => [i + 1, P(f), g.size, g.hash, j === 0 ? 'yes' : 'no']))));
    const api = { get groups() { return groups; }, wasted, uniqueZip, csv: csvText, load: (f, s) => sh.load(f, s) };
    const sh = K.frame(root, {
      title: 'Drop files to find duplicates', icon: 'copy', folder: true,
      hint: 'Copies are found by their contents, not their names. Nothing is uploaded or deleted.',
      onReady(s) {
        sum = h('div'); box = h('div');
        s.main.appendChild(K.card('Duplicates', [K.btn('Add files', 'plus', () => s.pick())], sum, box));
        s.panelBody.appendChild(PW.ui.panel([{ type: 'note', text: 'PocketNimbus can not delete files on your device. Use the list to remove the copies yourself, or download one copy of everything as a ZIP.' }], {}, () => {}));
        info = h('div', { class: 'fk-result' });
        s.footer.appendChild(K.exportBox('Save', info, K.bigBtn('Download list (CSV)', 'file-spreadsheet', () => groups.length && PW.download(new Blob([csvText()], { type: 'text/csv' }), 'duplicates.csv'), true), K.bigBtn('ZIP of unique files', 'file-archive', uniqueZip)));
      },
      async onLoad(fs) { files = files.concat(fs); try { await run(); } catch (e) { PW.toast(e.message, 'error'); } },
      onReset() { files = []; groups = []; cache.clear(); },
    });
    return api;
  }

  PW.define('duplicate-files', {
    testFiles: ['logo.png', 'photo.jpg', 'logo.png'], mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => mountTool(root)); return { load: async (f, s) => (await ready).load(f, s), ready }; },
    findGroups,
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.fileKit, out = [], f = await K.lib();
      const root = h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready;
      const png = await t.blobBytes(t.files['logo.png']);
      await api.load([new File([png], 'logo.png'), new File(['abcd'], 'a.txt'), new File([png], 'logo copy.png'), new File(['abce'], 'b.txt'), new File([png], 'old/logo.png'), new File(['abcd'], 'a2.txt')]);
      const g = api.groups;
      out.push({ name: 'two sets: 3 logos and 2 texts; same-size different file left out', ok: g.length === 2 && g[0].files.length === 3 && g[1].files.length === 2 && !g.some((x) => x.files.some((y) => y.name === 'b.txt')), info: g.map((x) => x.files.map((y) => y.name).join('+')).join(' | ') });
      out.push({ name: 'space taken by extra copies', ok: api.wasted() === png.length * 2 + 4 });
      const back = f.unzipSync(await t.blobBytes(await api.uniqueZip()));
      out.push({ name: 'ZIP of unique files keeps one of each', ok: Object.keys(back).sort().join() === 'a.txt,b.txt,logo.png', info: Object.keys(back).join() });
      out.push({ name: 'CSV marks which to keep', ok: api.csv().split('\r\n').filter((l) => /,yes$/.test(l)).length === 2 });
      root.remove();
      return out;
    },
  });
})(window.PW);
