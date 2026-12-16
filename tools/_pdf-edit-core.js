/* PDF Editor core: everything that turns an edit list into a new PDF, with no screen code.
 * Used by tools/pdf-editor.js in the browser, and by the Node tests (module.exports).
 *
 * Coordinates: every object is placed in "visual points" of its page: the page as it is shown
 * (crop box, its own /Rotate applied), origin at the top-left, y going down, 1 unit = 1 point.
 * The user's extra page turns are applied after drawing, so objects turn with their page.
 *
 * model = {
 *   pages: [{ key, src: index in the source PDF or null for a blank page, rot: extra turn 0/90/180/270, w, h (blank only),
 *             crop: { x, y, w, h } the part of the page to keep, in visual points (optional) }],
 *   objs: [{ id, page: key, type, ... }],              see draw* below for each type
 *   fields: { name: value },                            fills for fields already in the PDF
 *   fieldEdits: { name: { rename, required, readOnly, remove } },
 *   delAnnots: ['12 0 R', ...],                         existing links or comments to remove
 *   annotEdits: { '12 0 R': { contents } },             existing comments with new text
 *   delImages: { pageKey: ['Im1', ...] },               pictures to remove (resource names)
 *   attachments: [{ asset, name, mime }],
 *   info: { title, author },
 * }
 * assets = { id: { bytes: Uint8Array, mime } }
 */
