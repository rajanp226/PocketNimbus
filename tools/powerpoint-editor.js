/* PowerPoint Editor and PowerPoint Viewer: open a .pptx, look through its slides with their pictures, shapes,
 * colours and text, present them full screen, and (in the editor) change the text, add text boxes, and duplicate,
 * reorder or delete slides. Saving writes the changes into the original file, so everything that was not changed
 * (animations, charts, notes, transitions) stays exactly as it was. Nothing is uploaded. */
(function (PW) {
  'use strict';
  const h = (...a) => PW.h(...a);
  const KIT = 'tools/_office-kit.js';
  const ACCEPT = '.pptx,.ppsx,.potx,application/vnd.openxmlformats-officedocument.presentationml.presentation';
  const NS = { a: 'http://schemas.openxmlformats.org/drawingml/2006/main', p: 'http://schemas.openxmlformats.org/presentationml/2006/main', r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships' };
  const BASE_W = 960; // slides are laid out at this width, then scaled to fit
  let K;

  /* ------------------------------------------------------------ *
   * Colours
   * ------------------------------------------------------------ */
  const PRESET = { black: '000000', white: 'FFFFFF', red: 'FF0000', green: '008000', blue: '0000FF', yellow: 'FFFF00', gray: '808080', grey: '808080', darkGray: 'A9A9A9', lightGray: 'D3D3D3', orange: 'FFA500', navy: '000080', silver: 'C0C0C0' };
  function rgb2hsl(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let hh = 0, s = 0; const l = (mx + mn) / 2; if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); hh = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hh /= 6; } return [hh, s, l]; }
  function hsl2rgb(hh, s, l) { if (!s) return [l, l, l].map((x) => Math.round(x * 255)); const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; const f = (t) => { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }; return [f(hh + 1 / 3), f(hh), f(hh - 1 / 3)].map((x) => Math.round(x * 255)); }

  /* ------------------------------------------------------------ *
   * Reading
   * ------------------------------------------------------------ */
  const EL = (el, name) => (el ? Array.from(el.childNodes).find((n) => n.nodeType === 1 && n.localName === name) || null : null);
  const ELS = (el, name) => (el ? Array.from(el.childNodes).filter((n) => n.nodeType === 1 && (!name || n.localName === name)) : []);
  const path = (el, ...names) => { for (const n of names) { el = EL(el, n); if (!el) return null; } return el; };

  async function readPptx(bytes) {
    const fflate = await PW.lib('fflate');
    let files;
    try { files = fflate.unzipSync(bytes); } catch (e) { throw new Error('This is not a .pptx file. Old .ppt files need to be saved as .pptx in PowerPoint, Keynote or LibreOffice first.'); }
    if (!files['ppt/presentation.xml']) throw new Error('This file has no slides. Is it a PowerPoint .pptx file?');
    const pres = K.xml(files, 'ppt/presentation.xml');
    const sz = K.find(pres, 'sldSz');
    const W = sz ? +sz.getAttribute('cx') : 9144000, H = sz ? +sz.getAttribute('cy') : 5143500;
    const prel = K.rels(files, 'ppt/presentation.xml');
    const slides = [];
    for (const s of K.findAll(K.find(pres, 'sldIdLst'), 'sldId')) {
      const rid = K.attr(s, 'id') && s.getAttributeNS(NS.r, 'id'), r = prel[rid];
      if (r && files[r.target]) slides.push({ id: s.getAttribute('id'), rid, path: r.target });
    }
    const model = { files, W, H, slides, cache: {}, media: {}, urls: [] };
    for (const s of slides) loadSlide(model, s);
    return model;
  }
  function part(model, p) { if (!(p in model.cache)) model.cache[p] = K.xml(model.files, p); return model.cache[p]; }
  function relOfType(model, p, type) { const r = Object.values(K.rels(model.files, p)).find((x) => x.type === type); return r ? r.target : null; }
  function loadSlide(model, s) {
    s.doc = part(model, s.path);
    s.layout = relOfType(model, s.path, 'slideLayout');
    s.master = s.layout ? relOfType(model, s.layout, 'slideMaster') : null;
    s.notes = relOfType(model, s.path, 'notesSlide');
    const m = s.master && part(model, s.master);
    if (m && !model.cache['theme:' + s.master]) model.cache['theme:' + s.master] = readTheme(model, s.master, m);
    s.theme = model.cache['theme:' + (s.master || '')] || { colors: {}, major: '', minor: '', map: {} };
    s.hidden = s.doc && s.doc.documentElement.getAttribute('show') === '0';
  }
  function readTheme(model, masterPath, master) {
    const tp = relOfType(model, masterPath, 'theme'), th = tp && part(model, tp);
    const colors = {}, out = { colors, major: '', minor: '', map: {} };
    const cs = th && K.find(th, 'clrScheme');
    if (cs) for (const n of ELS(cs)) { const c = EL(n, 'srgbClr') || EL(n, 'sysClr'); if (c) colors[n.localName] = (c.localName === 'sysClr' ? c.getAttribute('lastClr') || (c.getAttribute('val') === 'window' ? 'FFFFFF' : '000000') : c.getAttribute('val')); }
    const fs = th && K.find(th, 'fontScheme');
    if (fs) { const mj = path(K.find(fs, 'majorFont'), 'latin'), mn = path(K.find(fs, 'minorFont'), 'latin'); out.major = mj ? mj.getAttribute('typeface') : ''; out.minor = mn ? mn.getAttribute('typeface') : ''; }
    const cm = K.find(master, 'clrMap');
    if (cm) for (const a of Array.from(cm.attributes)) out.map[a.localName] = a.value;
    return out;
  }

  function colorOf(el, theme, phClr) {
    // el: an element holding a colour choice (srgbClr, schemeClr, ...) as a child, or the choice itself
    if (!el) return null;
    let c = /Clr$/.test(el.localName) ? el : ELS(el).find((n) => /Clr$/.test(n.localName));
    if (!c) return null;
    let hex = null;
    if (c.localName === 'srgbClr') hex = c.getAttribute('val');
    else if (c.localName === 'sysClr') hex = c.getAttribute('lastClr') || '000000';
    else if (c.localName === 'prstClr') hex = PRESET[c.getAttribute('val')] || '000000';
    else if (c.localName === 'schemeClr') {
      let v = c.getAttribute('val');
      if (v === 'phClr') { if (!phClr) return null; hex = phClr.replace('#', ''); }
      else { v = theme.map[v] || ({ bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' }[v] || v); hex = theme.colors[v] || null; }
    } else if (c.localName === 'scrgbClr') hex = ['r', 'g', 'b'].map((k) => Math.round(Math.min(1, (+c.getAttribute(k) || 0) / 100000) * 255).toString(16).padStart(2, '0')).join('');
    if (!hex) return null;
    let r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), b = parseInt(hex.slice(4, 6), 16), alpha = 1;
    for (const m of ELS(c)) {
      const v = +m.getAttribute('val') / 100000;
      if (m.localName === 'lumMod' || m.localName === 'lumOff') { const hsl = rgb2hsl(r, g, b); hsl[2] = m.localName === 'lumMod' ? hsl[2] * v : hsl[2] + v; hsl[2] = Math.max(0, Math.min(1, hsl[2])); [r, g, b] = hsl2rgb(...hsl); }
      else if (m.localName === 'tint') { [r, g, b] = [r, g, b].map((x) => Math.round(x + (255 - x) * (1 - v))); }
      else if (m.localName === 'shade') { [r, g, b] = [r, g, b].map((x) => Math.round(x * v)); }
      else if (m.localName === 'alpha') alpha = v;
    }
    return alpha < 1 ? 'rgba(' + r + ',' + g + ',' + b + ',' + alpha.toFixed(2) + ')' : '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('');
  }
  function fillOf(spPr, theme, ctx, style) {
    // returns CSS background or '' (none) or null (not set here)
    if (!spPr) return null;
    if (EL(spPr, 'noFill')) return '';
    const sf = EL(spPr, 'solidFill'); if (sf) return colorOf(sf, theme) || '';
    const gf = EL(spPr, 'gradFill');
    if (gf) {
      const stops = K.findAll(gf, 'gs').map((g) => ({ pos: +g.getAttribute('pos') / 1000, c: colorOf(g, theme) || '#ffffff' })).sort((a, b) => a.pos - b.pos);
      const lin = EL(gf, 'lin'), ang = lin ? (+lin.getAttribute('ang') || 0) / 60000 : 90;
      if (stops.length) return 'linear-gradient(' + (ang + 90) + 'deg,' + stops.map((s) => s.c + ' ' + s.pos + '%').join(',') + ')';
    }
    const bf = EL(spPr, 'blipFill');
    if (bf && ctx) { const url = blipUrl(ctx, bf); if (url) return 'url("' + url + '") center/cover no-repeat'; }
    if (EL(spPr, 'pattFill')) { const fg = colorOf(path(EL(spPr, 'pattFill'), 'fgClr'), theme); return fg || null; }
    return null;
  }
  function blipUrl(ctx, blipFill) {
    const blip = EL(blipFill, 'blip'); if (!blip) return null;
    const rid = blip.getAttributeNS(NS.r, 'embed'); if (!rid) return null;
    const r = K.rels(ctx.model.files, ctx.part)[rid]; if (!r || r.external) return null;
    return mediaUrl(ctx.model, r.target);
  }
  function mediaUrl(model, p) {
    if (model.media[p]) return model.media[p];
    const u = model.files[p]; if (!u) return null;
    const mime = K.mimeOf(p);
    if (!mime || /tiff/.test(mime)) return null;
    let url;
    try { url = URL.createObjectURL(new Blob([u], { type: mime })); model.urls.push(url); } catch (e) { url = K.dataUrl(u, mime); }
    return (model.media[p] = url);
  }

  /* placeholders and text styles inherited from the layout and master */
  const phOf = (sp) => { const nv = ELS(sp).find((n) => /^nv/.test(n.localName)); const ph = nv && K.find(nv, 'ph'); return ph ? { type: ph.getAttribute('type') || 'body', idx: ph.getAttribute('idx') || null } : null; };
  const normType = (t) => (t === 'ctrTitle' ? 'title' : t === 'subTitle' || t === 'obj' || t === 'body' || !t ? 'body' : t);
  function findPh(doc, ph, byIdx) {
    if (!doc) return null;
    const tree = K.find(doc, 'spTree'); if (!tree) return null;
    const all = K.findAll(tree, 'sp').map((sp) => ({ sp, ph: phOf(sp) })).filter((x) => x.ph);
    if (byIdx && ph.idx != null) { const hit = all.find((x) => x.ph.idx === ph.idx); if (hit) return hit.sp; }
    const hit = all.find((x) => x.ph.type === ph.type) || all.find((x) => normType(x.ph.type) === normType(ph.type));
    return hit ? hit.sp : null;
  }
  function inherit(ctx, ph) {
    // the layout and master shapes this placeholder takes its place, size and text style from
    if (!ph) return [];
    const lay = findPh(part(ctx.model, ctx.slide.layout), ph, true);
    const mas = findPh(part(ctx.model, ctx.slide.master), lay ? phOf(lay) || ph : ph, false);
    return [lay, mas].filter(Boolean);
  }
  function xfrmOf(el) {
    const spPr = ELS(el).find((n) => n.localName === 'spPr' || n.localName === 'grpSpPr') || (el.localName === 'graphicFrame' ? el : null);
    const x = spPr && EL(spPr, 'xfrm');
    if (!x) return null;
    const off = EL(x, 'off'), ext = EL(x, 'ext');
    if (!off || !ext) return null;
    return { x: +off.getAttribute('x'), y: +off.getAttribute('y'), w: +ext.getAttribute('cx'), h: +ext.getAttribute('cy'), rot: (+x.getAttribute('rot') || 0) / 60000, flipH: x.getAttribute('flipH') === '1', flipV: x.getAttribute('flipV') === '1', chOff: EL(x, 'chOff'), chExt: EL(x, 'chExt') };
  }
  function lvlStyles(ctx, sp, ph, lvl) {
    // pPr-like elements for this level, nearest first
    const name = 'lvl' + (lvl + 1) + 'pPr', out = [];
    const ls = (el) => { const l = el && path(el, 'txBody', 'lstStyle'); const x = l && EL(l, name); if (x) out.push(x); };
    ls(sp);
    for (const p of inherit(ctx, ph)) ls(p);
    const master = part(ctx.model, ctx.slide.master);
    const tx = master && K.find(master, 'txStyles');
    const t = ph ? normType(ph.type) : null;
    const style = tx && EL(tx, t === 'title' ? 'titleStyle' : t === 'body' ? 'bodyStyle' : 'otherStyle');
    if (style && EL(style, name)) out.push(EL(style, name));
    if (!ph) { const pres = part(ctx.model, 'ppt/presentation.xml'), dts = pres && K.find(pres, 'defaultTextStyle'); if (dts && EL(dts, name)) out.push(EL(dts, name)); }
    return out;
  }
  const pick = (list, get) => { for (const x of list) { const v = get(x); if (v != null && v !== '') return v; } return null; };

  /* ------------------------------------------------------------ *
   * Drawing a slide as HTML
   * ------------------------------------------------------------ */
  function renderSlide(model, slide, scale, editable) {
    const ctx = { model, slide, part: slide.path, scale, editable };
    const page = h('div', { class: 'pe-slide', style: { width: model.W * scale + 'px', height: model.H * scale + 'px' } });
    const bg = backgroundOf(ctx);
    page.style.background = bg || '#fff';
    const masterDoc = part(model, slide.master), layoutDoc = part(model, slide.layout);
    const showMaster = (d) => !d || d.documentElement.getAttribute('showMasterSp') !== '0';
    if (masterDoc && showMaster(slide.doc) && showMaster(layoutDoc)) drawTree(Object.assign({}, ctx, { part: slide.master, decor: true, editable: false }), K.find(masterDoc, 'spTree'), page, null);
    if (layoutDoc && showMaster(slide.doc)) drawTree(Object.assign({}, ctx, { part: slide.layout, decor: true, editable: false }), K.find(layoutDoc, 'spTree'), page, null);
    drawTree(ctx, K.find(slide.doc, 'spTree'), page, null);
    return page;
  }
  function backgroundOf(ctx) {
    for (const p of [ctx.slide.path, ctx.slide.layout, ctx.slide.master]) {
      const d = part(ctx.model, p); const bg = d && K.find(d, 'bg'); if (!bg) continue;
      const pr = EL(bg, 'bgPr'), sub = Object.assign({}, ctx, { part: p });
      if (pr) { const f = fillOf(pr, ctx.slide.theme, sub); if (f) return f; }
      const ref = EL(bg, 'bgRef'); if (ref) { const c = colorOf(ref, ctx.slide.theme); if (c) return c; }
    }
    return '#fff';
  }
  function drawTree(ctx, tree, host, group) {
    if (!tree) return;
    let n = 0;
    for (const el of ELS(tree)) {
      const kind = el.localName;
      if (kind === 'AlternateContent') { const ch = EL(el, 'Choice'), fb = EL(el, 'Fallback'); drawTree(ctx, fb || ch, host, group); continue; }
      if (!/^(sp|pic|grpSp|graphicFrame|cxnSp)$/.test(kind)) continue;
      const ph = phOf(el);
      if (ctx.decor && ph) continue; // placeholders on the layout and master only show through the slide's own
      let box = xfrmOf(el);
      if (!box && ph) for (const p of inherit(ctx, ph)) { box = xfrmOf(p); if (box) break; }
      if (!box) continue;
      if (group) box = group(box);
      const S = ctx.scale;
      const style = { left: box.x * S + 'px', top: box.y * S + 'px', width: Math.max(1, box.w * S) + 'px', height: Math.max(1, box.h * S) + 'px' };
      const tf = []; if (box.rot) tf.push('rotate(' + box.rot + 'deg)'); if (box.flipH) tf.push('scaleX(-1)'); if (box.flipV) tf.push('scaleY(-1)');
      if (tf.length) style.transform = tf.join(' ');
      if (kind === 'grpSp') {
        const x = box, cx = x.chOff ? +x.chOff.getAttribute('x') : x.x, cy = x.chOff ? +x.chOff.getAttribute('y') : x.y, cw = x.chExt ? +x.chExt.getAttribute('cx') || x.w : x.w, chh = x.chExt ? +x.chExt.getAttribute('cy') || x.h : x.h;
        const sx = cw ? x.w / cw : 1, sy = chh ? x.h / chh : 1;
        drawTree(ctx, el, host, (b) => ({ ...b, x: x.x + (b.x - cx) * sx, y: x.y + (b.y - cy) * sy, w: b.w * sx, h: b.h * sy }));
        continue;
      }
      const node = h('div', { class: 'pe-shape', style });
      if (kind === 'pic') {
        const url = blipUrl(ctx, EL(el, 'blipFill'));
        if (url) node.appendChild(h('img', { src: url, alt: '', draggable: 'false' }));
        else node.classList.add('pe-missing');
        lineOf(el, ctx, node);
      } else if (kind === 'graphicFrame') {
        const tbl = K.find(el, 'tbl');
        if (tbl) node.appendChild(drawTable(ctx, tbl));
        else { node.classList.add('pe-missing'); node.appendChild(h('span', null, /chart/.test(K.ser(K.find(el, 'graphicData') || el).slice(0, 300)) ? 'Chart' : 'Diagram')); }
      } else {
        const spPr = EL(el, 'spPr'), st = EL(el, 'style');
        let fill = fillOf(spPr, ctx.slide.theme, ctx);
        if (fill == null && ph) for (const p of inherit(ctx, ph)) { fill = fillOf(EL(p, 'spPr'), ctx.slide.theme, ctx); if (fill != null) break; }
        if (fill == null && st) { const ref = EL(st, 'fillRef'); if (ref && +ref.getAttribute('idx') > 0) fill = colorOf(ref, ctx.slide.theme); }
        if (fill) node.style.background = fill;
        const geom = spPr && EL(spPr, 'prstGeom'), g = geom ? geom.getAttribute('prst') : kind === 'cxnSp' ? 'line' : 'rect';
        if (g === 'ellipse') node.style.borderRadius = '50%';
        else if (g === 'roundRect') node.style.borderRadius = Math.min(box.w, box.h) * S * 0.16 + 'px';
        if (/line|Connector/.test(g)) { node.classList.add('pe-line'); const ln = lineCss(el, ctx); node.style.background = 'none'; node.innerHTML = '<svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100"><line x1="0" y1="0" x2="100" y2="100" stroke="' + (ln.color || '#000') + '" stroke-width="' + Math.max(1, ln.w) + '" vector-effect="non-scaling-stroke"/></svg>'; }
        else lineOf(el, ctx, node);
        const tx = EL(el, 'txBody');
        if (tx) node.appendChild(drawText(ctx, el, tx, ph, box));
      }
      if (!ctx.decor && kind !== 'grpSp') { node.dataset.idx = String(n); }
      host.appendChild(node);
      n++;
    }
  }
  function lineCss(el, ctx) {
    const spPr = EL(el, 'spPr'), ln = spPr && EL(spPr, 'ln');
    if (ln && EL(ln, 'noFill')) return { color: null, w: 0 };
    let color = ln ? colorOf(EL(ln, 'solidFill'), ctx.slide.theme) : null;
    const st = EL(el, 'style');
    if (!color && st && !(ln && EL(ln, 'noFill'))) { const ref = EL(st, 'lnRef'); if (ref && +ref.getAttribute('idx') > 0) color = colorOf(ref, ctx.slide.theme); }
    const w = ln && ln.getAttribute('w') ? +ln.getAttribute('w') * ctx.scale : 12700 * ctx.scale;
    return { color, w };
  }
  function lineOf(el, ctx, node) { const l = lineCss(el, ctx); if (l.color) node.style.boxShadow = 'inset 0 0 0 ' + Math.max(1, l.w).toFixed(1) + 'px ' + l.color; }

  function drawText(ctx, sp, tx, ph, box) {
    const S = ctx.scale, theme = ctx.slide.theme;
    const bodies = [EL(tx, 'bodyPr')].concat(inherit(ctx, ph).map((p) => path(p, 'txBody', 'bodyPr'))).filter(Boolean);
    const bp = (name) => pick(bodies, (b) => b.getAttribute(name));
    const ins = (k, d) => +(bp(k) != null ? bp(k) : d) * S;
    const isTitle = ph && normType(ph.type) === 'title';
    const anchor = bp('anchor') || (isTitle ? 'ctr' : 't');
    const vert = bp('vert');
    const auto = pick(bodies, (b) => EL(b, 'normAutofit'));
    const scaleF = auto && auto.getAttribute('fontScale') ? +auto.getAttribute('fontScale') / 100000 : 1;
    const wrap = bp('wrap') !== 'none';
    const outer = h('div', { class: 'pe-text', style: { padding: ins('tIns', 45720) + 'px ' + ins('rIns', 91440) + 'px ' + ins('bIns', 45720) + 'px ' + ins('lIns', 91440) + 'px', justifyContent: anchor === 'ctr' ? 'center' : anchor === 'b' ? 'flex-end' : 'flex-start', whiteSpace: wrap ? 'pre-wrap' : 'pre' } });
    if (vert && vert !== 'horz') outer.style.writingMode = 'vertical-rl';
    const inner = h('div', { class: 'pe-tx' });
    const autoNum = {};
    const paras = ELS(tx, 'p');
    paras.forEach((p, pi) => {
      const pPr = EL(p, 'pPr'), lvl = pPr ? +(pPr.getAttribute('lvl') || 0) : 0;
      const chain = [pPr].concat(lvlStyles(ctx, sp, ph, lvl)).filter(Boolean);
      const pa = (name) => pick(chain, (x) => x.getAttribute(name));
      const pe = (name) => pick(chain, (x) => EL(x, name));
      const defR = chain.map((x) => EL(x, 'defRPr')).filter(Boolean);
      const para = h('p', { class: 'pe-p' });
      para.dataset.pi = String(pi);
      const algn = pa('algn');
      if (algn) para.style.textAlign = { ctr: 'center', r: 'right', just: 'justify', dist: 'justify' }[algn] || 'left';
      const marL = +(pa('marL') || 0) * S, indent = +(pa('indent') || 0) * S;
      para.style.paddingLeft = marL + 'px';
      para.style.textIndent = indent + 'px';
      const lnSpc = pe('lnSpc'); if (lnSpc) { const pct = EL(lnSpc, 'spcPct'); if (pct) para.style.lineHeight = (+pct.getAttribute('val') / 100000 * 1.2).toFixed(2); }
      const spB = pe('spcBef'), spA = pe('spcAft');
      const spc = (el) => { if (!el) return 0; const pts = EL(el, 'spcPts'); return pts ? +pts.getAttribute('val') / 100 * 12700 * S * scaleF : 0; };
      para.style.marginTop = spc(spB) + 'px'; para.style.marginBottom = spc(spA) + 'px';
      const runs = ELS(p).filter((r) => /^(r|br|fld)$/.test(r.localName));
      const endPr = EL(p, 'endParaRPr');
      let firstSize = 0;
      const runStyle = (rPr) => {
        const all = [rPr].concat(defR).filter(Boolean);
        const ra = (n) => pick(all, (x) => x.getAttribute(n));
        const st = {};
        const szv = ra('sz'); const size = (szv ? +szv / 100 : 18) * scaleF;
        st.fontSize = (size * 12700 * S).toFixed(2) + 'px';
        if (ra('b') === '1') st.fontWeight = '700';
        if (ra('i') === '1') st.fontStyle = 'italic';
        const u = ra('u'), strike = ra('strike');
        const deco = []; if (u && u !== 'none') deco.push('underline'); if (strike && strike !== 'noStrike') deco.push('line-through'); if (deco.length) st.textDecoration = deco.join(' ');
        const col = pick(all, (x) => { const f = EL(x, 'solidFill'); return f ? colorOf(f, theme) : null; });
        st.color = col || (isTitle ? colorOf(K.find(part(ctx.model, ctx.slide.master) || null, 'titleStyle'), theme) : null) || '#' + (theme.colors[theme.map.tx1 || 'dk1'] || '000000');
        const font = pick(all, (x) => { const l = EL(x, 'latin'); return l ? l.getAttribute('typeface') : null; });
        const ff = font === '+mj-lt' ? theme.major : font === '+mn-lt' ? theme.minor : font || (isTitle ? theme.major : theme.minor);
        if (ff) st.fontFamily = '"' + ff + '",' + (/calibri/i.test(ff) ? 'Carlito,' : /cambria/i.test(ff) ? 'Caladea,' : '') + '"Helvetica Neue",Arial,sans-serif';
        const base = ra('baseline'); if (base && +base) { st.verticalAlign = +base > 0 ? 'super' : 'sub'; st.fontSize = (size * 0.7 * 12700 * S).toFixed(2) + 'px'; }
        const cap = ra('cap'); if (cap === 'all') st.textTransform = 'uppercase'; else if (cap === 'small') st.fontVariant = 'small-caps';
        if (!firstSize) firstSize = size;
        return st;
      };
      // bullet
      const hasText = runs.some((r) => r.localName !== 'br' && (EL(r, 't') || { textContent: '' }).textContent.trim());
      const buNone = pe('buNone');
      const buChar = pe('buChar'), buAuto = pe('buAutoNum');
      let bullet = '';
      if (hasText && !(buNone && chain.indexOf(buNone.parentNode) <= Math.min(...[buChar, buAuto].filter(Boolean).map((b) => chain.indexOf(b.parentNode)).concat([99])))) {
        if (buAuto && (!buChar || chain.indexOf(buAuto.parentNode) <= chain.indexOf(buChar.parentNode))) {
          const k = lvl + ':' + buAuto.getAttribute('type'); autoNum[k] = (autoNum[k] || +(buAuto.getAttribute('startAt') || 1) - 1) + 1;
          const t = buAuto.getAttribute('type') || 'arabicPeriod', nmb = autoNum[k];
          const fmt = /alphaLc/.test(t) ? String.fromCharCode(96 + nmb) : /alphaUc/.test(t) ? String.fromCharCode(64 + nmb) : /romanLc/.test(t) ? roman(nmb).toLowerCase() : /romanUc/.test(t) ? roman(nmb) : String(nmb);
          bullet = /ParenBoth/.test(t) ? '(' + fmt + ')' : /ParenR/.test(t) ? fmt + ')' : /Plain/.test(t) ? fmt : fmt + '.';
        } else if (buChar) bullet = buChar.getAttribute('char') || '•';
      }
      Object.keys(autoNum).forEach((k) => { if (+k.split(':')[0] > lvl) delete autoNum[k]; });
      if (bullet) {
        const bc = pe('buClr'), bs = pe('buSzPct');
        const b = h('span', { class: 'pe-bu', contenteditable: 'false' }, bullet + ' ');
        const st = runStyle(runs[0] && EL(runs[0], 'rPr'));
        Object.assign(b.style, { fontSize: st.fontSize, color: (bc && colorOf(bc, theme)) || st.color });
        if (bs) b.style.fontSize = (parseFloat(st.fontSize) * +bs.getAttribute('val') / 100000).toFixed(2) + 'px';
        const buFont = pe('buFont'); if (buFont && /wingdings|symbol/i.test(buFont.getAttribute('typeface') || '')) b.textContent = '• ';
        para.appendChild(b);
      }
      for (const r of runs) {
        if (r.localName === 'br') { para.appendChild(h('br')); continue; }
        const t = EL(r, 't');
        const span = h('span', { style: runStyle(EL(r, 'rPr')) }, t ? t.textContent : '');
        para.appendChild(span);
      }
      if (!runs.length || !hasText) {
        const st = runStyle(endPr);
        para.style.fontSize = st.fontSize;
        if (!runs.length) para.appendChild(h('br'));
      } else para.style.fontSize = (firstSize * 12700 * S).toFixed(2) + 'px';
      inner.appendChild(para);
    });
    outer.appendChild(inner);
    if (ctx.editable && !ctx.decor) { inner.contentEditable = 'true'; inner.spellcheck = true; inner.classList.add('pe-edit'); }
    return outer;
  }
  function roman(n) { const v = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]; let s = ''; for (const [k, l] of v) while (n >= k) { s += l; n -= k; } return s; }
  function drawTable(ctx, tbl) {
    const S = ctx.scale, theme = ctx.slide.theme;
    const grid = K.findAll(EL(tbl, 'tblGrid'), 'gridCol').map((g) => +g.getAttribute('w') * S);
    const t = h('table', { class: 'pe-table' });
    t.appendChild(h('colgroup', null, grid.map((w) => h('col', { style: { width: w + 'px' } }))));
    const tp = EL(tbl, 'tblPr'), firstRow = tp && tp.getAttribute('firstRow') === '1', band = tp && tp.getAttribute('bandRow') === '1';
    const accent = '#' + (theme.colors.accent1 || '4472C4');
    ELS(tbl, 'tr').forEach((tr, ri) => {
      const row = h('tr', { style: { height: +tr.getAttribute('h') * S + 'px' } });
      for (const tc of ELS(tr, 'tc')) {
        if (tc.getAttribute('hMerge') === '1' || tc.getAttribute('vMerge') === '1') continue;
        const cell = h('td');
        if (tc.getAttribute('gridSpan')) cell.colSpan = +tc.getAttribute('gridSpan');
        if (tc.getAttribute('rowSpan')) cell.rowSpan = +tc.getAttribute('rowSpan');
        const tcPr = EL(tc, 'tcPr');
        let fill = fillOf(tcPr, theme);
        if (fill == null && firstRow && ri === 0) { fill = accent; cell.style.color = '#fff'; cell.style.fontWeight = '700'; }
        else if (fill == null && band && ri % 2 === 1) fill = 'color-mix(in srgb,' + accent + ' 18%, #fff)';
        if (fill) cell.style.background = fill;
        const txb = EL(tc, 'txBody');
        cell.textContent = txb ? ELS(txb, 'p').map((p) => ELS(p).filter((r) => r.localName === 'r' || r.localName === 'fld').map((r) => (EL(r, 't') || { textContent: '' }).textContent).join('')).join('\n') : '';
        const r0 = txb && K.find(txb, 'rPr'), sz = r0 && r0.getAttribute('sz') ? +r0.getAttribute('sz') / 100 : 18;
        cell.style.fontSize = (sz * 12700 * S).toFixed(2) + 'px';
        if (r0 && r0.getAttribute('b') === '1') cell.style.fontWeight = '700';
        const col = r0 && colorOf(EL(r0, 'solidFill'), theme); if (col) cell.style.color = col;
        row.appendChild(cell);
      }
      t.appendChild(row);
    });
    return t;
  }
  function notesText(model, slide) {
    if (!slide.notes) return '';
    const d = part(model, slide.notes); if (!d) return '';
    const sp = K.findAll(d, 'sp').find((s) => { const ph = phOf(s); return ph && ph.type === 'body'; });
    if (!sp) return '';
    return ELS(EL(sp, 'txBody'), 'p').map((p) => ELS(p).map((r) => (r.localName === 'br' ? '\n' : r.localName === 'r' || r.localName === 'fld' ? (EL(r, 't') || { textContent: '' }).textContent : '')).join('')).join('\n').trim();
  }
  function slideTitle(slide) {
    for (const sp of K.findAll(slide.doc, 'sp')) { const ph = phOf(sp); if (ph && normType(ph.type) === 'title') { const t = K.findAll(sp, 't').map((x) => x.textContent).join('').trim(); if (t) return t; } }
    const t = K.findAll(slide.doc, 't').map((x) => x.textContent).join(' ').trim();
    return t.slice(0, 60);
  }

  /* ------------------------------------------------------------ *
   * Writing text back
   * ------------------------------------------------------------ */
  /** Paragraphs typed in an edit box: [[pieces]] where a piece is text or '\n' for a line break. */
  function readEdited(inner) {
    const paras = [];
    let cur = null;
    const push = () => { cur = []; paras.push(cur); };
    const walk = (node, top) => {
      for (const n of Array.from(node.childNodes)) {
        if (n.nodeType === 3) { if (!cur) push(); cur.push(n.data.replace(/ /g, ' ')); continue; }
        if (n.nodeType !== 1) continue;
        if (n.classList && n.classList.contains('pe-bu')) continue;
        if (n.tagName === 'BR') { if (!cur) push(); cur.push('\n'); continue; }
        if (/^(P|DIV|LI)$/.test(n.tagName)) { push(); walk(n, false); cur = null; continue; }
        walk(n, top);
      }
    };
    walk(inner, true);
    return paras.map((p) => { const s = p.join(''); return s.replace(/\n$/, ''); });
  }
  /** Text of an original <a:p>, with line breaks as \n, and its pieces. */
  function pieces(p) {
    const out = [];
    for (const r of ELS(p)) {
      if (r.localName === 'br') out.push({ text: '\n', el: r });
      else if (r.localName === 'r' || r.localName === 'fld') { const t = EL(r, 't'); out.push({ text: t ? t.textContent : '', el: r }); }
    }
    return out;
  }
  /** Rewrite one <a:p> so its text becomes `text`, keeping the formatting of the parts that did not change. */
  function setParaText(doc, p, text) {
    const old = pieces(p), oldText = old.map((x) => x.text).join('');
    if (oldText === text) return false;
    let pre = 0; while (pre < oldText.length && pre < text.length && oldText[pre] === text[pre]) pre++;
    let suf = 0; while (suf < oldText.length - pre && suf < text.length - pre && oldText[oldText.length - 1 - suf] === text[text.length - 1 - suf]) suf++;
    const mid = text.slice(pre, text.length - suf);
    // the run whose look the new text takes: the one where the change starts
    let acc = 0, styleRun = null;
    for (const x of old) { if (x.el.localName !== 'br' && (acc + x.text.length > pre || !styleRun)) { styleRun = x.el; if (acc + x.text.length > pre) break; } acc += x.text.length; }
    if (!styleRun) { const r = old.find((x) => x.el.localName !== 'br'); styleRun = r ? r.el : null; }
    const rPrTemplate = styleRun ? EL(styleRun, 'rPr') : EL(p, 'endParaRPr');
    const A = NS.a;
    const mkRun = (s) => {
      const r = doc.createElementNS(A, 'a:r');
      if (rPrTemplate) { const rp = doc.createElementNS(A, 'a:rPr'); for (const at of Array.from(rPrTemplate.attributes)) if (!/^(dirty|err|smtClean)$/.test(at.localName)) rp.setAttribute(at.name, at.value); for (const c of ELS(rPrTemplate)) rp.appendChild(c.cloneNode(true)); r.appendChild(rp); }
      const t = doc.createElementNS(A, 'a:t'); t.textContent = s; r.appendChild(t); return r;
    };
    const mkBr = () => { const b = doc.createElementNS(A, 'a:br'); if (rPrTemplate) { const rp = doc.createElementNS(A, 'a:rPr'); for (const at of Array.from(rPrTemplate.attributes)) rp.setAttribute(at.name, at.value); b.appendChild(rp); } return b; };
    const emit = (s) => { const out = []; s.split('\n').forEach((seg, i) => { if (i) out.push(mkBr()); if (seg) out.push(mkRun(seg)); }); return out; };
    // keep runs in the prefix and suffix, cut at the edges
    const keep = (from, to) => {
      const out = []; let pos = 0;
      for (const x of old) {
        const a = pos, b = pos + x.text.length; pos = b;
        if (b <= from || a >= to) continue;
        if (x.el.localName === 'br') { out.push(x.el.cloneNode(true)); continue; }
        if (a >= from && b <= to) { out.push(x.el.cloneNode(true)); continue; }
        const c = x.el.cloneNode(true), t = EL(c, 't');
        if (x.el.localName === 'fld') { const r = doc.createElementNS(A, 'a:r'); const rp = EL(c, 'rPr'); if (rp) r.appendChild(rp); r.appendChild(t || doc.createElementNS(A, 'a:t')); out.push(r); (r.lastChild).textContent = x.text.slice(Math.max(0, from - a), Math.min(x.text.length, to - a)); continue; }
        t.textContent = x.text.slice(Math.max(0, from - a), Math.min(x.text.length, to - a));
        out.push(c);
      }
      return out;
    };
    const fresh = keep(0, pre).concat(emit(mid), keep(oldText.length - suf, oldText.length));
    for (const x of old) p.removeChild(x.el);
    const end = EL(p, 'endParaRPr');
    for (const n of fresh) p.insertBefore(n, end);
    for (const t of K.findAll(p, 't')) if (/^\s|\s$/.test(t.textContent)) t.setAttribute('xml:space', 'preserve');
    return true;
  }
  /** Put the edited paragraphs of one shape back into its <p:txBody>. */
  function applyShapeText(doc, txBody, texts) {
    const ps = ELS(txBody, 'p');
    let changed = false;
    const A = NS.a;
    texts.forEach((text, i) => {
      let p = ps[i];
      if (!p) {
        const tmpl = ps[ps.length - 1] || null;
        p = doc.createElementNS(A, 'a:p');
        if (tmpl) { const pPr = EL(tmpl, 'pPr'); if (pPr) p.appendChild(pPr.cloneNode(true)); const r = ELS(tmpl).find((x) => x.localName === 'r'); if (r) { const rr = r.cloneNode(true); EL(rr, 't').textContent = ''; p.appendChild(rr); } const e = EL(tmpl, 'endParaRPr'); if (e) p.appendChild(e.cloneNode(true)); }
        txBody.appendChild(p); ps.push(p); changed = true;
      }
      if (setParaText(doc, p, text)) changed = true;
    });
    for (let i = texts.length; i < ps.length; i++) { txBody.removeChild(ps[i]); changed = true; }
    if (!ELS(txBody, 'p').length) { txBody.appendChild(doc.createElementNS(A, 'a:p')); }
    return changed;
  }
  /** The shapes of a slide in drawing order, the same order drawTree numbers them. */
  function slideShapes(doc) {
    const out = [];
    for (const el of ELS(K.find(doc, 'spTree'))) {
      if (el.localName === 'AlternateContent') { const fb = EL(el, 'Fallback') || EL(el, 'Choice'); for (const x of ELS(fb)) if (/^(sp|pic|graphicFrame|cxnSp)$/.test(x.localName)) out.push(x); continue; }
      if (/^(sp|pic|graphicFrame|cxnSp|grpSp)$/.test(el.localName)) out.push(el);
    }
    return out;
  }

  /* ------------------------------------------------------------ *
   * Saving: slides, their order and text
   * ------------------------------------------------------------ */
  async function writePptx(model) {
    const fflate = await PW.lib('fflate');
    const files = Object.assign({}, model.files);
    const presPath = 'ppt/presentation.xml', relPath = 'ppt/_rels/presentation.xml.rels';
    const pres = K.xml(files, presPath), relDoc = K.xml(files, relPath);
    const lst = K.find(pres, 'sldIdLst');
    const keepIds = new Set(model.slides.map((s) => s.id));
    // slides that were removed
    for (const el of K.findAll(lst, 'sldId')) {
      if (keepIds.has(el.getAttribute('id'))) continue;
      const rid = el.getAttributeNS(NS.r, 'id'), r = K.rels(files, presPath)[rid];
      lst.removeChild(el);
      for (const rel of Array.from(relDoc.getElementsByTagName('Relationship'))) if (rel.getAttribute('Id') === rid) rel.parentNode.removeChild(rel);
      if (r) removeSlidePart(files, r.target);
      for (const x of K.findAll(pres, 'sldId')) if (x.namespaceURI !== NS.p && x.getAttribute('id') === el.getAttribute('id')) x.parentNode.removeChild(x); // sections
      for (const x of K.findAll(pres, 'sld')) if (x.getAttributeNS(NS.r, 'id') === rid) x.parentNode.removeChild(x); // custom shows
    }
    // new slides (copies) and the order
    let nextRel = 1; const usedRel = new Set(Array.from(relDoc.getElementsByTagName('Relationship')).map((r) => r.getAttribute('Id')));
    const newRel = () => { while (usedRel.has('rId' + nextRel)) nextRel++; usedRel.add('rId' + nextRel); return 'rId' + nextRel; };
    const byId = {}; for (const el of K.findAll(lst, 'sldId')) byId[el.getAttribute('id')] = el;
    for (const s of model.slides) {
      if (byId[s.id]) continue;
      const rid = newRel();
      const rel = relDoc.createElementNS('http://schemas.openxmlformats.org/package/2006/relationships', 'Relationship');
      rel.setAttribute('Id', rid); rel.setAttribute('Type', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide'); rel.setAttribute('Target', s.path.replace(/^ppt\//, ''));
      relDoc.documentElement.appendChild(rel);
      const el = pres.createElementNS(NS.p, 'p:sldId'); el.setAttribute('id', s.id); el.setAttributeNS(NS.r, 'r:id', rid);
      byId[s.id] = el;
      K.contentTypes(files, {}, { [s.path]: 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml' });
      // put the copy into the same section as its original
      if (s.copyOf) for (const x of K.findAll(pres, 'sldId')) if (x.namespaceURI !== NS.p && x.getAttribute('id') === s.copyOf) { const c = x.cloneNode(false); c.setAttribute('id', s.id); x.parentNode.insertBefore(c, x.nextSibling); }
    }
    for (const s of model.slides) lst.appendChild(byId[s.id]);
    // section lists follow the new order where they can
    for (const sec of K.findAll(pres, 'sldIdLst').filter((x) => x.namespaceURI !== NS.p)) {
      const items = ELS(sec, 'sldId'); const pos = (x) => model.slides.findIndex((s) => s.id === x.getAttribute('id'));
      items.sort((a, b) => pos(a) - pos(b)).forEach((x) => sec.appendChild(x));
    }
    files[presPath] = K.enc(K.ser(pres));
    files[relPath] = K.enc(K.ser(relDoc));
    for (const s of model.slides) if (s.dirty || s.isNew) files[s.path] = K.enc(K.ser(s.doc));
    const app = files['docProps/app.xml'] && K.dec(files['docProps/app.xml']);
    if (app) files['docProps/app.xml'] = K.enc(app.replace(/<Slides>\d+<\/Slides>/, '<Slides>' + model.slides.length + '</Slides>').replace(/<HiddenSlides>\d+<\/HiddenSlides>/, '<HiddenSlides>' + model.slides.filter((s) => s.hidden).length + '</HiddenSlides>'));
    return fflate.zipSync(files, { level: 6 });
  }
  function removeSlidePart(files, p) {
    const rp = p.replace(/[^/]*$/, '') + '_rels/' + p.replace(/^.*\//, '') + '.rels';
    const notes = Object.values(K.rels(files, p)).filter((r) => r.type === 'notesSlide').map((r) => r.target);
    for (const n of notes) { if (!files[n]) continue; const nr = n.replace(/[^/]*$/, '') + '_rels/' + n.replace(/^.*\//, '') + '.rels'; delete files[n]; delete files[nr]; K.contentTypes(files, {}, { [n]: null }); }
    // other slides may link to this one with a hyperlink; those links are left pointing at nothing, which PowerPoint ignores
    delete files[p]; delete files[rp];
    K.contentTypes(files, {}, { [p]: null });
  }
  function duplicateSlide(model, index) {
    const src = model.slides[index];
    let n = 1; while (model.files['ppt/slides/slide' + n + '.xml'] || model.slides.some((s) => s.path === 'ppt/slides/slide' + n + '.xml')) n++;
    const p = 'ppt/slides/slide' + n + '.xml';
    const doc = new DOMParser().parseFromString(K.ser(src.doc), 'application/xml');
    model.files[p] = K.enc(K.ser(doc));
    const srcRels = src.path.replace(/[^/]*$/, '') + '_rels/' + src.path.replace(/^.*\//, '') + '.rels';
    if (model.files[srcRels]) model.files['ppt/slides/_rels/slide' + n + '.xml.rels'] = K.enc(K.dec(model.files[srcRels]).replace(/<Relationship\b[^>]*\/notesSlide"[^>]*\/>/g, '').replace(/<Relationship\b[^>]*notesSlide[^>]*\/>/g, ''));
    let id = 256; for (const s of model.slides) id = Math.max(id, +s.id + 1);
    const pres = K.xml(model.files, 'ppt/presentation.xml'); for (const x of K.findAll(pres, 'sldId')) id = Math.max(id, +x.getAttribute('id') + 1);
    const s = { id: String(id), path: p, isNew: true, copyOf: src.copyOf || src.id };
    model.cache[p] = doc;
    loadSlide(model, s);
    model.slides.splice(index + 1, 0, s);
    return s;
  }
  function addTextBox(model, slide) {
    const doc = slide.doc, tree = K.find(doc, 'spTree');
    let id = 2; for (const c of K.findAll(tree, 'cNvPr')) id = Math.max(id, +c.getAttribute('id') + 1);
    const w = Math.round(model.W * 0.5), hh = Math.round(model.H * 0.12), x = Math.round((model.W - w) / 2), y = Math.round((model.H - hh) / 2);
    const xmlStr = '<p:sp xmlns:p="' + NS.p + '" xmlns:a="' + NS.a + '"><p:nvSpPr><p:cNvPr id="' + id + '" name="Text box ' + id + '"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="' + x + '" y="' + y + '"/><a:ext cx="' + w + '" cy="' + hh + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" rtlCol="0"><a:spAutoFit/></a:bodyPr><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="2400" dirty="0"/><a:t>New text</a:t></a:r></a:p></p:txBody></p:sp>';
    const frag = new DOMParser().parseFromString(xmlStr, 'application/xml').documentElement;
    const node = doc.importNode(frag, true);
    const ext = EL(tree, 'extLst');
    tree.insertBefore(node, ext);
    slide.dirty = true;
  }

  /* ------------------------------------------------------------ *
   * The tool
   * ------------------------------------------------------------ */
  PW.addStyle('powerpoint-editor', `
.pe-list{display:flex;flex-direction:column;gap:18px;align-items:center}
.pe-item{width:100%;display:flex;flex-direction:column;gap:6px;align-items:stretch}
.pe-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font:600 13px var(--font);color:var(--muted)}
.pe-head .pe-num{min-width:26px;color:var(--ink-2)}
.pe-head .pe-t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pe-frame{position:relative;width:100%;overflow:hidden;border-radius:10px;box-shadow:var(--sh-1);border:1px solid var(--line);background:#fff}
.pe-frame.cur{outline:2.5px solid var(--sky);outline-offset:2px}
.pe-scale{position:absolute;left:0;top:0;transform-origin:0 0}
.pe-slide{position:relative;overflow:hidden;color:#000}
.pe-shape{position:absolute;box-sizing:border-box}
.pe-shape img{width:100%;height:100%;display:block;object-fit:fill;user-select:none;-webkit-user-select:none}
.pe-missing{background:repeating-linear-gradient(45deg,#f2f2f2 0 10px,#e9e9e9 10px 20px);display:flex;align-items:center;justify-content:center;color:#777;font:600 14px var(--font)}
.pe-text{position:absolute;inset:0;display:flex;flex-direction:column;box-sizing:border-box;overflow:visible;word-wrap:break-word}
.pe-tx{outline:none;min-height:1em}
.pe-p{margin:0;line-height:1.2}
.pe-edit{cursor:text;border-radius:3px}
.pe-edit:hover{box-shadow:0 0 0 1px rgba(47,111,168,.45)}
.pe-edit:focus{box-shadow:0 0 0 2px #2f6fa8;background:rgba(255,255,255,.04)}
.pe-table{border-collapse:collapse;width:100%;height:100%;table-layout:fixed}
.pe-table td{border:1px solid rgba(0,0,0,.25);padding:2px 6px;white-space:pre-wrap;vertical-align:top;overflow:hidden}
.pe-notes{font:13px/1.45 var(--font);color:var(--ink-2);background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:8px 12px;white-space:pre-wrap}
.pe-hidden{opacity:.55}
.pe-show{position:fixed;inset:0;z-index:1000;background:#000;display:flex;align-items:center;justify-content:center;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.pe-show .pe-frame{border:0;border-radius:0;box-shadow:none;outline:0}
.pe-show-bar{position:fixed;right:12px;bottom:12px;display:flex;gap:8px;align-items:center;color:#ddd;font:600 13px var(--font);opacity:.7}
.pe-show-bar button{background:rgba(255,255,255,.14);color:#fff;border:0;border-radius:9px;padding:8px 12px;font:inherit;cursor:pointer}
`);

  function mountEditor(root, readOnly) {
    let sh, model = null, viewOnly = !!readOnly, cur = 0, listEl, factsEl, saveRow, modeBtn, toolbar, showEl = null;
    const frames = [];
    const unguard = K.guard(() => model && model.dirty && !viewOnly);

    function fit(frame) {
      const w = frame.clientWidth || BASE_W, k = w / BASE_W;
      frame.style.height = Math.round(model.H * (BASE_W / model.W) * k) + 'px';
      const inner = frame.firstChild; if (inner) inner.style.transform = 'scale(' + k + ')';
    }
    function frameFor(i) {
      const s = model.slides[i], scale = BASE_W / model.W;
      const frame = h('div', { class: 'pe-frame' + (i === cur ? ' cur' : '') + (s.hidden ? ' pe-hidden' : '') });
      frame.appendChild(h('div', { class: 'pe-scale' }, renderSlide(model, s, scale, !viewOnly)));
      frame.addEventListener('focusin', () => setCur(i));
      frame.addEventListener('click', () => setCur(i));
      frame.addEventListener('input', () => { s.pending = true; model.dirty = true; paintFacts(); });
      frame.addEventListener('focusout', () => commit(i));
      frame.addEventListener('paste', (e) => { const t = e.clipboardData && e.clipboardData.getData('text/plain'); if (t == null) return; e.preventDefault(); document.execCommand('insertText', false, t); });
      frame.addEventListener('keydown', (e) => { if (e.key === 'Escape') e.target.blur && e.target.blur(); });
      return frame;
    }
    function render() {
      PW.clear(listEl); frames.length = 0;
      model.slides.forEach((s, i) => {
        const item = h('div', { class: 'pe-item' });
        const head = h('div', { class: 'pe-head' }, h('span', { class: 'pe-num' }, String(i + 1)), h('span', { class: 'pe-t' }, slideTitle(s) + (s.hidden ? ' (hidden)' : '')));
        if (!viewOnly) head.append(
          K.tb('arrow-up', 'Move slide up', () => move(i, -1), { disabled: i === 0 }),
          K.tb('arrow-down', 'Move slide down', () => move(i, 1), { disabled: i === model.slides.length - 1 }),
          K.tb('copy', 'Duplicate slide', () => { commitAll(); duplicateSlide(model, i); model.dirty = true; cur = i + 1; render(); }),
          K.tb('trash-2', 'Delete slide', () => { if (model.slides.length < 2) { PW.toast('A presentation needs at least one slide.', 'info'); return; } if (!confirm('Delete slide ' + (i + 1) + '?')) return; commitAll(); model.slides.splice(i, 1); model.dirty = true; cur = Math.min(cur, model.slides.length - 1); render(); }));
        const frame = frameFor(i);
        frames.push(frame);
        item.append(head, frame);
        const notes = notesText(model, s);
        if (notes) item.appendChild(h('div', { class: 'pe-notes', 'aria-label': 'Speaker notes' }, notes));
        listEl.appendChild(item);
      });
      requestAnimationFrame(() => frames.forEach(fit));
      paintFacts();
    }
    function setCur(i) { if (cur === i) return; cur = i; frames.forEach((f, k) => f.classList.toggle('cur', k === i)); }
    function move(i, d) { const j = i + d; if (j < 0 || j >= model.slides.length) return; commitAll(); const [s] = model.slides.splice(i, 1); model.slides.splice(j, 0, s); model.dirty = true; cur = j; render(); }
    function commit(i) {
      const s = model.slides[i], frame = frames[i];
      if (!s || !frame || !s.pending) return;
      s.pending = false;
      const shapes = slideShapes(s.doc);
      for (const node of frame.querySelectorAll('.pe-shape[data-idx]')) {
        const ed = node.querySelector('.pe-edit'); if (!ed) continue;
        const sp = shapes[+node.dataset.idx], tx = sp && EL(sp, 'txBody'); if (!tx) continue;
        if (applyShapeText(s.doc, tx, readEdited(ed))) s.dirty = true;
      }
    }
    function commitAll() { model.slides.forEach((s, i) => commit(i)); }
    function paintFacts() {
      if (!model || !factsEl) return;
      const hidden = model.slides.filter((s) => s.hidden).length, withNotes = model.slides.filter((s) => s.notes).length;
      PW.clear(factsEl).append(
        h('div', null, h('b', null, model.name)),
        h('div', null, K.plural(model.slides.length, 'slide') + (hidden ? ', ' + hidden + ' hidden' : '') + (withNotes ? ' · ' + withNotes + ' with speaker notes' : '')),
        h('div', null, (model.W / model.H > 1.5 ? 'Widescreen (16:9)' : model.W / model.H > 1.2 ? 'Standard (4:3)' : 'Custom size')),
        model.dirty ? h('div', { style: { color: 'var(--persimmon-ink)' } }, 'Unsaved changes') : null);
    }
    async function save() {
      if (!model) return null;
      commitAll();
      try {
        const bytes = await writePptx(model);
        const name = model.base + '.pptx', blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
        PW.download(blob, name);
        model.dirty = false; paintFacts();
        return { blob, name };
      } catch (e) { PW.toast(e.message || 'The file could not be saved.', 'error'); return null; }
    }
    function present(start) {
      if (!model || showEl) return;
      commitAll();
      let i = Math.max(0, start || 0);
      const visible = () => model.slides.map((s, k) => k).filter((k) => !model.slides[k].hidden);
      const order = visible(); if (!order.length) return;
      let pos = Math.max(0, order.indexOf(i)); if (pos < 0) pos = 0;
      const stage = h('div', { class: 'pe-frame' });
      const counter = h('span');
      const close = () => { document.removeEventListener('keydown', onKey); window.removeEventListener('resize', layout); if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); showEl.remove(); showEl = null; };
      const bar = h('div', { class: 'pe-show-bar' }, counter, h('button', { type: 'button', onClick: (e) => { e.stopPropagation(); close(); } }, 'Exit'));
      showEl = h('div', { class: 'pe-show', role: 'dialog', 'aria-label': 'Slide show' }, stage, bar);
      const layout = () => { const k = Math.min(window.innerWidth / BASE_W, window.innerHeight / (model.H * BASE_W / model.W)); stage.style.width = BASE_W * k + 'px'; stage.style.height = model.H * BASE_W / model.W * k + 'px'; if (stage.firstChild) stage.firstChild.style.transform = 'scale(' + k + ')'; };
      const show = () => { PW.clear(stage).appendChild(h('div', { class: 'pe-scale' }, renderSlide(model, model.slides[order[pos]], BASE_W / model.W, false))); counter.textContent = (pos + 1) + ' / ' + order.length; layout(); };
      const go = (d) => { const n = pos + d; if (n < 0) return; if (n >= order.length) { close(); return; } pos = n; show(); };
      const onKey = (e) => { if (/^(ArrowRight|ArrowDown|PageDown| |Enter)$/.test(e.key)) { e.preventDefault(); go(1); } else if (/^(ArrowLeft|ArrowUp|PageUp|Backspace)$/.test(e.key)) { e.preventDefault(); go(-1); } else if (e.key === 'Escape') close(); else if (e.key === 'Home') { pos = 0; show(); } else if (e.key === 'End') { pos = order.length - 1; show(); } };
      showEl.addEventListener('click', (e) => { if (e.target.closest('.pe-show-bar')) return; go(e.clientX < window.innerWidth / 3 ? -1 : 1); });
      let sx = null; showEl.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
      showEl.addEventListener('touchend', (e) => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 50) { e.preventDefault(); go(dx < 0 ? 1 : -1); } });
      document.addEventListener('keydown', onKey); window.addEventListener('resize', layout);
      document.body.appendChild(showEl);
      if (showEl.requestFullscreen) showEl.requestFullscreen().catch(() => {});
      show();
    }
    function setMode(ro) {
      if (model) commitAll();
      viewOnly = ro;
      if (toolbar) toolbar.hidden = ro;
      if (modeBtn) PW.clear(modeBtn).append(PW.icon(ro ? 'pencil' : 'eye', 16), h('span', null, ro ? 'Edit this presentation' : 'Read only'));
      if (saveRow) saveRow.hidden = ro && !(model && model.dirty);
      if (model) render();
    }

    const api = {
      get model() { return model; }, save, present, setMode, commitAll,
      duplicate: (i) => { commitAll(); duplicateSlide(model, i); model.dirty = true; render(); },
      remove: (i) => { commitAll(); model.slides.splice(i, 1); model.dirty = true; render(); },
      move, addText: () => { commitAll(); addTextBox(model, model.slides[cur]); model.dirty = true; render(); },
      get frames() { return frames; },
      load: (f, s) => sh.load(f, s),
    };
    sh = PW.shell(root, {
      mode: 'file', accept: ACCEPT, stage: false, icon: 'presentation', panelTitle: 'Presentation', wide: true,
      title: viewOnly ? 'Drop a PowerPoint to look through it' : 'Drop a PowerPoint to edit it',
      hint: '.pptx files. Opened here in your browser and never uploaded. Works offline.',
      sample: { name: 'Sample presentation' },
      onReady(s) {
        toolbar = h('div', { class: 'ok-toolbar', role: 'toolbar', 'aria-label': 'Presentation' },
          K.tb('type', 'Add a text box to the selected slide', () => api.addText()),
          K.tb('copy', 'Duplicate the selected slide', () => api.duplicate(cur)), K.sep(),
          K.tb('play', 'Present from the selected slide', () => present(cur)));
        listEl = h('div', { class: 'pe-list', 'data-output': '' });
        s.main.appendChild(h('div', { class: 'ok-wrap' }, toolbar, listEl));
        factsEl = h('div', { class: 'ok-facts' });
        s.panelBody.append(factsEl,
          h('button', { type: 'button', class: 'btn btn-block', onClick: () => present(viewOnly ? 0 : cur) }, PW.icon('play', 16), h('span', null, viewOnly ? 'Present' : 'Present from the selected slide')),
          h('p', { class: 'ok-note' }, viewOnly ? 'In the slide show, tap the right side or press the arrow keys to go forward, and the left side to go back.' : 'Tap any text on a slide to change it. Use the buttons above each slide to move, duplicate or delete it.'),
          h('p', { class: 'ok-note' }, 'Charts and diagrams are shown as grey boxes here, but they stay in the file. Animations, transitions and notes are kept when you save.'));
        saveRow = h('div', { class: 'ok-saves' }, h('button', { type: 'button', class: 'btn btn-primary btn-block', onClick: save }, PW.icon('download', 18), h('span', null, 'Save as PowerPoint (.pptx)')));
        modeBtn = h('button', { type: 'button', class: 'btn btn-block', onClick: () => setMode(!viewOnly) });
        s.footer.append(h('div', { class: 'export ok-saves' }, h('div', { class: 'export-head' }, h('span', null, 'Save')), saveRow, modeBtn));
        setMode(viewOnly);
      },
      async onLoad(files) {
        const f = files[0]; if (!f) return;
        if (/\.ppt$/i.test(f.name)) { PW.toast('Old .ppt files can\'t be opened here. Save it as .pptx in PowerPoint, Keynote or LibreOffice first.', 'error'); sh.ws.reset.click(); return; }
        if (f.size > 200 * 1024 * 1024) { PW.toast('That file is too large (over 200 MB).', 'error'); sh.ws.reset.click(); return; }
        try {
          if (model) model.urls.forEach((u) => URL.revokeObjectURL(u));
          model = await readPptx(new Uint8Array(await f.arrayBuffer()));
          if (!model.slides.length) throw new Error('This presentation has no slides.');
          model.name = f.name; model.base = K.base(f.name); model.dirty = false; cur = 0;
          setMode(viewOnly);
        } catch (e) { PW.toast(e.message || 'This file could not be opened.', 'error'); model = null; sh.ws.reset.click(); }
      },
      onReset() { if (model) model.urls.forEach((u) => URL.revokeObjectURL(u)); model = null; if (listEl) PW.clear(listEl); },
    });
    const baseLoad = sh.load;
    sh.load = async (files, smp) => {
      if (smp) { try { files = [await samplePptx()]; } catch (e) { PW.toast(e.message, 'error'); return; } }
      return baseLoad(files, null);
    };
    const onResize = PW.debounce(() => { if (model) frames.forEach(fit); }, 120);
    window.addEventListener('resize', onResize);
    api.unmount = () => { unguard(); window.removeEventListener('resize', onResize); };
    api.isDirty = () => !!(model && model.dirty && !viewOnly); api.fileName = () => (model ? model.name || 'New presentation' : '');
    return api;
  }

  /** A small but complete .pptx (theme, master, two layouts, three slides), made here so the tool can be tried and tested. */
  async function samplePptx() {
    const fflate = await PW.lib('fflate'), u = (s) => K.enc(s);
    const hd = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    const ns = 'xmlns:a="' + NS.a + '" xmlns:r="' + NS.r + '" xmlns:p="' + NS.p + '"';
    const RT = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
    const rels = (list) => hd + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + list.map((r, i) => '<Relationship Id="rId' + (i + 1) + '" Type="' + RT + r[0] + '" Target="' + r[1] + '"/>').join('') + '</Relationships>';
    const grp = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>';
    const xf = (x, y, w, hh) => '<a:xfrm><a:off x="' + x + '" y="' + y + '"/><a:ext cx="' + w + '" cy="' + hh + '"/></a:xfrm>';
    const ph = (id, type, idx, box, body) => '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + type + ' ' + id + '"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph' + (type !== 'body' ? ' type="' + type + '"' : '') + (idx ? ' idx="' + idx + '"' : '') + '/></p:nvPr></p:nvSpPr><p:spPr>' + (box || '') + '</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>' + (body || '<a:p><a:endParaRPr lang="en-US"/></a:p>') + '</p:txBody></p:sp>';
    const r = (t, extra) => '<a:r><a:rPr lang="en-US"' + (extra || '') + '/><a:t>' + t + '</a:t></a:r>';
    const p = (inner, pPr) => '<a:p>' + (pPr || '') + inner + '</a:p>';
    const lvl = (n, sz, bu) => '<a:lvl' + n + 'pPr marL="' + (bu ? 228600 + (n - 1) * 457200 : 0) + '" indent="' + (bu ? -228600 : 0) + '">' + (bu ? '<a:spcBef><a:spcPts val="1000"/></a:spcBef><a:buFont typeface="Arial"/><a:buChar char="•"/>' : '<a:buNone/>') + '<a:defRPr sz="' + sz + '"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+' + (bu ? 'mn' : 'mj') + '-lt"/></a:defRPr></a:lvl' + n + 'pPr>';
    const theme = hd + '<a:theme ' + ns + ' name="PocketNimbus"><a:themeElements><a:clrScheme name="PocketNimbus"><a:dk1><a:srgbClr val="1F1C18"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="2B3A4A"/></a:dk2><a:lt2><a:srgbClr val="F4EFE6"/></a:lt2><a:accent1><a:srgbClr val="2F6FA8"/></a:accent1><a:accent2><a:srgbClr val="E0552E"/></a:accent2><a:accent3><a:srgbClr val="3E8E63"/></a:accent3><a:accent4><a:srgbClr val="D9A233"/></a:accent4><a:accent5><a:srgbClr val="7A5BA6"/></a:accent5><a:accent6><a:srgbClr val="4A9DB5"/></a:accent6><a:hlink><a:srgbClr val="2F6FA8"/></a:hlink><a:folHlink><a:srgbClr val="7A5BA6"/></a:folHlink></a:clrScheme><a:fontScheme name="PocketNimbus"><a:majorFont><a:latin typeface="Calibri Light"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="PocketNimbus"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>';
    const W = 12192000, H = 6858000;
    const master = hd + '<p:sldMaster ' + ns + '><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>' + grp +
      '<p:sp><p:nvSpPr><p:cNvPr id="7" name="Band"/><p:cNvSpPr/><p:nvPr userDrawn="1"/></p:nvSpPr><p:spPr>' + xf(0, H - 228600, W, 228600) + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:schemeClr val="accent1"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>' +
      ph(2, 'title', null, xf(838200, 365125, 10515600, 1325563), '<a:p><a:r><a:rPr lang="en-US"/><a:t>Title</a:t></a:r></a:p>') + ph(3, 'body', '1', xf(838200, 1825625, 10515600, 4351338), '<a:p><a:r><a:rPr lang="en-US"/><a:t>Text</a:t></a:r></a:p>') +
      '</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/><p:sldLayoutId id="2147483650" r:id="rId2"/></p:sldLayoutIdLst>' +
      '<p:txStyles><p:titleStyle>' + lvl(1, 4400) + '</p:titleStyle><p:bodyStyle>' + lvl(1, 2800, 1) + lvl(2, 2400, 1) + '</p:bodyStyle><p:otherStyle><a:defPPr><a:defRPr lang="en-US"/></a:defPPr></p:otherStyle></p:txStyles></p:sldMaster>';
    const layout = (type, name, shapes) => hd + '<p:sldLayout ' + ns + ' type="' + type + '" preserve="1"><p:cSld name="' + name + '"><p:spTree>' + grp + shapes + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>';
    const lay1 = layout('title', 'Title Slide', ph(2, 'ctrTitle', null, xf(1524000, 1122363, 9144000, 2387600), '<a:p><a:pPr algn="ctr"/><a:endParaRPr lang="en-US"/></a:p>').replace('<a:lstStyle/>', '<a:lstStyle><a:lvl1pPr algn="ctr"><a:defRPr sz="6000"/></a:lvl1pPr></a:lstStyle>').replace('<a:bodyPr/>', '<a:bodyPr anchor="b"/>') + ph(3, 'subTitle', '1', xf(1524000, 3602038, 9144000, 1655762)).replace('<a:lstStyle/>', '<a:lstStyle><a:lvl1pPr marL="0" indent="0" algn="ctr"><a:buNone/><a:defRPr sz="2400"><a:solidFill><a:schemeClr val="accent2"/></a:solidFill></a:defRPr></a:lvl1pPr></a:lstStyle>'));
    const lay2 = layout('obj', 'Title and Content', ph(2, 'title') + ph(3, 'body', '1'));
    const slide = (shapes, bg) => hd + '<p:sld ' + ns + '><p:cSld>' + (bg || '') + '<p:spTree>' + grp + shapes + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>';
    const c = document.createElement('canvas'); c.width = 240; c.height = 160; const g = c.getContext('2d'); g.fillStyle = '#2f6fa8'; g.fillRect(0, 0, 240, 160); g.fillStyle = '#f4efe6'; g.beginPath(); g.arc(120, 80, 50, 0, Math.PI * 2); g.fill();
    const png = new Uint8Array(await (await PW.encode(c, 'png')).arrayBuffer());
    const s1 = slide(ph(2, 'ctrTitle', null, null, p(r('Quarterly update'))) + ph(3, 'subTitle', '1', null, p(r('Made with PocketNimbus'))));
    const s2 = slide(ph(2, 'title', null, null, p(r('What changed'))) + ph(3, 'body', '1', xf(838200, 1825625, 6400000, 4351338), p(r('Sales grew ') + r('12%', ' b="1"')) + p(r('Two new shops opened')) + p(r('Next: launch in March'), '<a:pPr lvl="1"/>')) +
      '<p:pic><p:nvPicPr><p:cNvPr id="4" name="Picture 4"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>' + xf(7600000, 2200000, 3600000, 2400000) + '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>');
    const cell = (t, b) => '<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="1800"' + (b ? ' b="1"' : '') + '/><a:t>' + t + '</a:t></a:r></a:p></a:txBody><a:tcPr/></a:tc>';
    const row = (cells, b) => '<a:tr h="457200">' + cells.map((x) => cell(x, b)).join('') + '</a:tr>';
    const s3 = slide(ph(2, 'title', null, null, p(r('Numbers'))) +
      '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="4" name="Table 4"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="838200" y="1900000"/><a:ext cx="6400000" cy="1371600"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid><a:gridCol w="3200000"/><a:gridCol w="3200000"/></a:tblGrid>' + row(['Shop', 'Sales'], 1) + row(['North', '$12,400']) + row(['South', '$9,800']) + '</a:tbl></a:graphicData></a:graphic></p:graphicFrame>' +
      '<p:sp><p:nvSpPr><p:cNvPr id="5" name="Badge"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>' + xf(8000000, 1900000, 2800000, 1371600) + '<a:prstGeom prst="roundRect"><a:avLst/></a:prstGeom><a:solidFill><a:schemeClr val="accent2"/></a:solidFill></p:spPr><p:txBody><a:bodyPr anchor="ctr"/><a:lstStyle/>' + p('<a:r><a:rPr lang="en-US" sz="2800" b="1"><a:solidFill><a:schemeClr val="bg1"/></a:solidFill></a:rPr><a:t>Up 12%</a:t></a:r>', '<a:pPr algn="ctr"/>') + '</p:txBody></p:sp>',
      '<p:bg><p:bgPr><a:solidFill><a:schemeClr val="bg2"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>');
    const CT = 'application/vnd.openxmlformats-officedocument.presentationml.';
    const files = {
      '[Content_Types].xml': u(hd + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/ppt/presentation.xml" ContentType="' + CT + 'presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="' + CT + 'slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="' + CT + 'slideLayout+xml"/><Override PartName="/ppt/slideLayouts/slideLayout2.xml" ContentType="' + CT + 'slideLayout+xml"/><Override PartName="/ppt/slides/slide1.xml" ContentType="' + CT + 'slide+xml"/><Override PartName="/ppt/slides/slide2.xml" ContentType="' + CT + 'slide+xml"/><Override PartName="/ppt/slides/slide3.xml" ContentType="' + CT + 'slide+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>'),
      '_rels/.rels': u(rels([['officeDocument', 'ppt/presentation.xml']])),
      'ppt/presentation.xml': u(hd + '<p:presentation ' + ns + ' saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="rId3"/><p:sldId id="257" r:id="rId4"/><p:sldId id="258" r:id="rId5"/></p:sldIdLst><p:sldSz cx="' + W + '" cy="' + H + '"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>'),
      'ppt/_rels/presentation.xml.rels': u(rels([['slideMaster', 'slideMasters/slideMaster1.xml'], ['theme', 'theme/theme1.xml'], ['slide', 'slides/slide1.xml'], ['slide', 'slides/slide2.xml'], ['slide', 'slides/slide3.xml']])),
      'ppt/theme/theme1.xml': u(theme),
      'ppt/slideMasters/slideMaster1.xml': u(master),
      'ppt/slideMasters/_rels/slideMaster1.xml.rels': u(rels([['slideLayout', '../slideLayouts/slideLayout1.xml'], ['slideLayout', '../slideLayouts/slideLayout2.xml'], ['theme', '../theme/theme1.xml']])),
      'ppt/slideLayouts/slideLayout1.xml': u(lay1), 'ppt/slideLayouts/slideLayout2.xml': u(lay2),
      'ppt/slideLayouts/_rels/slideLayout1.xml.rels': u(rels([['slideMaster', '../slideMasters/slideMaster1.xml']])),
      'ppt/slideLayouts/_rels/slideLayout2.xml.rels': u(rels([['slideMaster', '../slideMasters/slideMaster1.xml']])),
      'ppt/slides/slide1.xml': u(s1), 'ppt/slides/slide2.xml': u(s2), 'ppt/slides/slide3.xml': u(s3),
      'ppt/slides/_rels/slide1.xml.rels': u(rels([['slideLayout', '../slideLayouts/slideLayout1.xml']])),
      'ppt/slides/_rels/slide2.xml.rels': u(rels([['slideLayout', '../slideLayouts/slideLayout2.xml'], ['image', '../media/image1.png']])),
      'ppt/slides/_rels/slide3.xml.rels': u(rels([['slideLayout', '../slideLayouts/slideLayout2.xml']])),
      'ppt/media/image1.png': png,
    };
    return new File([fflate.zipSync(files)], 'sample-slides.pptx', { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
  }

  const ready = () => PW.loadScript(KIT).then(() => { K = PW.officeKit; });
  function define(id, readOnly) {
    PW.define(id, {
      mountWait: 800,
      mount(root) {
        const p = ready().then(() => { const w = !readOnly && root.classList && root.classList.contains('tool-root') ? K.appWindow(root, { id }) : null; const a = mountEditor(root, readOnly); if (w) w.bind(a); return a; });
        return { load: async (f, s) => (await p).load(f, s), ready: p, destroy: () => p.then((a) => a.unmount && a.unmount()) };
      },
      readPptx: (b) => ready().then(() => readPptx(b)), writePptx, samplePptx: () => ready().then(samplePptx),
      async selfTest(t) {
        await ready();
        const out = [];
        const root = h('div'); document.body.appendChild(root);
        const api = await PW.tools[id].mount(root).ready;
        await api.load(null, true);
        for (let k = 0; k < 60 && !api.model; k++) await t.sleep(100);
        const m = api.model;
        const n0 = m ? m.slides.length : 0;
        const allText = root.textContent;
        out.push({ name: 'UI: the sample presentation opens with every slide drawn', ok: n0 >= 2 && root.querySelectorAll('.pe-slide').length === n0 && root.querySelectorAll('.pe-shape').length > 2, info: n0 + ' slides, ' + root.querySelectorAll('.pe-shape').length + ' shapes' });
        out.push({ name: 'slide text, colours and pictures are shown', ok: allText.length > 20 && !!root.querySelector('.pe-shape img') && Array.from(root.querySelectorAll('.pe-shape')).some((x) => x.style.background), info: allText.slice(0, 120) });
        api.present(0);
        const show = document.querySelector('.pe-show');
        const presOk = !!show && /1 \/ /.test(show.textContent);
        if (show) show.querySelector('.pe-show-bar button').click();
        out.push({ name: 'UI: the slide show opens and closes', ok: presOk && !document.querySelector('.pe-show'), info: String(presOk) });
        if (readOnly) { out.push({ name: 'the viewer cannot be typed into', ok: !root.querySelector('.pe-edit'), info: '' }); root.remove(); return out; }
        // edit the first text paragraph of slide 1
        const ed = root.querySelector('.pe-frame .pe-edit');
        const firstP = ed && ed.querySelector('.pe-p');
        const before = firstP ? firstP.textContent.replace(/^[•\d.]+ /, '') : '';
        if (firstP) { const span = Array.from(firstP.querySelectorAll('span')).filter((x) => !x.classList.contains('pe-bu')).pop(); span.textContent += ' EDITED'; ed.dispatchEvent(new Event('input', { bubbles: true })); }
        api.duplicate(0); // also commits the edit
        api.move(2, -1);
        const ids = api.model.slides.map((s) => s.id);
        const removedTitle = slideTitle(api.model.slides[1]);
        api.remove(1);
        api.addText();
        const res = await api.save();
        const m2 = await PW.tools[id].readPptx(new Uint8Array(await res.blob.arrayBuffer()));
        const texts = m2.slides.map((s) => K.findAll(s.doc, 't').map((x) => x.textContent).join(''));
        out.push({ name: 'saving keeps edits, copies, order and deletions', ok: !!before && m2.slides.length === n0 && texts.filter((x) => x.includes(before + ' EDITED')).length === 2 && !m2.slides.some((x) => slideTitle(x) === removedTitle && removedTitle), info: m2.slides.length + ' slides; ' + texts.map((x) => x.slice(0, 50)).join(' | ') });
        const zipNames = Object.keys(m2.files);
        const ct = K.dec(m2.files['[Content_Types].xml']);
        const overrides = (ct.match(/PartName="\/ppt\/slides\/slide\d+\.xml"/g) || []).length;
        out.push({ name: 'the saved package lists exactly the slides it has', ok: overrides === m2.slides.length && zipNames.filter((x) => /^ppt\/slides\/slide\d+\.xml$/.test(x)).length === m2.slides.length && new Set(ids).size === ids.length, info: overrides + ' / ' + m2.slides.length });
        out.push({ name: 'an added text box is saved', ok: texts.some((x) => /New text/.test(x)), info: '' });
        root.remove();
        return out;
      },
    });
  }
  define('powerpoint-editor', false);
  define('powerpoint-viewer', true);
})(window.PW);
