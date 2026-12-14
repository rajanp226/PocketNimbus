/* Card kit: shared code for the Social picture tools.
 * - design(root, id): post, header, banner and thumbnail images with a background (colours, gradient or photo),
 *   a headline, a line of smaller text, a tag and a logo, at each site's exact size.
 * - avatar(root): a profile picture on a coloured background with an optional ring.
 * - resizer(root): fit one or more photos to many social sizes at once.
 * - code(root): a picture of a code snippet in a window.
 * Everything is drawn on this device with <canvas>. Nothing is uploaded. */
(function (PW) {
  'use strict';
  const h = (...a) => PW.h(...a);

  /* ---------- sizes ---------- */
  // [label, width, height, guide]
  const SIZES = {
    og: ['Link preview (Open Graph)', 1200, 630],
    ytThumb: ['YouTube thumbnail', 1280, 720, 'ytThumb'],
    igSquare: ['Instagram square post', 1080, 1080],
    igPortrait: ['Instagram portrait post', 1080, 1350],
    igLandscape: ['Instagram landscape post', 1080, 566],
    igStory: ['Instagram story or reel', 1080, 1920, 'story'],
    xPost: ['X post image', 1600, 900],
    xHeader: ['X header', 1500, 500, 'xHeader'],
    liPost: ['LinkedIn post', 1200, 627],
    liSquare: ['LinkedIn square post', 1080, 1080],
    liBanner: ['LinkedIn banner', 1584, 396, 'liBanner'],
    ytBanner: ['YouTube channel banner', 2560, 1440, 'ytBanner'],
    fbPost: ['Facebook post', 1200, 630],
    fbCover: ['Facebook cover', 851, 315],
    pin: ['Pinterest pin', 1000, 1500],
    threads: ['Threads post', 1080, 1350],
    tiktok: ['TikTok cover', 1080, 1920, 'story'],
  };
  const ALL = Object.keys(SIZES);

  // Notes on what each guide shows. Sites change their layouts, so these are close, not exact.
  const GUIDE_NOTE = {
    ytBanner: 'The dashed box is the area that shows on every screen (1546 × 423). Keep text and logos inside it. TVs show the whole image.',
    story: 'The shaded strips at the top and bottom sit under the app’s buttons and your name. Keep text out of them.',
    xHeader: 'The circle shows roughly where your profile photo covers the header. Phones also crop a little from the top and bottom.',
    liBanner: 'The circle shows roughly where your profile photo covers the banner on a computer. Phones crop the sides.',
    ytThumb: 'The box in the corner shows where YouTube puts the video length. Keep important text away from it.',
  };

  const THEMES = [
    { label: 'Ink', value: 'ink', c: ['#101114', '#2b2f3a', '#ffffff', '#f5c518'] },
    { label: 'Sunset', value: 'sunset', c: ['#ff6a3d', '#c0267a', '#ffffff', '#ffe066'] },
    { label: 'Ocean', value: 'ocean', c: ['#0f4c81', '#16a3b8', '#ffffff', '#ffd166'] },
    { label: 'Forest', value: 'forest', c: ['#1f3d2b', '#4f7d4a', '#f4f1e8', '#e9c46a'] },
    { label: 'Paper', value: 'paper', c: ['#f6f1e7', '#e8dfcf', '#1f1c18', '#c0392b'] },
    { label: 'Grape', value: 'grape', c: ['#3a1c71', '#d76d77', '#ffffff', '#ffaf7b'] },
    { label: 'Mint', value: 'mint', c: ['#d8f3dc', '#95d5b2', '#081c15', '#2d6a4f'] },
    { label: 'Fire', value: 'fire', c: ['#111111', '#7a0f0f', '#ffffff', '#ffde00'] },
  ];

  const BASE = {
    bg: 'gradient', c1: '#101114', c2: '#2b2f3a', angle: 135, photo: null, darken: 35, blur: 0, zoom: 100, px: 50, py: 50,
    title: 'Your headline goes here', sub: 'A line of smaller text with more detail', tag: '', tc: '#ffffff', ac: '#f5c518',
    font: 'Instrument Sans', weight: '700', align: 'left', valign: 'middle', textSize: 100, outline: false, highlight: false, shadow: true,
    logo: null, logoSize: 12, logoPos: 'tr', frame: 0, guides: true,
  };
  const DESIGNS = {
    'social-image-maker': { size: 'og', sizes: ALL, d: { tag: 'NEW' } },
    'og-image-maker': { size: 'og', sizes: ['og', 'fbPost', 'liPost'], d: { tag: 'example.com', title: 'How we made our site twice as fast', sub: 'Five small changes and what each one saved' } },
    'youtube-thumbnail': { size: 'ytThumb', sizes: ['ytThumb'], d: { font: 'Anton', weight: '400', title: 'I TRIED IT FOR 30 DAYS', sub: '', tag: 'NEW', outline: true, highlight: false, align: 'left', valign: 'bottom', textSize: 115, c1: '#111111', c2: '#7a0f0f', ac: '#ffde00' } },
    'instagram-post': { size: 'igSquare', sizes: ['igSquare', 'igPortrait', 'igLandscape'], d: { align: 'center', title: 'Small steps add up', sub: 'Save this for later', c1: '#ff6a3d', c2: '#c0267a', ac: '#ffe066', font: 'Fraunces', weight: '600' } },
    'instagram-story': { size: 'igStory', sizes: ['igStory', 'tiktok'], d: { align: 'center', title: 'New drop this Friday', sub: 'Tap the link to get on the list', tag: 'COMING SOON', c1: '#3a1c71', c2: '#d76d77', ac: '#ffaf7b' } },
    'x-post-image': { size: 'xPost', sizes: ['xPost', 'threads'], d: { title: 'Three things I learned shipping my first app', sub: 'A short thread' } },
    'x-header': { size: 'xHeader', sizes: ['xHeader'], d: { align: 'right', title: 'Designer and maker', sub: 'Building small tools for big jobs', tag: '' , c1: '#0f4c81', c2: '#16a3b8', ac: '#ffd166' } },
    'linkedin-post-image': { size: 'liPost', sizes: ['liPost', 'liSquare'], d: { title: 'We are hiring a product designer', sub: 'Remote in Canada · Apply by January 31', tag: 'JOIN US', c1: '#0a3d62', c2: '#1e6fa8', ac: '#7bdff2' } },
    'linkedin-banner': { size: 'liBanner', sizes: ['liBanner'], d: { align: 'right', title: 'Helping small teams ship faster', sub: 'Product design · Research · Workshops', tag: '', c1: '#1f3d2b', c2: '#4f7d4a', tc: '#f4f1e8', ac: '#e9c46a' } },
    'youtube-banner': { size: 'ytBanner', sizes: ['ytBanner'], d: { align: 'center', title: 'New videos every Tuesday', sub: 'Cooking that fits a weeknight', tag: '', c1: '#111111', c2: '#7a0f0f', ac: '#ffde00' } },
  };

  /* ---------- drawing helpers ---------- */
  const fontStr = (o, px, w) => (w || o.weight) + ' ' + Math.round(px) + 'px "' + o.font + '", system-ui, -apple-system, sans-serif';
  function cover(x, img, X, Y, W, H, zoom, fx, fy) {
    const iw = img.width, ih = img.height, s = Math.max(W / iw, H / ih) * (zoom || 100) / 100;
    const dw = iw * s, dh = ih * s;
    x.drawImage(img, X + (W - dw) * (fx == null ? 0.5 : fx), Y + (H - dh) * (fy == null ? 0.5 : fy), dw, dh);
  }
  function gradient(x, w, hh, c1, c2, angle) {
    const a = (angle || 0) * Math.PI / 180, r = Math.abs(w * Math.cos(a)) / 2 + Math.abs(hh * Math.sin(a)) / 2;
    const g = x.createLinearGradient(w / 2 - Math.cos(a) * r, hh / 2 - Math.sin(a) * r, w / 2 + Math.cos(a) * r, hh / 2 + Math.sin(a) * r);
    g.addColorStop(0, c1); g.addColorStop(1, c2); return g;
  }
  function roundRect(x, X, Y, W, H, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath(); }
  function blurred(img, px) {
    if (!px) return img.canvas || img;
    const src = img.canvas || img, c = PW.createCanvas(src.width, src.height), x = PW.ctx2d(c);
    x.filter = 'blur(' + px + 'px)';
    x.drawImage(src, 0, 0);
    if (x.filter === 'none' || !('filter' in x)) { // Safari before 18 has no canvas filter: blur by shrinking and growing
      const k = Math.max(1, px / 2), t = PW.createCanvas(Math.max(1, Math.round(src.width / k)), Math.max(1, Math.round(src.height / k)));
      PW.ctx2d(t).drawImage(src, 0, 0, t.width, t.height); x.filter = 'none'; x.clearRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(t, 0, 0, c.width, c.height);
    }
    return c;
  }

  // Lay out the text so it fits the box, shrinking the headline when it runs long.
  function layout(x, o, w, hh, box) {
    const base = Math.min(hh * 0.16, w * 0.085) * o.textSize / 100;
    let ts = base, lines = [];
    for (let i = 0; i < 30; i++) {
      x.font = fontStr(o, ts);
      lines = o.title.trim() ? PW.wrapText(x, o.title.trim(), box.w) : [];
      const widest = Math.max(0, ...lines.map((l) => x.measureText(l).width));
      if ((lines.length * ts * 1.12 <= box.h * 0.72 && widest <= box.w) || ts < 10) break;
      ts *= 0.92;
    }
    const ss = Math.max(10, ts * 0.42), gs = Math.max(10, ts * 0.3);
    x.font = fontStr(o, ss, '500');
    const subLines = o.sub.trim() ? PW.wrapText(x, o.sub.trim(), box.w).slice(0, 3) : [];
    const tagH = o.tag.trim() ? gs * 1.9 : 0;
    const total = (tagH ? tagH + gs * 0.9 : 0) + lines.length * ts * 1.12 + (subLines.length ? ts * 0.35 + subLines.length * ss * 1.3 : 0);
    return { ts, ss, gs, lines, subLines, tagH, total };
  }

  function guideBoxes(kind, w, hh) {
    if (kind === 'ytBanner') return [{ rect: [(w - 1546) / 2, (hh - 423) / 2, 1546, 423] }];
    if (kind === 'story') return [{ shade: [0, 0, w, hh * 0.13] }, { shade: [0, hh * 0.82, w, hh * 0.18] }];
    if (kind === 'xHeader') return [{ circle: [w * 0.11, hh * 0.98, hh * 0.27] }];
    if (kind === 'liBanner') return [{ circle: [w * 0.135, hh * 1.02, hh * 0.5] }];
    if (kind === 'ytThumb') return [{ rect: [w * 0.86, hh * 0.86, w * 0.12, hh * 0.1] }];
    return [];
  }
  // The box the text should stay in, so guides and profile photos don't cover it.
  function textBox(o, kind, w, hh) {
    const pad = Math.round(Math.min(w, hh) * (kind === 'ytBanner' ? 0.04 : 0.08));
    let b = { x: pad, y: pad, w: w - pad * 2, h: hh - pad * 2 };
    if (kind === 'ytBanner') b = { x: (w - 1546) / 2 + 40, y: (hh - 423) / 2 + 30, w: 1546 - 80, h: 423 - 60 };
    if (kind === 'story') b = { x: pad, y: hh * 0.14, w: w - pad * 2, h: hh * 0.66 };
    if ((kind === 'xHeader' || kind === 'liBanner') && o.align !== 'right') { const left = kind === 'xHeader' ? w * 0.26 : w * 0.3; b = { x: left, y: pad, w: w - left - pad, h: hh - pad * 2 }; }
    if (o.bg === 'split') { if (o.align === 'right') { b.x = w * 0.5; b.w = w * 0.5 - pad; } else b.w = w * 0.5 - pad * 1.5; }
    return b;
  }

  function renderDesign(o, sizeKey, scale, preview) {
    const [, w, hh, kind] = SIZES[sizeKey];
    scale = scale || 1;
    const c = PW.createCanvas(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(hh * scale))), x = PW.ctx2d(c);
    x.scale(scale, scale);
    // Background
    x.fillStyle = o.bg === 'solid' ? o.c1 : gradient(x, w, hh, o.c1, o.c2, o.angle);
    x.fillRect(0, 0, w, hh);
    if (o.photo && (o.bg === 'photo' || o.bg === 'split')) {
      const img = blurred(o.photo, o.blur);
      const area = o.bg === 'split' ? (o.align === 'right' ? [0, 0, w * 0.48, hh] : [w * 0.52, 0, w * 0.48, hh]) : [0, 0, w, hh];
      x.save(); x.beginPath(); x.rect(...area); x.clip();
      cover(x, img, ...area, o.zoom, o.px / 100, o.py / 100);
      if (o.bg === 'photo' && o.darken > 0) {
        const g = x.createLinearGradient(0, 0, 0, hh);
        const a = o.darken / 100;
        g.addColorStop(0, 'rgba(0,0,0,' + (a * 0.6).toFixed(3) + ')'); g.addColorStop(1, 'rgba(0,0,0,' + Math.min(1, a * 1.3).toFixed(3) + ')');
        x.fillStyle = g; x.fillRect(0, 0, w, hh);
      }
      x.restore();
    }
    if (o.frame > 0) { const f = Math.min(w, hh) * o.frame / 200; x.strokeStyle = o.ac; x.lineWidth = f; x.strokeRect(f / 2 + f, f / 2 + f, w - f * 3, hh - f * 3); }
    // Text
    const box = textBox(o, kind, w, hh), L = layout(x, o, w, hh, box);
    const ax = o.align === 'center' ? box.x + box.w / 2 : o.align === 'right' ? box.x + box.w : box.x;
    let y = o.valign === 'top' ? box.y : o.valign === 'bottom' ? box.y + box.h - L.total : box.y + (box.h - L.total) / 2;
    x.textAlign = o.align; x.textBaseline = 'alphabetic';
    const fxText = (txt, X, Y, size, fill) => {
      if (o.shadow && !o.outline) { x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = size * 0.18; x.shadowOffsetY = size * 0.04; }
      if (o.outline) { x.lineJoin = 'round'; x.lineWidth = Math.max(2, size * 0.14); x.strokeStyle = '#000'; x.strokeText(txt, X, Y); }
      x.fillStyle = fill; x.fillText(txt, X, Y);
      x.shadowColor = 'transparent'; x.shadowBlur = 0; x.shadowOffsetY = 0;
    };
    if (L.tagH) {
      x.font = fontStr(o, L.gs, '700');
      const t = o.tag.trim(), tw = x.measureText(t).width + L.gs * 1.4, tx = o.align === 'center' ? ax - tw / 2 : o.align === 'right' ? ax - tw : ax;
      x.fillStyle = o.ac; roundRect(x, tx, y, tw, L.tagH, L.tagH / 2); x.fill();
      x.fillStyle = contrast(o.ac); x.textAlign = 'center'; x.fillText(t, tx + tw / 2, y + L.tagH / 2 + L.gs * 0.36); x.textAlign = o.align;
      y += L.tagH + L.gs * 0.9;
    }
    x.font = fontStr(o, L.ts);
    for (const line of L.lines) {
      y += L.ts * 1.12;
      if (o.highlight) {
        const lw = x.measureText(line).width, pad = L.ts * 0.18, lx = o.align === 'center' ? ax - lw / 2 : o.align === 'right' ? ax - lw : ax;
        x.fillStyle = o.ac; x.fillRect(lx - pad, y - L.ts * 0.92, lw + pad * 2, L.ts * 1.1);
        x.fillStyle = contrast(o.ac); x.fillText(line, ax, y - L.ts * 0.12);
      } else fxText(line, ax, y - L.ts * 0.12, L.ts, o.tc);
      x.font = fontStr(o, L.ts);
    }
    if (L.subLines.length) {
      y += L.ts * 0.35; x.font = fontStr(o, L.ss, '500');
      for (const line of L.subLines) { y += L.ss * 1.3; fxText(line, ax, y - L.ss * 0.25, L.ss, o.highlight ? o.tc : withAlpha(o.tc, 0.85)); x.font = fontStr(o, L.ss, '500'); }
    }
    // Logo
    if (o.logo) {
      const src = o.logo.canvas || o.logo, lw = w * o.logoSize / 100, lh = lw * src.height / src.width, m = Math.min(w, hh) * 0.05;
      const lx = /l$/.test(o.logoPos) ? m : w - m - lw, ly = /^t/.test(o.logoPos) ? m : hh - m - lh;
      x.drawImage(src, lx, ly, lw, lh);
    }
    if (preview && o.guides) drawGuides(x, kind, w, hh);
    return c;
  }
  function drawGuides(x, kind, w, hh) {
    x.save();
    const lw = Math.max(2, Math.min(w, hh) / 220);
    for (const g of guideBoxes(kind, w, hh)) {
      x.setLineDash([lw * 5, lw * 4]); x.lineWidth = lw; x.strokeStyle = 'rgba(255,255,255,.9)';
      if (g.rect) { x.strokeRect(...g.rect); x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineDashOffset = lw * 4; x.strokeRect(...g.rect); }
      if (g.shade) { x.fillStyle = 'rgba(255,0,80,.18)'; x.fillRect(...g.shade); }
      if (g.circle) { x.fillStyle = 'rgba(255,255,255,.25)'; x.beginPath(); x.arc(...g.circle, 0, Math.PI * 2); x.fill(); x.stroke(); }
    }
    x.restore();
  }
  function hexRgb(c) { const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); if (!m) return [0, 0, 0]; const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  const withAlpha = (c, a) => { const [r, g, b] = hexRgb(c); return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')'; };
  const contrast = (c) => { const [r, g, b] = hexRgb(c); return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#111111' : '#ffffff'; };

  /* ---------- design tool UI ---------- */
  function mountDesign(root, id) {
    const spec = DESIGNS[id];
    const saved = PW.store.get('opts:' + id, {});
    const state = Object.assign({}, BASE, spec.d, saved, { photo: null, logo: null });
    if (!spec.sizes.includes(state.size)) state.size = spec.size;
    const ex = Object.assign({ format: 'png', quality: 90 }, PW.store.get('export:' + id, {}));
    let bar, guideNote;
    const save = PW.debounce(() => { const s = Object.assign({}, state); delete s.photo; delete s.logo; PW.store.set('opts:' + id, s); PW.store.set('export:' + id, { format: ex.format, quality: ex.quality }); }, 400);
    const name = () => (state.title.trim() || id).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) + '-' + SIZES[state.size][1] + 'x' + SIZES[state.size][2];
    PW.shell(root, {
      start: true,
      onReady(sh) {
        const draw = PW.rafThrottle(() => {
          const [label, w, hh, kind] = SIZES[state.size], s = Math.min(1, 1400 / Math.max(w, hh));
          sh.stage.show(renderDesign(state, state.size, s, true));
          sh.stage.caption(label + ' · ' + w + ' × ' + hh);
          if (guideNote) guideNote.textContent = state.guides && GUIDE_NOTE[kind] ? GUIDE_NOTE[kind] : '';
          if (bar) bar.estimate();
        });
        const schema = [];
        if (spec.sizes.length > 1) schema.push({ type: 'select', key: 'size', label: 'Size', options: spec.sizes.map((k) => [k, SIZES[k][0] + ' (' + SIZES[k][1] + ' × ' + SIZES[k][2] + ')']) });
        schema.push(
          { type: 'textarea', key: 'title', label: 'Headline', rows: 2 },
          { type: 'text', key: 'sub', label: 'Smaller text', placeholder: 'Optional' },
          { type: 'text', key: 'tag', label: 'Tag', placeholder: 'Optional, like NEW or your site' },
          { type: 'section', label: 'Background' },
          { type: 'seg', key: 'bg', label: 'Background', options: [['gradient', 'Gradient'], ['solid', 'Colour'], ['photo', 'Photo'], ['split', 'Half photo']] },
          { type: 'file', key: 'photo', label: 'Photo', button: 'Choose photo', when: (s) => s.bg === 'photo' || s.bg === 'split' },
          { type: 'chips', key: '__theme', label: 'Colours', options: THEMES.map((t) => ({ label: t.label, value: t.value, swatch: 'linear-gradient(135deg,' + t.c[0] + ',' + t.c[1] + ')' })),
            apply: (opt, s) => { const t = THEMES.find((x) => x.value === opt.value).c; s.c1 = t[0]; s.c2 = t[1]; s.tc = t[2]; s.ac = t[3]; s.__theme = opt.value; } },
          { type: 'row', items: [{ type: 'color', key: 'c1', label: 'Colour 1' }, { type: 'color', key: 'c2', label: 'Colour 2', when: (s) => s.bg !== 'solid' }] },
          { type: 'slider', key: 'angle', label: 'Gradient angle', min: 0, max: 360, unit: '°', reset: 135, when: (s) => s.bg !== 'solid' },
          { type: 'slider', key: 'darken', label: 'Darken photo', min: 0, max: 90, unit: '%', reset: 35, when: (s) => s.bg === 'photo' },
          { type: 'slider', key: 'blur', label: 'Blur photo', min: 0, max: 40, unit: ' px', reset: 0, when: (s) => s.bg === 'photo' || s.bg === 'split' },
          { type: 'slider', key: 'zoom', label: 'Zoom photo', min: 100, max: 300, unit: '%', reset: 100, when: (s) => s.bg === 'photo' || s.bg === 'split' },
          { type: 'row', items: [{ type: 'slider', key: 'px', label: 'Move across', min: 0, max: 100, unit: '%', reset: 50 }, { type: 'slider', key: 'py', label: 'Move up or down', min: 0, max: 100, unit: '%', reset: 50 }], when: (s) => s.bg === 'photo' || s.bg === 'split' },
          { type: 'section', label: 'Text' },
          { type: 'select', key: 'font', label: 'Font', options: PW.FONTS },
          { type: 'seg', key: 'weight', label: 'Weight', options: [['400', 'Regular'], ['600', 'Semibold'], ['700', 'Bold'], ['800', 'Heavy']] },
          { type: 'slider', key: 'textSize', label: 'Text size', min: 40, max: 180, unit: '%', reset: 100 },
          { type: 'seg', key: 'align', label: 'Line up', options: [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']] },
          { type: 'seg', key: 'valign', label: 'Place', options: [['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']] },
          { type: 'row', items: [{ type: 'color', key: 'tc', label: 'Text colour' }, { type: 'color', key: 'ac', label: 'Accent colour' }] },
          { type: 'toggle', key: 'outline', label: 'Black outline (good for thumbnails)' },
          { type: 'toggle', key: 'highlight', label: 'Accent box behind the headline' },
          { type: 'toggle', key: 'shadow', label: 'Soft shadow', when: (s) => !s.outline },
          { type: 'section', label: 'Extras' },
          { type: 'file', key: 'logo', label: 'Logo', button: 'Choose logo' },
          { type: 'slider', key: 'logoSize', label: 'Logo size', min: 4, max: 40, unit: '%', reset: 12, when: (s) => !!s.logo },
          { type: 'seg', key: 'logoPos', label: 'Logo corner', options: [['tl', 'Top left'], ['tr', 'Top right'], ['bl', 'Bottom left'], ['br', 'Bottom right']], when: (s) => !!s.logo },
          { type: 'slider', key: 'frame', label: 'Accent frame', min: 0, max: 6, unit: '', reset: 0, fmt: (v) => (v ? String(v) : 'Off') },
        );
        if (SIZES[spec.size][3] || spec.sizes.some((k) => SIZES[k][3])) schema.push({ type: 'toggle', key: 'guides', label: 'Show safe-area guides (not saved in the image)' });
        const panel = PW.ui.panel(schema, state, (k) => { save(); draw(); if (k === 'font' || k === 'weight') PW.fontsReady(fontStr(state, 64)).then(draw); });
        sh.panelBody.appendChild(panel);
        guideNote = h('p', { class: 'cd-note' });
        sh.panelBody.appendChild(guideNote);
        bar = PW.ui.exportBar({ state: ex, formats: ['png', 'jpeg', 'webp'], getCanvas: async () => { await PW.fontsReady(fontStr(state, 64)); return renderDesign(state, state.size, 1, false); }, filename: name, onChange: save });
        sh.footer.appendChild(bar);
        draw(); PW.fontsReady(fontStr(state, 64)).then(draw);
      },
    });
    return { load: async () => {}, state };
  }

  /* ---------- profile picture ---------- */
  const AV = { photo: null, shape: 'circle', bg: 'gradient', c1: '#ff6a3d', c2: '#c0267a', angle: 135, ring: 4, ringColor: '#ffffff', zoom: 100, px: 50, py: 40, fill: 92, out: 800, transparent: false };
  function renderAvatar(o, size) {
    const S = size || o.out, c = PW.createCanvas(S, S), x = PW.ctx2d(c), r = S / 2;
    x.save();
    if (o.shape === 'circle' || o.transparent) { x.beginPath(); if (o.shape === 'circle') x.arc(r, r, r, 0, Math.PI * 2); else roundRect(x, 0, 0, S, S, o.shape === 'rounded' ? S * 0.18 : 0); x.clip(); }
    if (!o.transparent || o.shape === 'square') { x.fillStyle = o.bg === 'solid' ? o.c1 : gradient(x, S, S, o.c1, o.c2, o.angle); x.fillRect(0, 0, S, S); }
    if (o.photo) {
      const inner = S * o.fill / 100, off = (S - inner) / 2;
      x.save(); x.beginPath();
      if (o.shape === 'circle') x.arc(r, r, inner / 2, 0, Math.PI * 2); else roundRect(x, off, off, inner, inner, o.shape === 'rounded' ? inner * 0.16 : 0);
      x.clip(); cover(x, o.photo.canvas || o.photo, off, off, inner, inner, o.zoom, o.px / 100, o.py / 100); x.restore();
    }
    x.restore();
    if (o.ring > 0) {
      const lw = S * o.ring / 100; x.lineWidth = lw; x.strokeStyle = o.ringColor;
      if (o.shape === 'circle') { x.beginPath(); x.arc(r, r, r - lw / 2, 0, Math.PI * 2); x.stroke(); }
      else { roundRect(x, lw / 2, lw / 2, S - lw, S - lw, o.shape === 'rounded' ? S * 0.18 - lw / 2 : 0.01); x.stroke(); }
    }
    return c;
  }
  function mountAvatar(root) {
    const id = 'profile-picture-maker';
    const state = Object.assign({}, AV, PW.store.get('opts:' + id, {}), { photo: null });
    const ex = Object.assign({ format: 'png', quality: 92 }, PW.store.get('export:' + id, {}));
    let bar;
    const save = PW.debounce(() => { const s = Object.assign({}, state); delete s.photo; PW.store.set('opts:' + id, s); PW.store.set('export:' + id, { format: ex.format, quality: ex.quality }); }, 400);
    PW.shell(root, {
      title: 'Add a photo of you', hint: 'A face near the middle works best. You can move and zoom it after.', mode: 'image',
      onLoad(items, sh) { state.photo = items[0]; sh.draw(); },
      onReady(sh) {
        sh.draw = PW.rafThrottle(() => { sh.stage.show(renderAvatar(state, Math.min(state.out, 800))); sh.stage.caption(state.out + ' × ' + state.out); if (bar) bar.estimate(); });
        const panel = PW.ui.panel([
          { type: 'seg', key: 'shape', label: 'Shape', options: [['circle', 'Circle'], ['rounded', 'Rounded'], ['square', 'Square']] },
          { type: 'slider', key: 'zoom', label: 'Zoom', min: 100, max: 400, unit: '%', reset: 100 },
          { type: 'row', items: [{ type: 'slider', key: 'px', label: 'Move across', min: 0, max: 100, unit: '%', reset: 50 }, { type: 'slider', key: 'py', label: 'Move up or down', min: 0, max: 100, unit: '%', reset: 40 }] },
          { type: 'slider', key: 'fill', label: 'Photo size', min: 50, max: 100, unit: '%', reset: 92, hint: 'Below 100% the background shows around the photo.' },
          { type: 'section', label: 'Background and ring' },
          { type: 'chips', key: '__theme', label: 'Colours', options: THEMES.map((t) => ({ label: t.label, value: t.value, swatch: 'linear-gradient(135deg,' + t.c[0] + ',' + t.c[1] + ')' })),
            apply: (opt, s) => { const t = THEMES.find((x) => x.value === opt.value).c; s.c1 = t[0]; s.c2 = t[1]; s.__theme = opt.value; } },
          { type: 'seg', key: 'bg', label: 'Background', options: [['gradient', 'Gradient'], ['solid', 'Colour']] },
          { type: 'row', items: [{ type: 'color', key: 'c1', label: 'Colour 1' }, { type: 'color', key: 'c2', label: 'Colour 2', when: (s) => s.bg !== 'solid' }] },
          { type: 'slider', key: 'ring', label: 'Ring', min: 0, max: 10, unit: '%', reset: 4, fmt: (v) => (v ? v + '%' : 'Off') },
          { type: 'color', key: 'ringColor', label: 'Ring colour', when: (s) => s.ring > 0 },
          { type: 'toggle', key: 'transparent', label: 'See-through corners (PNG)', when: (s) => s.shape !== 'square' },
          { type: 'select', key: 'out', label: 'Size', options: [[400, '400 × 400 (X, LinkedIn)'], [800, '800 × 800 (YouTube, sharp everywhere)'], [320, '320 × 320 (Instagram)'], [1080, '1080 × 1080']] },
        ], state, (k) => { if (k === 'out') state.out = Number(state.out); save(); sh.draw(); });
        sh.panelBody.appendChild(panel);
        sh.panelBody.appendChild(h('p', { class: 'cd-note' }, 'Most sites show profile pictures as circles, so keep your face inside the middle of the image.'));
        bar = PW.ui.exportBar({ state: ex, formats: ['png', 'jpeg', 'webp'], getCanvas: async () => renderAvatar(state), filename: () => 'profile-picture-' + state.out, onChange: save });
        sh.footer.appendChild(bar);
        sh.draw();
      },
    });
    return { load: async () => {}, state };
  }

  /* ---------- resizer ---------- */
  const RS_DEFAULT = { picks: ['igSquare', 'igPortrait', 'igStory', 'xPost', 'og', 'ytThumb'], fit: 'cover', fillColor: '#ffffff', fx: 50, fy: 50, format: 'jpeg' };
  function fitImage(src, w, hh, o) {
    const c = PW.createCanvas(w, hh), x = PW.ctx2d(c), img = src.canvas || src;
    x.imageSmoothingQuality = 'high';
    if (o.fit === 'cover') { cover(x, img, 0, 0, w, hh, 100, o.fx / 100, o.fy / 100); return c; }
    if (o.fit === 'blur') { const small = blurred(img, Math.max(8, Math.round(Math.max(img.width, img.height) / 40))); cover(x, small, 0, 0, w, hh); x.fillStyle = 'rgba(0,0,0,.15)'; x.fillRect(0, 0, w, hh); }
    else { x.fillStyle = o.fillColor; x.fillRect(0, 0, w, hh); }
    const s = Math.min(w / img.width, hh / img.height), dw = img.width * s, dh = img.height * s;
    x.drawImage(img, (w - dw) / 2, (hh - dh) / 2, dw, dh);
    return c;
  }
  function mountResizer(root) {
    const id = 'social-image-resizer';
    const state = Object.assign({}, RS_DEFAULT, PW.store.get('opts:' + id, {}));
    let cur = 0, busy = false;
    const save = PW.debounce(() => PW.store.set('opts:' + id, state), 300);
    PW.shell(root, {
      title: 'Add photos', hint: 'One or many. Each one is made in every size you pick.', mode: 'image', multiple: true,
      onLoad(items, sh) { sh.draw(); },
      onReady(sh) {
        sh.draw = PW.rafThrottle(() => {
          const src = sh.items[0]; if (!src) return;
          const keys = state.picks.length ? state.picks : ['og']; cur = Math.min(cur, keys.length - 1);
          const [label, w, hh] = SIZES[keys[cur]], s = Math.min(1, 1200 / Math.max(w, hh));
          const prev = fitImage(src, Math.round(w * s), Math.round(hh * s), state);
          sh.stage.show(prev); sh.stage.caption(label + ' · ' + w + ' × ' + hh + ' · ' + (cur + 1) + ' of ' + keys.length + (sh.items.length > 1 ? ' · first photo of ' + sh.items.length : ''));
          count.textContent = sh.items.length * state.picks.length + ' images will be made.';
        });
        const list = h('div', { class: 'cd-picks' });
        for (const k of ALL) {
          const cb = h('input', { type: 'checkbox' }); cb.checked = state.picks.includes(k);
          cb.addEventListener('change', () => { state.picks = ALL.filter((x) => (x === k ? cb.checked : state.picks.includes(x))); cur = Math.max(0, state.picks.indexOf(k)); save(); sh.draw(); });
          list.appendChild(h('label', null, cb, h('span', null, SIZES[k][0]), h('em', null, SIZES[k][1] + '×' + SIZES[k][2])));
        }
        const count = h('p', { class: 'cd-note' });
        const prevBtn = h('button', { type: 'button', class: 'btn btn-soft btn-sm' }, PW.icon('chevron-left', 15), 'Previous size');
        const nextBtn = h('button', { type: 'button', class: 'btn btn-soft btn-sm' }, 'Next size', PW.icon('chevron-right', 15));
        prevBtn.addEventListener('click', () => { const n = Math.max(1, state.picks.length); cur = (cur - 1 + n) % n; sh.draw(); });
        nextBtn.addEventListener('click', () => { cur = (cur + 1) % Math.max(1, state.picks.length); sh.draw(); });
        const panel = PW.ui.panel([
          { type: 'seg', key: 'fit', label: 'Fit', options: [['cover', 'Fill and crop'], ['blur', 'Whole photo, blurred edges'], ['color', 'Whole photo, colour edges']] },
          { type: 'row', items: [{ type: 'slider', key: 'fx', label: 'Crop across', min: 0, max: 100, unit: '%', reset: 50 }, { type: 'slider', key: 'fy', label: 'Crop up or down', min: 0, max: 100, unit: '%', reset: 50 }], when: (s) => s.fit === 'cover' },
          { type: 'color', key: 'fillColor', label: 'Edge colour', when: (s) => s.fit === 'color' },
          { type: 'seg', key: 'format', label: 'Format', options: [['jpeg', 'JPG'], ['png', 'PNG'], ['webp', 'WebP']] },
        ], state, () => { save(); sh.draw(); });
        const zipBtn = h('button', { type: 'button', class: 'btn btn-primary btn-block' }, PW.icon('folder-down', 16), 'Download all as ZIP');
        const oneBtn = h('button', { type: 'button', class: 'btn btn-soft btn-block' }, PW.icon('download', 16), 'Download this one');
        const fileName = (src, k) => src.base + '-' + SIZES[k][1] + 'x' + SIZES[k][2] + '.' + (state.format === 'jpeg' ? 'jpg' : state.format);
        oneBtn.addEventListener('click', async () => { const src = sh.items[0], k = state.picks[cur]; if (!src || !k) return; PW.download(await PW.encode(fitImage(src, SIZES[k][1], SIZES[k][2], state), state.format, { quality: 0.9 }), fileName(src, k)); });
        zipBtn.addEventListener('click', async () => {
          if (busy) return; if (!state.picks.length) { PW.toast('Pick at least one size.', 'error'); return; }
          busy = true; zipBtn.disabled = true;
          try {
            const files = [];
            for (const src of sh.items) for (const k of state.picks) { files.push({ name: fileName(src, k), blob: await PW.encode(fitImage(src, SIZES[k][1], SIZES[k][2], state), state.format, { quality: 0.9 }) }); await new Promise((r) => setTimeout(r, 0)); }
            PW.download(files.length === 1 ? files[0].blob : await PW.zip(files), files.length === 1 ? files[0].name : 'social-sizes.zip');
          } catch (e) { PW.toast(e.message, 'error'); }
          busy = false; zipBtn.disabled = false;
        });
        sh.panelBody.append(panel, h('div', { class: 'field' }, h('span', { class: 'cd-lab' }, 'Sizes'), list), h('div', { class: 'cd-nav' }, prevBtn, nextBtn), count, oneBtn, h('div', { style: 'height:8px' }), zipBtn);
        sh.draw();
      },
    });
    return { load: async () => {}, state };
  }

  /* ---------- code to image ---------- */
  const CODE_THEMES = {
    night: { bg: '#15171e', fg: '#e6e6e6', kw: '#ff7ab2', str: '#9ee493', num: '#f6c177', com: '#7c8496', fn: '#7dcfff', ty: '#c3a6ff', ln: '#4b5263', bar: '#1d2029' },
    paper: { bg: '#fbfaf6', fg: '#24292f', kw: '#cf222e', str: '#0a7f3f', num: '#a15c00', com: '#8b8f98', fn: '#6639ba', ty: '#0550ae', ln: '#c0c4cc', bar: '#efede6' },
    ocean: { bg: '#0b2236', fg: '#d6e6f2', kw: '#ffb86c', str: '#a3e635', num: '#fca5a5', com: '#6b8aa6', fn: '#67e8f9', ty: '#f0abfc', ln: '#35546f', bar: '#0f2c45' },
    mono: { bg: '#111111', fg: '#f2f2f2', kw: '#ffffff', str: '#bdbdbd', num: '#d9d9d9', com: '#6e6e6e', fn: '#ffffff', ty: '#e0e0e0', ln: '#444444', bar: '#1b1b1b' },
  };
  const BACKDROPS = { sunset: ['#ff6a3d', '#c0267a'], ocean: ['#0f4c81', '#16a3b8'], grape: ['#3a1c71', '#d76d77'], mint: ['#95d5b2', '#2d6a4f'], sand: ['#e8dfcf', '#c9b79c'], none: null };
  const KW = new Set(('abstract and as async await break case catch class const continue def default del do elif else enum except export extends false final finally fn for from func function go if impl import in instanceof interface is lambda let match mod module mut new nil none not null or package pass private protected pub public raise return self static struct super switch this throw throws true try type typeof use val var void when where while with yield True False None def print echo select insert update delete where join on group by order limit create table').split(' '));
  function tokenize(code, lang) {
    const hashCom = /^(py|python|sh|bash|shell|ruby|rb|yaml|yml|r|toml|perl)$/.test(lang);
    const re = new RegExp([
      '(\\/\\*[\\s\\S]*?\\*\\/|<!--[\\s\\S]*?-->' + (hashCom ? '|#[^\\n]*' : '|\\/\\/[^\\n]*') + (lang === 'sql' || lang === 'lua' ? '|--[^\\n]*' : '') + ')',
      '("""[\\s\\S]*?"""|"(?:\\\\.|[^"\\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\\n])*\'|`(?:\\\\.|[^`\\\\])*`)',
      '(\\b(?:0x[\\da-fA-F_]+|\\d[\\d_]*(?:\\.\\d+)?(?:e[+-]?\\d+)?)\\b)',
      '(<\\/?[A-Za-z][\\w:-]*|\\/?>)',
      '([A-Za-z_$][\\w$]*)',
      '(\\s+|[^\\sA-Za-z_$\\d]+)',
    ].join('|'), 'g');
    const out = []; let m;
    while ((m = re.exec(code))) {
      const t = m[0];
      let k = 'fg';
      if (m[1]) k = 'com'; else if (m[2]) k = 'str'; else if (m[3]) k = 'num'; else if (m[4]) k = /^(html|xml|svg|vue|jsx|tsx|auto)$/.test(lang) ? 'kw' : 'fg';
      else if (m[5]) k = KW.has(t) || KW.has(t.toLowerCase()) && lang === 'sql' ? 'kw' : /^\s*\(/.test(code.slice(re.lastIndex)) ? 'fn' : /^[A-Z][a-z]/.test(t) ? 'ty' : 'fg';
      out.push([t, k]);
      if (m[4] && k === 'fg') { out.pop(); re.lastIndex = m.index + 1; out.push([t[0], 'fg']); }
    }
    return out;
  }
  const CODE_DEFAULT = { code: 'function greet(name) {\n  // Say hello in the console\n  const time = new Date().getHours();\n  const part = time < 12 ? "morning" : "day";\n  return `Good ${part}, ${name}!`;\n}\n\nconsole.log(greet("Rajan"));', lang: 'auto', theme: 'night', backdrop: 'sunset', title: 'greet.js', chrome: true, numbers: true, fontSize: 18, pad: 64, scale: 2, width: 0 };
  function renderCode(o) {
    const T = CODE_THEMES[o.theme] || CODE_THEMES.night, fs = o.fontSize, lh = Math.round(fs * 1.55), S = o.scale || 1;
    const code = String(o.code).replace(/\t/g, '  ').replace(/\s+$/, '');
    const lines = code.split('\n');
    const m = PW.ctx2d(PW.createCanvas(4, 4)); m.font = fs + 'px "JetBrains Mono", ui-monospace, Menlo, monospace';
    const cw = m.measureText('M').width, gut = o.numbers ? Math.ceil(String(lines.length).length * cw + cw * 2) : 0;
    const longest = Math.max(20, ...lines.map((l) => l.length));
    const innerW = Math.max(o.width || 0, Math.ceil(gut + longest * cw + fs * 2.4)), barH = o.chrome ? Math.round(fs * 2.4) : 0;
    const winW = innerW, winH = barH + lines.length * lh + fs * 2.2, pad = BACKDROPS[o.backdrop] ? o.pad : 0;
    const W = Math.ceil(winW + pad * 2), H = Math.ceil(winH + pad * 2);
    const c = PW.createCanvas(Math.round(W * S), Math.round(H * S)), x = PW.ctx2d(c);
    x.scale(S, S);
    if (BACKDROPS[o.backdrop]) { x.fillStyle = gradient(x, W, H, ...BACKDROPS[o.backdrop], 135); x.fillRect(0, 0, W, H); }
    const r = pad ? fs * 0.7 : 0;
    x.save(); if (pad) { x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = fs * 2; x.shadowOffsetY = fs * 0.6; }
    x.fillStyle = T.bg; roundRect(x, pad, pad, winW, winH, r || 0.01); x.fill(); x.restore();
    if (o.chrome) {
      x.save(); roundRect(x, pad, pad, winW, winH, r || 0.01); x.clip(); x.fillStyle = T.bar; x.fillRect(pad, pad, winW, barH); x.restore();
      ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => { x.fillStyle = col; x.beginPath(); x.arc(pad + fs * 1.2 + i * fs * 1.1, pad + barH / 2, fs * 0.36, 0, Math.PI * 2); x.fill(); });
      if (o.title) { x.font = '500 ' + Math.round(fs * 0.8) + 'px "Instrument Sans", system-ui, sans-serif'; x.fillStyle = T.com; x.textAlign = 'center'; x.fillText(o.title, pad + winW / 2, pad + barH / 2 + fs * 0.28); x.textAlign = 'left'; }
    }
    x.font = fs + 'px "JetBrains Mono", ui-monospace, Menlo, monospace'; x.textBaseline = 'alphabetic';
    const x0 = pad + fs * 1.2 + gut, y0 = pad + barH + fs * 1.1;
    if (o.numbers) { x.fillStyle = T.ln; x.textAlign = 'right'; lines.forEach((_, i) => x.fillText(String(i + 1), x0 - cw * 1.2, y0 + i * lh + fs)); x.textAlign = 'left'; }
    let col = 0, row = 0;
    for (const [t, k] of tokenize(code, o.lang)) {
      const parts = t.split('\n');
      parts.forEach((p, i) => {
        if (i > 0) { row++; col = 0; }
        if (p) { x.fillStyle = T[k] || T.fg; x.fillText(p, x0 + col * cw, y0 + row * lh + fs); col += p.length; }
      });
    }
    return c;
  }
  function mountCode(root) {
    const id = 'code-to-image';
    const state = Object.assign({}, CODE_DEFAULT, PW.store.get('opts:' + id, {}));
    const ex = Object.assign({ format: 'png', quality: 92 }, PW.store.get('export:' + id, {}));
    let bar;
    const save = PW.debounce(() => { PW.store.set('opts:' + id, state); PW.store.set('export:' + id, { format: ex.format, quality: ex.quality }); }, 400);
    PW.shell(root, {
      start: true,
      onReady(sh) {
        const draw = PW.rafThrottle(() => { const c = renderCode(Object.assign({}, state, { scale: 1 })); sh.stage.show(c); sh.stage.caption(Math.round(c.width * state.scale) + ' × ' + Math.round(c.height * state.scale) + ' when saved'); if (bar) bar.estimate(); });
        const panel = PW.ui.panel([
          { type: 'textarea', key: 'code', label: 'Code', rows: 8, mono: true },
          { type: 'select', key: 'lang', label: 'Language', options: [['auto', 'Most languages (// comments)'], ['python', 'Python, Ruby, shell, YAML (# comments)'], ['html', 'HTML, XML or JSX'], ['sql', 'SQL'], ['plain', 'Plain text']], hint: 'Colours keywords, text in quotes, numbers and comments. It does not check your code.' },
          { type: 'text', key: 'title', label: 'File name', placeholder: 'Optional' },
          { type: 'seg', key: 'theme', label: 'Theme', options: [['night', 'Night'], ['paper', 'Paper'], ['ocean', 'Ocean'], ['mono', 'Mono']] },
          { type: 'select', key: 'backdrop', label: 'Backdrop', options: [['sunset', 'Sunset'], ['ocean', 'Ocean'], ['grape', 'Grape'], ['mint', 'Mint'], ['sand', 'Sand'], ['none', 'None, just the window']] },
          { type: 'slider', key: 'pad', label: 'Space around', min: 16, max: 160, unit: ' px', reset: 64, when: (s) => s.backdrop !== 'none' },
          { type: 'slider', key: 'fontSize', label: 'Text size', min: 12, max: 32, unit: ' px', reset: 18 },
          { type: 'slider', key: 'width', label: 'Minimum width', min: 0, max: 1600, unit: ' px', reset: 0, fmt: (v) => (v ? v + ' px' : 'Fit the code') },
          { type: 'toggle', key: 'chrome', label: 'Window bar' },
          { type: 'toggle', key: 'numbers', label: 'Line numbers' },
          { type: 'seg', key: 'scale', label: 'Sharpness', options: [[1, '1×'], [2, '2×'], [3, '3×']], hint: '2× looks sharp on phones and in posts.' },
        ], state, (k) => { if (k === 'scale') state.scale = Number(state.scale); save(); draw(); });
        sh.panelBody.appendChild(panel);
        bar = PW.ui.exportBar({ state: ex, formats: ['png', 'jpeg', 'webp'], getCanvas: async () => { await PW.fontsReady('18px "JetBrains Mono"'); return renderCode(state); }, filename: () => (state.title || 'code').replace(/[^\w.-]+/g, '-').replace(/\./g, '-') + '-image', onChange: save });
        sh.footer.appendChild(bar);
        draw(); PW.fontsReady('18px "JetBrains Mono"').then(draw);
      },
    });
    return { load: async () => {}, state };
  }

  if (typeof document !== 'undefined' && PW.addStyle) PW.addStyle('card-kit', `
    .cd-note { color: var(--muted); font-size: 12.5px; margin: 8px 0 0; }
    .cd-lab { display: block; font-size: 12.5px; color: var(--muted); margin-bottom: 4px; }
    .cd-picks { display: grid; gap: 2px; max-height: 300px; overflow: auto; border: 1px solid var(--line); border-radius: 10px; padding: 6px 8px; background: #fff; }
    .cd-picks label { display: grid; grid-template-columns: auto 1fr auto; gap: 8px; align-items: center; font-size: 14px; padding: 4px 0; }
    .cd-picks em { font-style: normal; color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }
    .cd-nav { display: flex; justify-content: space-between; gap: 8px; margin: 10px 0 0; }
  `);

  PW.cardKit = { SIZES, DESIGNS, BASE, renderDesign, renderAvatar, fitImage, renderCode, tokenize, design: mountDesign, avatar: mountAvatar, resizer: mountResizer, code: mountCode, contrast };
})(window.PW);
