/* Word Editor and Word Viewer: open a Word document (.docx), read it, edit it and save it back as .docx.
 * The file is unzipped and read here. Text, headings, bold, italic, underline, strikethrough, colours,
 * highlights, font sizes and fonts, alignment, lists, tables, pictures, links and page breaks can be edited.
 * When saving, everything the editor does not show (styles, page size and margins, headers and footers,
 * paragraph spacing, table borders, shapes, equations, footnotes) is carried over from the original file.
 * Nothing is uploaded. */
(function (PW) {
  'use strict';
  const h = (...a) => PW.h(...a);
  const KIT = 'tools/_office-kit.js';
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const NS = {
    w: W, r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    wp: 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',
    a: 'http://schemas.openxmlformats.org/drawingml/2006/main', pic: 'http://schemas.openxmlformats.org/drawingml/2006/picture',
  };
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
  const HL = { yellow: 'FFFF00', green: '00FF00', cyan: '00FFFF', magenta: 'FF00FF', blue: '0000FF', red: 'FF0000', darkBlue: '000080', darkCyan: '008080', darkGreen: '008000', darkMagenta: '800080', darkRed: '800000', darkYellow: '808000', darkGray: '808080', lightGray: 'C0C0C0', black: '000000', white: 'FFFFFF' };
  const ACCEPT = '.docx,.docm,.dotx,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  let K;

  const wv = (el, a) => (el ? (el.getAttributeNS(W, a || 'val') || el.getAttribute('w:' + (a || 'val'))) : null);
  const on = (el) => !!el && !/^(0|false|off|none)$/i.test(wv(el) || '');
  const wk = (el, name) => K.kids(el, name).filter((n) => n.namespaceURI === W);
  const wk1 = (el, name) => wk(el, name)[0] || null;

  /* ------------------------------------------------------------ *
   * Reading: .docx -> editable HTML
   * ------------------------------------------------------------ */
  async function readDocx(bytes) {
    const fflate = await PW.lib('fflate');
    let files;
    try { files = fflate.unzipSync(bytes); } catch (e) { throw new Error('This file is not a Word .docx document. If it is an older .doc file, open it in Word and save it as .docx first.'); }
    const main = mainPart(files);
    const doc = K.xml(files, main);
    if (!doc || !doc.documentElement || doc.documentElement.localName !== 'document') throw new Error('This file is not a Word .docx document, or it is damaged.');
    const rels = K.rels(files, main);

    // Styles: id -> { name, kind, rpr, numId, basedOn }
    const styles = {};
    const stDoc = K.xml(files, 'word/styles.xml');
    let defSize = 11, defFont = '';
    if (stDoc) {
      for (const s of K.findAll(stDoc, 'style')) {
        const id = wv(s, 'styleId'); if (!id) continue;
        const nm = (wv(wk1(s, 'name')) || id), lower = nm.toLowerCase();
        const ppr = wk1(s, 'pPr'), np = ppr ? wk1(ppr, 'numPr') : null;
        let kind = 'p';
        const hm = /^heading ([1-6])$/.exec(lower);
        if (hm) kind = 'h' + hm[1]; else if (lower === 'title') kind = 'title'; else if (lower === 'subtitle') kind = 'subtitle';
        else if (/quote/.test(lower)) kind = 'quote';
        styles[id] = { name: nm, type: wv(s, 'type'), kind, rpr: wk1(s, 'rPr'), numId: np ? wv(wk1(np, 'numId')) : null, ilvl: np ? +(wv(wk1(np, 'ilvl')) || 0) : 0, basedOn: wv(wk1(s, 'basedOn')) };
      }
      const dd = K.find(stDoc, 'rPrDefault');
      const sz = dd ? K.find(dd, 'sz') : null; if (sz) defSize = (+wv(sz) || 22) / 2;
      const rf = dd ? K.find(dd, 'rFonts') : null; if (rf) defFont = wv(rf, 'ascii') || '';
    }
    const styleKind = (id) => { let s = styles[id], g = 0; while (s && s.kind === 'p' && s.basedOn && g++ < 8) s = styles[s.basedOn]; return s ? s.kind : 'p'; };
    // Numbering: numId -> ilvl -> format
    const numFmt = {};
    const nb = K.xml(files, 'word/numbering.xml');
    if (nb) {
      const abs = {};
      for (const a of K.findAll(nb, 'abstractNum')) { const m = {}; wk(a, 'lvl').forEach((l) => { m[wv(l, 'ilvl')] = wv(wk1(l, 'numFmt')) || 'decimal'; }); abs[wv(a, 'abstractNumId')] = m; }
      for (const n of K.findAll(nb, 'num')) if (n.parentNode === nb.documentElement) numFmt[wv(n, 'numId')] = abs[wv(wk1(n, 'abstractNumId'))] || {};
    }
    const media = {};
    const imgUrl = (rid) => {
      const r = rels[rid]; if (!r || r.external) return '';
      if (!(r.target in media)) media[r.target] = K.dataUrl(files[r.target], K.mimeOf(r.target));
      return media[r.target];
    };

    const body = wk1(doc.documentElement, 'body');
    let sect = null;
    const stats = { paragraphs: 0, tables: 0, pictures: 0, objects: 0, words: 0 };

    function runCss(rpr, f) {
      if (!rpr) return;
      for (const n of K.kids(rpr)) {
        switch (n.localName) {
          case 'b': f.b = on(n); break;
          case 'i': f.i = on(n); break;
          case 'u': f.u = on(n); break;
          case 'strike': case 'dstrike': f.s = on(n); break;
          case 'vertAlign': f.va = wv(n); break;
          case 'color': { const v = wv(n); if (v && v !== 'auto') f.color = v; break; }
          case 'highlight': { const v = HL[wv(n)]; if (v) f.bg = v; break; }
          case 'shd': { const v = wv(n, 'fill'); if (v && v !== 'auto' && /^[0-9a-f]{6}$/i.test(v)) f.bg = v; break; }
          case 'sz': { const v = +wv(n); if (v) f.sz = v / 2; break; }
          case 'rFonts': { const v = wv(n, 'ascii') || wv(n, 'hAnsi'); if (v) f.font = v; break; }
          case 'caps': f.caps = on(n); break;
          case 'rStyle': { const s = styles[wv(n)]; if (s && s.rpr) runCss(s.rpr, f); break; }
        }
      }
    }
    function wrap(text, f) {
      let x = text;
      const css = [];
      if (f.color) css.push('color:#' + f.color);
      if (f.bg) css.push('background-color:#' + f.bg);
      if (f.sz && Math.abs(f.sz - defSize) > 0.01) css.push('font-size:' + f.sz + 'pt');
      if (f.font && f.font !== defFont) css.push('font-family:' + cssFont(f.font));
      if (f.caps) css.push('text-transform:uppercase');
      if (css.length) x = '<span style="' + css.join(';') + '">' + x + '</span>';
      if (f.va === 'superscript') x = '<sup>' + x + '</sup>'; else if (f.va === 'subscript') x = '<sub>' + x + '</sub>';
      if (f.s) x = '<s>' + x + '</s>';
      if (f.u) x = '<u>' + x + '</u>';
      if (f.i) x = '<i>' + x + '</i>';
      if (f.b) x = '<b>' + x + '</b>';
      return x;
    }
    const chip = (node, label) => { stats.objects++; return '<span class="we-obj" contenteditable="false" data-raw="' + K.esc(K.ser(node)) + '">' + K.esc(label) + '</span>'; };
    function run(r) {
      const f = {};
      runCss(wk1(r, 'rPr'), f);
      let out = '', txt = '';
      const flush = () => { if (txt) { out += wrap(K.esc(txt), f); stats.words += (txt.match(/\S+/g) || []).length; txt = ''; } };
      for (const n of K.kids(r)) {
        const ln = n.localName;
        if (ln === 't') txt += n.textContent;
        else if (ln === 'tab' || ln === 'ptab') txt += '\t';
        else if (ln === 'noBreakHyphen') txt += '‑';
        else if (ln === 'softHyphen') txt += '­';
        else if (ln === 'sym') { const c = wv(n, 'char'); if (c) txt += String.fromCharCode(parseInt(c, 16) > 0xf000 ? parseInt(c, 16) - 0xf000 : parseInt(c, 16)); }
        else if (ln === 'br' || ln === 'cr') {
          flush();
          out += wv(n, 'type') === 'page' ? '<span class="we-pb" contenteditable="false" data-pb="1"></span>' : '<br>';
        } else if (ln === 'lastRenderedPageBreak' || ln === 'rPr' || ln === 'instrText' || ln === 'fldChar' || ln === 'commentReference') { /* skip */ }
        else if (ln === 'drawing' || ln === 'pict' || ln === 'object' || ln === 'AlternateContent') {
          flush();
          const blip = K.find(n, 'blip'), imgd = K.find(n, 'imagedata');
          const rid = blip ? K.attr(blip, 'embed') : imgd ? K.attr(imgd, 'id') : null, src = rid ? imgUrl(rid) : '';
          const textBox = K.find(n, 'txbxContent');
          if (src && !textBox && !K.find(n, 'chart')) {
            stats.pictures++;
            const ext = K.find(n, 'extent'), cx = ext ? +K.attr(ext, 'cx') : 0;
            const w = cx ? Math.round(cx / 9525) : 0;
            const dp = K.find(n, 'docPr'), alt = dp ? (K.attr(dp, 'descr') || K.attr(dp, 'title') || '') : '';
            out += '<img src="' + src + '" alt="' + K.esc(alt) + '"' + (w ? ' width="' + w + '"' : '') + ' data-raw="' + K.esc(K.ser(r)) + '">';
            return out; // the whole run is kept as it was
          }
          const t = textBox ? textBox.textContent.trim() : '';
          out += chip(r, t ? 'Text box: ' + (t.length > 40 ? t.slice(0, 40) + '…' : t) : K.find(n, 'chart') ? 'Chart' : 'Shape');
          return out;
        } else if (ln === 'footnoteReference' || ln === 'endnoteReference') { flush(); out += chip(r, '[' + (ln[0] === 'f' ? 'footnote ' : 'endnote ') + (wv(n, 'id') || '') + ']'); return out; }
      }
      flush();
      return out;
    }
    function inline(p) {
      let out = '';
      for (const n of K.kids(p)) {
        const ln = n.localName;
        if (ln === 'r') out += run(n);
        else if (ln === 'hyperlink') {
          const rid = K.attr(n, 'id'), anc = wv(n, 'anchor');
          const href = rid && rels[rid] ? rels[rid].raw : anc ? '#' + anc : '';
          out += href ? '<a href="' + K.esc(href) + '">' + inline(n) + '</a>' : inline(n);
        } else if (ln === 'sdt') out += inline(wk1(n, 'sdtContent'));
        else if (ln === 'smartTag' || ln === 'customXml' || ln === 'ins' || ln === 'moveTo' || ln === 'fldSimple' || ln === 'dir' || ln === 'bdo') out += inline(n);
        else if (ln === 'oMath' || ln === 'oMathPara') out += chip(n, 'Equation');
      }
      return out;
    }
    function paraInfo(p) {
      const ppr = wk1(p, 'pPr');
      let styleId = ppr ? wv(wk1(ppr, 'pStyle')) : null, jc = ppr ? wv(wk1(ppr, 'jc')) : null;
      const np = ppr ? wk1(ppr, 'numPr') : null;
      let numId = np ? wv(wk1(np, 'numId')) : null, ilvl = np ? +(wv(wk1(np, 'ilvl')) || 0) : 0;
      if (!np && styleId && styles[styleId] && styles[styleId].numId) { numId = styles[styleId].numId; ilvl = styles[styleId].ilvl; }
      if (numId === '0') numId = null;
      let raw = '';
      if (ppr) {
        const c = ppr.cloneNode(true);
        for (const k of K.kids(c)) if (/^(pStyle|numPr|jc|rPr|sectPr|pPrChange)$/.test(k.localName)) c.removeChild(k);
        if (K.kids(c).length) raw = K.ser(c);
      }
      const kind = styleId ? styleKind(styleId) : 'p';
      const fmt = numId ? ((numFmt[numId] || {})[ilvl] || 'decimal') : null;
      return { styleId, kind, jc, numId, ilvl, list: numId ? (fmt === 'bullet' || fmt === 'none' ? 'ul' : 'ol') : null, raw };
    }
    function attrs(info) {
      let a = '';
      if (info.styleId) a += ' data-pstyle="' + K.esc(info.styleId) + '"';
      if (info.raw) a += ' data-ppr="' + K.esc(info.raw) + '"';
      const al = { center: 'center', right: 'right', end: 'right', both: 'justify', distribute: 'justify' }[info.jc];
      if (al) a += ' style="text-align:' + al + '"';
      return a;
    }
    function block(info, content) {
      stats.paragraphs++;
      const k = info.kind;
      if (k === 'title') return '<h1 data-kind="title"' + attrs(info) + '>' + (content || '<br>') + '</h1>';
      if (/^h[1-6]$/.test(k)) return '<' + k + attrs(info) + '>' + (content || '<br>') + '</' + k + '>';
      if (k === 'quote') return '<blockquote' + attrs(info) + '>' + (content || '<br>') + '</blockquote>';
      if (k === 'subtitle') return '<p data-kind="subtitle"' + attrs(info) + '>' + (content || '<br>') + '</p>';
      return '<p' + attrs(info) + '>' + (content || '<br>') + '</p>';
    }
    function table(tbl) {
      stats.tables++;
      const tp = wk1(tbl, 'tblPr'), grid = wk1(tbl, 'tblGrid');
      let out = '<table' + (tp ? ' data-tblpr="' + K.esc(K.ser(tp)) + '"' : '') + (grid ? ' data-grid="' + K.esc(K.ser(grid)) + '"' : '') + '><tbody>';
      for (const tr of wk(tbl, 'tr')) {
        const trp = wk1(tr, 'trPr');
        out += '<tr' + (trp ? ' data-trpr="' + K.esc(K.ser(trp)) + '"' : '') + '>';
        for (const tc of wk(tr, 'tc')) {
          const tcp = wk1(tc, 'tcPr'), span = tcp ? +(wv(wk1(tcp, 'gridSpan')) || 1) : 1;
          const vm = tcp ? wk1(tcp, 'vMerge') : null, cont = vm && wv(vm) !== 'restart';
          const shd = tcp ? wk1(tcp, 'shd') : null, fill = shd ? wv(shd, 'fill') : null;
          out += '<td' + (span > 1 ? ' colspan="' + span + '"' : '') + (tcp ? ' data-tcpr="' + K.esc(K.ser(tcp)) + '"' : '') + (cont ? ' class="we-vm"' : '') + (fill && /^[0-9a-f]{6}$/i.test(fill) ? ' style="background-color:#' + fill + '"' : '') + '>' + blocks(tc) + '</td>';
        }
        out += '</tr>';
      }
      return out + '</tbody></table>';
    }
    function blocks(container) {
      let out = '';
      const stack = []; // open lists: { tag, numId, ilvl }
      const closeTo = (n) => { while (stack.length > n) { const s = stack.pop(); out += '</li></' + s.tag + '>'; } };
      const items = [];
      const collect = (el) => { for (const n of K.kids(el)) { if (n.localName === 'sdt') collect(wk1(n, 'sdtContent')); else if (n.localName === 'customXml' || n.localName === 'ins' || n.localName === 'moveTo') collect(n); else items.push(n); } };
      collect(container);
      for (const n of items) {
        const ln = n.localName;
        if (ln === 'p') {
          const info = paraInfo(n), content = inline(n);
          if (info.list) {
            const lvl = Math.min(info.ilvl, 8);
            // close deeper lists, or a list of another kind at this level
            while (stack.length && (stack.length > lvl + 1 || (stack.length === lvl + 1 && (stack[lvl].tag !== info.list || stack[lvl].numId !== info.numId)))) { const s = stack.pop(); out += '</li></' + s.tag + '>'; }
            if (stack.length === lvl + 1) out += '</li>';
            while (stack.length < lvl + 1) { const tag = stack.length === lvl ? info.list : 'ul'; out += '<' + tag + '>' + (stack.length < lvl ? '<li>' : ''); stack.push({ tag, numId: info.numId }); }
            stats.paragraphs++;
            out += '<li' + attrs(Object.assign({}, info, { styleId: info.kind === 'p' ? info.styleId : null })) + '>' + (content || '<br>');
            continue;
          }
          closeTo(0);
          out += block(info, content);
        } else if (ln === 'tbl') { closeTo(0); out += table(n); }
        else if (ln === 'sectPr') sect = n;
      }
      closeTo(0);
      return out || '<p><br></p>';
    }
    const html = blocks(body);
    const sp = sect || K.find(body, 'sectPr');
    // page width in px for the editor
    let pageW = 816, padX = 96;
    if (sp) {
      const pg = wk1(sp, 'pgSz'), mar = wk1(sp, 'pgMar');
      if (pg && +wv(pg, 'w')) pageW = Math.round(+wv(pg, 'w') / 15);
      if (mar && +wv(mar, 'left')) padX = Math.round(((+wv(mar, 'left') || 1440) + (+wv(mar, 'right') || 1440)) / 30);
    }
    let title = '';
    const core = K.xml(files, 'docProps/core.xml');
    if (core) { const t = K.find(core, 'title'); title = t ? t.textContent.trim() : ''; }
    return { files, main, html, styles, stats, title, defSize, defFont, pageW, padX, sectXml: sp ? K.ser(sp) : '', rootTag: rootTag(doc.documentElement) };
  }
  function mainPart(files) {
    const ct = files['[Content_Types].xml'] ? K.dec(files['[Content_Types].xml']) : '';
    const m = /PartName="\/([^"]+)"[^>]*ContentType="application\/vnd\.(?:openxmlformats-officedocument\.wordprocessingml\.(?:document|template)\.main|ms-word\.(?:document|template)\.macroEnabled(?:Template)?\.main)\+xml"/.exec(ct);
    return m ? m[1] : 'word/document.xml';
  }
  function rootTag(el) {
    let s = '<w:document';
    const have = {};
    for (const a of Array.from(el.attributes)) { s += ' ' + a.name + '="' + K.esc(a.value) + '"'; have[a.name] = 1; }
    for (const [p, uri] of Object.entries(NS)) if (!have['xmlns:' + p]) s += ' xmlns:' + p + '="' + uri + '"';
    return s + '>';
  }
  function cssFont(f) {
    const map = { calibri: 'Calibri, Carlito, "Helvetica Neue", Arial, sans-serif', cambria: 'Cambria, Caladea, Georgia, serif', 'times new roman': '"Times New Roman", Times, serif', arial: 'Arial, Helvetica, sans-serif', aptos: 'Aptos, Calibri, "Helvetica Neue", Arial, sans-serif' };
    return map[f.toLowerCase()] || '"' + f.replace(/"/g, '') + '", sans-serif';
  }

  /* ------------------------------------------------------------ *
   * Writing: editable HTML -> .docx (keeping the original package)
   * ------------------------------------------------------------ */
  /** Changes paper size, orientation and margins in a section's settings. */
  function pageSect(x, pg) {
    const sz = { letter: [12240, 15840], a4: [11906, 16838], legal: [12240, 20160] }[pg.size || 'letter'];
    const land = pg.orient === 'landscape', w = land ? sz[1] : sz[0], hh = land ? sz[0] : sz[1];
    const m = { normal: [1440, 1440], narrow: [720, 720], moderate: [1440, 1080], wide: [1440, 2880] }[pg.margins || 'normal'];
    const pfx = /<w:sectPr/.test(x) ? 'w:' : '';
    const pgSz = '<' + pfx + 'pgSz ' + pfx + 'w="' + w + '" ' + pfx + 'h="' + hh + '"' + (land ? ' ' + pfx + 'orient="landscape"' : '') + '/>';
    x = /<w:pgSz\b[^>]*\/>/.test(x) ? x.replace(/<w:pgSz\b[^>]*\/>/, pgSz) : x.replace(/(<w:sectPr\b[^>]*>)/, '$1' + pgSz);
    const mar = (tag, attrs) => attrs.replace(/w:(top|bottom)="\d+"/g, (q, k) => 'w:' + k + '="' + m[0] + '"').replace(/w:(left|right)="\d+"/g, (q, k) => 'w:' + k + '="' + m[1] + '"');
    if (/<w:pgMar\b[^>]*\/>/.test(x)) x = x.replace(/<w:pgMar\b[^>]*\/>/, (t) => mar('pgMar', t));
    else x = x.replace(pgSz, pgSz + '<w:pgMar w:top="' + m[0] + '" w:right="' + m[1] + '" w:bottom="' + m[0] + '" w:left="' + m[1] + '" w:header="720" w:footer="720" w:gutter="0"/>');
    return x;
  }

  const BLANK = {
    root: '<w:document xmlns:w="' + NS.w + '" xmlns:r="' + NS.r + '" xmlns:wp="' + NS.wp + '" xmlns:a="' + NS.a + '" xmlns:pic="' + NS.pic + '">',
    sect: '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>',
  };
  const STYLE_DEFS = {
    title: ['Title', 'Title', '<w:pPr><w:spacing w:after="80"/></w:pPr><w:rPr><w:sz w:val="56"/></w:rPr>'],
    subtitle: ['Subtitle', 'Subtitle', '<w:pPr><w:spacing w:after="160"/></w:pPr><w:rPr><w:color w:val="595959"/><w:sz w:val="28"/></w:rPr>'],
    h1: ['Heading1', 'heading 1', '<w:pPr><w:keepNext/><w:spacing w:before="360" w:after="80"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/></w:rPr>'],
    h2: ['Heading2', 'heading 2', '<w:pPr><w:keepNext/><w:spacing w:before="160" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="30"/></w:rPr>'],
    h3: ['Heading3', 'heading 3', '<w:pPr><w:keepNext/><w:spacing w:before="160" w:after="80"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/></w:rPr>'],
    h4: ['Heading4', 'heading 4', '<w:pPr><w:keepNext/><w:spacing w:before="80" w:after="40"/><w:outlineLvl w:val="3"/></w:pPr><w:rPr><w:b/><w:i/></w:rPr>'],
    h5: ['Heading5', 'heading 5', '<w:pPr><w:keepNext/><w:spacing w:before="80" w:after="40"/><w:outlineLvl w:val="4"/></w:pPr><w:rPr><w:b/></w:rPr>'],
    h6: ['Heading6', 'heading 6', '<w:pPr><w:keepNext/><w:spacing w:before="40" w:after="0"/><w:outlineLvl w:val="5"/></w:pPr><w:rPr><w:i/></w:rPr>'],
    quote: ['Quote', 'Quote', '<w:pPr><w:spacing w:before="160" w:after="160"/><w:ind w:left="864" w:right="864"/></w:pPr><w:rPr><w:i/><w:color w:val="404040"/></w:rPr>'],
  };

  async function writeDocx(editor, model) {
    const fflate = await PW.lib('fflate');
    const files = Object.assign({}, model ? model.files : blankFiles());
    const main = model ? model.main : 'word/document.xml';
    const styles = model ? model.styles : {};
    const relsPath = main.replace(/[^/]*$/, '') + '_rels/' + main.replace(/^.*\//, '') + '.rels';
    let relsXml = files[relsPath] ? K.dec(files[relsPath]) : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
    let relN = 0, imgN = 0, docPr = 5000;
    const addRel = (type, target, external) => {
      let id; do { id = 'rIdPn' + (++relN); } while (relsXml.includes('Id="' + id + '"'));
      relsXml = relsXml.replace('</Relationships>', '<Relationship Id="' + id + '" Type="' + REL + type + '" Target="' + K.xesc(target) + '"' + (external ? ' TargetMode="External"' : '') + '/></Relationships>');
      return id;
    };
    const linkIds = {};
    const linkRel = (href) => linkIds[href] || (linkIds[href] = addRel('hyperlink', href, true));

    // styles used -> ids (existing style with the same name, or a new one)
    const styleAdd = [];
    const byName = {};
    for (const [id, s] of Object.entries(styles)) if (s.type === 'paragraph' || !s.type) byName[s.name.toLowerCase()] = id;
    const styleFor = (kind) => {
      const d = STYLE_DEFS[kind]; if (!d) return null;
      if (byName[d[1].toLowerCase()]) return byName[d[1].toLowerCase()];
      let id = d[0]; if (styles[id]) id = 'Pn' + id;
      byName[d[1].toLowerCase()] = id;
      styleAdd.push('<w:style w:type="paragraph" w:styleId="' + id + '"><w:name w:val="' + d[1] + '"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' + d[2] + '</w:style>');
      return id;
    };
    const kindOfStyle = (id) => { let s = styles[id], g = 0; while (s && s.kind === 'p' && s.basedOn && g++ < 8) s = styles[s.basedOn]; return s ? s.kind : null; };

    // numbering: one w:num per list
    const nums = [];
    let numSeq = 9200;
    const newNum = (tag) => { const id = ++numSeq; nums.push('<w:num w:numId="' + id + '"><w:abstractNumId w:val="' + (tag === 'ol' ? 9102 : 9101) + '"/>' + (tag === 'ol' ? '<w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride>' : '') + '</w:num>'); return id; };

    // content width in EMU for pictures
    let contentEmu = 6.5 * 914400;
    let sectXml = model && model.sectXml ? model.sectXml : BLANK.sect;
    if (editor.pnPage) sectXml = pageSect(sectXml, editor.pnPage);
    { const w = /pgSz[^>]*w:w="(\d+)"/.exec(sectXml), l = /pgMar[^>]*w:left="(\d+)"/.exec(sectXml), r = /pgMar[^>]*w:right="(\d+)"/.exec(sectXml); if (w) contentEmu = (+w[1] - (l ? +l[1] : 1440) - (r ? +r[1] : 1440)) * 635; }

    function rPr(f) {
      let s = '';
      if (f.font) s += '<w:rFonts w:ascii="' + K.xesc(f.font) + '" w:hAnsi="' + K.xesc(f.font) + '" w:cs="' + K.xesc(f.font) + '"/>';
      if (f.b) s += '<w:b/><w:bCs/>';
      if (f.i) s += '<w:i/><w:iCs/>';
      if (f.caps) s += '<w:caps/>';
      if (f.s) s += '<w:strike/>';
      if (f.color) s += '<w:color w:val="' + f.color + '"/>';
      if (f.sz) s += '<w:sz w:val="' + Math.round(f.sz * 2) + '"/><w:szCs w:val="' + Math.round(f.sz * 2) + '"/>';
      if (f.u) s += '<w:u w:val="single"/>';
      if (f.bg) s += '<w:shd w:val="clear" w:color="auto" w:fill="' + f.bg + '"/>';
      if (f.va) s += '<w:vertAlign w:val="' + f.va + '"/>';
      return s ? '<w:rPr>' + s + '</w:rPr>' : '';
    }
    function textRuns(text, f) {
      let out = '';
      const parts = text.split(/(\t|\n)/);
      let cur = '';
      const emit = () => { if (cur) out += '<w:r>' + rPr(f) + '<w:t xml:space="preserve">' + K.xesc(cur) + '</w:t></w:r>'; cur = ''; };
      for (const p of parts) {
        if (p === '\t') { emit(); out += '<w:r>' + rPr(f) + '<w:tab/></w:r>'; }
        else if (p === '\n') { emit(); out += '<w:r>' + rPr(f) + '<w:br/></w:r>'; }
        else cur += p;
      }
      emit();
      return out;
    }
    function sizeOf(el) {
      const s = el.style && el.style.fontSize;
      if (!s) return 0;
      const m = /^([\d.]+)(px|pt|em|rem)?$/.exec(s);
      if (m) { const v = +m[1]; return m[2] === 'pt' ? v : m[2] === 'em' || m[2] === 'rem' ? v * 11 : v * 0.75; }
      const named = { 'x-small': 7.5, small: 10, medium: 12, large: 13.5, 'x-large': 18, 'xx-large': 24, 'xxx-large': 36 };
      return named[s] || 0;
    }
    const FONT_SIZES = [0, 7.5, 10, 12, 13.5, 18, 24, 36];
    function fmtOf(el, f) {
      const g = Object.assign({}, f);
      const t = el.tagName;
      if (t === 'B' || t === 'STRONG') g.b = true;
      if (t === 'I' || t === 'EM' || t === 'CITE' || t === 'VAR') g.i = true;
      if (t === 'U' || t === 'INS') g.u = true;
      if (t === 'S' || t === 'STRIKE' || t === 'DEL') g.s = true;
      if (t === 'SUP') g.va = 'superscript';
      if (t === 'SUB') g.va = 'subscript';
      if (t === 'MARK') g.bg = 'FFFF00';
      if (t === 'CODE' || t === 'KBD' || t === 'SAMP' || t === 'TT') g.font = 'Courier New';
      if (t === 'FONT') {
        const c = K.hex(el.getAttribute('color')); if (c) g.color = c;
        const fc = el.getAttribute('face'); if (fc) g.font = fc.split(',')[0].replace(/["']/g, '').trim();
        const sz = +el.getAttribute('size'); if (sz) g.sz = FONT_SIZES[Math.min(7, Math.max(1, sz))];
      }
      const st = el.style;
      if (st) {
        if (st.fontWeight === 'bold' || +st.fontWeight >= 600) g.b = true; else if (st.fontWeight === 'normal' || (+st.fontWeight && +st.fontWeight < 600)) g.b = false;
        if (st.fontStyle === 'italic') g.i = true; else if (st.fontStyle === 'normal') g.i = false;
        const td = (st.textDecorationLine || st.textDecoration || '');
        if (/underline/.test(td)) g.u = true;
        if (/line-through/.test(td)) g.s = true;
        const c = K.hex(st.color); if (c) g.color = c;
        const bg = K.hex(st.backgroundColor); if (bg) g.bg = bg;
        const sz = sizeOf(el); if (sz) g.sz = sz;
        if (st.fontFamily) g.font = st.fontFamily.split(',')[0].replace(/["']/g, '').trim();
        if (st.textTransform === 'uppercase') g.caps = true;
        if (st.verticalAlign === 'super') g.va = 'superscript'; else if (st.verticalAlign === 'sub') g.va = 'subscript';
      }
      return g;
    }
    function picture(img) {
      const d = K.fromDataUrl(img.getAttribute('src'));
      if (!d || !K.IMAGE_TYPES[d.ext]) return '';
      const name = 'media/pnimage' + (++imgN) + '.' + d.ext;
      files['word/' + name] = d.bytes;
      const rid = addRel('image', name);
      const nat = K.imageSize(d.bytes) || { w: img.naturalWidth || 300, h: img.naturalHeight || 200 };
      let w = +img.getAttribute('width') || nat.w, hgt = +img.getAttribute('height') || Math.round(w * nat.h / Math.max(1, nat.w));
      let cx = w * 9525, cy = hgt * 9525;
      if (cx > contentEmu) { cy = Math.round(cy * contentEmu / cx); cx = Math.round(contentEmu); }
      const id = ++docPr, alt = K.xesc(img.getAttribute('alt') || '');
      return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:docPr id="' + id + '" name="Picture ' + id + '" descr="' + alt + '"/>' +
        '<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="' + NS.a + '" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="' + NS.a + '"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
        '<pic:pic xmlns:pic="' + NS.pic + '"><pic:nvPicPr><pic:cNvPr id="' + id + '" name="Picture ' + id + '" descr="' + alt + '"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
        '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
    }
    function runs(node, f, linkFn) {
      let out = '';
      for (const n of Array.from(node.childNodes)) {
        if (n.nodeType === 3) { const t = n.nodeValue.replace(/\r/g, '').replace(/ /g, ' '); if (t) out += textRuns(t, f); continue; }
        if (n.nodeType !== 1) continue;
        const t = n.tagName;
        if (n.hasAttribute('data-raw') && t !== 'IMG') { out += n.getAttribute('data-raw'); continue; }
        if (n.hasAttribute('data-pb')) { out += '<w:r><w:br w:type="page"/></w:r>'; continue; }
        if (t === 'BR') { out += '<w:r>' + rPr(f) + '<w:br/></w:r>'; continue; }
        if (t === 'IMG') { out += n.hasAttribute('data-raw') && !n.hasAttribute('data-moved') ? n.getAttribute('data-raw') : picture(n); continue; }
        if (/^(UL|OL|TABLE|P|DIV|H[1-6]|BLOCKQUOTE|LI)$/.test(t)) { out += runs(n, f, linkFn); continue; } // stray blocks inside a paragraph: keep the text
        if (t === 'A' && n.getAttribute('href') && !linkFn) {
          const href = n.getAttribute('href');
          const g = Object.assign({}, fmtOf(n, f)); if (!g.color) g.color = '0563C1'; g.u = true;
          const inner = runs(n, g, true);
          out += href.startsWith('#') ? '<w:hyperlink w:anchor="' + K.xesc(href.slice(1)) + '">' + inner + '</w:hyperlink>' : '<w:hyperlink r:id="' + linkRel(href) + '">' + inner + '</w:hyperlink>';
          continue;
        }
        out += runs(n, fmtOf(n, f), linkFn);
      }
      return out;
    }
    function pPr(el, extra) {
      let s = '';
      const kind = extra.kind;
      let sid = null;
      const keep = el.getAttribute && el.getAttribute('data-pstyle');
      if (kind) { sid = keep && kindOfStyle(keep) === kind ? keep : styleFor(kind); }
      else if (keep && styles[keep] && (kindOfStyle(keep) === 'p' || extra.list)) sid = keep;
      if (sid) s += '<w:pStyle w:val="' + K.xesc(sid) + '"/>';
      if (extra.numId) s += '<w:numPr><w:ilvl w:val="' + extra.ilvl + '"/><w:numId w:val="' + extra.numId + '"/></w:numPr>';
      let raw = el.getAttribute && el.getAttribute('data-ppr');
      if (raw) {
        // keep spacing, indents and borders from the original paragraph (but not list indents for a paragraph that left its list)
        raw = raw.replace(/^<w:pPr[^>]*>|<\/w:pPr>$/g, '').replace(/^<w:pPr[^>]*\/>$/, '');
        if (!extra.numId && el.tagName !== 'LI') raw = raw.replace(/<w:ind\b[^>]*\/>/, (m) => (/w:hanging/.test(m) ? '' : m));
        s += raw;
      }
      if (extra.numId && !/<w:ind\b/.test(s)) s += '';
      const lh = el.style && parseFloat(el.style.lineHeight);
      if (lh > 0 && lh < 6 && !/px|pt|%/.test(el.style.lineHeight)) {
        const line = Math.round(lh * 240);
        if (/<w:spacing\b/.test(s)) s = s.replace(/<w:spacing\b([^>]*?)\/>/, (m, a) => '<w:spacing' + a.replace(/\s*w:line(Rule)?="[^"]*"/g, '') + ' w:line="' + line + '" w:lineRule="auto"/>');
        else s += '<w:spacing w:line="' + line + '" w:lineRule="auto"/>';
      }
      const al = (el.style && el.style.textAlign) || (el.getAttribute && el.getAttribute('align')) || '';
      const jc = { center: 'center', right: 'right', justify: 'both', end: 'right' }[al.toLowerCase()];
      if (jc) s += '<w:jc w:val="' + jc + '"/>';
      return s ? '<w:pPr>' + reorderPPr(s) + '</w:pPr>' : '';
    }
    const para = (el, extra, contentNode) => '<w:p>' + pPr(el, extra || {}) + runs(contentNode || el, {}) + '</w:p>';
    function list(el, lvl, numId, out) {
      const tag = el.tagName === 'OL' ? 'ol' : 'ul';
      const id = numId && lvl > 0 && tagOfNum[numId] === tag ? numId : newNum(tag);
      tagOfNum[id] = tag;
      for (const li of Array.from(el.children)) {
        if (li.tagName === 'UL' || li.tagName === 'OL') { list(li, lvl + 1, id, out); continue; }
        if (li.tagName !== 'LI') { out.push(para(li, { numId: id, ilvl: Math.min(lvl, 8), list: true })); continue; }
        // the item's own text, then any lists nested inside it
        const holder = li.cloneNode(true), nested = [];
        for (const c of Array.from(holder.children)) if (c.tagName === 'UL' || c.tagName === 'OL') { nested.push(c); holder.removeChild(c); }
        const realNested = Array.from(li.children).filter((c) => c.tagName === 'UL' || c.tagName === 'OL');
        const innerBlocks = Array.from(holder.children).filter((c) => /^(P|DIV|H[1-6])$/.test(c.tagName));
        if (innerBlocks.length > 1) innerBlocks.forEach((b, i) => out.push(para(i === 0 ? li : b, i === 0 ? { numId: id, ilvl: Math.min(lvl, 8), list: true } : { list: true }, b)));
        else out.push(para(li, { numId: id, ilvl: Math.min(lvl, 8), list: true }, holder));
        realNested.forEach((nl) => list(nl, lvl + 1, id, out));
      }
    }
    const tagOfNum = {};
    function tableXml(t) {
      const rows = Array.from(t.rows || []);
      let cols = 0;
      for (const r of rows) { let c = 0; for (const td of Array.from(r.cells)) c += Math.max(1, +td.getAttribute('colspan') || 1); cols = Math.max(cols, c); }
      cols = Math.max(1, cols);
      let tp = t.getAttribute('data-tblpr') || '<w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr>';
      let grid = t.getAttribute('data-grid');
      if (!grid || (grid.match(/<w:gridCol\b/g) || []).length !== cols) {
        const w = Math.floor(contentEmu / 635 / cols);
        grid = '<w:tblGrid>' + Array(cols).fill('<w:gridCol w:w="' + w + '"/>').join('') + '</w:tblGrid>';
      }
      let s = '<w:tbl>' + tp + grid;
      for (const r of rows) {
        s += '<w:tr>' + (r.getAttribute('data-trpr') || '');
        for (const td of Array.from(r.cells)) {
          let tcp = td.getAttribute('data-tcpr') || '';
          const span = +td.getAttribute('colspan') || 1;
          if (!tcp) tcp = span > 1 ? '<w:tcPr><w:gridSpan w:val="' + span + '"/></w:tcPr>' : '';
          const inner = blocksXml(td, true);
          s += '<w:tc>' + tcp + (inner || '<w:p/>') + '</w:tc>';
        }
        s += '</w:tr>';
      }
      return s + '</w:tbl>';
    }
    function blocksXml(root, inCell) {
      const out = [];
      let loose = null;
      const flushLoose = () => { if (loose) { if (loose.textContent.trim() || loose.querySelector('img,[data-raw],[data-pb]')) out.push(para(loose, {})); loose = null; } };
      for (const n of Array.from(root.childNodes)) {
        const t = n.nodeType === 1 ? n.tagName : null;
        const isBlock = t && /^(P|DIV|H[1-6]|BLOCKQUOTE|UL|OL|TABLE|HR|PRE|SECTION|ARTICLE|HEADER|FOOTER|FIGURE)$/.test(t);
        if (!isBlock) {
          if (n.nodeType === 3 && !n.nodeValue.trim() && !loose) continue;
          if (n.nodeType !== 1 && n.nodeType !== 3) continue;
          if (!loose) loose = document.createElement('p');
          loose.appendChild(n.cloneNode(true));
          continue;
        }
        flushLoose();
        if (t === 'UL' || t === 'OL') list(n, 0, null, out);
        else if (t === 'TABLE') { out.push(tableXml(n)); if (inCell) out.push('<w:p/>'); }
        else if (t === 'HR') out.push('<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="auto"/></w:pBdr></w:pPr></w:p>');
        else if (t === 'BLOCKQUOTE' && n.querySelector('p,div,h1,h2,h3,ul,ol,table')) {
          for (const c of Array.from(n.children)) out.push(para(c, { kind: 'quote' }));
        } else if ((t === 'DIV' || t === 'SECTION' || t === 'ARTICLE' || t === 'HEADER' || t === 'FOOTER' || t === 'FIGURE') && n.querySelector('p,div,h1,h2,h3,h4,ul,ol,table,blockquote')) {
          out.push(blocksXml(n, inCell));
        } else {
          let kind = null;
          if (/^H[1-6]$/.test(t)) kind = n.getAttribute('data-kind') === 'title' && t === 'H1' ? 'title' : t.toLowerCase();
          else if (t === 'BLOCKQUOTE') kind = 'quote';
          else if (n.getAttribute('data-kind') === 'subtitle') kind = 'subtitle';
          if (t === 'PRE') out.push(para(n, {}).replace(/<w:r>(<w:rPr>)?/g, (m, p) => '<w:r><w:rPr><w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/>' + (p ? '' : '</w:rPr>')));
          else out.push(para(n, { kind }));
        }
      }
      flushLoose();
      if (inCell && out.length && /<\/w:tbl>$/.test(out[out.length - 1])) out.push('<w:p/>');
      return out.join('');
    }

    const bodyXml = blocksXml(editor, false) || '<w:p/>';
    const docXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + (model ? model.rootTag : BLANK.root) + '<w:body>' + bodyXml + sectXml + '</w:body></w:document>';
    files[main] = K.enc(docXml);

    // numbering
    if (nums.length) {
      const lvls = (fmt) => Array.from({ length: 9 }, (_, i) => {
        const f = fmt === 'bullet' ? 'bullet' : ['decimal', 'lowerLetter', 'lowerRoman'][i % 3];
        const txt = fmt === 'bullet' ? ['•', '◦', '▪'][i % 3] : '%' + (i + 1) + '.';
        return '<w:lvl w:ilvl="' + i + '"><w:start w:val="1"/><w:numFmt w:val="' + f + '"/><w:lvlText w:val="' + txt + '"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="' + (720 * (i + 1)) + '" w:hanging="360"/></w:pPr>' + (fmt === 'bullet' && i % 3 !== 1 ? '' : '') + '</w:lvl>';
      }).join('');
      const abs = '<w:abstractNum w:abstractNumId="9101"><w:multiLevelType w:val="hybridMultilevel"/>' + lvls('bullet') + '</w:abstractNum><w:abstractNum w:abstractNumId="9102"><w:multiLevelType w:val="hybridMultilevel"/>' + lvls('decimal') + '</w:abstractNum>';
      let nx = files['word/numbering.xml'] ? K.dec(files['word/numbering.xml']) : null;
      if (nx && /<w:numbering\b/.test(nx)) {
        nx = nx.replace(/<w:abstractNum w:abstractNumId="910[12]"[\s\S]*?<\/w:abstractNum>/g, '').replace(/<w:num w:numId="92\d\d"[\s\S]*?<\/w:num>/g, '');
        // abstractNum elements must come before num elements
        const firstNum = nx.search(/<w:num\b/);
        if (firstNum >= 0) nx = nx.slice(0, firstNum) + abs + nx.slice(firstNum);
        else nx = nx.replace(/<\/w:numbering>\s*$/, abs + '</w:numbering>');
        nx = nx.replace(/<\/w:numbering>\s*$/, nums.join('') + '</w:numbering>');
      } else {
        nx = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:numbering xmlns:w="' + W + '">' + abs + nums.join('') + '</w:numbering>';
        K.contentTypes(files, {}, { 'word/numbering.xml': 'application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml' });
      }
      files['word/numbering.xml'] = K.enc(nx);
      if (!/numbering"/.test(relsXml.replace(/Target="[^"]*"/g, ''))) addRel('numbering', 'numbering.xml');
    }
    // styles
    if (styleAdd.length || !files['word/styles.xml']) {
      let sx = files['word/styles.xml'] ? K.dec(files['word/styles.xml']) : null;
      if (!sx) {
        sx = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:styles xmlns:w="' + W + '"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>';
        K.contentTypes(files, {}, { 'word/styles.xml': 'application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml' });
        if (!/styles"/.test(relsXml.replace(/Target="[^"]*"/g, ''))) addRel('styles', 'styles.xml');
      }
      sx = sx.replace(/<\/w:styles>\s*$/, styleAdd.join('') + '</w:styles>');
      files['word/styles.xml'] = K.enc(sx);
    }
    files[relsPath] = K.enc(relsXml);
    K.contentTypes(files, imgN ? K.IMAGE_TYPES : {}, {});
    return new Blob([fflate.zipSync(files, { level: 6 })], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }
  // w:pPr children must keep the order the format sets out.
  const PPR_ORDER = ['pStyle', 'keepNext', 'keepLines', 'pageBreakBefore', 'framePr', 'widowControl', 'numPr', 'suppressLineNumbers', 'pBdr', 'shd', 'tabs', 'suppressAutoHyphens', 'kinsoku', 'wordWrap', 'overflowPunct', 'topLinePunct', 'autoSpaceDE', 'autoSpaceDN', 'bidi', 'adjustRightInd', 'snapToGrid', 'spacing', 'ind', 'contextualSpacing', 'mirrorIndents', 'suppressOverlap', 'jc', 'textDirection', 'textAlignment', 'textboxTightWrap', 'outlineLvl', 'divId', 'cnfStyle', 'rPr', 'sectPr', 'pPrChange'];
  function reorderPPr(s) {
    const doc = new DOMParser().parseFromString('<w:pPr xmlns:w="' + W + '" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">' + s + '</w:pPr>', 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) return s;
    const kids = K.kids(doc.documentElement);
    const seen = {};
    const items = kids.filter((k) => { if (seen[k.localName]) return false; seen[k.localName] = 1; return true; })
      .map((k) => ({ k, i: PPR_ORDER.indexOf(k.localName) < 0 ? 99 : PPR_ORDER.indexOf(k.localName) }))
      .sort((a, b) => a.i - b.i);
    return items.map((x) => K.ser(x.k).replace(/ xmlns:(w|w14|mc)="[^"]*"/g, '')).join('');
  }
  function blankFiles() {
    const u = (s) => K.enc(s);
    return {
      '[Content_Types].xml': u('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>'),
      '_rels/.rels': u('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + REL + 'officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>'),
      'docProps/core.xml': u('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:creator>PocketNimbus</dc:creator></cp:coreProperties>'),
    };
  }

  /* ------------------------------------------------------------ *
   * The tool
   * ------------------------------------------------------------ */
  PW.addStyle('word-editor', `
.we-scroll{background:var(--paper-2);border:1px solid var(--line);border-radius:var(--r);padding:22px 12px;overflow:auto;max-height:calc(100vh - 210px);min-height:420px;-webkit-overflow-scrolling:touch}
.we-page{margin:0 auto;background:#fff;color:#1a1a1a;box-shadow:var(--sh-2);border-radius:4px;padding:72px var(--pad,96px);max-width:100%;min-height:900px;box-sizing:border-box;outline:none;font:var(--fs,11pt)/1.45 var(--ff,Calibri, Carlito, "Helvetica Neue", Arial, sans-serif);white-space:pre-wrap;word-wrap:break-word;overflow-wrap:anywhere;tab-size:4}
.we-page:focus{box-shadow:var(--sh-2),0 0 0 2px var(--sky-soft)}
.we-page p,.we-page li{margin:0 0 .55em}
.we-page h1,.we-page h2,.we-page h3,.we-page h4,.we-page h5,.we-page h6{font-family:inherit;color:#1f3763;margin:.9em 0 .35em;line-height:1.25;letter-spacing:0}
.we-page h1{font-size:1.65em}.we-page h2{font-size:1.35em}.we-page h3{font-size:1.15em}.we-page h4,.we-page h5,.we-page h6{font-size:1em}
.we-page h1[data-kind=title]{font-size:2.4em;color:#111;font-weight:400;margin-top:0}
.we-page p[data-kind=subtitle]{font-size:1.25em;color:#595959}
.we-page blockquote{margin:.8em 2.2em;font-style:italic;color:#404040;border-left:3px solid #d0d0d0;padding-left:.8em}
.we-page ul,.we-page ol{margin:0 0 .55em;padding-left:2em}
.we-page li>ul,.we-page li>ol{margin:.3em 0 0}
.we-page table{border-collapse:collapse;margin:.4em 0 .8em;width:100%;white-space:normal}
.we-page td,.we-page th{border:1px solid #bfbfbf;padding:4px 7px;vertical-align:top;min-width:30px}
.we-page td p{margin:0}
.we-page td.we-vm{background:#fafafa}
.we-page img{max-width:100%;height:auto;vertical-align:bottom}
.we-page a{color:#0563c1;text-decoration:underline}
.we-find{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:8px;border:1px solid var(--line);border-radius:var(--r);background:var(--surface);margin:6px 0}
.we-find input[type=search],.we-find input[type=text]{height:32px;min-width:140px;flex:1;border:1px solid var(--line);border-radius:8px;padding:0 8px;background:var(--surface);color:var(--ink);font:14px var(--font)}
.we-find .we-rep{display:none;gap:6px;flex:2;flex-wrap:wrap}
.we-find.with-rep .we-rep{display:flex}
.we-mc{display:flex;gap:4px;align-items:center;font:500 12.5px var(--font)}
.ok-tb-btn.on{background:var(--sky-soft,#dbe8ff)}
.we-page .we-obj{display:inline-block;padding:1px 7px;margin:0 2px;border-radius:6px;background:#eef2f7;color:#456;font:600 11.5px var(--font);white-space:nowrap;vertical-align:baseline;user-select:none}
.we-page .we-pb{display:block;height:0;border-top:1px dashed #b9b9b9;margin:14px 0;position:relative}
.we-page .we-pb::after{content:'Page break';position:absolute;right:0;top:-9px;background:#fff;padding:0 6px;font:600 10.5px var(--font);color:#999}
.we-page[contenteditable=false]{cursor:default}
@media (max-width:700px){.we-scroll{padding:10px 6px;max-height:none}.we-page{padding:28px 20px !important;min-height:60vh}}
@media print{body *{visibility:hidden}.we-page,.we-page *{visibility:visible}.we-page{position:absolute;left:0;top:0;box-shadow:none;max-width:none;padding:0 !important}}
`);

  function mountEditor(root, readOnly) {
    let opened = false, sh, editor, model = null, file = null, base = 'document', dirty = false, facts, saveBtn, modeBtn, toolbar, viewOnly = !!readOnly;
    const unguard = K.guard(() => dirty && !viewOnly);
    const setDirty = (v) => { dirty = v; if (saveBtn) saveBtn.classList.toggle('btn-primary', true); paintFacts(); };

    function paintFacts() {
      if (!facts) return;
      const txt = editor ? editor.innerText || editor.textContent || '' : '';
      const words = (txt.match(/\S+/g) || []).length;
      const s = model ? model.stats : null;
      PW.clear(facts).append(
        h('div', null, h('b', null, file ? file.name : 'New document')),
        h('div', null, K.plural(words, 'word') + (s && s.tables ? ' · ' + K.plural(s.tables, 'table') : '') + (s && s.pictures ? ' · ' + K.plural(s.pictures, 'picture') : '')),
        ...(dirty ? [h('div', { style: { color: 'var(--persimmon-ink)' } }, 'Unsaved changes')] : []));
    }
    const exec = (cmd, val) => { if (viewOnly) return; const sl0 = window.getSelection(), live = sl0 && sl0.rangeCount && editor.contains(sl0.anchorNode) ? sl0.getRangeAt(0).cloneRange() : null; if (document.activeElement !== editor) editor.focus(); if (live) { const sl = window.getSelection(); sl.removeAllRanges(); sl.addRange(live); } else restoreSel(); try { document.execCommand(cmd, false, val == null ? null : val); } catch (e) { /* unsupported */ } saveSel(); setDirty(true); };
    let savedRange = null;
    const saveSel = () => { const s = window.getSelection && window.getSelection(); if (s && s.rangeCount && editor && editor.contains(s.anchorNode)) savedRange = s.getRangeAt(0).cloneRange(); };
    const restoreSel = () => { if (!savedRange) return; const s = window.getSelection(); if (s.rangeCount && editor.contains(s.anchorNode)) return; s.removeAllRanges(); s.addRange(savedRange); };
    const currentBlock = () => { const s = window.getSelection(); let n = s && s.anchorNode; while (n && n !== editor && !(n.nodeType === 1 && /^(P|DIV|H[1-6]|BLOCKQUOTE|LI|PRE)$/.test(n.tagName))) n = n.parentNode; return n && n !== editor ? n : null; };

    function setBlock(kind) {
      const map = { p: 'p', title: 'h1', subtitle: 'p', h1: 'h1', h2: 'h2', h3: 'h3', quote: 'blockquote' };
      exec('formatBlock', '<' + map[kind] + '>');
      const b = currentBlock();
      if (b) {
        b.removeAttribute('data-pstyle');
        if (kind === 'title' || kind === 'subtitle') b.setAttribute('data-kind', kind); else b.removeAttribute('data-kind');
      }
    }
    function insertHtml(html) { exec('insertHTML', html); }
    function insertTable() {
      const r = Math.max(1, Math.min(50, parseInt(prompt('How many rows?', '3'), 10) || 0));
      if (!r) return;
      const c = Math.max(1, Math.min(12, parseInt(prompt('How many columns?', '3'), 10) || 0));
      if (!c) return;
      insertHtml('<table><tbody>' + Array(r).fill('<tr>' + Array(c).fill('<td><br></td>').join('') + '</tr>').join('') + '</tbody></table><p><br></p>');
    }
    function insertLink() {
      const url = prompt('Link address (for example https://example.com)', 'https://');
      if (!url || url === 'https://') return;
      if (!/^(https?:|mailto:|#)/i.test(url)) { PW.toast('Use a web address that starts with https://, http://, mailto: or #.', 'error'); return; }
      const s = window.getSelection();
      if (s && !s.isCollapsed) exec('createLink', url); else insertHtml('<a href="' + K.esc(url) + '">' + K.esc(url) + '</a>');
    }
    function insertImage() {
      saveSel();
      const inp = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/gif', hidden: true });
      inp.addEventListener('change', async () => {
        const f = inp.files && inp.files[0]; inp.remove(); if (!f) return;
        if (f.size > 15 * 1024 * 1024) { PW.toast('That picture is too large (over 15 MB).', 'error'); return; }
        const u = new Uint8Array(await f.arrayBuffer()), mime = f.type || K.mimeOf(f.name);
        if (!/^image\/(png|jpeg|gif)$/.test(mime)) { PW.toast('Pictures need to be PNG, JPG or GIF.', 'error'); return; }
        const sz = K.imageSize(u), w = sz ? Math.min(sz.w, 624) : 400;
        insertHtml('<img src="' + K.dataUrl(u, mime) + '" width="' + w + '" alt="' + K.esc(K.base(f.name)) + '">');
      });
      document.body.appendChild(inp); inp.click();
    }
    /* ---- Word-style tools ---- */
    const PT = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];
    const FONTS = ['Calibri', 'Aptos', 'Arial', 'Cambria', 'Georgia', 'Times New Roman', 'Garamond', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Segoe UI', 'Courier New', 'Comic Sans MS'];
    const inEditor = (n) => n && editor.contains(n);
    const selRange = () => { const sl = window.getSelection(); return sl && sl.rangeCount && inEditor(sl.anchorNode) ? sl.getRangeAt(0) : null; };
    /** Sets a text style on the selection: the browser marks it with a placeholder font tag, which then becomes a styled span. */
    function styleText(prop, value) {
      if (viewOnly) return;
      exec('styleWithCSS', false);
      exec('fontSize', '7');
      const marks = Array.from(editor.querySelectorAll('font[size="7"]')), made = [];
      for (const f of marks) {
        const sp = document.createElement('span'); sp.style[prop] = value;
        while (f.firstChild) sp.appendChild(f.firstChild);
        // inner spans with the same style would win, so clear theirs
        sp.querySelectorAll('[style]').forEach((x) => { x.style[prop] = ''; if (!x.getAttribute('style')) x.removeAttribute('style'); });
        f.replaceWith(sp); made.push(sp);
      }
      if (made.length) { const r = document.createRange(); r.setStart(made[0], 0); r.setEnd(made[made.length - 1], made[made.length - 1].childNodes.length); const sl = window.getSelection(); sl.removeAllRanges(); sl.addRange(r); saveSel(); }
      setDirty(true); paintState();
    }
    function curSize() { const r = selRange(); let n = r ? r.startContainer : null; if (n && n.nodeType === 3) n = n.parentNode; if (!n || !inEditor(n)) return 11; const px = parseFloat(getComputedStyle(n).fontSize) || 14.67; return Math.round(px * 0.75 * 2) / 2; }
    function curFont() { const r = selRange(); let n = r ? r.startContainer : null; if (n && n.nodeType === 3) n = n.parentNode; if (!n || !inEditor(n)) return ''; const ff = getComputedStyle(n).fontFamily || ''; return ff.split(',')[0].replace(/["']/g, '').trim(); }
    function growText(dir) { const c = curSize(); const next = dir > 0 ? PT.find((x) => x > c) || 72 : PT.slice().reverse().find((x) => x < c) || 8; styleText('fontSize', next + 'pt'); }
    function blocksInSel() {
      const r = selRange(); if (!r) return [];
      const all = Array.from(editor.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,div:not(.we-page)')).filter((b) => !b.querySelector('p,h1,h2,h3,h4,h5,h6,li,blockquote'));
      const hit = all.filter((b) => r.intersectsNode(b));
      if (hit.length) return hit;
      const b = currentBlock(); return b ? [b] : [];
    }
    function lineSpacing(v) { if (viewOnly) return; for (const b of blocksInSel()) b.style.lineHeight = String(v); setDirty(true); }
    function caretCell() { const r = selRange(); let n = r ? r.startContainer : null; while (n && n !== editor && !(n.nodeType === 1 && (n.tagName === 'TD' || n.tagName === 'TH'))) n = n.parentNode; return n && n !== editor ? n : null; }
    function placeIn(cell) { const r = document.createRange(); r.selectNodeContents(cell); r.collapse(true); const sl = window.getSelection(); sl.removeAllRanges(); sl.addRange(r); saveSel(); }
    function cellIndex(td) { return Array.from(td.parentNode.cells).indexOf(td); }
    function newCell(like) { const c = document.createElement(like && like.tagName === 'TH' ? 'th' : 'td'); c.innerHTML = '<br>'; if (like && like.getAttribute('data-tcpr')) c.setAttribute('data-tcpr', like.getAttribute('data-tcpr').replace(/<w:gridSpan[^>]*\/>|<w:vMerge[^>]*\/>/g, '')); return c; }
    function tableOp(op) {
      if (viewOnly) return;
      const td = caretCell();
      if (!td) { PW.toast('Put the cursor in a table first.', 'info'); return; }
      const tr = td.parentNode, table = td.closest('table'), ci = cellIndex(td);
      if (op === 'rowAbove' || op === 'rowBelow') { const n = document.createElement('tr'); for (const c of Array.from(tr.cells)) { const x = newCell(c); if (c.colSpan > 1) x.colSpan = c.colSpan; n.appendChild(x); } tr.parentNode.insertBefore(n, op === 'rowAbove' ? tr : tr.nextSibling); placeIn(n.cells[Math.min(ci, n.cells.length - 1)]); }
      else if (op === 'colLeft' || op === 'colRight') { for (const row of Array.from(table.rows)) { const ref = row.cells[Math.min(ci, row.cells.length - 1)]; const x = newCell(ref); row.insertBefore(x, op === 'colLeft' ? ref : ref ? ref.nextSibling : null); } table.removeAttribute('data-grid'); placeIn(tr.cells[op === 'colLeft' ? ci : ci + 1]); }
      else if (op === 'delRow') { const next = tr.nextElementSibling || tr.previousElementSibling; tr.remove(); if (!table.rows.length) table.remove(); else if (next) placeIn(next.cells[Math.min(ci, next.cells.length - 1)]); }
      else if (op === 'delCol') { for (const row of Array.from(table.rows)) { const c = row.cells[Math.min(ci, row.cells.length - 1)]; if (c && row.cells.length > 1) c.remove(); else if (c && table.rows[0].cells.length <= 1) { table.remove(); break; } } table.removeAttribute('data-grid'); }
      else if (op === 'delTable') { const after = table.nextElementSibling; table.remove(); if (after) placeIn(after); }
      setDirty(true);
    }
    /* find and replace */
    let findBar = null;
    function textNodes() { const out = [], wk = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT); let n; while ((n = wk.nextNode())) out.push(n); return out; }
    function findNext(q, opt) {
      opt = opt || {};
      if (!q) return false;
      const nodes = textNodes(), cs = !!opt.matchCase, norm = (x) => (cs ? x : x.toLowerCase()), nq = norm(q);
      const r = selRange();
      let startNode = r ? r.endContainer : null, startOff = r ? r.endOffset : 0;
      let i = startNode && startNode.nodeType === 3 ? nodes.indexOf(startNode) : -1;
      if (i < 0 && startNode) { i = nodes.findIndex((n) => startNode.compareDocumentPosition(n) & 4 || startNode.contains(n)) - 1; startOff = Infinity; if (i < -1) i = -1; }
      const order = [];
      for (let k = Math.max(i, 0); k < nodes.length; k++) order.push([nodes[k], k === i ? startOff : 0]);
      for (let k = 0; k <= Math.max(i, 0) && k < nodes.length; k++) order.push([nodes[k], 0]);
      for (const [n, from] of order) {
        const at = norm(n.data).indexOf(nq, from === Infinity ? n.data.length : from);
        if (at >= 0) { const rr = document.createRange(); rr.setStart(n, at); rr.setEnd(n, at + q.length); const sl = window.getSelection(); sl.removeAllRanges(); sl.addRange(rr); saveSel(); const el = n.parentNode; if (el && el.scrollIntoView) try { el.scrollIntoView({ block: 'center' }); } catch (e) { /* old browsers */ } return true; }
      }
      PW.toast('“' + q + '” was not found in the document.', 'info'); return false;
    }
    function replaceOne(q, w, opt) {
      if (viewOnly || !q) return false;
      const r = selRange(), cur = r ? r.toString() : '';
      if (cur && (opt && opt.matchCase ? cur === q : cur.toLowerCase() === q.toLowerCase())) { const n = r.startContainer; if (n.nodeType === 3 && r.endContainer === n) { n.replaceData(r.startOffset, r.endOffset - r.startOffset, w); const rr = document.createRange(); rr.setStart(n, r.startOffset + w.length); rr.collapse(true); const sl = window.getSelection(); sl.removeAllRanges(); sl.addRange(rr); setDirty(true); } }
      return findNext(q, opt);
    }
    function replaceAll(q, w, opt) {
      if (viewOnly || !q) return 0;
      const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), (opt && opt.matchCase) ? 'g' : 'gi');
      let n = 0;
      for (const t of textNodes()) { const v = t.data.replace(re, () => { n++; return w; }); if (v !== t.data) t.data = v; }
      if (n) setDirty(true);
      PW.toast(n ? 'Replaced ' + K.plural(n, 'match') .replace('matchs', 'matches') + '.' : '“' + q + '” was not found in the document.', n ? 'ok' : 'info');
      return n;
    }
    function openFind(replace) {
      if (!findBar) {
        const fi = h('input', { type: 'search', placeholder: 'Find', 'aria-label': 'Find' }), ri = h('input', { type: 'text', placeholder: 'Replace with', 'aria-label': 'Replace with' });
        const mc = h('input', { type: 'checkbox', 'aria-label': 'Match case' });
        const o = () => ({ matchCase: mc.checked });
        fi.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); findNext(fi.value, o()); fi.focus(); } if (e.key === 'Escape') closeFind(); });
        ri.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); replaceOne(fi.value, ri.value, o()); } if (e.key === 'Escape') closeFind(); });
        findBar = h('div', { class: 'we-find', role: 'search' }, fi,
          h('button', { type: 'button', class: 'btn btn-sm', onClick: () => findNext(fi.value, o()) }, 'Find next'),
          h('span', { class: 'we-rep' }, ri, h('button', { type: 'button', class: 'btn btn-sm', onClick: () => replaceOne(fi.value, ri.value, o()) }, 'Replace'), h('button', { type: 'button', class: 'btn btn-sm', onClick: () => replaceAll(fi.value, ri.value, o()) }, 'Replace all')),
          h('label', { class: 'we-mc' }, mc, 'Match case'),
          h('button', { type: 'button', class: 'btn btn-sm', 'aria-label': 'Close find', onClick: closeFind }, '×'));
        findBar.fi = fi; findBar.ri = ri;
        toolbar.after(findBar);
      }
      findBar.hidden = false; findBar.classList.toggle('with-rep', !!replace || findBar.classList.contains('with-rep'));
      const r = selRange(); if (r && !r.collapsed && r.toString().length < 80) findBar.fi.value = r.toString();
      findBar.fi.focus(); findBar.fi.select && findBar.fi.select();
    }
    function closeFind() { if (findBar) findBar.hidden = true; editor.focus(); restoreSel(); }
    function setPage(k, v) { editor.pnPage = Object.assign({ size: 'letter', orient: 'portrait', margins: 'normal' }, editor.pnPage || pageOf(), { [k]: v }); applyPageLook(); setDirty(true); }
    function pageOf() { const x = (model && model.sectXml) || ''; const w = +((/pgSz[^>]*w:w="(\d+)"/.exec(x) || [])[1] || 12240), hh = +((/pgSz[^>]*w:h="(\d+)"/.exec(x) || [])[1] || 15840); const a = Math.min(w, hh), b = Math.max(w, hh); return { size: Math.abs(a - 11906) < 60 && Math.abs(b - 16838) < 60 ? 'a4' : b > 19000 ? 'legal' : 'letter', orient: w > hh ? 'landscape' : 'portrait', margins: 'normal' }; }
    function applyPageLook() { const pg = editor.pnPage; if (!pg) return; const sz = { letter: [816, 1056], a4: [794, 1123], legal: [816, 1344] }[pg.size]; const land = pg.orient === 'landscape'; editor.style.width = (land ? sz[1] : sz[0]) + 'px'; editor.style.minHeight = (land ? sz[0] : sz[1]) + 'px'; const m = { normal: [96, 96], narrow: [48, 48], moderate: [96, 72], wide: [96, 192] }[pg.margins]; editor.style.setProperty('--pad', m[1] + 'px'); editor.style.paddingTop = editor.style.paddingBottom = m[0] + 'px'; }
    let fontSel, sizeSel;
    function paintState() {
      if (!fontSel || !editor) return;
      const f = curFont(), z = curSize();
      fontSel.value = FONTS.find((x) => x.toLowerCase() === f.toLowerCase()) || '';
      if (!fontSel.value && f) { fontSel.options[0].textContent = f; } else fontSel.options[0].textContent = 'Font';
      sizeSel.value = PT.includes(z) ? String(z) : ''; sizeSel.options[0].textContent = PT.includes(z) ? 'Size' : String(z);
      if (toolbar) for (const [cmd, lab] of [['bold', 'Bold (Ctrl+B)'], ['italic', 'Italic (Ctrl+I)'], ['underline', 'Underline (Ctrl+U)']]) { const b = toolbar.querySelector('[aria-label="' + lab + '"]'); let on = false; try { on = document.queryCommandState(cmd); } catch (e) { /* not supported */ } if (b) b.classList.toggle('on', !!on); }
    }
    /** Word's keyboard shortcuts. */
    function onKey(e) {
      if (viewOnly) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); openFind(false); } return; }
      const ctrl = e.ctrlKey || e.metaKey, k = e.key.length === 1 ? e.key.toLowerCase() : e.key, sh = e.shiftKey, alt = e.altKey;
      const go = (fn) => { e.preventDefault(); fn(); };
      if (e.key === 'Tab' && !ctrl && !alt) {
        const td = caretCell();
        if (td) return go(() => { const cells = Array.from(td.closest('table').querySelectorAll('td,th')).filter((c) => c.closest('table') === td.closest('table')); const i = cells.indexOf(td); if (sh) { if (i > 0) placeIn(cells[i - 1]); } else if (i < cells.length - 1) placeIn(cells[i + 1]); else tableOp('rowBelow'); });
        const b = currentBlock();
        if (b && b.tagName === 'LI') return go(() => exec(sh ? 'outdent' : 'indent'));
        if (!sh) return go(() => exec('insertText', '\t'));
        return;
      }
      if (!ctrl) return;
      if (alt && !sh && (k === '1' || k === '2' || k === '3')) return go(() => setBlock('h' + k));
      if (sh && k === 'n') return go(() => setBlock('p'));
      if (alt) return;
      if (!sh && k === 'b') return go(() => exec('bold'));
      if (!sh && k === 'i') return go(() => exec('italic'));
      if (!sh && k === 'u') return go(() => exec('underline'));
      if (!sh && k === 'e') return go(() => exec('justifyCenter'));
      if (!sh && k === 'l') return go(() => exec('justifyLeft'));
      if (!sh && k === 'r') return go(() => exec('justifyRight'));
      if (!sh && k === 'j') return go(() => exec('justifyFull'));
      if (sh && k === 'l') return go(() => exec('insertUnorderedList'));
      if (!sh && k === 'm') return go(() => exec('indent'));
      if (sh && k === 'm') return go(() => exec('outdent'));
      if (!sh && k === 'k') return go(insertLink);
      if (e.key === 'Enter') return go(() => insertHtml('<span class="we-pb" contenteditable="false" data-pb="1"></span>'));
      if (!sh && k === 's') return go(() => save('docx'));
      if (!sh && k === 'p') return go(() => window.print());
      if (!sh && k === 'f') return go(() => openFind(false));
      if (!sh && k === 'h') return go(() => openFind(true));
      if (!sh && (k === ']')) return go(() => growText(1));
      if (!sh && (k === '[')) return go(() => growText(-1));
      if (sh && (k === '>' || k === '.')) return go(() => growText(1));
      if (sh && (k === '<' || k === ',')) return go(() => growText(-1));
      if (!sh && k === '=') return go(() => exec('subscript'));
      if (sh && (k === '+' || k === '=')) return go(() => exec('superscript'));
      if (!sh && k === ' ') return go(() => exec('removeFormat'));
      if (!sh && k === '1') return go(() => lineSpacing(1));
      if (!sh && k === '5') return go(() => lineSpacing(1.5));
      if (!sh && k === '2') return go(() => lineSpacing(2));
      if (sh && k === 'a') return go(() => { const r = selRange(); if (r && !r.collapsed) styleText('textTransform', 'uppercase'); });
    }
    function colorBtn(icon, label, cmd) {
      const inp = h('input', { type: 'color', value: cmd === 'foreColor' ? '#c00000' : '#ffff00', 'aria-label': label, title: label });
      const lab = h('label', { class: 'ok-color', title: label, onPointerdown: () => saveSel() }, PW.icon(icon, 17), h('i', { style: { color: inp.value } }), inp);
      inp.addEventListener('input', () => { lab.querySelector('i').style.color = inp.value; });
      inp.addEventListener('change', () => { exec('styleWithCSS', true); exec(cmd === 'hiliteColor' && !document.queryCommandSupported('hiliteColor') ? 'backColor' : cmd, inp.value); exec('styleWithCSS', false); });
      return lab;
    }
    function buildToolbar() {
      const sel = h('select', { 'aria-label': 'Paragraph style', onChange: () => { setBlock(sel.value); sel.value = ''; } },
        h('option', { value: '' }, 'Style'), h('option', { value: 'p' }, 'Normal text'), h('option', { value: 'title' }, 'Title'), h('option', { value: 'subtitle' }, 'Subtitle'),
        h('option', { value: 'h1' }, 'Heading 1'), h('option', { value: 'h2' }, 'Heading 2'), h('option', { value: 'h3' }, 'Heading 3'), h('option', { value: 'quote' }, 'Quote'));
      sel.addEventListener('pointerdown', saveSel); sel.addEventListener('focus', saveSel);
      const size = sizeSel = h('select', { 'aria-label': 'Font size', onChange: () => { if (size.value) styleText('fontSize', size.value + 'pt'); } },
        h('option', { value: '' }, 'Size'), PT.map((v) => h('option', { value: String(v) }, String(v))));
      size.addEventListener('pointerdown', saveSel); size.addEventListener('focus', saveSel);
      const font = fontSel = h('select', { 'aria-label': 'Font', onChange: () => { if (font.value) exec('fontName', font.value); paintState(); } },
        h('option', { value: '' }, 'Font'), FONTS.map((f) => h('option', { value: f, style: { fontFamily: f } }, f)));
      font.addEventListener('pointerdown', saveSel); font.addEventListener('focus', saveSel);
      const sp = h('select', { 'aria-label': 'Line spacing', onChange: () => { if (sp.value) lineSpacing(+sp.value); sp.value = ''; } }, h('option', { value: '' }, 'Spacing'), ['1', '1.15', '1.5', '2', '2.5', '3'].map((v) => h('option', { value: v }, v)));
      sp.addEventListener('pointerdown', saveSel); sp.addEventListener('focus', saveSel);
      const page = h('select', { 'aria-label': 'Page setup', onChange: () => { const [k, v] = page.value.split(':'); if (k) setPage(k, v); page.value = ''; } }, h('option', { value: '' }, 'Page'),
        h('optgroup', { label: 'Size' }, h('option', { value: 'size:letter' }, 'Letter'), h('option', { value: 'size:a4' }, 'A4'), h('option', { value: 'size:legal' }, 'Legal')),
        h('optgroup', { label: 'Orientation' }, h('option', { value: 'orient:portrait' }, 'Portrait'), h('option', { value: 'orient:landscape' }, 'Landscape')),
        h('optgroup', { label: 'Margins' }, h('option', { value: 'margins:normal' }, 'Normal margins'), h('option', { value: 'margins:narrow' }, 'Narrow margins'), h('option', { value: 'margins:moderate' }, 'Moderate margins'), h('option', { value: 'margins:wide' }, 'Wide margins')));
      const b = (i, l, f) => K.tb(i, l, f);
      toolbar = h('div', { class: 'ok-toolbar', role: 'toolbar', 'aria-label': 'Formatting' },
        b('undo-2', 'Undo (Ctrl+Z)', () => exec('undo')), b('redo-2', 'Redo (Ctrl+Y)', () => exec('redo')), K.sep(),
        sel, font, size, b('a-arrow-up', 'Grow font (Ctrl+])', () => growText(1)), b('a-arrow-down', 'Shrink font (Ctrl+[)', () => growText(-1)), K.sep(),
        b('bold', 'Bold (Ctrl+B)', () => exec('bold')), b('italic', 'Italic (Ctrl+I)', () => exec('italic')), b('underline', 'Underline (Ctrl+U)', () => exec('underline')), b('strikethrough', 'Strikethrough', () => exec('strikeThrough')),
        b('subscript', 'Subscript (Ctrl+=)', () => exec('subscript')), b('superscript', 'Superscript (Ctrl+Shift+=)', () => exec('superscript')),
        colorBtn('baseline', 'Text colour', 'foreColor'), colorBtn('highlighter', 'Highlight', 'hiliteColor'), K.sep(),
        b('align-left', 'Align left (Ctrl+L)', () => exec('justifyLeft')), b('align-center', 'Centre (Ctrl+E)', () => exec('justifyCenter')), b('align-right', 'Align right (Ctrl+R)', () => exec('justifyRight')), b('align-justify', 'Justify (Ctrl+J)', () => exec('justifyFull')), sp, K.sep(),
        b('list', 'Bulleted list (Ctrl+Shift+L)', () => exec('insertUnorderedList')), b('list-ordered', 'Numbered list', () => exec('insertOrderedList')), b('indent-decrease', 'Decrease indent (Ctrl+Shift+M)', () => exec('outdent')), b('indent-increase', 'Increase indent (Ctrl+M)', () => exec('indent')), K.sep(),
        b('link', 'Add link (Ctrl+K)', insertLink), b('image-plus', 'Add picture', insertImage), b('table', 'Add table', insertTable), b('file-minus', 'Page break (Ctrl+Enter)', () => insertHtml('<span class="we-pb" contenteditable="false" data-pb="1"></span>')), K.sep(),
        b('between-horizontal-start', 'Insert row above', () => tableOp('rowAbove')), b('between-horizontal-end', 'Insert row below', () => tableOp('rowBelow')), b('between-vertical-start', 'Insert column left', () => tableOp('colLeft')), b('between-vertical-end', 'Insert column right', () => tableOp('colRight')),
        b('rows-3', 'Delete row', () => tableOp('delRow')), b('columns-3', 'Delete column', () => tableOp('delCol')), b('trash-2', 'Delete table', () => tableOp('delTable')), K.sep(),
        b('search', 'Find (Ctrl+F)', () => openFind(false)), b('replace', 'Replace (Ctrl+H)', () => openFind(true)), page, b('remove-formatting', 'Clear formatting (Ctrl+Space)', () => exec('removeFormat')));
      return toolbar;
    }
    function setMode(ro) {
      viewOnly = ro;
      editor.setAttribute('contenteditable', ro ? 'false' : 'true');
      if (toolbar) toolbar.hidden = ro;
      if (modeBtn) PW.clear(modeBtn).append(PW.icon(ro ? 'pencil' : 'eye', 16), h('span', null, ro ? 'Edit this document' : 'Read only'));
    }
    function show(m, f) {
      opened = true; model = m; file = f; base = f ? K.base(f.name) : 'document';
      editor.pnPage = null; editor.style.minHeight = ''; editor.style.paddingTop = editor.style.paddingBottom = '';
      editor.innerHTML = m ? m.html : '<h1 data-kind="title"><br></h1><p><br></p>';
      if (m) {
        editor.style.setProperty('--fs', m.defSize + 'pt');
        if (m.defFont) editor.style.setProperty('--ff', cssFont(m.defFont));
        editor.style.width = m.pageW + 'px';
        editor.style.setProperty('--pad', Math.min(m.padX, 140) + 'px');
      } else { editor.style.width = '816px'; }
      setDirty(false);
      setMode(viewOnly);
    }
    async function save(kind) {
      try {
        if (kind === 'docx') {
          const blob = await writeDocx(editor, model);
          PW.download(blob, base + '.docx');
          setDirty(false);
          return blob;
        }
        if (kind === 'html') {
          const html = '<!doctype html><meta charset="utf-8"><title>' + K.esc(base) + '</title><style>body{max-width:760px;margin:40px auto;font:16px/1.5 system-ui,sans-serif;padding:0 16px}table{border-collapse:collapse}td{border:1px solid #bbb;padding:4px 7px}img{max-width:100%}</style>' + cleanHtml(editor);
          const blob = new Blob([html], { type: 'text/html' }); PW.download(blob, base + '.html'); return blob;
        }
        const blob = new Blob([editor.innerText.replace(/\n{3,}/g, '\n\n')], { type: 'text/plain' }); PW.download(blob, base + '.txt'); return blob;
      } catch (e) { PW.toast(e.message || 'The file could not be saved.', 'error'); return null; }
    }
    const api = { get editor() { return editor; }, get model() { return model; }, save, load: (f, s) => sh.load(f, s), newDoc: null, setMode, get dirty() { return dirty; }, styleText, growText, lineSpacing, tableOp, findNext, replaceOne, replaceAll, openFind, setPage, get findBar() { return findBar; }, get toolbar() { return toolbar; } };

    sh = PW.shell(root, {
      mode: 'file', accept: ACCEPT, stage: false, wide: false, icon: 'file-type', panelTitle: viewOnly ? 'Document' : 'Document',
      title: viewOnly ? 'Drop a Word file (.docx) to read it' : 'Drop a Word file (.docx) to edit it',
      hint: 'Opened here in your browser and never uploaded. Works offline.',
      sample: { name: 'Sample Word file' },
      onReady(s) {
        editor = h('div', { class: 'we-page', contenteditable: 'true', spellcheck: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Document' });
        editor.addEventListener('input', () => setDirty(true));
        editor.addEventListener('keydown', onKey);
        editor.addEventListener('keyup', () => { saveSel(); paintState(); }); editor.addEventListener('mouseup', () => { saveSel(); paintState(); });
        editor.addEventListener('keyup', saveSel); editor.addEventListener('mouseup', saveSel); editor.addEventListener('touchend', saveSel);
        editor.addEventListener('blur', saveSel);
        editor.addEventListener('paste', (e) => {
          // keep pasted text clean: plain text only, unless it is a picture
          if (viewOnly) return;
          const cd = e.clipboardData; if (!cd) return;
          const img = Array.from(cd.items || []).find((it) => /^image\/(png|jpeg|gif)$/.test(it.type));
          if (img) {
            e.preventDefault();
            const f = img.getAsFile(); f.arrayBuffer().then((b) => { const u = new Uint8Array(b), sz = K.imageSize(u); insertHtml('<img src="' + K.dataUrl(u, img.type) + '" width="' + (sz ? Math.min(sz.w, 624) : 400) + '" alt="">'); });
            return;
          }
          const t = cd.getData('text/plain');
          if (t != null && !cd.getData('text/html')) { e.preventDefault(); document.execCommand('insertText', false, t); }
        });
        editor.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a'); if (a && viewOnly && /^https?:/i.test(a.getAttribute('href') || '')) window.open(a.href, '_blank', 'noopener'); });
        const scroll = h('div', { class: 'we-scroll' }, editor);
        s.main.appendChild(h('div', { class: 'ok-wrap' }, buildToolbar(), scroll));
        facts = h('div', { class: 'ok-facts' });
        saveBtn = h('button', { type: 'button', class: 'btn btn-primary btn-block', onClick: () => save('docx') }, PW.icon('download', 18), h('span', null, 'Save as Word (.docx)'));
        modeBtn = h('button', { type: 'button', class: 'btn btn-block', onClick: () => setMode(!viewOnly) });
        s.panelBody.append(facts,
          h('p', { class: 'ok-note' }, 'Edit the text right on the page. Word shortcuts work, like Ctrl+B, Ctrl+E, Ctrl+Alt+1 for a heading, Ctrl+] for bigger text, Ctrl+Enter for a page break and Ctrl+F to find. Saving keeps the original file\'s styles, page setup, headers, footers, spacing and table borders. Shapes, equations and footnotes show as grey labels and are kept as they were.'));
        s.footer.append(h('div', { class: 'export ok-saves' }, h('div', { class: 'export-head' }, h('span', null, 'Save')), saveBtn,
          h('div', { class: 'ok-row' }, h('button', { type: 'button', class: 'btn btn-sm', onClick: () => save('html') }, 'Web page'), h('button', { type: 'button', class: 'btn btn-sm', onClick: () => save('txt') }, 'Text'), h('button', { type: 'button', class: 'btn btn-sm', onClick: () => window.print() }, 'Print')),
          modeBtn));
        setMode(viewOnly);
      },
      async onLoad(files) {
        const f = files[0];
        if (!f) return;
        if (f.pnBlank) { show(null, null); return; }
        if (/\.(doc|dot)$/i.test(f.name || '')) { PW.toast('This is an older .doc file. Open it in Word or Google Docs, save it as .docx, then try again.', 'error'); sh.ws.reset.click(); return; }
        if (f.size > 60 * 1024 * 1024) { PW.toast('That file is too large (over 60 MB).', 'error'); sh.ws.reset.click(); return; }
        try { show(await readDocx(new Uint8Array(await f.arrayBuffer())), f); }
        catch (e) { PW.toast(e.message || 'This file could not be opened.', 'error'); sh.ws.reset.click(); }
      },
      onReset() { opened = false; model = null; file = null; setDirty(false); },
    });
    // the dropzone also offers a blank document
    if (!viewOnly) {
      sh.dz.appendChild(h('div', { class: 'ok-start' }, h('button', { type: 'button', class: 'btn', onClick: (e) => { e.stopPropagation(); api.newDoc(); } }, PW.icon('file-plus', 16), h('span', null, 'Start a blank document'))));
    }
    const baseLoad = sh.load;
    sh.load = async (files, smp) => {
      if (smp) { try { files = [await sampleDocx()]; } catch (e) { PW.toast(e.message, 'error'); return; } }
      return baseLoad(files, null);
    };
    api.newDoc = () => { const f = new File([], 'Document.docx'); f.pnBlank = true; return baseLoad([f], null); };
    api.unmount = unguard;
    api.isDirty = () => dirty && !viewOnly; api.fileName = () => (opened ? (file ? file.name : 'New document') : '');
    return api;
  }

  function cleanHtml(el) {
    const c = el.cloneNode(true);
    c.querySelectorAll('[data-raw]:not(img),[data-pb]').forEach((n) => n.remove());
    c.querySelectorAll('*').forEach((n) => { for (const a of Array.from(n.attributes)) if (/^data-|^contenteditable$/.test(a.name)) n.removeAttribute(a.name); });
    return c.innerHTML;
  }

  async function sampleDocx() {
    if (!PW.tools['word-to-pdf']) await PW.loadScript('tools/word-to-pdf.js');
    return PW.tools['word-to-pdf'].sampleDocx();
  }

  const ready = () => PW.loadScript(KIT).then(() => { K = PW.officeKit; });
  function define(id, readOnly) {
    PW.define(id, {
      mountWait: 800,
      mount(root) {
        const p = ready().then(() => { const w = !readOnly && root.classList && root.classList.contains('tool-root') ? K.appWindow(root, { id }) : null; const a = mountEditor(root, readOnly); if (w) w.bind(a); return a; });
        return { load: async (f, s) => (await p).load(f, s), ready: p, destroy: () => p.then((a) => a.unmount && a.unmount()) };
      },
      readDocx: (b) => ready().then(() => readDocx(b)), writeDocx: (e, m) => ready().then(() => writeDocx(e, m)), sampleDocx,
      async selfTest(t) { return selfTest(t, id, readOnly); },
    });
  }

  async function selfTest(t, id, readOnly) {
    await ready();
    const fflate = await PW.lib('fflate');
    const out = [];
    const f = await sampleDocx(), bytes = new Uint8Array(await f.arrayBuffer());
    const m = await readDocx(bytes);
    out.push({ name: 'a Word file opens with its title, headings, bold, italic, link, lists, quote and table', ok: /data-kind="title"/.test(m.html) && /<h1[^>]*>Done so far/.test(m.html) && /<b>sample<\/b>/.test(m.html) && /<i>a few<\/i>/.test(m.html) && /href="https:\/\/example\.com\/plan"/.test(m.html) && /<ul><li[^>]*>Picked the venue<\/li><li[^>]*>Sent the invites<ul><li[^>]*>Forty people/.test(m.html) && /<ol><li[^>]*>Book the caterer/.test(m.html) && /<blockquote/.test(m.html) && /<table/.test(m.html), info: m.html.slice(0, 300) });
    if (readOnly) {
      const root = h('div'); document.body.appendChild(root);
      const api = await PW.tools[id].mount(root).ready;
      await api.load([f]);
      out.push({ name: 'UI: the viewer shows the document read only', ok: api.editor.getAttribute('contenteditable') === 'false' && /Forty people said yes/.test(api.editor.textContent), info: api.editor.textContent.slice(0, 60) });
      root.remove();
      return out;
    }
    // edit, save, read back
    const ed = document.createElement('div');
    ed.innerHTML = m.html;
    ed.querySelector('h1').textContent = 'Project update, edited';
    const p = ed.querySelector('p'); p.innerHTML += ' <span style="color: rgb(192, 0, 0); font-size: 14pt">Red text</span> and <u>under</u>.';
    ed.insertAdjacentHTML('beforeend', '<h2>New section</h2><ol><li>One</li><li>Two<ul><li>Two a</li></ul></li></ol><p style="text-align: center">Centred</p><table><tbody><tr><td>A1</td><td>B1</td></tr><tr><td>A2</td><td>B2</td></tr></tbody></table>');
    const blob = await writeDocx(ed, m), back = new Uint8Array(await blob.arrayBuffer());
    const z = fflate.unzipSync(back), docXml = K.dec(z['word/document.xml']);
    const wellFormed = !new DOMParser().parseFromString(docXml, 'application/xml').getElementsByTagName('parsererror').length && !new DOMParser().parseFromString(K.dec(z['word/numbering.xml']), 'application/xml').getElementsByTagName('parsererror').length && !new DOMParser().parseFromString(K.dec(z['word/styles.xml']), 'application/xml').getElementsByTagName('parsererror').length;
    out.push({ name: 'saving writes a well-formed .docx with styles and numbering', ok: wellFormed && /<w:numbering/.test(K.dec(z['word/numbering.xml'])), info: docXml.length + ' bytes' });
    const m2 = await readDocx(back);
    out.push({ name: 'what was saved opens again with the edits: title, red 14 pt text, underline, new heading, numbered and nested list, centred text, table', ok: /data-kind="title"[^>]*>Project update, edited/.test(m2.html) && /color:#C00000;font-size:14pt">Red text/.test(m2.html) && /<u>under<\/u>/.test(m2.html) && /<h2[^>]*>New section<\/h2>/.test(m2.html) && /<ol><li[^>]*>One<\/li><li[^>]*>Two<ul><li[^>]*>Two a/.test(m2.html) && /text-align:center">Centred/.test(m2.html) && /<td[^>]*><p[^>]*>B2<\/p><\/td>/.test(m2.html) && /<b>sample<\/b>/.test(m2.html) && /href="https:\/\/example\.com\/plan"/.test(m2.html), info: m2.html.slice(-700) });
    // a blank document
    const ed2 = document.createElement('div'); ed2.innerHTML = '<h1 data-kind="title">Hello</h1><p>First <b>bold</b> line</p><p><img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEUlEQVR4nGP8z8DwnwEIGAEAGuQB/7v8F1cAAAAASUVORK5CYII=" width="20"></p>';
    const b3 = await writeDocx(ed2, null), m3 = await readDocx(new Uint8Array(await b3.arrayBuffer()));
    out.push({ name: 'a new blank document saves with a title, bold text and a picture', ok: /data-kind="title"[^>]*>Hello/.test(m3.html) && /<b>bold<\/b>/.test(m3.html) && /<img src="data:image\/png;base64,/.test(m3.html), info: m3.html.slice(0, 200) });
    let refused = '';
    try { await readDocx(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1, 2, 3])); } catch (e) { refused = e.message; }
    out.push({ name: 'an old .doc gets a clear message', ok: /save it as \.docx/.test(refused), info: refused });
    // UI
    const root = h('div'); document.body.appendChild(root);
    const api = await PW.tools[id].mount(root).ready;
    await api.load([f]);
    out.push({ name: 'UI: the editor opens the file ready to edit', ok: api.editor.getAttribute('contenteditable') === 'true' && /Forty people said yes/.test(api.editor.textContent), info: api.editor.textContent.slice(0, 60) });
    api.editor.querySelector('p').append(' Added in the editor.');
    const saved = await api.save('docx');
    const m4 = saved ? await readDocx(new Uint8Array(await saved.arrayBuffer())) : null;
    out.push({ name: 'UI: Save as Word writes the edit', ok: !!m4 && /Added in the editor\./.test(m4.html), info: m4 ? 'ok' : 'none' });
    root.remove();
    return out;
  }

  define('word-editor', false);
  define('word-viewer', true);
})(window.PW);
