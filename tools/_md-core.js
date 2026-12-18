/* Markdown core: the logic behind the Markdown tools in Developer tools (tables, lint, stats, plain text,
 * heading tools, escaping, emoji, front matter, splitting and merging, other markups, badges, slides and
 * the section builder). Pure functions, no screen code. Uses the Markdown reader in tools/_text-kit.js.
 * Everything runs in the browser on this device. */
(function (PW) {
  'use strict';
  const nl = (s) => String(s == null ? '' : s).replace(/\r\n?/g, '\n');
  const T = () => PW.textKit;
  const FENCE = /^ {0,3}(`{3,}|~{3,})/;

  /** Calls fn(line, index) only for lines outside fenced code blocks; returns the lines (changed or not). */
  function eachOutsideCode(lines, fn) {
    let fence = null;
    return lines.map((l, i) => {
      const m = FENCE.exec(l);
      if (fence) { if (m && m[1][0] === fence[0] && m[1].length >= fence.length && !l.slice(m[0].length).trim()) fence = null; return l; }
      if (m) { fence = m[1]; return l; }
      const r = fn(l, i);
      return r == null ? l : r;
    });
  }
  /** Which lines are inside (or open/close) a fenced code block. */
  function codeMask(lines) {
    const mask = new Array(lines.length).fill(false);
    let fence = null;
    lines.forEach((l, i) => {
      const m = FENCE.exec(l);
      if (fence) { mask[i] = true; if (m && m[1][0] === fence[0] && m[1].length >= fence.length && !l.slice(m[0].length).trim()) fence = null; return; }
      if (m) { fence = m[1]; mask[i] = true; }
    });
    return { mask, open: !!fence };
  }

  /* ================= delimited text (CSV, TSV, pasted spreadsheet cells) ================= */
  function guessDelim(text) {
    const first = nl(text).split('\n').find((l) => l.trim()) || '';
    const count = (c) => first.split(c).length - 1;
    if (count('\t')) return '\t';
    const semi = count(';'), comma = count(','), pipe = count('|');
    if (pipe > comma && pipe > semi) return '|';
    return semi > comma ? ';' : ',';
  }
  function parseDelimited(text, delim) {
    const s = nl(text);
    const d = !delim || delim === 'auto' ? guessDelim(s) : delim;
    if (d === '|') return s.split('\n').filter((l) => l.trim() && !/^\s*\|?\s*:?-{2,}/.test(l)).map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
      if (c === '"' && cell === '') { q = true; continue; }
      if (c === d) { row.push(cell); cell = ''; continue; }
      if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; continue; }
      cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((x) => String(x).trim() !== '')).map((r) => r.map((x) => String(x).trim()));
  }
  const csvCell = (v, d) => { v = String(v == null ? '' : v); return new RegExp('["\\n\\r' + (d === '\t' ? '\\t' : d.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) + ']').test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const toDelimited = (rows, d) => rows.map((r) => r.map((c) => csvCell(c, d || ',')).join(d || ',')).join('\n') + '\n';

  /* ================= Markdown tables ================= */
  // East Asian wide characters and emoji take two columns in a monospaced editor.
  const WIDE = /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6\u{1F300}-\u{1F64F}\u{1F900}-\u{1F9FF}\u{20000}-\u{3FFFD}]/u;
  function cellWidth(s) {
    let w = 0;
    for (const ch of (T() && T().graphemes ? T().graphemes(s) : Array.from(s))) w += WIDE.test(ch) ? 2 : /^\p{M}+$/u.test(ch) ? 0 : 1;
    return w;
  }
  const escCell = (s) => String(s == null ? '' : s).replace(/\r?\n/g, '<br>').replace(/(^|[^\\])\|/g, '$1\\|').replace(/(^|[^\\])\|/g, '$1\\|');
  /** rows[0] is the header. align: per column 'left' | 'center' | 'right' | ''. */
  function makeTable(rows, o) {
    o = Object.assign({ align: [], pretty: true, header: true, escape: true }, o);
    rows = (rows || []).filter((r) => r && r.length);
    if (!rows.length) return '';
    const cols = Math.max(...rows.map((r) => r.length));
    let body = rows.map((r) => Array.from({ length: cols }, (_, i) => (o.escape ? escCell(r[i]) : String(r[i] == null ? '' : r[i])).trim()));
    if (!o.header) body = [Array.from({ length: cols }, (_, i) => 'Column ' + (i + 1))].concat(body);
    const al = Array.from({ length: cols }, (_, i) => o.align[i] || '');
    const w = Array.from({ length: cols }, (_, i) => o.pretty ? Math.max(3, ...body.map((r) => cellWidth(r[i]))) : 3);
    const pad = (s, i) => {
      if (!o.pretty) return s;
      const gap = w[i] - cellWidth(s);
      if (al[i] === 'right') return ' '.repeat(gap) + s;
      if (al[i] === 'center') return ' '.repeat(Math.floor(gap / 2)) + s + ' '.repeat(Math.ceil(gap / 2));
      return s + ' '.repeat(gap);
    };
    const line = (r) => '| ' + r.map(pad).join(' | ') + ' |';
    const dash = (i) => { const n = w[i]; return al[i] === 'center' ? ':' + '-'.repeat(Math.max(1, n - 2)) + ':' : al[i] === 'right' ? '-'.repeat(Math.max(2, n - 1)) + ':' : al[i] === 'left' ? ':' + '-'.repeat(Math.max(2, n - 1)) : '-'.repeat(n); };
    return [line(body[0]), '| ' + al.map((_, i) => dash(i)).join(' | ') + ' |'].concat(body.slice(1).map(line)).join('\n');
  }
  const TDELIM = /^ {0,3}\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
  function splitRow(l) {
    let t = l.trim(); if (t.startsWith('|')) t = t.slice(1); if (t.endsWith('|') && !t.endsWith('\\|')) t = t.slice(0, -1);
    const cells = []; let cur = '', code = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (c === '\\' && t[i + 1] === '|') { cur += '\\|'; i++; continue; }
      if (c === '`') code = !code;
      if (c === '|' && !code) { cells.push(cur.trim()); cur = ''; } else cur += c;
    }
    cells.push(cur.trim());
    return cells;
  }
  /** Every pipe table in a Markdown text: { head, align, rows, start, end } (end is the last line index). */
  function findTables(md) {
    const L = nl(md).split('\n'), { mask } = codeMask(L), out = [];
    for (let i = 0; i + 1 < L.length; i++) {
      if (mask[i] || mask[i + 1] || !/\|/.test(L[i]) || !TDELIM.test(L[i + 1]) || !/-/.test(L[i + 1])) continue;
      const head = splitRow(L[i]);
      const align = splitRow(L[i + 1]).map((c) => /^:-+:$/.test(c) ? 'center' : /-+:$/.test(c) ? 'right' : /^:-/.test(c) ? 'left' : '');
      if (!/\|/.test(L[i + 1]) && head.length < 2) continue;
      const rows = []; let j = i + 2;
      while (j < L.length && !mask[j] && L[j].trim() && /\|/.test(L[j])) rows.push(splitRow(L[j++]));
      out.push({ head, align, rows, start: i, end: j - 1 });
      i = j - 1;
    }
    return out;
  }
  const unescCell = (s) => String(s).replace(/\\\|/g, '|').replace(/<br\s*\/?>/gi, '\n');
  function formatTables(md, o) {
    o = Object.assign({ pretty: true }, o);
    const L = nl(md).split('\n'), tabs = findTables(md);
    for (let k = tabs.length - 1; k >= 0; k--) {
      const t = tabs[k];
      const rows = [t.head].concat(t.rows);
      const txt = makeTable(rows, { align: o.align ? Array(t.head.length).fill(o.align) : t.align, pretty: o.pretty, escape: false });
      L.splice(t.start, t.end - t.start + 1, ...txt.split('\n'));
    }
    return { text: L.join('\n'), count: tabs.length };
  }

  /* ================= JSON to Markdown ================= */
  const cellOf = (v) => v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  function jsonToMd(value, o) {
    o = Object.assign({ pretty: true, nested: 'json' }, o);
    if (Array.isArray(value)) {
      if (!value.length) return '';
      if (value.every((x) => x && typeof x === 'object' && !Array.isArray(x))) {
        const keys = [];
        value.forEach((x) => Object.keys(x).forEach((k) => { if (!keys.includes(k)) keys.push(k); }));
        const al = keys.map((k) => value.every((x) => x[k] == null || typeof x[k] === 'number') && value.some((x) => typeof x[k] === 'number') ? 'right' : '');
        return makeTable([keys].concat(value.map((x) => keys.map((k) => cellOf(x[k])))), { align: al, pretty: o.pretty });
      }
      if (value.every((x) => Array.isArray(x))) return makeTable(value.map((r) => r.map(cellOf)), { pretty: o.pretty });
      return value.map((x) => '- ' + (x && typeof x === 'object' ? '`' + JSON.stringify(x) + '`' : cellOf(x))).join('\n');
    }
    if (value && typeof value === 'object') {
      if (o.nested === 'list') {
        const walk = (v, d) => Object.entries(v).map(([k, x]) => '  '.repeat(d) + '- **' + k + '**' + (x && typeof x === 'object' ? '\n' + (Array.isArray(x) ? x.map((y) => '  '.repeat(d + 1) + '- ' + (y && typeof y === 'object' ? '`' + JSON.stringify(y) + '`' : cellOf(y))).join('\n') : walk(x, d + 1)) : ': ' + cellOf(x))).join('\n');
        return walk(value, 0);
      }
      return makeTable([['Key', 'Value']].concat(Object.entries(value).map(([k, v]) => [k, cellOf(v)])), { pretty: o.pretty });
    }
    return cellOf(value);
  }

  /* ================= inline reader (shared by plain text and other markups) ================= */
  /** Inline Markdown -> nodes: { t: 'text'|'b'|'i'|'s'|'code'|'link'|'img'|'br'|'mark', v, kids, url } */
  function inlineNodes(src) {
    const out = [];
    let s = String(src), buf = '';
    const flush = () => { if (buf) out.push({ t: 'text', v: buf }); buf = ''; };
    while (s.length) {
      let m;
      if (s[0] === '\\' && s.length > 1 && /[\\`*_{}[\]()#+\-.!|~<>]/.test(s[1])) { buf += s[1]; s = s.slice(2); continue; }
      if ((m = /^ {2,}\n|^\\\n|^<br\s*\/?>/i.exec(s))) { flush(); out.push({ t: 'br' }); s = s.slice(m[0].length); continue; }
      if ((m = /^(`+)([\s\S]*?[^`])\1(?!`)/.exec(s))) { flush(); out.push({ t: 'code', v: m[2].replace(/^ (.*) $/, '$1') }); s = s.slice(m[0].length); continue; }
      if ((m = /^!\[([^\]]*)\]\(\s*<?([^\s)>]*)>?(?:\s+["'(]([^"')]*)["')])?\s*\)/.exec(s))) { flush(); out.push({ t: 'img', v: m[1], url: m[2], title: m[3] || '' }); s = s.slice(m[0].length); continue; }
      if ((m = /^\[((?:[^\[\]]|\[[^\[\]]*\])*)\]\(\s*<?([^\s)>]*)>?(?:\s+["'(]([^"')]*)["')])?\s*\)/.exec(s))) { flush(); out.push({ t: 'link', url: m[2], kids: inlineNodes(m[1]) }); s = s.slice(m[0].length); continue; }
      if ((m = /^<(https?:\/\/[^>\s]+)>/.exec(s))) { flush(); out.push({ t: 'link', url: m[1], kids: [{ t: 'text', v: m[1] }] }); s = s.slice(m[0].length); continue; }
      if ((m = /^(\*\*\*|___)(?=\S)([\s\S]*?\S)\1/.exec(s))) { flush(); out.push({ t: 'b', kids: [{ t: 'i', kids: inlineNodes(m[2]) }] }); s = s.slice(m[0].length); continue; }
      if ((m = /^(\*\*|__)(?=\S)([\s\S]*?\S)\1/.exec(s))) { flush(); out.push({ t: 'b', kids: inlineNodes(m[2]) }); s = s.slice(m[0].length); continue; }
      if ((m = /^(\*|_)(?=\S)([\s\S]*?\S)\1(?![\w*])/.exec(s)) && !(m[1] === '_' && /\w$/.test(buf))) { flush(); out.push({ t: 'i', kids: inlineNodes(m[2]) }); s = s.slice(m[0].length); continue; }
      if ((m = /^~~(?=\S)([\s\S]*?\S)~~/.exec(s))) { flush(); out.push({ t: 's', kids: inlineNodes(m[1]) }); s = s.slice(m[0].length); continue; }
      if ((m = /^==(?=\S)([^=]*?\S)==/.exec(s))) { flush(); out.push({ t: 'mark', kids: inlineNodes(m[1]) }); s = s.slice(m[0].length); continue; }
      if ((m = /^\n/.exec(s))) { flush(); out.push({ t: 'text', v: ' ', soft: true }); s = s.slice(1); continue; }
      buf += s[0]; s = s.slice(1);
    }
    flush();
    return out;
  }
  const plainOf = (nodes, o) => nodes.map((n) => n.t === 'text' ? n.v : n.t === 'code' ? n.v : n.t === 'br' ? '\n' : n.t === 'img' ? (o && o.images ? (n.v || 'picture') : '') :
    n.t === 'link' ? plainOf(n.kids, o) + (o && o.links && /^(https?:|mailto:)/i.test(n.url) && plainOf(n.kids, o) !== n.url ? ' (' + n.url + ')' : '') : plainOf(n.kids || [], o)).join('');

  /* ================= Markdown to plain text ================= */
  function mdToText(md, o) {
    o = Object.assign({ links: true, bullets: '•', headings: 'plain', code: true, images: false, tables: 'tabs' }, o);
    const blocks = T().parseBlocks(md, {});
    const inl = (s) => plainOf(inlineNodes(s), o);
    const walk = (bs, depth, tight) => bs.map((b) => {
      const ind = '  '.repeat(depth);
      switch (b.t) {
        case 'h': { const t = inl(b.text); return o.headings === 'upper' ? t.toUpperCase() : o.headings === 'underline' ? t + '\n' + (b.level === 1 ? '=' : '-').repeat(Math.max(3, Array.from(t).length)) : t; }
        case 'p': return ind + inl(b.text).replace(/\n/g, '\n' + ind);
        case 'hr': return '';
        case 'code': return o.code ? b.text : '';
        case 'quote': return walk(b.kids, depth).split('\n').map((l) => l ? ind + l : l).join('\n');
        case 'list': return b.items.map((it, k) => {
          const mark = it.task != null ? (it.task ? '[x]' : '[ ]') : b.ordered ? (b.start + k) + '.' : o.bullets;
          const inner = walk(it.kids, 0, !b.items.some((x) => x.kids.filter((k) => k.t === 'p').length > 1)).split('\n');
          return ind + (mark ? mark + ' ' : '') + inner[0] + (inner.length > 1 ? '\n' + inner.slice(1).map((l) => l ? ind + '  ' + l : l).join('\n') : '');
        }).join('\n');
        case 'table': { const sep = o.tables === 'tabs' ? '\t' : ' | '; return [b.head].concat(b.rows).map((r) => b.head.map((x, i) => inl(r[i] || '')).join(sep)).join('\n'); }
        case 'html': return T().stripHtml(b.text);
        default: return '';
      }
    }).filter((x) => x !== '').join(tight ? '\n' : '\n\n');
    return walk(blocks, 0).replace(/\n{3,}/g, '\n\n').trim();
  }

  /* ================= stats ================= */
  function mdStats(md) {
    const s = nl(md), L = s.split('\n');
    const blocks = T().parseBlocks(s, {});
    const r = { headings: [0, 0, 0, 0, 0, 0], paragraphs: 0, listItems: 0, tasks: 0, tasksDone: 0, quotes: 0, tables: 0, codeBlocks: 0, codeLines: 0, langs: {}, links: 0, images: 0, hr: 0 };
    const walk = (bs, inList) => bs.forEach((b) => {
      if (b.t === 'h') r.headings[b.level - 1]++;
      else if (b.t === 'p') { if (!inList) r.paragraphs++; }
      else if (b.t === 'hr') r.hr++;
      else if (b.t === 'quote') { r.quotes++; walk(b.kids, inList); }
      else if (b.t === 'table') r.tables++;
      else if (b.t === 'code') { r.codeBlocks++; r.codeLines += b.text ? b.text.split('\n').length : 0; const k = b.lang || 'no language'; r.langs[k] = (r.langs[k] || 0) + 1; }
      else if (b.t === 'list') b.items.forEach((it) => { r.listItems++; if (it.task != null) { r.tasks++; if (it.task) r.tasksDone++; } walk(it.kids, true); });
    });
    walk(blocks);
    T().mdLinks(s).forEach((x) => { if (/^Image/.test(x.kind)) r.images++; else if (x.kind !== 'Reference') r.links++; });
    const prose = mdToText(s, { links: false, code: false, images: false });
    const st = T().stats(prose);
    return Object.assign(r, { words: st.words, chars: st.chars, charsNoSpaces: st.charsNoSpaces, sentences: st.sentences, readSec: st.readSec, speakSec: st.speakSec, flesch: st.flesch, lines: L.length, bytes: new TextEncoder().encode(s).length });
  }

  /* ================= lint ================= */
  const RULES = {
    'heading-skip': 'A heading jumps more than one level down (like # to ###).',
    'multiple-titles': 'More than one top-level # heading.',
    'first-heading': 'The file does not start with a heading.',
    'no-space-heading': 'No space after the # of a heading.',
    'heading-blank': 'A heading should have a blank line before and after it.',
    'duplicate-heading': 'Two headings have the same text, so their links clash.',
    'heading-punctuation': 'A heading ends with punctuation.',
    'trailing-space': 'Spaces at the end of a line (two spaces make a line break, others are left over).',
    'hard-tab': 'A tab character. Tabs show at different widths in different places.',
    'blank-lines': 'More than one blank line in a row.',
    'fence-blank': 'A code block should have a blank line before and after it.',
    'fence-language': 'A code block has no language, so it is not coloured.',
    'fence-open': 'A code block is never closed with ```.',
    'image-alt': 'A picture has no description (alt text) for screen readers.',
    'empty-link': 'A link has no address or no text.',
    'bare-url': 'A bare web address. Wrap it in <…> or give it link text.',
    'broken-anchor': 'A #link points to a heading that does not exist.',
    'bullet-style': 'Lists mix bullet styles (-, * and +).',
    'table-columns': 'A table row has a different number of cells from the header.',
    'long-line': 'A long line.',
    'final-newline': 'The file should end with one line break.',
  };
  function lint(md, o) {
    o = Object.assign({ maxLine: 0, firstHeading: true, punctuation: true, language: true }, o);
    const s = nl(md), L = s.split('\n'), { mask, open } = codeMask(L), out = [];
    const add = (line, rule, extra) => out.push({ line: line + 1, rule, msg: RULES[rule] + (extra ? ' ' + extra : '') });
    const ATX = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
    let lastLevel = 0, titles = 0, firstContent = -1;
    const seen = new Map(), bullets = new Set(), slugs = new Set(), used = new Set();
    let blankRun = 0;
    L.forEach((l, i) => {
      if (firstContent < 0 && l.trim()) firstContent = i;
      if (!mask[i]) {
        if (!l.trim()) { blankRun++; if (blankRun === 2) add(i, 'blank-lines'); } else blankRun = 0;
      } else blankRun = 0;
      if (/[ \t]+$/.test(l) && !mask[i] && !/^ {2}$/.test(l.match(/[ \t]+$/)[0].replace(/\t/g, 'xx')) ) add(i, 'trailing-space');
      else if (/ {2}$/.test(l) && !mask[i] && (!L[i + 1] || !L[i + 1].trim())) add(i, 'trailing-space');
      if (/\t/.test(l) && !mask[i]) add(i, 'hard-tab');
      if (o.maxLine && Array.from(l).length > o.maxLine && !mask[i] && !/^\s*\|/.test(l) && !/https?:\/\/\S{30,}/.test(l)) add(i, 'long-line', '(' + Array.from(l).length + ' characters, the limit is ' + o.maxLine + ')');
      if (mask[i]) {
        const m = FENCE.exec(l);
        if (m && (i === 0 || !mask[i - 1] || (i > 0 && FENCE.test(L[i - 1]) && mask[i - 1] && false))) {
          // opening fence: language and blank line before
          const prevOpen = i > 0 && mask[i - 1];
          if (!prevOpen) {
            if (o.language && !l.slice(m[0].length).trim()) add(i, 'fence-language');
            if (i > 0 && L[i - 1].trim() && !/^\s*([-*+]|\d+[.)])\s/.test(L[i - 1])) add(i, 'fence-blank');
          }
        }
        if (m && i + 1 < L.length && !mask[i + 1] && L[i + 1].trim() && i > 0 && mask[i - 1]) add(i + 1, 'fence-blank');
        return;
      }
      if (/^ {0,3}#{1,6}[^#\s]/.test(l) && !/^#+[\w-]+$/.test(l.trim()) && /\s/.test(l.trim())) add(i, 'no-space-heading');
      const hm = ATX.exec(l);
      if (hm) {
        const level = hm[1].length, text = (hm[2] || '').trim();
        if (level === 1) { titles++; if (titles === 2) add(i, 'multiple-titles'); }
        if (lastLevel && level > lastLevel + 1) add(i, 'heading-skip', '(#' + '#'.repeat(lastLevel - 1) + ' to ' + hm[1] + ')');
        lastLevel = level;
        const key = text.toLowerCase();
        if (key && seen.has(key)) add(i, 'duplicate-heading', '(first on line ' + (seen.get(key) + 1) + ')'); else seen.set(key, i);
        if (o.punctuation && /[.,;:!]$/.test(text)) add(i, 'heading-punctuation');
        if ((i > 0 && L[i - 1].trim()) || (i + 1 < L.length && L[i + 1].trim())) add(i, 'heading-blank');
      }
      const bm = /^\s*([-*+])\s+\S/.exec(l);
      if (bm && !/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { if (bullets.size && !bullets.has(bm[1]) && !out.some((x) => x.rule === 'bullet-style')) add(i, 'bullet-style'); bullets.add(bm[1]); }
      const noCode = l.replace(/`[^`]*`/g, '');
      for (const m of noCode.matchAll(/!\[\s*\]\(/g)) { add(i, 'image-alt'); break; }
      for (const m of noCode.matchAll(/(!?)\[([^\]]*)\]\(\s*([^)\s]*)[^)]*\)/g)) { if (!m[1] && (!m[2].trim() || !m[3])) add(i, 'empty-link'); if (!m[1] && /^#/.test(m[3])) used.add({ slug: decodeURIComponent(m[3].slice(1)).toLowerCase(), line: i }); }
      const linkless = noCode.replace(/\[[^\]]*\]\([^)]*\)|<https?:[^>]+>|^\s*\[[^\]]+\]:.*$/g, '');
      if (/(^|[\s(])https?:\/\/\S/.test(linkless)) add(i, 'bare-url');
    });
    if (open) add(L.length - 1, 'fence-open');
    if (o.firstHeading && firstContent >= 0 && !ATX.test(L[firstContent]) && !/^---\s*$/.test(L[firstContent]) && !(L[firstContent + 1] && /^(=+|-+)\s*$/.test(L[firstContent + 1]))) add(firstContent, 'first-heading');
    // anchors: every heading's GitHub slug
    const usedSlugs = new Set();
    T().headings(s).forEach((x) => slugs.add(T().ghSlug(x.text, usedSlugs)));
    used.forEach((u) => { if (u.slug && !slugs.has(u.slug) && !new RegExp('(name|id)=["\']' + u.slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '["\']').test(s)) add(u.line, 'broken-anchor', '(#' + u.slug + ')'); });
    findTables(s).forEach((t) => t.rows.forEach((r, k) => { if (r.length !== t.head.length) add(t.start + 2 + k, 'table-columns', '(' + r.length + ' instead of ' + t.head.length + ')'); }));
    if (s.length && (!/\n$/.test(s) || /\n\n$/.test(s))) add(L.length - 1, 'final-newline');
    return out.sort((a, b) => a.line - b.line);
  }
  /** Fixes what can be fixed safely: spacing, tabs, blank lines, heading spaces, bullets, end of file. */
  function lintFix(md, o) {
    o = Object.assign({ bullet: '-' }, o);
    let t = T().mdFormat(nl(md), { bullet: o.bullet, renumber: false, setext: true, fence: '```', wrapBlank: true });
    let L = eachOutsideCode(t.split('\n'), (l) => l.replace(/^\t+/, (m) => '    '.repeat(m.length)).replace(/\t/g, '    '));
    // blank line before and after headings and code fences
    const out = [], { mask } = codeMask(L);
    L.forEach((l, i) => {
      const isHead = !mask[i] && /^ {0,3}#{1,6}(\s|$)/.test(l);
      const opens = mask[i] && FENCE.test(l) && (i === 0 || !mask[i - 1]);
      if ((isHead || opens) && out.length && out[out.length - 1].trim() && !(opens && /^\s*([-*+]|\d+[.)])\s/.test(out[out.length - 1]))) out.push('');
      out.push(l);
      const closes = mask[i] && FENCE.test(l) && i > 0 && mask[i - 1] && (i + 1 >= L.length || !mask[i + 1]);
      if ((isHead || closes) && i + 1 < L.length && L[i + 1].trim()) out.push('');
    });
    t = out.join('\n').replace(/\n{3,}/g, (m) => '\n\n');
    t = formatTables(t).text;
    return t.replace(/\s+$/, '') + '\n';
  }

  /* ================= headings ================= */
  function headingTool(md, o) {
    o = Object.assign({ shift: 0, number: false, unnumber: false, from: 2, to: 6, style: 'keep' }, o);
    const L = nl(md).split('\n'), counters = [0, 0, 0, 0, 0, 0];
    let changed = 0;
    const res = eachOutsideCode(L, (l) => {
      const m = /^( {0,3})(#{1,6})[ \t]+(.*?)[ \t]*#*[ \t]*$/.exec(l);
      if (!m) return null;
      let level = Math.min(6, Math.max(1, m[2].length + (+o.shift || 0)));
      let text = m[3];
      if (o.unnumber || o.number) text = text.replace(/^(\d+(\.\d+)*\.?|[IVXLC]+\.)\s+/, '');
      if (o.style === 'title' && T().titleCase) text = T().titleCase(text, { keepCaps: true });
      else if (o.style === 'sentence' && T().sentenceCase) text = T().sentenceCase(text, { keepCaps: true });
      if (o.number && level >= o.from && level <= o.to) {
        const k = level - o.from;
        counters[k]++; for (let j = k + 1; j < 6; j++) counters[j] = 0;
        text = counters.slice(0, k + 1).map((n) => n || 1).join('.') + (k === 0 ? '.' : '') + ' ' + text;
      }
      const nl2 = '#'.repeat(level) + ' ' + text;
      if (nl2 !== l.trim()) changed++;
      return nl2;
    });
    return { text: res.join('\n'), changed };
  }

  /* ================= escaping ================= */
  function mdEscape(text, o) {
    o = Object.assign({ all: false }, o);
    if (o.all) return String(text).replace(/[\\`*_{}[\]()#+\-.!|~<>]/g, '\\$&');
    return nl(text).split('\n').map((l) => l
      .replace(/[\\`*_[\]|~<>]/g, '\\$&')
      .replace(/^(\s*)([#+\-=])/, '$1\\$2')
      .replace(/^(\s*\d+)([.)])(\s)/, '$1\\$2$3')
      .replace(/^(\s*)>/, '$1\\>')
      .replace(/!(?=\\\[)/g, '\\!')).join('\n');
  }
  const mdUnescape = (text) => String(text).replace(/\\([\\`*_{}[\]()#+\-.!|~<>="'$%&,/:;?@^])/g, '$1');

  /* ================= emoji ================= */
  const EMOJI = ('smile:😄 smiley:😃 grin:😁 grinning:😀 laughing:😆 joy:😂 rofl:🤣 sweat_smile:😅 wink:😉 blush:😊 innocent:😇 slightly_smiling_face:🙂 upside_down_face:🙃 relieved:😌 heart_eyes:😍 star_struck:🤩 kissing_heart:😘 yum:😋 stuck_out_tongue:😛 stuck_out_tongue_winking_eye:😜 zany_face:🤪 money_mouth_face:🤑 hugs:🤗 thinking:🤔 shushing_face:🤫 zipper_mouth_face:🤐 neutral_face:😐 expressionless:😑 no_mouth:😶 smirk:😏 unamused:😒 roll_eyes:🙄 grimacing:😬 lying_face:🤥 pensive:😔 sleepy:😪 sleeping:😴 mask:😷 nerd_face:🤓 sunglasses:😎 partying_face:🥳 confused:😕 worried:😟 frowning_face:☹️ open_mouth:😮 astonished:😲 flushed:😳 pleading_face:🥺 cry:😢 sob:😭 scream:😱 confounded:😖 disappointed:😞 sweat:😓 weary:😩 tired_face:😫 yawning_face:🥱 triumph:😤 rage:😡 angry:😠 skull:💀 poop:💩 clown_face:🤡 ghost:👻 alien:👽 robot:🤖 see_no_evil:🙈 hear_no_evil:🙉 speak_no_evil:🙊 ' +
    'heart:❤️ orange_heart:🧡 yellow_heart:💛 green_heart:💚 blue_heart:💙 purple_heart:💜 black_heart:🖤 white_heart:🤍 broken_heart:💔 sparkling_heart:💖 100:💯 boom:💥 collision:💥 dizzy:💫 sweat_drops:💦 speech_balloon:💬 zzz:💤 ' +
    'wave:👋 raised_hand:✋ ok_hand:👌 pinched_fingers:🤌 v:✌️ crossed_fingers:🤞 love_you_gesture:🤟 metal:🤘 call_me_hand:🤙 point_left:👈 point_right:👉 point_up:☝️ point_down:👇 +1:👍 thumbsup:👍 -1:👎 thumbsdown:👎 fist:✊ facepunch:👊 clap:👏 raised_hands:🙌 open_hands:👐 handshake:🤝 pray:🙏 writing_hand:✍️ muscle:💪 eyes:👀 eye:👁️ brain:🧠 ' +
    'baby:👶 man:👨 woman:👩 person_raising_hand:🙋 shrug:🤷 facepalm:🤦 technologist:🧑‍💻 ninja:🥷 ' +
    'dog:🐶 cat:🐱 mouse:🐭 fox_face:🦊 bear:🐻 panda_face:🐼 koala:🐨 tiger:🐯 lion:🦁 cow:🐮 pig:🐷 frog:🐸 monkey:🐒 chicken:🐔 penguin:🐧 bird:🐦 owl:🦉 unicorn:🦄 bee:🐝 bug:🐛 butterfly:🦋 snail:🐌 turtle:🐢 snake:🐍 octopus:🐙 whale:🐳 dolphin:🐬 fish:🐟 crab:🦀 ' +
    'cactus:🌵 christmas_tree:🎄 evergreen_tree:🌲 deciduous_tree:🌳 palm_tree:🌴 seedling:🌱 herb:🌿 four_leaf_clover:🍀 maple_leaf:🍁 fallen_leaf:🍂 mushroom:🍄 bouquet:💐 rose:🌹 sunflower:🌻 tulip:🌷 cherry_blossom:🌸 ' +
    'sun_with_face:🌞 full_moon:🌕 crescent_moon:🌙 earth_americas:🌎 star:⭐ star2:🌟 sparkles:✨ zap:⚡ fire:🔥 rainbow:🌈 sunny:☀️ partly_sunny:⛅ cloud:☁️ cloud_with_rain:🌧️ snowflake:❄️ snowman:⛄ umbrella:☔ droplet:💧 ocean:🌊 ' +
    'apple:🍎 green_apple:🍏 banana:🍌 lemon:🍋 watermelon:🍉 grapes:🍇 strawberry:🍓 cherries:🍒 peach:🍑 pineapple:🍍 avocado:🥑 tomato:🍅 carrot:🥕 corn:🌽 hot_pepper:🌶️ bread:🍞 cheese:🧀 egg:🥚 bacon:🥓 pizza:🍕 hamburger:🍔 fries:🍟 hotdog:🌭 taco:🌮 burrito:🌯 sushi:🍣 ramen:🍜 cake:🍰 birthday:🎂 cookie:🍪 doughnut:🍩 chocolate_bar:🍫 candy:🍬 popcorn:🍿 coffee:☕ tea:🍵 beer:🍺 beers:🍻 wine_glass:🍷 cocktail:🍸 tropical_drink:🍹 champagne:🍾 ' +
    'soccer:⚽ basketball:🏀 football:🏈 baseball:⚾ tennis:🎾 volleyball:🏐 golf:⛳ trophy:🏆 medal_sports:🏅 1st_place_medal:🥇 2nd_place_medal:🥈 3rd_place_medal:🥉 dart:🎯 video_game:🎮 game_die:🎲 jigsaw:🧩 chess_pawn:♟️ art:🎨 performing_arts:🎭 musical_note:🎵 notes:🎶 microphone:🎤 headphones:🎧 guitar:🎸 ' +
    'car:🚗 taxi:🚕 bus:🚌 ambulance:🚑 fire_engine:🚒 police_car:🚓 truck:🚚 bike:🚲 motorcycle:🏍️ train:🚆 airplane:✈️ rocket:🚀 helicopter:🚁 boat:⛵ ship:🚢 anchor:⚓ construction:🚧 vertical_traffic_light:🚦 world_map:🗺️ house:🏠 office:🏢 hospital:🏥 school:🏫 tent:⛺ ' +
    'watch:⌚ iphone:📱 computer:💻 keyboard:⌨️ desktop_computer:🖥️ printer:🖨️ computer_mouse:🖱️ cd:💿 floppy_disk:💾 camera:📷 video_camera:📹 movie_camera:🎥 tv:📺 radio:📻 battery:🔋 electric_plug:🔌 bulb:💡 flashlight:🔦 candle:🕯️ moneybag:💰 dollar:💵 credit_card:💳 gem:💎 balance_scale:⚖️ wrench:🔧 hammer:🔨 hammer_and_wrench:🛠️ gear:⚙️ nut_and_bolt:🔩 link:🔗 chains:⛓️ toolbox:🧰 magnet:🧲 test_tube:🧪 microscope:🔬 telescope:🔭 satellite:📡 syringe:💉 pill:💊 ' +
    'door:🚪 key:🔑 old_key:🗝️ lock:🔒 unlock:🔓 closed_lock_with_key:🔐 shield:🛡️ bell:🔔 no_bell:🔕 loudspeaker:📢 mega:📣 hourglass:⌛ hourglass_flowing_sand:⏳ alarm_clock:⏰ stopwatch:⏱️ timer_clock:⏲️ calendar:📆 date:📅 ' +
    'envelope:✉️ email:📧 incoming_envelope:📨 inbox_tray:📥 outbox_tray:📤 package:📦 mailbox:📫 pencil2:✏️ pen:🖊️ memo:📝 pencil:📝 briefcase:💼 file_folder:📁 open_file_folder:📂 page_facing_up:📄 page_with_curl:📃 bookmark_tabs:📑 bar_chart:📊 chart_with_upwards_trend:📈 chart_with_downwards_trend:📉 clipboard:📋 pushpin:📌 round_pushpin:📍 paperclip:📎 straight_ruler:📏 triangular_ruler:📐 scissors:✂️ card_index_dividers:🗂️ wastebasket:🗑️ books:📚 book:📖 notebook:📓 ledger:📒 newspaper:📰 label:🏷️ bookmark:🔖 mag:🔍 mag_right:🔎 ' +
    'white_check_mark:✅ heavy_check_mark:✔️ ballot_box_with_check:☑️ x:❌ negative_squared_cross_mark:❎ heavy_plus_sign:➕ heavy_minus_sign:➖ heavy_multiplication_x:✖️ question:❓ grey_question:❔ exclamation:❗ grey_exclamation:❕ bangbang:‼️ warning:⚠️ no_entry:⛔ no_entry_sign:🚫 stop_sign:🛑 children_crossing:🚸 recycle:♻️ beginner:🔰 trident:🔱 o:⭕ information_source:ℹ️ new:🆕 free:🆓 up:🆙 cool:🆒 ok:🆗 sos:🆘 soon:🔜 top:🔝 back:🔙 end:🔚 on:🔛 ' +
    'arrow_up:⬆️ arrow_down:⬇️ arrow_left:⬅️ arrow_right:➡️ arrow_upper_right:↗️ arrow_lower_right:↘️ arrows_counterclockwise:🔄 repeat:🔁 leftwards_arrow_with_hook:↩️ arrow_right_hook:↪️ twisted_rightwards_arrows:🔀 fast_forward:⏩ rewind:⏪ arrow_forward:▶️ pause_button:⏸️ stop_button:⏹️ record_button:⏺️ ' +
    'red_circle:🔴 orange_circle:🟠 yellow_circle:🟡 green_circle:🟢 large_blue_circle:🔵 purple_circle:🟣 black_circle:⚫ white_circle:⚪ red_square:🟥 green_square:🟩 blue_square:🟦 black_large_square:⬛ white_large_square:⬜ small_red_triangle:🔺 small_red_triangle_down:🔻 large_orange_diamond:🔶 large_blue_diamond:🔷 ' +
    'tada:🎉 confetti_ball:🎊 balloon:🎈 gift:🎁 ribbon:🎀 ticket:🎫 crown:👑 lipstick:💄 ring:💍 eyeglasses:👓 dark_sunglasses:🕶️ tshirt:👕 jeans:👖 dress:👗 shoe:👞 high_heel:👠 hat:🎩 mortar_board:🎓 school_satchel:🎒 ' +
    'flag_white:🏳️ checkered_flag:🏁 triangular_flag_on_post:🚩 rainbow_flag:🏳️‍🌈 pirate_flag:🏴‍☠️ copyright:©️ registered:®️ tm:™️ hash:#️⃣ zero:0️⃣ one:1️⃣ two:2️⃣ three:3️⃣ four:4️⃣ five:5️⃣ six:6️⃣ seven:7️⃣ eight:8️⃣ nine:9️⃣ keycap_ten:🔟 ' +
    'lady_beetle:🐞 bricks:🧱 globe_with_meridians:🌐 card_file_box:🗃️ chart:💹 building_construction:🏗️ arrow_up_small:🔼 arrow_down_small:🔽 heavy_dollar_sign:💲 green_book:📗 blue_book:📘 orange_book:📙 closed_book:📕 speech_left:🗨️ thought_balloon:💭 globe:🌐 goal_net:🥅 lock_with_ink_pen:🔏 rotating_light:🚨 white_flower:💮 ' +
    'ballot_box:🗳️ pick:⛏️ dagger:🗡️ bow_and_arrow:🏹 adhesive_bandage:🩹 stethoscope:🩺 dna:🧬 abacus:🧮 compass:🧭 thermometer:🌡️ mountain:⛰️ volcano:🌋 desert:🏜️ beach_umbrella:🏖️ national_park:🏞️ stadium:🏟️ classical_building:🏛️ factory:🏭 bank:🏦 hotel:🏨 church:⛪ mosque:🕌 synagogue:🕍 kaaba:🕋 ' +
    '').split(' ').filter(Boolean).reduce((m, p) => { const k = p.indexOf(':'); if (!(p.slice(0, k) in m)) m[p.slice(0, k)] = p.slice(k + 1); return m; }, {});
  const EMOJI_BACK = (() => { const b = {}; for (const [k, v] of Object.entries(EMOJI)) if (!b[v]) b[v] = k; return b; })();
  function toEmoji(md) {
    let n = 0;
    const text = eachOutsideCode(nl(md).split('\n'), (l) => l.split(/(`[^`]*`)/).map((part, i) => i % 2 ? part : part.replace(/:([a-z0-9_+-]+):/g, (m, k) => EMOJI[k] ? (n++, EMOJI[k]) : m)).join('')).join('\n');
    return { text, count: n };
  }
  function toShortcodes(md) {
    const keys = Object.keys(EMOJI_BACK).sort((a, b) => b.length - a.length);
    const re = new RegExp(keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + '|[\u{1F300}-\u{1FAFF}](?:\uFE0F)?', 'gu');
    let n = 0;
    const text = eachOutsideCode(nl(md).split('\n'), (l) => l.replace(re, (m) => { const k = EMOJI_BACK[m] || EMOJI_BACK[m.replace(/\uFE0F/g, '')] || EMOJI_BACK[m + '\uFE0F']; if (k) { n++; return ':' + k + ':'; } return m; })).join('\n');
    return { text, count: n };
  }

  /* ================= front matter ================= */
  function splitFrontMatter(md) {
    const s = nl(md);
    let m = /^---[ \t]*\n([\s\S]*?)\n(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(s);
    if (m) return { format: 'yaml', raw: m[1], body: s.slice(m[0].length) };
    m = /^\+\+\+[ \t]*\n([\s\S]*?)\n\+\+\+[ \t]*(?:\n|$)/.exec(s);
    if (m) return { format: 'toml', raw: m[1], body: s.slice(m[0].length) };
    m = /^;;;[ \t]*\n([\s\S]*?)\n;;;[ \t]*(?:\n|$)/.exec(s);
    if (m) return { format: 'json', raw: m[1], body: s.slice(m[0].length) };
    return { format: null, raw: '', body: s };
  }
  /** A small TOML reader for front matter: key = value, [tables], strings, numbers, booleans, dates and arrays. */
  function parseToml(src) {
    const root = {}; let cur = root;
    nl(src).split('\n').forEach((line, i) => {
      const l = line.replace(/(^|\s)#.*$/, '').trim();
      if (!l) return;
      let m;
      if ((m = /^\[\[?([^\]]+)\]\]?$/.exec(l))) { cur = root; m[1].split('.').forEach((k) => { k = k.trim().replace(/^"|"$/g, ''); cur = cur[k] = cur[k] || {}; }); return; }
      if (!(m = /^([A-Za-z0-9_."-]+)\s*=\s*(.+)$/.exec(l))) throw new Error('Line ' + (i + 1) + ' is not key = value.');
      cur[m[1].replace(/^"|"$/g, '')] = tomlValue(m[2].trim(), i);
    });
    return root;
  }
  function tomlValue(v, i) {
    if (/^"(.*)"$/.test(v)) return JSON.parse(v);
    if (/^'(.*)'$/.test(v)) return v.slice(1, -1);
    if (/^(true|false)$/.test(v)) return v === 'true';
    if (/^[+-]?\d[\d_]*(\.\d+)?([eE][+-]?\d+)?$/.test(v)) return Number(v.replace(/_/g, ''));
    if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v;
    if (/^\[.*\]$/.test(v)) { const inner = v.slice(1, -1).trim(); if (!inner) return []; return inner.match(/"[^"]*"|'[^']*'|[^,]+/g).map((x) => tomlValue(x.trim(), i)).filter((x) => x !== ''); }
    throw new Error('Line ' + (i + 1) + ': cannot read the value ' + v);
  }

  /* ================= split and merge ================= */
  function splitByHeading(md, o) {
    o = Object.assign({ level: 2, intro: true, number: true }, o);
    const fm = splitFrontMatter(md);
    const L = fm.body.split('\n'), { mask } = codeMask(L), parts = [];
    let cur = { title: 'Introduction', lines: [], intro: true };
    L.forEach((l, i) => {
      const m = !mask[i] && /^ {0,3}(#{1,6})[ \t]+(.*?)[ \t]*#*[ \t]*$/.exec(l);
      if (m && m[1].length <= o.level) { parts.push(cur); cur = { title: m[2], lines: [l] }; return; }
      cur.lines.push(l);
    });
    parts.push(cur);
    const used = new Set();
    const res = parts.filter((p) => p.lines.join('').trim() && (o.intro || !p.intro)).map((p, k, arr) => {
      const slug = (T().slugify ? T().slugify(T().headings('# ' + p.title)[0] ? T().headings('# ' + p.title)[0].text : p.title) : p.title.toLowerCase().replace(/\W+/g, '-')) || 'part';
      let name = (o.number ? String(k + 1).padStart(String(arr.length).length < 2 ? 2 : String(arr.length).length, '0') + '-' : '') + slug.slice(0, 60);
      let base = name, j = 1; while (used.has(name)) name = base + '-' + (++j); used.add(name);
      return { title: p.title, name: name + '.md', text: p.lines.join('\n').replace(/^\n+|\s+$/g, '') + '\n' };
    });
    return res;
  }
  function mergeDocs(docs, o) {
    o = Object.assign({ toc: false, titles: false, demote: false, sep: 'blank' }, o);
    const parts = docs.map((d) => {
      let t = splitFrontMatter(d.text).body.replace(/^\n+|\s+$/g, '');
      if (o.demote) t = headingTool(t, { shift: 1 }).text;
      if (o.titles) t = '# ' + d.name.replace(/\.(md|markdown|txt)$/i, '') + '\n\n' + t;
      return t;
    });
    let text = parts.join(o.sep === 'rule' ? '\n\n---\n\n' : o.sep === 'page' ? '\n\n<div style="page-break-after: always"></div>\n\n' : '\n\n');
    if (o.toc) { const toc = T().mdToc(text, { min: 1, max: 2 }); if (toc) text = '## Contents\n\n' + toc + '\n\n' + text; }
    return text + '\n';
  }

  /* ================= other markups ================= */
  const MARKUPS = {
    html: null,
    bbcode: { name: 'BBCode (forums)', b: (x) => '[b]' + x + '[/b]', i: (x) => '[i]' + x + '[/i]', s: (x) => '[s]' + x + '[/s]', code: (x) => '[font=monospace]' + x + '[/font]', mark: (x) => '[color=orange]' + x + '[/color]', link: (x, u) => '[url=' + u + ']' + x + '[/url]', img: (a, u) => '[img]' + u + '[/img]', br: () => '\n',
      h: (t, l) => '[size=' + [0, 6, 5, 4, 3, 3, 3][l] + '][b]' + t + '[/b][/size]', ul: (items) => '[list]\n' + items.map((x) => '[*]' + x).join('\n') + '\n[/list]', ol: (items) => '[list=1]\n' + items.map((x) => '[*]' + x).join('\n') + '\n[/list]', quote: (x) => '[quote]' + x + '[/quote]', pre: (x) => '[code]' + x + '[/code]', hr: () => '[hr]', table: (h, rows) => '[table]\n[tr]' + h.map((c) => '[th]' + c + '[/th]').join('') + '[/tr]\n' + rows.map((r) => '[tr]' + h.map((_, i) => '[td]' + (r[i] || '') + '[/td]').join('') + '[/tr]').join('\n') + '\n[/table]' },
    jira: { name: 'Jira and Confluence wiki', b: (x) => '*' + x + '*', i: (x) => '_' + x + '_', s: (x) => '-' + x + '-', code: (x) => '{{' + x + '}}', mark: (x) => '{color:orange}' + x + '{color}', link: (x, u) => '[' + x + '|' + u + ']', img: (a, u) => '!' + u + '!', br: () => '\\\\\n',
      h: (t, l) => 'h' + l + '. ' + t, ul: (items, d) => items.map((x) => '*'.repeat(d + 1) + ' ' + x).join('\n'), ol: (items, d) => items.map((x) => '#'.repeat(d + 1) + ' ' + x).join('\n'), nested: true, quote: (x) => '{quote}\n' + x + '\n{quote}', pre: (x, lang) => '{code' + (lang ? ':' + lang : '') + '}\n' + x + '\n{code}', hr: () => '----', table: (h, rows) => '||' + h.join('||') + '||\n' + rows.map((r) => '|' + h.map((_, i) => r[i] || ' ').join('|') + '|').join('\n') },
    slack: { name: 'Slack', b: (x) => '*' + x + '*', i: (x) => '_' + x + '_', s: (x) => '~' + x + '~', code: (x) => '`' + x + '`', mark: (x) => x, link: (x, u) => x === u ? '<' + u + '>' : '<' + u + '|' + x + '>', img: (a, u) => '<' + u + '|' + (a || 'picture') + '>', br: () => '\n',
      h: (t) => '*' + t + '*', ul: (items, d) => items.map((x) => '    '.repeat(d) + '• ' + x).join('\n'), ol: (items, d) => items.map((x, k) => '    '.repeat(d) + (k + 1) + '. ' + x).join('\n'), nested: true, quote: (x) => x.split('\n').map((l) => '> ' + l).join('\n'), pre: (x) => '```\n' + x + '\n```', hr: () => '———', table: (h, rows) => '```\n' + makeTable([h].concat(rows), { escape: false }) + '\n```' },
    mediawiki: { name: 'MediaWiki (Wikipedia)', b: (x) => "'''" + x + "'''", i: (x) => "''" + x + "''", s: (x) => '<s>' + x + '</s>', code: (x) => '<code>' + x + '</code>', mark: (x) => '<mark>' + x + '</mark>', link: (x, u) => /^https?:/.test(u) ? '[' + u + ' ' + x + ']' : '[[' + u + '|' + x + ']]', img: (a, u) => '[[File:' + u.split('/').pop() + '|' + a + ']]', br: () => '<br />\n',
      h: (t, l) => '='.repeat(l) + ' ' + t + ' ' + '='.repeat(l), ul: (items, d) => items.map((x) => '*'.repeat(d + 1) + ' ' + x).join('\n'), ol: (items, d) => items.map((x) => '#'.repeat(d + 1) + ' ' + x).join('\n'), nested: true, quote: (x) => '<blockquote>' + x + '</blockquote>', pre: (x, lang) => '<syntaxhighlight' + (lang ? ' lang="' + lang + '"' : '') + '>\n' + x + '\n</syntaxhighlight>', hr: () => '----', table: (h, rows) => '{| class="wikitable"\n! ' + h.join(' !! ') + '\n' + rows.map((r) => '|-\n| ' + h.map((_, i) => r[i] || '').join(' || ')).join('\n') + '\n|}' },
    rst: { name: 'reStructuredText', b: (x) => '**' + x + '**', i: (x) => '*' + x + '*', s: (x) => x, code: (x) => '``' + x + '``', mark: (x) => x, link: (x, u) => '`' + x + ' <' + u + '>`_', img: (a, u) => '|' + (a || 'img') + '|', br: () => '\n', imgDefs: true,
      h: (t, l) => { const c = '=-~^"\''[l - 1] || '-', w = Array.from(t).length; return (l === 1 ? c.repeat(w) + '\n' : '') + t + '\n' + c.repeat(w); }, ul: (items, d) => items.map((x) => '  '.repeat(d) + '- ' + x).join('\n'), ol: (items, d) => items.map((x, k) => '   '.repeat(d) + (k + 1) + '. ' + x).join('\n'), nested: true, nestBlank: true, quote: (x) => '..\n\n' + x.split('\n').map((l) => l ? '    ' + l : l).join('\n'), pre: (x, lang) => '.. code-block::' + (lang ? ' ' + lang : '') + '\n\n' + x.split('\n').map((l) => '   ' + l).join('\n'), hr: () => '----', table: (h, rows) => { const w = h.map((c, i) => Math.max(cellWidth(c), ...rows.map((r) => cellWidth(r[i] || ''))) + 2); const sep = (ch) => '+' + w.map((n) => ch.repeat(n)).join('+') + '+'; const ln = (r) => '|' + w.map((n, i) => ' ' + (r[i] || '') + ' '.repeat(n - 1 - cellWidth(r[i] || ''))).join('|') + '|'; return [sep('-'), ln(h), sep('=')].concat(rows.flatMap((r) => [ln(r), sep('-')])).join('\n'); } },
    asciidoc: { name: 'AsciiDoc', b: (x) => '*' + x + '*', i: (x) => '_' + x + '_', s: (x) => '[line-through]#' + x + '#', code: (x) => '`' + x + '`', mark: (x) => '#' + x + '#', link: (x, u) => u + '[' + x + ']', img: (a, u) => 'image:' + u + '[' + a + ']', br: () => ' +\n',
      h: (t, l) => '='.repeat(l) + ' ' + t, ul: (items, d) => items.map((x) => '*'.repeat(d + 1) + ' ' + x).join('\n'), ol: (items, d) => items.map((x) => '.'.repeat(d + 1) + ' ' + x).join('\n'), nested: true, quote: (x) => '____\n' + x + '\n____', pre: (x, lang) => (lang ? '[source,' + lang + ']\n' : '') + '----\n' + x + '\n----', hr: () => "'''", table: (h, rows) => '|===\n|' + h.join(' |') + '\n\n' + rows.map((r) => '|' + h.map((_, i) => r[i] || '').join(' |')).join('\n') + '\n|===' },
    textile: { name: 'Textile', b: (x) => '*' + x + '*', i: (x) => '_' + x + '_', s: (x) => '-' + x + '-', code: (x) => '@' + x + '@', mark: (x) => '%' + x + '%', link: (x, u) => '"' + x + '":' + u, img: (a, u) => '!' + u + (a ? '(' + a + ')' : '') + '!', br: () => '\n',
      h: (t, l) => 'h' + l + '. ' + t, ul: (items, d) => items.map((x) => '*'.repeat(d + 1) + ' ' + x).join('\n'), ol: (items, d) => items.map((x) => '#'.repeat(d + 1) + ' ' + x).join('\n'), nested: true, quote: (x) => 'bq. ' + x, pre: (x) => 'bc. ' + x, hr: () => '---', table: (h, rows) => '|_. ' + h.join(' |_. ') + ' |\n' + rows.map((r) => '| ' + h.map((_, i) => r[i] || '').join(' | ') + ' |').join('\n') },
    org: { name: 'Org mode', b: (x) => '*' + x + '*', i: (x) => '/' + x + '/', s: (x) => '+' + x + '+', code: (x) => '~' + x + '~', mark: (x) => x, link: (x, u) => '[[' + u + '][' + x + ']]', img: (a, u) => '[[' + u + ']]', br: () => '\\\\\n',
      h: (t, l) => '*'.repeat(l) + ' ' + t, ul: (items, d) => items.map((x) => '  '.repeat(d) + '- ' + x).join('\n'), ol: (items, d) => items.map((x, k) => '   '.repeat(d) + (k + 1) + '. ' + x).join('\n'), nested: true, quote: (x) => '#+BEGIN_QUOTE\n' + x + '\n#+END_QUOTE', pre: (x, lang) => '#+BEGIN_SRC' + (lang ? ' ' + lang : '') + '\n' + x + '\n#+END_SRC', hr: () => '-----', table: (h, rows) => makeTable([h].concat(rows), { escape: false }).split('\n').map((l, i) => i === 1 ? l.replace(/ \| /g, '-+-').replace(/:/g, '-').replace(/^\| /, '|-').replace(/ \|$/, '-|') : l).join('\n') },
  };
  function convertMarkup(md, to) {
    const F = MARKUPS[to];
    if (!F) throw new Error('Unknown format ' + to);
    const imgs = [];
    const inl = (s) => {
      const walk = (nodes) => nodes.map((n) => {
        switch (n.t) {
          case 'text': return n.soft ? (to === 'rst' || to === 'asciidoc' || to === 'org' ? '\n' : ' ') : n.v;
          case 'code': return F.code(n.v);
          case 'br': return F.br();
          case 'img': if (F.imgDefs) imgs.push([n.v || 'img', n.url]); return F.img(n.v, n.url);
          case 'link': return F.link(walk(n.kids), n.url);
          default: return F[n.t] ? F[n.t](walk(n.kids || [])) : walk(n.kids || []);
        }
      }).join('');
      return walk(inlineNodes(s));
    };
    const block = (bs, depth) => bs.map((b) => {
      switch (b.t) {
        case 'h': return F.h(inl(b.text), b.level);
        case 'p': return inl(b.text);
        case 'hr': return F.hr();
        case 'code': return F.pre(b.text, b.lang);
        case 'quote': return F.quote(block(b.kids, 0));
        case 'table': return F.table(b.head.map(inl), b.rows.map((r) => r.map(inl)));
        case 'list': {
          const items = b.items.map((it) => {
            const first = it.kids.filter((k) => k.t !== 'list'), sub = it.kids.filter((k) => k.t === 'list');
            const head = (it.task != null ? (it.task ? '☑ ' : '☐ ') : '') + block(first, depth + 1).replace(/\n\n/g, F.nested ? ' ' : '\n');
            const nested = sub.length ? (F.nested ? '\n' + (F.nestBlank ? '\n' : '') + block(sub, depth + 1) + (F.nestBlank ? '\n' : '') : '\n' + block(sub, depth + 1)) : '';
            return head + nested;
          });
          return (b.ordered ? F.ol : F.ul)(items, depth);
        }
        case 'html': return T().stripHtml(b.text);
        default: return '';
      }
    }).filter(Boolean).join('\n\n');
    let out = block(T().parseBlocks(md, {}), 0);
    if (imgs.length) out += '\n\n' + imgs.map(([a, u]) => '.. |' + a + '| image:: ' + u).join('\n');
    return out.replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  /* ================= badges ================= */
  // Approximate widths of Verdana 11px (what shields.io uses), so badges size like theirs.
  const VW = { ' ': 3.9, '!': 4.7, '"': 5.5, '#': 9.6, '$': 7, '%': 12.3, '&': 8, '\'': 3, '(': 4.9, ')': 4.9, '*': 7, '+': 9.4, ',': 4, '-': 4.9, '.': 4, '/': 4.9, ':': 4.9, ';': 4.9, '<': 9.4, '=': 9.4, '>': 9.4, '?': 6, '@': 11, '[': 4.9, '\\': 4.9, ']': 4.9, '^': 9.4, '_': 7, '`': 7, '{': 7, '|': 4.9, '}': 7, '~': 9.4, i: 3, j: 3.8, l: 3, f: 3.9, t: 4.4, r: 4.7, I: 4.6, J: 5, m: 10.7, w: 9, M: 9.9, W: 11.2 };
  const textW = (s) => Array.from(String(s)).reduce((a, c) => a + (VW[c] || (/[A-Z]/.test(c) ? 7.6 : /[0-9]/.test(c) ? 7 : /[a-z]/.test(c) ? 6.6 : 11)), 0);
  const BADGE_COLORS = { brightgreen: '#4c1', green: '#97ca00', yellowgreen: '#a4a61d', yellow: '#dfb317', orange: '#fe7d37', red: '#e05d44', blue: '#007ec6', lightgrey: '#9f9f9f', grey: '#555', blueviolet: '#8a2be2', success: '#4c1', important: '#fe7d37', critical: '#e05d44', informational: '#007ec6', inactive: '#9f9f9f' };
  const badgeColor = (c) => BADGE_COLORS[String(c || '').toLowerCase()] || (/^#?[0-9a-f]{3}([0-9a-f]{3})?$/i.test(c || '') ? (c[0] === '#' ? c : '#' + c) : '#4c1');
  const xesc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function badgeSvg(label, message, color, o) {
    o = Object.assign({ style: 'flat', labelColor: '#555' }, o);
    const lw = label ? Math.round(textW(label) + 10) : 0, mw = Math.round(textW(message) + 10), w = lw + mw;
    const col = badgeColor(color), lcol = badgeColor(o.labelColor || '#555');
    const sq = o.style === 'flat-square' || o.style === 'for-the-badge', big = o.style === 'for-the-badge';
    if (big) {
      const L = String(label).toUpperCase(), M = String(message).toUpperCase();
      const bl = L ? Math.round(textW(L) * 1.1 + 24) : 0, bm = Math.round(textW(M) * 1.15 + 24), bw = bl + bm;
      return '<svg xmlns="http://www.w3.org/2000/svg" width="' + bw + '" height="28" role="img" aria-label="' + xesc(L + (L ? ': ' : '') + M) + '"><title>' + xesc(L + (L ? ': ' : '') + M) + '</title><g shape-rendering="crispEdges"><rect width="' + bl + '" height="28" fill="' + lcol + '"/><rect x="' + bl + '" width="' + bm + '" height="28" fill="' + col + '"/></g><g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="10" letter-spacing="1">' + (L ? '<text x="' + bl / 2 + '" y="17.5">' + xesc(L) + '</text>' : '') + '<text x="' + (bl + bm / 2) + '" y="17.5" font-weight="bold">' + xesc(M) + '</text></g></svg>';
    }
    const grad = sq ? '' : '<linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#bbb" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/></linearGradient><clipPath id="r"><rect width="' + w + '" height="20" rx="3" fill="#fff"/></clipPath>';
    const text = (x, t) => '<text aria-hidden="true" x="' + x + '" y="15" fill="#010101" fill-opacity=".3">' + xesc(t) + '</text><text x="' + x + '" y="14">' + xesc(t) + '</text>';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="20" role="img" aria-label="' + xesc(label + (label ? ': ' : '') + message) + '"><title>' + xesc(label + (label ? ': ' : '') + message) + '</title>' + grad +
      '<g' + (sq ? ' shape-rendering="crispEdges"' : ' clip-path="url(#r)"') + '>' + (lw ? '<rect width="' + lw + '" height="20" fill="' + lcol + '"/>' : '') + '<rect x="' + lw + '" width="' + mw + '" height="20" fill="' + col + '"/>' + (sq ? '' : '<rect width="' + w + '" height="20" fill="url(#s)"/>') + '</g>' +
      '<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" text-rendering="geometricPrecision" font-size="11">' + (lw ? text(lw / 2, label) : '') + text(lw + mw / 2, message) + '</g></svg>';
  }
  const shieldsPart = (s) => encodeURIComponent(String(s).replace(/-/g, '--').replace(/_/g, '__')).replace(/%20/g, '%20');
  function shieldsUrl(label, message, color, o) {
    o = o || {};
    const c = String(color || 'brightgreen').replace(/^#/, '');
    let u = 'https://img.shields.io/badge/' + (label ? shieldsPart(label) + '-' : '') + shieldsPart(message) + '-' + encodeURIComponent(c);
    const q = [];
    if (o.style && o.style !== 'flat') q.push('style=' + o.style);
    if (o.logo) q.push('logo=' + encodeURIComponent(o.logo));
    if (o.labelColor && o.labelColor !== '#555' && o.labelColor !== '555') q.push('labelColor=' + encodeURIComponent(String(o.labelColor).replace(/^#/, '')));
    return u + (q.length ? '?' + q.join('&') : '');
  }
  const badgeMd = (b, o) => { const img = '![' + (b.label ? b.label + ': ' : '') + b.message + '](' + (o && o.local ? o.local : shieldsUrl(b.label, b.message, b.color, b)) + ')'; return b.link ? '[' + img + '](' + b.link + ')' : img; };

  /* ================= slides ================= */
  function splitSlides(md, o) {
    o = Object.assign({ by: 'rule' }, o);
    const fm = splitFrontMatter(md), L = fm.body.split('\n'), { mask } = codeMask(L), slides = [];
    let cur = [];
    L.forEach((l, i) => {
      const brk = !mask[i] && (o.by === 'rule' ? /^ {0,3}(---|\*\*\*|___)\s*$/.test(l) : /^ {0,3}#{1,2}[ \t]/.test(l) && cur.join('').trim());
      if (brk) { slides.push(cur.join('\n')); cur = o.by === 'rule' ? [] : [l]; return; }
      cur.push(l);
    });
    slides.push(cur.join('\n'));
    return slides.map((s) => s.replace(/^\n+|\s+$/g, '')).filter(Boolean).map((s) => {
      const notes = /\n?^(?:Note|Notes|\?\?\?):?\s*$\n?([\s\S]*)$/m.exec(s);
      return notes ? { md: s.slice(0, notes.index).trim(), notes: notes[1].trim() } : { md: s, notes: '' };
    });
  }

  /* ================= list maker ================= */
  function makeList(text, o) {
    o = Object.assign({ style: 'bullet', bullet: '-', nest: true, skipBlank: true, done: false }, o);
    const lines = nl(text).split('\n').filter((l) => !o.skipBlank || l.trim());
    const counters = [];
    return lines.map((l) => {
      const lead = o.nest ? l.match(/^[ \t]*/)[0].replace(/\t/g, '    ').length : 0;
      const depth = Math.floor(lead / 2);
      let t = l.trim().replace(/^([-*+•·▪◦‣]|\d+[.)]|\[[ xX]\])\s+/, '');
      counters.length = depth + 1; counters[depth] = (counters[depth] || 0) + 1;
      const pre = '  '.repeat(depth) + (o.style === 'number' ? '   '.repeat(0) : '');
      if (!t) return '';
      if (o.style === 'number') return '   '.repeat(depth) + counters[depth] + '. ' + t;
      if (o.style === 'task') return pre + o.bullet + ' [' + (o.done ? 'x' : ' ') + '] ' + t;
      return pre + o.bullet + ' ' + t;
    }).join('\n');
  }

  /* ================= section builder ================= */
  const ALERTS = ['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION'];
  const lines = (s) => nl(s).split('\n');
  const SECTIONS = {
    heading: { name: 'Heading', icon: 'heading', make: () => ({ level: 2, text: 'New section' }) },
    paragraph: { name: 'Paragraph', icon: 'text', make: () => ({ text: 'Write your text here. Use **bold**, *italic*, `code` and [links](https://example.com).' }) },
    bullets: { name: 'Bullet list', icon: 'list', make: () => ({ items: 'First item\nSecond item\n  A sub-item (start with two spaces)' }) },
    numbers: { name: 'Numbered list', icon: 'list-ordered', make: () => ({ items: 'First step\nSecond step\nThird step' }) },
    tasks: { name: 'Task list', icon: 'check', make: () => ({ items: '[x] Done already\n[ ] Still to do' }) },
    table: { name: 'Table', icon: 'table', make: () => ({ rows: [['Name', 'Value'], ['One', '1'], ['Two', '2']], align: ['', 'right'] }) },
    code: { name: 'Code block', icon: 'code', make: () => ({ lang: 'js', code: 'console.log("Hello");' }) },
    quote: { name: 'Quote', icon: 'quote', make: () => ({ text: 'A line worth quoting.', by: '' }) },
    alert: { name: 'Note or warning box', icon: 'info', make: () => ({ kind: 'NOTE', text: 'Something the reader should know.' }) },
    image: { name: 'Picture', icon: 'image', make: () => ({ alt: 'Screenshot', url: 'docs/screenshot.png', title: '', width: '' }) },
    links: { name: 'Links', icon: 'link', make: () => ({ items: 'Website | https://example.com\nDocs | https://example.com/docs' }) },
    badges: { name: 'Badges', icon: 'badge', make: () => ({ items: 'license | MIT | blue\nversion | 1.0.0 | brightgreen\nbuild | passing | success' }) },
    details: { name: 'Fold-out section', icon: 'chevrons-up-down', make: () => ({ summary: 'Click to see more', text: 'Hidden until the reader opens it.' }) },
    toc: { name: 'Table of contents', icon: 'book-open', make: () => ({ min: 2, max: 3 }) },
    math: { name: 'Maths formula', icon: 'sigma', make: () => ({ tex: 'E = mc^2' }) },
    footnote: { name: 'Footnote', icon: 'superscript', make: () => ({ id: '1', text: 'The source of a claim.' }) },
    hr: { name: 'Divider line', icon: 'minus', make: () => ({}) },
    html: { name: 'Raw Markdown', icon: 'file-code', make: () => ({ text: '<!-- anything you type here goes in as it is -->' }) },
  };
  function sectionMd(s, all) {
    const it = (t) => lines(t).filter((l) => l.trim());
    switch (s.type) {
      case 'heading': return '#'.repeat(Math.min(6, Math.max(1, +s.level || 2))) + ' ' + String(s.text || '').trim();
      case 'paragraph': return String(s.text || '').trim();
      case 'bullets': return it(s.items).map((l) => { const d = Math.floor(l.match(/^ */)[0].length / 2); return '  '.repeat(d) + '- ' + l.trim().replace(/^[-*+]\s+/, ''); }).join('\n');
      case 'numbers': { const c = []; return it(s.items).map((l) => { const d = Math.floor(l.match(/^ */)[0].length / 2); c.length = d + 1; c[d] = (c[d] || 0) + 1; return '   '.repeat(d) + c[d] + '. ' + l.trim().replace(/^\d+[.)]\s+/, ''); }).join('\n'); }
      case 'tasks': return it(s.items).map((l) => { const d = Math.floor(l.match(/^ */)[0].length / 2), t = l.trim(), m = /^(?:[-*+]\s+)?\[([ xX])\]\s*(.*)$/.exec(t); return '  '.repeat(d) + '- [' + (m && m[1] !== ' ' ? 'x' : ' ') + '] ' + (m ? m[2] : t); }).join('\n');
      case 'table': return makeTable(s.rows || [], { align: s.align || [] });
      case 'code': { const body = String(s.code || ''); const n = Math.max(3, ...(body.match(/`{3,}/g) || []).map((x) => x.length + 1)); return '`'.repeat(n) + (s.lang || '') + '\n' + body + '\n' + '`'.repeat(n); }
      case 'quote': return lines(String(s.text || '').trim()).map((l) => '> ' + l).join('\n').replace(/> $/gm, '>') + (s.by ? '\n>\n> — ' + s.by : '');
      case 'alert': return '> [!' + (ALERTS.includes(s.kind) ? s.kind : 'NOTE') + ']\n' + lines(String(s.text || '').trim()).map((l) => '> ' + l).join('\n');
      case 'image': return s.width ? '<img src="' + xesc(s.url || '') + '" alt="' + xesc(s.alt || '') + '" width="' + xesc(String(s.width).replace(/[^\d%]/g, '')) + '">' : '![' + (s.alt || '') + '](' + String(s.url || '').replace(/ /g, '%20') + (s.title ? ' "' + String(s.title).replace(/"/g, '\'') + '"' : '') + ')';
      case 'links': return it(s.items).map((l) => { const [t, u] = l.split('|').map((x) => x.trim()); return '- [' + (t || u) + '](' + (u || t) + ')'; }).join('\n');
      case 'badges': return it(s.items).map((l) => { const p = l.split('|').map((x) => x.trim()); return badgeMd({ label: p[0], message: p[1] || '', color: p[2] || 'blue', link: p[3] || '' }); }).join(' ');
      case 'details': return '<details>\n<summary>' + xesc(String(s.summary || 'Details')) + '</summary>\n\n' + String(s.text || '').trim() + '\n\n</details>';
      case 'toc': { const rest = (all || []).filter((x) => x !== s && x.type !== 'toc').map((x) => sectionMd(x, [])).join('\n\n'); const t = T().mdToc(rest, { min: +s.min || 2, max: +s.max || 3 }); return t ? '**Contents**\n\n' + t : '**Contents**\n\n_Add headings and they show up here._'; }
      case 'math': return '$$\n' + String(s.tex || '').trim() + '\n$$';
      case 'footnote': return '[^' + String(s.id || '1').replace(/[\s\]]/g, '') + ']: ' + String(s.text || '').trim();
      case 'hr': return '---';
      case 'html': return String(s.text || '');
      default: return '';
    }
  }
  const buildMd = (sections, fm) => {
    const body = sections.map((s) => sectionMd(s, sections)).filter((x) => x.trim()).join('\n\n');
    const front = fm && String(fm).trim() ? '---\n' + String(fm).trim() + '\n---\n\n' : '';
    return front + body + '\n';
  };
  const S = (type, extra) => Object.assign({ type }, SECTIONS[type].make(), extra || {});
  const TEMPLATES = {
    blank: { name: 'Blank page', sections: () => [S('heading', { level: 1, text: 'Title' }), S('paragraph', { text: '' })] },
    readme: { name: 'README for a project', sections: () => [
      S('heading', { level: 1, text: 'Project name' }), S('badges'),
      S('paragraph', { text: 'One or two sentences on what this project does and who it is for.' }),
      S('image', { alt: 'Screenshot of the app', url: 'docs/screenshot.png' }), S('toc'),
      S('heading', { text: 'Features' }), S('bullets', { items: 'Fast and small\nWorks offline\nFree and open source' }),
      S('heading', { text: 'Installation' }), S('code', { lang: 'bash', code: 'git clone https://github.com/you/project.git\ncd project\nnpm install' }),
      S('heading', { text: 'Usage' }), S('code', { lang: 'bash', code: 'npm start' }),
      S('alert', { kind: 'TIP', text: 'Run `npm test` before you open a pull request.' }),
      S('heading', { text: 'Contributing' }), S('paragraph', { text: 'Pull requests are welcome. For big changes, open an issue first to talk about what you would like to change.' }),
      S('heading', { text: 'License' }), S('paragraph', { text: '[MIT](LICENSE)' })] },
    docs: { name: 'Documentation page', sections: () => [
      S('heading', { level: 1, text: 'Feature name' }), S('paragraph', { text: 'What this feature does, in one paragraph.' }), S('toc'),
      S('heading', { text: 'Before you start' }), S('bullets', { items: 'Version 2.0 or later\nAn API key' }),
      S('heading', { text: 'Steps' }), S('numbers', { items: 'Open Settings\nChoose Integrations\nPaste your key and press Save' }),
      S('alert', { kind: 'WARNING', text: 'Keep your key private. Anyone with it can use your account.' }),
      S('heading', { text: 'Options' }), S('table', { rows: [['Option', 'Default', 'What it does'], ['`timeout`', '`30`', 'Seconds to wait for a reply'], ['`retries`', '`3`', 'How many times to try again']], align: ['', 'right', ''] }),
      S('heading', { text: 'Example' }), S('code', { lang: 'js', code: 'const client = new Client({ timeout: 10 });\nawait client.connect();' }),
      S('heading', { text: 'Questions' }), S('details', { summary: 'Why does it time out?', text: 'Check your network, then raise `timeout`.' })] },
    blog: { name: 'Blog post', sections: () => [
      S('heading', { level: 1, text: 'Post title' }), S('paragraph', { text: '_A one-line summary that makes people want to read on._' }),
      S('image', { alt: 'Cover picture', url: 'images/cover.jpg' }),
      S('paragraph', { text: 'Start with the problem or the story.' }),
      S('heading', { text: 'The main point' }), S('paragraph', { text: 'Explain it, with an example.' }), S('quote', { text: 'A line from someone worth quoting.', by: 'Their name' }),
      S('heading', { text: 'What to do next' }), S('bullets', { items: 'One thing to try\nAnother thing to try' }),
      S('hr'), S('paragraph', { text: 'Thanks for reading. Questions? Reply below.' })] },
    meeting: { name: 'Meeting notes', sections: () => [
      S('heading', { level: 1, text: 'Team meeting, ' + new Date().toISOString().slice(0, 10) }),
      S('table', { rows: [['', ''], ['**Who**', 'Sam, Priya, Lee'], ['**Where**', 'Room 2 and video call']], align: [] }),
      S('heading', { text: 'Agenda' }), S('numbers', { items: 'Last week\nRelease plan\nAnything else' }),
      S('heading', { text: 'Notes' }), S('bullets', { items: 'The release moves to Friday\nDesign review is done' }),
      S('heading', { text: 'Decisions' }), S('bullets', { items: 'Ship the beta to 10% of users' }),
      S('heading', { text: 'Action items' }), S('tasks', { items: '[ ] Sam: update the changelog\n[ ] Priya: book the demo room\n[x] Lee: send the slides' })] },
    changelog: { name: 'Changelog', sections: () => [
      S('heading', { level: 1, text: 'Changelog' }), S('paragraph', { text: 'All notable changes to this project are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/) and the project uses [Semantic Versioning](https://semver.org/).' }),
      S('heading', { text: '[Unreleased]' }), S('heading', { level: 3, text: 'Added' }), S('bullets', { items: 'Something new' }),
      S('heading', { text: '[1.1.0] - ' + new Date().toISOString().slice(0, 10) }), S('heading', { level: 3, text: 'Added' }), S('bullets', { items: 'Dark mode\nExport to PDF' }),
      S('heading', { level: 3, text: 'Fixed' }), S('bullets', { items: 'Crash when opening large files' }),
      S('heading', { level: 3, text: 'Removed' }), S('bullets', { items: 'The old sync option' })] },
    bug: { name: 'Bug report', sections: () => [
      S('heading', { level: 2, text: 'What happened' }), S('paragraph', { text: 'A clear description of the bug.' }),
      S('heading', { level: 2, text: 'Steps to see it' }), S('numbers', { items: 'Go to ...\nClick on ...\nSee the error' }),
      S('heading', { level: 2, text: 'What I expected' }), S('paragraph', { text: '' }),
      S('heading', { level: 2, text: 'Screenshots' }), S('image', { alt: 'The error', url: '' }),
      S('heading', { level: 2, text: 'Setup' }), S('table', { rows: [['', ''], ['Device', 'Pixel 8'], ['Browser', 'Chrome 131'], ['Version', '2.3.1']], align: [] }),
      S('heading', { level: 2, text: 'Logs' }), S('code', { lang: 'text', code: 'Paste any error messages here' })] },
    pr: { name: 'Pull request', sections: () => [
      S('heading', { level: 2, text: 'What this changes' }), S('paragraph', { text: 'Before: ...\n\nAfter: ...' }),
      S('heading', { level: 2, text: 'Why' }), S('paragraph', { text: 'Fixes #123' }),
      S('heading', { level: 2, text: 'How I tested it' }), S('bullets', { items: 'Unit tests pass\nChecked on a phone' }),
      S('heading', { level: 2, text: 'Checklist' }), S('tasks', { items: '[ ] Tests added\n[ ] Docs updated\n[ ] Changelog updated' })] },
    plan: { name: 'Project plan', sections: () => [
      S('heading', { level: 1, text: 'Project plan' }), S('alert', { kind: 'IMPORTANT', text: 'Launch date: 1 March.' }),
      S('heading', { text: 'Goal' }), S('paragraph', { text: 'What success looks like, in one or two sentences.' }),
      S('heading', { text: 'Milestones' }), S('table', { rows: [['Milestone', 'Owner', 'Due'], ['Design done', 'Priya', 'Jan 15'], ['Beta', 'Sam', 'Feb 1'], ['Launch', 'Team', 'Mar 1']], align: [] }),
      S('heading', { text: 'Risks' }), S('bullets', { items: 'Supplier delay\nNot enough testers' }),
      S('heading', { text: 'Open questions' }), S('tasks', { items: '[ ] Budget sign-off\n[ ] Pick a launch city' })] },
    resume: { name: 'Résumé (CV)', sections: () => [
      S('heading', { level: 1, text: 'Your Name' }), S('paragraph', { text: 'City · you@example.com · [linkedin.com/in/you](https://linkedin.com/in/you)' }),
      S('heading', { text: 'Summary' }), S('paragraph', { text: 'Two lines on what you do best.' }),
      S('heading', { text: 'Experience' }), S('heading', { level: 3, text: 'Job title, Company (2022 to now)' }), S('bullets', { items: 'What you did, with a number\nAnother result' }),
      S('heading', { level: 3, text: 'Job title, Company (2019 to 2022)' }), S('bullets', { items: 'What you did' }),
      S('heading', { text: 'Education' }), S('paragraph', { text: '**Degree**, School, Year' }),
      S('heading', { text: 'Skills' }), S('paragraph', { text: 'Skill one · Skill two · Skill three' })] },
  };

  /* ================= README generator ================= */
  const LICENSES = [['MIT', 'MIT'], ['Apache-2.0', 'Apache 2.0'], ['GPL-3.0', 'GPL 3.0'], ['BSD-3-Clause', 'BSD 3-Clause'], ['MPL-2.0', 'Mozilla 2.0'], ['ISC', 'ISC'], ['Unlicense', 'The Unlicense'], ['', 'None']];
  function readme(o) {
    o = Object.assign({ name: 'My Project', tagline: '', repo: '', license: 'MIT', install: '', usage: '', features: '', lang: 'bash', author: '', demo: '', badges: true, toc: true, contributing: true, tests: '', faq: '', screenshot: '', emoji: false }, o);
    const repo = String(o.repo || '').trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/$/, '');
    const ss = [];
    ss.push(S('heading', { level: 1, text: (o.emoji ? '🚀 ' : '') + (o.name || 'My Project') }));
    if (o.badges) {
      const b = [];
      if (o.license) b.push(badgeMd({ label: 'license', message: o.license, color: 'blue', link: repo ? 'https://github.com/' + repo + '/blob/main/LICENSE' : '' }));
      if (repo) {
        b.push('[![GitHub stars](https://img.shields.io/github/stars/' + repo + ')](https://github.com/' + repo + '/stargazers)');
        b.push('[![Last commit](https://img.shields.io/github/last-commit/' + repo + ')](https://github.com/' + repo + '/commits)');
        b.push('[![Open issues](https://img.shields.io/github/issues/' + repo + ')](https://github.com/' + repo + '/issues)');
      }
      if (b.length) ss.push(S('html', { text: b.join(' ') }));
    }
    if (o.tagline) ss.push(S('paragraph', { text: o.tagline }));
    if (o.demo) ss.push(S('paragraph', { text: '**[Live demo](' + o.demo + ')**' }));
    if (o.screenshot) ss.push(S('image', { alt: 'Screenshot of ' + (o.name || 'the project'), url: o.screenshot }));
    const headCount = [o.features, o.install || repo, o.usage, o.tests, o.faq, o.contributing, o.license].filter(Boolean).length;
    if (o.toc && headCount >= 3) ss.push(S('toc', { min: 2, max: 2 }));
    if (String(o.features).trim()) { ss.push(S('heading', { text: (o.emoji ? '✨ ' : '') + 'Features' })); ss.push(S('bullets', { items: o.features })); }
    if (String(o.install).trim() || repo) {
      ss.push(S('heading', { text: (o.emoji ? '📦 ' : '') + 'Installation' }));
      ss.push(S('code', { lang: o.lang || 'bash', code: String(o.install).trim() || ('git clone https://github.com/' + repo + '.git\ncd ' + repo.split('/').pop()) }));
    }
    if (String(o.usage).trim()) { ss.push(S('heading', { text: (o.emoji ? '🛠️ ' : '') + 'Usage' })); ss.push(S('code', { lang: o.lang || 'bash', code: String(o.usage).trim() })); }
    if (String(o.tests).trim()) { ss.push(S('heading', { text: (o.emoji ? '🧪 ' : '') + 'Running tests' })); ss.push(S('code', { lang: o.lang || 'bash', code: String(o.tests).trim() })); }
    if (String(o.faq).trim()) {
      ss.push(S('heading', { text: (o.emoji ? '❓ ' : '') + 'FAQ' }));
      lines(o.faq).filter((l) => l.trim()).forEach((l) => { const [q, a] = l.split('|').map((x) => (x || '').trim()); ss.push(S('details', { summary: q, text: a || '' })); });
    }
    if (o.contributing) { ss.push(S('heading', { text: (o.emoji ? '🤝 ' : '') + 'Contributing' })); ss.push(S('paragraph', { text: 'Contributions are welcome. Fork the repository, make a branch, commit your change and open a pull request.' + (repo ? ' For bigger changes, please [open an issue](https://github.com/' + repo + '/issues) first.' : '') })); }
    if (o.license) { ss.push(S('heading', { text: (o.emoji ? '📄 ' : '') + 'License' })); ss.push(S('paragraph', { text: 'Released under the [' + o.license + '](LICENSE) license.' + (o.author ? ' © ' + new Date().getFullYear() + ' ' + o.author + '.' : '') })); }
    else if (o.author) ss.push(S('paragraph', { text: 'Made by ' + o.author + '.' }));
    return ss;
  }

  /* ================= Markdown back into builder sections ================= */
  function blocksMd(blocks) {
    return blocks.map((b) => {
      switch (b.t) {
        case 'h': return '#'.repeat(b.level) + ' ' + b.text;
        case 'p': return b.text;
        case 'hr': return '---';
        case 'html': return b.text;
        case 'ref': return '[' + b.id + ']: ' + b.url + (b.title ? ' "' + b.title + '"' : '');
        case 'code': { const f = b.fence || '```'; return f + (b.lang || '') + '\n' + b.text + '\n' + f; }
        case 'table': return makeTable([b.head].concat(b.rows), { align: b.align, escape: false });
        case 'quote': return blocksMd(b.kids).split('\n').map((l) => l ? '> ' + l : '>').join('\n');
        case 'list': return b.items.map((it, k) => {
          const mark = b.ordered ? (b.start + k) + '. ' : '- ', pad = ' '.repeat(mark.length);
          const body = blocksMd(it.kids).split('\n').map((l, j) => j ? (l ? pad + l : '') : l).join('\n');
          return mark + (it.task != null ? '[' + (it.task ? 'x' : ' ') + '] ' : '') + body;
        }).join(b.loose ? '\n\n' : '\n');
        default: return '';
      }
    }).join('\n\n');
  }
  /* A list becomes "item\n  sub-item" lines, or null when an item holds more than text and lists. */
  function listLines(b, depth, task) {
    const out = [];
    for (const it of b.items) {
      const ps = it.kids.filter((k) => k.t === 'p'), subs = it.kids.filter((k) => k.t === 'list');
      if (ps.length > 1 || ps.length + subs.length !== it.kids.length) return null;
      const text = ps.length ? ps[0].text.replace(/\n/g, ' ') : '';
      out.push('  '.repeat(depth) + (task && it.task != null ? '[' + (it.task ? 'x' : ' ') + '] ' : '') + text);
      for (const s of subs) { const r = listLines(s, depth + 1, task); if (!r) return null; out.push(...r); }
    }
    return out;
  }
  function importMd(md) {
    const fm = splitFrontMatter(md);
    const body = fm.format ? fm.body : md;
    const blocks = T().parseBlocks(body, {});
    const ss = [], raw = (blks) => ({ type: 'html', text: blocksMd(blks) });
    blocks.forEach((b) => {
      if (b.t === 'h') ss.push({ type: 'heading', level: b.level, text: b.text });
      else if (b.t === 'p') {
        const fn = /^\[\^([^\]\s]+)\]:\s*([\s\S]*)$/.exec(b.text);
        const mm = /^\$\$\n?([\s\S]*?)\n?\$\$$/.exec(b.text);
        if (fn) ss.push({ type: 'footnote', id: fn[1], text: fn[2].replace(/\n\s*/g, ' ') });
        else if (mm) ss.push({ type: 'math', tex: mm[1] });
        else ss.push({ type: 'paragraph', text: b.text });
      } else if (b.t === 'hr') ss.push({ type: 'hr' });
      else if (b.t === 'code') ss.push({ type: 'code', lang: b.lang || '', code: b.text });
      else if (b.t === 'table') ss.push({ type: 'table', rows: [b.head].concat(b.rows).map((r) => b.head.map((_, i) => unescCell(r[i] || ''))), align: b.align });
      else if (b.t === 'list') {
        const task = b.items.every((it) => it.task != null), lines = listLines(b, 0, task);
        if (!lines) ss.push(raw([b]));
        else ss.push({ type: task ? 'tasks' : b.ordered ? 'numbers' : 'bullets', items: lines.join('\n') });
      } else if (b.t === 'quote') {
        const k = b.kids, first = k[0] && k[0].t === 'p' ? k[0].text : '';
        const am = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*\n?([\s\S]*)$/i.exec(first);
        if (am && k.slice(1).every((x) => x.t === 'p')) ss.push({ type: 'alert', kind: am[1].toUpperCase(), text: [am[2]].concat(k.slice(1).map((x) => x.text)).filter((x) => x.trim()).join('\n\n') });
        else if (k.length && k.every((x) => x.t === 'p')) {
          const last = k[k.length - 1].text, by = k.length > 1 && /^[—–-]{1,2}\s*(.+)$/.exec(last);
          ss.push({ type: 'quote', text: (by ? k.slice(0, -1) : k).map((x) => x.text).join('\n\n'), by: by ? by[1] : '' });
        } else ss.push(raw([b]));
      } else ss.push(raw([b]));
    });
    // join a fold-out (<details> … </details>) that the parser split into pieces
    for (let i = 0; i < ss.length; i++) {
      const s = ss[i], m = s.type === 'html' && /^<details>\s*\n?<summary>([\s\S]*?)<\/summary>\s*$/i.exec(s.text.trim());
      if (!m) continue;
      let j = i + 1; while (j < ss.length && !(ss[j].type === 'html' && /^<\/details>$/i.test(ss[j].text.trim()))) j++;
      if (j >= ss.length) continue;
      const inner = ss.slice(i + 1, j).map((x) => sectionMd(x, [])).join('\n\n');
      ss.splice(i, j - i + 1, { type: 'details', summary: T().decode(m[1].trim()), text: inner });
    }
    return { sections: ss, fm: fm.format === 'yaml' ? fm.raw.trim() : '' };
  }

  /* ================= TOML writer (for front matter) ================= */
  function toToml(obj) {
    const key = (k) => /^[A-Za-z0-9_-]+$/.test(k) ? k : JSON.stringify(k);
    const val = (v) => {
      if (v === null || v === undefined) return '""';
      if (typeof v === 'boolean' || (typeof v === 'number' && isFinite(v))) return String(v);
      if (typeof v === 'string') return /^\d{4}-\d{2}-\d{2}([T ][\d:.]+(Z|[+-]\d{2}:\d{2})?)?$/.test(v) ? v : JSON.stringify(v);
      if (Array.isArray(v)) return '[' + v.map(val).join(', ') + ']';
      return '{ ' + Object.entries(v).map(([k, x]) => key(k) + ' = ' + val(x)).join(', ') + ' }';
    };
    const isTable = (v) => v && typeof v === 'object' && !Array.isArray(v);
    const isTableArr = (v) => Array.isArray(v) && v.length && v.every(isTable);
    function write(o, path) {
      let s = '';
      Object.entries(o).forEach(([k, v]) => { if (!isTable(v) && !isTableArr(v)) s += key(k) + ' = ' + val(v) + '\n'; });
      Object.entries(o).forEach(([k, v]) => {
        const p = path.concat(key(k));
        if (isTable(v)) s += '\n[' + p.join('.') + ']\n' + write(v, p);
        else if (isTableArr(v)) v.forEach((x) => { s += '\n[[' + p.join('.') + ']]\n' + write(x, p); });
      });
      return s;
    }
    return write(obj || {}, []).replace(/^\n+/, '');
  }

  PW.mdCore = {
    nl, eachOutsideCode, codeMask, guessDelim, parseDelimited, toDelimited, cellWidth, makeTable, findTables, splitRow, unescCell, formatTables, jsonToMd,
    inlineNodes, plainOf, mdToText, mdStats, RULES, lint, lintFix, headingTool, mdEscape, mdUnescape, EMOJI, toEmoji, toShortcodes,
    splitFrontMatter, parseToml, splitByHeading, mergeDocs, MARKUPS, convertMarkup, textW, badgeColor, badgeSvg, shieldsUrl, badgeMd, BADGE_COLORS,
    splitSlides, makeList, ALERTS, SECTIONS, sectionMd, buildMd, TEMPLATES, LICENSES, readme, importMd, blocksMd, toToml,
  };
})(window.PW = window.PW || {});
