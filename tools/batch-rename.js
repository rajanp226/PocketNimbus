/* Batch Rename: give many files new names at once. A name pattern with {name}, {n}, {ext}, {date} and {folder},
 * numbering with a start, step and leading zeros, find and replace (plain or regular expression), letter case and
 * spaces. Every new name is shown before anything is saved, clashes are fixed automatically, and the renamed
 * copies come back in one ZIP (a browser can not rename files on your device in place). Uses tools/_file-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_file-kit.js', h = (...a) => PW.h(...a);
  const DEF = { pattern: '{name}', start: 1, step: 1, pad: 2, find: '', replace: '', regex: false, matchCase: false, case: 'keep', spaces: 'keep', ext: 'keep', order: 'added' };

  /** Work out new names. files: [{ name, path?, lastModified? }]. Returns [{ from, to, error? }]. */
  function plan(files, o) {
    const p2 = (n) => String(n).padStart(2, '0');
    const list = files.map((f, i) => ({ f, i }));
    if (o.order === 'name') list.sort((a, b) => a.f.name.localeCompare(b.f.name, undefined, { numeric: true }));
    if (o.order === 'date') list.sort((a, b) => (a.f.lastModified || 0) - (b.f.lastModified || 0));
    let re = null, err = '';
    if (o.find) {
      try { re = o.regex ? new RegExp(o.find, o.matchCase ? 'g' : 'gi') : new RegExp(o.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), o.matchCase ? 'g' : 'gi'); }
      catch (e) { err = 'The find pattern is not valid: ' + e.message; }
    }
    const used = new Map(), out = new Array(files.length);
    list.forEach(({ f, i }, k) => {
      const m = f.name.match(/^(.*?)(\.[^.]+)?$/), stem = m[1] || f.name, ext = (m[2] || '').slice(1);
      const d = f.lastModified ? new Date(f.lastModified) : new Date();
      const path = f.path || f.webkitRelativePath || '', folder = path.includes('/') ? path.split('/').slice(-2, -1)[0] : '';
      const num = String(+o.start + k * +o.step); const n = num.startsWith('-') ? num : num.padStart(+o.pad || 0, '0');
      let s = String(o.pattern || '{name}').replace(/\{(name|n|ext|date|time|folder|i)\}/g, (_, t) => ({ name: stem, n, ext, date: d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()), time: p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds()), folder, i: String(k + 1) }[t]));
      if (re) s = s.replace(re, o.replace || '');
      if (o.case === 'lower') s = s.toLowerCase(); else if (o.case === 'upper') s = s.toUpperCase(); else if (o.case === 'title') s = s.toLowerCase().replace(/(^|[\s_\-.])(\p{L})/gu, (a, b, c) => b + c.toUpperCase());
      if (o.spaces === 'dash') s = s.replace(/\s+/g, '-'); else if (o.spaces === 'underscore') s = s.replace(/\s+/g, '_'); else if (o.spaces === 'remove') s = s.replace(/\s+/g, '');
      s = s.replace(/[\\/:*?"<>|\x00-\x1f]+/g, '-').replace(/^\s+|\s+$/g, '').replace(/^\.+$/, '');
      let e2 = o.ext === 'lower' ? ext.toLowerCase() : o.ext === 'upper' ? ext.toUpperCase() : o.ext === 'drop' ? '' : ext;
      if (!s) s = 'file';
      let to = s + (e2 ? '.' + e2 : ''), c = 2;
      while (used.has(to.toLowerCase())) to = s + ' (' + (c++) + ')' + (e2 ? '.' + e2 : '');
      used.set(to.toLowerCase(), true);
      out[i] = { from: f.name, to, error: err };
    });
    return out;
  }

  function mountTool(root) {
    const K = PW.fileKit;
    const st = Object.assign({}, DEF, PW.store.get('opts:batch-rename', {}));
    let files = [], box, info;
    const result = () => plan(files.map((f) => ({ name: f.name, path: K.pathOf(f), lastModified: f.lastModified })), st);
    function render() {
      if (!box) return;
      PW.clear(box);
      if (!files.length) return;
      const r = result();
      if (r[0] && r[0].error) box.appendChild(h('p', { class: 'fk-bad' }, r[0].error));
      const changed = r.filter((x) => x.from !== x.to).length;
      box.appendChild(h('div', { class: 'fk-scroll' }, h('table', { class: 'fk-table' }, h('thead', null, h('tr', null, h('th', null, 'Now'), h('th', null, 'New name'))),
        h('tbody', null, ...r.slice(0, 500).map((x) => h('tr', null, h('td', { class: 'fk-name fk-muted' }, x.from), h('td', { class: 'fk-name' }, x.from === x.to ? x.to : h('b', null, x.to))))))));
      info.textContent = K.plural(changed, 'name') + ' will change. Renamed copies come back in a ZIP, so your files stay as they are.';
    }
    async function save() {
      if (!files.length) return null;
      const r = result(); if (r[0] && r[0].error) return PW.toast(r[0].error, 'error');
      if (files.length === 1) { PW.download(files[0], r[0].to); return null; }
      const items = []; for (let i = 0; i < files.length; i++) items.push({ name: r[i].to, data: await K.bytesOf(files[i]), date: files[i].lastModified ? new Date(files[i].lastModified) : undefined });
      const blob = await K.zip.make(items, 6, true); PW.download(blob, 'renamed-files.zip'); return blob;
    }
    const csvText = () => K.csv([['Old name', 'New name']].concat(result().map((x) => [x.from, x.to])));
    const api = { st, result, save, load: (f, s) => sh.load(f, s) };
    const sh = K.frame(root, {
      title: 'Drop files to rename them', icon: 'text-cursor-input', folder: true,
      hint: 'Any kind of file. You see every new name before anything is saved. Nothing is uploaded.',
      samples: (all) => all.slice(0, 3).concat(all.slice(5)),
      onReady(s) {
        box = h('div');
        s.main.appendChild(K.card('Preview', [K.btn('Add files', 'plus', () => s.pick())], box));
        const panel = PW.ui.panel([
          { type: 'text', key: 'pattern', label: 'New name', placeholder: '{name}', hint: '{name} old name · {n} number · {date} date changed · {time} · {folder} · {ext} extension' },
          { type: 'chips', key: 'pattern', options: [{ label: 'Keep', value: '{name}' }, { label: 'photo-01', value: 'photo-{n}' }, { label: 'Date + name', value: '{date} {name}' }, { label: 'name_01', value: '{name}_{n}' }], apply: (op, state) => { state.pattern = op.value; } },
          { type: 'row', items: [{ type: 'number', key: 'start', label: 'Start at', min: 0, max: 999999 }, { type: 'number', key: 'step', label: 'Step', min: 1, max: 1000 }, { type: 'number', key: 'pad', label: 'Digits', min: 0, max: 8 }] },
          { type: 'seg', key: 'order', label: 'Number in order of', options: [['added', 'Added'], ['name', 'Name'], ['date', 'Date']] },
          { type: 'section', label: 'Find and replace' },
          { type: 'row', items: [{ type: 'text', key: 'find', label: 'Find', placeholder: 'IMG_' }, { type: 'text', key: 'replace', label: 'Replace with', placeholder: 'Trip ' }] },
          { type: 'toggle', key: 'regex', label: 'Regular expression' },
          { type: 'toggle', key: 'matchCase', label: 'Match capitals' },
          { type: 'section', label: 'Tidy' },
          { type: 'select', key: 'case', label: 'Letters', options: [['keep', 'Keep as is'], ['lower', 'lowercase'], ['upper', 'UPPERCASE'], ['title', 'Title Case']] },
          { type: 'select', key: 'spaces', label: 'Spaces', options: [['keep', 'Keep'], ['dash', 'Change to -'], ['underscore', 'Change to _'], ['remove', 'Remove']] },
          { type: 'select', key: 'ext', label: 'Extension', options: [['keep', 'Keep'], ['lower', 'lowercase'], ['upper', 'UPPERCASE'], ['drop', 'Remove']] },
          { type: 'button', label: 'Reset options', icon: 'undo', onClick: () => { Object.assign(st, DEF); panel.refresh(); PW.store.set('opts:batch-rename', st); render(); } },
        ], st, () => { PW.store.set('opts:batch-rename', st); render(); });
        s.panelBody.appendChild(panel);
        info = h('div', { class: 'fk-result' });
        s.footer.appendChild(K.exportBox('Save', info, K.bigBtn('Download renamed files', 'download', save, true), K.bigBtn('Download name list (CSV)', 'file-spreadsheet', () => files.length && PW.download(new Blob([csvText()], { type: 'text/csv' }), 'renames.csv'))));
      },
      async onLoad(fs) { files = files.concat(fs); render(); },
      onReset() { files = []; },
    });
    return api;
  }

  PW.define('batch-rename', {
    testFiles: ['photo.jpg', 'logo.png', 'portrait.jpg'], mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => mountTool(root)); return { load: async (f, s) => (await ready).load(f, s), ready }; },
    plan,
    async selfTest(t) {
      await PW.loadScript(KIT);
      const out = [], o = (x) => Object.assign({}, DEF, x);
      const F = [{ name: 'IMG_0042.JPG', lastModified: Date.UTC(2026, 5, 3, 12) }, { name: 'IMG_0041.JPG', lastModified: Date.UTC(2026, 5, 2, 12) }, { name: 'notes file.txt' }];
      const a = plan(F, o({ pattern: 'trip-{n}', order: 'name', ext: 'lower' })).map((x) => x.to);
      out.push({ name: 'numbered in name order, lowercase extensions', ok: a.join() === 'trip-02.jpg,trip-01.jpg,trip-03.txt', info: a.join() });
      const b = plan(F, o({ find: 'img_', replace: 'Beach ', spaces: 'dash' })).map((x) => x.to);
      out.push({ name: 'find and replace ignores capitals, spaces become dashes', ok: b.join() === 'Beach-0042.JPG,Beach-0041.JPG,notes-file.txt', info: b.join() });
      const c = plan(F, o({ find: '(\\d+)$', replace: 'n$1', regex: true })).map((x) => x.to);
      out.push({ name: 'regular expression with a group', ok: c[0] === 'IMG_n0042.JPG', info: c.join() });
      const d = plan([{ name: 'a.txt' }, { name: 'b.txt' }], o({ pattern: 'same' })).map((x) => x.to);
      out.push({ name: 'clashing names get (2)', ok: d.join() === 'same.txt,same (2).txt', info: d.join() });
      out.push({ name: 'a bad regular expression is reported', ok: !!plan(F, o({ find: '(', regex: true }))[0].error });
      const root = h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready;
      Object.assign(api.st, DEF, { pattern: 'pic-{n}', pad: 3 });
      await api.load([t.files['photo.jpg'], t.files['logo.png']]);
      const zb = await api.save(), back = (await PW.fileKit.lib()).unzipSync(await t.blobBytes(zb));
      out.push({ name: 'ZIP holds the renamed copies', ok: Object.keys(back).sort().join() === 'pic-001.jpg,pic-002.png' && back['pic-001.jpg'].length === t.files['photo.jpg'].size });
      root.remove();
      return out;
    },
  });
})(window.PW);
