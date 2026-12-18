/* Text kit: shared code for the Text tools (counters, cleaners, line tools, case and slug converters,
 * finders and extractors, Markdown and HTML converters, diffs and a Unicode inspector).
 * Everything runs in the browser on this device. Your last text and options are kept in localStorage (pw:txt:*). */
(function (PW) {
  'use strict';

  /* ================= core: counting ================= */
  const SEG = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  const graphemes = (s) => SEG ? Array.from(SEG.segment(s), (x) => x.segment) : Array.from(s);
  const nl = (s) => String(s == null ? '' : s).replace(/\r\n?/g, '\n');
  const WORD_RE = /[\p{L}\p{N}](?:[\p{L}\p{N}\p{M}'\u2019_-]|[.,](?=\p{N}))*/gu;
  const words = (s) => String(s).match(WORD_RE) || [];
  function sentences(s) {
    const t = nl(s).replace(/\n\s*\n/g, '\n\n');
    const out = [];
    for (const block of t.split(/\n\n+/)) {
      const parts = block.replace(/\s+/g, ' ').trim().match(/[^.!?\u2026]+(?:[.!?\u2026]+["'\u201D\u2019)\]]*|$)/g) || [];
      let buf = '';
      for (const p of parts) {
        buf += p;
        // Keep "e.g." "Dr." "3.5" together.
        if (/(\b(?:e\.g|i\.e|etc|vs|mr|mrs|ms|dr|st|no|fig)\.|\b[A-Z]\.|\d\.)$/i.test(buf.trim()) && !/[!?\u2026]$/.test(buf.trim())) continue;
        if (/[\p{L}\p{N}]/u.test(buf)) out.push(buf.trim());
        buf = '';
      }
      if (buf.trim() && /[\p{L}\p{N}]/u.test(buf)) out.push(buf.trim());
    }
    return out;
  }
  const paragraphs = (s) => nl(s).split(/\n[ \t]*\n/).map((p) => p.trim()).filter(Boolean);
  function syllables(w) {
    w = w.toLowerCase().replace(/[^a-z]/g, '');
    if (!w) return 0;
    if (w.length <= 3) return 1;
    w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
    const m = w.match(/[aeiouy]{1,2}/g);
    return Math.max(1, m ? m.length : 1);
  }
  function stats(s, o) {
    o = Object.assign({ wpm: 238, spm: 150 }, o);
    s = nl(s);
    const w = words(s), sen = sentences(s), par = paragraphs(s), lines = s ? s.split('\n') : [];
    const g = graphemes(s);
    const syl = w.reduce((a, x) => a + syllables(x), 0);
    const ws = w.length, ss = Math.max(1, sen.length);
    const flesch = ws ? 206.835 - 1.015 * (ws / ss) - 84.6 * (syl / ws) : 0;
    const grade = ws ? 0.39 * (ws / ss) + 11.8 * (syl / ws) - 15.59 : 0;
    return {
      words: ws, chars: g.length, charsNoSpaces: g.filter((c) => !/^\s+$/.test(c)).length, letters: (s.match(/\p{L}/gu) || []).length,
      sentences: sen.length, paragraphs: par.length, lines: lines.length, nonEmptyLines: lines.filter((l) => l.trim()).length,
      blankLines: lines.filter((l) => !l.trim()).length, syllables: syl,
      readSec: Math.round(ws / o.wpm * 60), speakSec: Math.round(ws / o.spm * 60),
      avgWordLen: ws ? w.reduce((a, x) => a + x.length, 0) / ws : 0, avgSentence: sen.length ? ws / sen.length : 0,
      flesch, grade: Math.max(0, grade), sentenceList: sen, paragraphList: par, lineList: lines,
    };
  }
  const fmtTime = (sec) => sec < 60 ? (sec <= 0 ? '0 sec' : sec + ' sec') : Math.floor(sec / 60) + ' min' + (sec % 60 ? ' ' + (sec % 60) + ' sec' : '');
  function fleschLabel(f) {
    return f >= 90 ? 'Very easy' : f >= 80 ? 'Easy' : f >= 70 ? 'Fairly easy' : f >= 60 ? 'Plain English' : f >= 50 ? 'Fairly hard' : f >= 30 ? 'Hard' : 'Very hard';
  }
  const STOP = new Set('a about above after again against all am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not now of off on once only or other our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours yourself yourselves it\'s i\'m don\'t can\'t won\'t'.split(' '));
  function wordFreq(s, o) {
    o = Object.assign({ stop: false, min: 1, minLen: 1 }, o);
    const m = new Map(), all = words(s);
    for (const w0 of all) {
      const w = w0.toLowerCase().replace(/\u2019/g, '\'');
      if (w.length < o.minLen || (o.stop && STOP.has(w)) || /^\d+$/.test(w) && o.stop) continue;
      m.set(w, (m.get(w) || 0) + 1);
    }
    return { total: all.length, list: [...m].filter(([, n]) => n >= o.min).map(([word, n]) => ({ word, n, pct: all.length ? n / all.length * 100 : 0 })).sort((a, b) => b.n - a.n || a.word.localeCompare(b.word)) };
  }
  function doubledWords(s) {
    const out = [];
    for (const m of nl(s).matchAll(/\b([\p{L}\p{N}']+)\s+\1\b/giu)) out.push({ text: m[0], at: m.index });
    return out;
  }
  function phrases(s, o) {
    o = Object.assign({ minN: 2, maxN: 6, min: 2, stopEnds: true }, o);
    const res = [];
    // Phrases do not run across sentences.
    const sents = sentences(s).map((x) => words(x).map((w) => w.toLowerCase().replace(/\u2019/g, '\'')));
    for (let n = o.maxN; n >= o.minN; n--) {
      const m = new Map();
      for (const ws of sents) for (let i = 0; i + n <= ws.length; i++) {
        const g = ws.slice(i, i + n);
        if (o.stopEnds && (STOP.has(g[0]) && STOP.has(g[n - 1]))) continue;
        if (g.every((w) => STOP.has(w))) continue;
        const k = g.join(' '); m.set(k, (m.get(k) || 0) + 1);
      }
      for (const [p, c] of m) if (c >= o.min && !res.some((r) => r.n >= c && (' ' + r.phrase + ' ').includes(' ' + p + ' '))) res.push({ phrase: p, n: c, len: n });
    }
    return res.sort((a, b) => b.n - a.n || b.len - a.len || a.phrase.localeCompare(b.phrase));
  }

  /* ================= core: case and slugs ================= */
  function splitIdent(s) {
    return String(s).replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2').replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  }
  const cap = (w) => w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w;
  const SMALL = new Set('a an and as at but by en for if in nor of off on or per so the to up via vs v yet'.split(' '));
  function titleCase(s, o) {
    o = Object.assign({ keepCaps: true }, o);
    return nl(s).split('\n').map((line) => {
      const toks = line.split(/(\s+)/);
      const idx = toks.map((t, i) => /\S/.test(t) ? i : -1).filter((i) => i >= 0);
      const first = idx[0], last = idx[idx.length - 1];
      let afterColon = false;
      return toks.map((t, i) => {
        if (!/\S/.test(t)) return t;
        const startNew = i === first || i === last || afterColon;
        afterColon = /[:.!?\u2014\u2013]$/.test(t);
        return t.split('-').map((part, j) => {
          const m = part.match(/^([^\p{L}\p{N}]*)([\p{L}\p{N}'\u2019.]*)(.*)$/u);
          if (!m || !m[2]) return part;
          const [, pre, w, post] = m;
          if (o.keepCaps && (/\p{Lu}/u.test(w.slice(1)) || /\d/.test(w)) ) return part; // iPhone, NASA, 3D
          if (/^(https?:|www\.)/i.test(w) || /@/.test(part)) return part;
          const lw = w.toLowerCase();
          if (!startNew && j === 0 && SMALL.has(lw)) return pre + lw + post;
          if (j > 0 && SMALL.has(lw) && lw.length <= 2) return pre + lw + post;
          return pre + lw.charAt(0).toUpperCase() + lw.slice(1) + post;
        }).join('-');
      }).join('');
    }).join('\n');
  }
  function sentenceCase(s, o) {
    o = Object.assign({ keepCaps: true }, o);
    let start = true;
    return nl(s).replace(/[\p{L}\p{N}'\u2019]+|[.!?\u2026]+|\n\s*\n|[^\p{L}\p{N}'\u2019.!?\u2026]+/gu, (t) => {
      if (/^[.!?\u2026]+$/.test(t) || /^\n\s*\n$/.test(t)) { start = true; return t; }
      if (!/[\p{L}\p{N}]/u.test(t)) return t;
      let r;
      if (o.keepCaps && t.length > 1 && t === t.toUpperCase() && /\p{Lu}/u.test(t)) r = t; // acronyms
      else if (/^i$/i.test(t) || /^i['\u2019](m|ve|ll|d)$/i.test(t)) r = 'I' + t.slice(1).toLowerCase();
      else r = start ? cap(t) : t.toLowerCase();
      start = false;
      return r;
    });
  }
  const perLine = (fn) => (s, o) => (o && o.whole ? [nl(s)] : nl(s).split('\n')).map(fn).join('\n');
  const CASES = {
    camel: perLine((l) => splitIdent(l).map((w, i) => i ? cap(w) : w.toLowerCase()).join('')),
    pascal: perLine((l) => splitIdent(l).map(cap).join('')),
    snake: perLine((l) => splitIdent(l).map((w) => w.toLowerCase()).join('_')),
    kebab: perLine((l) => splitIdent(l).map((w) => w.toLowerCase()).join('-')),
    constant: perLine((l) => splitIdent(l).map((w) => w.toUpperCase()).join('_')),
    dot: perLine((l) => splitIdent(l).map((w) => w.toLowerCase()).join('.')),
    path: perLine((l) => splitIdent(l).map((w) => w.toLowerCase()).join('/')),
    train: perLine((l) => splitIdent(l).map(cap).join('-')),
    lower: (s) => String(s).toLowerCase(),
    upper: (s) => String(s).toUpperCase(),
    title: (s, o) => titleCase(s, o),
    sentence: (s, o) => sentenceCase(s, o),
    capitalized: (s) => String(s).replace(/[\p{L}\p{N}'\u2019]+/gu, (w) => cap(w)),
    alternating: (s) => { let i = 0; return Array.from(String(s), (c) => /\p{L}/u.test(c) ? (i++ % 2 ? c.toUpperCase() : c.toLowerCase()) : c).join(''); },
    inverse: (s) => Array.from(String(s), (c) => c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()).join(''),
  };
  const CASE_NAMES = [['lower', 'lowercase'], ['upper', 'UPPERCASE'], ['title', 'Title Case'], ['sentence', 'Sentence case'], ['capitalized', 'Capitalized Words'],
    ['camel', 'camelCase'], ['pascal', 'PascalCase'], ['snake', 'snake_case'], ['kebab', 'kebab-case'], ['constant', 'CONSTANT_CASE'], ['dot', 'dot.case'], ['path', 'path/case'], ['train', 'Train-Case'], ['alternating', 'aLtErNaTiNg'], ['inverse', 'iNVERSE']];
  const FOLD = { 'ß': 'ss', 'æ': 'ae', 'Æ': 'AE', 'ø': 'o', 'Ø': 'O', 'œ': 'oe', 'Œ': 'OE', 'đ': 'd', 'Đ': 'D', 'ł': 'l', 'Ł': 'L', 'þ': 'th', 'Þ': 'TH', 'ð': 'd', 'ı': 'i', 'ħ': 'h' };
  function slugify(s, o) {
    o = Object.assign({ sep: '-', lower: true, and: true, max: 0, ascii: true }, o);
    let t = String(s);
    if (o.and) t = t.replace(/\s*&\s*/g, ' and ');
    if (o.ascii) t = t.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[ßæÆøØœŒđĐłŁþÞðıħ]/g, (c) => FOLD[c]);
    t = t.replace(/['\u2019]/g, '');
    if (o.lower) t = t.toLowerCase();
    const bad = o.ascii ? /[^A-Za-z0-9]+/g : /[^\p{L}\p{N}]+/gu;
    t = t.replace(bad, o.sep).split(o.sep).filter(Boolean).join(o.sep);
    if (o.max > 0 && t.length > o.max) { t = t.slice(0, o.max); const k = t.lastIndexOf(o.sep); if (k > o.max / 2) t = t.slice(0, k); t = t.replace(new RegExp('\\' + o.sep + '+$'), ''); }
    return t;
  }

  /* ================= core: lines and spaces ================= */
  const lines = (s) => nl(s).split('\n');
  function dedupeLines(s, o) {
    o = Object.assign({ ignoreCase: false, trim: true, keepBlank: true }, o);
    const seen = new Set(), out = []; let removed = 0;
    for (const l of lines(s)) {
      if (!l.trim() && o.keepBlank) { out.push(l); continue; }
      let k = o.trim ? l.trim() : l; if (o.ignoreCase) k = k.toLowerCase();
      if (seen.has(k)) { removed++; continue; }
      seen.add(k); out.push(l);
    }
    return { text: out.join('\n'), removed };
  }
  const collator = typeof Intl !== 'undefined' ? new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }) : null;
  function sortLines(s, o) {
    o = Object.assign({ by: 'alpha', desc: false, ignoreCase: true, unique: false, blanks: 'drop' }, o);
    let ls = lines(s);
    const blank = ls.filter((l) => !l.trim());
    ls = ls.filter((l) => l.trim());
    const num = (l) => { const m = l.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/); return m ? parseFloat(m[0]) : Infinity; };
    const cmp = o.by === 'length' ? (a, b) => a.length - b.length || a.localeCompare(b)
      : o.by === 'number' ? (a, b) => num(a) - num(b) || a.localeCompare(b)
      : o.by === 'natural' && collator ? (a, b) => collator.compare(a, b)
      : o.ignoreCase ? (a, b) => a.toLowerCase().localeCompare(b.toLowerCase()) || a.localeCompare(b) : (a, b) => (a < b ? -1 : a > b ? 1 : 0);
    ls.sort(cmp);
    if (o.desc) ls.reverse();
    if (o.unique) ls = dedupeLines(ls.join('\n'), { ignoreCase: o.ignoreCase, keepBlank: false }).text.split('\n');
    if (o.blanks === 'end') ls = ls.concat(blank);
    return ls.join('\n');
  }
  const reverseLines = (s) => lines(s).reverse().join('\n');
  function shuffleLines(s, o) {
    o = Object.assign({ keepBlank: false }, o);
    const ls = lines(s).filter((l) => o.keepBlank || l.trim());
    const rnd = (n) => { if (typeof crypto !== 'undefined' && crypto.getRandomValues) { const a = new Uint32Array(1); const lim = Math.floor(0x100000000 / n) * n; do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; } return Math.floor(Math.random() * n); };
    for (let i = ls.length - 1; i > 0; i--) { const j = rnd(i + 1); [ls[i], ls[j]] = [ls[j], ls[i]]; }
    return ls.join('\n');
  }
  function removeEmpty(s, o) {
    o = Object.assign({ keepOne: false }, o);
    if (o.keepOne) return nl(s).replace(/^[ \t\u00A0]+$/gm, '').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
    return lines(s).filter((l) => l.trim()).join('\n');
  }
  function trimLines(s, o) {
    o = Object.assign({ side: 'both' }, o);
    const re = o.side === 'start' ? /^[\s\u00A0\uFEFF]+/ : o.side === 'end' ? /[\s\u00A0\uFEFF]+$/ : /^[\s\u00A0\uFEFF]+|[\s\u00A0\uFEFF]+$/g;
    return lines(s).map((l) => l.replace(re, '')).join('\n');
  }
  function extraSpaces(s, o) {
    o = Object.assign({ tabs: true, nbsp: true, punct: true, trim: true }, o);
    let t = nl(s);
    if (o.nbsp) t = t.replace(/[\u00A0\u2007\u202F\u2000-\u200A\u3000]/g, ' ');
    t = t.replace(o.tabs ? /[ \t]{2,}|\t/g : / {2,}/g, ' ');
    if (o.punct) t = t.replace(/ +([,.;:!?%)\]}])/g, '$1').replace(/([(\[{]) +/g, '$1');
    if (o.trim) t = t.replace(/^ +| +$/gm, '');
    return t;
  }
  function lineNumbers(s, o) {
    o = Object.assign({ start: 1, sep: '. ', pad: false, skipBlank: false }, o);
    const ls = lines(s); let n = Number(o.start) || 0;
    const count = o.skipBlank ? ls.filter((l) => l.trim()).length : ls.length;
    const w = String(n + count - 1).length;
    return ls.map((l) => (o.skipBlank && !l.trim()) ? l : (o.pad ? String(n++).padStart(w, ' ') : String(n++)) + o.sep + l).join('\n');
  }
  const INVISIBLE = /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\u3164\uFEFF\uFFA0]/g;
  function cleanText(s, o) {
    o = Object.assign({ invisible: true, nbsp: true, quotes: false, dashes: false, spaces: true, trim: true, blank: 'one', tabs: false, controls: true, bullets: false }, o);
    let t = nl(s);
    if (o.controls) t = t.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
    if (o.invisible) t = t.replace(INVISIBLE, '');
    if (o.nbsp) t = t.replace(/[\u00A0\u2007\u202F\u2000-\u200A\u3000]/g, ' ').replace(/[\u2028\u2029]/g, '\n');
    if (o.tabs) t = t.replace(/\t/g, '    ');
    if (o.quotes) t = straightQuotes(t);
    if (o.dashes) t = t.replace(/[\u2012\u2013\u2014\u2015−]/g, '-');
    if (o.bullets) t = t.replace(/^[ \t]*[\u2022◦▪▫●○■□►▶\u2023\u2043∙·]\s*/gm, '- ');
    if (o.spaces) t = t.replace(/(\S)[ \t]{2,}/g, '$1 ');
    if (o.trim) t = t.replace(/[ \t]+$/gm, '').replace(/^[ \t]+(?=\S)/gm, (m) => o.spaces ? '' : m);
    if (o.blank === 'one') t = t.replace(/\n[ \t]*\n(?:[ \t]*\n)+/g, '\n\n');
    else if (o.blank === 'none') t = t.replace(/\n(?:[ \t]*\n)+/g, '\n');
    return t.replace(/^\n+|\s+$/g, '');
  }

  /* ================= core: quotes and fancy letters ================= */
  function curlyQuotes(s, o) {
    o = Object.assign({ dashes: true, ellipsis: true }, o);
    let t = String(s);
    t = t.replace(/(\p{L})'(\p{L})/gu, '$1\u2019$2') // don't, it's
      .replace(/'(\d0s)\b/g, '\u2019$1') // '90s
      .replace(/(^|[\s([{\u2014\u2013-])'/gu, '$1\u2018').replace(/'/g, '\u2019')
      .replace(/(^|[\s([{\u2014\u2013-])"/gu, '$1\u201C').replace(/"/g, '\u201D');
    if (o.dashes) t = t.replace(/(\S) ?--- ?(\S)/g, '$1\u2014$2').replace(/(\S) ?-- ?(\S)/g, '$1 \u2013 $2');
    if (o.ellipsis) t = t.replace(/\.\.\./g, '\u2026');
    return t;
  }
  function straightQuotes(s, o) {
    o = Object.assign({ dashes: false, ellipsis: false }, o);
    let t = String(s).replace(/[\u2018\u2019\u201A\u201B\u2032`´]/g, '\'').replace(/[\u201C\u201D\u201E\u201F\u2033«»]/g, '"');
    if (o.dashes) t = t.replace(/\u2014/g, '--').replace(/\u2013/g, '-');
    if (o.ellipsis) t = t.replace(/\u2026/g, '...');
    return t;
  }
  const SMALLCAPS = 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ';
  function fancyToPlain(s, o) {
    o = Object.assign({ marks: true }, o);
    let t = String(s);
    t = Array.from(t, (c) => {
      const cp = c.codePointAt(0);
      if (cp >= 0x1F150 && cp <= 0x1F169) return String.fromCharCode(65 + cp - 0x1F150); // negative circled
      if (cp >= 0x1F170 && cp <= 0x1F189) return String.fromCharCode(65 + cp - 0x1F170); // negative squared
      if (cp >= 0x2776 && cp <= 0x277E) return String(cp - 0x2775); // ❶-❾
      if (cp === 0x24FF) return '0';
      if (cp >= 0x24EB && cp <= 0x24F3) return String(cp - 0x24EB + 11);
      const i = SMALLCAPS.indexOf(c); if (i >= 0 && c !== 'x') return String.fromCharCode(97 + i);
      if (c === '\u3000') return ' ';
      return c;
    }).join('');
    t = t.normalize('NFKC');
    if (o.marks) t = t.replace(/[\u0332\u0333\u0334\u0335\u0336\u0337\u0338\u20D2\u20E5\u0305\u035F]/g, '');
    return t;
  }

  /* ================= core: find, extract ================= */
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function makeRegex(find, o) {
    o = Object.assign({ regex: false, caseSens: false, whole: false, multiline: true }, o);
    let src = o.regex ? find : escRe(find);
    if (o.whole) src = '(?<![\\p{L}\\p{N}_])(?:' + src + ')(?![\\p{L}\\p{N}_])';
    return new RegExp(src, 'gu' + (o.caseSens ? '' : 'i') + (o.multiline ? 'm' : ''));
  }
  function findReplace(s, find, rep, o) {
    o = Object.assign({ regex: false }, o);
    if (!find) return { text: s, count: 0 };
    const re = makeRegex(find, o);
    let count = 0;
    const text = String(s).replace(re, (...a) => {
      count++;
      if (!o.regex) return rep;
      const groups = typeof a[a.length - 1] === 'object' ? a[a.length - 1] : null;
      const subs = a.slice(1, groups ? -3 : -2);
      return rep.replace(/\$(\$|&|\d{1,2}|<([^>]+)>)/g, (m, k, name) => k === '$' ? '$' : k === '&' ? a[0] : name ? (groups && groups[name] != null ? groups[name] : '') : (subs[+k - 1] != null ? subs[+k - 1] : m));
    });
    return { text, count };
  }
  function uniq(list, o) {
    o = Object.assign({ unique: true, sort: false, ignoreCase: true }, o);
    let out = list;
    if (o.unique) { const seen = new Set(); out = out.filter((x) => { const k = o.ignoreCase ? x.toLowerCase() : x; if (seen.has(k)) return false; seen.add(k); return true; }); }
    if (o.sort) out = out.slice().sort((a, b) => collator ? collator.compare(a, b) : a.localeCompare(b));
    return out;
  }
  const extractUrls = (s, o) => uniq((String(s).match(/\bhttps?:\/\/[^\s<>"'`]+/gi) || []).map((u) => u.replace(/[).,!?;:'"\]}>]+$/, '')), Object.assign({ ignoreCase: false }, o));
  const extractEmails = (s, o) => uniq((String(s).match(/(?<![\w.+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b/g) || []).map((e) => e.replace(/^\.+|\.+$/g, '')), o);
  function extractNumbers(s, o) {
    o = Object.assign({ decimals: true, negative: true, thousands: true, unique: false, sort: false }, o);
    const re = /(?<![\p{L}\p{N}_.])[-+−]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:[eE][-+]?\d+)?/gu;
    let list = (String(s).match(re) || []).map((x) => x.replace('−', '-'));
    if (!o.thousands) list = list.flatMap((x) => /,/.test(x) ? x.split(',').filter(Boolean) : [x]); else list = list.map((x) => x.replace(/,/g, ''));
    if (!o.negative) list = list.map((x) => x.replace(/^[-+]/, ''));
    if (!o.decimals) list = list.map((x) => x.replace(/\.\d+.*$/, ''));
    list = list.map((x) => x.replace(/^\+/, ''));
    if (o.unique) list = uniq(list, { ignoreCase: false });
    if (o.sort) list = list.slice().sort((a, b) => parseFloat(a) - parseFloat(b));
    return list;
  }
  function extractPhones(s, o) {
    o = Object.assign({ unique: true, digitsOnly: false }, o);
    const re = /(?<![\w/.-])(?:\+\d{1,3}[\s.-]?)?(?:\(\d{1,4}\)[\s.-]?)?\d{2,4}(?:[\s.-]\d{2,5}){1,4}(?:\s*(?:x|ext\.?)\s*\d{1,5})?(?![\w/-])|(?<![\w/.-])\+\d{8,15}(?!\w)/gi;
    const out = [];
    for (const m of String(s).matchAll(re)) {
      const raw = m[0].trim(), d = raw.replace(/(?:x|ext\.?)\s*\d+$/i, '').replace(/\D/g, '');
      if (d.length < 7 || d.length > 15) continue;
      if (/^\d{4}[-.]\d{2}[-.]\d{2}$/.test(raw) || /^\d{1,2}[-./]\d{1,2}[-./]\d{2,4}$/.test(raw)) continue; // dates
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(raw)) continue; // IP addresses
      out.push(o.digitsOnly ? (raw.startsWith('+') ? '+' : '') + d : raw);
    }
    return o.unique ? uniq(out, { ignoreCase: false }) : out;
  }

  /* ================= core: a small HTML reader ================= */
  const VOID = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: '\u00A0', copy: '©', reg: '®', trade: '™', hellip: '\u2026', mdash: '\u2014', ndash: '\u2013', lsquo: '\u2018', rsquo: '\u2019', ldquo: '\u201C', rdquo: '\u201D', laquo: '«', raquo: '»', bull: '\u2022', middot: '·', times: '×', divide: '÷', deg: '°', euro: '€', pound: '£', yen: '¥', cent: '¢', sect: '§', para: '¶', frac12: '½', frac14: '¼', frac34: '¾', eacute: 'é', egrave: 'è', agrave: 'à', aacute: 'á', ccedil: 'ç', uuml: 'ü', ouml: 'ö', auml: 'ä', szlig: 'ß', ntilde: 'ñ', shy: '\u00AD', zwj: '\u200D', zwnj: '\u200C', thinsp: '\u2009', ensp: '\u2002', emsp: '\u2003', larr: '←', rarr: '→', uarr: '↑', darr: '↓', check: '✓', hearts: '♥', plusmn: '±', micro: 'µ', iexcl: '¡', iquest: '¿' };
  const decode = (s) => String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);?/gi, (m, e) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n <= 0x10FFFF ? String.fromCodePoint(n) : m; }
    return Object.prototype.hasOwnProperty.call(ENT, e.toLowerCase()) && (m.endsWith(';') || /^(amp|lt|gt|quot|nbsp)$/i.test(e)) ? ENT[e] || ENT[e.toLowerCase()] : m;
  });
  function parseHtml(src) {
    const root = { tag: '#root', attrs: {}, kids: [] }, stack = [root];
    const top = () => stack[stack.length - 1];
    const AUTO = { p: /^(p|div|ul|ol|table|h[1-6]|pre|blockquote|section|article|header|footer|hr|form|dl|figure|nav|aside)$/, li: /^li$/, dt: /^(dt|dd)$/, dd: /^(dt|dd)$/, tr: /^tr$/, td: /^(td|th|tr)$/, th: /^(td|th|tr)$/, option: /^option$/ };
    const re = /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[[\s\S]*?\]\]>|<![^>]*>|<\?[^>]*>|<\/\s*([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/g;
    let last = 0, m;
    const text = (t) => { if (t) top().kids.push({ text: decode(t) }); };
    while ((m = re.exec(src))) {
      text(src.slice(last, m.index)); last = re.lastIndex;
      if (m[1]) { // closing tag
        const name = m[1].toLowerCase();
        for (let i = stack.length - 1; i > 0; i--) if (stack[i].tag === name) { stack.length = i; break; }
        continue;
      }
      if (!m[2]) continue; // comment, doctype
      const name = m[2].toLowerCase(), attrs = {};
      for (const a of (m[3] || '').matchAll(/([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) attrs[a[1].toLowerCase()] = decode(a[2] != null ? a[2] : a[3] != null ? a[3] : a[4] != null ? a[4] : '');
      const cur = top();
      if (AUTO[cur.tag] && AUTO[cur.tag].test(name)) stack.pop();
      if (name === 'li' || name === 'tr' || name === 'td' || name === 'th') { for (let i = stack.length - 1; i > 0; i--) { if (stack[i].tag === name) { stack.length = i; break; } if (/^(ul|ol|table|tbody|thead|tr)$/.test(stack[i].tag)) break; } }
      const node = { tag: name, attrs, kids: [] };
      top().kids.push(node);
      if (name === 'script' || name === 'style' || name === 'textarea' || name === 'title') { // raw text
        const end = src.toLowerCase().indexOf('</' + name, re.lastIndex);
        const body = src.slice(re.lastIndex, end < 0 ? src.length : end);
        node.kids.push({ text: name === 'textarea' || name === 'title' ? decode(body) : body });
        re.lastIndex = last = end < 0 ? src.length : src.indexOf('>', end) + 1;
        continue;
      }
      if (!VOID.has(name) && !m[4]) stack.push(node);
    }
    text(src.slice(last));
    return root;
  }
  const BLOCK = /^(address|article|aside|blockquote|dd|details|dialog|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|summary|table|ul|tr|caption|body|html)$/;
  const SKIP = /^(script|style|head|noscript|template|svg|iframe|object|button|select|title|meta|link)$/;
  const PARA = /^(p|h[1-6]|blockquote|pre|dl|table|hr|section|article|figure|header|footer|main|nav|aside|form|details)$/;
  function stripHtml(src, o) {
    o = Object.assign({ breaks: true, links: false }, o);
    let acc = '';
    const ensure = (n) => { if (!acc) return; const m = acc.match(/\n*[ \t]*$/)[0]; const have = (m.match(/\n/g) || []).length; if (have < n) acc = acc.replace(/[ \t]+$/, '') + '\n'.repeat(n - have); };
    const walk = (n, pre, depth) => {
      if (n.text != null) { let t = pre ? n.text : n.text.replace(/\s+/g, ' '); if (!pre && (!acc || /\n[ \t]*$/.test(acc))) t = t.replace(/^ +/, ''); acc += t; return; }
      if (SKIP.test(n.tag)) return;
      if (n.tag === 'br') { acc += '\n'; return; }
      const list = n.tag === 'ul' || n.tag === 'ol';
      const blk = o.breaks && BLOCK.test(n.tag), para = blk && (PARA.test(n.tag) || (list && !depth));
      if (blk) ensure(para ? 2 : 1);
      if (n.tag === 'li' && o.breaks) acc += '  '.repeat(Math.max(0, depth - 1)) + '\u2022 ';
      if ((n.tag === 'td' || n.tag === 'th') && o.breaks && !/\n$/.test(acc)) acc += '\t';
      for (const k of n.kids) walk(k, pre || n.tag === 'pre', depth + (list ? 1 : 0));
      if (n.tag === 'a' && o.links && n.attrs.href && /^https?:|^mailto:/i.test(n.attrs.href)) acc += ' (' + n.attrs.href + ')';
      if (n.tag === 'img' && n.attrs.alt) acc += n.attrs.alt;
      if (blk) ensure(para ? 2 : 1);
    };
    walk(parseHtml(String(src)), false, 0);
    let t = acc;
    if (o.breaks) t = t.replace(/[ \t]+\n/g, '\n').replace(/\n\t/g, '\n').replace(/\n{3,}/g, '\n\n');
    else t = t.replace(/\s+/g, ' ');
    return t.replace(/\u00A0/g, ' ').trim();
  }

  /* ================= core: Markdown ================= */
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const safeUrl = (u) => { u = String(u).trim().replace(/[\u0000-\u001F\s]/g, ''); return /^(https?:|mailto:|tel:|#|\/|\.{1,2}\/)/i.test(u) || !/^[^/?#]*:/.test(u) ? u : '#'; };
  function ghSlug(text, used) {
    let s = text.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\p{L}\p{N}\p{M} _-]/gu, '').trim().replace(/ /g, '-');
    if (used) { const base = s; let i = 0; while (used.has(s)) s = base + '-' + (++i); used.add(s); }
    return s;
  }
  const plainInline = (s) => String(s).replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]*)\]\[[^\]]*\]/g, '$1').replace(/`([^`]*)`/g, '$1').replace(/(\*\*|__|\*|_|~~)(?=\S)([\s\S]*?\S)\1/g, '$2').replace(/\\([\\`*_{}[\]()#+\-.!|~])/g, '$1').trim();

  function inline(src, ctx) {
    const tokens = [];
    const stash = (html) => '\u0000' + (tokens.push(html) - 1) + '\u0001';
    let s = String(src);
    s = s.replace(/\\\n/g, () => stash('<br>\n')).replace(/\\([\\`*_{}[\]()#+\-.!|~<>])/g, (m, c) => stash(esc(c)));
    s = s.replace(/(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g, (m, t, c) => stash('<code>' + esc(/^ .* $/.test(c) && c.trim() ? c.slice(1, -1) : c) + '</code>'));
    s = s.replace(/<(\/?)(kbd|sub|sup|ins|del|mark|b|i|em|strong|u|s|small|br)\s*\/?>/gi, (m, c, t) => stash('<' + c + t.toLowerCase() + '>'));
    s = s.replace(/\[\^([^\]\s]+)\](?!:)/g, (m, id) => stash('<sup class="tk-fnref"><a href="#fn-' + esc(ghSlug(id)) + '">' + esc(id) + '</a></sup>'));
    s = s.replace(/<(https?:\/\/[^\s<>]+|mailto:[^\s<>]+)>/gi, (m, u) => stash('<a href="' + esc(safeUrl(u)) + '" rel="noopener noreferrer" target="_blank">' + esc(u) + '</a>'));
    s = s.replace(/<([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})>/g, (m, e) => stash('<a href="mailto:' + esc(e) + '">' + esc(e) + '</a>'));
    const img = (alt, url, title) => {
      url = safeUrl(url);
      if (/^https?:/i.test(url) && !(ctx && ctx.images)) return stash('<span class="tk-img-off" title="' + esc(url) + '">🖼 ' + esc(alt || 'image') + '</span>');
      return stash('<img src="' + esc(url) + '" alt="' + esc(alt) + '"' + (title ? ' title="' + esc(title) + '"' : '') + ' loading="lazy">');
    };
    const link = (text, url, title) => stash('<a href="' + esc(safeUrl(url)) + '"' + (title ? ' title="' + esc(title) + '"' : '') + (/^https?:/i.test(url) ? ' rel="noopener noreferrer" target="_blank"' : '') + '>' + inline(text, ctx) + '</a>');
    const INL = /(!?)\[((?:[^\[\]]|\[[^\[\]]*\])*)\]\(\s*<?([^\s()<>]*(?:\([^\s()]*\)[^\s()<>]*)*)>?(?:\s+(?:"([^"]*)"|'([^']*)'|\(([^)]*)\)))?\s*\)/g;
    s = s.replace(INL, (m, bang, text, url, t1, t2, t3) => bang ? img(text, url, t1 || t2 || t3) : link(text, url, t1 || t2 || t3));
    if (ctx && ctx.refs) s = s.replace(/(!?)\[((?:[^\[\]]|\[[^\[\]]*\])+)\](?:\[([^\]]*)\])?/g, (m, bang, text, id) => {
      const r = ctx.refs[(id || text).toLowerCase().replace(/\s+/g, ' ').trim()];
      if (!r || (id == null && /^[ xX]$/.test(text))) return m;
      return bang ? img(text, r.url, r.title) : link(text, r.url, r.title);
    });
    s = s.replace(/(^|[\s(])((?:https?:\/\/|www\.)[^\s<]*[^\s<.,:;"')\]!?*_~])/gi, (m, pre, u) => pre + stash('<a href="' + esc(safeUrl(/^www\./i.test(u) ? 'https://' + u : u)) + '" rel="noopener noreferrer" target="_blank">' + esc(u) + '</a>'));
    s = esc(s);
    s = s.replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, (m, d, c) => d === '__' && /\w/.test(c[0]) === false ? m : '<strong>' + c + '</strong>')
      .replace(/(^|[^\w*])\*(?=[^\s*])([\s\S]*?[^\s*])\*(?!\*)/g, '$1<em>$2</em>')
      .replace(/(^|[^\p{L}\p{N}_])_(?=[^\s_])([\s\S]*?[^\s_])_(?![\p{L}\p{N}_])/gu, '$1<em>$2</em>')
      .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>')
      .replace(/==(?=\S)([^=]*?\S)==/g, '<mark>$1</mark>')
      .replace(/ {2,}\n/g, '<br>\n');
    for (let k = 0; k < 6 && /\u0000\d+\u0001/.test(s); k++) s = s.replace(/\u0000(\d+)\u0001/g, (m, i) => tokens[+i]);
    return s;
  }

  // Block parser -> list of blocks. Used by the renderer, the table of contents and the formatter.
  const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^`\s]*)[^`]*$/;
  const HR = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
  const ATX = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
  const LIST = /^( {0,3})([-*+]|\d{1,9}[.)])([ \t]+|$)(.*)$/;
  const TDELIM = /^ {0,3}\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
  const splitRow = (l) => { let t = l.trim(); if (t.startsWith('|')) t = t.slice(1); if (t.endsWith('|') && !t.endsWith('\\|')) t = t.slice(0, -1); const cells = []; let cur = '', code = false; for (let i = 0; i < t.length; i++) { const c = t[i]; if (c === '\\' && t[i + 1] === '|') { cur += '|'; i++; continue; } if (c === '`') code = !code; if (c === '|' && !code) { cells.push(cur.trim()); cur = ''; } else cur += c; } cells.push(cur.trim()); return cells; };
  function parseBlocks(src, refs) {
    const L = nl(src).split('\n'), out = [];
    let i = 0;
    const isBlank = (l) => !l || !l.trim();
    const startsBlock = (l) => FENCE.test(l) || HR.test(l) || ATX.test(l) || /^ {0,3}>/.test(l) || LIST.test(l) && (LIST.exec(l)[4].trim() !== '');
    while (i < L.length) {
      const l = L[i];
      if (isBlank(l)) { i++; continue; }
      let m;
      if ((m = FENCE.exec(l))) {
        const fence = m[1], body = []; i++;
        while (i < L.length && !new RegExp('^ {0,3}' + fence[0] + '{' + fence.length + ',}\\s*$').test(L[i])) body.push(L[i++]);
        i++; out.push({ t: 'code', lang: m[2] || '', text: body.join('\n'), fence: fence }); continue;
      }
      if (/^( {4}|\t)/.test(l)) { const body = []; while (i < L.length && (/^( {4}|\t)/.test(L[i]) || isBlank(L[i]))) body.push(L[i++].replace(/^( {4}|\t)/, '')); while (body.length && !body[body.length - 1].trim()) body.pop(); out.push({ t: 'code', lang: '', text: body.join('\n'), indented: true }); continue; }
      if ((m = ATX.exec(l))) { out.push({ t: 'h', level: m[1].length, text: (m[2] || '').trim() }); i++; continue; }
      if (HR.test(l)) { out.push({ t: 'hr' }); i++; continue; }
      if (/^ {0,3}>/.test(l)) { const body = []; while (i < L.length && !isBlank(L[i]) && (/^ {0,3}>/.test(L[i]) || !startsBlock(L[i]))) body.push(L[i++].replace(/^ {0,3}> ?/, '')); out.push({ t: 'quote', kids: parseBlocks(body.join('\n'), refs) }); continue; }
      if ((m = LIST.exec(l)) && m[4].trim() !== '' || (m && i + 1 < L.length && !isBlank(L[i + 1]))) {
        const ordered = /\d/.test(m[2]), items = [];
        const startNum = ordered ? parseInt(m[2], 10) : 1;
        let loose = false;
        while (i < L.length) {
          const mm = LIST.exec(L[i]);
          if (!mm || /\d/.test(mm[2]) !== ordered) break;
          const ind = mm[1].length + mm[2].length + Math.min(4, Math.max(1, mm[3].length || 1));
          const body = [mm[4]]; i++;
          let sawBlank = false;
          while (i < L.length) {
            const nx = L[i];
            if (isBlank(nx)) { sawBlank = true; body.push(''); i++; continue; }
            const lead = nx.match(/^ */)[0].length;
            if (lead >= ind || (/^\t/.test(nx))) { body.push(nx.replace(new RegExp('^ {0,' + ind + '}|^\\t'), '')); sawBlank = false; i++; continue; }
            if (!sawBlank && !startsBlock(nx) && !LIST.test(nx)) { body.push(nx.trim()); i++; continue; }
            break;
          }
          while (body.length && !body[body.length - 1].trim()) { body.pop(); if (i < L.length && LIST.test(L[i])) loose = true; }
          let task = null;
          const tm = /^\[( |x|X)\][ \t]+/.exec(body[0]);
          if (tm) { task = tm[1] !== ' '; body[0] = body[0].slice(tm[0].length); }
          const kids = parseBlocks(body.join('\n'), refs);
          if (kids.filter((k) => k.t === 'p').length > 1) loose = true;
          items.push({ kids, task });
          if (i < L.length && isBlank(L[i - 1] || 'x') && !LIST.test(L[i] || '')) break;
        }
        out.push({ t: 'list', ordered, start: startNum, items, loose }); continue;
      }
      if (/\|/.test(l) && i + 1 < L.length && TDELIM.test(L[i + 1]) && /\|/.test(L[i + 1] + l)) {
        const head = splitRow(l), align = splitRow(L[i + 1]).map((c) => /^:-+:$/.test(c) ? 'center' : /-+:$/.test(c) ? 'right' : /^:-/.test(c) ? 'left' : '');
        const rows = []; i += 2;
        while (i < L.length && !isBlank(L[i]) && /\|/.test(L[i])) rows.push(splitRow(L[i++]));
        out.push({ t: 'table', head, align, rows }); continue;
      }
      const rm = /^ {0,3}\[([^\]]+)\]:\s*<?(\S+?)>?(?:\s+(?:"([^"]*)"|'([^']*)'|\(([^)]*)\)))?\s*$/.exec(l);
      if (rm && rm[1][0] !== '^') { if (refs) refs[rm[1].toLowerCase().replace(/\s+/g, ' ').trim()] = { url: rm[2], title: rm[3] || rm[4] || rm[5] || '' }; out.push({ t: 'ref', id: rm[1], url: rm[2], title: rm[3] || rm[4] || rm[5] || '' }); i++; continue; }
      if (/^ {0,3}<(\/?[a-zA-Z][\w-]*|!--)/.test(l)) { const body = []; while (i < L.length && !isBlank(L[i])) body.push(L[i++]); out.push({ t: 'html', text: body.join('\n') }); continue; }
      const body = [l.trim()]; i++;
      while (i < L.length && !isBlank(L[i]) && !startsBlock(L[i]) && !(/\|/.test(L[i]) && i + 1 < L.length && TDELIM.test(L[i + 1]))) {
        if (/^ {0,3}(=+|-+)\s*$/.test(L[i])) { out.push({ t: 'h', level: L[i].trim()[0] === '=' ? 1 : 2, text: body.join(' '), setext: true }); body.length = 0; i++; break; }
        body.push(L[i++].replace(/^\s+/, ''));
      }
      if (body.length) out.push({ t: 'p', text: body.join('\n') });
    }
    return out;
  }
  const ALERT_NAMES = { NOTE: 'ℹ️ Note', TIP: '💡 Tip', IMPORTANT: '❗ Important', WARNING: '⚠️ Warning', CAUTION: '🛑 Caution' };
  // A small, safe part of HTML is kept (fold-outs, keyboard keys, pictures, line breaks, alignment); everything else is shown as text.
  const SAFE_TAGS = /^(details|summary|kbd|sub|sup|br|ins|del|mark|b|i|em|strong|u|s|small|p|div|span|img|a|hr|center|h[1-6]|ul|ol|li|code|pre|blockquote|table|thead|tbody|tr|th|td|picture|source)$/;
  function safeHtml(src, ctx) {
    const parts = String(src).replace(/<!--[\s\S]*?(-->|$)/g, '').split(/(<\/?[a-zA-Z][\w-]*(?:\s+[\w:-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*\s*\/?>)/);
    const out = parts.map((p, i) => {
      if (!(i % 2)) return esc(p);
      const m = /^<(\/?)([a-zA-Z][\w-]*)([\s\S]*?)\/?>$/.exec(p), tag = m[2].toLowerCase();
      if (!SAFE_TAGS.test(tag)) return esc(p);
      if (m[1]) return '</' + tag + '>';
      const attrs = {}; m[3].replace(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g, (x, k, a, b2, c) => { attrs[k.toLowerCase()] = decode(a != null ? a : b2 != null ? b2 : c != null ? c : ''); });
      let keep = '';
      if (tag === 'img' || tag === 'source') {
        const src2 = safeUrl(attrs.src || attrs.srcset || '');
        if (tag === 'source') return '';
        if (/^https?:/i.test(src2) && !(ctx && ctx.images)) return '<span class="tk-img-off" title="' + esc(src2) + '">🖼 ' + esc(attrs.alt || 'image') + '</span>';
        keep = ' src="' + esc(src2) + '" alt="' + esc(attrs.alt || '') + '" loading="lazy"';
        ['width', 'height'].forEach((k) => { if (/^\d+%?$/.test(attrs[k] || '')) keep += ' ' + k + '="' + attrs[k] + '"'; });
      }
      if (tag === 'a' && attrs.href) keep = ' href="' + esc(safeUrl(attrs.href)) + '"' + (/^https?:/i.test(attrs.href) ? ' rel="noopener noreferrer" target="_blank"' : '');
      if (tag === 'a' && attrs.name) keep += ' id="' + esc(attrs.name) + '"';
      if (attrs.id && tag !== 'a') keep += ' id="' + esc(attrs.id) + '"';
      if (/^(left|right|center)$/i.test(attrs.align || '')) keep += ' style="text-align:' + attrs.align.toLowerCase() + '"';
      if (tag === 'details' && 'open' in attrs) keep += ' open';
      return '<' + tag + keep + '>';
    }).join('');
    return /^\s*<\/?(details|summary|div|p|center|table|ul|ol|h[1-6]|picture|blockquote|pre|hr)\b/i.test(src) ? out : '<p>' + out.replace(/\n/g, '<br>') + '</p>';
  }
  function renderBlocks(blocks, ctx, tight) {
    return blocks.map((b) => {
      switch (b.t) {
        case 'h': { const id = ghSlug(plainInline(b.text), ctx.used); return '<h' + b.level + ' id="' + esc(id) + '">' + inline(b.text, ctx) + '</h' + b.level + '>'; }
        case 'p': { const fn = /^\[\^([^\]\s]+)\]:\s*/.exec(b.text); if (fn) return '<p class="tk-fn" id="fn-' + esc(ghSlug(fn[1])) + '"><sup>' + esc(fn[1]) + '</sup> ' + inline(b.text.slice(fn[0].length), ctx) + '</p>'; return tight ? inline(b.text, ctx) : '<p>' + inline(b.text, ctx) + '</p>'; }
        case 'hr': return '<hr>';
        case 'code': return '<pre><code' + (b.lang ? ' class="language-' + esc(b.lang) + '"' : '') + '>' + esc(b.text) + '</code></pre>';
        case 'quote': {
          const k0 = b.kids[0], am = k0 && k0.t === 'p' && /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?:\n|$)/i.exec(k0.text);
          if (am) {
            const kind = am[1].toUpperCase(), rest = k0.text.slice(am[0].length), kids = (rest.trim() ? [{ t: 'p', text: rest }] : []).concat(b.kids.slice(1));
            return '<div class="tk-alert tk-alert-' + kind.toLowerCase() + '"><p class="tk-alert-t">' + ALERT_NAMES[kind] + '</p>\n' + renderBlocks(kids, ctx) + '\n</div>';
          }
          return '<blockquote>\n' + renderBlocks(b.kids, ctx) + '\n</blockquote>';
        }
        case 'list': {
          const tag = b.ordered ? 'ol' : 'ul';
          return '<' + tag + (b.ordered && b.start !== 1 ? ' start="' + b.start + '"' : '') + (b.items.some((x) => x.task != null) ? ' class="tk-tasks"' : '') + '>\n' + b.items.map((it) => (it.task != null ? '<li class="tk-task">' : '<li>') + (it.task != null ? '<input type="checkbox" disabled' + (it.task ? ' checked' : '') + '> ' : '') + renderBlocks(it.kids, ctx, !b.loose) + '</li>').join('\n') + '\n</' + tag + '>';
        }
        case 'table': return '<table>\n<thead><tr>' + b.head.map((c, i) => '<th' + (b.align[i] ? ' style="text-align:' + b.align[i] + '"' : '') + '>' + inline(c, ctx) + '</th>').join('') + '</tr></thead>\n<tbody>\n' + b.rows.map((r) => '<tr>' + b.head.map((x, i) => '<td' + (b.align[i] ? ' style="text-align:' + b.align[i] + '"' : '') + '>' + inline(r[i] || '', ctx) + '</td>').join('') + '</tr>').join('\n') + '\n</tbody>\n</table>';
        case 'html': return safeHtml(b.text, ctx);
        default: return '';
      }
    }).filter(Boolean).join('\n');
  }
  function mdToHtml(src, o) {
    const refs = {}, blocks = parseBlocks(src, refs);
    return renderBlocks(blocks, Object.assign({ refs, used: new Set() }, o), false);
  }
  function headings(src) {
    const out = [], walk = (bs) => { for (const b of bs) { if (b.t === 'h') out.push({ level: b.level, text: plainInline(b.text) }); if (b.t === 'quote') walk(b.kids); } };
    walk(parseBlocks(src, {}));
    return out;
  }
  function mdToc(src, o) {
    o = Object.assign({ min: 1, max: 3, bullet: '-', links: true, skipFirst: false }, o);
    let hs = headings(src);
    const used = new Set();
    hs = hs.map((x) => Object.assign(x, { slug: ghSlug(x.text, used) }));
    if (o.skipFirst && hs.length && hs[0].level === 1) hs = hs.slice(1);
    hs = hs.filter((x) => x.level >= o.min && x.level <= o.max);
    if (!hs.length) return '';
    const base = Math.min(...hs.map((x) => x.level));
    return hs.map((x) => '  '.repeat(x.level - base) + (o.bullet === '1.' ? '1. ' : o.bullet + ' ') + (o.links ? '[' + x.text.replace(/([\[\]])/g, '\\$1') + '](#' + x.slug + ')' : x.text)).join('\n');
  }
  function mdLinks(src) {
    const out = [], refs = {};
    const s = nl(src).replace(/^ {0,3}(`{3,}|~{3,})[\s\S]*?^ {0,3}\1\s*$/gm, '').replace(/`[^`\n]*`/g, '');
    for (const m of s.matchAll(/^ {0,3}\[([^\]]+)\]:\s*<?(\S+?)>?(?:\s+["'(](.*)["')])?\s*$/gm)) { refs[m[1].toLowerCase()] = m[2]; out.push({ kind: 'Reference', text: m[1], url: m[2] }); }
    for (const m of s.matchAll(/(!?)\[((?:[^\[\]]|\[[^\[\]]*\])*)\]\(\s*<?([^\s()<>]*(?:\([^\s()]*\)[^\s()<>]*)*)>?(?:\s+["'(][^)]*["')])?\s*\)/g)) out.push({ kind: m[1] ? 'Image' : 'Link', text: plainInline(m[2]), url: m[3] });
    for (const m of s.matchAll(/(!?)\[((?:[^\[\]]|\[[^\[\]]*\])+)\]\[([^\]]*)\]/g)) { const id = (m[3] || m[2]).toLowerCase(); out.push({ kind: (m[1] ? 'Image' : 'Link') + ' (ref)', text: plainInline(m[2]), url: refs[id] || '(missing: ' + (m[3] || m[2]) + ')' }); }
    for (const m of s.matchAll(/<(https?:\/\/[^\s<>]+)>/g)) out.push({ kind: 'Autolink', text: m[1], url: m[1] });
    const linked = s.replace(/\[[^\]]*\]\([^)]*\)|^ {0,3}\[[^\]]+\]:.*$|<https?:[^>]+>/gm, '');
    for (const m of linked.matchAll(/(?:^|[\s(])(https?:\/\/[^\s<]*[^\s<.,:;"')\]!?*_~])/g)) out.push({ kind: 'Bare URL', text: '', url: m[1] });
    return out;
  }
  function mdFormat(src, o) {
    o = Object.assign({ bullet: '-', setext: true, renumber: true, fence: '```', wrapBlank: true }, o);
    const L = nl(src).split('\n'), out = [];
    let inFence = null, olN = [];
    for (let i = 0; i < L.length; i++) {
      let l = L[i];
      const fm = FENCE.exec(l);
      if (inFence) { if (new RegExp('^ {0,3}' + inFence[0] + '{' + inFence.length + ',}\\s*$').test(l)) { out.push(l.replace(/^(\s*)(`{3,}|~{3,})/, '$1' + (o.fence === '~~~' ? '~~~' : '```'))); inFence = null; } else out.push(l); continue; }
      if (fm) { inFence = fm[1]; if (o.wrapBlank && out.length && out[out.length - 1].trim()) out.push(''); out.push(l.replace(/^(\s*)(`{3,}|~{3,})/, '$1' + (o.fence === '~~~' ? '~~~' : '```'))); continue; }
      l = l.replace(/[ \t]+$/, (m) => m.length >= 2 && L[i + 1] && L[i + 1].trim() && !ATX.test(l) && !FENCE.test(L[i + 1]) && !ATX.test(L[i + 1]) && !LIST.test(L[i + 1]) && !HR.test(L[i + 1]) ? '  ' : '');
      let m;
      if ((m = /^ {0,3}(#{1,6})([^#\s].*)$/.exec(l)) && !/^#+\w+$/.test(l.trim()) === false) { /* #hashtag-like line, leave */ }
      if ((m = /^ {0,3}(#{1,6})[ \t]*(.*?)[ \t]*#*[ \t]*$/.exec(l)) && (m[2] || l.trim() === m[1]) && /^ {0,3}#{1,6}([ \t]|$)/.test(l)) l = m[1] + (m[2] ? ' ' + m[2].trim() : '');
      else if ((m = /^ {0,3}(#{1,6})([^#\s][^#]*)$/.exec(l)) && /^[A-Z0-9]/.test(m[2]) && m[2].includes(' ')) l = m[1] + ' ' + m[2].trim(); // "#Heading text" -> "# Heading text"
      if (o.setext && i + 1 < L.length && l.trim() && /^ {0,3}(=+|-+)\s*$/.test(L[i + 1]) && !LIST.test(l) && !HR.test(l) && (!out.length || !out[out.length - 1].trim() || true)) {
        if (L[i + 1].trim()[0] === '=' || /^-{2,}\s*$/.test(L[i + 1].trim())) { l = (L[i + 1].trim()[0] === '=' ? '# ' : '## ') + l.trim(); i++; }
      }
      if (HR.test(l)) l = '---';
      const lm = LIST.exec(l);
      if (lm && lm[4].trim() !== '') {
        const depth = lm[1].length;
        if (/\d/.test(lm[2])) { if (o.renumber) { olN[depth] = (olN[depth] || 0) + 1; l = lm[1] + olN[depth] + lm[2].slice(-1) + ' ' + lm[4]; } }
        else l = lm[1] + o.bullet + ' ' + lm[4];
      } else if (!l.trim()) { /* keep numbering through loose lists */ } else if (!/^\s/.test(l)) olN = [];
      const isH = /^#{1,6}( |$)/.test(l);
      if (isH && o.wrapBlank && out.length && out[out.length - 1].trim()) out.push('');
      out.push(l);
      if (isH && o.wrapBlank && i + 1 < L.length && L[i + 1].trim()) out.push('');
    }
    let t = out.join('\n');
    for (let k = 0; k < 2; k++) t = t.replace(/(^|\n)([ \t]*[-*+] .*|[ \t]*\d+[.)] .*)\n(?=[ \t]*(?:[-*+]|\d+[.)]) )/g, '$1$2\n'); // no-op guard
    t = t.replace(/\n{3,}/g, (m, off) => '\n\n');
    return t.replace(/^\n+/, '').replace(/\s*$/, '\n');
  }

  /* ================= core: HTML -> Markdown ================= */
  function htmlToMd(src, o) {
    o = Object.assign({ bullet: '-', fence: '```', headings: 'atx' }, o);
    const escText = (t) => t.replace(/([\\`*_[\]])/g, '\\$1');
    function inl(n, pre) {
      if (n.text != null) return pre ? n.text : escText(n.text.replace(/\s+/g, ' '));
      if (SKIP.test(n.tag)) return '';
      const inner = () => n.kids.map((k) => inl(k, pre)).join('');
      switch (n.tag) {
        case 'br': return '\u0002';
        case 'strong': case 'b': { const c = inner(); return c.trim() ? '**' + c.trim() + '**' + (/\s$/.test(c) ? ' ' : '') : c; }
        case 'em': case 'i': case 'cite': { const c = inner(); return c.trim() ? '*' + c.trim() + '*' + (/\s$/.test(c) ? ' ' : '') : c; }
        case 'del': case 's': case 'strike': { const c = inner(); return c.trim() ? '~~' + c.trim() + '~~' : c; }
        case 'mark': return '==' + inner() + '==';
        case 'code': { const c = textOf(n); const tick = c.includes('`') ? '``' : '`'; return tick + (c.startsWith('`') ? ' ' : '') + c + (c.endsWith('`') ? ' ' : '') + tick; }
        case 'a': { const c = inner().trim(), href = n.attrs.href || ''; if (!href || href.startsWith('javascript:')) return c; if (c === href || 'mailto:' + c === href) return '<' + href + '>'; return '[' + (c || href) + '](' + href.replace(/ /g, '%20').replace(/\)/g, '%29') + (n.attrs.title ? ' "' + n.attrs.title.replace(/"/g, '\\"') + '"' : '') + ')'; }
        case 'img': return n.attrs.src ? '![' + escText(n.attrs.alt || '') + '](' + n.attrs.src.replace(/ /g, '%20') + (n.attrs.title ? ' "' + n.attrs.title + '"' : '') + ')' : '';
        case 'sub': case 'sup': case 'span': case 'small': case 'u': case 'abbr': case 'label': case 'font': case 'q': default: return inner();
      }
    }
    const textOf = (n) => n.text != null ? n.text : n.kids.map(textOf).join('');
    const isInline = (n) => n.text != null || !(BLOCK.test(n.tag) || /^(table|thead|tbody|tfoot|tr|td|th|pre|ul|ol|li|dl|dd|dt|hr|img)$/.test(n.tag) && n.tag !== 'img') || n.tag === 'img';
    function blocks(n, depth) {
      const out = [];
      let run = [];
      const flush = () => { const t = run.map((k) => inl(k, false)).join('').replace(/[ \t]*\n[ \t]*/g, '\n').replace(/^[ \t]+|[ \t]+$/g, ''); if (t.trim()) out.push(t.replace(/^\s+|\s+$/g, '')); run = []; };
      for (const k of n.kids) {
        if (k.text != null || (k.tag && isInline(k) && !SKIP.test(k.tag))) { run.push(k); continue; }
        flush();
        if (SKIP.test(k.tag)) continue;
        const t = block(k, depth);
        if (t != null && t !== '') out.push(t);
      }
      flush();
      return out;
    }
    function list(n, depth) {
      const ordered = n.tag === 'ol'; let num = parseInt(n.attrs.start, 10) || 1;
      const items = n.kids.filter((k) => k.tag === 'li');
      return items.map((li) => {
        const marker = ordered ? (num++) + '. ' : o.bullet + ' ';
        const parts = blocks(li, depth + 1);
        const box = li.kids.find((k) => k.tag === 'input' && /checkbox/i.test(k.attrs.type || ''));
        const body = parts.map((p, k) => (k ? (/^([-*+]|\d+\.) /.test(p) ? '\n' : '\n\n') : '') + p).join('').split('\n').map((l, k) => k && l ? ' '.repeat(marker.length) + l : l).join('\n');
        return marker + (box ? (box.attrs.checked != null ? '[x] ' : '[ ] ') : '') + body;
      }).join('\n');
    }
    function block(n, depth) {
      switch (n.tag) {
        case 'h1': case 'h2': case 'h3': case 'h4': case 'h5': case 'h6': { const t = n.kids.map((k) => inl(k, false)).join('').replace(/\s+/g, ' ').trim(); const lv = +n.tag[1]; if (!t) return ''; return o.headings === 'setext' && lv <= 2 ? t + '\n' + (lv === 1 ? '=' : '-').repeat(Math.max(3, t.length)) : '#'.repeat(lv) + ' ' + t; }
        case 'p': case 'figcaption': case 'summary': case 'dt': { const t = n.kids.map((k) => inl(k, false)).join('').replace(/[ \t]*\n[ \t]*/g, '\n').trim(); return t; }
        case 'hr': return '---';
        case 'pre': { const code = n.kids.find((k) => k.tag === 'code'); const cls = ((code || n).attrs.class || '') + ' ' + (n.attrs.class || ''); const lang = (cls.match(/(?:language|lang)-([\w+#.-]+)/) || [])[1] || ''; return o.fence + lang + '\n' + textOf(n).replace(/\n$/, '') + '\n' + o.fence; }
        case 'blockquote': return blocks(n, depth).join('\n\n').split('\n').map((l) => l ? '> ' + l : '>').join('\n');
        case 'ul': case 'ol': return list(n, depth);
        case 'table': {
          const rows = [];
          const walkRows = (x) => { for (const k of x.kids || []) { if (k.tag === 'tr') rows.push(k.kids.filter((c) => c.tag === 'td' || c.tag === 'th').map((c) => c.kids.map((z) => inl(z, false)).join('').replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|'))); else if (k.tag) walkRows(k); } };
          walkRows(n);
          if (!rows.length) return '';
          const w = Math.max(...rows.map((r) => r.length));
          const row = (r) => '| ' + Array.from({ length: w }, (_, i) => r[i] || '').join(' | ') + ' |';
          return [row(rows[0]), '| ' + Array(w).fill('---').join(' | ') + ' |', ...rows.slice(1).map(row)].join('\n');
        }
        case 'dd': return ': ' + blocks(n, depth).join(' ');
        case 'li': return list({ tag: 'ul', attrs: {}, kids: [n] }, depth);
        default: return blocks(n, depth).join('\n\n');
      }
    }
    const root = parseHtml(String(src));
    return blocks(root, 0).join('\n\n').replace(/[ \t]*\u0002[ \t]*/g, '  \n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  /* ================= core: diff ================= */
  // Myers' O(ND) diff. Returns [{t:'=',a,b}|{t:'-',a}|{t:'+',b}] (a, b are indexes into the inputs).
  function myers(A, B, eq, maxD) {
    eq = eq || ((x, y) => x === y); maxD = maxD || 6000;
    let s = 0, ea = A.length, eb = B.length;
    while (s < ea && s < eb && eq(A[s], B[s])) s++;
    while (ea > s && eb > s && eq(A[ea - 1], B[eb - 1])) { ea--; eb--; }
    const head = [], tail = [];
    for (let i = 0; i < s; i++) head.push({ t: '=', a: i, b: i });
    for (let i = ea, j = eb; i < A.length; i++, j++) tail.push({ t: '=', a: i, b: j });
    const a = A.slice(s, ea), b = B.slice(s, eb), N = a.length, M = b.length, MAX = N + M;
    let mid = null;
    if (!N || !M) mid = [...a.map((x, i) => ({ t: '-', a: s + i })), ...b.map((x, j) => ({ t: '+', b: s + j }))];
    else {
      const off = MAX + 1, v = new Int32Array(2 * MAX + 3), trace = [];
      v[off + 1] = 0;
      let done = false;
      for (let d = 0; d <= Math.min(MAX, maxD) && !done; d++) {
        trace.push(v.slice(off - d - 1, off + d + 2));
        for (let k = -d; k <= d; k += 2) {
          let x = (k === -d || (k !== d && v[off + k - 1] < v[off + k + 1])) ? v[off + k + 1] : v[off + k - 1] + 1;
          let y = x - k;
          while (x < N && y < M && eq(a[x], b[y])) { x++; y++; }
          v[off + k] = x;
          if (x >= N && y >= M) { done = true; break; }
        }
      }
      if (!done) mid = [...a.map((x, i) => ({ t: '-', a: s + i })), ...b.map((x, j) => ({ t: '+', b: s + j }))];
      else {
        const ops = []; let x = N, y = M;
        for (let d = trace.length - 1; d >= 0; d--) {
          const tv = trace[d], get = (k) => tv[k + d + 1];
          const k = x - y;
          const pk = (k === -d || (k !== d && get(k - 1) < get(k + 1))) ? k + 1 : k - 1;
          const px = d === 0 ? 0 : get(pk), py = px - pk;
          while (x > px && y > py) { ops.push({ t: '=', a: s + x - 1, b: s + y - 1 }); x--; y--; }
          if (d > 0) { if (x === px) ops.push({ t: '+', b: s + y - 1 }); else ops.push({ t: '-', a: s + x - 1 }); }
          x = px; y = py;
        }
        mid = ops.reverse();
      }
    }
    return head.concat(mid, tail);
  }
  const TOK = /\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu;
  function wordDiff(x, y) {
    const a = x.match(TOK) || [], b = y.match(TOK) || [];
    const ops = myers(a, b, null, 2000);
    const left = [], right = [];
    for (const op of ops) {
      if (op.t === '=') { left.push(esc(a[op.a])); right.push(esc(b[op.b])); }
      else if (op.t === '-') left.push('<del>' + esc(a[op.a]) + '</del>');
      else right.push('<ins>' + esc(b[op.b]) + '</ins>');
    }
    return { left: left.join('').replace(/<\/del><del>/g, ''), right: right.join('').replace(/<\/ins><ins>/g, '') };
  }
  function diffLines(x, y, o) {
    o = Object.assign({ ignoreCase: false, ignoreSpace: false, ignoreBlank: false }, o);
    const A = nl(x).split('\n'), B = nl(y).split('\n');
    const norm = (l) => { if (o.ignoreSpace) l = l.replace(/\s+/g, ' ').trim(); if (o.ignoreCase) l = l.toLowerCase(); return l; };
    const nA = A.map(norm), nB = B.map(norm);
    let ops = myers(nA, nB);
    if (o.ignoreBlank) ops = ops.filter((op) => !(op.t === '-' && !A[op.a].trim()) && !(op.t === '+' && !B[op.b].trim()));
    // Pair runs of removed and added lines as edits, so word changes can be shown.
    const rows = [];
    for (let i = 0; i < ops.length;) {
      if (ops[i].t === '=') { rows.push({ t: '=', a: ops[i].a, b: ops[i].b, l: A[ops[i].a], r: B[ops[i].b] }); i++; continue; }
      const del = [], add = [];
      while (i < ops.length && ops[i].t !== '=') { (ops[i].t === '-' ? del : add).push(ops[i]); i++; }
      const n = Math.min(del.length, add.length);
      for (let k = 0; k < n; k++) rows.push({ t: '~', a: del[k].a, b: add[k].b, l: A[del[k].a], r: B[add[k].b] });
      for (let k = n; k < del.length; k++) rows.push({ t: '-', a: del[k].a, l: A[del[k].a] });
      for (let k = n; k < add.length; k++) rows.push({ t: '+', b: add[k].b, r: B[add[k].b] });
    }
    const count = { added: rows.filter((r) => r.t === '+').length, removed: rows.filter((r) => r.t === '-').length, changed: rows.filter((r) => r.t === '~').length, same: rows.filter((r) => r.t === '=').length };
    return { rows, count, A, B };
  }
  function unifiedPatch(x, y, o) {
    o = Object.assign({ context: 3, nameA: 'original', nameB: 'changed' }, o);
    const A = nl(x).split('\n'), B = nl(y).split('\n'), ops = myers(A, B);
    const out = ['--- ' + o.nameA, '+++ ' + o.nameB];
    let i = 0;
    while (i < ops.length) {
      while (i < ops.length && ops[i].t === '=') i++;
      if (i >= ops.length) break;
      let start = Math.max(0, i - o.context), end = i;
      for (;;) { while (end < ops.length && ops[end].t !== '=') end++; let run = 0; while (end + run < ops.length && ops[end + run].t === '=') run++; if (end + run < ops.length && run <= o.context * 2) { end += run; continue; } end = Math.min(ops.length, end + o.context); break; }
      const hunk = ops.slice(start, end);
      const firstA = hunk.find((h) => h.a != null), firstB = hunk.find((h) => h.b != null);
      const na = hunk.filter((h) => h.t !== '+').length, nb = hunk.filter((h) => h.t !== '-').length;
      const sa = firstA ? firstA.a + 1 : 0, sb = firstB ? firstB.b + 1 : 0;
      out.push('@@ -' + (na ? sa : Math.max(0, sa - 1)) + ',' + na + ' +' + (nb ? sb : Math.max(0, sb - 1)) + ',' + nb + ' @@');
      for (const h of hunk) out.push(h.t === '=' ? ' ' + A[h.a] : h.t === '-' ? '-' + A[h.a] : '+' + B[h.b]);
      i = end;
    }
    return out.length > 2 ? out.join('\n') + '\n' : '';
  }

  /* ================= core: Unicode ================= */
  const BLOCKS = '0 7F Basic Latin|80 FF Latin-1 Supplement|100 17F Latin Extended-A|180 24F Latin Extended-B|250 2AF IPA Extensions|2B0 2FF Spacing Modifier Letters|300 36F Combining Diacritical Marks|370 3FF Greek and Coptic|400 4FF Cyrillic|500 52F Cyrillic Supplement|530 58F Armenian|590 5FF Hebrew|600 6FF Arabic|900 97F Devanagari|980 9FF Bengali|A00 A7F Gurmukhi|A80 AFF Gujarati|B80 BFF Tamil|C00 C7F Telugu|C80 CFF Kannada|D00 D7F Malayalam|E00 E7F Thai|10A0 10FF Georgian|1100 11FF Hangul Jamo|1D00 1D7F Phonetic Extensions|1E00 1EFF Latin Extended Additional|1F00 1FFF Greek Extended|2000 206F General Punctuation|2070 209F Superscripts and Subscripts|20A0 20CF Currency Symbols|20D0 20FF Combining Marks for Symbols|2100 214F Letterlike Symbols|2150 218F Number Forms|2190 21FF Arrows|2200 22FF Mathematical Operators|2300 23FF Miscellaneous Technical|2400 243F Control Pictures|2460 24FF Enclosed Alphanumerics|2500 257F Box Drawing|2580 259F Block Elements|25A0 25FF Geometric Shapes|2600 26FF Miscellaneous Symbols|2700 27BF Dingbats|2800 28FF Braille Patterns|2C60 2C7F Latin Extended-C|2E00 2E7F Supplemental Punctuation|3000 303F CJK Symbols and Punctuation|3040 309F Hiragana|30A0 30FF Katakana|3100 312F Bopomofo|3130 318F Hangul Compatibility Jamo|3400 4DBF CJK Unified Ideographs Extension A|4E00 9FFF CJK Unified Ideographs|A640 A69F Cyrillic Extended-B|A720 A7FF Latin Extended-D|AC00 D7AF Hangul Syllables|D800 DFFF Surrogates|E000 F8FF Private Use Area|F900 FAFF CJK Compatibility Ideographs|FB00 FB4F Alphabetic Presentation Forms|FE00 FE0F Variation Selectors|FE30 FE4F CJK Compatibility Forms|FE70 FEFF Arabic Presentation Forms-B|FF00 FFEF Halfwidth and Fullwidth Forms|FFF0 FFFF Specials|1D400 1D7FF Mathematical Alphanumeric Symbols|1F000 1F02F Mahjong Tiles|1F100 1F1FF Enclosed Alphanumeric Supplement|1F300 1F5FF Miscellaneous Symbols and Pictographs|1F600 1F64F Emoticons|1F680 1F6FF Transport and Map Symbols|1F900 1F9FF Supplemental Symbols and Pictographs|1FA70 1FAFF Symbols and Pictographs Extended-A|20000 2A6DF CJK Unified Ideographs Extension B|E0000 E007F Tags|E0100 E01EF Variation Selectors Supplement|F0000 FFFFF Supplementary Private Use Area-A'.split('|').map((x) => { const [a, b, ...n] = x.split(' '); return [parseInt(a, 16), parseInt(b, 16), n.join(' ')]; });
  const blockOf = (cp) => { for (const [a, b, n] of BLOCKS) if (cp >= a && cp <= b) return n; return 'Other'; };
  const CATS = [['Lu', 'Uppercase letter'], ['Ll', 'Lowercase letter'], ['Lt', 'Titlecase letter'], ['Lm', 'Modifier letter'], ['Lo', 'Other letter'], ['Mn', 'Combining mark'], ['Mc', 'Spacing mark'], ['Me', 'Enclosing mark'], ['Nd', 'Digit'], ['Nl', 'Letter number'], ['No', 'Other number'], ['Pc', 'Connector punctuation'], ['Pd', 'Dash'], ['Ps', 'Open bracket'], ['Pe', 'Close bracket'], ['Pi', 'Opening quote'], ['Pf', 'Closing quote'], ['Po', 'Punctuation'], ['Sm', 'Math symbol'], ['Sc', 'Currency symbol'], ['Sk', 'Modifier symbol'], ['So', 'Symbol'], ['Zs', 'Space'], ['Zl', 'Line separator'], ['Zp', 'Paragraph separator'], ['Cc', 'Control'], ['Cf', 'Format (invisible)'], ['Co', 'Private use'], ['Cn', 'Unassigned']].map(([c, n]) => [c, n, new RegExp('^\\p{' + c + '}$', 'u')]);
  const catOf = (ch) => { for (const [c, n, re] of CATS) if (re.test(ch)) return { code: c, name: n }; return { code: 'Cs', name: 'Surrogate' }; };
  const NAMES = { 0x9: 'CHARACTER TABULATION (tab)', 0xA: 'LINE FEED', 0xD: 'CARRIAGE RETURN', 0x20: 'SPACE', 0xA0: 'NO-BREAK SPACE', 0xAD: 'SOFT HYPHEN', 0x200B: 'ZERO WIDTH SPACE', 0x200C: 'ZERO WIDTH NON-JOINER', 0x200D: 'ZERO WIDTH JOINER', 0x200E: 'LEFT-TO-RIGHT MARK', 0x200F: 'RIGHT-TO-LEFT MARK', 0x2009: 'THIN SPACE', 0x202F: 'NARROW NO-BREAK SPACE', 0x2028: 'LINE SEPARATOR', 0x2029: 'PARAGRAPH SEPARATOR', 0x202A: 'LEFT-TO-RIGHT EMBEDDING', 0x202B: 'RIGHT-TO-LEFT EMBEDDING', 0x202C: 'POP DIRECTIONAL FORMATTING', 0x202D: 'LEFT-TO-RIGHT OVERRIDE', 0x202E: 'RIGHT-TO-LEFT OVERRIDE', 0x2060: 'WORD JOINER', 0x2066: 'LEFT-TO-RIGHT ISOLATE', 0x2067: 'RIGHT-TO-LEFT ISOLATE', 0x2069: 'POP DIRECTIONAL ISOLATE', 0xFEFF: 'ZERO WIDTH NO-BREAK SPACE (byte order mark)', 0x3000: 'IDEOGRAPHIC SPACE', 0xFE0F: 'VARIATION SELECTOR-16 (emoji style)', 0xFE0E: 'VARIATION SELECTOR-15 (text style)', 0x2013: 'EN DASH', 0x2014: 'EM DASH', 0x2018: 'LEFT SINGLE QUOTATION MARK', 0x2019: 'RIGHT SINGLE QUOTATION MARK', 0x201C: 'LEFT DOUBLE QUOTATION MARK', 0x201D: 'RIGHT DOUBLE QUOTATION MARK', 0x2026: 'HORIZONTAL ELLIPSIS', 0x2022: 'BULLET', 0x2212: 'MINUS SIGN', 0x20AC: 'EURO SIGN' };
  function charName(cp) {
    if (NAMES[cp]) return NAMES[cp];
    if (cp >= 0x41 && cp <= 0x5A) return 'LATIN CAPITAL LETTER ' + String.fromCharCode(cp);
    if (cp >= 0x61 && cp <= 0x7A) return 'LATIN SMALL LETTER ' + String.fromCharCode(cp - 32);
    if (cp >= 0x30 && cp <= 0x39) return 'DIGIT ' + 'ZERO ONE TWO THREE FOUR FIVE SIX SEVEN EIGHT NINE'.split(' ')[cp - 0x30];
    return '';
  }
  function utf8(cp) { const b = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(String.fromCodePoint(cp)) : []; return Array.from(b, (x) => x.toString(16).toUpperCase().padStart(2, '0')).join(' '); }
  const hex = (n, w) => n.toString(16).toUpperCase().padStart(w || 4, '0');
  function inspect(s, limit) {
    limit = limit || 3000;
    const cps = Array.from(String(s));
    const rows = cps.slice(0, limit).map((ch) => {
      const cp = ch.codePointAt(0), c = catOf(ch);
      return { ch, cp, code: 'U+' + hex(cp), name: charName(cp), block: blockOf(cp), cat: c.name, catCode: c.code, utf8: utf8(cp), utf16: ch.length === 2 ? hex(ch.charCodeAt(0)) + ' ' + hex(ch.charCodeAt(1)) : hex(cp), html: '&#x' + hex(cp, 1) + ';', js: cp > 0xFFFF ? '\\u{' + hex(cp, 1) + '}' : '\\u' + hex(cp), invisible: /^\p{Cf}|\p{Zs}|\p{Cc}|\p{Zl}|\p{Zp}$/u.test(ch) || cp === 0x3164 || cp === 0x115F || cp === 0x1160 };
    });
    const bytes = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(String(s)).length : 0;
    return { rows, more: Math.max(0, cps.length - limit), codePoints: cps.length, graphemes: graphemes(String(s)).length, utf16: String(s).length, bytes, nonAscii: cps.filter((c) => c.codePointAt(0) > 127).length, invisible: rows.filter((r) => r.invisible && r.cp !== 0x20 && r.cp !== 0xA).length };
  }
  function visualize(s, o) {
    o = Object.assign({ spaces: true }, o);
    const t = String(s == null ? '' : s);
    const c = { spaces: 0, tabs: 0, nbsp: 0, other: 0, invisible: 0, lf: 0, crlf: 0, cr: 0, trailing: 0 };
    const parts = [];
    const lineList = t.split(/(\r\n|\r|\n)/);
    for (let i = 0; i < lineList.length; i += 2) {
      const line = lineList[i], end = lineList[i + 1];
      const trail = (line.match(/[ \t\u00A0\u2000-\u200A\u202F\u3000]+$/) || [''])[0];
      if (trail && line.trim()) c.trailing++;
      const body = line.slice(0, line.length - trail.length);
      const mark = (str, inTrail) => Array.from(str, (ch) => {
        const cp = ch.codePointAt(0), cls = inTrail ? ' tk-trail' : '';
        if (ch === ' ') { c.spaces++; return o.spaces ? '<span class="tk-ws' + cls + '">·</span>' : (inTrail ? '<span class="tk-ws tk-trail"> </span>' : ' '); }
        if (ch === '\t') { c.tabs++; return '<span class="tk-ws tk-tab' + cls + '" title="Tab">→\t</span>'; }
        if (cp === 0xA0 || cp === 0x202F) { c.nbsp++; return '<span class="tk-ws tk-odd' + cls + '" title="' + (NAMES[cp]) + '">⍽</span>'; }
        if (/\p{Zs}/u.test(ch)) { c.other++; return '<span class="tk-ws tk-odd' + cls + '" title="' + esc(charName(cp) || 'U+' + hex(cp)) + '">␣</span>'; }
        if (/\p{Cf}/u.test(ch) || cp === 0x3164) { c.invisible++; return '<span class="tk-ws tk-bad" title="' + esc(charName(cp) || 'U+' + hex(cp)) + '">⟨' + hex(cp) + '⟩</span>'; }
        if (/\p{Cc}/u.test(ch)) { c.invisible++; return '<span class="tk-ws tk-bad" title="Control character">⟨' + hex(cp) + '⟩</span>'; }
        return esc(ch);
      }).join('');
      parts.push(mark(body, false) + mark(trail, true));
      if (end) { if (end === '\r\n') c.crlf++; else if (end === '\r') c.cr++; else c.lf++; parts.push('<span class="tk-ws tk-eol">' + (end === '\r\n' ? '␍␊' : end === '\r' ? '␍' : '↵') + '</span>\n'); }
    }
    return { html: parts.join(''), counts: c };
  }

  PW.textKit = Object.assign(PW.textKit || {}, {
    graphemes, words, sentences, paragraphs, syllables, stats, fmtTime, fleschLabel, wordFreq, doubledWords, phrases, STOP,
    splitIdent, titleCase, sentenceCase, CASES, CASE_NAMES, slugify,
    dedupeLines, sortLines, reverseLines, shuffleLines, removeEmpty, trimLines, extraSpaces, lineNumbers, cleanText,
    curlyQuotes, straightQuotes, fancyToPlain, findReplace, makeRegex, extractUrls, extractEmails, extractNumbers, extractPhones,
    parseHtml, stripHtml, decode, esc, mdToHtml, parseBlocks, headings, mdToc, mdLinks, mdFormat, ghSlug, htmlToMd,
    myers, wordDiff, diffLines, unifiedPatch, inspect, visualize, blockOf, charName,
  });
})(window.PW = window.PW || {});

/* ================= screens ================= */
(function (PW) {
  'use strict';
  const K = PW.textKit;
  const h = (...x) => PW.h(...x);
  const store = {
    get(k, d) { try { const v = localStorage.getItem('pw:txt:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('pw:txt:' + k, JSON.stringify(v)); } catch (e) { /* full or private mode */ } },
  };
  function css() {
    if (document.getElementById('tk-css')) return;
    document.head.appendChild(h('style', { id: 'tk-css' }, `
    .tk-in { width: 100%; min-height: 170px; font-size: 16px; resize: vertical; line-height: 1.45; }
    .tk-in.mono, .tk-out.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-variant-ligatures: none; font-size: 14px; }
    .tk-lab { display: block; font-size: 12.5px; color: var(--muted); margin: 10px 0 4px; }
    .tk-lab:first-child { margin-top: 0; }
    .tk-out { white-space: pre-wrap; word-break: break-word; background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; margin: 10px 0 0; font-size: 15px; line-height: 1.45; min-height: 44px; max-height: 60vh; overflow: auto; }
    .tk-meta { color: var(--muted); font-size: 12.5px; margin: 8px 0 0; }
    .tk-err { color: #b3261e; font-size: 13.5px; margin: 8px 0 0; }
    .tk-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .tk-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; margin-top: 12px; }
    .tk-tile { border: 1px solid var(--line); border-radius: 12px; padding: 8px 10px; background: #fff; }
    .tk-tile span { display: block; font-size: 12px; color: var(--muted); }
    .tk-tile b { font-size: 20px; font-variant-numeric: tabular-nums; }
    .tk-h { font-size: 14px; margin: 16px 0 4px; }
    .tk-tbl-wrap { overflow: auto; max-height: 60vh; margin-top: 8px; border: 1px solid var(--line); border-radius: 12px; background: #fff; }
    .tk-tbl { border-collapse: collapse; width: 100%; font-size: 13.5px; }
    .tk-tbl th, .tk-tbl td { text-align: left; padding: 6px 10px; border-bottom: 1px solid var(--line); vertical-align: top; }
    .tk-tbl th { position: sticky; top: 0; background: #fafaf7; font-weight: 600; font-size: 12.5px; }
    .tk-tbl td.n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .tk-tbl td.c { font-family: ui-monospace, Menlo, Consolas, monospace; white-space: nowrap; }
    .tk-tbl td.w { word-break: break-all; }
    .tk-two { display: grid; gap: 10px; }
    .tk-split { display: grid; gap: 12px; }
    @media (min-width: 900px) { .tk-two { grid-template-columns: 1fr 1fr; } .tk-split { grid-template-columns: 1fr 1fr; align-items: start; } .tk-split .tk-in { min-height: 60vh; } .tk-split .tk-md { margin-top: 0; max-height: 70vh; } }
    .tk-opts label { display: flex; gap: 8px; align-items: center; margin: 6px 0; }
    .tk-opts select, .tk-opts input[type=text], .tk-opts input[type=number] { font-size: 16px; width: 100%; }
    .tk-field { margin: 8px 0; }
    .tk-md { background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 4px 16px; margin-top: 10px; overflow: auto; line-height: 1.55; font-size: 15.5px; word-wrap: break-word; }
    .tk-md h1, .tk-md h2 { border-bottom: 1px solid var(--line); padding-bottom: .2em; }
    .tk-md h1 { font-size: 1.7em; } .tk-md h2 { font-size: 1.35em; } .tk-md h3 { font-size: 1.15em; }
    .tk-md code { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: .9em; background: #f3f2ee; padding: .1em .3em; border-radius: 4px; }
    .tk-md pre { background: #f3f2ee; padding: 10px 12px; border-radius: 8px; overflow: auto; }
    .tk-md pre code { background: none; padding: 0; }
    .tk-md blockquote { margin: 0; padding: 0 1em; border-left: 3px solid var(--line); color: var(--muted); }
    .tk-md table { border-collapse: collapse; display: block; overflow: auto; }
    .tk-md th, .tk-md td { border: 1px solid var(--line); padding: 5px 10px; }
    .tk-md img { max-width: 100%; }
    .tk-md li.tk-task { list-style: none; margin-left: -1.2em; }
    .tk-md mark { background: #fff1a8; }
    .tk-md kbd { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: .85em; border: 1px solid var(--line); border-bottom-width: 2px; border-radius: 4px; padding: 0 .35em; background: #fafaf7; }
    .tk-md details { border: 1px solid var(--line); border-radius: 8px; padding: 4px 10px; margin: .6em 0; } .tk-md summary { cursor: pointer; font-weight: 600; }
    .tk-alert { border-left: 4px solid #1a73e8; padding: 2px 12px; margin: .8em 0; border-radius: 0 8px 8px 0; background: #f3f8ff; }
    .tk-alert > p.tk-alert-t { font-weight: 600; margin: .4em 0; }
    .tk-alert-tip { border-color: #1e8e3e; background: #f2faf4; } .tk-alert-important { border-color: #8430ce; background: #f8f2fd; }
    .tk-alert-warning { border-color: #e37400; background: #fff8ef; } .tk-alert-caution { border-color: #c5221f; background: #fdf2f1; }
    .tk-fn { font-size: .9em; color: var(--muted); } .tk-fnref a { text-decoration: none; }
    .tk-img-off { display: inline-block; border: 1px dashed var(--line); border-radius: 6px; padding: 2px 8px; font-size: .9em; color: var(--muted); }
    .tk-diff { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 13px; font-variant-ligatures: none; }
    .tk-diff td { padding: 2px 6px; border-bottom: none; white-space: pre-wrap; word-break: break-word; }
    .tk-diff td.ln { color: var(--muted); text-align: right; user-select: none; width: 1%; white-space: nowrap; }
    .tk-diff td.sg { width: 1%; user-select: none; }
    .tk-diff tr.add td { background: #e6f4ea; } .tk-diff tr.del td { background: #fdecea; } .tk-diff tr.chg td { background: #fff8e1; }
    .tk-diff ins { background: #b7e1c1; text-decoration: none; border-radius: 2px; } .tk-diff del { background: #f5b7b1; text-decoration: line-through; border-radius: 2px; }
    .tk-diff tr.gap td { color: var(--muted); text-align: center; background: #fafaf7; }
    .tk-ws { color: #9aa0a6; } .tk-ws.tk-tab { color: #1a73e8; } .tk-ws.tk-odd { color: #e37400; background: #fff3e0; border-radius: 3px; }
    .tk-ws.tk-bad { color: #fff; background: #c5221f; border-radius: 3px; font-size: 11px; padding: 0 2px; } .tk-ws.tk-trail { background: #fdecea; } .tk-ws.tk-eol { color: #9aa0a6; }
    .tk-hl mark { background: #fff1a8; border-radius: 2px; }
    `));
  }
  const btn = (icon, label, fn, primary) => { const b = h('button', { type: 'button', class: 'btn' + (primary ? ' btn-primary' : '') }, PW.icon(icon, 16), label); b.addEventListener('click', fn); return b; };
  const save = (text, name, type) => PW.download(new Blob([text], { type: (type || 'text/plain') + ';charset=utf-8' }), name);
  const copyB = (get, label) => btn('copy', label || 'Copy', () => { const t = get(); if (t) PW.copyText(t); else PW.toast('Nothing to copy yet', 'error'); }, true);
  function textOut(out, text, o) {
    o = o || {};
    out.appendChild(h('div', { class: 'tk-out' + (o.mono ? ' mono' : '') }, text || h('span', { class: 'tk-meta' }, o.empty || 'Nothing yet.')));
    const acts = h('div', { class: 'tk-actions' }, copyB(() => text, o.copyLabel));
    if (o.file !== false) acts.appendChild(btn('download', 'Download', () => save(text, o.file || 'text.txt', o.type)));
    out.appendChild(acts);
  }
  const meta = (out, s) => out.appendChild(h('p', { class: 'tk-meta' }, s));
  const tiles = (out, list) => out.appendChild(h('div', { class: 'tk-tiles' }, ...list.map(([l, v]) => h('div', { class: 'tk-tile' }, h('span', null, l), h('b', null, String(v))))));
  function table(out, head, rows, cls) {
    out.appendChild(h('div', { class: 'tk-tbl-wrap' }, h('table', { class: 'tk-tbl' }, h('thead', null, h('tr', null, ...head.map((x) => h('th', null, x)))),
      h('tbody', null, ...rows.map((r) => h('tr', null, ...r.map((c, i) => h('td', { class: (cls && cls[i]) || '' }, c))))))));
  }
  const n = (x, d) => Number(x).toLocaleString(undefined, { maximumFractionDigits: d == null ? 0 : d });
  const plural = (k, one, many) => n(k) + ' ' + (k === 1 ? one : many || one + 's');
  const csvCell = (s) => /[",\n]/.test(s) ? '"' + String(s).replace(/"/g, '""') + '"' : String(s);
  const SEP = [['\n', 'One per line'], [', ', 'Commas'], [' ', 'Spaces']];
  const html = (s) => { const d = h('div'); d.innerHTML = s; return d; };
  function highlight(text, words) {
    if (!words.size) return K.esc(text);
    return K.esc(text).replace(/[\p{L}\p{N}][\p{L}\p{N}'\u2019_-]*/gu, (w) => words.has(w.toLowerCase().replace(/\u2019/g, '\'')) ? '<mark>' + w + '</mark>' : w);
  }

  const SAMPLE = 'Our  new studio opens on Saturday.\u00A0Come by between 10 and 4!\n\n\n\nWe\'ll have coffee, snacks and live music.   The first 50 visitors get a free print.\nquestions? email hello@example.com or call (416) 555-0199.\n\nSee the map at https://example.com/map?ref=newsletter';
  const LINES = 'banana\nApple\ncherry\nbanana\n\napple\nDate 10\nDate 2\ncherry';
  const MD = '# Weekend plan\n\nA short **Markdown** note with *emphasis*, `code` and a [link](https://example.com).\n\n## Saturday\n\n- Market at 9\n- Lunch with Sam\n  - bring the book\n- [x] Book the car\n- [ ] Buy flowers\n\n## Sunday\n\n1. Long walk\n2. Call home\n\n> Rest is part of the plan.\n\n| Task | Time |\n|------|-----:|\n| Walk | 2 h |\n| Read | 1 h |\n\n```js\nconsole.log("hello");\n```\n';
  const ESSAY = 'Writing well is mostly rewriting. The first draft gets the ideas out. The second draft makes them clear.\n\nShort sentences help. Long sentences, when they pile up clause after clause and idea after idea, make readers work harder than they need to, and many of them will simply stop reading before the end.\n\nRead your draft out loud. If you run out of breath, the sentence is too long. If you stumble, a word is wrong. Writing well is a habit, and the habit is rewriting.';

  function mount(root, id) {
    const spec = TOOLS[id];
    css();
    const opts = Object.assign({}, spec.defaults || {}, store.get(id + ':o', {}));
    let input, input2, out, timer = 0;
    const api = {};
    const render = () => {
      clearTimeout(timer);
      store.set(id, input.value.length < 300000 ? input.value : ''); if (input2) store.set(id + ':2', input2.value.length < 300000 ? input2.value : '');
      store.set(id + ':o', opts);
      PW.clear(out);
      try { spec.render(input.value, opts, out, input2 ? input2.value : '', api); } catch (e) { out.appendChild(h('p', { class: 'tk-err' }, 'Something went wrong: ' + e.message)); }
    };
    const soon = () => { clearTimeout(timer); const len = input.value.length + (input2 ? input2.value.length : 0); timer = setTimeout(render, len > 200000 ? 600 : len > 30000 ? 200 : 0); };
    api.render = render; api.opts = opts;
    const area = (key, label, sample) => {
      const ta = h('textarea', { class: 'input tk-in' + (spec.mono ? ' mono' : ''), id: 'tk-' + key, placeholder: spec.placeholder || 'Paste or type your text here', spellcheck: spec.mono ? 'false' : 'true', autocapitalize: spec.mono ? 'off' : 'sentences' });
      ta.value = store.get(key, sample);
      ta.addEventListener('input', soon);
      return ta;
    };
    const control = (c) => {
      if (c.type === 'check') { const el = h('input', { type: 'checkbox' }); el.checked = !!opts[c.key]; el.addEventListener('change', () => { opts[c.key] = el.checked; render(); }); return h('label', null, el, c.label); }
      if (c.type === 'select') {
        const el = h('select', { class: 'input', 'aria-label': c.label }, ...c.options.map(([v, l], i) => h('option', { value: String(i) }, l)));
        el.value = String(Math.max(0, c.options.findIndex(([v]) => v === opts[c.key])));
        el.addEventListener('change', () => { opts[c.key] = c.options[+el.value][0]; render(); });
        return h('div', { class: 'tk-field' }, h('span', { class: 'tk-lab' }, c.label), el);
      }
      const el = h('input', { type: c.type === 'number' ? 'number' : 'text', class: 'input', 'aria-label': c.label, placeholder: c.placeholder || '', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off' });
      el.value = opts[c.key] == null ? '' : opts[c.key];
      el.addEventListener('input', () => { opts[c.key] = c.type === 'number' ? Number(el.value) : el.value; soon(); });
      return h('div', { class: 'tk-field' }, h('span', { class: 'tk-lab' }, c.label), el);
    };
    PW.shell(root, { start: true, stage: false, mode: 'file', onReady(s) {
      input = area(id, spec.inputLabel, spec.sample != null ? spec.sample : SAMPLE);
      if (spec.second) input2 = area(id + ':2', spec.second, spec.sample2 || '');
      out = h('div', { class: 'tk-result', 'aria-live': 'polite' });
      const picker = h('input', { type: 'file', accept: spec.accept || '.txt,.md,.markdown,.html,.htm,.csv,.log,.json,.xml,.srt,text/*', hidden: true });
      let target = null;
      picker.addEventListener('change', async () => {
        const f = picker.files && picker.files[0]; picker.value = '';
        if (!f) return;
        if (f.size > 20 * 1048576) { PW.toast('That file is over 20 MB. Open a smaller text file.', 'error'); return; }
        try { target.value = await f.text(); render(); } catch (e) { PW.toast('Could not read ' + f.name, 'error'); }
      });
      const tools = (ta) => h('div', { class: 'tk-actions' },
        btn('file-plus', spec.openLabel || (/markdown/.test(id) ? 'Open a Markdown file' : /html/.test(id) ? 'Open a text or HTML file' : /sql|xml|yaml|json/.test(id) ? 'Open ' + ({ sql: 'a SQL', xml: 'an XML', yaml: 'a YAML', json: 'a JSON' })[id.match(/sql|xml|yaml|json/)[0]] + ' or text file' : 'Open a text file'), () => { target = ta; picker.click(); }),
        btn('clipboard-paste', 'Paste', async () => { try { ta.value = await navigator.clipboard.readText(); render(); } catch (e) { PW.toast('Paste with a long press, or Ctrl+V.', 'error'); ta.focus(); } }),
        btn('x', 'Clear', () => { ta.value = ''; render(); ta.focus(); }));
      const main = (spec.mainControls || []).map(control);
      const left = h('div', null, h('label', { class: 'tk-lab', for: 'tk-' + id }, spec.inputLabel || 'Your text'), input, tools(input));
      let body;
      if (input2) body = h('div', { class: 'tk-two' }, left, h('div', null, h('label', { class: 'tk-lab', for: 'tk-' + id + ':2' }, spec.second), input2, tools(input2)));
      else body = left;
      const card = h('div', { class: 'out-card' }, picker);
      if (spec.split) card.appendChild(h('div', { class: 'tk-split' }, body, h('div', null, ...main, out)));
      else card.append(body, ...main, out);
      s.main.appendChild(card);
      const panel = h('div', { class: 'tk-opts' }, ...(spec.controls || []).map(control));
      if (spec.note) panel.appendChild(h('p', { class: 'tk-meta' }, spec.note));
      s.panelBody.appendChild(panel);
      render();
    } });
    return { set(t, t2) { input.value = t; if (input2 && t2 != null) input2.value = t2; render(); }, text: () => out.textContent, out: () => out };
  }

  /* ---------- tool definitions ---------- */
  const caseTool = (key, extra) => Object.assign({
    sample: key === 'title' ? 'the lord of the rings: the return of the king' : key === 'sentence' ? 'THIS SENTENCE WAS TYPED WITH CAPS LOCK ON. sorry about that! i will fix it.' : /^(lower|upper)$/.test(key) ? 'Hello World, this is Mixed Case Text.' : 'user profile id\nmax retry count\nXMLHttpRequest url\nfirst-name',
    defaults: /^(title|sentence)$/.test(key) ? { keepCaps: true } : /^(lower|upper)$/.test(key) ? {} : { whole: false },
    controls: /^(title|sentence)$/.test(key) ? [{ type: 'check', key: 'keepCaps', label: key === 'title' ? 'Keep words like iPhone and NASA as typed' : 'Keep words in capitals (NASA, PDF)' }] : /^(lower|upper)$/.test(key) ? [] : [{ type: 'check', key: 'whole', label: 'Treat all the text as one name' }],
    note: /^(lower|upper|title|sentence)$/.test(key) ? null : 'Each line becomes its own name. Spaces, dashes, underscores and changes from lower to upper case all split words.',
    render(t, o, out) { textOut(out, K.CASES[key](t, o), { mono: !/^(lower|upper|title|sentence)$/.test(key) }); },
  }, extra || {});
  const extractTool = (fn, unit, sample, controls, defaults, note) => ({
    sample, defaults: Object.assign({ sep: '\n', unique: true, sort: false }, defaults || {}),
    controls: [{ type: 'select', key: 'sep', label: 'List as', options: SEP }, { type: 'check', key: 'unique', label: 'Remove repeats' }, { type: 'check', key: 'sort', label: 'Sort them' }].concat(controls || []), note,
    render(t, o, out) { const list = fn(t, o); textOut(out, list.join(o.sep), { empty: 'No ' + unit + 's found.', file: unit.replace(/ /g, '-') + 's.txt' }); meta(out, plural(list.length, unit)); },
  });
  const counterTiles = (r, o) => [['Words', n(r.words)], ['Characters', n(r.chars)], ['No spaces', n(r.charsNoSpaces)], ['Sentences', n(r.sentences)], ['Paragraphs', n(r.paragraphs)], ['Lines', n(r.lines)], ['Reading time', K.fmtTime(r.readSec)], ['Speaking time', K.fmtTime(r.speakSec)]];
  const WPM = [[238, 'Average adult (238 words a minute)'], [200, 'Careful reading (200)'], [300, 'Fast reader (300)'], [150, 'Slow or technical (150)']];
  const SPM = [[150, 'Average talk (150 words a minute)'], [130, 'Slow and clear (130)'], [180, 'Fast talk (180)']];
  function diffView(out, a, b, o, nameA, nameB) {
    const r = K.diffLines(a, b, o);
    tiles(out, [['Added', n(r.count.added)], ['Removed', n(r.count.removed)], ['Changed', n(r.count.changed)], ['Same', n(r.count.same)]]);
    if (!r.count.added && !r.count.removed && !r.count.changed) { meta(out, 'The two texts are the same' + (o.ignoreCase || o.ignoreSpace || o.ignoreBlank ? ', with the options you chose.' : '.')); return r; }
    const rows = [];
    const show = r.rows.map((x, i) => o.view !== 'changes' || x.t !== '=' || r.rows.slice(Math.max(0, i - 2), i + 3).some((y) => y.t !== '='));
    let gap = false;
    r.rows.forEach((x, i) => {
      if (!show[i]) { if (!gap) rows.push(h('tr', { class: 'gap' }, h('td', { colspan: 4 }, '⋯'))); gap = true; return; }
      gap = false;
      if (x.t === '=') rows.push(h('tr', null, h('td', { class: 'ln' }, String(x.a + 1)), h('td', { class: 'ln' }, String(x.b + 1)), h('td', { class: 'sg' }, ' '), h('td', null, x.l)));
      else if (x.t === '-') rows.push(h('tr', { class: 'del' }, h('td', { class: 'ln' }, String(x.a + 1)), h('td', { class: 'ln' }), h('td', { class: 'sg' }, '−'), h('td', null, x.l)));
      else if (x.t === '+') rows.push(h('tr', { class: 'add' }, h('td', { class: 'ln' }), h('td', { class: 'ln' }, String(x.b + 1)), h('td', { class: 'sg' }, '+'), h('td', null, x.r)));
      else { const w = K.wordDiff(x.l, x.r); const l = h('td'); l.innerHTML = w.left; const rr = h('td'); rr.innerHTML = w.right; rows.push(h('tr', { class: 'del' }, h('td', { class: 'ln' }, String(x.a + 1)), h('td', { class: 'ln' }), h('td', { class: 'sg' }, '−'), l), h('tr', { class: 'add' }, h('td', { class: 'ln' }), h('td', { class: 'ln' }, String(x.b + 1)), h('td', { class: 'sg' }, '+'), rr)); }
    });
    out.appendChild(h('div', { class: 'tk-tbl-wrap' }, h('table', { class: 'tk-tbl tk-diff' }, h('tbody', null, ...rows))));
    out.appendChild(h('div', { class: 'tk-actions' },
      btn('download', 'Download patch', () => save(K.unifiedPatch(a, b, { nameA: nameA, nameB: nameB }), 'changes.diff')),
      copyB(() => K.unifiedPatch(a, b, { nameA: nameA, nameB: nameB }), 'Copy as patch')));
    return r;
  }
  const DIFF_CONTROLS = [{ type: 'select', key: 'view', label: 'Show', options: [['all', 'Whole text'], ['changes', 'Only changes, with 2 lines around them']] }, { type: 'check', key: 'ignoreSpace', label: 'Ignore spacing' }, { type: 'check', key: 'ignoreCase', label: 'Ignore capitals' }, { type: 'check', key: 'ignoreBlank', label: 'Ignore blank lines' }];
  const IMG_NOTE = 'Pictures from the web show as a placeholder unless you turn them on, so nothing is fetched without your say.';
  const mdPreview = (t, o) => { const d = html(K.mdToHtml(t, { images: o.images })); d.className = 'tk-md'; return d; };
  const fullHtml = (body, title) => '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>' + K.esc(title || 'Document') + '</title>\n<style>body{font:16px/1.6 system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem;color:#222}pre{background:#f4f4f4;padding:1em;overflow:auto}code{font-family:ui-monospace,Menlo,Consolas,monospace}blockquote{margin:0;padding:0 1em;border-left:3px solid #ddd;color:#555}table{border-collapse:collapse}th,td{border:1px solid #ddd;padding:.4em .8em}img{max-width:100%}</style>\n</head>\n<body>\n' + body + '\n</body>\n</html>\n';
  const firstHeading = (t) => { const hs = K.headings(t); return hs.length ? hs[0].text : 'Document'; };

  const TOOLS = {
    'markdown-editor': {
      sample: MD, mono: true, split: true, inputLabel: 'Markdown', defaults: { images: false },
      controls: [{ type: 'check', key: 'images', label: 'Show pictures from the web' }], note: 'Supports headings, lists, task lists, tables, quotes, code blocks, links and pictures. HTML you type is shown as text. ' + IMG_NOTE,
      render(t, o, out) {
        out.appendChild(h('div', { class: 'tk-actions', style: 'margin-top:0' },
          btn('download', 'Save .md', () => save(t, K.slugify(firstHeading(t)) + '.md' || 'note.md', 'text/markdown')),
          btn('download', 'Save .html', () => save(fullHtml(K.mdToHtml(t), firstHeading(t)), (K.slugify(firstHeading(t)) || 'note') + '.html', 'text/html')),
          copyB(() => K.mdToHtml(t), 'Copy HTML')));
        out.appendChild(mdPreview(t, o));
        const st = K.stats(t); meta(out, plural(st.words, 'word') + ' · ' + K.fmtTime(st.readSec) + ' to read');
      },
    },
    'markdown-preview': {
      sample: MD, mono: true, inputLabel: 'Markdown', defaults: { images: false },
      controls: [{ type: 'check', key: 'images', label: 'Show pictures from the web' }], note: IMG_NOTE,
      render(t, o, out) { out.appendChild(mdPreview(t, o)); out.appendChild(h('div', { class: 'tk-actions' }, copyB(() => K.mdToHtml(t), 'Copy HTML'), btn('download', 'Save page', () => save(fullHtml(K.mdToHtml(t), firstHeading(t)), 'preview.html', 'text/html')))); },
    },
    'markdown-to-html': {
      sample: MD, mono: true, inputLabel: 'Markdown', defaults: { full: false, preview: true },
      controls: [{ type: 'check', key: 'full', label: 'Make a whole web page (with styles)' }, { type: 'check', key: 'preview', label: 'Show a preview' }],
      note: 'Headings get id anchors so links like #saturday work. Only safe HTML is kept (fold-outs, keyboard keys, pictures, line breaks); scripts, styles and anything else are shown as text, so the result is safe to paste.',
      render(t, o, out) { const body = K.mdToHtml(t, { images: true }); const r = o.full ? fullHtml(body, firstHeading(t)) : body; textOut(out, r, { mono: true, file: o.full ? 'page.html' : 'snippet.html', type: 'text/html' }); if (o.preview) out.appendChild(mdPreview(t, { images: false })); },
    },
    'html-to-markdown': {
      sample: '<h1>Shopping list</h1>\n<p>Things to get <strong>before Friday</strong>, from <a href="https://example.com/market">the market</a>.</p>\n<ul>\n  <li>Apples</li>\n  <li>Bread\n    <ul><li>sourdough if they have it</li></ul>\n  </li>\n</ul>\n<blockquote><p>Don\'t forget the bags.</p></blockquote>\n<table><tr><th>Item</th><th>Price</th></tr><tr><td>Milk</td><td>$3</td></tr></table>',
      mono: true, inputLabel: 'HTML', defaults: { bullet: '-', headings: 'atx' },
      controls: [{ type: 'select', key: 'bullet', label: 'List bullet', options: [['-', '- dash'], ['*', '* star'], ['+', '+ plus']] }, { type: 'select', key: 'headings', label: 'Headings', options: [['atx', '# Hash style'], ['setext', 'Underlined (for levels 1 and 2)']] }],
      note: 'Scripts, styles and forms are dropped. Nothing in the HTML is run or loaded.',
      render(t, o, out) { textOut(out, K.htmlToMd(t, o), { mono: true, file: 'converted.md', type: 'text/markdown' }); },
    },
    'markdown-toc': {
      sample: MD, mono: true, inputLabel: 'Markdown', defaults: { min: 2, max: 3, bullet: '-', links: true, skipFirst: false },
      controls: [{ type: 'select', key: 'min', label: 'From heading level', options: [[1, 'Level 1 (#)'], [2, 'Level 2 (##)'], [3, 'Level 3 (###)']] }, { type: 'select', key: 'max', label: 'Down to level', options: [[2, 'Level 2'], [3, 'Level 3'], [4, 'Level 4'], [6, 'All levels']] }, { type: 'select', key: 'bullet', label: 'List style', options: [['-', 'Bullets'], ['1.', 'Numbers']] }, { type: 'check', key: 'links', label: 'Link each heading' }, { type: 'check', key: 'skipFirst', label: 'Leave out the first title' }],
      note: 'Links use the same anchors as GitHub, so they work in a README.',
      render(t, o, out) { const r = K.mdToc(t, o); textOut(out, r, { mono: true, empty: 'No headings found at these levels.', file: 'contents.md' }); },
    },
    'markdown-link-extractor': {
      sample: MD + '\nMore at <https://example.org/docs> and [the guide][guide].\n\n[guide]: https://example.org/guide "Guide"\n', mono: true, inputLabel: 'Markdown', defaults: { unique: true },
      controls: [{ type: 'check', key: 'unique', label: 'Hide repeated addresses' }], note: 'Finds inline links, pictures, reference links and their definitions, <autolinks> and bare web addresses. Code blocks are skipped.',
      render(t, o, out) {
        let l = K.mdLinks(t); if (o.unique) { const seen = new Set(); l = l.filter((x) => !seen.has(x.kind[0] + x.url) && seen.add(x.kind[0] + x.url)); }
        if (!l.length) { meta(out, 'No links found.'); return; }
        meta(out, plural(l.length, 'link'));
        table(out, ['Kind', 'Text', 'Address'], l.map((x) => [x.kind, x.text, x.url]), ['', '', 'w']);
        out.appendChild(h('div', { class: 'tk-actions' }, copyB(() => K.uniq ? '' : [...new Set(l.map((x) => x.url))].join('\n'), 'Copy addresses'), btn('download', 'Download CSV', () => save('kind,text,url\n' + l.map((x) => [x.kind, x.text, x.url].map(csvCell).join(',')).join('\n') + '\n', 'links.csv', 'text/csv'))));
      },
    },
    'markdown-formatter': {
      sample: 'Weekend plan\n============\n#Saturday\n* Market at 9   \n+ Lunch with Sam\n\n\n\n1. Long walk\n1. Call home\n1. Read\n***\n~~~\ncode stays as it is   \n~~~', mono: true, inputLabel: 'Markdown', defaults: { bullet: '-', renumber: true, setext: true, fence: '```', wrapBlank: true },
      controls: [{ type: 'select', key: 'bullet', label: 'List bullet', options: [['-', '- dash'], ['*', '* star']] }, { type: 'check', key: 'renumber', label: 'Number lists 1, 2, 3' }, { type: 'check', key: 'setext', label: 'Underlined titles become # titles' }, { type: 'select', key: 'fence', label: 'Code fences', options: [['```', '``` backticks'], ['~~~', '~~~ tildes']] }, { type: 'check', key: 'wrapBlank', label: 'Blank line around headings' }],
      note: 'Also adds the space after #, trims spaces at line ends (two spaces kept as a line break), turns *** into --- and keeps one blank line at most. Code blocks are left alone.',
      render(t, o, out) { textOut(out, K.mdFormat(t, o), { mono: true, file: 'formatted.md', type: 'text/markdown' }); },
    },
    'markdown-diff': {
      second: 'Changed Markdown', inputLabel: 'Original Markdown', mono: true,
      sample: '# Release notes\n\n## Added\n\n- Dark mode\n- Export to PDF\n\n## Fixed\n\n- Crash when opening large files\n',
      sample2: '# Release notes\n\n## Added\n\n- Dark mode for all pages\n- Export to PDF and Word\n- Keyboard shortcuts\n\n## Fixed\n\n- Crash when opening large files\n- Slow search\n\n## Removed\n\n- Old sync option\n',
      defaults: { view: 'all', ignoreSpace: true, preview: false }, controls: DIFF_CONTROLS.concat([{ type: 'check', key: 'preview', label: 'Show the changed version rendered' }]),
      render(a, o, out, b) {
        const ha = K.headings(a).map((x) => '#'.repeat(x.level) + ' ' + x.text), hb = K.headings(b).map((x) => '#'.repeat(x.level) + ' ' + x.text);
        const added = hb.filter((x) => !ha.includes(x)), gone = ha.filter((x) => !hb.includes(x));
        const sa = K.stats(a), sb = K.stats(b);
        meta(out, 'Words: ' + n(sa.words) + ' → ' + n(sb.words) + (added.length ? ' · New sections: ' + added.map((x) => x.replace(/^#+ /, '')).join(', ') : '') + (gone.length ? ' · Removed sections: ' + gone.map((x) => x.replace(/^#+ /, '')).join(', ') : ''));
        diffView(out, a, b, o, 'original.md', 'changed.md');
        if (o.preview) { out.appendChild(h('h3', { class: 'tk-h' }, 'Changed version')); out.appendChild(mdPreview(b, {})); }
      },
    },
    'text-diff': {
      second: 'Changed text', inputLabel: 'Original text',
      sample: 'Dear team,\n\nThe meeting is on Tuesday at 10.\nPlease bring your notes.\nLunch will be provided.\n\nThanks,\nSam',
      sample2: 'Dear team,\n\nThe meeting moved to Wednesday at 11.\nPlease bring your notes and laptop.\n\nThanks,\nSam',
      defaults: { view: 'all' }, controls: DIFF_CONTROLS, note: 'Removed lines are red, added lines green. Inside a changed line, the exact words that changed are marked.',
      render(a, o, out, b) { diffView(out, a, b, o, 'original.txt', 'changed.txt'); },
    },
    'text-cleaner': {
      defaults: { invisible: true, nbsp: true, controls: true, spaces: true, trim: true, blank: 'one', quotes: false, dashes: false, tabs: false, bullets: false },
      controls: [{ type: 'check', key: 'invisible', label: 'Remove invisible characters' }, { type: 'check', key: 'nbsp', label: 'Odd spaces become normal spaces' }, { type: 'check', key: 'spaces', label: 'Collapse repeated spaces' }, { type: 'check', key: 'trim', label: 'Trim spaces at line ends' }, { type: 'select', key: 'blank', label: 'Blank lines', options: [['one', 'Keep one at most'], ['none', 'Remove all'], ['keep', 'Leave as they are']] }, { type: 'check', key: 'quotes', label: 'Curly quotes become straight' }, { type: 'check', key: 'dashes', label: 'Long dashes become hyphens' }, { type: 'check', key: 'bullets', label: 'Bullets (\u2022) become dashes' }, { type: 'check', key: 'tabs', label: 'Tabs become 4 spaces' }, { type: 'check', key: 'controls', label: 'Remove control characters' }],
      note: 'Good for text copied from PDFs, web pages, chats and Word.',
      render(t, o, out) { const r = K.cleanText(t, o); textOut(out, r, { file: 'clean.txt' }); meta(out, n(Math.max(0, t.length - r.length)) + ' characters removed'); },
    },
    'text-analyzer': {
      sample: ESSAY, defaults: { stop: true },
      controls: [{ type: 'check', key: 'stop', label: 'Skip common words (the, and, of)' }],
      note: 'Readability uses the Flesch reading ease score and the Flesch-Kincaid grade, which are made for English.',
      render(t, o, out) {
        const r = K.stats(t);
        tiles(out, [['Words', n(r.words)], ['Sentences', n(r.sentences)], ['Paragraphs', n(r.paragraphs)], ['Reading time', K.fmtTime(r.readSec)], ['Words per sentence', n(r.avgSentence, 1)], ['Letters per word', n(r.avgWordLen, 1)], ['Reading ease', r.words ? n(r.flesch, 0) + ' · ' + K.fleschLabel(r.flesch) : '\u2013'], ['School grade', r.words ? n(r.grade, 1) : '\u2013']]);
        const f = K.wordFreq(t, { stop: o.stop }).list.slice(0, 15);
        if (f.length) { out.appendChild(h('h3', { class: 'tk-h' }, 'Most used words')); table(out, ['Word', 'Times', 'Density'], f.map((x) => [x.word, n(x.n), n(x.pct, 1) + '%']), ['', 'n', 'n']); }
        const p = K.phrases(t).slice(0, 8);
        if (p.length) { out.appendChild(h('h3', { class: 'tk-h' }, 'Repeated phrases')); table(out, ['Phrase', 'Times'], p.map((x) => [x.phrase, n(x.n)]), ['', 'n']); }
        const long = r.sentenceList.map((s) => ({ s, w: K.words(s).length })).sort((a, b) => b.w - a.w)[0];
        if (long && long.w > 20) { out.appendChild(h('h3', { class: 'tk-h' }, 'Longest sentence (' + long.w + ' words)')); out.appendChild(h('div', { class: 'tk-out' }, long.s)); }
      },
    },
    'word-counter': {
      sample: ESSAY, defaults: { wpm: 238, spm: 150 },
      controls: [{ type: 'select', key: 'wpm', label: 'Reading speed', options: WPM }, { type: 'select', key: 'spm', label: 'Speaking speed', options: SPM }],
      note: 'Words are runs of letters or numbers, so "don\'t", "e-mail" and "3.5" each count once. Characters count what you see, so an emoji is one.',
      render(t, o, out) { tiles(out, counterTiles(K.stats(t, o), o)); },
    },
    'reading-time': {
      sample: ESSAY, defaults: { wpm: 238, spm: 150 },
      controls: [{ type: 'select', key: 'wpm', label: 'Reading speed', options: WPM }, { type: 'select', key: 'spm', label: 'Speaking speed', options: SPM }],
      note: 'Times are estimates from the word count. Code, tables and hard words take longer.',
      render(t, o, out) { const r = K.stats(t, o); tiles(out, [['Reading time', K.fmtTime(r.readSec)], ['Speaking time', K.fmtTime(r.speakSec)], ['Words', n(r.words)]]); meta(out, 'At ' + o.wpm + ' words a minute for reading and ' + o.spm + ' for talking.'); },
    },
    'sentence-counter': {
      sample: ESSAY, defaults: { long: 25 },
      controls: [{ type: 'select', key: 'long', label: 'Mark sentences longer than', options: [[20, '20 words'], [25, '25 words'], [30, '30 words'], [40, '40 words']] }],
      note: 'Sentences end at . ! ? or \u2026. Short forms like "e.g.", "Dr." and numbers like 3.5 do not end a sentence.',
      render(t, o, out) {
        const list = K.sentences(t).map((s) => ({ s, w: K.words(s).length })), ws = list.map((x) => x.w);
        const end = { '.': 0, '!': 0, '?': 0, '\u2026': 0, none: 0 }; for (const x of list) { const m = x.s.match(/([.!?\u2026])[^.!?\u2026]*$/); end[m ? m[1] : 'none']++; }
        tiles(out, [['Sentences', n(list.length)], ['Average words', list.length ? n(ws.reduce((a, b) => a + b, 0) / list.length, 1) : '\u2013'], ['Longest', list.length ? n(Math.max(...ws)) + ' words' : '\u2013'], ['Shortest', list.length ? n(Math.min(...ws)) + ' words' : '\u2013'], ['Statements (.)', n(end['.'])], ['Questions (?)', n(end['?'])], ['Exclamations (!)', n(end['!'])]]);
        const long = list.filter((x) => x.w > o.long);
        meta(out, long.length ? plural(long.length, 'sentence') + ' over ' + o.long + ' words, marked below.' : 'No sentence is over ' + o.long + ' words.');
        if (list.length) table(out, ['#', 'Words', 'Sentence'], list.slice(0, 500).map((x, i) => [String(i + 1), (x.w > o.long ? '⚠ ' : '') + x.w, x.s]), ['n', 'n', '']);
      },
    },
    'paragraph-counter': {
      sample: ESSAY + '\n\n\n\nA final short paragraph.',
      render(t, o, out) {
        const ps = K.paragraphs(t), ws = ps.map((p) => K.words(p).length), breaks = Math.max(0, ps.length - 1);
        const extra = (String(t).replace(/\r\n?/g, '\n').match(/\n[ \t]*\n(?:[ \t]*\n)+/g) || []).length;
        tiles(out, [['Paragraphs', n(ps.length)], ['Breaks between them', n(breaks)], ['Average words', ps.length ? n(ws.reduce((a, b) => a + b, 0) / ps.length, 1) : '\u2013'], ['Longest', ps.length ? n(Math.max(...ws)) + ' words' : '\u2013'], ['Shortest', ps.length ? n(Math.min(...ws)) + ' words' : '\u2013']]);
        if (extra) meta(out, plural(extra, 'break') + ' with more than one empty line.');
        if (ps.length) table(out, ['#', 'Words', 'Sentences', 'Starts with'], ps.slice(0, 500).map((p, i) => [String(i + 1), n(ws[i]), n(K.sentences(p).length), p.slice(0, 80) + (p.length > 80 ? '\u2026' : '')]), ['n', 'n', 'n', '']);
      },
    },
    'line-counter': {
      sample: LINES,
      render(t, o, out) {
        const L = t === '' ? [] : String(t).replace(/\r\n?/g, '\n').split('\n'), lens = L.map((l) => K.graphemes(l).length);
        const ne = L.filter((l) => l.trim()), dup = L.length - K.dedupeLines(L.join('\n'), { keepBlank: true, trim: true }).text.split('\n').length;
        const longest = lens.length ? lens.indexOf(Math.max(...lens)) : -1;
        tiles(out, [['Lines', n(L.length)], ['With text', n(ne.length)], ['Blank', n(L.length - ne.length)], ['Repeated', n(Math.max(0, dup))], ['Longest', longest >= 0 ? n(lens[longest]) + ' chars' : '\u2013'], ['Average length', ne.length ? n(ne.reduce((a, l) => a + K.graphemes(l).length, 0) / ne.length, 1) + ' chars' : '\u2013']]);
        if (longest >= 0 && lens[longest]) meta(out, 'Longest is line ' + (longest + 1) + '.');
      },
    },
    'case-converter': {
      sample: 'Hello there, this is my Example text', note: 'Tap copy next to the one you want. Title case follows common English headline rules.',
      render(t, o, out) { if (!t) return; for (const [k, name] of K.CASE_NAMES) { const v = K.CASES[k](t, { keepCaps: true }); out.appendChild(h('div', { class: 'tk-lab' }, name)); out.appendChild(h('div', { style: 'display:flex;gap:8px;align-items:flex-start' }, h('div', { class: 'tk-out', style: 'flex:1;margin:0' }, v), copyB(() => v, ''))); } },
    },
    'camel-case': caseTool('camel'), 'pascal-case': caseTool('pascal'), 'snake-case': caseTool('snake'), 'kebab-case': caseTool('kebab'),
    'constant-case': caseTool('constant'), 'dot-case': caseTool('dot'), 'path-case': caseTool('path'),
    'lowercase': caseTool('lower'), 'uppercase': caseTool('upper'), 'title-case': caseTool('title'), 'sentence-case': caseTool('sentence'),
    'slug-generator': {
      sample: 'How to Make Café-Style Lattes at Home!\n10 Tips & Tricks for 2026', defaults: { sep: '-', lower: true, and: true, ascii: true, max: 0 },
      controls: [{ type: 'select', key: 'sep', label: 'Between words', options: [['-', 'Hyphen (best for web addresses)'], ['_', 'Underscore'], ['.', 'Dot']] }, { type: 'select', key: 'max', label: 'Longest', options: [[0, 'No limit'], [40, '40 characters'], [60, '60 characters'], [80, '80 characters']] }, { type: 'check', key: 'lower', label: 'All lowercase' }, { type: 'check', key: 'and', label: 'Turn & into "and"' }, { type: 'check', key: 'ascii', label: 'Plain letters only (é becomes e)' }],
      note: 'Each line becomes its own slug. A length limit cuts at a whole word.',
      render(t, o, out) { textOut(out, String(t).replace(/\r\n?/g, '\n').split('\n').map((l) => K.slugify(l, o)).join('\n'), { mono: true, file: 'slugs.txt' }); },
    },
    'find-replace': {
      sample: SAMPLE, defaults: { find: 'studio', rep: 'gallery', regex: false, caseSens: false, whole: false },
      mainControls: [{ type: 'text', key: 'find', label: 'Find' }, { type: 'text', key: 'rep', label: 'Replace with' }],
      controls: [{ type: 'check', key: 'caseSens', label: 'Match capitals' }, { type: 'check', key: 'whole', label: 'Whole words only' }, { type: 'check', key: 'regex', label: 'Use a regular expression' }],
      note: 'With a regular expression, use $1, $2 or $<name> in the replacement for matched groups, and \\n in Find for a line break.',
      render(t, o, out) {
        if (!o.find) { textOut(out, t); meta(out, 'Type what to find above.'); return; }
        let r; try { r = K.findReplace(t, o.regex ? o.find : o.find, o.regex ? o.rep.replace(/\\n/g, '\n').replace(/\\t/g, '\t') : o.rep, o); } catch (e) { out.appendChild(h('p', { class: 'tk-err' }, 'That pattern is not valid: ' + e.message)); return; }
        textOut(out, r.text, { file: 'replaced.txt' }); meta(out, r.count ? plural(r.count, 'match', 'matches') + ' replaced' : 'No matches.');
      },
    },
    'remove-duplicate-lines': {
      sample: LINES, defaults: { ignoreCase: false, trim: true, keepBlank: false },
      controls: [{ type: 'check', key: 'ignoreCase', label: 'Ignore capitals (Apple = apple)' }, { type: 'check', key: 'trim', label: 'Ignore spaces at the ends' }, { type: 'check', key: 'keepBlank', label: 'Keep blank lines' }],
      note: 'The first copy of each line stays where it was.',
      render(t, o, out) { const r = K.dedupeLines(t, o); textOut(out, o.keepBlank ? r.text : r.text.split('\n').filter((l) => l.trim()).join('\n'), { file: 'unique-lines.txt' }); meta(out, plural(r.removed, 'repeated line') + ' removed'); },
    },
    'sort-lines': {
      sample: LINES, defaults: { by: 'natural', desc: false, ignoreCase: true, unique: false, blanks: 'drop' },
      controls: [{ type: 'select', key: 'by', label: 'Sort by', options: [['natural', 'A to Z, numbers in order (2 before 10)'], ['alpha', 'A to Z, letter by letter'], ['number', 'First number in the line'], ['length', 'Line length']] }, { type: 'check', key: 'desc', label: 'Reverse (Z to A, largest first)' }, { type: 'check', key: 'ignoreCase', label: 'Ignore capitals' }, { type: 'check', key: 'unique', label: 'Remove repeats' }, { type: 'select', key: 'blanks', label: 'Blank lines', options: [['drop', 'Remove'], ['end', 'Move to the end']] }],
      render(t, o, out) { textOut(out, K.sortLines(t, o), { file: 'sorted.txt' }); },
    },
    'reverse-lines': { sample: 'First\nSecond\nThird\nFourth', render(t, o, out) { textOut(out, K.reverseLines(t), { file: 'reversed.txt' }); } },
    'shuffle-lines': {
      sample: 'Ana\nBen\nChen\nDara\nEli\nFatima\nGus', defaults: { keepBlank: false },
      controls: [{ type: 'check', key: 'keepBlank', label: 'Keep blank lines' }], note: 'Uses your browser\u2019s secure random numbers, so every order is equally likely.',
      render(t, o, out, t2, api) { textOut(out, K.shuffleLines(t, o), { file: 'shuffled.txt' }); out.lastChild.appendChild(btn('shuffle', 'Shuffle again', () => api.render())); },
    },
    'remove-empty-lines': {
      sample: 'One\n\n\nTwo\n   \nThree\n\n\n\nFour', defaults: { keepOne: false },
      controls: [{ type: 'check', key: 'keepOne', label: 'Keep one blank line between paragraphs' }], note: 'Lines with only spaces or tabs count as empty.',
      render(t, o, out) { const r = K.removeEmpty(t, o); textOut(out, r, { file: 'text.txt' }); meta(out, n(Math.max(0, t.split('\n').length - r.split('\n').length)) + ' lines removed'); },
    },
    'trim-whitespace': {
      sample: '   indented line\nline with trailing spaces    \n\t\ttabbed line\t', mono: true, defaults: { side: 'both' },
      controls: [{ type: 'select', key: 'side', label: 'Trim', options: [['both', 'Both ends of each line'], ['start', 'Start of each line'], ['end', 'End of each line']] }],
      render(t, o, out) { textOut(out, K.trimLines(t, o), { mono: true, file: 'trimmed.txt' }); },
    },
    'remove-extra-spaces': {
      sample: 'This   sentence  has\ttoo many   spaces .\n  And this one ( too ) .  ', defaults: { tabs: true, nbsp: true, punct: true, trim: true },
      controls: [{ type: 'check', key: 'tabs', label: 'Tabs become one space' }, { type: 'check', key: 'nbsp', label: 'Odd spaces become normal spaces' }, { type: 'check', key: 'punct', label: 'No space before , . ! ? or inside ( )' }, { type: 'check', key: 'trim', label: 'Trim line ends' }],
      note: 'Line breaks stay where they are.',
      render(t, o, out) { textOut(out, K.extraSpaces(t, o), { file: 'text.txt' }); },
    },
    'line-numbers': {
      sample: 'function hello() {\n  return "hi";\n}\n\nhello();', mono: true, defaults: { start: 1, sep: '. ', pad: true, skipBlank: false },
      controls: [{ type: 'number', key: 'start', label: 'Start at' }, { type: 'select', key: 'sep', label: 'After the number', options: [['. ', '1. dot'], [': ', '1: colon'], [') ', '1) bracket'], ['\t', 'Tab'], ['  ', 'Two spaces'], [' | ', '1 | bar']] }, { type: 'check', key: 'pad', label: 'Line up numbers' }, { type: 'check', key: 'skipBlank', label: 'Skip blank lines' }],
      render(t, o, out) { textOut(out, K.lineNumbers(t, o), { mono: true, file: 'numbered.txt' }); },
    },
    'whitespace-visualizer': {
      sample: 'Name:\tSam  \nCity:\u00A0Toronto\r\nNote: looks fine\u200Bbut is not.\n', mono: true, defaults: { spaces: true },
      controls: [{ type: 'check', key: 'spaces', label: 'Show every space as a dot' }],
      note: '· space, → tab, ⍽ no-break space, ␣ other space, red boxes are invisible or control characters (hold or hover for the name), pink is space at a line end, ↵ and ␍␊ are line endings.',
      render(t, o, out) {
        const r = K.visualize(t, o), c = r.counts;
        tiles(out, [['Spaces', n(c.spaces)], ['Tabs', n(c.tabs)], ['No-break spaces', n(c.nbsp)], ['Other spaces', n(c.other)], ['Invisible', n(c.invisible)], ['Trailing', plural(c.trailing, 'line')], ['Line endings', c.crlf && c.lf ? 'Mixed' : c.crlf ? 'Windows (CRLF)' : c.cr ? 'Old Mac (CR)' : c.lf ? 'Unix (LF)' : '\u2013']]);
        const pre = h('div', { class: 'tk-out mono' }); pre.innerHTML = r.html || ''; out.appendChild(pre);
        out.appendChild(h('div', { class: 'tk-actions' }, copyB(() => K.cleanText(t, { blank: 'keep', quotes: false, spaces: false, trim: true }), 'Copy cleaned text')));
      },
    },
    'duplicate-word-finder': {
      sample: ESSAY, defaults: { stop: true, min: 2, minLen: 3 },
      controls: [{ type: 'check', key: 'stop', label: 'Skip common words (the, and, of)' }, { type: 'select', key: 'min', label: 'Show words used at least', options: [[2, '2 times'], [3, '3 times'], [5, '5 times']] }, { type: 'select', key: 'minLen', label: 'Shortest word', options: [[1, 'Any'], [3, '3 letters'], [4, '4 letters'], [5, '5 letters']] }],
      render(t, o, out) {
        const dbl = K.doubledWords(t);
        if (dbl.length) out.appendChild(h('p', { class: 'tk-err' }, 'Doubled words: ' + dbl.map((d) => '"' + d.text + '"').join(', ')));
        const f = K.wordFreq(t, o);
        if (!f.list.length) { meta(out, 'No word is used ' + o.min + ' times or more.'); return; }
        meta(out, plural(f.list.length, 'word') + ' used ' + o.min + ' times or more, out of ' + plural(f.total, 'word') + '.');
        table(out, ['Word', 'Times', 'Share'], f.list.slice(0, 300).map((x) => [x.word, n(x.n), n(x.pct, 1) + '%']), ['', 'n', 'n']);
        out.appendChild(h('h3', { class: 'tk-h' }, 'In your text'));
        const box = h('div', { class: 'tk-out tk-hl' }); box.innerHTML = highlight(t, new Set(f.list.slice(0, 10).map((x) => x.word))); out.appendChild(box);
        meta(out, 'The 10 most repeated words are marked.');
      },
    },
    'repeated-phrase-finder': {
      sample: ESSAY, defaults: { minN: 2, maxN: 6, min: 2 },
      controls: [{ type: 'select', key: 'minN', label: 'Shortest phrase', options: [[2, '2 words'], [3, '3 words'], [4, '4 words']] }, { type: 'select', key: 'min', label: 'Used at least', options: [[2, '2 times'], [3, '3 times'], [4, '4 times']] }],
      note: 'Phrases are found inside sentences, ignoring capitals. A shorter phrase is hidden when a longer one covers it as often.',
      render(t, o, out) { const p = K.phrases(t, o); if (!p.length) { meta(out, 'No repeated phrases found.'); return; } meta(out, plural(p.length, 'phrase')); table(out, ['Phrase', 'Words', 'Times'], p.slice(0, 300).map((x) => [x.phrase, String(x.len), n(x.n)]), ['', 'n', 'n']); },
    },
    'strip-html': {
      sample: '<article><h2>Hello &amp; welcome</h2><p>This is <b>bold</b> and <a href="https://example.com">a link</a>.</p><ul><li>One</li><li>Two</li></ul><script>alert("x")</script></article>', mono: false, defaults: { breaks: true, links: false },
      controls: [{ type: 'check', key: 'breaks', label: 'Keep paragraphs and lists on their own lines' }, { type: 'check', key: 'links', label: 'Keep link addresses in brackets' }],
      note: 'Scripts and styles are removed, and &amp; style codes become the real characters. Nothing in the HTML is run or loaded.',
      render(t, o, out) { textOut(out, K.stripHtml(t, o), { file: 'plain.txt' }); },
    },
    'smart-quotes': {
      sample: '"It\'s ready," she said -- \'finally\'... We\'ll ship in the \'90s style.', defaults: { mode: 'curly', dashes: true, ellipsis: true },
      controls: [{ type: 'select', key: 'mode', label: 'Change to', options: [['curly', 'Curly quotes \u201Clike this\u201D'], ['straight', 'Straight quotes "like this"']] }, { type: 'check', key: 'dashes', label: 'Dashes too (-- and \u2014)' }, { type: 'check', key: 'ellipsis', label: 'Three dots and \u2026 too' }],
      render(t, o, out) { textOut(out, o.mode === 'curly' ? K.curlyQuotes(t, o) : K.straightQuotes(t, o), { file: 'text.txt' }); },
    },
    'fancy-to-plain': {
      sample: '𝐁𝐨𝐥𝐝 𝘪𝘵𝘢𝘭𝘪𝘤 𝓈𝒸𝓇𝒾𝓅𝓉 ⓑⓤⓑⓑⓛⓔ ᴄᴀᴘꜱ 🅽🅴🅾🅽 Ｗｉｄｅ s\u0336t\u0336r\u0336u\u0336c\u0336k\u0336 𝟙𝟚𝟛', defaults: { marks: true },
      controls: [{ type: 'check', key: 'marks', label: 'Remove strike and underline marks' }],
      note: 'Turns styled Unicode letters (bold, italic, script, bubble, squared, wide, small caps) back into normal letters, so search and screen readers work again.',
      render(t, o, out) { textOut(out, K.fancyToPlain(t, o), { file: 'plain.txt' }); },
    },
    'extract-urls': extractTool((t, o) => K.extractUrls(t, o), 'web address', SAMPLE + '\nDocs: https://docs.example.org/start, and http://old.example.net/page.html.', null, { unique: true }, 'Finds addresses that start with http:// or https://. Brackets and full stops at the end are left off.'),
    'extract-emails': extractTool((t, o) => K.extractEmails(t, o), 'email address', 'Contacts: Ana <ana.lopez@example.com>, ben@mail.example.co.uk; billing: accounts+invoices@example.org.\nAna again: ana.lopez@example.com', null, { unique: true }),
    'extract-numbers': {
      sample: 'Order #4521: 3 shirts at $24.99, 2 hats at $15 and a 1,250-point bonus. Temperature -4.5°C, version 2.0.', defaults: { sep: '\n', decimals: true, negative: true, thousands: true, unique: false, sort: false },
      controls: [{ type: 'select', key: 'sep', label: 'List as', options: SEP }, { type: 'check', key: 'decimals', label: 'Keep decimals' }, { type: 'check', key: 'negative', label: 'Keep minus signs' }, { type: 'check', key: 'thousands', label: '1,250 is one number' }, { type: 'check', key: 'unique', label: 'Remove repeats' }, { type: 'check', key: 'sort', label: 'Sort smallest first' }],
      render(t, o, out) { const l = K.extractNumbers(t, o); textOut(out, l.join(o.sep), { empty: 'No numbers found.', file: 'numbers.txt' }); if (l.length) { const sum = l.reduce((a, x) => a + parseFloat(x), 0); meta(out, plural(l.length, 'number') + ' · total ' + n(sum, 4) + ' · average ' + n(sum / l.length, 4)); } },
    },
    'extract-phone-numbers': extractTool((t, o) => K.extractPhones(t, o), 'phone number', 'Call the shop at (416) 555-0199 or 416.555.0100 ext 22.\nLondon office: +44 20 7946 0958. Order 2026-12-14, ID 10.0.0.1, ZIP 90210.', [{ type: 'check', key: 'digitsOnly', label: 'Digits only (+14165550199)' }], { unique: true }, 'Finds numbers written the usual ways, with 7 to 15 digits. Dates and IP addresses are skipped. Check the list, as some codes can look like phone numbers.'),
    'unicode-inspector': {
      sample: 'Café ☕ 👍🏽 \u201Chi\u201D\u00A0\u200B\u2014Ω', defaults: { only: false },
      controls: [{ type: 'check', key: 'only', label: 'Only show characters outside plain English (non-ASCII)' }],
      note: 'Names are shown for spaces, invisible characters, quotes and dashes. Every character gets its code point, block, kind and UTF-8 bytes.',
      render(t, o, out) {
        const r = K.inspect(t, 3000);
        tiles(out, [['Characters you see', n(r.graphemes)], ['Code points', n(r.codePoints)], ['UTF-8 bytes', n(r.bytes)], ['UTF-16 units', n(r.utf16)], ['Non-ASCII', n(r.nonAscii)], ['Invisible', n(r.invisible)]]);
        let rows = r.rows; if (o.only) rows = rows.filter((x) => x.cp > 127);
        const shown = rows.slice(0, 600);
        if (shown.length) table(out, ['Char', 'Code', 'Name or kind', 'Block', 'UTF-8', 'HTML'], shown.map((x) => [x.invisible || /\p{M}/u.test(x.ch) ? h('span', { class: 'tk-ws tk-bad' }, x.cp === 0x20 ? 'space' : '⟨' + x.code.slice(2) + '⟩') : x.ch, x.code, x.name ? x.name + ' · ' + x.cat : x.cat, x.block, x.utf8, x.html]), ['', 'c', '', '', 'c', 'c']);
        if (rows.length > shown.length || r.more) meta(out, 'Showing the first ' + shown.length + ' characters.');
        out.appendChild(h('div', { class: 'tk-actions' }, btn('download', 'Download CSV', () => save('char,code,name,kind,block,utf8,utf16,html,js\n' + r.rows.map((x) => [x.invisible ? '' : x.ch, x.code, x.name, x.cat, x.block, x.utf8, x.utf16, x.html, x.js].map(csvCell).join(',')).join('\n') + '\n', 'characters.csv', 'text/csv'))));
      },
    },
  };
  TOOLS['markdown-link-extractor'].render = function (t, o, out) {
    let l = K.mdLinks(t); if (o.unique) { const seen = new Set(); l = l.filter((x) => { const k = x.kind[0] + x.url; if (seen.has(k)) return false; seen.add(k); return true; }); }
    if (!l.length) { meta(out, 'No links found.'); return; }
    meta(out, plural(l.length, 'link'));
    table(out, ['Kind', 'Text', 'Address'], l.map((x) => [x.kind, x.text, x.url]), ['', '', 'w']);
    out.appendChild(h('div', { class: 'tk-actions' }, copyB(() => [...new Set(l.filter((x) => !/^\(missing/.test(x.url)).map((x) => x.url))].join('\n'), 'Copy addresses'), btn('download', 'Download CSV', () => save('kind,text,url\n' + l.map((x) => [x.kind, x.text, x.url].map(csvCell).join(',')).join('\n') + '\n', 'links.csv', 'text/csv'))));
  };

  PW.textKit.TOOLS = TOOLS;
  PW.textKit.mount = mount;
})(window.PW);
