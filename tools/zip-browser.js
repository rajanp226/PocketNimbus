/* ZIP Browser: walk through a ZIP's folders like a file manager, preview pictures and text inside it, tick the
 * files you want and take just those out, as single files or as a smaller ZIP. Shows how well each file was
 * compressed. Only the index is read up front. Uses tools/_file-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_file-kit.js', h = (...a) => PW.h(...a);
  const IMG = /\.(png|jpe?g|gif|webp|avif|bmp|svg|ico)$/i, TXT = /\.(txt|md|json|xml|html?|css|js|mjs|csv|tsv|ya?ml|toml|ini|cfg|log|py|sh|sql|svg|rels|srt|vtt|plist)$|^[^.]+$/i;

  function mountTool(root) {
    const K = PW.fileKit;
    PW.addStyle('zip-browser', `
      .zb-crumbs { display:flex; flex-wrap:wrap; gap:4px; align-items:center; margin-bottom:8px; font-size:13.5px; }
      .zb-crumbs button { background:none; border:0; color:var(--sky-ink,var(--sky)); cursor:pointer; padding:2px 4px; font:inherit; }
      .zb-row { display:grid; grid-template-columns:28px 22px 1fr auto auto; gap:8px; align-items:center; padding:7px 4px; border-bottom:1px solid var(--line); }
      .zb-row .nm { word-break:break-all; cursor:pointer; }
      .zb-row .nm:hover { text-decoration:underline; }
      .zb-row input { width:18px; height:18px; }
      .zb-prev { margin-top:12px; }
      .zb-prev img { max-width:100%; max-height:60vh; display:block; margin:0 auto; background:var(--surface-2); border-radius:var(--r-sm); }
      .zb-prev pre { max-height:50vh; overflow:auto; white-space:pre-wrap; word-break:break-word; font-family:var(--mono); font-size:12.5px; background:var(--surface-2); padding:10px; border-radius:var(--r-sm); }
      @media (max-width:640px){ .zb-row{ grid-template-columns:28px 20px 1fr auto; } .zb-row .ratio{ display:none; } }
    `);
    let arc = null, file = null, cwd = '', sel = new Set(), view, crumbs, prev, info, q = '';
    let prevUrl = null;
    const all = () => (arc ? arc.entries.filter((e) => !e.dir) : []);
    function children(dir) {
      const dirs = new Map(), fls = [];
      all().forEach((e) => {
        if (!e.name.startsWith(dir)) return;
        const rest = e.name.slice(dir.length), i = rest.indexOf('/');
        if (i >= 0) { const d = rest.slice(0, i); const cur = dirs.get(d) || { name: d, count: 0, size: 0 }; cur.count++; cur.size += e.size; dirs.set(d, cur); }
        else if (rest) fls.push(e);
      });
      return { dirs: Array.from(dirs.values()).sort((a, b) => a.name.localeCompare(b.name)), files: fls.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })) };
    }
    const inDir = (d) => all().filter((e) => e.name.startsWith(d));
    function toggle(list, on) { list.forEach((e) => (on ? sel.add(e) : sel.delete(e))); render(); }

    async function preview(e) {
      PW.clear(prev); if (prevUrl) { URL.revokeObjectURL(prevUrl); prevUrl = null; }
      prev.appendChild(h('p', { class: 'fk-muted' }, 'Opening ' + e.name + '…'));
      try {
        const b = await e.read(), nm = e.name.split('/').pop();
        PW.clear(prev);
        const headr = h('div', { class: 'fk-head' }, h('b', { class: 'fk-name' }, e.name), K.btn('Save', 'download', () => PW.download(new Blob([b], { type: K.mimeOfName(nm) }), nm)));
        prev.appendChild(headr);
        if (IMG.test(nm)) { prevUrl = URL.createObjectURL(new Blob([b], { type: K.mimeOfName(nm) })); prev.appendChild(h('img', { src: prevUrl, alt: nm })); }
        else {
          const ti = K.textInfo(b.subarray(0, 200000));
          if (ti.text || TXT.test(nm)) prev.appendChild(h('pre', null, (ti.sample || new TextDecoder().decode(b.subarray(0, 200000))) + (b.length > 200000 ? '\n…' : '')));
          else prev.appendChild(h('p', { class: 'fk-muted' }, K.detect(b.subarray(0, 4096), nm).label + ', ' + PW.formatBytes(b.length) + '. No preview for this kind of file.'));
        }
      } catch (er) { PW.clear(prev); prev.appendChild(h('p', { class: 'fk-bad' }, er.message)); }
    }
    function render() {
      if (!view) return;
      PW.clear(view); PW.clear(crumbs);
      if (!arc) return;
      const parts = cwd ? cwd.slice(0, -1).split('/') : [];
      crumbs.appendChild(h('button', { type: 'button', onClick: () => { cwd = ''; render(); } }, PW.icon('file-archive', 14), ' ' + file.name));
      parts.forEach((p, i) => { crumbs.append(' / ', h('button', { type: 'button', onClick: () => { cwd = parts.slice(0, i + 1).join('/') + '/'; render(); } }, p)); });
      const row = (checked, onCheck, icon, name, onOpen, size, ratio) => {
        const cb = h('input', { type: 'checkbox', 'aria-label': 'Select ' + name }); cb.checked = checked; cb.indeterminate = checked === null;
        cb.addEventListener('change', () => onCheck(cb.checked));
        return h('div', { class: 'zb-row' }, cb, PW.icon(icon, 17), h('span', { class: 'nm', role: 'button', tabindex: '0', onClick: onOpen, onKeydown: (ev) => { if (ev.key === 'Enter') onOpen(); } }, name), h('span', { class: 'fk-muted num' }, size), h('span', { class: 'fk-muted ratio' }, ratio || ''));
      };
      let dirs, fls;
      if (q) { dirs = []; fls = all().filter((e) => e.name.toLowerCase().includes(q)).slice(0, 400); }
      else ({ dirs, files: fls } = children(cwd));
      if (cwd && !q) view.appendChild(row(false, () => {}, 'arrow-up', '..', () => { cwd = cwd.slice(0, cwd.slice(0, -1).lastIndexOf('/') + 1); render(); }, '', ''));
      dirs.forEach((d) => {
        const inside = inDir(cwd + d.name + '/'), n = inside.filter((e) => sel.has(e)).length;
        view.appendChild(row(n === 0 ? false : n === inside.length ? true : null, (on) => toggle(inside, on), 'folder', d.name + '/', () => { cwd += d.name + '/'; render(); }, PW.formatBytes(d.size), K.plural(d.count, 'file')));
      });
      fls.forEach((e) => view.appendChild(row(sel.has(e), (on) => toggle([e], on), e.encrypted ? 'lock' : IMG.test(e.name) ? 'image' : 'file', q ? e.name : e.name.slice(cwd.length), () => preview(e), PW.formatBytes(e.size), e.size ? Math.max(0, Math.round(100 - (e.csize / e.size) * 100)) + '% smaller' : '')));
      if (!dirs.length && !fls.length) view.appendChild(h('p', { class: 'fk-muted' }, q ? 'Nothing matches.' : 'This folder is empty.'));
      const n = sel.size, sz = Array.from(sel).reduce((s, e) => s + e.size, 0);
      info.textContent = n ? K.plural(n, 'file') + ' picked, ' + PW.formatBytes(sz) + '.' : K.plural(all().length, 'file') + ' in ' + PW.formatBytes(file.size) + '. Tick the ones you want, or tap a name to preview it.';
    }
    async function picked() { const out = []; for (const e of Array.from(sel)) out.push({ name: e.name, data: await e.read(), date: e.date || undefined }); return out; }
    async function saveZip() {
      if (!sel.size) return PW.toast('Tick some files first.', 'error');
      try { const blob = await K.zip.make(await picked(), 6, true); PW.download(blob, K.baseOf(file.name) + '-picked.zip'); return blob; } catch (e) { PW.toast(e.message, 'error'); }
    }
    async function saveEach() {
      if (!sel.size) return PW.toast('Tick some files first.', 'error');
      try { for (const it of await picked()) { PW.download(new Blob([it.data], { type: K.mimeOfName(it.name) }), it.name.split('/').pop()); await PW.sleep(350); } } catch (e) { PW.toast(e.message, 'error'); }
    }
    const api = { get arc() { return arc; }, children, sel, select: (names) => { all().forEach((e) => { if (names.includes(e.name)) sel.add(e); }); render(); }, saveZip, preview, get prev() { return prev; }, load: (f, s) => sh.load(f, s) };
    const sh = K.frame(root, {
      multiple: false, title: 'Drop a ZIP to look inside', icon: 'folder',
      hint: 'Browse folders, preview files and take out only what you need. Also works for .docx, .xlsx, .epub and other ZIP-based files.',
      samples: (a) => [a[3]],
      onReady(s) {
        crumbs = h('div', { class: 'zb-crumbs' }); view = h('div'); prev = h('div', { class: 'zb-prev' });
        const sq = h('input', { class: 'input', type: 'search', placeholder: 'Search all folders', style: 'max-width:220px' });
        sq.addEventListener('input', () => { q = sq.value.trim().toLowerCase(); render(); });
        s.main.appendChild(K.card('Browse', [sq, K.btn('All', 'check', () => toggle(all(), true)), K.btn('None', 'x', () => { sel.clear(); render(); })], crumbs, view, prev));
        info = h('div', { class: 'fk-result' });
        s.footer.appendChild(K.exportBox('Take out', info, K.bigBtn('Download picked as ZIP', 'file-archive', saveZip, true), K.bigBtn('Save picked files one by one', 'download', saveEach)));
      },
      async onLoad(fs) {
        file = fs[0]; cwd = ''; sel.clear(); if (prev) PW.clear(prev);
        try { arc = await K.openArchive(file); } catch (e) { arc = null; PW.toast(e.message, 'error'); }
        render();
      },
      onReset() { arc = null; sel.clear(); },
    });
    return api;
  }

  PW.define('zip-browser', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => mountTool(root)); return { load: async (f, s) => (await ready).load(f, s), ready }; },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.fileKit, out = [], f = await K.lib(), enc = new TextEncoder();
      const z = f.zipSync({ 'readme.txt': enc.encode('top'), 'img/a.png': new Uint8Array(await t.blobBytes(await PW.encode(PW.sampleImage(40, 30).canvas, 'png'))), 'img/sub/b.txt': enc.encode('deep'), 'docs/c.md': enc.encode('# c') });
      const root = h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready;
      await api.load([new File([z], 'site.zip')]);
      const top = api.children('');
      out.push({ name: 'top level shows 2 folders and 1 file', ok: top.dirs.map((d) => d.name).join() === 'docs,img' && top.files.length === 1 && top.dirs[1].count === 2, info: JSON.stringify(top.dirs) });
      api.select(['img/a.png', 'docs/c.md']);
      const zb = await api.saveZip(), back = f.unzipSync(await t.blobBytes(zb));
      out.push({ name: 'a ZIP of only the two picked files', ok: Object.keys(back).sort().join() === 'docs/c.md,img/a.png' && new TextDecoder().decode(back['docs/c.md']) === '# c' });
      await api.preview(api.arc.entries.find((e) => e.name === 'img/sub/b.txt'));
      out.push({ name: 'text preview shows the file', ok: /deep/.test(api.prev.textContent) });
      root.remove();
      return out;
    },
  });
})(window.PW);
