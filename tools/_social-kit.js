/* Social kit: shared code for the Social text tools (character counter, thread splitter, caption and
 * hashtag tidy-up, line breaks, link cleaner, hashtag and mention lists, fancy and upside-down text).
 * Everything runs in the browser; your last text and options are kept on this device (localStorage pw:soc:*). */
(function (PW) {
  'use strict';
  const store = {
    get(k, d) { try { const v = localStorage.getItem('pw:soc:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('pw:soc:' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };

  /* ---------- text helpers ---------- */
  const SEG = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  const graphemes = (s) => SEG ? Array.from(SEG.segment(s), (x) => x.segment) : Array.from(s);
  const URL_RE = /\bhttps?:\/\/[^\s<>"']+|\bwww\.[^\s<>"']+/gi;
  const trimUrl = (u) => u.replace(/[).,!?;:'"\]]+$/, '');
  const TAG_RE = /(^|[^\p{L}\p{N}_&/#])#([\p{L}\p{N}_]*[\p{L}_][\p{L}\p{N}_]*)/gu;
  const AT_RE = /(^|[^\p{L}\p{N}_@./])@([A-Za-z0-9_](?:[A-Za-z0-9_.]*[A-Za-z0-9_])?)(@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)?/gu;

  // Weighted length as X counts it: links count 23, most CJK and emoji count 2, the rest 1.
  function xLength(s) {
    let n = 0, rest = s.replace(URL_RE, (u) => { const t = trimUrl(u); n += 23; return u.slice(t.length); });
    for (const g of graphemes(rest)) {
      const c = g.codePointAt(0);
      const light = c <= 0x10FF || (c >= 0x2000 && c <= 0x200D) || (c >= 0x2010 && c <= 0x201F) || (c >= 0x2032 && c <= 0x2037);
      n += light && g.length <= 2 && !/\p{Extended_Pictographic}/u.test(g) ? 1 : 2;
    }
    return n;
  }
  const PLATFORMS = [
    ['X post', 280, 'x'], ['X (Premium)', 25000, 'x'], ['Threads', 500, 'g'], ['Bluesky', 300, 'g'], ['Mastodon', 500, 'm'],
    ['Instagram caption', 2200, 'c'], ['Instagram bio', 150, 'c'], ['TikTok caption', 4000, 'c'], ['LinkedIn post', 3000, 'c'],
    ['LinkedIn headline', 220, 'c'], ['Facebook post', 63206, 'c'], ['YouTube title', 100, 'c'], ['YouTube description', 5000, 'c'], ['Pinterest pin', 500, 'c'],
  ];
  function countText(s) {
    const g = graphemes(s), words = (s.match(/[\p{L}\p{N}][\p{L}\p{N}'’_-]*/gu) || []).length;
    const masto = s.replace(URL_RE, (u) => 'x'.repeat(23) + u.slice(trimUrl(u).length)).replace(/@([A-Za-z0-9_]+)@[A-Za-z0-9.-]+/g, '@$1');
    const len = { x: xLength(s), g: g.length, m: graphemes(masto).length, c: s.length };
    return {
      chars: g.length, units: s.length, words, lines: s ? s.split('\n').length : 0, tags: extractTags(s).length, mentions: extractMentions(s).length,
      platforms: PLATFORMS.map(([name, max, k]) => ({ name, max, used: len[k], left: max - len[k] })),
    };
  }

  /* ---------- thread splitter ---------- */
  function splitThread(text, o) {
    o = Object.assign({ limit: 280, number: 'slash', measure: 'x' }, o);
    const len = o.measure === 'x' ? xLength : (s) => graphemes(s).length;
    const tag = (i, n) => o.number === 'slash' ? ' ' + i + '/' + n : o.number === 'thread' ? (i === 1 ? ' 🧵' : '') : o.number === 'dot' ? '' : '';
    const pre = (i) => o.number === 'dot' ? i + '. ' : '';
    const words = String(text).replace(/\r/g, '').trim();
    if (!words) return [];
    const paras = words.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
    let n = 1;
    for (let pass = 0; pass < 6; pass++) {
      const posts = [];
      let cur = '';
      const room = (i) => o.limit - len(tag(i, n)) - len(pre(i));
      const push = () => { if (cur.trim()) posts.push(cur.trim()); cur = ''; };
      for (const p of paras) {
        const sentences = p.match(/[^.!?…]+(?:[.!?…]+["')\]]*|$)\s*/g) || [p];
        if (cur && len(cur + '\n\n' + p) <= room(posts.length + 1)) { cur += '\n\n' + p; continue; }
        push();
        for (const s0 of sentences) {
          const s = s0.trim(); if (!s) continue;
          const joined = cur ? cur + ' ' + s : s;
          if (len(joined) <= room(posts.length + 1)) { cur = joined; continue; }
          push();
          if (len(s) <= room(posts.length + 1)) { cur = s; continue; }
          for (const w of s.split(/\s+/)) {
            const j = cur ? cur + ' ' + w : w;
            if (len(j) <= room(posts.length + 1)) { cur = j; continue; }
            push();
            let piece = w;
            while (len(piece) > room(posts.length + 1)) { const g = graphemes(piece); let k = Math.max(1, room(posts.length + 1)); while (k > 1 && len(g.slice(0, k).join('')) > room(posts.length + 1)) k--; posts.push(g.slice(0, k).join('')); piece = g.slice(k).join(''); }
            cur = piece;
          }
        }
      }
      push();
      if (posts.length === 1) return posts;
      if (posts.length === n || o.number !== 'slash') return posts.map((p, i) => pre(i + 1) + p + tag(i + 1, posts.length));
      n = posts.length;
    }
    return [];
  }

  /* ---------- hashtags, mentions, captions ---------- */
  function extractTags(s) {
    const seen = new Map();
    for (const m of String(s).matchAll(TAG_RE)) { const k = m[2].toLowerCase(); if (seen.has(k)) seen.get(k).n++; else seen.set(k, { tag: '#' + m[2], n: 1 }); }
    return [...seen.values()];
  }
  function extractMentions(s) {
    const seen = new Map();
    for (const m of String(s).matchAll(AT_RE)) { const h = '@' + m[2] + (m[3] || ''); const k = h.toLowerCase(); if (seen.has(k)) seen.get(k).n++; else seen.set(k, { handle: h, n: 1 }); }
    return [...seen.values()];
  }
  function formatTags(input, o) {
    o = Object.assign({ caseMode: 'lower', sort: false, max: 30, sep: ' ' }, o);
    const seen = new Set(), out = [];
    for (let w of String(input).split(/[\s,;]+/)) {
      w = w.replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '');
      if (!w || /^\d+$/.test(w)) continue;
      if (o.caseMode === 'lower') w = w.toLowerCase();
      const k = w.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k); out.push('#' + w);
    }
    if (o.sort) out.sort((a, b) => a.localeCompare(b));
    return { tags: out.slice(0, o.max), dropped: Math.max(0, out.length - o.max) };
  }
  function formatCaption(text, o) {
    o = Object.assign({ moveTags: true, dedupe: true, lowerTags: false, gap: true, blank: false }, o);
    let s = String(text).replace(/\r/g, '').split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).join('\n');
    let tags = [];
    if (o.moveTags) {
      // Pull out lines made only of hashtags, and hashtags at the end of the text.
      const lines = s.split('\n'), keep = [];
      for (const l of lines) { if (l && /^(#[\p{L}\p{N}_]+[\s,]*)+$/u.test(l)) tags.push(...l.match(/#[\p{L}\p{N}_]+/gu)); else keep.push(l); }
      s = keep.join('\n');
      const tail = s.match(/(\s#[\p{L}\p{N}_]+)+\s*$/u);
      if (tail) { tags.push(...tail[0].match(/#[\p{L}\p{N}_]+/gu)); s = s.slice(0, tail.index); }
    }
    s = s.replace(/\n{3,}/g, '\n\n').trim();
    if (o.dedupe || o.lowerTags) tags = formatTags(tags.join(' '), { caseMode: o.lowerTags ? 'lower' : 'keep', max: 1e9 }).tags;
    if (o.dedupe) { const inBody = new Set(extractTags(s).map((x) => x.tag.toLowerCase())); tags = tags.filter((t) => !inBody.has(t.toLowerCase())); }
    if (tags.length) s += (s ? (o.gap ? '\n\n' : '\n') : '') + tags.join(' ');
    return o.blank ? keepBreaks(s) : s;
  }
  // Instagram and some others drop empty lines and spaces before line breaks.
  // An invisible Braille blank (U+2800) on each empty line keeps the gaps.
  const BLANK = '⠀';
  function keepBreaks(text, o) {
    o = Object.assign({ mark: BLANK }, o);
    return String(text).replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+$/u, '')).map((l) => l.trim() === '' ? o.mark : l).join('\n').replace(new RegExp('^(' + o.mark + '\\n)+|(\\n' + o.mark + ')+$', 'gu'), '');
  }

  /* ---------- link cleaner ---------- */
  const TRACK = /^(utm_[a-z_]+|fbclid|gclid|gclsrc|dclid|gbraid|wbraid|msclkid|yclid|twclid|ttclid|li_fat_id|mc_cid|mc_eid|igshid|igsh|_hsenc|_hsmi|__hssc|__hstc|__hsfp|hsctatracking|mkt_tok|oly_anon_id|oly_enc_id|rb_clickid|vero_id|vero_conv|wickedid|_ga|_gl|ref_src|ref_url|s_cid|epik|srsltid|ncid|cmpid|sc_cid)$/i;
  const HOST_PARAMS = [
    [/(^|\.)(youtube\.com|youtu\.be)$/, /^(si|feature|pp)$/],
    [/(^|\.)(x\.com|twitter\.com)$/, /^(s|t|ref_src)$/],
    [/(^|\.)spotify\.com$/, /^(si|context|nd)$/],
    [/(^|\.)instagram\.com$/, /^(igsh|igshid|utm_source|img_index)$/],
    [/(^|\.)(amazon\.[a-z.]+)$/, /^(ref|ref_|tag|pd_rd_[a-z]+|pf_rd_[a-z]+|psc|th|linkcode|creative|creativeasin|content-id|qid|sr|crid|sprefix|keywords|dib|dib_tag)$/i],
    [/(^|\.)linkedin\.com$/, /^(trk|trackingid|lipi|midtoken|midsig|trkemail|eid|otptoken)$/i],
    [/(^|\.)(tiktok\.com)$/, /^(_r|_t|is_from_webapp|sender_device|sender_web_id|is_copy_url)$/],
    [/(^|\.)reddit\.com$/, /^(share_id|utm_name|rdt)$/],
    [/(^|\.)facebook\.com$/, /^(mibextid|rdid|share_url|sfnsn)$/],
  ];
  function cleanUrl(raw, o) {
    o = o || {};
    let u;
    try { u = new URL(/^https?:/i.test(raw) ? raw : 'https://' + raw); } catch (e) { return { url: raw, removed: [] }; }
    const host = u.hostname.toLowerCase(), extra = HOST_PARAMS.filter(([h]) => h.test(host)).map(([, p]) => p), removed = [];
    for (const k of [...u.searchParams.keys()]) {
      if (o.all || TRACK.test(k) || extra.some((p) => p.test(k))) { removed.push(k); u.searchParams.delete(k); }
    }
    if (/amazon\./.test(host)) { const m = u.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/); if (m && u.pathname !== '/dp/' + m[1]) { u.pathname = '/dp/' + m[1]; removed.push('path'); } }
    let s = u.toString().replace(/\?$/, '');
    if (!/^https?:/i.test(raw)) s = s.replace(/^https:\/\//, '');
    return { url: s, removed: [...new Set(removed)] };
  }
  function cleanText(text, o) {
    let removed = 0, links = 0;
    const out = String(text).replace(URL_RE, (m) => { const t = trimUrl(m), r = cleanUrl(t, o); links++; removed += r.removed.length; return r.url + m.slice(t.length); });
    return { text: out, links, removed };
  }

  /* ---------- fancy and upside-down text ---------- */
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', a = 'abcdefghijklmnopqrstuvwxyz', D = '0123456789';
  const math = (U, L, N, fix) => (ch) => {
    let i;
    if (fix && fix[ch]) return fix[ch];
    if ((i = A.indexOf(ch)) >= 0 && U) return String.fromCodePoint(U + i);
    if ((i = a.indexOf(ch)) >= 0 && L) return String.fromCodePoint(L + i);
    if ((i = D.indexOf(ch)) >= 0 && N) return String.fromCodePoint(N + i);
    return ch;
  };
  const fromList = (up, low, dig) => (ch) => { let i; if ((i = A.indexOf(ch)) >= 0 && up) return [...up][i]; if ((i = a.indexOf(ch)) >= 0 && low) return [...low][i]; if ((i = D.indexOf(ch)) >= 0 && dig) return [...dig][i]; return ch; };
  const comb = (mark) => (ch) => /\s/.test(ch) ? ch : ch + mark;
  const STYLES = [
    ['Bold', math(0x1D400, 0x1D41A, 0x1D7CE)],
    ['Italic', math(0x1D434, 0x1D44E, 0, { h: 'ℎ' })],
    ['Bold italic', math(0x1D468, 0x1D482)],
    ['Sans bold', math(0x1D5D4, 0x1D5EE, 0x1D7EC)],
    ['Sans italic', math(0x1D608, 0x1D622)],
    ['Sans', math(0x1D5A0, 0x1D5BA, 0x1D7E2)],
    ['Cursive', math(0x1D49C, 0x1D4B6, 0, { B: 'ℬ', E: 'ℰ', F: 'ℱ', H: 'ℋ', I: 'ℐ', L: 'ℒ', M: 'ℳ', R: 'ℛ', e: 'ℯ', g: 'ℊ', o: 'ℴ' })],
    ['Bold cursive', math(0x1D4D0, 0x1D4EA)],
    ['Gothic', math(0x1D504, 0x1D51E, 0, { C: 'ℭ', H: 'ℌ', I: 'ℑ', R: 'ℜ', Z: 'ℨ' })],
    ['Double-struck', math(0x1D538, 0x1D552, 0x1D7D8, { C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ' })],
    ['Monospace', math(0x1D670, 0x1D68A, 0x1D7F6)],
    ['Bubble', fromList('ⒶⒷⒸⒹⒺⒻⒼⒽⒾⒿⓀⓁⓂⓃⓄⓅⓆⓇⓈⓉⓊⓋⓌⓍⓎⓏ', 'ⓐⓑⓒⓓⓔⓕⓖⓗⓘⓙⓚⓛⓜⓝⓞⓟⓠⓡⓢⓣⓤⓥⓦⓧⓨⓩ', '⓪①②③④⑤⑥⑦⑧⑨')],
    ['Dark bubble', fromList('🅐🅑🅒🅓🅔🅕🅖🅗🅘🅙🅚🅛🅜🅝🅞🅟🅠🅡🅢🅣🅤🅥🅦🅧🅨🅩', '🅐🅑🅒🅓🅔🅕🅖🅗🅘🅙🅚🅛🅜🅝🅞🅟🅠🅡🅢🅣🅤🅥🅦🅧🅨🅩', '⓿❶❷❸❹❺❻❼❽❾')],
    ['Squares', fromList('🄰🄱🄲🄳🄴🄵🄶🄷🄸🄹🄺🄻🄼🄽🄾🄿🅀🅁🅂🅃🅄🅅🅆🅇🅈🅉', '🄰🄱🄲🄳🄴🄵🄶🄷🄸🄹🄺🄻🄼🄽🄾🄿🅀🅁🅂🅃🅄🅅🅆🅇🅈🅉')],
    ['Small caps', fromList(null, 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ')],
    ['Wide', (ch) => { const c = ch.codePointAt(0); return c > 32 && c < 127 ? String.fromCodePoint(c + 0xFEE0) : ch === ' ' ? '　' : ch; }],
    ['Strikethrough', comb('̶')],
    ['Underline', comb('̲')],
    ['Slash', comb('̸')],
  ];
  const styleText = (s, fn) => Array.from(String(s), fn).join('');
  const FLIP = { a: 'ɐ', b: 'q', c: 'ɔ', d: 'p', e: 'ǝ', f: 'ɟ', g: 'ƃ', h: 'ɥ', i: 'ᴉ', j: 'ɾ', k: 'ʞ', l: 'l', m: 'ɯ', n: 'u', o: 'o', p: 'd', q: 'b', r: 'ɹ', s: 's', t: 'ʇ', u: 'n', v: 'ʌ', w: 'ʍ', x: 'x', y: 'ʎ', z: 'z',
    A: '∀', B: 'ᗺ', C: 'Ɔ', D: 'ᗡ', E: 'Ǝ', F: 'Ⅎ', G: '⅁', H: 'H', I: 'I', J: 'ſ', K: 'ꓘ', L: '˥', M: 'W', N: 'N', O: 'O', P: 'Ԁ', Q: 'Ό', R: 'ᴚ', S: 'S', T: '⊥', U: '∩', V: 'Λ', W: 'M', X: 'X', Y: '⅄', Z: 'Z',
    1: 'Ɩ', 2: 'ᄅ', 3: 'Ɛ', 4: 'ㄣ', 5: 'ϛ', 6: '9', 7: 'ㄥ', 8: '8', 9: '6', 0: '0',
    '.': '˙', ',': '\'', '\'': ',', '"': '„', '!': '¡', '?': '¿', '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '&': '⅋', '_': '‾', ';': '؛' };
  const MIRROR = { a: 'ɒ', b: 'd', c: 'ɔ', d: 'b', e: 'ɘ', f: 'ʇ', g: 'ǫ', h: 'ʜ', j: 'ꞁ', k: 'ʞ', p: 'q', q: 'p', r: 'ɿ', s: 'ꙅ', t: 'ƚ', y: 'ʏ', z: 'ƹ', B: 'ᙠ', C: 'Ɔ', D: 'ᗡ', E: 'Ǝ', F: 'ꟻ', G: 'Ꭾ', J: 'Ⴑ', K: 'ꓘ', L: '⅃', N: 'И', P: 'ꟼ', Q: 'Ọ', R: 'Я', S: 'Ꙅ', Z: 'Ƹ', '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '?': '⸮', 3: 'Ɛ', 7: 'Ⲋ' };
  function flipText(s, mode) {
    const lines = String(s).replace(/\r/g, '').split('\n');
    if (mode === 'mirror') return lines.map((l) => graphemes(l).reverse().map((c) => MIRROR[c] || c).join('')).join('\n');
    if (mode === 'letters') return lines.map((l) => graphemes(l).map((c) => FLIP[c] || c).join('')).join('\n');
    return lines.reverse().map((l) => graphemes(l).reverse().map((c) => FLIP[c] || c).join('')).join('\n');
  }

  /* ---------- UI ---------- */
  const h = (...x) => PW.h(...x);
  function css() {
    if (document.getElementById('soc-css')) return;
    document.head.appendChild(h('style', { id: 'soc-css' }, `
    .sc-in { width: 100%; min-height: 150px; font-size: 16px; resize: vertical; line-height: 1.45; }
    .sc-lab { display: block; font-size: 12.5px; color: var(--muted); margin: 0 0 4px; }
    .sc-out { white-space: pre-wrap; word-break: break-word; background: #fff; border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; margin-top: 10px; font-size: 15px; line-height: 1.45; min-height: 44px; }
    .sc-row { display: flex; gap: 8px; align-items: flex-start; }
    .sc-row .sc-out { flex: 1; margin-top: 8px; }
    .sc-row .btn { margin-top: 8px; flex: none; }
    .sc-meta { color: var(--muted); font-size: 12.5px; margin-top: 8px; }
    .sc-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
    .sc-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 8px; margin-top: 12px; }
    .sc-tile { border: 1px solid var(--line); border-radius: 12px; padding: 8px 10px; background: #fff; }
    .sc-tile span { display: block; font-size: 12px; color: var(--muted); }
    .sc-tile b { font-size: 20px; font-variant-numeric: tabular-nums; }
    .sc-bars { margin-top: 12px; display: grid; gap: 6px; }
    .sc-bar { display: grid; grid-template-columns: minmax(0, 9em) 1fr auto; gap: 8px; align-items: center; font-size: 13.5px; }
    .sc-bar i { display: block; height: 8px; border-radius: 4px; background: var(--line); overflow: hidden; }
    .sc-bar i u { display: block; height: 100%; background: var(--ink); text-decoration: none; }
    .sc-bar.over i u { background: #c0392b; } .sc-bar.over em { color: #c0392b; }
    .sc-bar em { font-style: normal; font-variant-numeric: tabular-nums; color: var(--muted); }
    .sc-post-n { font-size: 12px; color: var(--muted); }
    .sc-opts label { display: flex; gap: 8px; align-items: center; margin: 6px 0; }
    .sc-opts select { font-size: 16px; width: 100%; }
    `));
  }
  function copyText(t) {
    if (!t) return;
    const fallback = () => { const ta = h('textarea', { style: 'position:fixed;top:0;left:0;opacity:0' }); ta.value = t; document.body.appendChild(ta); ta.focus(); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ } ta.remove(); return ok; };
    (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => PW.toast('Copied'), () => fallback() ? PW.toast('Copied') : PW.toast('Could not copy. Select the text and copy it.', 'error'));
  }
  const copyBtn = (get, label) => { const b = h('button', { type: 'button', class: 'btn' + (label ? ' btn-primary' : '') }, PW.icon('copy', 16), label || ''); if (!label) b.setAttribute('aria-label', 'Copy'); b.addEventListener('click', () => copyText(get())); return b; };
  const outRow = (text) => h('div', { class: 'sc-row' }, h('div', { class: 'sc-out' }, text), copyBtn(() => text));

  const SAMPLE = 'Big news! We just opened our new studio downtown 🎉\n\n\nCome say hi this Saturday, 10 to 4. Free coffee for the first 50 people, and @maya_designs will be doing live sketches.   \n\nhttps://example.com/opening?utm_source=instagram&utm_medium=social&fbclid=abc123&id=7\n\n#Studio #opening #studio #LocalArt #smallbusiness';

  // Mount a text tool: one input box, options in the side panel, and a render(text, opts, out) function.
  function mountText(root, id, spec) {
    css();
    const opts = Object.assign({}, spec.defaults || {}, store.get(id + ':o', {}));
    let input, out;
    const render = () => { store.set(id, input.value); store.set(id + ':o', opts); PW.clear(out); spec.render(input.value, opts, out); };
    PW.shell(root, { start: true, stage: false, mode: 'file', onReady(s) {
      input = h('textarea', { class: 'input sc-in', id: 'sc-in-' + id, placeholder: spec.placeholder || 'Paste or type your text here', autocapitalize: 'sentences', spellcheck: 'true' });
      input.value = store.get(id, spec.sample != null ? spec.sample : SAMPLE);
      input.addEventListener('input', render);
      out = h('div', { class: 'sc-result', 'aria-live': 'polite' });
      const clear = h('button', { type: 'button', class: 'btn' }, PW.icon('x', 16), 'Clear');
      clear.addEventListener('click', () => { input.value = ''; render(); input.focus(); });
      const paste = h('button', { type: 'button', class: 'btn' }, PW.icon('clipboard-paste', 16), 'Paste');
      paste.addEventListener('click', async () => { try { input.value = await navigator.clipboard.readText(); render(); } catch (e) { PW.toast('Paste here with a long press, or Ctrl+V.', 'error'); input.focus(); } });
      s.main.appendChild(h('div', { class: 'out-card' }, h('label', { class: 'sc-lab', for: 'sc-in-' + id }, spec.inputLabel || 'Your text'), input, h('div', { class: 'sc-actions' }, paste, clear), out));
      const panel = h('div', { class: 'sc-opts' });
      for (const c of spec.controls || []) {
        if (c.type === 'check') {
          const el = h('input', { type: 'checkbox' }); el.checked = !!opts[c.key];
          el.addEventListener('change', () => { opts[c.key] = el.checked; render(); });
          panel.appendChild(h('label', null, el, c.label));
        } else if (c.type === 'select') {
          const el = h('select', { class: 'input', 'aria-label': c.label }, ...c.options.map(([v, l]) => h('option', { value: String(v) }, l)));
          el.value = String(opts[c.key]);
          el.addEventListener('change', () => { opts[c.key] = typeof c.options[0][0] === 'number' ? Number(el.value) : el.value; render(); });
          panel.appendChild(h('div', { style: 'margin:8px 0' }, h('span', { class: 'sc-lab' }, c.label), el));
        }
      }
      if (spec.note) panel.appendChild(h('p', { class: 'sc-meta' }, spec.note));
      s.panelBody.appendChild(panel);
      render();
    } });
    return { set(t) { input.value = t; render(); }, text: () => out.textContent };
  }

  const TOOLS = {
    'social-character-counter': {
      note: 'X counts every link as 23 and most emoji and Chinese, Japanese or Korean characters as 2. Bluesky and Threads count what you see. The rest count UTF-16 units, so some emoji use 2.',
      render(t, o, out) {
        const r = countText(t);
        out.appendChild(h('div', { class: 'sc-tiles' }, ...[['Characters', r.chars], ['Words', r.words], ['Lines', r.lines], ['Hashtags', r.tags], ['Mentions', r.mentions]].map(([l, v]) => h('div', { class: 'sc-tile' }, h('span', null, l), h('b', null, String(v))))));
        out.appendChild(h('div', { class: 'sc-bars' }, ...r.platforms.map((p) => h('div', { class: 'sc-bar' + (p.left < 0 ? ' over' : '') }, h('span', null, p.name), h('i', null, h('u', { style: 'width:' + Math.min(100, p.used / p.max * 100).toFixed(1) + '%' })), h('em', null, p.left < 0 ? (-p.left) + ' over' : p.left + ' left')))));
      },
    },
    'thread-splitter': {
      defaults: { limit: 280, number: 'slash' },
      sample: 'Most people think a good thread starts with a hook. It does, but the real work is in the middle. Every post has to earn the next tap.\n\nStart with the one thing you want people to remember. Then cut every sentence that does not help them get there. Short posts read faster on a phone, so leave some room.\n\nFinally, end with something people can do: reply, save it, or try the idea today. That last post is the one that gets shared.',
      controls: [
        { type: 'select', key: 'limit', label: 'Post length', options: [[280, 'X (280)'], [300, 'Bluesky (300)'], [500, 'Threads or Mastodon (500)'], [200, 'Short (200)']] },
        { type: 'select', key: 'number', label: 'Numbering', options: [['slash', '1/5 at the end'], ['dot', '1. at the start'], ['thread', '🧵 on the first post'], ['none', 'None']] },
      ],
      note: 'Posts break between paragraphs first, then between sentences, then between words.',
      render(t, o, out) {
        const posts = splitThread(t, { limit: o.limit, number: o.number, measure: o.limit === 280 ? 'x' : 'g' });
        if (!posts.length) return;
        out.appendChild(h('p', { class: 'sc-meta' }, posts.length + (posts.length === 1 ? ' post' : ' posts')));
        posts.forEach((p, i) => { const n = o.limit === 280 ? xLength(p) : graphemes(p).length; out.appendChild(h('div', { class: 'sc-post-n', style: 'margin-top:10px' }, 'Post ' + (i + 1) + ' · ' + n + '/' + o.limit)); out.appendChild(outRow(p)); });
        out.appendChild(h('div', { class: 'sc-actions' }, copyBtn(() => posts.join('\n\n---\n\n'), 'Copy all')));
      },
    },
    'caption-formatter': {
      defaults: { moveTags: true, dedupe: true, lowerTags: false, gap: true, blank: false },
      controls: [
        { type: 'check', key: 'moveTags', label: 'Gather hashtags at the end' },
        { type: 'check', key: 'dedupe', label: 'Remove repeated hashtags' },
        { type: 'check', key: 'lowerTags', label: 'Lowercase hashtags' },
        { type: 'check', key: 'gap', label: 'Blank line before hashtags' },
        { type: 'check', key: 'blank', label: 'Keep blank lines on Instagram' },
      ],
      note: 'Extra spaces go, three or more empty lines become one, and spaces at line ends are trimmed.',
      render(t, o, out) { const r = formatCaption(t, o); out.appendChild(outRow(r)); out.appendChild(h('p', { class: 'sc-meta' }, graphemes(r).length + ' characters')); },
    },
    'line-break-formatter': {
      defaults: { mark: BLANK },
      controls: [{ type: 'select', key: 'mark', label: 'Put on empty lines', options: [[BLANK, 'Invisible blank (recommended)'], ['.', 'A dot'], ['​', 'Zero-width space']] }],
      note: 'Instagram removes empty lines and spaces at the end of a line. An invisible character on each empty line keeps your spacing. Some apps may show it as a small box.',
      render(t, o, out) { const r = keepBreaks(t, { mark: o.mark }); out.appendChild(outRow(r)); },
    },
    'hashtag-formatter': {
      defaults: { caseMode: 'lower', sort: false, max: 30, sep: ' ' },
      sample: 'travel, Photography summer travel #sunset  beach-life #Sunset nofilter',
      inputLabel: 'Words or hashtags, separated by spaces or commas',
      controls: [
        { type: 'select', key: 'caseMode', label: 'Letters', options: [['lower', 'all lowercase'], ['keep', 'keep as typed (good for CamelCase)']] },
        { type: 'select', key: 'max', label: 'Most hashtags', options: [[30, '30 (Instagram limit)'], [5, '5'], [10, '10'], [100, 'No limit']] },
        { type: 'select', key: 'sep', label: 'Between hashtags', options: [[' ', 'Space'], ['\n', 'New line']] },
        { type: 'check', key: 'sort', label: 'Sort A to Z' },
      ],
      note: 'Adds the #, drops punctuation and numbers-only words, and removes repeats.',
      render(t, o, out) { const r = formatTags(t, o); out.appendChild(outRow(r.tags.join(o.sep))); out.appendChild(h('p', { class: 'sc-meta' }, r.tags.length + ' hashtags' + (r.dropped ? ', ' + r.dropped + ' left out over the limit' : ''))); },
    },
    'url-cleaner': {
      defaults: { all: false },
      sample: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=AbC123xyz\nhttps://example.com/shop/shoes?color=red&utm_source=newsletter&utm_campaign=fall&gclid=XYZ\nhttps://x.com/someone/status/1234567890?s=20&t=abcdEFG',
      inputLabel: 'Links, or text with links in it',
      controls: [{ type: 'check', key: 'all', label: 'Remove everything after the ?' }],
      note: 'Removes known tracking tags (utm_, fbclid, gclid, si and others) and keeps the parts a page needs. Turn on the option above if a link still looks long.',
      render(t, o, out) { const r = cleanText(t, o); out.appendChild(outRow(r.text)); out.appendChild(h('p', { class: 'sc-meta' }, r.links + (r.links === 1 ? ' link' : ' links') + ', ' + r.removed + ' tracking ' + (r.removed === 1 ? 'tag' : 'tags') + ' removed')); },
    },
    'extract-hashtags': {
      defaults: { sep: ' ', counts: false },
      controls: [{ type: 'select', key: 'sep', label: 'List as', options: [[' ', 'One line'], ['\n', 'One per line']] }, { type: 'check', key: 'counts', label: 'Show how often each appears' }],
      note: 'Repeats are counted once, whatever their capitals. Links with # in them are skipped.',
      render(t, o, out) { const r = extractTags(t.replace(URL_RE, ' ')); out.appendChild(outRow(r.map((x) => x.tag + (o.counts ? ' (' + x.n + ')' : '')).join(o.sep))); out.appendChild(h('p', { class: 'sc-meta' }, r.length + ' unique hashtags')); },
    },
    'extract-mentions': {
      defaults: { sep: ' ', counts: false },
      controls: [{ type: 'select', key: 'sep', label: 'List as', options: [[' ', 'One line'], ['\n', 'One per line']] }, { type: 'check', key: 'counts', label: 'Show how often each appears' }],
      note: 'Email addresses are skipped. Mastodon handles like @name@server.social are kept whole.',
      render(t, o, out) { const r = extractMentions(t.replace(URL_RE, ' ')); out.appendChild(outRow(r.map((x) => x.handle + (o.counts ? ' (' + x.n + ')' : '')).join(o.sep))); out.appendChild(h('p', { class: 'sc-meta' }, r.length + ' unique handles')); },
    },
    'fancy-text': {
      sample: 'Hello there 2026',
      inputLabel: 'Text to style',
      note: 'These are special Unicode letters, so they paste anywhere that takes text. Screen readers may read them oddly or not at all, so keep them for short accents.',
      render(t, o, out) { if (!t) return; for (const [name, fn] of STYLES) { out.appendChild(h('div', { class: 'sc-post-n', style: 'margin-top:10px' }, name)); out.appendChild(outRow(styleText(t, fn))); } },
    },
    'upside-down-text': {
      defaults: { mode: 'flip' },
      sample: 'Hello, world!',
      controls: [{ type: 'select', key: 'mode', label: 'Style', options: [['flip', 'Upside down (read from the other side)'], ['letters', 'Upside-down letters, same order'], ['mirror', 'Mirror (backwards)']] }],
      note: 'Letters without an upside-down twin stay as they are.',
      render(t, o, out) { out.appendChild(outRow(flipText(t, o.mode))); },
    },
  };

  PW.socialKit = { mount: (root, id) => mountText(root, id, TOOLS[id]), countText, xLength, splitThread, extractTags, extractMentions, formatTags, formatCaption, keepBreaks, cleanUrl, cleanText, STYLES, styleText, flipText, BLANK, graphemes };
})(window.PW);
