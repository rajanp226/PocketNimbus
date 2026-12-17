/* Shared code for the Office tools (Word, Excel and PowerPoint viewers and editors).
 * Small helpers for reading and writing the XML inside Office files, a toolbar, the side panel's
 * save area and a guard against leaving with unsaved changes. Everything runs in the browser. */
(function (PW) {
  'use strict';
  if (PW.officeKit) return;
  const h = (...a) => PW.h(...a);
  const K = {};

  K.esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // Characters that XML 1.0 does not allow are dropped when writing.
  K.xesc = (s) => K.esc(String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, ''));
  K.dec = (u) => new TextDecoder('utf-8').decode(u);
  K.enc = (s) => new TextEncoder().encode(s);

  /** Parse an XML part from an unzipped package; null if missing or broken. */
  K.xml = function (files, path) {
    const u = files[path];
    if (!u) return null;
    const doc = new DOMParser().parseFromString(typeof u === 'string' ? u : K.dec(u), 'application/xml');
    return doc.getElementsByTagName('parsererror').length ? null : doc;
  };
  K.ser = (node) => new XMLSerializer().serializeToString(node);
  /** Children that are elements, optionally with this local name. */
  K.kids = (el, name) => Array.from(el ? el.childNodes : []).filter((n) => n.nodeType === 1 && (!name || n.localName === name));
  K.kid = (el, name) => K.kids(el, name)[0] || null;
  /** First descendant with this local name. */
  K.find = (el, name) => { if (!el) return null; const l = el.getElementsByTagNameNS('*', name); return l.length ? l[0] : null; };
  K.findAll = (el, name) => (el ? Array.from(el.getElementsByTagNameNS('*', name)) : []);
  /** Attribute by local name, whatever its prefix. */
  K.attr = function (el, name) {
    if (!el) return null;
    if (el.hasAttribute(name)) return el.getAttribute(name);
    for (const a of Array.from(el.attributes)) if (a.localName === name) return a.value;
    return null;
  };

  /** Relationships of a part: { rId: { target (resolved path), type, external } } */
  K.rels = function (files, partPath) {
    const dir = partPath.replace(/[^/]*$/, ''), name = partPath.slice(dir.length);
    const doc = K.xml(files, dir + '_rels/' + name + '.rels'), out = {};
    if (!doc) return out;
    for (const r of Array.from(doc.getElementsByTagName('Relationship'))) {
      const t = r.getAttribute('Target') || '', ext = r.getAttribute('TargetMode') === 'External';
      out[r.getAttribute('Id')] = { target: ext ? t : K.resolve(dir, t), raw: t, type: (r.getAttribute('Type') || '').replace(/^.*\//, ''), external: ext };
    }
    return out;
  };
  K.resolve = function (dir, target) {
    if (target.startsWith('/')) return target.slice(1);
    const parts = (dir + target).split('/'), out = [];
    for (const p of parts) { if (p === '..') out.pop(); else if (p !== '.' && p !== '') out.push(p); }
    return out.join('/');
  };

  const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp', svg: 'image/svg+xml', tif: 'image/tiff', tiff: 'image/tiff' };
  K.mimeOf = (path) => MIME[(path.match(/\.([a-z0-9]+)$/i) || [])[1] ? path.match(/\.([a-z0-9]+)$/i)[1].toLowerCase() : ''] || '';
  /** Bytes to a data: URL (only for picture types a browser can show). */
  K.dataUrl = function (u, mime) {
    if (!u || !mime) return '';
    let s = '';
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return 'data:' + mime + ';base64,' + btoa(s);
  };
  /** data: URL to { bytes, mime, ext } */
  K.fromDataUrl = function (url) {
    const m = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(url || '');
    if (!m) return null;
    let bytes;
    if (m[2]) { const b = atob(m[3]); bytes = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) bytes[i] = b.charCodeAt(i); }
    else bytes = K.enc(decodeURIComponent(m[3]));
    const mime = m[1].toLowerCase(), ext = mime === 'image/jpeg' ? 'jpeg' : mime.replace(/^image\//, '').replace('svg+xml', 'svg');
    return { bytes, mime, ext };
  };
  /** Pixel size of a PNG, JPEG or GIF from its bytes, or null. */
  K.imageSize = function (b) {
    if (!b || b.length < 24) return null;
    if (b[0] === 0x89 && b[1] === 0x50) return { w: (b[16] << 24 | b[17] << 16 | b[18] << 8 | b[19]) >>> 0, h: (b[20] << 24 | b[21] << 16 | b[22] << 8 | b[23]) >>> 0 };
    if (b[0] === 0x47 && b[1] === 0x49) return { w: b[6] | b[7] << 8, h: b[8] | b[9] << 8 };
    if (b[0] === 0xff && b[1] === 0xd8) {
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1], len = b[i + 2] << 8 | b[i + 3];
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: b[i + 7] << 8 | b[i + 8], h: b[i + 5] << 8 | b[i + 6] };
        i += 2 + len;
      }
    }
    return null;
  };

  /** "rgb(1, 2, 3)" / "#abc" / "#aabbcc" -> "0102 03" style 6-digit hex (upper case), or '' */
  K.hex = function (c) {
    if (!c) return '';
    c = String(c).trim();
    let m = /^#([0-9a-f]{3})$/i.exec(c);
    if (m) return m[1].split('').map((x) => x + x).join('').toUpperCase();
    m = /^#([0-9a-f]{6})$/i.exec(c);
    if (m) return m[1].toUpperCase();
    m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(c);
    if (m) {
      if (m[4] != null && parseFloat(m[4]) === 0) return '';
      return [m[1], m[2], m[3]].map((x) => Math.min(255, +x).toString(16).padStart(2, '0')).join('').toUpperCase();
    }
    return '';
  };

  /** Make sure [Content_Types].xml lists these extensions and overrides. */
  K.contentTypes = function (files, defaults, overrides) {
    let s = files['[Content_Types].xml'] ? K.dec(files['[Content_Types].xml']) : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>';
    for (const [ext, type] of Object.entries(defaults || {})) {
      if (!new RegExp('Extension="' + ext + '"', 'i').test(s)) s = s.replace('</Types>', '<Default Extension="' + ext + '" ContentType="' + type + '"/></Types>');
    }
    for (const [part, type] of Object.entries(overrides || {})) {
      if (type === null) s = s.replace(new RegExp('<Override[^>]*PartName="/' + part.replace(/[.]/g, '\\.') + '"[^>]*/>', 'g'), '');
      else if (!s.includes('PartName="/' + part + '"')) s = s.replace('</Types>', '<Override PartName="/' + part + '" ContentType="' + type + '"/></Types>');
    }
    files['[Content_Types].xml'] = K.enc(s);
  };
  K.IMAGE_TYPES = { png: 'image/png', jpeg: 'image/jpeg', jpg: 'image/jpeg', gif: 'image/gif' };

  K.plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  K.base = (name) => String(name || 'document').replace(/\.[^.]+$/, '');

  /** A toolbar button that keeps the text selection where it is when pressed. */
  K.tb = function (icon, label, fn, extra) {
    const b = h('button', Object.assign({ type: 'button', class: 'ok-tb-btn', title: label, 'aria-label': label,
      onPointerdown: (e) => e.preventDefault(), onMousedown: (e) => e.preventDefault(), onClick: (e) => { e.preventDefault(); fn(e); } }, extra || {}),
    typeof icon === 'string' && /^[a-z0-9-]+$/.test(icon) && PW.ICONS[icon] ? PW.icon(icon, 17) : h('span', { class: 'ok-tb-txt' }, icon));
    return b;
  };
  K.sep = () => h('span', { class: 'ok-tb-sep', 'aria-hidden': 'true' });

  /** Leaving the page (or the tool) with unsaved edits asks first. */
  K.guard = function (isDirty) {
    const onBefore = (e) => { if (isDirty()) { e.preventDefault(); e.returnValue = ''; return ''; } };
    window.addEventListener('beforeunload', onBefore);
    return () => window.removeEventListener('beforeunload', onBefore);
  };

  /** A button that opens the same file in another tool (for example from a viewer to its editor). */
  K.openIn = function (toolId, label, getFile) {
    return h('button', { type: 'button', class: 'btn btn-block', onClick: () => { const f = getFile(); if (!f) return; PW.handoff = [f]; location.hash = '#/t/' + toolId; } }, PW.icon('pencil', 16), h('span', null, label));
  };

  /* ------------------------------------------------------------------ *
   * App window: the Word, Excel and PowerPoint editors open full screen,
   * in a desktop-style window with its own taskbar, like an installed app.
   * ------------------------------------------------------------------ */
  K.APPS = [['word-editor', 'Word Editor', 'file-pen-line'], ['excel-editor', 'Excel Editor', 'sheet'], ['powerpoint-editor', 'PowerPoint Editor', 'presentation']];
  const isAppHash = (hash) => K.APPS.some((a) => hash === '#/t/' + a[0]);
  K.fsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;
  /** iPhone Safari has no page full screen, so there the window just fills the page. */
  K.canFullscreen = () => { const d = document.documentElement; return !!(document.fullscreenEnabled || document.webkitFullscreenEnabled) && !!(d.requestFullscreen || d.webkitRequestFullscreen); };
  K.enterFullscreen = function () {
    const d = document.documentElement, f = d.requestFullscreen || d.webkitRequestFullscreen;
    if (K.fsElement()) return Promise.resolve(true);
    if (!f || !K.canFullscreen()) return Promise.resolve(false);
    try { const r = f.call(d, { navigationUI: 'hide' }); return r && r.then ? r.then(() => true, () => false) : Promise.resolve(true); } catch (e) { return Promise.resolve(false); }
  };
  K.exitFullscreen = function () {
    const f = document.exitFullscreen || document.webkitExitFullscreen;
    if (!K.fsElement() || !f) return;
    try { const r = f.call(document); if (r && r.catch) r.catch(() => {}); } catch (e) { /* already out */ }
  };

  let openWin = null;
  /** Wraps a tool's root in the app window. Returns { bind(api), close(), el } — the root itself stays the tool's root. */
  K.appWindow = function (root, o) {
    if (openWin) openWin.teardown(true);
    const app = K.APPS.find((a) => a[0] === o.id) || [o.id, o.name || 'Editor', 'file-text'];
    let api = null, state = 'max', closed = false, timer = 0, hintGone = false;
    const phone = () => !!(window.matchMedia && window.matchMedia('(max-width: 700px)').matches);
    const ctl = (icon, label, fn, cls) => h('button', { type: 'button', class: 'ow-ctl' + (cls ? ' ' + cls : ''), title: label, 'aria-label': label, onClick: (e) => { e.stopPropagation(); fn(); } }, PW.icon(icon, 16));
    const docName = h('span', { class: 'ow-doc' }, 'Start');
    const maxBtn = ctl('copy', 'Restore down', toggleMax, 'ow-max');
    const bar = h('div', { class: 'ow-title', onDblclick: (e) => { if (!e.target.closest('button')) toggleMax(); } },
      h('span', { class: 'ow-title-icon' }, PW.icon(app[2], 16)),
      h('span', { class: 'ow-names' }, docName, h('span', { class: 'ow-app' }, app[1])),
      h('span', { class: 'ow-ctls' }, ctl('minus', 'Minimize', minimize, 'ow-min'), maxBtn, ctl('x', 'Close', close, 'ow-close')));
    const body = h('div', { class: 'ow-body' });
    const win = h('div', { class: 'ow-win is-max', role: 'region', 'aria-label': app[1] }, bar, body);
    const tint = root.closest && root.closest('.tool-page');
    if (tint) (tint.className.match(/tint-\S+/) || []).forEach((c) => body.classList.add(c));

    // the desktop behind the window, with icons for the three editors
    const deskIcons = h('div', { class: 'ow-icons' },
      K.APPS.map((a) => h('button', { type: 'button', class: 'ow-icon', 'data-app': a[0], onClick: () => (a[0] === app[0] ? restore() : openApp(a[0])) }, h('span', { class: 'ow-icon-img' }, PW.icon(a[2], 26)), h('span', null, a[1]))),
      h('button', { type: 'button', class: 'ow-icon', 'data-app': 'home', onClick: close }, h('span', { class: 'ow-icon-img' }, PW.icon('layout-grid', 26)), h('span', null, 'All tools')));

    // taskbar: menu button, the three editors, then status, full screen and the clock
    const menu = h('div', { class: 'ow-menu', hidden: true, role: 'menu' },
      h('div', { class: 'ow-menu-head' }, h('img', { src: 'assets/img/favicon.svg', alt: '', width: 22, height: 22 }), h('b', null, 'PocketNimbus')),
      K.APPS.map((a) => h('button', { type: 'button', role: 'menuitem', class: a[0] === app[0] ? 'on' : '', onClick: () => { hideMenu(); a[0] === app[0] ? restore() : openApp(a[0]); } }, PW.icon(a[2], 17), h('span', null, a[1]))),
      h('hr'),
      h('button', { type: 'button', role: 'menuitem', class: 'ow-menu-fs', onClick: () => { hideMenu(); toggleFs(); } }, PW.icon('maximize-2', 17), h('span', null, 'Full screen')),
      h('button', { type: 'button', role: 'menuitem', onClick: () => { hideMenu(); close(); } }, PW.icon('log-out', 17), h('span', null, 'Back to all tools')));
    const startBtn = h('button', { type: 'button', class: 'ow-start', title: 'PocketNimbus menu', 'aria-label': 'PocketNimbus menu', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onClick: (e) => { e.stopPropagation(); menu.hidden ? showMenu() : hideMenu(); } },
      h('img', { src: 'assets/img/favicon.svg', alt: '', width: 22, height: 22 }));
    const tasks = h('div', { class: 'ow-tasks' }, K.APPS.map((a) => h('button', { type: 'button', class: 'ow-task' + (a[0] === app[0] ? ' on' : ''), 'data-app': a[0], title: a[1], 'aria-label': a[1],
      onClick: () => { if (a[0] !== app[0]) openApp(a[0]); else if (state === 'min') restore(); else minimize(); } }, PW.icon(a[2], 19), a[0] === app[0] ? h('span', { class: 'ow-task-name' }, a[1]) : null)));
    const net = h('span', { class: 'ow-net' }), clock = h('span', { class: 'ow-clock' });
    const fsBtn = h('button', { type: 'button', class: 'ow-tray-btn ow-fs', onClick: toggleFs });
    const taskbar = h('div', { class: 'ow-taskbar' }, startBtn, tasks, h('div', { class: 'ow-tray' }, net, fsBtn, clock));
    const hint = h('div', { class: 'ow-hint', hidden: true }, h('span', null, 'Go full screen to hide the browser.'),
      h('button', { type: 'button', class: 'btn btn-sm btn-primary', onClick: () => toggleFs() }, PW.icon('maximize-2', 15), h('span', null, 'Full screen')),
      h('button', { type: 'button', class: 'ow-ctl', 'aria-label': 'Hide this tip', title: 'Hide this tip', onClick: () => { hintGone = true; hint.hidden = true; } }, PW.icon('x', 15)));
    const area = h('div', { class: 'ow-area' }, deskIcons, win);
    const desk = h('div', { class: 'ow-desk' }, area, hint, menu, taskbar);

    body.appendChild(root);
    document.body.appendChild(desk);
    document.documentElement.classList.add('ow-open');

    function paint() {
      if (closed) return;
      const name = (api && api.fileName && api.fileName()) || 'Start';
      if (docName.textContent !== name) { docName.textContent = name; document.title = name + ' · ' + app[1] + ' · PocketNimbus'; }
      const dirty = !!(api && api.isDirty && api.isDirty());
      docName.classList.toggle('dirty', dirty);
      const t = new Date();
      clock.textContent = t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      clock.title = t.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
      const off = navigator.onLine === false, st = PW.offline;
      const ready = st && st.total && st.have >= st.total;
      const txt = off ? 'Offline' : ready ? 'Ready offline' : 'Online';
      if (net.dataset.s !== txt) { net.dataset.s = txt; PW.clear(net).append(PW.icon(off ? 'wifi-off' : ready ? 'cloud-check' : 'wifi', 16), h('span', null, txt)); net.title = off ? 'No connection. The editors keep working.' : ready ? 'Everything is stored on this device.' : 'Connected'; }
      const fs = !!K.fsElement(), can = K.canFullscreen();
      fsBtn.hidden = !can;
      menu.querySelector('.ow-menu-fs').hidden = !can;
      if (fsBtn.dataset.fs !== String(fs)) {
        fsBtn.dataset.fs = String(fs);
        const lab = fs ? 'Exit full screen' : 'Full screen';
        PW.clear(fsBtn).append(PW.icon(fs ? 'minimize-2' : 'maximize-2', 16)); fsBtn.title = lab; fsBtn.setAttribute('aria-label', lab);
        const mi = menu.querySelector('.ow-menu-fs'); PW.clear(mi).append(PW.icon(fs ? 'minimize-2' : 'maximize-2', 17), h('span', null, lab));
      }
      hint.hidden = hintGone || fs || !can;
      desk.classList.toggle('is-fs', fs);
      if (phone() && state === 'normal') setState('max');
    }
    function setState(s) {
      state = s;
      win.classList.toggle('is-max', s === 'max');
      win.classList.toggle('is-min', s === 'min');
      desk.classList.toggle('show-desk', s === 'min');
      desk.classList.toggle('win-max', s === 'max');
      const t = tasks.querySelector('.on'); if (t) t.classList.toggle('min', s === 'min');
      if (s !== 'min') { PW.clear(maxBtn).append(PW.icon(s === 'max' ? 'copy' : 'square', 15)); const lab = s === 'max' ? 'Restore down' : 'Maximize'; maxBtn.title = lab; maxBtn.setAttribute('aria-label', lab); }
    }
    function minimize() { setState('min'); }
    function restore() { setState(phone() || win.dataset.was !== 'normal' ? 'max' : 'normal'); }
    function toggleMax() { if (phone()) return; setState(state === 'max' ? 'normal' : 'max'); win.dataset.was = state; }
    function toggleFs() {
      if (K.fsElement()) { K.exitFullscreen(); return; }
      K.enterFullscreen().then((ok) => { if (!ok) PW.toast('This browser kept its own bars. Use its full screen option instead.', 'info'); paint(); });
    }
    function showMenu() { menu.hidden = false; startBtn.setAttribute('aria-expanded', 'true'); const f = menu.querySelector('button'); if (f) f.focus(); }
    function hideMenu() { menu.hidden = true; startBtn.setAttribute('aria-expanded', 'false'); }
    function ask(msg, yes) {
      return new Promise((res) => {
        const done = (v) => { d.remove(); res(v); };
        const d = h('div', { class: 'ow-dlg' }, h('div', { class: 'ow-dlg-box', role: 'alertdialog', 'aria-modal': 'true' },
          h('p', null, msg),
          h('div', { class: 'ow-dlg-row' }, h('button', { type: 'button', class: 'btn', onClick: () => done(false) }, 'Keep editing'), h('button', { type: 'button', class: 'btn btn-primary', onClick: () => done(true) }, yes))));
        desk.appendChild(d); d.querySelector('button').focus();
      });
    }
    async function leaveOk() {
      if (!(api && api.isDirty && api.isDirty())) return true;
      if (state === 'min') restore();
      return ask('You have unsaved changes in ' + docName.textContent + '. Leave without saving?', 'Leave without saving');
    }
    async function openApp(id) { if (!(await leaveOk())) return; teardown(true); location.hash = '#/t/' + id; }
    async function close() { if (!(await leaveOk())) return; teardown(false); location.hash = '#/'; }
    function teardown(keepFs) {
      if (closed) return; closed = true;
      clearInterval(timer);
      window.removeEventListener('hashchange', onHash); document.removeEventListener('fullscreenchange', paint); document.removeEventListener('webkitfullscreenchange', paint);
      document.removeEventListener('pointerdown', onDocDown, true); document.removeEventListener('keydown', onKey);
      window.removeEventListener('online', paint); window.removeEventListener('offline', paint); document.removeEventListener('pw-offline', paint);
      desk.remove(); document.documentElement.classList.remove('ow-open');
      if (!keepFs) K.exitFullscreen();
      if (openWin === handle) openWin = null;
    }
    function onHash() { if (location.hash !== '#/t/' + app[0]) teardown(isAppHash(location.hash)); }
    function onDocDown(e) { if (!menu.hidden && !menu.contains(e.target) && !startBtn.contains(e.target)) hideMenu(); }
    function onKey(e) { if (e.key === 'Escape' && !menu.hidden) { hideMenu(); startBtn.focus(); } }

    // drag the window by its title bar when it isn't maximized
    bar.addEventListener('pointerdown', (e) => {
      if (state !== 'normal' || e.button !== 0 || e.target.closest('button')) return;
      const r = win.getBoundingClientRect(), a = area.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      const move = (ev) => {
        win.style.left = Math.max(0, Math.min(a.width - 120, ev.clientX - a.left - dx)) + 'px';
        win.style.top = Math.max(0, Math.min(a.height - 40, ev.clientY - a.top - dy)) + 'px';
      };
      const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); win.classList.remove('dragging'); };
      win.classList.add('dragging');
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    });

    window.addEventListener('hashchange', onHash);
    document.addEventListener('fullscreenchange', paint); document.addEventListener('webkitfullscreenchange', paint);
    document.addEventListener('pointerdown', onDocDown, true); document.addEventListener('keydown', onKey);
    window.addEventListener('online', paint); window.addEventListener('offline', paint); document.addEventListener('pw-offline', paint);
    timer = setInterval(paint, 1000);
    setState('max'); paint();
    // the tap that opened the editor usually switched to full screen already; if not, try once more
    if (K.canFullscreen() && !K.fsElement() && o.autoFullscreen !== false) K.enterFullscreen().then(paint);

    const handle = { el: desk, win, body, bind(a) { api = a; paint(); }, close, minimize, restore, toggleMax, toggleFs, teardown, get state() { return state; }, get closed() { return closed; }, ask };
    openWin = handle;
    return handle;
  };
  PW.addStyle('office-window', `
html.ow-open,html.ow-open body{overflow:hidden !important}
.ow-desk{position:fixed;inset:0;z-index:85;display:flex;flex-direction:column;height:100vh;height:100dvh;background:radial-gradient(120% 90% at 15% 10%,var(--sky-soft,#e4effa) 0%,transparent 55%),radial-gradient(90% 80% at 90% 90%,var(--persimmon-soft,#fbe5dc) 0%,transparent 60%),var(--paper,#f6f3ee);color:var(--ink);font-family:var(--font)}
html.ow-open .switcher{z-index:95}
.ow-area{position:relative;flex:1;min-height:0}
.ow-icons{position:absolute;left:14px;top:14px;display:grid;grid-template-columns:repeat(auto-fill,92px);grid-auto-rows:min-content;gap:8px;width:min(420px,calc(100% - 28px))}
.ow-icon{display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 4px;border:0;border-radius:12px;background:transparent;color:var(--ink);font:600 12px/1.25 var(--font);text-align:center;cursor:pointer}
.ow-icon:hover,.ow-icon:focus-visible{background:rgba(255,255,255,.55);background:color-mix(in srgb,var(--surface) 70%,transparent)}
.ow-icon-img{display:grid;place-items:center;width:52px;height:52px;border-radius:14px;background:var(--surface);color:var(--sky-ink,#1d5d9b);box-shadow:var(--sh-1)}
.ow-win{position:absolute;left:5%;top:4%;width:90%;height:90%;min-width:min(340px,100%);min-height:240px;max-width:100%;max-height:100%;display:flex;flex-direction:column;background:var(--paper);border-radius:12px;box-shadow:0 18px 50px rgba(30,25,20,.22),0 0 0 1px var(--line);overflow:hidden;resize:both;transition:opacity .16s,transform .16s}
.ow-win.is-max{left:0 !important;top:0 !important;width:100% !important;height:100% !important;border-radius:0;box-shadow:none;resize:none}
.ow-win.is-min{opacity:0;transform:translateY(30px) scale(.96);pointer-events:none;visibility:hidden}
.ow-win.dragging{transition:none;user-select:none;-webkit-user-select:none}
.ow-desk.win-max .ow-icons{visibility:hidden}
.ow-title{flex:none;display:flex;align-items:center;gap:8px;height:40px;padding:0 0 0 12px;background:var(--surface);border-bottom:1px solid var(--line);user-select:none;-webkit-user-select:none;cursor:default;touch-action:none}
.ow-title-icon{display:grid;place-items:center;color:var(--sky-ink,#1d5d9b)}
.ow-names{flex:1;min-width:0;display:flex;align-items:baseline;gap:8px;white-space:nowrap;overflow:hidden}
.ow-doc{font:600 13.5px var(--font);overflow:hidden;text-overflow:ellipsis}
.ow-doc.dirty::after{content:' •';color:var(--persimmon-ink,#b4471f)}
.ow-app{font:500 12.5px var(--font);color:var(--muted)}
.ow-ctls{display:flex;height:100%}
.ow-ctl{display:grid;place-items:center;width:46px;height:100%;border:0;background:transparent;color:var(--ink-2);cursor:pointer}
.ow-ctl:hover,.ow-ctl:focus-visible{background:var(--paper-2)}
.ow-ctl.ow-close:hover,.ow-ctl.ow-close:focus-visible{background:#c42b1c;color:#fff}
.ow-body{flex:1;min-height:0;overflow:auto;padding:14px clamp(10px,2vw,22px) 18px;-webkit-overflow-scrolling:touch}
.ow-body .tool-root{min-height:0}
.ow-body .ok-toolbar{top:0}
.ow-taskbar{flex:none;display:flex;align-items:center;gap:6px;height:52px;padding:0 8px env(safe-area-inset-bottom,0px);box-sizing:content-box;background:var(--surface);background:color-mix(in srgb,var(--surface) 88%,transparent);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-top:1px solid var(--line)}
.ow-start{display:grid;place-items:center;width:44px;height:40px;border:0;border-radius:10px;background:transparent;cursor:pointer}
.ow-start:hover,.ow-start[aria-expanded=true]{background:var(--paper-2)}
.ow-tasks{flex:1;min-width:0;display:flex;align-items:center;gap:4px;overflow-x:auto;scrollbar-width:none}
.ow-task{position:relative;flex:none;display:flex;align-items:center;gap:7px;height:40px;padding:0 11px;border:0;border-radius:10px;background:transparent;color:var(--ink-2);font:600 12.5px var(--font);cursor:pointer}
.ow-task:hover{background:var(--paper-2)}
.ow-task.on{background:var(--paper-2);color:var(--ink)}
.ow-task.on::after{content:'';position:absolute;left:30%;right:30%;bottom:3px;height:3px;border-radius:2px;background:var(--sky,#3d8bd9)}
.ow-task.on.min{background:transparent}
.ow-task.on.min::after{left:42%;right:42%;background:var(--muted)}
.ow-tray{display:flex;align-items:center;gap:4px;font:500 12px var(--font);color:var(--ink-2)}
.ow-net{display:flex;align-items:center;gap:5px;padding:0 6px}
.ow-tray-btn{display:grid;place-items:center;width:36px;height:36px;border:0;border-radius:9px;background:transparent;color:var(--ink-2);cursor:pointer}
.ow-tray-btn:hover{background:var(--paper-2)}
.ow-clock{padding:0 6px;font-variant-numeric:tabular-nums;white-space:nowrap}
.ow-menu{position:absolute;left:8px;bottom:calc(60px + env(safe-area-inset-bottom,0px));z-index:3;width:250px;padding:8px;background:var(--surface);border-radius:14px;box-shadow:var(--sh-3),0 0 0 1px var(--line)}
.ow-menu-head{display:flex;align-items:center;gap:9px;padding:6px 8px 10px;font-size:14px}
.ow-menu button{display:flex;align-items:center;gap:10px;width:100%;padding:9px 10px;border:0;border-radius:9px;background:transparent;color:var(--ink);font:500 13.5px var(--font);text-align:left;cursor:pointer}
.ow-menu button:hover,.ow-menu button:focus-visible,.ow-menu button.on{background:var(--paper-2)}
.ow-menu hr{border:0;border-top:1px solid var(--line);margin:6px 4px}
.ow-hint{position:absolute;left:50%;bottom:calc(64px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2;display:flex;align-items:center;gap:8px;padding:6px 6px 6px 14px;background:var(--surface);border-radius:12px;box-shadow:var(--sh-2),0 0 0 1px var(--line);font-size:13px;white-space:nowrap}
.ow-hint .ow-ctl{width:30px;height:30px;border-radius:8px}
.ow-dlg{position:absolute;inset:0;z-index:5;display:grid;place-items:center;background:rgba(31,28,24,.3)}
.ow-dlg-box{width:min(400px,90vw);padding:18px;background:var(--surface);border-radius:16px;box-shadow:var(--sh-3)}
.ow-dlg-box p{margin:0 0 14px;font-size:14.5px;line-height:1.45}
.ow-dlg-row{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}
@media (max-width:700px){.ow-max{display:none}.ow-task-name,.ow-net span,.ow-app{display:none}.ow-body{padding:8px 6px 12px}.ow-title{height:42px}.ow-ctl{width:44px}.ow-hint{white-space:normal;width:calc(100% - 24px)}}
@media (prefers-reduced-motion:reduce){.ow-win{transition:none}}
`);

  PW.addStyle('office-kit', `
.ok-wrap{display:flex;flex-direction:column;gap:10px;min-width:0}
.ok-toolbar{position:sticky;top:64px;z-index:5;display:flex;flex-wrap:wrap;align-items:center;gap:2px;padding:6px;background:var(--surface);border:1px solid var(--line);border-radius:var(--r);box-shadow:var(--sh-1)}
.ok-tb-btn{display:inline-flex;align-items:center;justify-content:center;min-width:34px;height:34px;padding:0 7px;border:0;border-radius:9px;background:transparent;color:var(--ink-2);cursor:pointer;font:600 13px var(--font)}
.ok-tb-btn:hover{background:var(--paper-2)}
.ok-tb-btn.on{background:var(--sky-soft);color:var(--sky-ink)}
.ok-tb-btn:disabled{opacity:.4;cursor:default}
.ok-tb-txt{font-weight:700;font-size:14px}
.ok-tb-sep{width:1px;height:22px;background:var(--line);margin:0 4px}
.ok-tb select,.ok-toolbar select{height:34px;border:1px solid var(--line);border-radius:9px;background:var(--surface);color:var(--ink);font:500 13px var(--font);padding:0 6px;max-width:150px}
.ok-color{position:relative;display:inline-flex;align-items:center;justify-content:center;min-width:34px;height:34px;border-radius:9px;cursor:pointer;color:var(--ink-2)}
.ok-color:hover{background:var(--paper-2)}
.ok-color input{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer;border:0;padding:0}
.ok-color i{position:absolute;left:8px;right:8px;bottom:5px;height:3px;border-radius:2px;background:currentColor}
.ok-facts{font-size:13.5px;color:var(--ink-2);line-height:1.5}
.ok-note{font-size:12.5px;color:var(--muted);line-height:1.5}
.ok-saves{display:flex;flex-direction:column;gap:8px}
.ok-row{display:flex;gap:8px;flex-wrap:wrap}
.ok-row .btn{flex:1}
.ok-start{display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin:14px 0 0}
@media (max-width:860px){.ok-toolbar{top:56px}}
`);

  PW.officeKit = K;
})(window.PW);