(function (root) {
  'use strict';

  const E = {};

  /* ---------------------------------------------------------------- *
   * Geometry
   * ---------------------------------------------------------------- */
  const norm = (a) => ((Math.round((a || 0) / 90) * 90) % 360 + 360) % 360;
  E.norm = norm;
  /** Frame of a pdf-lib page as shown: crop box + own rotation. */
  E.frame = (page) => {
    const b = page.getCropBox ? page.getCropBox() : page.getMediaBox();
    const rot = norm(page.getRotation().angle);
    const side = rot % 180 !== 0;
    return { x: b.x, y: b.y, w: b.width, h: b.height, rot, vw: side ? b.height : b.width, vh: side ? b.width : b.height };
  };
  /** Matrix [a b c d e f] from visual coordinates (origin bottom-left, y up) to page space. */
  E.matrix = (f) => {
    switch (f.rot) {
      case 90: return [0, 1, -1, 0, f.x + f.w, f.y];
      case 180: return [-1, 0, 0, -1, f.x + f.w, f.y + f.h];
      case 270: return [0, -1, 1, 0, f.x, f.y + f.h];
      default: return [1, 0, 0, 1, f.x, f.y];
    }
  };
  E.apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  E.invert = (m) => {
    const det = m[0] * m[3] - m[1] * m[2];
    return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det];
  };
  E.mul = (a, b) => [ // a then b (row vectors): p * a * b
    a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3],
    a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
    a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5],
  ];
  /** Top-left visual (x, y down) -> page space point. */
  const tl = (f, m, x, y) => E.apply(m, x, f.vh - y);
  /** Page-space rectangle [x1 y1 x2 y2] holding a top-left visual box. */
  E.pageRect = (f, x, y, w, h) => {
    const m = E.matrix(f), pts = [tl(f, m, x, y), tl(f, m, x + w, y), tl(f, m, x, y + h), tl(f, m, x + w, y + h)];
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  };
  /** Page-space point -> top-left visual. */
  E.toVisual = (f, px, py) => { const v = E.apply(E.invert(E.matrix(f)), px, py); return [v[0], f.vh - v[1]]; };

  const hexRgb = (hex) => {
    let s = String(hex || '#000000').replace('#', '');
    if (s.length === 3) s = s.split('').map((c) => c + c).join('');
    const n = parseInt(s.slice(0, 6), 16) || 0;
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  };
  E.hexRgb = hexRgb;
  const num = (v) => { const r = Math.round(v * 1000) / 1000; return Object.is(r, -0) ? '0' : String(r); };

  /* ---------------------------------------------------------------- *
   * Fonts: the 14 standard PDF fonts (Latin text). Other letters become '?'.
   * ---------------------------------------------------------------- */
  E.FAMILIES = { helv: ['Helvetica', 'HelveticaBold', 'HelveticaOblique', 'HelveticaBoldOblique'], times: ['TimesRoman', 'TimesRomanBold', 'TimesRomanItalic', 'TimesRomanBoldItalic'], cour: ['Courier', 'CourierBold', 'CourierOblique', 'CourierBoldOblique'] };
  /** Where the first baseline sits below the top of a text box, as a share of the font size (matches CSS line-height 1.2). */
  E.BASELINE = { helv: 0.9465, times: 0.9375, cour: 0.8665 };
  E.LINE = 1.2;
  E.fontName = (o) => (E.FAMILIES[o.font] || E.FAMILIES.helv)[(o.bold ? 1 : 0) + (o.italic ? 2 : 0)];
  E.safe = (font, text) => {
    let out = '';
    for (const ch of String(text)) {
      if (ch === '\t') { out += '    '; continue; }
      try { font.encodeText(ch); out += ch; } catch (e) { out += '?'; }
    }
    return out;
  };
  /** Letters the standard fonts cannot show. */
  E.unsupported = (text) => { const bad = new Set(); for (const ch of String(text)) { const c = ch.codePointAt(0); if (c > 255 && !'€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ'.includes(ch)) bad.add(ch); } return Array.from(bad); };
  /** Split text into lines that fit width (0 = only break at new lines). */
  E.wrap = (font, size, text, width) => {
    const out = [];
    for (const para of String(text).split('\n')) {
      if (!width || width <= 0) { out.push(para); continue; }
      const words = para.split(/(\s+)/);
      let line = '';
      for (const w of words) {
        const test = line + w;
        if (!line || font.widthOfTextAtSize(test.replace(/\s+$/, ''), size) <= width + 0.01) line = test;
        else { out.push(line.replace(/\s+$/, '')); line = /^\s+$/.test(w) ? '' : w; }
        // a single word wider than the box is split by letters
        while (font.widthOfTextAtSize(line.replace(/\s+$/, ''), size) > width + 0.01 && line.length > 1) {
          let i = line.length - 1; while (i > 1 && font.widthOfTextAtSize(line.slice(0, i), size) > width) i--;
          out.push(line.slice(0, i)); line = line.slice(i);
        }
      }
      out.push(line.replace(/\s+$/, ''));
    }
    return out;
  };

  /* ---------------------------------------------------------------- *
   * Content stream reading: where each picture is drawn on a page
   * ---------------------------------------------------------------- */
  /** Tokenize a decoded content stream (latin1 string). Yields { op } or { v } tokens. */
  function* tokens(s) {
    const n = s.length; let i = 0;
    const ws = (c) => c === 32 || c === 10 || c === 13 || c === 9 || c === 12 || c === 0;
    const delim = (c) => ws(c) || c === 40 || c === 41 || c === 60 || c === 62 || c === 91 || c === 93 || c === 123 || c === 125 || c === 47 || c === 37;
    while (i < n) {
      const c = s.charCodeAt(i);
      if (ws(c)) { i++; continue; }
      if (c === 37) { while (i < n && s[i] !== '\n' && s[i] !== '\r') i++; continue; } // comment
      if (c === 40) { // literal string
        let depth = 1; i++;
        while (i < n && depth) { const ch = s[i]; if (ch === '\\') i += 2; else { if (ch === '(') depth++; else if (ch === ')') depth--; i++; } }
        yield { v: 'str' }; continue;
      }
      if (c === 60 && s[i + 1] === '<') { i += 2; yield { v: '<<' }; continue; }
      if (c === 62 && s[i + 1] === '>') { i += 2; yield { v: '>>' }; continue; }
      if (c === 60) { const j = s.indexOf('>', i); i = j < 0 ? n : j + 1; yield { v: 'hex' }; continue; }
      if (c === 91 || c === 93 || c === 123 || c === 125) { i++; yield { v: s[i - 1] }; continue; }
      if (c === 47) { let j = i + 1; while (j < n && !delim(s.charCodeAt(j))) j++; yield { v: s.slice(i, j), name: true }; i = j; continue; }
      let j = i; while (j < n && !delim(s.charCodeAt(j))) j++;
      if (j === i) { i++; continue; }
      const word = s.slice(i, j); i = j;
      if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) { yield { v: parseFloat(word), num: true }; continue; }
      if (word === 'true' || word === 'false' || word === 'null') { yield { v: word }; continue; }
      if (word === 'ID') { // inline image data: skip to EI
        let k = i + 1;
        while (k < n) { const e = s.indexOf('EI', k); if (e < 0) { k = n; break; } if ((e === 0 || ws(s.charCodeAt(e - 1))) && (e + 2 >= n || ws(s.charCodeAt(e + 2)))) { k = e + 2; break; } k = e + 2; }
        i = k; yield { op: 'EI' }; continue;
      }
      yield { op: word };
    }
  }
  E.tokens = tokens;
  /** [{ name, m (CTM at the Do) }] for every XObject drawn at the top level of the stream. */
  E.findDraws = (content) => {
    const out = []; let ctm = [1, 0, 0, 1, 0, 0]; const stack = []; let args = [];
    for (const t of tokens(content)) {
      if (t.op == null) { args.push(t); continue; }
      if (t.op === 'q') stack.push(ctm);
      else if (t.op === 'Q') { if (stack.length) ctm = stack.pop(); }
      else if (t.op === 'cm' && args.length >= 6) { const a = args.slice(-6).map((x) => (typeof x.v === 'number' ? x.v : 0)); ctm = E.mul(a, ctm); }
      else if (t.op === 'Do' && args.length) { const a = args[args.length - 1]; if (a.name) out.push({ name: a.v.slice(1), m: ctm.slice() }); }
      args = [];
    }
    return out;
  };

  /** Pictures on a pdf-lib page: [{ name, x, y, w, h (top-left visual box) }]. */
  E.pageImages = (L, page) => {
    const ctx = page.doc.context, node = page.node;
    let res = node.Resources ? node.Resources() : null;
    if (!res) return [];
    const xo = res.lookup(L.PDFName.of('XObject'));
    if (!xo || !(xo instanceof L.PDFDict)) return [];
    const kinds = {};
    for (const [k, ref] of xo.entries()) {
      const obj = ctx.lookup(ref);
      const st = obj && obj.dict ? obj.dict.lookup(L.PDFName.of('Subtype')) : null;
      kinds[k.decodeText ? k.decodeText() : String(k).slice(1)] = st ? String(st).slice(1) : '';
    }
    const content = E.pageContent(L, page);
    const f = E.frame(page), out = [];
    for (const d of E.findDraws(content)) {
      if (kinds[d.name] !== 'Image') continue;
      const pts = [[0, 0], [1, 0], [0, 1], [1, 1]].map((p) => E.toVisual(f, ...E.apply(d.m, p[0], p[1])));
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const x = Math.min(...xs), y = Math.min(...ys);
      out.push({ name: d.name, x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y });
    }
    return out;
  };
  /** The decoded content of a page as one latin1 string. */
  E.pageContent = (L, page) => {
    const ctx = page.doc.context;
    const c = page.node.Contents ? page.node.Contents() : null;
    if (!c) return '';
    const streams = c instanceof L.PDFArray ? c.asArray().map((r) => ctx.lookup(r)) : [c];
    let s = '';
    for (const st of streams) {
      if (!st) continue;
      let bytes;
      try { bytes = st instanceof L.PDFRawStream ? L.decodePDFRawStream(st).decode() : st.getContents ? st.getContents() : new Uint8Array(0); }
      catch (e) { bytes = new Uint8Array(0); }
      for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
      s += '\n';
    }
    return s;
  };
  /** Remove pictures from one page only: its XObject entries point to an empty drawing. */
  E.removeImages = (L, page, names) => {
    if (!names || !names.length) return 0;
    const ctx = page.doc.context, node = page.node;
    const res = node.Resources();
    if (!res) return 0;
    const newRes = res.clone(ctx);
    const xo = newRes.lookup(L.PDFName.of('XObject'));
    if (!xo) return 0;
    const newXo = xo.clone(ctx);
    const empty = ctx.register(ctx.stream('', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 1, 1] }));
    let n = 0;
    for (const nm of names) { const k = L.PDFName.of(nm); if (newXo.has(k)) { newXo.set(k, empty); n++; } }
    newRes.set(L.PDFName.of('XObject'), newXo);
    node.set(L.PDFName.of('Resources'), newRes);
    return n;
  };

  /* ---------------------------------------------------------------- *
   * Reading what the PDF already has
   * ---------------------------------------------------------------- */
  const refStr = (r) => (r && r.objectNumber != null ? r.objectNumber + ' ' + r.generationNumber + ' R' : null);
  E.refStr = refStr;
  const str = (o) => { if (!o) return ''; try { return o.decodeText ? o.decodeText() : String(o); } catch (e) { return ''; } };

  /** Links and comments on each page: [{ page, ref, kind: 'link'|'comment', x,y,w,h, url|dest|text, author }] */
  E.readAnnots = (L, doc) => {
    const out = [], ctx = doc.context, pages = doc.getPages(), pageRefs = pages.map((p) => refStr(p.ref));
    pages.forEach((page, pi) => {
      const annots = page.node.Annots ? page.node.Annots() : null;
      if (!annots) return;
      const f = E.frame(page);
      annots.asArray().forEach((r) => {
        const a = ctx.lookup(r);
        if (!(a instanceof L.PDFDict)) return;
        const st = String(a.lookup(L.PDFName.of('Subtype')) || '').slice(1);
        if (st !== 'Link' && st !== 'Text') return;
        const rect = a.lookup(L.PDFName.of('Rect'));
        if (!rect || !(rect instanceof L.PDFArray) || rect.size() < 4) return;
        const v = rect.asArray().map((x) => (x.asNumber ? x.asNumber() : 0));
        const p1 = E.toVisual(f, v[0], v[1]), p2 = E.toVisual(f, v[2], v[3]);
        const box = { x: Math.min(p1[0], p2[0]), y: Math.min(p1[1], p2[1]), w: Math.abs(p2[0] - p1[0]), h: Math.abs(p2[1] - p1[1]) };
        const item = Object.assign({ page: pi, ref: refStr(r), kind: st === 'Link' ? 'link' : 'comment' }, box);
        if (st === 'Link') {
          const act = a.lookup(L.PDFName.of('A'));
          let dest = a.lookup(L.PDFName.of('Dest'));
          if (act instanceof L.PDFDict) {
            const s = String(act.lookup(L.PDFName.of('S')) || '').slice(1);
            if (s === 'URI') item.url = str(act.lookup(L.PDFName.of('URI')));
            else if (s === 'GoTo') dest = act.lookup(L.PDFName.of('D'));
          }
          if (dest instanceof L.PDFArray && dest.size()) { const pr = refStr(dest.get(0)); const n = pageRefs.indexOf(pr); if (n >= 0) item.dest = n; }
          else if (dest) item.named = true;
        } else {
          item.text = str(a.lookup(L.PDFName.of('Contents')));
          item.author = str(a.lookup(L.PDFName.of('T')));
        }
        out.push(item);
      });
    });
    return out;
  };

  /** Form fields with their boxes: [{ name, type, value, options, multi, readOnly, required, maxLength, multiline, comb, widgets: [{ page, x,y,w,h, on }] }] */
  E.readFields = (L, doc) => {
    let form; try { form = doc.getForm(); } catch (e) { return []; }
    const pages = doc.getPages(), ctx = doc.context;
    const annotPage = new Map();
    pages.forEach((p, i) => { const a = p.node.Annots && p.node.Annots(); if (a) a.asArray().forEach((r) => annotPage.set(refStr(r), i)); });
    const out = [];
    let fields = []; try { fields = form.getFields(); } catch (e) { return []; }
    for (const fld of fields) {
      const name = fld.getName();
      const item = { name, type: 'other', readOnly: safeCall(() => fld.isReadOnly()), required: safeCall(() => fld.isRequired()), widgets: [] };
      if (fld instanceof L.PDFTextField) Object.assign(item, { type: 'text', value: safeCall(() => fld.getText()) || '', maxLength: safeCall(() => fld.getMaxLength()), multiline: safeCall(() => fld.isMultiline()), comb: safeCall(() => fld.isCombed()), size: null });
      else if (fld instanceof L.PDFCheckBox) Object.assign(item, { type: 'checkbox', value: !!safeCall(() => fld.isChecked()) });
      else if (fld instanceof L.PDFRadioGroup) Object.assign(item, { type: 'radio', value: safeCall(() => fld.getSelected()) || '', options: safeCall(() => fld.getOptions()) || [] });
      else if (fld instanceof L.PDFDropdown) Object.assign(item, { type: 'dropdown', value: safeCall(() => fld.getSelected()) || [], options: safeCall(() => fld.getOptions()) || [], editable: safeCall(() => fld.isEditable()), multi: safeCall(() => fld.isMultiselect()) });
      else if (fld instanceof L.PDFOptionList) Object.assign(item, { type: 'list', value: safeCall(() => fld.getSelected()) || [], options: safeCall(() => fld.getOptions()) || [], multi: safeCall(() => fld.isMultiselect()) });
      else if (fld instanceof L.PDFSignature) item.type = 'signature';
      else if (fld instanceof L.PDFButton) item.type = 'button';
      const widgets = safeCall(() => fld.acroField.getWidgets()) || [];
      widgets.forEach((w) => {
        const ref = findRef(ctx, w.dict);
        let pi = ref ? annotPage.get(ref) : undefined;
        if (pi == null) { const P = w.P && w.P(); const n = P ? pages.findIndex((p) => p.ref === P) : -1; if (n >= 0) pi = n; }
        if (pi == null) return;
        const r = w.getRectangle(), f = E.frame(pages[pi]);
        const p1 = E.toVisual(f, r.x, r.y), p2 = E.toVisual(f, r.x + r.width, r.y + r.height);
        let on = null; try { const v = w.getOnValue && w.getOnValue(); on = v ? v.decodeText ? v.decodeText() : String(v).slice(1) : null; } catch (e) { on = null; }
        item.widgets.push({ page: pi, ref, x: Math.min(p1[0], p2[0]), y: Math.min(p1[1], p2[1]), w: Math.abs(p2[0] - p1[0]), h: Math.abs(p2[1] - p1[1]), on });
      });
      if (item.type === 'radio') { // map widget on-values to the option names pdf-lib uses
        item.widgets.forEach((w, i) => {
          if (w.on != null && item.options.includes(w.on)) return;
          if (w.on != null && /^\d+$/.test(w.on) && item.options[+w.on] != null) w.on = item.options[+w.on];
          else if (item.options[i] != null) w.on = item.options[i];
        });
      }
      out.push(item);
    }
    return out;
  };
  function safeCall(fn) { try { return fn(); } catch (e) { return undefined; } }
  function findRef(ctx, dict) {
    if (!dict) return null;
    if (!findRef.cache || findRef.cache.ctx !== ctx) { findRef.cache = { ctx, map: new Map() }; for (const [ref, obj] of ctx.enumerateIndirectObjects()) findRef.cache.map.set(obj, refStr(ref)); }
    return findRef.cache.map.get(dict) || null;
  }

  /* ---------------------------------------------------------------- *
   * Export
   * ---------------------------------------------------------------- */
  E.export = async (L, srcBytes, model, assets, opts) => {
    opts = opts || {};
    findRef.cache = null;
    const doc = await L.PDFDocument.load(srcBytes, { updateMetadata: false });
    const report = { warnings: [], fields: 0, objects: 0, redact: [] };
    const ctx = doc.context, N = (s) => L.PDFName.of(s);
    const srcCount = doc.getPageCount();

    // 1. existing form fields: fill, edit
    let form = null; try { form = doc.getForm(); } catch (e) { form = null; }
    if (form) {
      for (const [name, value] of Object.entries(model.fields || {})) {
        let fld; try { fld = form.getField(name); } catch (e) { continue; }
        try { fillField(L, fld, value); report.fields++; } catch (e) { report.warnings.push('Could not fill ' + name + ': ' + e.message); }
      }
      for (const [name, ed] of Object.entries(model.fieldEdits || {})) {
        let fld; try { fld = form.getField(name); } catch (e) { continue; }
        if (ed.remove) { removeField(L, doc, fld); continue; }
        if (ed.required != null) safeCall(() => (ed.required ? fld.enableRequired() : fld.disableRequired()));
        if (ed.readOnly != null) safeCall(() => (ed.readOnly ? fld.enableReadOnly() : fld.disableReadOnly()));
        if (ed.maxLength !== undefined && fld instanceof L.PDFTextField) safeCall(() => fld.setMaxLength(ed.maxLength || undefined));
        if (ed.options && (fld instanceof L.PDFDropdown || fld instanceof L.PDFOptionList)) safeCall(() => fld.setOptions(ed.options));
        if (ed.rename && ed.rename !== name) fld.acroField.dict.set(N('T'), L.PDFHexString.fromText(ed.rename));
      }
    }

    // 2. existing annotations: remove or change
    const del = new Set(model.delAnnots || []), edits = model.annotEdits || {};
    if (del.size || Object.keys(edits).length) {
      for (const page of doc.getPages()) {
        const annots = page.node.Annots && page.node.Annots();
        if (!annots) continue;
        for (let i = annots.size() - 1; i >= 0; i--) {
          const r = annots.get(i), rs = refStr(r);
          if (del.has(rs)) { annots.remove(i); continue; }
          if (edits[rs] && edits[rs].contents != null) { const a = ctx.lookup(r); if (a instanceof L.PDFDict) a.set(N('Contents'), L.PDFHexString.fromText(edits[rs].contents)); }
        }
      }
    }

    // 3. page order: keep, copy, add blank, drop
    const orig = doc.getPages(), used = new Set(), finalPages = [];
    let pristine = null;
    for (const entry of model.pages) {
      if (entry.src != null && !used.has(entry.src)) { used.add(entry.src); finalPages.push(orig[entry.src]); continue; }
      if (entry.src != null) {
        if (!pristine) pristine = await L.PDFDocument.load(srcBytes, { updateMetadata: false });
        const [copy] = await doc.copyPages(pristine, [entry.src]);
        stripWidgets(L, copy);
        finalPages.push(copy); continue;
      }
      const blank = L.PDFPage.create(doc); blank.setSize(entry.w || 595.28, entry.h || 841.89);
      finalPages.push(blank);
    }
    for (let i = doc.getPageCount() - 1; i >= 0; i--) doc.removePage(i);
    finalPages.forEach((p) => doc.addPage(p));
    // a page left out keeps nothing: a bookmark may still point at it, but its words and pictures go
    orig.forEach((p, idx) => { if (!used.has(idx)) ['Contents', 'Resources', 'Annots', 'Thumb', 'PieceInfo'].forEach((k) => p.node.delete(N(k))); });
    // fields whose boxes were all on removed pages are dropped
    if (form && used.size < srcCount) {
      const present = new Set();
      doc.getPages().forEach((p) => { const a = p.node.Annots && p.node.Annots(); if (a) a.asArray().forEach((r) => present.add(refStr(r))); });
      for (const fld of safeCall(() => form.getFields()) || []) {
        const ws = safeCall(() => fld.acroField.getWidgets()) || [];
        if (ws.length && ws.every((w) => !present.has(findRef(ctx, w.dict)))) removeField(L, doc, fld, true);
      }
    }

    // 4. objects on each page
    const pageList = doc.getPages();
    const fonts = {};
    const font = async (name) => fonts[name] || (fonts[name] = await doc.embedFont(L.StandardFonts[name]));
    const images = {};
    const image = async (id) => {
      if (images[id]) return images[id];
      const a = assets[id];
      if (!a) throw new Error('A picture is missing.');
      const isPng = a.mime === 'image/png' || (a.bytes[0] === 0x89 && a.bytes[1] === 0x50);
      return (images[id] = isPng ? await doc.embedPng(a.bytes) : await doc.embedJpg(a.bytes));
    };
    const keyIndex = new Map(model.pages.map((p, i) => [p.key, i]));
    const byPage = new Map();
    for (const o of model.objs || []) { if (!byPage.has(o.page)) byPage.set(o.page, []); byPage.get(o.page).push(o); }
    const newFields = [];
    for (let i = 0; i < model.pages.length; i++) {
      const entry = model.pages[i], page = pageList[i], f = E.frame(page);
      const objs = byPage.get(entry.key) || [];
      if (model.delImages && model.delImages[entry.key]) E.removeImages(L, page, model.delImages[entry.key]);
      // boxes that black out are drawn last, so nothing added sits on top of them
      const content = objs.filter((o) => CONTENT.has(o.type)).sort((a, b) => (a.type === 'redact') - (b.type === 'redact'));
      const reds = content.filter((o) => o.type === 'redact' && o.w > 0 && o.h > 0);
      if (reds.length) report.redact.push({ index: i, rects: reds.map((o) => E.pageRect(f, o.x, o.y, o.w, o.h)) });
      if (content.length) {
        const m = E.matrix(f);
        page.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(...m));
        for (const o of content) { await drawContent(L, page, f, o, font, image); report.objects++; }
        page.pushOperators(L.popGraphicsState());
      }
      for (const o of objs) {
        if (ANNOT.has(o.type)) { addAnnot(L, doc, page, f, o, pageList, keyIndex); report.objects++; }
        else if (o.type === 'field') newFields.push({ o, i });
      }
    }
    // 5. new form fields (after drawing, so names can be checked against the whole form)
    if (newFields.length) {
      form = doc.getForm();
      const taken = new Set((safeCall(() => form.getFields()) || []).map((x) => x.getName()));
      const radios = {};
      for (const { o, i } of newFields) {
        try { await addField(L, doc, form, pageList, i, o, taken, radios, font); report.objects++; }
        catch (e) { report.warnings.push('Could not add the field ' + (o.name || '') + ': ' + e.message); }
      }
    }

    // 6. crops, page turns, attachments, info
    model.pages.forEach((entry, i) => {
      const c = entry.crop; if (!c || !(c.w > 1) || !(c.h > 1)) return;
      const p = pageList[i], f = E.frame(p);
      const x = PW_clamp(c.x, 0, f.vw), y = PW_clamp(c.y, 0, f.vh), w = Math.min(c.w, f.vw - x), hh = Math.min(c.h, f.vh - y);
      if (!(w > 1) || !(hh > 1)) return;
      const r = E.pageRect(f, x, y, w, hh);
      p.setCropBox(r[0], r[1], r[2] - r[0], r[3] - r[1]);
      // a smaller trim or art box would cut the page again in some viewers
      ['TrimBox', 'ArtBox', 'BleedBox'].forEach((k) => p.node.delete(N(k)));
    });
    model.pages.forEach((entry, i) => { if (entry.rot) { const p = pageList[i]; p.setRotation(L.degrees(norm(norm(p.getRotation().angle) + entry.rot))); } });
    for (const at of model.attachments || []) {
      const a = assets[at.asset]; if (!a) continue;
      await doc.attach(a.bytes, at.name || 'attachment', { mimeType: at.mime || a.mime || 'application/octet-stream', description: at.name, creationDate: new Date(), modificationDate: new Date() });
    }
    if (model.info) { if (model.info.title != null) doc.setTitle(model.info.title); if (model.info.author != null) doc.setAuthor(model.info.author); }
    doc.setModificationDate(opts.now || new Date());
    doc.setProducer('PocketNimbus PDF Editor (pdf-lib)');

    // leave out what nothing points to any more (deleted pages, removed pictures), so it is not hidden in the file
    try { await doc.flush(); report.dropped = E.gc(L, doc); } catch (e) { report.dropped = 0; }
    let bytes;
    try { bytes = await doc.save({ updateFieldAppearances: true }); }
    catch (e) {
      // a field holds letters the standard font cannot draw: let the viewer draw it instead
      report.warnings.push('Some form text uses letters the built-in font cannot draw, so the PDF viewer will draw it.');
      try { doc.getForm().acroForm.dict.set(N('NeedAppearances'), L.PDFBool.True); } catch (e2) { /* no form */ }
      bytes = await doc.save({ updateFieldAppearances: false });
    }
    return { bytes, report };
  };

  const CONTENT = new Set(['text', 'image', 'rect', 'ellipse', 'line', 'arrow', 'whiteout', 'stamp', 'mark', 'redact']);
  const ANNOT = new Set(['highlight', 'underline', 'strike', 'ink', 'note', 'link']);
  E.CONTENT = CONTENT; E.ANNOT = ANNOT;

  function fillField(L, fld, value) {
    if (fld.isReadOnly && fld.isReadOnly()) return;
    if (fld instanceof L.PDFTextField) {
      const ml = fld.getMaxLength(), v = String(value == null ? '' : value);
      fld.setText(ml ? v.slice(0, ml) : v);
    } else if (fld instanceof L.PDFCheckBox) { if (value) fld.check(); else fld.uncheck(); }
    else if (fld instanceof L.PDFRadioGroup) { if (value) fld.select(String(value)); else fld.clear(); }
    else if (fld instanceof L.PDFDropdown || fld instanceof L.PDFOptionList) {
      const list = (Array.isArray(value) ? value : [value]).filter((x) => x != null && x !== '').map(String);
      if (!list.length) { fld.clear(); return; }
      if (fld instanceof L.PDFDropdown && !fld.getOptions().includes(list[0]) && !fld.isEditable()) fld.enableEditing();
      fld.select(fld instanceof L.PDFOptionList || (fld.isMultiselect && fld.isMultiselect()) ? list : list[0]);
    }
  }
  function removeField(L, doc, fld, quiet) {
    const ctx = doc.context, form = doc.getForm();
    // take its boxes off every page
    const widgetDicts = new Set((safeCall(() => fld.acroField.getWidgets()) || []).map((w) => w.dict));
    for (const page of doc.getPages()) {
      const a = page.node.Annots && page.node.Annots(); if (!a) continue;
      for (let i = a.size() - 1; i >= 0; i--) if (widgetDicts.has(ctx.lookup(a.get(i)))) a.remove(i);
    }
    // and the field out of the form tree
    const ref = fld.ref;
    const fromArray = (arr) => { if (!arr) return false; for (let i = arr.size() - 1; i >= 0; i--) { const r = arr.get(i); if (r === ref || refStr(r) === refStr(ref)) { arr.remove(i); return true; } } return false; };
    const parent = fld.acroField.dict.lookup(L.PDFName.of('Parent'));
    if (!(parent && fromArray(parent.lookup(L.PDFName.of('Kids'))))) fromArray(form.acroForm.dict.lookup(L.PDFName.of('Fields')));
    if (quiet) return;
  }
  function stripWidgets(L, page) {
    const a = page.node.Annots && page.node.Annots(); if (!a) return;
    const ctx = page.doc.context;
    for (let i = a.size() - 1; i >= 0; i--) { const d = ctx.lookup(a.get(i)); if (d instanceof L.PDFDict && String(d.lookup(L.PDFName.of('Subtype'))) === '/Widget') a.remove(i); }
  }

  /** Draw one object; the page's matrix is already in place, so (0,0) is the bottom-left of the page as shown. */
  async function drawContent(L, page, f, o, font, image) {
    const H = f.vh, col = (c) => (c ? L.rgb(...hexRgb(c)) : undefined);
    const op = o.opacity == null ? 1 : o.opacity;
    if (o.type === 'text') {
      if (o.cover) page.drawRectangle({ x: o.cover.x, y: H - o.cover.y - o.cover.h, width: o.cover.w, height: o.cover.h, color: col(o.bg || '#ffffff') });
      const fo = await font(E.fontName(o)), size = o.size || 12;
      const lines = E.wrap(fo, size, o.text || '', o.w > 0 ? o.w : 0);
      const base0 = o.base != null ? o.base : o.y + size * (E.BASELINE[o.font] || E.BASELINE.helv);
      const boxW = o.w > 0 ? o.w : Math.max(...lines.map((ln) => fo.widthOfTextAtSize(E.safe(fo, ln), size)), 0);
      if (!o.cover && (o.boxFill || o.boxStroke)) { // a frame or a coloured box around added text
        const b = E.textBox(o, lines.length, boxW), lw = o.boxStroke ? (o.boxLw || 1) : 0;
        page.drawRectangle({ x: b.x + lw / 2, y: H - b.y - b.h + lw / 2, width: b.w - lw, height: b.h - lw, color: col(o.boxFill), borderColor: col(o.boxStroke), borderWidth: lw, opacity: op, borderOpacity: op });
      }
      lines.forEach((ln, i) => {
        const t = E.safe(fo, ln); if (!t) return;
        const tw = fo.widthOfTextAtSize(t, size);
        const dx = o.align === 'center' ? (boxW - tw) / 2 : o.align === 'right' ? boxW - tw : 0;
        page.drawText(t, { x: o.x + dx, y: H - (base0 + i * size * (o.lh || E.LINE)), size, font: fo, color: col(o.color || '#000000'), opacity: op });
        if (o.underline) page.drawLine({ start: { x: o.x + dx, y: H - (base0 + i * size * (o.lh || E.LINE)) - size * 0.12 }, end: { x: o.x + dx + tw, y: H - (base0 + i * size * (o.lh || E.LINE)) - size * 0.12 }, thickness: Math.max(0.5, size / 16), color: col(o.color || '#000000'), opacity: op });
      });
    } else if (o.type === 'image') {
      const img = await image(o.asset);
      page.drawImage(img, { x: o.x, y: H - o.y - o.h, width: o.w, height: o.h, opacity: op });
    } else if (o.type === 'redact') {
      page.drawRectangle({ x: o.x, y: H - o.y - o.h, width: o.w, height: o.h, color: col(o.fill || '#000000') });
    } else if (o.type === 'whiteout') {
      page.drawRectangle({ x: o.x, y: H - o.y - o.h, width: o.w, height: o.h, color: col(o.fill || '#ffffff') });
    } else if (o.type === 'rect') {
      page.drawRectangle({ x: o.x, y: H - o.y - o.h, width: o.w, height: o.h, color: col(o.fill), borderColor: col(o.stroke), borderWidth: o.stroke ? (o.lw || 2) : 0, opacity: op, borderOpacity: op });
    } else if (o.type === 'ellipse') {
      page.drawEllipse({ x: o.x + o.w / 2, y: H - o.y - o.h / 2, xScale: o.w / 2, yScale: o.h / 2, color: col(o.fill), borderColor: col(o.stroke), borderWidth: o.stroke ? (o.lw || 2) : 0, opacity: op, borderOpacity: op });
    } else if (o.type === 'line' || o.type === 'arrow') {
      const lw = o.lw || 2, c = col(o.stroke || o.color || '#000000');
      let x2 = o.x2, y2 = o.y2;
      if (o.type === 'arrow') { // stop the line short of the head so the tip stays sharp
        const ang = Math.atan2(o.y2 - o.y1, o.x2 - o.x1), head = Math.max(8, lw * 4);
        x2 = o.x2 - Math.cos(ang) * head * 0.8; y2 = o.y2 - Math.sin(ang) * head * 0.8;
        const a1 = ang + Math.PI - 0.45, a2 = ang + Math.PI + 0.45;
        const d = 'M ' + num(o.x2) + ' ' + num(o.y2) + ' L ' + num(o.x2 + Math.cos(a1) * head) + ' ' + num(o.y2 + Math.sin(a1) * head) + ' L ' + num(o.x2 + Math.cos(a2) * head) + ' ' + num(o.y2 + Math.sin(a2) * head) + ' Z';
        page.drawSvgPath(d, { x: 0, y: H, color: c, opacity: op, borderWidth: 0 });
      }
      page.drawLine({ start: { x: o.x1, y: H - o.y1 }, end: { x: x2, y: H - y2 }, thickness: lw, color: c, opacity: op, lineCap: L.LineCapStyle ? L.LineCapStyle.Round : undefined });
    } else if (o.type === 'stamp') {
      const c = col(o.color || '#c0392b'), w = o.w, hh = o.h, r = Math.min(10, hh / 4), lw = Math.max(1.5, hh / 22);
      const d = rounded(o.x + lw / 2, o.y + lw / 2, w - lw, hh - lw, r);
      page.drawSvgPath(d, { x: 0, y: H, borderColor: c, borderWidth: lw, opacity: op, borderOpacity: op });
      const bold = await font('HelveticaBold'), reg = await font('Helvetica');
      const label = E.safe(bold, (o.label || 'APPROVED').toUpperCase()), sub = E.safe(reg, o.sub || '');
      const ls = Math.min(hh * (sub ? 0.42 : 0.55), (w - lw * 4) / Math.max(1, bold.widthOfTextAtSize(label, 1)));
      const ss = Math.min(hh * 0.2, (w - lw * 4) / Math.max(1, reg.widthOfTextAtSize(sub, 1)));
      const lwid = bold.widthOfTextAtSize(label, ls);
      const ly = sub ? o.y + hh * 0.52 : o.y + hh / 2 + ls * 0.36;
      page.drawText(label, { x: o.x + (w - lwid) / 2, y: H - ly, size: ls, font: bold, color: c, opacity: op });
      if (sub) { const sw = reg.widthOfTextAtSize(sub, ss); page.drawText(sub, { x: o.x + (w - sw) / 2, y: H - (o.y + hh * 0.82), size: ss, font: reg, color: c, opacity: op }); }
    } else if (o.type === 'mark') {
      const s = o.size || 14, cx = o.x + s / 2, cy = o.y + s / 2, c = col(o.color || '#000000'), lw = Math.max(1.2, s / 9);
      if (o.kind === 'dot') page.drawCircle({ x: cx, y: H - cy, size: s * 0.3, color: c, opacity: op });
      else {
        const pts = o.kind === 'cross' ? [[-0.4, -0.4, 0.4, 0.4], [-0.4, 0.4, 0.4, -0.4]] : [[-0.42, 0.02, -0.1, 0.38], [-0.1, 0.38, 0.45, -0.4]];
        for (const p of pts) page.drawLine({ start: { x: cx + p[0] * s, y: H - (cy + p[1] * s) }, end: { x: cx + p[2] * s, y: H - (cy + p[3] * s) }, thickness: lw, color: c, opacity: op });
      }
    }
  }
  function rounded(x, y, w, h, r) {
    return 'M ' + num(x + r) + ' ' + num(y) + ' L ' + num(x + w - r) + ' ' + num(y) + ' Q ' + num(x + w) + ' ' + num(y) + ' ' + num(x + w) + ' ' + num(y + r) +
      ' L ' + num(x + w) + ' ' + num(y + h - r) + ' Q ' + num(x + w) + ' ' + num(y + h) + ' ' + num(x + w - r) + ' ' + num(y + h) +
      ' L ' + num(x + r) + ' ' + num(y + h) + ' Q ' + num(x) + ' ' + num(y + h) + ' ' + num(x) + ' ' + num(y + h - r) +
      ' L ' + num(x) + ' ' + num(y + r) + ' Q ' + num(x) + ' ' + num(y) + ' ' + num(x + r) + ' ' + num(y) + ' Z';
  }
  E.rounded = rounded;

  /** Real PDF annotations (other apps can edit them), each with its own drawing so every viewer shows it. */
  function addAnnot(L, doc, page, f, o, pageList, keyIndex) {
    const ctx = doc.context, N = (s) => L.PDFName.of(s), m = E.matrix(f);
    const now = pdfDate(new Date());
    const rgb = hexRgb(o.color || (o.type === 'highlight' ? '#ffd400' : o.type === 'note' ? '#f5c518' : '#e03131'));
    const cm = m.map(num).join(' ') + ' cm';
    const toTL = (x, y) => num(x) + ' ' + num(f.vh - y);
    let rect, ops, extra = {}, gs = null;
    if (o.type === 'link') {
      rect = E.pageRect(f, o.x, o.y, o.w, o.h);
      const d = { Type: 'Annot', Subtype: 'Link', Rect: rect, Border: [0, 0, 0], F: 4 };
      const a = ctx.obj(d);
      if (o.kind === 'page') {
        const ti = keyIndex.has(o.target) ? keyIndex.get(o.target) : (typeof o.value === 'number' ? o.value : parseInt(o.value, 10) - 1);
        const tp = pageList[PW_clamp(ti || 0, 0, pageList.length - 1)];
        a.set(N('Dest'), ctx.obj([tp.ref, N('Fit')]));
      } else {
        const v = String(o.value || '').trim();
        const uri = o.kind === 'email' ? 'mailto:' + v.replace(/^mailto:/i, '') : o.kind === 'phone' ? 'tel:' + v.replace(/^tel:/i, '').replace(/[^\d+]/g, '') : (/^[a-z][a-z0-9+.-]*:/i.test(v) ? v : 'https://' + v);
        a.set(N('A'), ctx.obj({ Type: 'Action', S: 'URI', URI: L.PDFString.of(uri) }));
      }
      page.node.addAnnot(ctx.register(a));
      return;
    }
    if (o.type === 'highlight' || o.type === 'underline' || o.type === 'strike') {
      const rects = o.rects && o.rects.length ? o.rects : [{ x: o.x, y: o.y, w: o.w, h: o.h }];
      const quads = [];
      let path = '';
      for (const r of rects) {
        const p = [tl(f, m, r.x, r.y), tl(f, m, r.x + r.w, r.y), tl(f, m, r.x, r.y + r.h), tl(f, m, r.x + r.w, r.y + r.h)];
        p.forEach((q) => quads.push(q[0], q[1]));
        if (o.type === 'highlight') path += toTL(r.x, r.y + r.h) + ' ' + num(r.w) + ' ' + num(r.h) + ' re ';
        else {
          const yy = o.type === 'underline' ? r.y + r.h * 0.92 : r.y + r.h * 0.55, lw = Math.max(0.8, r.h / 14);
          path += num(lw) + ' w ' + toTL(r.x, yy) + ' m ' + toTL(r.x + r.w, yy) + ' l S ';
        }
      }
      const xs = quads.filter((_, i) => i % 2 === 0), ys = quads.filter((_, i) => i % 2 === 1);
      rect = [Math.min(...xs) - 1, Math.min(...ys) - 1, Math.max(...xs) + 1, Math.max(...ys) + 1];
      const color = rgb.map(num).join(' ');
      if (o.type === 'highlight') { gs = { ca: o.opacity == null ? 0.45 : o.opacity, CA: 1, BM: 'Multiply' }; ops = '/GS0 gs ' + color + ' rg ' + cm + ' ' + path + 'f'; }
      else { gs = { CA: o.opacity == null ? 1 : o.opacity, ca: 1 }; ops = '/GS0 gs ' + color + ' RG ' + cm + ' ' + path; }
      extra = { QuadPoints: quads };
    } else if (o.type === 'ink') {
      const lw = o.lw || 2, inks = [], xsAll = [], ysAll = [];
      let path = '';
      for (const s of o.strokes || []) {
        const pts = [];
        for (let i = 0; i + 1 < s.length; i += 2) { const p = tl(f, m, s[i], s[i + 1]); pts.push(p[0], p[1]); xsAll.push(p[0]); ysAll.push(p[1]); }
        inks.push(pts);
        if (s.length >= 2) {
          path += toTL(s[0], s[1]) + ' m ';
          if (s.length === 2) path += toTL(s[0] + 0.01, s[1]) + ' l ';
          for (let i = 2; i + 1 < s.length; i += 2) path += toTL(s[i], s[i + 1]) + ' l ';
          path += 'S ';
        }
      }
      if (!xsAll.length) return;
      const pad = lw;
      rect = [Math.min(...xsAll) - pad, Math.min(...ysAll) - pad, Math.max(...xsAll) + pad, Math.max(...ysAll) + pad];
      gs = { CA: o.opacity == null ? 1 : o.opacity, ca: 1, BM: o.opacity != null && o.opacity < 1 ? 'Multiply' : 'Normal' };
      ops = '/GS0 gs ' + rgb.map(num).join(' ') + ' RG ' + num(lw) + ' w 1 J 1 j ' + cm + ' ' + path;
      extra = { InkList: inks, BS: { W: lw, S: 'S' } };
    } else if (o.type === 'note') {
      const s = 20;
      rect = E.pageRect(f, o.x, o.y, s, s);
      const c = rgb.map(num).join(' ');
      // a little folded note in the page's own orientation
      ops = cm + ' ' + c + ' rg 0.25 0.22 0.15 RG 0.8 w ' + toTL(o.x + 1, o.y + 1) + ' m ' + toTL(o.x + s - 6, o.y + 1) + ' l ' + toTL(o.x + s - 1, o.y + 6) + ' l ' + toTL(o.x + s - 1, o.y + s - 1) + ' l ' + toTL(o.x + 1, o.y + s - 1) + ' l h B ' +
        toTL(o.x + 5, o.y + 7) + ' m ' + toTL(o.x + s - 5, o.y + 7) + ' l ' + toTL(o.x + 5, o.y + 11) + ' m ' + toTL(o.x + s - 5, o.y + 11) + ' l ' + toTL(o.x + 5, o.y + 15) + ' m ' + toTL(o.x + s - 8, o.y + 15) + ' l S';
      extra = { Contents: L.PDFHexString.fromText(o.text || ''), T: L.PDFHexString.fromText(o.author || ''), Name: 'Comment', Open: false };
    } else return;
    const resources = gs ? { ExtGState: { GS0: Object.assign({ Type: 'ExtGState' }, gs) } } : {};
    const ap = ctx.register(ctx.stream(ops, { Type: 'XObject', Subtype: 'Form', BBox: rect, Resources: resources }));
    const SUB = { highlight: 'Highlight', underline: 'Underline', strike: 'StrikeOut', ink: 'Ink', note: 'Text' };
    const d = ctx.obj(Object.assign({ Type: 'Annot', Subtype: SUB[o.type], Rect: rect, C: rgb, F: 4, M: L.PDFString.of(now), CA: o.type === 'highlight' ? 1 : (o.opacity == null ? 1 : o.opacity) }, extra));
    if (o.type === 'note' || o.author) d.set(N('T'), L.PDFHexString.fromText(o.author || ''));
    if (o.type !== 'note' && o.text) d.set(N('Contents'), L.PDFHexString.fromText(o.text));
    d.set(N('AP'), ctx.obj({ N: ap }));
    d.set(N('P'), page.ref);
    page.node.addAnnot(ctx.register(d));
  }
  function PW_clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function pdfDate(d) { const p = (n) => String(n).padStart(2, '0'); return 'D:' + d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + p(d.getUTCHours()) + p(d.getUTCMinutes()) + p(d.getUTCSeconds()) + 'Z'; }

  /** A new form field from a 'field' object: text, multiline, checkbox, radio, dropdown, list or signature. */
  async function addField(L, doc, form, pageList, pi, o, taken, radios, font) {
    const pages = o.allPages ? pageList : [pageList[pi]];
    const unique = (base) => { let n = base || 'Field', i = 2; while (taken.has(n)) n = (base || 'Field') + '_' + i++; taken.add(n); return n; };
    const box = (page) => { const f = E.frame(page), r = E.pageRect(f, o.x, o.y, o.w, o.h); return { x: r[0], y: r[1], width: r[2] - r[0], height: r[3] - r[1], rotate: L.degrees(f.rot), borderWidth: o.border === false ? 0 : 1, borderColor: o.border === false ? undefined : L.rgb(0.55, 0.6, 0.66), backgroundColor: o.bg ? L.rgb(...hexRgb(o.bg)) : undefined, textColor: L.rgb(...hexRgb(o.color || '#000000')) }; };
    const helv = await font('Helvetica');
    const t = o.ftype;
    if (t === 'radio') {
      const gname = o.group || o.name || 'Choice';
      let g = radios[gname];
      if (!g) {
        let existing = null; try { existing = form.getRadioGroup(gname); } catch (e) { existing = null; }
        g = radios[gname] = existing || form.createRadioGroup(unique(gname));
      }
      const value = String(o.value || o.option || 'Option ' + (g.getOptions().length + 1));
      pages.forEach((p) => g.addOptionToPage(value, p, box(p)));
      if (o.checked) g.select(value);
      if (o.required) g.enableRequired();
      return;
    }
    if (t === 'signature') {
      const ctx = doc.context, N = (s) => L.PDFName.of(s);
      const name = unique(o.name || 'Signature');
      const fieldDict = ctx.obj({ FT: 'Sig', T: L.PDFHexString.fromText(name), Kids: [] });
      const fieldRef = ctx.register(fieldDict);
      for (const p of pages) {
        const b = box(p);
        const w = ctx.obj({ Type: 'Annot', Subtype: 'Widget', Rect: [b.x, b.y, b.x + b.width, b.y + b.height], F: 4, P: p.ref, Parent: fieldRef, MK: { BC: [0.55, 0.6, 0.66] }, Border: [0, 0, 1] });
        const ap = ctx.register(ctx.stream('0.55 0.6 0.66 RG 1 w 0.5 0.5 ' + num(b.width - 1) + ' ' + num(b.height - 1) + ' re S', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, b.width, b.height] }));
        w.set(N('AP'), ctx.obj({ N: ap }));
        const wr = ctx.register(w);
        fieldDict.lookup(N('Kids')).push(wr);
        p.node.addAnnot(wr);
      }
      form.acroForm.addField(fieldRef);
      if (o.required) fieldDict.set(N('Ff'), ctx.obj(2));
      return;
    }
    const name = unique(o.name);
    let fld;
    if (t === 'checkbox') { fld = form.createCheckBox(name); pages.forEach((p) => fld.addToPage(p, box(p))); if (o.checked || o.value === true) fld.check(); }
    else if (t === 'dropdown' || t === 'list') {
      fld = t === 'dropdown' ? form.createDropdown(name) : form.createOptionList(name);
      const opts = (o.options || []).map(String).filter((s) => s.trim() !== '');
      if (opts.length) fld.addOptions(opts);
      if (o.multi) fld.enableMultiselect();
      if (o.editable && t === 'dropdown') fld.enableEditing();
      pages.forEach((p) => fld.addToPage(p, Object.assign(box(p), { font: helv })));
      const v = (Array.isArray(o.value) ? o.value : [o.value]).filter((x) => x != null && x !== '' && opts.includes(String(x))).map(String);
      if (v.length) fld.select(o.multi ? v : v[0]);
    } else { // text or multiline
      fld = form.createTextField(name);
      if (t === 'multiline') fld.enableMultiline();
      if (o.maxLength) fld.setMaxLength(o.maxLength);
      if (o.comb && o.maxLength && t !== 'multiline') fld.enableCombing();
      if (o.value) fld.setText(o.maxLength ? String(o.value).slice(0, o.maxLength) : String(o.value));
      pages.forEach((p) => fld.addToPage(p, Object.assign(box(p), { font: helv })));
      if (o.fontSize) fld.setFontSize(o.fontSize);
    }
    if (o.required) fld.enableRequired();
    if (o.readOnly) fld.enableReadOnly();
  }

  /** The frame around added text, in visual points: the text box plus a small margin. */
  E.BOX_PAD = 4;
  E.textBox = (o, nLines, boxW) => {
    const size = o.size || 12, pad = E.BOX_PAD;
    return { x: o.x - pad, y: o.y - pad, w: boxW + pad * 2, h: Math.max(1, nLines) * size * (o.lh || E.LINE) + pad * 2 };
  };

  /** Delete every object that the document no longer points to. Returns how many went. */
  E.gc = (L, doc) => {
    const ctx = doc.context, seen = new Set(), stack = [];
    const push = (v) => { if (v) stack.push(v); };
    const t = ctx.trailerInfo || {};
    push(t.Root); push(t.Info); push(t.Encrypt);
    while (stack.length) {
      let v = stack.pop();
      if (v instanceof L.PDFRef) { const k = v.objectNumber + ' ' + v.generationNumber; if (seen.has(k)) continue; seen.add(k); v = ctx.lookup(v); if (!v) continue; }
      if (v instanceof L.PDFDict) { for (const [, x] of v.entries()) push(x); }
      else if (v instanceof L.PDFArray) { for (const x of v.asArray()) push(x); }
      else if (v && v.dict instanceof L.PDFDict) { for (const [, x] of v.dict.entries()) push(x); }
    }
    let n = 0;
    for (const [ref] of ctx.enumerateIndirectObjects()) if (!seen.has(ref.objectNumber + ' ' + ref.generationNumber)) { ctx.delete(ref); n++; }
    return n;
  };

  const overlaps = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  /**
   * Black out for good: each listed page becomes one picture (drawn with its boxes already black), so the text,
   * pictures and drawings under a box are gone, not hidden. Links, comments and form fields that touch a box go too.
   * items: [{ index, rects: [[x1 y1 x2 y2] page space], image: { bytes, mime } (the page as shown) }]
   */
  E.applyRedactions = async (L, bytes, items) => {
    const doc = await L.PDFDocument.load(bytes, { updateMetadata: false });
    const ctx = doc.context, N = (s) => L.PDFName.of(s), pages = doc.getPages(), report = { pages: 0, removed: 0 };
    let form = null; try { form = doc.getForm(); } catch (e) { form = null; }
    for (const it of items) {
      const page = pages[it.index]; if (!page) continue;
      const a = it.image, isPng = a.mime === 'image/png' || (a.bytes[0] === 0x89 && a.bytes[1] === 0x50);
      const img = isPng ? await doc.embedPng(a.bytes) : await doc.embedJpg(a.bytes);
      const f = E.frame(page), m = E.matrix(f);
      const ops = 'q ' + m.map(num).join(' ') + ' cm ' + num(f.vw) + ' 0 0 ' + num(f.vh) + ' 0 0 cm /RdPage Do Q';
      page.node.set(N('Contents'), ctx.register(ctx.flateStream(ops)));
      page.node.set(N('Resources'), ctx.obj({ XObject: { RdPage: img.ref } }));
      ['Thumb', 'PieceInfo', 'Group', 'StructParents', 'Metadata'].forEach((k) => page.node.delete(N(k)));
      // notes, links and fields that touch a box
      const annots = page.node.Annots && page.node.Annots();
      if (annots) {
        const fieldsHit = new Set();
        for (let i = annots.size() - 1; i >= 0; i--) {
          const d = ctx.lookup(annots.get(i));
          if (!(d instanceof L.PDFDict)) continue;
          const r = d.lookup(N('Rect'));
          if (!(r instanceof L.PDFArray) || r.size() < 4) continue;
          const v = r.asArray().map((x) => (x.asNumber ? x.asNumber() : 0)), box = [Math.min(v[0], v[2]), Math.min(v[1], v[3]), Math.max(v[0], v[2]), Math.max(v[1], v[3])];
          if (!it.rects.some((rc) => overlaps(rc, box))) continue;
          if (String(d.lookup(N('Subtype'))) === '/Widget') fieldsHit.add(d); else { annots.remove(i); report.removed++; }
        }
        if (fieldsHit.size && form) {
          for (const fld of safeCall(() => form.getFields()) || []) {
            const ws = safeCall(() => fld.acroField.getWidgets()) || [];
            if (ws.some((w) => fieldsHit.has(w.dict))) { removeField(L, doc, fld, true); report.removed++; }
          }
        }
        for (let i = annots.size() - 1; i >= 0; i--) { const d = ctx.lookup(annots.get(i)); if (fieldsHit.has(d)) annots.remove(i); }
      }
      report.pages++;
    }
    await doc.flush();
    report.dropped = E.gc(L, doc);
    return { bytes: await doc.save({ updateFieldAppearances: false }), report };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = E;
  if (root && root.PW) root.PW.pdfEdit = E;
})(typeof window !== 'undefined' ? window : globalThis);
