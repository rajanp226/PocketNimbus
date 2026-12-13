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
