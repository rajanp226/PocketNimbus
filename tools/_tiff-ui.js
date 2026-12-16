/*!
 * TIFF workspace shared by the TIFF tools: one or more TIFFs in -> page grid + options -> file(s) out.
 * Pages are read one at a time when needed, so a long scan never has to sit in memory all at once.
 * Uses tools/_tiff-kit.js (reading and writing TIFF) and the page grid from tools/_pdf-kit.js.
 * Load with `await PW.loadScript('tools/_tiff-ui.js')`, then use `PW.tiffUi`.
 */
(function (PW) {
  'use strict';
  const h = (...a) => PW.h(...a);
  const T = (PW.tiffUi = {});
  PW.addStyle('tiff-ui', `
    .pk-next { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 8px; }
    .pk-next[hidden] { display: none; }
  `);

  T.ready = () => Promise.all([
    PW.tiffKit ? null : PW.loadScript('tools/_tiff-kit.js'),
    PW.pdfKit ? null : PW.loadScript('tools/_pdf-kit.js'),
  ]).then(() => PW.tiffKit.lib()).then(() => T);

  T.ACCEPT = '.tif,.tiff,image/tiff';
  T.plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
  T.pad = (n, total) => String(n).padStart(Math.max(2, String(total).length), '0');
  T.safe = (base) => String(base || 'image').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-');

  /** A 3-page sample TIFF: a photo-like colour page, a grey page and a black-and-white text page. */
  T.sample = async function () {
    const K = PW.tiffKit;
    const a = PW.sampleImage(1200, 800, 0).canvas, b0 = PW.sampleImage(1000, 1000, 1).canvas;
    const b = PW.createCanvas(b0.width, b0.height), bx = PW.ctx2d(b);
    bx.drawImage(b0, 0, 0);
    const id = bx.getImageData(0, 0, b.width, b.height), d = id.data;
    for (let i = 0; i < d.length; i += 4) { const v = Math.round(d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114); d[i] = d[i + 1] = d[i + 2] = v; }
    bx.putImageData(id, 0, 0);
    const c = PW.createCanvas(1275, 1650), x = PW.ctx2d(c);
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000';
    x.font = 'bold 64px sans-serif'; x.fillText('Sample scanned letter', 110, 200);
    x.font = '34px sans-serif';
    for (let i = 0; i < 22; i++) x.fillRect(110, 300 + i * 52, 900 + ((i * 137) % 160), 14);
    x.fillText('Page 3 of 3', 110, 1560);
    const bytes = await K.encode([a, b, c], { compression: 'lzw', color: 'auto', dpi: [150, 150, 150] });
    return new File([bytes], 'sample-scan.tif', { type: 'image/tiff' });
  };

  /** Read one TIFF file: { file, bytes, name, base, size, info: { count, pages }, raw: K.parse result } */
  T.open = async function (f) {
    const K = PW.tiffKit;
    let bytes;
    try { bytes = new Uint8Array(await f.arrayBuffer()); } catch (e) { throw new Error((f.name || 'This file') + ' could not be read.'); }
    if (!K.sniff(bytes)) throw new Error((f.name || 'This file') + ' is not a TIFF.');
    const info = await K.info(bytes);
    let raw = null;
    try { raw = K.parse(bytes); if (raw.pages.length !== info.count) raw = null; } catch (e) { raw = null; }
    return { file: f, bytes, name: f.name || 'image.tif', base: PW.baseName(f.name || 'image'), size: bytes.length, info, raw };
  };

  /** A small "document" per file that the page grid asks for thumbnails. */
  T.thumbDoc = function (file) {
    return {
      async thumb(n, max) {
        const pg = await PW.tiffKit.page(file.bytes, n - 1, { maxPixels: 4e6 });
        const s = Math.min(1, (max || 220) / Math.max(pg.width, pg.height));
        const c = PW.createCanvas(Math.max(1, Math.round(pg.width * s)), Math.max(1, Math.round(pg.height * s)));
        const x = PW.ctx2d(c); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
        x.imageSmoothingQuality = 'high'; x.drawImage(pg.canvas, 0, 0, c.width, c.height);
        return c;
      },
    };
  };

  /** Turn a canvas by 0/90/180/270. */
  T.turn = (c, deg) => PW.pdfKit.turn(c, deg || 0);

  /** Full page canvas for a grid page (its turn applied). */
  T.pageCanvas = async (p, o) => {
    const pg = await PW.tiffKit.page(p.file.bytes, p.index, o);
    const c = T.turn(pg.canvas, p.rot || 0);
    return { canvas: c, info: pg.info, dpi: pg.info.dpi || 0 };
  };

  /** A grid page as a part for K.assemble: copied as stored when it is untouched, else drawn again. */
  T.part = async (p, o) => {
    if (p.file.raw && !p.rot && !(o && o.redraw)) return { tif: p.file.raw, index: p.index };
    const pg = await T.pageCanvas(p);
    return { canvas: pg.canvas, dpi: pg.dpi || undefined, compression: o && o.compression };
  };
  /** "1-3, 4-6, 8-" -> [[1,2,3],[4,5,6],[8..max]] (1-based). Bad bits are listed in .bad */
  T.groups = (text, max) => {
    const out = [], bad = [];
    String(text || '').split(/[,;]+/).map((x) => x.trim()).filter(Boolean).forEach((part) => {
      const m = part.match(/^(\d*)\s*(?:-|–|to)\s*(\d*)$/i), one = part.match(/^\d+$/);
      let a, b;
      if (one) a = b = +part;
      else if (m && (m[1] || m[2])) { a = m[1] ? +m[1] : 1; b = m[2] ? +m[2] : max; }
      else { bad.push(part); return; }
      if (a > b) [a, b] = [b, a];
      if (a < 1 || b > max) { bad.push(part); if (a > max) return; a = Math.max(1, a); b = Math.min(max, b); }
      const g = []; for (let i = a; i <= b; i++) g.push(i); if (g.length) out.push(g);
    });
    out.bad = bad;
    return out;
  };

  /** Plain table of facts about the loaded file(s). */
  T.infoRows = function (files) {
    const K = PW.tiffKit, rows = [];
    files.forEach((f, k) => {
      const ps = f.info.pages, p0 = ps[0];
      const mixed = ps.some((p) => p.width !== p0.width || p.height !== p0.height);
      const comps = Array.from(new Set(ps.map((p) => p.compressionName))).join(', ');
      const cols = Array.from(new Set(ps.map((p) => p.colour))).join(', ');
      if (files.length > 1) rows.push([(k + 1) + '. File', f.name]); else rows.push(['File', f.name]);
      rows.push(['Pages', f.info.count]);
      rows.push(['File size', PW.formatBytes(f.size)]);
      rows.push(['Picture size', (mixed ? 'Mixed. First page: ' : '') + p0.width + ' × ' + p0.height + ' pixels']);
      if (p0.dpi) rows.push(['Resolution', p0.dpi + ' dpi (' + (p0.width / p0.dpi * 2.54).toFixed(1) + ' × ' + (p0.height / p0.dpi * 2.54).toFixed(1) + ' cm)']);
      rows.push(['Compression', comps]);
      rows.push(['Colour', cols]);
      void K;
    });
    return rows;
  };
  T.infoTable = (el, files) => PW.clear(el).appendChild(h('tbody', null, T.infoRows(files).map(([k, v]) => h('tr', null, h('th', null, k), h('td', null, String(v))))));

  /** Buttons that pass a result straight on to another tool. */
  T.nextBar = function (list) {
    const el = h('div', { class: 'pk-next', hidden: true });
    return {
      el,
      show(file) {
        PW.clear(el).append(h('span', { class: 'muted' }, 'Next, with this file:'));
        list.forEach(([id, label]) => el.appendChild(h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => { PW.handoff = [file]; location.hash = '#/t/' + id; } }, label)));
        el.hidden = false;
      },
      hide() { el.hidden = true; },
    };
  };

  /* ------------------------------------------------------------------ *
   * T.tool(spec): TIFF(s) in -> page grid + options -> file(s) out
   * ------------------------------------------------------------------ *
   * spec = { id, title, hint, icon, multiple, grid: { select, reorder, rotate, remove, selectDefault },
   *   defaults, controls, gridTitle(c), selWord, summary(c), badge(c, p, i), panelNote,
   *   actions: [{ label(c), icon, primary, enabled(c), run(c) -> { blob, name, note } | { files, name } }],
   *   next: [[toolId, label]] (shown after a single-file download), testFiles }
   * c = { o, files, pages, selected (indexes into pages), numPages, progress, grid, page(p) -> {canvas, info, dpi} }
   */
  T.tool = function (spec) {
    return {
      mount(root) {
        const K = PW.tiffKit;
        const o = Object.assign({}, spec.defaults || {}, PW.store.get('opts:' + spec.id, {}), spec.fixed || {});
        const save = PW.debounce(() => PW.store.set('opts:' + spec.id, o), 300);
        let files = [], gen = 0, busy = false, last = null;
        let grid, bar, panel, title, progress, summary, result, buttons = [], infoEl, next;
        const gopt = spec.grid || {};
        const ctx = () => ({
          o, files, src: files[0] || null, pages: grid ? grid.pages : [], selected: grid ? grid.selected() : [],
          numPages: grid ? grid.pages.length : 0, progress, grid, cur: grid ? grid.cur : 0,
          page: (p, opt) => T.pageCanvas(p, opt), refresh: () => refresh(),
        });

        const sh = PW.shell(root, {
          mode: 'file', multiple: !!spec.multiple, accept: T.ACCEPT, title: spec.title, icon: spec.icon || 'images', hint: spec.hint, stage: false,
          sample: { name: 'Sample TIFF' }, sampleLabel: 'or try a sample', onSample: () => sh.load(null, true),
          onReady(s) {
            if (s.ws && s.ws.reset && s.ws.reset.lastChild) s.ws.reset.lastChild.textContent = spec.multiple ? 'Start again' : 'New TIFF';
            grid = PW.pdfKit.grid({
              select: gopt.select, reorder: gopt.reorder, rotate: gopt.rotate, remove: gopt.remove,
              badge: spec.badge ? (p, i) => spec.badge(ctx(), p, i) : null,
              onChange: () => refresh(),
            });
            title = h('h3');
            const head = h('div', { class: 'pk-head' }, title);
            const card = h('div', { class: 'out-card' }, head);
            if (gopt.select) { bar = PW.pdfKit.selectBar(grid, gopt.rangeLabel); head.appendChild(bar.tools); card.appendChild(bar.range); }
            if (spec.multiple) {
              const more = h('input', { type: 'file', accept: T.ACCEPT, multiple: true, hidden: true, onChange: () => { if (more.files.length) add(Array.from(more.files)); more.value = ''; } });
              head.appendChild(h('button', { type: 'button', class: 'btn btn-soft btn-sm', onClick: () => more.click() }, PW.icon('plus', 15), ' Add TIFFs'));
              card.appendChild(more);
            }
            card.appendChild(grid.el);
            s.main.appendChild(card);
            infoEl = h('table', { class: 'kv' });
            s.main.appendChild(h('div', { class: 'out-card' }, h('h3', null, 'About this TIFF'), infoEl));
            if (spec.controls && spec.controls.length) {
              panel = PW.ui.panel(spec.controls, o, () => { save(); refresh(); });
              s.panelBody.appendChild(panel);
            } else s.panelBody.appendChild(h('p', { class: 'panel-note' }, spec.panelNote || 'Choose pages on the left, then download.'));
            progress = PW.ui.progress();
            summary = h('div', { class: 'pk-result' });
            result = h('div', { class: 'pk-result' });
            next = T.nextBar(spec.next || []);
            const acts = h('div', { class: 'pk-actions' });
            buttons = (spec.actions || []).map((a) => {
              const b = h('button', { type: 'button', class: 'btn btn-block ' + (a.primary ? 'btn-primary btn-download' : 'btn-soft') }, PW.icon(a.icon || 'download', a.primary ? 18 : 17), h('span', null, ''));
              b.addEventListener('click', () => runAction(a));
              acts.appendChild(b);
              return { a, b };
            });
            s.footer.appendChild(h('div', { class: 'export' }, h('div', { class: 'export-head' }, h('span', null, 'Export')), summary, acts, progress, result, next.el));
          },
          async onLoad(items) { await add(items); },
          onReset() { gen++; files = []; last = null; if (grid) grid.reset(); },
        });
        const baseLoad = sh.load;
        sh.load = async (fs, sample) => {
          if (sample) { try { fs = [await T.sample()]; } catch (e) { PW.toast(e.message, 'error'); return; } }
          return baseLoad(fs, null);
        };

        async function add(list) {
          const my = gen, opened = [];
          for (const f of list) {
            try { opened.push(await T.open(f)); } catch (e) { PW.toast(e.message || 'This TIFF could not be opened.', 'error'); }
          }
          if (my !== gen) return;
          if (!opened.length) { if (!files.length && sh.ws) sh.ws.reset.click(); return; }
          if (!spec.multiple) { files = []; grid.reset(); }
          const sel = gopt.selectDefault !== false && gopt.select !== 'remove';
          const pages = grid.pages.slice();
          for (const f of opened) {
            const k = files.length; files.push(f);
            const doc = T.thumbDoc(f), key = 'f' + gen + '-' + k + '-' + Date.now();
            for (let i = 0; i < f.info.count; i++) {
              pages.push({ key, vdoc: doc, n: i + 1, index: i, file: f, fileNo: k, info: f.info.pages[i], rot: 0, sel, label: null });
            }
          }
          if (spec.multiple && files.length > 1) {
            const short = (b) => b.length > 14 ? b.slice(0, 13) + '…' : b;
            const names = files.map((f) => f.base), dup = (b) => names.filter((x) => x === b).length > 1;
            pages.forEach((p) => { const b = p.file.base; p.label = short(b) + (dup(b) ? ' (' + (p.fileNo + 1) + ')' : '') + ' · ' + p.n; });
          }
          grid.set(pages);
          T.infoTable(infoEl, files);
          if (spec.onLoad) spec.onLoad(ctx());
          next.hide();
          refresh();
        }

        function refresh() {
          if (!grid) return;
          const c = ctx();
          title.textContent = files.length ? (spec.gridTitle ? spec.gridTitle(c) : 'Pages · ' + c.numPages) : 'Pages';
          if (bar) { bar.paint(spec.selWord); title.appendChild(document.createTextNode(' ')); title.appendChild(bar.count); }
          summary.textContent = files.length && spec.summary ? spec.summary(c) : '';
          buttons.forEach(({ a, b }) => {
            b.lastChild.textContent = files.length ? (typeof a.label === 'function' ? a.label(c) : a.label) : 'Add a TIFF first';
            b.disabled = busy || !files.length || !c.numPages || (a.enabled ? !a.enabled(c) : false);
          });
        }

        async function runAction(a) {
          if (!files.length || busy) return;
          busy = true; refresh(); next.hide();
          try {
            progress.set(0.03, 'Working…');
            const out = await a.run(ctx());
            if (!out) { progress.done(); return; }
            if (out.files) {
              if (out.files.length === 1 && !out.forceZip) { PW.download(out.files[0].blob, out.files[0].name); last = out.files[0]; }
              else { const z = await PW.zip(out.files); PW.download(z, out.name); last = { blob: z, name: out.name, files: out.files }; }
              PW.clear(result).append('Saved ', h('b', null, last.name), ' · ' + T.plural(out.files.length, 'file') + ' · ' + PW.formatBytes(last.blob.size) + (out.note ? ' · ' + out.note : ''));
            } else {
              PW.download(out.blob, out.name); last = out;
              PW.clear(result).append('Saved ', h('b', null, out.name), ' · ' + PW.formatBytes(out.blob.size) + (out.note ? ' · ' + out.note : ''));
            }
            progress.set(1, 'Done'); progress.done();
            if (spec.next && last && !last.files) next.show(new File([last.blob], last.name, { type: last.blob.type }));
          } catch (e) { PW.toast((e && e.message) || String(e), 'error'); progress.done(); }
          finally { busy = false; refresh(); }
        }

        return {
          load: (f, s) => sh.load(f, s), opts: o, shell: sh,
          get files() { return files; }, get grid() { return grid; }, get bar() { return bar; }, get last() { return last; }, get busy() { return busy; },
          set(k, v) { o[k] = v; if (panel) panel.refresh(); refresh(); },
          run: (i) => runAction(spec.actions[i || 0]),
          refresh,
        };
      },
    };
  };

  /** The wrapper each T.tool-based file uses, so the kits load on demand. */
  T.mountWith = (root, specFn) => {
    const ready = T.ready().then(() => T.tool(specFn(PW.tiffKit, T)).mount(root));
    return { load: async (f, s) => (await ready).load(f, s), ready };
  };

  /** Progress helper: report n of total with a word. */
  T.step = (c, n, total, word) => c.progress.set(0.05 + 0.85 * n / Math.max(1, total), (word || 'Page') + ' ' + Math.min(total, n + 1) + ' of ' + total + '…');
})(window.PW);
