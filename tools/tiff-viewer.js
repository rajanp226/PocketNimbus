/* TIFF Viewer: open any TIFF, including multi-page scans and faxes, right in the browser (most browsers cannot).
 * Page thumbnails, previous / next and a page box, zoom (fit, fit width, any percent, Ctrl + wheel), drag to pan,
 * turn the view, full screen, the facts about each page, saving a page as PNG or JPG, and buttons that pass the
 * file on to the other TIFF tools. Pages are read one at a time. Uses tools/_tiff-ui.js and tools/_tiff-kit.js. */
(function (PW) {
  'use strict';
  const h = (...a) => PW.h(...a);
  const ZOOMS = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];

  PW.addStyle('tiff-viewer', `
    .tv-bar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: 8px; border-bottom: 1px solid var(--line); font-size: 13px; }
    .tv-bar input[type=number] { width: 64px; flex: 0 0 auto; }
    .tv-bar select { width: auto; flex: 0 0 auto; min-width: 120px; }
    .tv-bar .tv-grow { flex: 1; }
    .tv-scroll { height: 70vh; min-height: 420px; overflow: auto; background: var(--surface-2, #ece8e1); border-radius: 0 0 14px 14px; cursor: grab; display: grid; }
    .tv-scroll.drag { cursor: grabbing; }
    .tv-scroll canvas { margin: auto; background: #fff; box-shadow: 0 1px 6px rgba(0,0,0,.18); display: block; image-rendering: auto; }
    .tv-scroll.px canvas { image-rendering: pixelated; }
    .tv-wrap { padding: 14px; margin: auto; }
    .tv-thumbs { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 8px; max-height: 340px; overflow: auto; padding: 2px; }
    .tv-thumbs button { border: 2px solid transparent; background: var(--card); border-radius: 10px; padding: 4px; cursor: pointer; display: grid; gap: 3px; justify-items: center; font-size: 11.5px; color: var(--ink-2, #555); }
    .tv-thumbs button.on { border-color: var(--accent, #c2410c); color: var(--ink); }
    .tv-thumbs canvas { max-width: 100%; max-height: 92px; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.15); }
    .tv-thumbs .tv-wait { width: 64px; height: 84px; display: grid; place-items: center; color: var(--ink-3, #999); }
    .tv-full .tv-scroll { height: calc(100vh - 56px); }
    .tv-next { display: flex; flex-wrap: wrap; gap: 6px; }
  `);

  /** Next and previous zoom steps from a zoom. */
  function stepZoom(z, dir) {
    return dir > 0 ? (ZOOMS.find((v) => v > z + 0.001) || ZOOMS[ZOOMS.length - 1]) : (ZOOMS.slice().reverse().find((v) => v < z - 0.001) || ZOOMS[0]);
  }
  /** Zoom that shows the whole page (fit) or the full width (width) in a box. */
  function fitZoom(w, hh, bw, bh, mode) {
    const a = Math.max(1, bw - 28) / w, b = Math.max(1, bh - 28) / hh;
    return Math.max(0.02, mode === 'width' ? a : Math.min(a, b));
  }

  function mountTool(root, T) {
    const K = PW.tiffKit;
    const o = Object.assign({ zoom: 'fit' }, PW.store.get('opts:tiff-viewer', {}));
    let file = null, n = 0, cur = 0, rot = 0, page = null, gen = 0, shown = null;
    let scroller, wrap, pageInp, ofEl, zoomSel, info, thumbs, facts, nextEl, card, fmtSel;
    const thumbCache = new Map();

    const zoomNow = () => {
      if (!shown) return 1;
      if (o.zoom === 'fit' || o.zoom === 'width') return fitZoom(shown.width, shown.height, scroller.clientWidth || 800, scroller.clientHeight || 600, o.zoom);
      return +o.zoom;
    };
    function paintCanvas() {
      if (!shown) return;
      const z = zoomNow();
      shown.style.width = Math.round(shown.width * z) + 'px';
      shown.style.height = Math.round(shown.height * z) + 'px';
      scroller.classList.toggle('px', z >= 3);
      paint();
    }
    async function show(k) {
      if (!file) return;
      cur = PW.clamp(Math.round(+k) || 0, 0, n - 1);
      const my = ++gen;
      paint();
      try {
        page = await K.page(file.bytes, cur);
        if (my !== gen) return;
        const c = T.turn(page.canvas, rot);
        PW.clear(wrap).appendChild(c); shown = c;
        paintCanvas(); paintFacts(); paintThumbs();
      } catch (e) { if (my === gen) PW.toast(e.message || 'This page could not be read.', 'error'); }
    }
    function setZoom(z) { o.zoom = String(z); PW.store.set('opts:tiff-viewer', o); paintCanvas(); }
    function zoomStep(dir) { setZoom(stepZoom(zoomNow(), dir)); }
    function turn(d) { rot = (rot + d + 360) % 360; if (page) { const c = T.turn(page.canvas, rot); PW.clear(wrap).appendChild(c); shown = c; paintCanvas(); } }

    function paint() {
      if (pageInp) { pageInp.value = n ? cur + 1 : ''; pageInp.max = n; }
      if (ofEl) ofEl.textContent = n ? 'of ' + n : '';
      if (zoomSel) zoomSel.value = ZOOMS.includes(+o.zoom) || o.zoom === 'fit' || o.zoom === 'width' ? o.zoom : '';
      if (info) info.textContent = n ? 'Page ' + (cur + 1) + ' of ' + n + ' · ' + Math.round(zoomNow() * 100) + '%' + (rot ? ' · turned ' + rot + '°' : '') : '';
    }
    function paintFacts() {
      const p = file.info.pages[cur];
      const rows = [['Page', (cur + 1) + ' of ' + n], ['Size', p.width + ' × ' + p.height + ' pixels']];
      if (p.dpi) rows.push(['Resolution', p.dpi + ' dpi'], ['Printed size', (p.width / p.dpi * 2.54).toFixed(1) + ' × ' + (p.height / p.dpi * 2.54).toFixed(1) + ' cm (' + (p.width / p.dpi).toFixed(2) + ' × ' + (p.height / p.dpi).toFixed(2) + ' in)']);
      rows.push(['Colour', p.colour + (p.alpha ? ', with transparency' : '')], ['Bits per pixel', p.bits], ['Compression', p.compressionName]);
      if (page && page.info.scaled) rows.push(['Shown', 'Scaled down to fit in memory']);
      rows.push(['File', file.name], ['File size', PW.formatBytes(file.size)]);
      PW.clear(facts).appendChild(h('tbody', null, rows.map(([k, v]) => h('tr', null, h('th', null, k), h('td', null, String(v))))));
    }
    async function paintThumbs() {
      if (!thumbs || !file) return;
      if (thumbs.childNodes.length !== n) {
        PW.clear(thumbs);
        for (let i = 0; i < n; i++) thumbs.appendChild(h('button', { type: 'button', 'aria-label': 'Page ' + (i + 1), onClick: () => show(i) }, h('span', { class: 'tv-wait' }, String(i + 1)), h('span', null, String(i + 1))));
        const my = gen, f = file;
        (async () => {
          for (let i = 0; i < n; i++) {
            if (f !== file) return;
            const key = f.name + ':' + f.size + ':' + i;
            try {
              if (!thumbCache.has(key)) thumbCache.set(key, await T.thumbDoc(f).thumb(i + 1, 160));
              const b = thumbs.childNodes[i]; if (b && f === file) b.replaceChild(thumbCache.get(key), b.firstChild);
            } catch (e) { /* leave the number */ }
            await PW.nextFrame();
          }
          void my;
        })();
      }
      Array.from(thumbs.childNodes).forEach((b, i) => b.classList.toggle('on', i === cur));
      const on = thumbs.childNodes[cur]; if (on && on.scrollIntoView && thumbs.scrollHeight > thumbs.clientHeight) on.scrollIntoView({ block: 'nearest' });
    }

    async function savePage(fmt) {
      if (!page) return null;
      const c = T.turn(page.canvas, rot), blob = await PW.encode(c, fmt, { quality: 0.92 });
      const r = { blob, name: T.safe(file.base) + '-page-' + T.pad(cur + 1, n) + '.' + (fmt === 'jpeg' ? 'jpg' : fmt) };
      PW.download(r.blob, r.name);
      return r;
    }

    const sh = PW.shell(root, {
      mode: 'file', accept: T.ACCEPT, stage: false, icon: 'scan-eye', wide: true,
      title: 'Drop a TIFF to view it', hint: 'Multi-page TIFFs, scans and faxes open right here. Nothing is uploaded.',
      sample: { name: 'Sample TIFF' },
      onReady(s) {
        if (s.ws && s.ws.reset && s.ws.reset.lastChild) s.ws.reset.lastChild.textContent = 'Open another TIFF';
        const b = (icon, label, fn) => h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: fn, 'aria-label': label, title: label }, PW.icon(icon, 16));
        pageInp = h('input', { type: 'number', min: '1', class: 'input', 'aria-label': 'Page number', onChange: () => show(+pageInp.value - 1) });
        ofEl = h('span', { class: 'muted' });
        zoomSel = h('select', { class: 'input', 'aria-label': 'Zoom', onChange: () => { if (zoomSel.value) setZoom(zoomSel.value); } },
          h('option', { value: 'fit' }, 'Whole page'), h('option', { value: 'width' }, 'Fit width'), ...ZOOMS.map((z) => h('option', { value: String(z) }, Math.round(z * 100) + '%')), h('option', { value: '', disabled: true, hidden: true }, 'Custom'));
        const full = b('maximize', 'Full screen', () => { const el = card; if (document.fullscreenElement) document.exitFullscreen(); else if (el.requestFullscreen) el.requestFullscreen().catch(() => {}); });
        const bar = h('div', { class: 'tv-bar' }, b('chevron-left', 'Previous page', () => show(cur - 1)), pageInp, ofEl, b('chevron-right', 'Next page', () => show(cur + 1)), h('span', { class: 'tv-grow' }),
          b('rotate-ccw', 'Turn left', () => turn(270)), b('rotate-cw', 'Turn right', () => turn(90)),
          b('minus', 'Zoom out', () => zoomStep(-1)), zoomSel, b('plus', 'Zoom in', () => zoomStep(1)), full);
        wrap = h('div', { class: 'tv-wrap' });
        scroller = h('div', { class: 'tv-scroll', tabindex: '0', 'aria-label': 'Page view. Arrow keys or Page Up and Page Down change page.' }, wrap);
        // drag to pan, Ctrl + wheel to zoom, keys to change page
        let drag = null;
        scroller.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; drag = { x: e.clientX, y: e.clientY, l: scroller.scrollLeft, t: scroller.scrollTop }; scroller.classList.add('drag'); try { scroller.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } });
        scroller.addEventListener('pointermove', (e) => { if (!drag) return; scroller.scrollLeft = drag.l - (e.clientX - drag.x); scroller.scrollTop = drag.t - (e.clientY - drag.y); });
        const end = () => { drag = null; scroller.classList.remove('drag'); };
        scroller.addEventListener('pointerup', end); scroller.addEventListener('pointercancel', end);
        scroller.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); setZoom(PW.clamp(zoomNow() * (e.deltaY < 0 ? 1.15 : 1 / 1.15), 0.02, 16).toFixed(3)); }, { passive: false });
        scroller.addEventListener('keydown', (e) => {
          const atEdge = scroller.scrollHeight <= scroller.clientHeight + 2;
          if (e.key === 'PageDown' || (e.key === 'ArrowRight' && atEdge)) { show(cur + 1); e.preventDefault(); }
          else if (e.key === 'PageUp' || (e.key === 'ArrowLeft' && atEdge)) { show(cur - 1); e.preventDefault(); }
          else if (e.key === '+' || e.key === '=') { zoomStep(1); e.preventDefault(); }
          else if (e.key === '-') { zoomStep(-1); e.preventDefault(); }
          else if (e.key === 'Home') { show(0); e.preventDefault(); }
          else if (e.key === 'End') { show(n - 1); e.preventDefault(); }
        });
        card = h('div', { class: 'out-card', style: 'padding:0' }, bar, scroller);
        s.main.appendChild(card);
        document.addEventListener('fullscreenchange', () => { if (card) { card.classList.toggle('tv-full', document.fullscreenElement === card); setTimeout(paintCanvas, 50); } });

        thumbs = h('div', { class: 'tv-thumbs' });
        facts = h('table', { class: 'kv' });
        fmtSel = h('select', { class: 'input', 'aria-label': 'Picture format' }, h('option', { value: 'png' }, 'PNG (exact)'), h('option', { value: 'jpeg' }, 'JPG (smaller)'));
        const saveBtn = h('button', { type: 'button', class: 'btn btn-soft btn-sm', onClick: () => savePage(fmtSel.value).catch((e) => PW.toast(e.message, 'error')) }, PW.icon('download', 15), ' Save this page');
        s.panelBody.append(h('div', { class: 'panel-section' }, h('span', null, 'Pages')), thumbs,
          h('div', { class: 'panel-section' }, h('span', null, 'This page')), facts,
          h('div', { class: 'tv-next', style: 'margin-top:8px' }, fmtSel, saveBtn));
        info = h('div', { class: 'pk-result' });
        nextEl = h('div', { class: 'tv-next' });
        s.footer.appendChild(h('div', { class: 'export' }, h('div', { class: 'export-head' }, h('span', null, 'Viewing')), info, h('div', { class: 'pk-result muted' }, 'Do more with this TIFF:'), nextEl));
        let lastW = 0;
        window.addEventListener('resize', PW.debounce(() => { if (!root.isConnected || !file || (o.zoom !== 'fit' && o.zoom !== 'width')) return; const w = scroller.clientWidth; if (Math.abs(w - lastW) > 20) { lastW = w; paintCanvas(); } }, 200));
      },
      async onLoad(files) {
        try {
          const f = await T.open(files[0]);
          file = f; n = f.info.count; cur = 0; rot = 0; shown = null; page = null;
          PW.clear(thumbs); PW.clear(nextEl);
          [['tiff-to-pdf', 'TIFF to PDF'], ['tiff-to-images', 'TIFF to images'], ['tiff-split', 'Split'], ['tiff-compress', 'Compress'], ['tiff-editor', 'Edit']].forEach(([id, label]) =>
            nextEl.appendChild(h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: () => { PW.handoff = [f.file]; location.hash = '#/t/' + id; } }, label)));
          await show(0);
          scroller.focus({ preventScroll: true });
        } catch (e) { PW.toast(e.message || String(e), 'error'); if (sh.ws) sh.ws.reset.click(); }
      },
      onReset() { gen++; file = null; n = 0; cur = 0; page = null; shown = null; paint(); },
    });
    const baseLoad = sh.load;
    sh.load = async (fs, smp) => {
      if (smp) { try { fs = [await T.sample()]; } catch (e) { PW.toast(e.message, 'error'); return; } }
      return baseLoad(fs, null);
    };
    return {
      load: (f, s) => sh.load(f, s), show, setZoom, turn, savePage,
      get count() { return n; }, get current() { return cur; }, get zoom() { return zoomNow(); }, get shown() { return shown; }, get rot() { return rot; },
    };
  }

  PW.define('tiff-viewer', {
    mountWait: 1500,
    mount(root) {
      const ready = PW.loadScript('tools/_tiff-ui.js').then(() => PW.tiffUi.ready()).then((T) => mountTool(root, T));
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    stepZoom, fitZoom,
  });
})(window.PW);
