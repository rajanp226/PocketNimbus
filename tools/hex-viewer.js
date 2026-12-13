/* Hex Viewer: a file's raw bytes as hex and text, page by page, for files of any size (only the page on screen
 * is read). Jump to an offset, search for text or hex bytes through the whole file, and tap a byte to see it
 * read as numbers of different widths. 8 bytes a row on phones, 16 on wider screens. Uses tools/_file-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_file-kit.js', h = (...a) => PW.h(...a);

  function parseNeedle(s, mode) {
    if (mode === 'hex') { const c = s.replace(/0x/gi, '').replace(/[^0-9a-f]/gi, ''); if (!c.length || c.length % 2) return null; return new Uint8Array(c.match(/../g).map((x) => parseInt(x, 16))); }
    return s ? new TextEncoder().encode(s) : null;
  }
  function parseOffset(s) { s = String(s).trim().toLowerCase(); if (!s) return NaN; if (/^0x[0-9a-f]+$|^[0-9a-f]*[a-f][0-9a-f]*$/.test(s)) return parseInt(s.replace(/^0x/, ''), 16); return /^\d+$/.test(s) ? parseInt(s, 10) : NaN; }

  function mountTool(root) {
    const K = PW.fileKit;
    PW.addStyle('hex-viewer', `
      .hx-grid { font-family: var(--mono); font-size: 12.5px; line-height: 1.7; overflow-x: auto; white-space: pre; user-select: text; }
      .hx-row { display: flex; gap: 14px; }
      .hx-off { color: var(--muted); }
      .hx-b { cursor: pointer; padding: 0 1px; border-radius: 3px; }
      .hx-b:hover { background: var(--surface-2); }
      .hx-b.z { color: var(--faint); }
      .hx-b.sel { background: var(--sky-soft, #d5e7f5); color: var(--ink); }
      .hx-b.hit { background: var(--ochre-soft, #f6e2b8); }
      .hx-asc { color: var(--ink-2); }
      .hx-nav { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin-top: 10px; }
      @media (max-width: 640px) { .hx-grid { font-size: 11.5px; } .hx-row { gap: 8px; } }
    `);
    const st = Object.assign({ width: 'auto', mode: 'text', q: '', go: '' }, PW.store.get('opts:hex-viewer', {}));
    st.q = ''; st.go = '';
    let file = null, page = 0, bytes = new Uint8Array(0), sel = -1, hit = null, grid, nav, inspect, info;
    const cols = () => (st.width === 'auto' ? (root.clientWidth && root.clientWidth < 700 ? 8 : 16) : +st.width);
    const rows = () => (cols() === 8 ? 64 : 32);
    const per = () => cols() * rows();
    const pages = () => Math.max(1, Math.ceil((file ? file.size : 0) / per()));

    async function show(p) {
      if (!file) return;
      page = Math.max(0, Math.min(pages() - 1, p));
      bytes = new Uint8Array(await file.slice(page * per(), page * per() + per()).arrayBuffer());
      draw();
    }
    function draw() {
      if (!grid) return;
      PW.clear(grid);
      const c = cols(), base = page * per(), offW = Math.max(6, (file.size - 1).toString(16).length);
      const frag = document.createDocumentFragment();
      for (let r = 0; r * c < bytes.length; r++) {
        const hexs = h('span'), asc = h('span', { class: 'hx-asc' });
        for (let i = 0; i < c; i++) {
          const k = r * c + i, abs = base + k;
          if (k >= bytes.length) { hexs.append('   '); continue; }
          const b = bytes[k], cls = 'hx-b' + (b === 0 ? ' z' : '') + (abs === sel ? ' sel' : '') + (hit && abs >= hit[0] && abs < hit[0] + hit[1] ? ' hit' : '');
          hexs.append(h('span', { class: cls, 'data-o': abs }, b.toString(16).padStart(2, '0')), i === 7 && c === 16 ? '  ' : ' ');
          asc.append(h('span', { class: cls, 'data-o': abs }, b >= 32 && b < 127 ? String.fromCharCode(b) : '.'));
        }
        frag.appendChild(h('div', { class: 'hx-row' }, h('span', { class: 'hx-off' }, (base + r * c).toString(16).padStart(offW, '0')), hexs, asc));
      }
      grid.appendChild(frag);
      PW.clear(nav).append(K.btn('', 'chevrons-left-right', () => show(0)), K.btn('Back', 'chevron-left', () => show(page - 1)),
        h('span', { class: 'fk-muted' }, 'Page ' + (page + 1).toLocaleString() + ' of ' + pages().toLocaleString()), K.btn('Next', 'chevron-right', () => show(page + 1)), K.btn('End', 'skip-forward', () => show(pages() - 1)));
      nav.firstChild.title = 'First page'; nav.firstChild.setAttribute('aria-label', 'First page');
      drawInspect();
      info.textContent = K.exact(file.size) + ' · bytes ' + base.toLocaleString() + ' to ' + (base + bytes.length - 1).toLocaleString() + ' (0x' + base.toString(16) + ').';
    }
    function drawInspect() {
      PW.clear(inspect);
      if (sel < 0 || !file) { inspect.appendChild(h('p', { class: 'fk-muted' }, 'Tap a byte to see it read as numbers.')); return; }
      const k = sel - page * per();
      if (k < 0 || k >= bytes.length) return;
      const n = Math.min(8, bytes.length - k), buf = new Uint8Array(8); buf.set(bytes.subarray(k, k + n));
      const dv = new DataView(buf.buffer), rows_ = [['Offset', sel.toLocaleString() + ' (0x' + sel.toString(16) + ')'], ['Binary', bytes[k].toString(2).padStart(8, '0')], ['Unsigned 8-bit', dv.getUint8(0)], ['Signed 8-bit', dv.getInt8(0)]];
      if (n >= 2) rows_.push(['16-bit (little / big endian)', dv.getUint16(0, true) + ' / ' + dv.getUint16(0, false)]);
      if (n >= 4) rows_.push(['32-bit (little / big endian)', dv.getUint32(0, true) + ' / ' + dv.getUint32(0, false)], ['Float 32 (little)', +dv.getFloat32(0, true).toPrecision(7)]);
      if (n >= 8) rows_.push(['64-bit (little)', dv.getBigUint64 ? dv.getBigUint64(0, true).toString() : '']);
      inspect.appendChild(h('table', { class: 'fk-table' }, h('tbody', null, ...rows_.map(([a, b]) => h('tr', null, h('th', null, a), h('td', { class: 'mono' }, String(b)))))));
    }
    async function search(from) {
      const needle = parseNeedle(st.q, st.mode);
      if (!needle) { PW.toast(st.mode === 'hex' ? 'Type hex bytes, like 50 4B 03 04.' : 'Type something to find.', 'error'); return -1; }
      const CH = 1 << 20; let pos = from;
      while (pos < file.size) {
        const chunk = new Uint8Array(await file.slice(pos, pos + CH + needle.length - 1).arrayBuffer());
        outer: for (let i = 0; i + needle.length <= chunk.length; i++) {
          for (let j = 0; j < needle.length; j++) if (chunk[i + j] !== needle[j]) continue outer;
          const at = pos + i; hit = [at, needle.length]; sel = at; await show(Math.floor(at / per())); return at;
        }
        pos += CH;
      }
      PW.toast(from > 0 ? 'No more matches after this point.' : 'Not found in this file.', 'error');
      return -1;
    }
    const api = { st, search, show, get page() { return page; }, get bytes() { return bytes; }, get grid() { return grid; }, set sel(v) { sel = v; }, drawInspect, get inspect() { return inspect; }, load: (f, s) => sh.load(f, s) };
    const sh = K.frame(root, {
      multiple: false, title: 'Drop a file to see its bytes', icon: 'binary',
      hint: 'Any kind and any size: only the part on screen is read. Nothing is uploaded.',
      samples: (all) => [all[2]],
      onReady(s) {
        grid = h('div', { class: 'hx-grid', role: 'grid', 'aria-label': 'Bytes' }); nav = h('div', { class: 'hx-nav' }); inspect = h('div');
        grid.addEventListener('click', (e) => { const o = e.target && e.target.getAttribute && e.target.getAttribute('data-o'); if (o != null) { sel = +o; draw(); } });
        s.main.appendChild(K.card('Bytes', [], grid, nav));
        s.main.appendChild(K.card('Selected byte', [], inspect));
        s.panelBody.appendChild(PW.ui.panel([
          { type: 'seg', key: 'width', label: 'Bytes per row', options: [['auto', 'Auto'], ['8', '8'], ['16', '16']] },
          { type: 'section', label: 'Find' },
          { type: 'seg', key: 'mode', options: [['text', 'Text'], ['hex', 'Hex bytes']] },
          { type: 'text', key: 'q', placeholder: 'e.g. PNG or 89 50 4E 47' },
          { type: 'row', items: [{ type: 'button', label: 'Find', icon: 'search', onClick: () => search(0) }, { type: 'button', label: 'Find next', icon: 'chevron-right', onClick: () => search(hit ? hit[0] + 1 : 0) }] },
          { type: 'section', label: 'Go to offset' },
          { type: 'text', key: 'go', placeholder: 'e.g. 1024 or 0x400' },
          { type: 'button', label: 'Go', icon: 'arrow-right', onClick: () => { const o = parseOffset(st.go); if (isNaN(o) || o < 0 || o >= file.size) return PW.toast('Type an offset between 0 and ' + (file.size - 1) + '.', 'error'); sel = o; show(Math.floor(o / per())); } },
        ], st, (k) => { PW.store.set('opts:hex-viewer', { width: st.width, mode: st.mode }); if (k === 'width') show(Math.floor((page * per()) / per())); }));
        info = h('div', { class: 'fk-result' });
        s.footer.appendChild(K.exportBox('About', info, K.bigBtn('Copy this page as text', 'copy', () => K.copy(Array.from(grid.querySelectorAll('.hx-row')).map((r) => r.textContent.replace(/\s+$/, '')).join('\n')))));
      },
      async onLoad(fs) { file = fs[0]; sel = -1; hit = null; await show(0); },
      onReset() { file = null; },
    });
    return api;
  }

  PW.define('hex-viewer', {
    testFiles: ['photo.jpg'], mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => mountTool(root)); return { load: async (f, s) => (await ready).load(f, s), ready }; },
    parseNeedle, parseOffset,
    async selfTest(t) {
      await PW.loadScript(KIT);
      const out = [], root = h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready;
      api.st.width = '16';
      await api.load([t.files['photo.jpg']]);
      const first = api.grid.querySelector('.hx-row');
      out.push({ name: 'first row starts with the JPEG mark ff d8 ff', ok: !!first && /^000000\s*ff d8 ff/.test(first.textContent), info: first && first.textContent.slice(0, 40) });
      out.push({ name: 'one page holds 512 bytes', ok: api.bytes.length === 512 && api.grid.querySelectorAll('.hx-row').length === 32 });
      api.st.mode = 'text'; api.st.q = 'Exif';
      const at = await api.search(0);
      const got = new TextDecoder().decode(await t.files['photo.jpg'].slice(at, at + 4).arrayBuffer());
      out.push({ name: 'text search finds "Exif" and shows its page', ok: at > 0 && got === 'Exif' && api.page === Math.floor(at / 512), info: String(at) });
      const big = new Uint8Array(3 << 20); big.set([0xde, 0xad, 0xbe, 0xef], 2500000);
      await api.load([new File([big], 'big.bin')]);
      api.st.mode = 'hex'; api.st.q = 'DE AD BE EF';
      const at2 = await api.search(0);
      out.push({ name: 'hex search across a 3 MB file lands on the right page', ok: at2 === 2500000 && api.page === Math.floor(2500000 / 512), info: at2 + ' p' + api.page });
      api.sel = 2500000; api.drawInspect();
      out.push({ name: 'byte inspector reads 32-bit big endian 0xdeadbeef', ok: /3735928559/.test(api.inspect.textContent) });
      out.push({ name: 'offsets in decimal and hex', ok: parseOffset('1024') === 1024 && parseOffset('0x400') === 1024 && parseOffset('ff') === 255 });
      root.remove();
      return out;
    },
  });
})(window.PW);
