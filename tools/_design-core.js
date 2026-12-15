/* Design core: the maths and text work behind the Design tools (colour conversion, palettes, contrast,
 * CSS generators, unit calculators, a CSS formatter, an SVG optimizer and inspector, a font reader and
 * placeholder text). Plain functions with no page access, so they can be tested on their own.
 * Everything runs in this browser; nothing is uploaded. */
(function (PW) {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rnd = (v, d) => { const p = Math.pow(10, d == null ? 2 : d); const r = Math.round(v * p) / p; return Object.is(r, -0) ? 0 : r; };
  const num = (v, d) => String(rnd(v, d));

  /* ================================================================
   * Colour
   * ================================================================ */
  const NAMED = { black: '000000', white: 'ffffff', red: 'ff0000', lime: '00ff00', green: '008000', blue: '0000ff', yellow: 'ffff00', cyan: '00ffff', aqua: '00ffff', magenta: 'ff00ff', fuchsia: 'ff00ff', gray: '808080', grey: '808080', silver: 'c0c0c0', maroon: '800000', olive: '808000', navy: '000080', purple: '800080', teal: '008080', orange: 'ffa500', pink: 'ffc0cb', brown: 'a52a2a', gold: 'ffd700', indigo: '4b0082', violet: 'ee82ee', coral: 'ff7f50', salmon: 'fa8072', tomato: 'ff6347', crimson: 'dc143c', turquoise: '40e0d0', tan: 'd2b48c', beige: 'f5f5dc', ivory: 'fffff0', khaki: 'f0e68c', lavender: 'e6e6fa', plum: 'dda0dd', orchid: 'da70d6', chocolate: 'd2691e', skyblue: '87ceeb', steelblue: '4682b4', royalblue: '4169e1', slategray: '708090', rebeccapurple: '663399', transparent: '00000000' };
  const hexToRgb = (hex) => {
    let s = hex.replace('#', '').trim();
    if (!/^[0-9a-f]+$/i.test(s) || ![3, 4, 6, 8].includes(s.length)) return null;
    if (s.length < 5) s = s.split('').map((c) => c + c).join('');
    return { r: parseInt(s.slice(0, 2), 16), g: parseInt(s.slice(2, 4), 16), b: parseInt(s.slice(4, 6), 16), a: s.length === 8 ? parseInt(s.slice(6, 8), 16) / 255 : 1 };
  };
  const part = (s, max) => { s = s.trim(); if (s === 'none') return 0; return s.endsWith('%') ? parseFloat(s) / 100 * max : parseFloat(s); };
  const alphaOf = (s) => (s == null ? 1 : clamp(s.trim().endsWith('%') ? parseFloat(s) / 100 : parseFloat(s), 0, 1));
  const hueOf = (s) => { s = s.trim(); const v = parseFloat(s); if (/turn$/.test(s)) return v * 360; if (/rad$/.test(s)) return v * 180 / Math.PI; if (/grad$/.test(s)) return v * 0.9; return v; };
  // Accepts hex, rgb(), hsl(), hwb(), oklch(), oklab(), lab-free CSS names. Returns {r,g,b (0-255), a (0-1)} or null.
  function parseColor(str) {
    if (str == null) return null;
    let s = String(str).trim().toLowerCase();
    if (!s) return null;
    if (NAMED[s]) return hexToRgb(NAMED[s]);
    if (/^#?[0-9a-f]{3,8}$/.test(s)) return hexToRgb(s);
    const m = s.match(/^([a-z]+)\((.*)\)$/);
    if (!m) return null;
    const fn = m[1];
    let body = m[2].replace(/,/g, ' ').trim(), alpha = null;
    if (body.includes('/')) { const p = body.split('/'); body = p[0].trim(); alpha = p[1]; }
    const a = body.split(/\s+/).filter(Boolean);
    if (a.length === 4 && alpha == null) alpha = a.pop();
    if (a.length !== 3 || a.some((x) => !/^-?(\d+\.?\d*|\.\d+)(e-?\d+)?(%|deg|rad|turn|grad)?$|^none$/.test(x))) return null;
    let c;
    if (fn === 'rgb' || fn === 'rgba') c = { r: part(a[0], 255), g: part(a[1], 255), b: part(a[2], 255) };
    else if (fn === 'hsl' || fn === 'hsla') c = hslToRgb(hueOf(a[0]), part(a[1], 100), part(a[2], 100));
    else if (fn === 'hwb') c = hwbToRgb(hueOf(a[0]), part(a[1], 100), part(a[2], 100));
    else if (fn === 'oklch') c = oklchToRgb(part(a[0], 1), part(a[1], 0.4), hueOf(a[2]));
    else if (fn === 'oklab') c = oklabToRgb(part(a[0], 1), part(a[1], 0.4), part(a[2], 0.4));
    else return null;
    if ([c.r, c.g, c.b].some((v) => !isFinite(v))) return null;
    return { r: clamp(c.r, 0, 255), g: clamp(c.g, 0, 255), b: clamp(c.b, 0, 255), a: alphaOf(alpha) };
  }
  const h2 = (v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
  const toHex = (c, withAlpha) => '#' + h2(c.r) + h2(c.g) + h2(c.b) + (withAlpha && c.a < 1 ? h2(c.a * 255) : '');
  function rgbToHsl(c) {
    const r = c.r / 255, g = c.g / 255, b = c.b / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let hh = 0; const l = (mx + mn) / 2, s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    if (d) hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    hh *= 60; if (hh < 0) hh += 360;
    return { h: hh, s: s * 100, l: l * 100 };
  }
  function hslToRgb(hh, s, l) {
    hh = ((hh % 360) + 360) % 360; s = clamp(s, 0, 100) / 100; l = clamp(l, 0, 100) / 100;
    const k = (n) => (n + hh / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
    return { r: f(0) * 255, g: f(8) * 255, b: f(4) * 255 };
  }
  function hwbToRgb(hh, w, bl) {
    w /= 100; bl /= 100; if (w + bl >= 1) { const g = w / (w + bl) * 255; return { r: g, g, b: g }; }
    const c = hslToRgb(hh, 100, 50), f = (v) => (v / 255 * (1 - w - bl) + w) * 255;
    return { r: f(c.r), g: f(c.g), b: f(c.b) };
  }
  const rgbToHwb = (c) => { const hsl = rgbToHsl(c); return { h: hsl.h, w: Math.min(c.r, c.g, c.b) / 2.55, b: 100 - Math.max(c.r, c.g, c.b) / 2.55 }; };
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const delin = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  function rgbToOklab(c) {
    const r = lin(c.r), g = lin(c.g), b = lin(c.b);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return { L: 0.2104542553 * l + 0.793661785 * m - 0.0040720468 * s, a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s };
  }
  function oklabLinear(L, a, b) {
    const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3), m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3), s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  }
  const oklabToRgb = (L, a, b) => { const v = oklabLinear(L, a, b); return { r: delin(v[0]), g: delin(v[1]), b: delin(v[2]) }; };
  const rgbToOklch = (c) => { const o = rgbToOklab(c), C = Math.hypot(o.a, o.b); let H = Math.atan2(o.b, o.a) * 180 / Math.PI; if (H < 0) H += 360; return { L: o.L, C, H: C < 0.0002 ? 0 : H }; };
  const inGamut = (L, C, H) => { const r = H * Math.PI / 180, v = oklabLinear(L, C * Math.cos(r), C * Math.sin(r)); return v.every((x) => x >= -0.0001 && x <= 1.0001); };
  // OKLCH to sRGB, lowering chroma until the colour fits on screen.
  function oklchToRgb(L, C, H) {
    L = clamp(L, 0, 1); C = Math.max(0, C);
    if (!inGamut(L, C, H)) { let lo = 0, hi = C; for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (inGamut(L, mid, H)) lo = mid; else hi = mid; } C = lo; }
    const r = H * Math.PI / 180, c = oklabToRgb(L, C * Math.cos(r), C * Math.sin(r));
    return { r: clamp(c.r, 0, 255), g: clamp(c.g, 0, 255), b: clamp(c.b, 0, 255) };
  }
  function rgbToCmyk(c) {
    const r = c.r / 255, g = c.g / 255, b = c.b / 255, k = 1 - Math.max(r, g, b);
    if (k >= 1) return { c: 0, m: 0, y: 0, k: 100 };
    return { c: (1 - r - k) / (1 - k) * 100, m: (1 - g - k) / (1 - k) * 100, y: (1 - b - k) / (1 - k) * 100, k: k * 100 };
  }
  const aStr = (c) => (c.a < 1 ? ' / ' + num(c.a, 3) : '');
  function formats(c) {
    const hsl = rgbToHsl(c), hwb = rgbToHwb(c), lch = rgbToOklch(c), lab = rgbToOklab(c), k = rgbToCmyk(c);
    const R = Math.round;
    return [
      ['HEX', toHex(c, true)],
      ['RGB', c.a < 1 ? `rgb(${R(c.r)} ${R(c.g)} ${R(c.b)}${aStr(c)})` : `rgb(${R(c.r)}, ${R(c.g)}, ${R(c.b)})`],
      ['HSL', c.a < 1 ? `hsl(${num(hsl.h, 1)} ${num(hsl.s, 1)}% ${num(hsl.l, 1)}%${aStr(c)})` : `hsl(${num(hsl.h, 1)}, ${num(hsl.s, 1)}%, ${num(hsl.l, 1)}%)`],
      ['HWB', `hwb(${num(hwb.h, 1)} ${num(hwb.w, 1)}% ${num(hwb.b, 1)}%${aStr(c)})`],
      ['OKLCH', `oklch(${num(lch.L * 100, 2)}% ${num(lch.C, 4)} ${num(lch.H, 2)}${aStr(c)})`],
      ['OKLab', `oklab(${num(lab.L * 100, 2)}% ${num(lab.a, 4)} ${num(lab.b, 4)}${aStr(c)})`],
      ['CMYK', `cmyk(${R(k.c)}%, ${R(k.m)}%, ${R(k.y)}%, ${R(k.k)}%)`],
      ['Swift', `Color(red: ${num(c.r / 255, 3)}, green: ${num(c.g / 255, 3)}, blue: ${num(c.b / 255, 3)}${c.a < 1 ? ', opacity: ' + num(c.a, 3) : ''})`],
      ['Android', '#' + (c.a < 1 ? h2(c.a * 255) : 'ff') + toHex(c).slice(1)],
    ];
  }
  const luminance = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
  // Puts a see-through colour over a solid one.
  const over = (fg, bg) => (fg.a >= 1 ? fg : { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
  function contrast(fg, bg) { const f = over(fg, bg), a = luminance(f), b = luminance(bg); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); }
  const grade = (ratio) => ({ aaNormal: ratio >= 4.5, aaLarge: ratio >= 3, aaaNormal: ratio >= 7, aaaLarge: ratio >= 4.5, ui: ratio >= 3 });
  // Nearest colour to fg (same hue, changed lightness) that reaches the target ratio on bg.
  function fixContrast(fg, bg, target) {
    if (contrast(fg, bg) >= target) return toHex(fg);
    const lch = rgbToOklch(fg);
    let best = null;
    for (const dir of [-1, 1]) {
      for (let L = lch.L; L >= 0 && L <= 1; L += dir * 0.005) {
        const c = parseColor(toHex(oklchToRgb(L, lch.C, lch.H)));
        if (contrast(c, bg) >= target) { const d = Math.abs(L - lch.L); if (!best || d < best.d) best = { d, c }; break; }
      }
    }
    return best ? toHex(best.c) : null;
  }
  const mixRgb = (a, b, t) => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t, a: 1 });
  const textOn = (c) => (contrast({ r: 255, g: 255, b: 255, a: 1 }, c) >= contrast({ r: 17, g: 17, b: 17, a: 1 }, c) ? '#ffffff' : '#111111');

  /* ---------- palettes ---------- */
  const SCHEMES = {
    complementary: { name: 'Complementary', hues: [0, 180] },
    analogous: { name: 'Analogous', hues: [-60, -30, 0, 30, 60] },
    triadic: { name: 'Triadic', hues: [0, 120, 240] },
    split: { name: 'Split complementary', hues: [0, 150, 210] },
    tetradic: { name: 'Tetradic (square)', hues: [0, 90, 180, 270] },
    monochrome: { name: 'Monochrome', hues: null },
    shades: { name: 'Shades 50 to 950', hues: null },
  };
  const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
  const STEP_L = [0.975, 0.94, 0.885, 0.81, 0.72, 0.635, 0.55, 0.47, 0.39, 0.32, 0.25];
  function palette(base, scheme) {
    const c = parseColor(base); if (!c) throw new Error('That colour was not understood. Try a hex code like #3b82f6.');
    const lch = rgbToOklch(c), sch = SCHEMES[scheme] || SCHEMES.complementary;
    const mk = (L, C, H, name) => { const rgb = Object.assign(oklchToRgb(L, C, ((H % 360) + 360) % 360), { a: 1 }); return { hex: toHex(rgb), name }; };
    if (scheme === 'shades') return STEPS.map((s, i) => mk(STEP_L[i], lch.C * (1 - Math.pow(Math.abs(i - 5) / 6, 2) * 0.75), lch.H, String(s)));
    if (scheme === 'monochrome') return [0.92, 0.8, 0.66, 0.52, 0.38, 0.26].map((L, i) => mk(L, lch.C * (i === 0 ? 0.35 : 1), lch.H, String(i + 1)));
    return sch.hues.map((d, i) => d === 0 ? { hex: toHex(c), name: 'base' } : mk(lch.L, lch.C, lch.H + d, String(i + 1)));
  }
  function paletteExport(list, fmt, prefix) {
    const key = (s) => (prefix || 'color') + '-' + s;
    if (fmt === 'json') return JSON.stringify(Object.fromEntries(list.map((x) => [x.name, x.hex])), null, 2);
    if (fmt === 'tailwind') return `colors: {\n  '${prefix || 'brand'}': {\n${list.map((x) => `    '${x.name}': '${x.hex}',`).join('\n')}\n  },\n}`;
    if (fmt === 'scss') return list.map((x) => `$${key(x.name)}: ${x.hex};`).join('\n');
    if (fmt === 'hex') return list.map((x) => x.hex).join('\n');
    return `:root {\n${list.map((x) => `  --${key(x.name)}: ${x.hex};`).join('\n')}\n}`;
  }

  /* ================================================================
   * CSS generators
   * ================================================================ */
  const px = (v) => (v === 0 ? '0' : num(v, 2) + 'px');
  const rgba = (hex, op) => { const c = parseColor(hex) || { r: 0, g: 0, b: 0 }; return op >= 1 ? toHex(c) : `rgba(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)}, ${num(op, 2)})`; };
  function gradient(o) {
    const n = clamp(o.count | 0 || 2, 2, 5), stops = [];
    for (let i = 1; i <= n; i++) stops.push(o['c' + i] + (o.positions ? ' ' + clamp(+o['p' + i] || 0, 0, 100) + '%' : ''));
    const s = stops.join(', ');
    if (o.type === 'radial') return `radial-gradient(${o.shape === 'ellipse' ? 'ellipse' : 'circle'} at ${o.at || 'center'}, ${s})`;
    if (o.type === 'conic') return `conic-gradient(from ${o.angle | 0}deg at ${o.at || 'center'}, ${s})`;
    return `${o.repeat ? 'repeating-' : ''}linear-gradient(${o.angle | 0}deg, ${s})`;
  }
  // Layered shadows: each layer doubles the offset and blur of the one before, for a softer, more natural look.
  function boxShadow(o) {
    const layers = clamp(o.layers | 0 || 1, 1, 6), out = [];
    for (let i = 0; i < layers; i++) {
      const f = layers === 1 ? 1 : Math.pow(2, i) / Math.pow(2, layers - 1);
      out.push(`${o.inset ? 'inset ' : ''}${px(o.x * f)} ${px(o.y * f)} ${px(o.blur * f)} ${px(o.spread * (layers === 1 ? 1 : f))} ${rgba(o.color, layers === 1 ? o.opacity / 100 : o.opacity / 100 / Math.sqrt(layers))}`);
    }
    return out.join(',\n    ');
  }
  function borderRadius(o) {
    const u = o.unit || 'px', v = (x) => (x === 0 ? '0' : x + u);
    if (o.linked) return v(o.tl);
    const a = [o.tl, o.tr, o.br, o.bl];
    if (a.every((x) => x === a[0])) return v(a[0]);
    if (a[0] === a[2] && a[1] === a[3]) return v(a[0]) + ' ' + v(a[1]);
    if (a[1] === a[3]) return [a[0], a[1], a[2]].map(v).join(' ');
    return a.map(v).join(' ');
  }
  const TEXT_SHADOW_STYLES = { custom: 'Your settings', soft: 'Soft drop', neon: 'Neon glow', long: 'Long shadow', outline: 'Outline', retro: 'Retro 3D', lifted: 'Lifted' };
  function textShadow(o) {
    const col = (op) => rgba(o.color, op == null ? o.opacity / 100 : op);
    switch (o.style) {
      case 'soft': return `0 2px 4px ${col(0.25)}, 0 8px 16px ${col(0.15)}`;
      case 'neon': return `0 0 4px #fff, 0 0 10px ${col(1)}, 0 0 20px ${col(1)}, 0 0 40px ${col(0.8)}, 0 0 80px ${col(0.6)}`;
      case 'long': return Array.from({ length: clamp(o.blur | 0 || 12, 4, 40) }, (_, i) => `${i + 1}px ${i + 1}px 0 ${col(o.opacity / 100)}`).join(', ');
      case 'outline': { const w = Math.max(1, o.x | 0 || 2); return [[-w, -w], [w, -w], [-w, w], [w, w], [0, -w], [0, w], [-w, 0], [w, 0]].map(([a, b]) => `${a}px ${b}px 0 ${col(1)}`).join(', '); }
      case 'retro': return `3px 3px 0 ${col(1)}, 6px 6px 0 ${rgba(o.color2 || '#000000', 1)}`;
      case 'lifted': return `0 1px 0 ${col(0.4)}, 0 2px 0 ${col(0.35)}, 0 3px 0 ${col(0.3)}, 0 4px 0 ${col(0.25)}, 0 10px 12px ${col(0.3)}`;
      default: return `${px(o.x)} ${px(o.y)} ${px(o.blur)} ${col()}`;
    }
  }
  function glass(o) {
    return [
      ['background', rgba(o.tint, o.opacity / 100)],
      ['border-radius', px(o.radius)],
      ['border', `1px solid ${rgba('#ffffff', o.border / 100)}`],
      ['box-shadow', `0 8px 32px ${rgba('#1f2687', o.shadow / 100)}`],
      ['-webkit-backdrop-filter', `blur(${o.blur}px) saturate(${o.saturate}%)`],
      ['backdrop-filter', `blur(${o.blur}px) saturate(${o.saturate}%)`],
    ];
  }
  const shift = (hex, amt) => { const c = parseColor(hex) || { r: 200, g: 200, b: 200 }; const l = rgbToOklch(c); return toHex(Object.assign(oklchToRgb(clamp(l.L + amt, 0, 1), l.C, l.H), { a: 1 })); };
  const NEU_DIRS = { 'top-left': [1, 1], 'top-right': [-1, 1], 'bottom-right': [-1, -1], 'bottom-left': [1, -1] };
  function neumorph(o) {
    const [dx, dy] = NEU_DIRS[o.light] || NEU_DIRS['top-left'], d = o.distance, b = o.blur, k = o.intensity / 100;
    const dark = shift(o.color, -0.12 * k * 2), light = shift(o.color, 0.12 * k * 2);
    const sh = (ins) => `${ins}${px(dx * d)} ${px(dy * d)} ${px(b)} ${dark}, ${ins}${px(-dx * d)} ${px(-dy * d)} ${px(b)} ${light}`;
    let bg = o.color;
    if (o.shape === 'concave') bg = `linear-gradient(${dx > 0 ? (dy > 0 ? 145 : 45) : dy > 0 ? 225 : 315}deg, ${shift(o.color, -0.04)}, ${shift(o.color, 0.04)})`;
    if (o.shape === 'convex') bg = `linear-gradient(${dx > 0 ? (dy > 0 ? 145 : 45) : dy > 0 ? 225 : 315}deg, ${shift(o.color, 0.04)}, ${shift(o.color, -0.04)})`;
    return { dark, light, decls: [['border-radius', px(o.radius)], ['background', bg], ['box-shadow', sh(o.shape === 'pressed' ? 'inset ' : '')]] };
  }
  function brutal(o) {
    return [['background', o.bg], ['color', textOn(parseColor(o.bg) || { r: 255, g: 255, b: 255 })], ['border', `${o.border}px solid ${o.ink}`], ['border-radius', px(o.radius)], ['box-shadow', `${px(o.sx)} ${px(o.sy)} 0 ${o.shadow}`], ['font-weight', '800']];
  }
  function button(o) {
    const fg = o.text === 'auto' || !o.text ? textOn(parseColor(o.bg) || { r: 0, g: 0, b: 0 }) : o.text;
    const hover = o.hoverBg || shift(o.bg, -0.08);
    const base = [['display', 'inline-flex'], ['align-items', 'center'], ['justify-content', 'center'], ['gap', '8px'], ['padding', `${px(o.py)} ${px(o.px)}`], ['font', `${o.weight} ${px(o.size)}/1.2 system-ui, -apple-system, sans-serif`],
      ['color', fg], ['background', o.gradient ? `linear-gradient(135deg, ${shift(o.bg, 0.08)}, ${o.bg})` : o.bg], ['border', o.border ? `${o.border}px solid ${o.borderColor}` : '0'], ['border-radius', px(o.radius)],
      ['box-shadow', o.shadow ? `0 ${Math.round(o.shadow / 3)}px ${o.shadow}px ${rgba(o.bg, 0.35)}` : 'none'], ['cursor', 'pointer'], ['text-decoration', 'none'], ['transition', 'transform .15s ease, background-color .15s ease, box-shadow .15s ease']];
    const hov = [['background', o.gradient ? `linear-gradient(135deg, ${shift(hover, 0.08)}, ${hover})` : hover]];
    if (o.lift) hov.push(['transform', 'translateY(-2px)']);
    return { base, hover: hov, active: [['transform', 'translateY(0) scale(.98)']], focus: [['outline', `3px solid ${rgba(o.bg, 0.45)}`], ['outline-offset', '2px']] };
  }
  const rule = (sel, decls) => `${sel} {\n${decls.map(([k, v]) => `  ${k}: ${v};`).join('\n')}\n}`;
  // A seeded random number generator, so the same seed always draws the same blob.
  function seeded(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function blobRadius(seed, randomness) {
    const r = seeded(seed), v = () => Math.round(50 + (r() - 0.5) * randomness * 0.8);
    const a = v(), b = v(), c = v(), d = v();
    return `${a}% ${100 - a}% ${b}% ${100 - b}% / ${c}% ${d}% ${100 - d}% ${100 - c}%`;
  }
  function blobPath(seed, points, randomness, size) {
    const r = seeded(seed), n = clamp(points | 0, 3, 16), cx = size / 2, R = size * 0.38, pts = [];
    for (let i = 0; i < n; i++) { const ang = (i / n) * Math.PI * 2, rad = R * (1 - randomness / 100 * 0.45 * r()) + R * randomness / 100 * 0.15; pts.push([cx + Math.cos(ang) * rad, cx + Math.sin(ang) * rad]); }
    // Closed Catmull-Rom spline through the points, as cubic Bézier curves.
    let d = `M${num(pts[0][0], 1)},${num(pts[0][1], 1)}`;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += `C${num(c1[0], 1)},${num(c1[1], 1)} ${num(c2[0], 1)},${num(c2[1], 1)} ${num(p2[0], 1)},${num(p2[1], 1)}`;
    }
    return d + 'Z';
  }
  function noiseSvg(o) {
    return `<svg xmlns='http://www.w3.org/2000/svg' width='${o.size}' height='${o.size}'><filter id='n'><feTurbulence type='${o.type === 'turbulence' ? 'turbulence' : 'fractalNoise'}' baseFrequency='${num(o.freq / 100, 3)}' numOctaves='${o.octaves}' seed='${o.seed}' stitchTiles='stitch'/>${o.mono ? "<feColorMatrix type='saturate' values='0'/>" : ''}</filter><rect width='100%' height='100%' filter='url(#n)' opacity='${num(o.opacity / 100, 2)}'/></svg>`;
  }
  const svgUrl = (svg) => `url("data:image/svg+xml,${svg.replace(/"/g, "'").replace(/[\r\n%#()<>?[\\\]^`{|}]/g, encodeURIComponent)}")`;

  /* ---------- sizes and units ---------- */
  // Fluid value between two screen widths: clamp(min, intercept + slope * 100vw, max).
  function fluid(minSize, maxSize, minVw, maxVw, root, unit) {
    root = root || 16;
    if (maxVw <= minVw) throw new Error('The largest screen width must be bigger than the smallest.');
    const slope = (maxSize - minSize) / (maxVw - minVw), icept = minSize - slope * minVw;
    const u = (v) => (unit === 'px' ? num(v, 2) + 'px' : num(v / root, 4) + 'rem');
    const lo = Math.min(minSize, maxSize), hi = Math.max(minSize, maxSize);
    const pref = `${u(icept)} + ${num(slope * 100, 4)}vw`.replace('+ -', '- ');
    return { css: `clamp(${u(lo)}, ${pref}, ${u(hi)})`, slope, icept, at: (w) => clamp(icept + slope * w, lo, hi) };
  }
  const RATIOS = [[1.067, 'Minor second'], [1.125, 'Major second'], [1.2, 'Minor third'], [1.25, 'Major third'], [1.333, 'Perfect fourth'], [1.414, 'Augmented fourth'], [1.5, 'Perfect fifth'], [1.618, 'Golden ratio']];
  const SCALE_NAMES = { '-3': 'xs', '-2': 'sm', '-1': 'base-1', 0: 'base', 1: 'lg', 2: 'xl', 3: '2xl', 4: '3xl', 5: '4xl', 6: '5xl', 7: '6xl', 8: '7xl' };
  function typeScale(base, ratio, up, down) {
    const out = [];
    for (let i = up; i >= -down; i--) out.push({ step: i, size: base * Math.pow(ratio, i), name: i === 0 ? 'base' : i > 0 ? (i === 1 ? 'lg' : i === 2 ? 'xl' : i - 1 + 'xl') : i === -1 ? 'sm' : i === -2 ? 'xs' : Math.abs(i + 1) + 'xs' });
    return out;
  }
  const SPACE_NAMES = ['3xs', '2xs', 'xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl', '7xl', '8xl', '9xl', '10xl'];
  function spacing(base, mode, steps) {
    steps = clamp(steps | 0, 3, 16);
    let vals;
    if (mode === 'linear') vals = Array.from({ length: steps }, (_, i) => base * (i + 1));
    else if (mode === 'fib') { vals = [base, base * 2]; while (vals.length < steps) vals.push(vals[vals.length - 1] + vals[vals.length - 2]); }
    else if (mode === 'golden') vals = Array.from({ length: steps }, (_, i) => base * Math.pow(1.618, i - 2));
    else if (mode === 'tshirt') vals = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64].slice(0, steps).map((m) => base * m);
    else vals = Array.from({ length: steps }, (_, i) => base * Math.pow(2, i - 2));
    const off = Math.max(0, 4 - Math.round(steps / 3));
    return vals.map((v, i) => ({ name: SPACE_NAMES[clamp(i + off, 0, SPACE_NAMES.length - 1)] || 'step-' + i, px: v }));
  }
  const pxToRem = (v, root) => v / (root || 16);
  // Swaps every px value in a stylesheet for rem (leaves 1px hairlines alone if asked).
  function convertCssPx(css, root, keepHairline) {
    return css.replace(/(-?\d*\.?\d+)px\b/g, (m, v) => { const n = parseFloat(v); if (keepHairline && Math.abs(n) <= 1) return m; return n === 0 ? '0' : num(n / root, 4) + 'rem'; });
  }
  function gridCalc(o) {
    const cols = clamp(o.columns | 0, 1, 48), inner = o.width - 2 * o.margin, col = (inner - (cols - 1) * o.gutter) / cols;
    if (col <= 0) throw new Error('The gutters and margins are wider than the container. Make them smaller or the container wider.');
    const spans = Array.from({ length: cols }, (_, i) => ({ span: i + 1, px: col * (i + 1) + o.gutter * i, pct: (col * (i + 1) + o.gutter * i) / inner * 100 }));
    const css = rule('.container', [['max-width', px(o.width)], ['margin-inline', 'auto'], ['padding-inline', px(o.margin)], ['box-sizing', 'border-box']]) + '\n\n' +
      rule('.grid', [['display', 'grid'], ['grid-template-columns', `repeat(${cols}, minmax(0, 1fr))`], ['column-gap', px(o.gutter)]]) + '\n\n.span-6 { grid-column: span 6; }';
    return { col, inner, spans, css };
  }
  const gcd = (a, b) => { a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b)); while (b) [a, b] = [b, a % b]; return a || 1; };
  function ratioOf(w, h) {
    if (!(w > 0 && h > 0)) throw new Error('Width and height must both be above 0.');
    const g = gcd(w, h); let rw = Math.round(w) / g, rh = Math.round(h) / g;
    const common = [[1, 1], [4, 3], [3, 2], [16, 10], [16, 9], [21, 9], [5, 4], [2, 3], [3, 4], [9, 16], [4, 5], [2, 1], [1.91, 1], [32, 9]];
    let near = null;
    for (const [a, b] of common) { const d = Math.abs(a / b - w / h) / (w / h); if (d < 0.02 && (!near || d < near.d)) near = { d, label: a + ':' + b }; }
    return { w: rw, h: rh, label: rw + ':' + rh, decimal: w / h, near: near && near.label !== rw + ':' + rh ? near.label : null };
  }
  function screenPpi(w, h, diag) {
    if (!(w > 0 && h > 0 && diag > 0)) throw new Error('Enter the screen width, height and size, all above 0.');
    const ppi = Math.hypot(w, h) / diag, wi = diag * w / Math.hypot(w, h), hi = diag * h / Math.hypot(w, h);
    return { ppi, pitch: 25.4 / ppi, widthIn: wi, heightIn: hi, megapixels: w * h / 1e6 };
  }
  const PHI = (1 + Math.sqrt(5)) / 2;

  /* ---------- CSS formatter ---------- */
  function tokenizeCss(src) {
    const out = []; let i = 0, buf = '', depth = 0;
    const flush = () => { if (buf.trim()) out.push({ t: 'text', v: buf }); buf = ''; };
    while (i < src.length) {
      const c = src[i];
      if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2), end = e < 0 ? src.length : e + 2; if (depth) { buf += src.slice(i, end); } else { flush(); out.push({ t: 'comment', v: src.slice(i, end) }); } i = end; continue; }
      if (c === '"' || c === "'") { let j = i + 1; while (j < src.length && src[j] !== c) { if (src[j] === '\\') j++; if (src[j] === '\n') break; j++; } buf += src.slice(i, j + 1); i = j + 1; continue; }
      if (c === '(') depth++; else if (c === ')') depth = Math.max(0, depth - 1);
      if (!depth && (c === '{' || c === '}' || c === ';')) { flush(); out.push({ t: c }); i++; continue; }
      buf += c; i++;
    }
    flush();
    return out;
  }
  // Collapses runs of spaces outside strings.
  const squash = (s) => s.replace(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|\s+/g, (m, q) => q || ' ').trim();
  function decl(s, min) {
    s = squash(s);
    if (/^@|^--/.test(s)) { const i = s.indexOf(':'); return s.startsWith('--') && i > 0 ? s.slice(0, i).trim() + ':' + (min ? '' : ' ') + s.slice(i + 1).trim() : s; }
    const i = s.indexOf(':'); if (i < 0) return s;
    let v = s.slice(i + 1).trim();
    if (min) v = v.replace(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|\s*,\s*/g, (m, q) => q || ',').replace(/\s*!important/i, '!important');
    if (!min) v = v.replace(/\s*!important/i, ' !important');
    return s.slice(0, i).trim() + ':' + (min ? '' : ' ') + v;
  }
  function selector(s, min) {
    s = squash(s);
    if (s.startsWith('@')) return s;
    if (min) return s.replace(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|\s*([,>~+])\s*/g, (m, q, op) => q || op);
    return s.replace(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|\s*([>~+])\s*/g, (m, q, op) => q || ' ' + op + ' ').replace(/\s*,\s*(?![^(]*\))/g, ',\n');
  }
  function formatCss(src, o) {
    o = o || {};
    const toks = tokenizeCss(String(src)), ind = o.indent === 'tab' ? '\t' : ' '.repeat(+o.indent || 2), min = !!o.minify;
    let out = '', level = 0, open = 0;
    const pad = () => ind.repeat(level);
    for (let k = 0; k < toks.length; k++) {
      const t = toks[k], next = toks[k + 1];
      if (t.t === 'comment') { if (min ? !t.v.startsWith('/*!') : o.comments === false) continue; out += min ? t.v : pad() + t.v.trim() + '\n'; }
      else if (t.t === 'text' && next && next.t === '{') { const sel = selector(t.v, min); out += min ? sel + '{' : pad() + sel.replace(/\n/g, '\n' + pad()) + ' {\n'; level++; open++; k++; }
      else if (t.t === '{') { out += min ? '{' : pad() + '{\n'; level++; open++; }
      else if (t.t === 'text') { const d = decl(t.v, min), after = next && next.t === ';' ? toks[k + 2] : next, last = !after || after.t === '}'; out += min ? d + (last && level ? '' : ';') : pad() + d + ';\n'; if (next && next.t === ';') k++; }
      else if (t.t === '}') { if (!open) continue; level--; open--; out += min ? '}' : pad() + '}\n' + (level === 0 ? '\n' : ''); }
    }
    if (open) throw new Error('A { has no matching }. Check the end of your stylesheet.');
    return min ? out : out.replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  /* ================================================================
   * SVG: a small XML reader that keeps text exactly as written
   * ================================================================ */
  function parseXml(src) {
    const root = { type: 'root', children: [] }, stack = [root]; let i = 0;
    const top = () => stack[stack.length - 1];
    const fail = (msg) => { const line = src.slice(0, i).split('\n').length; throw new Error(msg + ' (line ' + line + ').'); };
    while (i < src.length) {
      if (src.startsWith('<!--', i)) { const e = src.indexOf('-->', i); if (e < 0) fail('A comment is not closed'); top().children.push({ type: 'comment', value: src.slice(i + 4, e) }); i = e + 3; }
      else if (src.startsWith('<![CDATA[', i)) { const e = src.indexOf(']]>', i); if (e < 0) fail('A CDATA block is not closed'); top().children.push({ type: 'cdata', value: src.slice(i + 9, e) }); i = e + 3; }
      else if (src.startsWith('<?', i)) { const e = src.indexOf('?>', i); if (e < 0) fail('A <? line is not closed'); top().children.push({ type: 'pi', value: src.slice(i, e + 2) }); i = e + 2; }
      else if (src.startsWith('<!', i)) { let d = 0, j = i; for (; j < src.length; j++) { if (src[j] === '[') d++; else if (src[j] === ']') d--; else if (src[j] === '>' && d <= 0) break; } top().children.push({ type: 'doctype', value: src.slice(i, j + 1) }); i = j + 1; }
      else if (src.startsWith('</', i)) {
        const e = src.indexOf('>', i), name = src.slice(i + 2, e).trim();
        if (top().name !== name) fail('</' + name + '> does not match the open <' + (top().name || 'nothing') + '>');
        stack.pop(); i = e + 1;
      } else if (src[i] === '<') {
        const m = /^<([A-Za-z_][\w:.-]*)/.exec(src.slice(i, i + 200)); if (!m) fail('Unexpected <');
        const el = { type: 'el', name: m[1], attrs: [], children: [] }; i += m[0].length;
        for (;;) {
          while (/\s/.test(src[i])) i++;
          if (src[i] === '/' && src[i + 1] === '>') { i += 2; top().children.push(el); break; }
          if (src[i] === '>') { i++; top().children.push(el); stack.push(el); break; }
          const am = /^([^\s=/>]+)\s*=\s*("([^"]*)"|'([^']*)')/.exec(src.slice(i, i + 200000));
          if (!am) fail('An attribute on <' + el.name + '> is not written right');
          el.attrs.push([am[1], am[3] != null ? am[3] : am[4]]); i += am[0].length;
        }
      } else { const e = src.indexOf('<', i), end = e < 0 ? src.length : e; top().children.push({ type: 'text', value: src.slice(i, end) }); i = end; }
    }
    if (stack.length > 1) fail('<' + top().name + '> is never closed');
    const svg = root.children.find((n) => n.type === 'el');
    if (!svg || svg.name.replace(/^.*:/, '') !== 'svg') throw new Error('This does not look like an SVG. It should start with <svg.');
    return root;
  }
  const attr = (el, k) => { const a = el.attrs.find((x) => x[0] === k); return a ? a[1] : null; };
  const escA = (v) => v.replace(/&(?![a-zA-Z]+;|#\d+;|#x[0-9a-fA-F]+;)/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  function serialize(node, pretty, depth) {
    depth = depth || 0;
    const ind = pretty ? '  '.repeat(depth) : '', nl = pretty ? '\n' : '';
    if (node.type === 'root') return node.children.map((c) => serialize(c, pretty, 0)).filter((s) => s !== '').join(nl) + (pretty ? '\n' : '');
    if (node.type === 'text') return pretty ? (node.value.trim() ? ind + node.value.trim() : '') : node.value;
    if (node.type === 'comment') return ind + '<!--' + node.value + '-->';
    if (node.type === 'cdata') return ind + '<![CDATA[' + node.value + ']]>';
    if (node.type === 'pi' || node.type === 'doctype') return ind + node.value;
    const open = '<' + node.name + node.attrs.map(([k, v]) => ' ' + k + '="' + escA(v) + '"').join('');
    if (!node.children.length) return ind + open + '/>';
    const mixed = node.children.some((c) => c.type === 'text' && c.value.trim()) || /^(text|tspan|style|script|title|desc|textPath)$/.test(node.name);
    if (!pretty || mixed) return ind + open + '>' + node.children.map((c) => serialize(c, false)).join('') + '</' + node.name + '>';
    return ind + open + '>' + nl + node.children.map((c) => serialize(c, pretty, depth + 1)).filter((s) => s !== '').join(nl) + nl + ind + '</' + node.name + '>';
  }
  const walk = (n, fn, parent) => { fn(n, parent); (n.children || []).slice().forEach((c) => walk(c, fn, n)); };
  const NUM_RE = /-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
  const shortNum = (v, p) => { let s = String(rnd(+v, p)); if (s.includes('e')) s = (+s).toFixed(p).replace(/\.?0+$/, ''); return s.replace(/^(-?)0\./, '$1.'); };
  function minifyPath(d, p) {
    const toks = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) || [];
    let out = '', prev = null;
    for (const t of toks) {
      if (/[a-zA-Z]/.test(t)) { out += t; prev = null; continue; }
      const s = shortNum(t, p);
      if (prev != null && !(s[0] === '-' || (s[0] === '.' && prev.includes('.')))) out += ' ';
      out += s; prev = s;
    }
    return out;
  }
  const EDITOR_NS = /^(inkscape|sodipodi|sketch|i|x|a|graph|figma|serif|bx|vectornator|krita|ns\d+):/;
  const GEOM = new Set(['x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'stroke-width', 'dx', 'dy', 'fx', 'fy', 'offset', 'font-size', 'stroke-dashoffset']);
  function optimizeSvg(src, o) {
    o = Object.assign({ comments: true, metadata: true, editor: true, titles: false, emptyGroups: true, unusedIds: true, precision: 3, whitespace: true, xmlDecl: true }, o || {});
    const before = String(src), root = parseXml(before), p = clamp(o.precision | 0, 0, 8), log = {};
    const note = (k) => { log[k] = (log[k] || 0) + 1; };
    // Which ids are used by something else (gradients, clip paths, <use>, CSS).
    const used = new Set();
    walk(root, (n) => {
      if (n.type === 'el') n.attrs.forEach(([k, v]) => { if (/href$/.test(k) && v.startsWith('#')) used.add(v.slice(1)); (v.match(/url\(\s*['"]?#([^)'"\s]+)/g) || []).forEach((u) => used.add(u.replace(/url\(\s*['"]?#/, ''))); });
      if ((n.type === 'text' || n.type === 'cdata')) (n.value.match(/#[\w-]+/g) || []).forEach((u) => used.add(u.slice(1)));
    });
    walk(root, (n, parent) => {
      if (!parent) return;
      const drop = () => { parent.children.splice(parent.children.indexOf(n), 1); };
      if (n.type === 'comment' && o.comments && !n.value.startsWith('!')) { drop(); note('comments'); return; }
      if ((n.type === 'pi' || n.type === 'doctype') && o.xmlDecl) { drop(); note('XML and doctype lines'); return; }
      if (n.type === 'text' && o.whitespace && !n.value.trim() && !(parent.name && /^(text|tspan|textPath)$/.test(parent.name))) { drop(); return; }
      if (n.type !== 'el') return;
      if (o.metadata && n.name === 'metadata') { drop(); note('metadata blocks'); return; }
      if (o.titles && (n.name === 'title' || n.name === 'desc')) { drop(); note('titles and descriptions'); return; }
      if (o.editor && EDITOR_NS.test(n.name)) { drop(); note('editor-only elements'); return; }
      n.attrs = n.attrs.filter(([k, v]) => {
        if (o.editor && (EDITOR_NS.test(k) || /^xmlns:(inkscape|sodipodi|sketch|i|x|a|graph|figma|serif|bx|vectornator|krita|ns\d+)$/.test(k) || k === 'data-name' || k === 'xml:space' || k === 'enable-background')) { note('editor-only attributes'); return false; }
        if (o.editor && n.name === 'svg' && (k === 'version' || k === 'baseProfile' || (k === 'x' && v === '0') || (k === 'y' && v === '0') || (k === 'style' && /^\s*enable-background[^;]*;?\s*$/.test(v)))) { note('unneeded root attributes'); return false; }
        if (o.unusedIds && k === 'id' && !used.has(v) && !/^(symbol|marker|clipPath|mask|pattern|filter|linearGradient|radialGradient)$/.test(n.name)) { note('unused ids'); return false; }
        return true;
      });
      for (const a of n.attrs) {
        const [k, v] = a;
        if (k === 'd') a[1] = minifyPath(v, p);
        else if (k === 'points' || k === 'transform' || k === 'viewBox' || GEOM.has(k)) a[1] = v.replace(NUM_RE, (m) => (k === 'viewBox' ? String(rnd(+m, Math.max(p, 2))) : shortNum(m, p))).replace(/\s+/g, ' ').trim();
        else if (k === 'style') a[1] = v.replace(/\s*([:;])\s*/g, '$1').replace(/;$/, '').trim();
      }
    });
    if (o.emptyGroups) {
      let changed = true;
      while (changed) {
        changed = false;
        walk(root, (n, parent) => {
          if (!parent || n.type !== 'el') return;
          if ((n.name === 'g' || n.name === 'defs') && !n.children.length) { parent.children.splice(parent.children.indexOf(n), 1); note('empty groups'); changed = true; }
          else if (n.name === 'g' && !n.attrs.length) { parent.children.splice(parent.children.indexOf(n), 1, ...n.children); note('groups with no settings'); changed = true; }
        });
      }
    }
    let out = serialize(root, !!o.pretty);
    if (!/xlink:/.test(out.replace(/xmlns:xlink="[^"]*"/, ''))) out = out.replace(/\s*xmlns:xlink="[^"]*"/, '');
    if (byteLen(out) >= byteLen(before)) out = before; // never bigger than the original
    return { out, before: byteLen(before), after: byteLen(out), log };
  }
  const byteLen = (s) => (typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(s).length : s.length);
  const prettySvg = (src) => serialize(parseXml(String(src)), true);
  function inspectSvg(src) {
    const root = parseXml(String(src)), svg = root.children.find((n) => n.type === 'el');
    const counts = {}, colors = new Map(), fonts = new Set(), ids = [], warn = [];
    let paths = 0, cmds = 0, nodes = 0, images = 0, textChars = 0;
    const addColor = (v) => { (String(v).match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/g) || []).forEach((c) => colors.set(c.toLowerCase(), (colors.get(c.toLowerCase()) || 0) + 1)); };
    walk(root, (n) => {
      if (n.type === 'text' || n.type === 'cdata') { textChars += n.value.trim().length; addColor(n.value); return; }
      if (n.type !== 'el') return;
      nodes++; counts[n.name] = (counts[n.name] || 0) + 1;
      if (n.name === 'path') { paths++; cmds += ((attr(n, 'd') || '').match(/[a-zA-Z]/g) || []).length; }
      if (n.name === 'image') images++;
      if (n.name === 'script') warn.push('It has a <script>. Scripts can run if this SVG is opened as a page.');
      if (n.name === 'foreignObject') warn.push('It has a <foreignObject> with HTML inside.');
      for (const [k, v] of n.attrs) {
        if (k === 'id') ids.push(v);
        if (/^on/i.test(k)) warn.push(`An on${k.slice(2)} event handler on <${n.name}> can run code.`);
        if (/href$/.test(k) && /^\s*(https?:|\/\/)/i.test(v)) warn.push('It loads something from the web: ' + v.slice(0, 80));
        if (/href$/.test(k) && /^\s*javascript:/i.test(v)) warn.push('A javascript: link can run code.');
        if (k === 'fill' || k === 'stroke' || k === 'stop-color' || k === 'style' || k === 'flood-color') addColor(v);
        if (k === 'font-family') fonts.add(v);
        if (k === 'style') { const f = /font-family\s*:\s*([^;]+)/.exec(v); if (f) fonts.add(f[1].trim()); }
      }
    });
    const vb = attr(svg, 'viewBox'), w = attr(svg, 'width'), hh = attr(svg, 'height');
    return { viewBox: vb, width: w, height: hh, size: byteLen(String(src)), nodes, counts, paths, cmds, images, textChars, colors: [...colors.entries()].sort((a, b) => b[1] - a[1]), fonts: [...fonts], ids, warn: [...new Set(warn)], tree: outline(svg, 0, []) };
  }
  function outline(n, depth, out) {
    if (out.length > 400) return out;
    if (n.type !== 'el') return out;
    const id = attr(n, 'id'), cls = attr(n, 'class');
    out.push('  '.repeat(depth) + '<' + n.name + (id ? ' #' + id : '') + (cls ? ' .' + cls.split(/\s+/).join('.') : '') + '>');
    n.children.forEach((c) => outline(c, depth + 1, out));
    return out;
  }
  // Size an SVG will draw at: width/height, else the viewBox, else 300 x 150 like browsers.
  function svgSize(src) {
    const svg = parseXml(String(src)).children.find((n) => n.type === 'el');
    const dim = (v) => (v && /^[\d.]+(px)?$/.test(v.trim()) ? parseFloat(v) : null);
    let w = dim(attr(svg, 'width')), hh = dim(attr(svg, 'height'));
    const vb = (attr(svg, 'viewBox') || '').trim().split(/[\s,]+/).map(Number);
    if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) { if (!w && !hh) { w = vb[2]; hh = vb[3]; } else if (!w) w = hh * vb[2] / vb[3]; else if (!hh) hh = w * vb[3] / vb[2]; }
    return { w: w || 300, h: hh || 150 };
  }

  /* ================================================================
   * Fonts: reads TTF, OTF, WOFF (and the outline of WOFF2) files
   * ================================================================ */
  const NAME_IDS = { 0: 'Copyright', 1: 'Family', 2: 'Style', 3: 'Unique ID', 4: 'Full name', 5: 'Version', 6: 'PostScript name', 7: 'Trademark', 8: 'Maker', 9: 'Designer', 10: 'Description', 11: 'Maker website', 12: 'Designer website', 13: 'Licence', 14: 'Licence link', 16: 'Typographic family', 17: 'Typographic style', 19: 'Sample text' };
  const BLOCKS = [[0x20, 0x7f, 'Basic Latin'], [0xa0, 0xff, 'Latin-1 Supplement'], [0x100, 0x17f, 'Latin Extended-A'], [0x180, 0x24f, 'Latin Extended-B'], [0x250, 0x2af, 'IPA'], [0x370, 0x3ff, 'Greek'], [0x400, 0x4ff, 'Cyrillic'], [0x530, 0x58f, 'Armenian'], [0x590, 0x5ff, 'Hebrew'], [0x600, 0x6ff, 'Arabic'], [0x900, 0x97f, 'Devanagari'], [0x980, 0x9ff, 'Bengali'], [0xb80, 0xbff, 'Tamil'], [0xe00, 0xe7f, 'Thai'], [0x10a0, 0x10ff, 'Georgian'], [0x1e00, 0x1eff, 'Latin Extended Additional'], [0x1f00, 0x1fff, 'Greek Extended'], [0x2000, 0x206f, 'Punctuation'], [0x20a0, 0x20cf, 'Currency'], [0x2100, 0x214f, 'Letterlike symbols'], [0x2150, 0x218f, 'Number forms'], [0x2190, 0x21ff, 'Arrows'], [0x2200, 0x22ff, 'Maths'], [0x2500, 0x257f, 'Box drawing'], [0x25a0, 0x25ff, 'Shapes'], [0x2600, 0x27bf, 'Symbols and dingbats'], [0x3040, 0x30ff, 'Japanese kana'], [0x3130, 0x318f, 'Hangul letters'], [0x4e00, 0x9fff, 'Chinese, Japanese, Korean'], [0xac00, 0xd7af, 'Korean syllables'], [0xe000, 0xf8ff, 'Private use (icons)'], [0xfb00, 0xfb4f, 'Ligatures'], [0x1f300, 0x1faff, 'Emoji']];
  const WEIGHTS = { 100: 'Thin', 200: 'Extra light', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'Extra bold', 900: 'Black' };
  async function inflate(u8) {
    if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot unpack WOFF fonts. Try the TTF or OTF version, or update the browser.');
    const ds = new DecompressionStream('deflate'), w = ds.writable.getWriter(); w.write(u8); w.close();
    return new Uint8Array(await new Response(ds.readable).arrayBuffer());
  }
  const tagAt = (dv, o) => String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
  async function readFont(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    if (u8.length < 12) throw new Error('This file is too small to be a font.');
    const sig = tagAt(dv, 0), tables = {}, info = { format: '', tables: [], fileSize: u8.length };
    const get = async (tag) => { const t = tables[tag]; if (!t) return null; if (!t.data) t.data = t.comp ? await inflate(u8.subarray(t.off, t.off + t.clen)) : u8.subarray(t.off, t.off + t.len); return new DataView(t.data.buffer, t.data.byteOffset, t.data.byteLength); };
    if (sig === 'wOF2') {
      info.format = 'WOFF2';
      info.flavor = tagAt(dv, 4) === 'OTTO' ? 'CFF outlines' : 'TrueType outlines';
      info.numTables = dv.getUint16(12); info.sfntSize = dv.getUint32(16);
      info.limited = true;
      return info;
    }
    let base = 0;
    if (sig === 'ttcf') { info.collection = dv.getUint32(8); base = dv.getUint32(12); }
    if (sig === 'wOFF') {
      info.format = 'WOFF'; info.flavor = tagAt(dv, 4) === 'OTTO' ? 'CFF outlines' : 'TrueType outlines';
      const n = dv.getUint16(12);
      for (let i = 0; i < n; i++) { const o = 44 + i * 20, tag = tagAt(dv, o), off = dv.getUint32(o + 4), clen = dv.getUint32(o + 8), len = dv.getUint32(o + 12); tables[tag] = { off, clen, len, comp: clen < len }; }
    } else {
      const ver = tagAt(dv, base);
      if (!(ver === 'OTTO' || ver === 'true' || dv.getUint32(base) === 0x10000)) throw new Error('This is not a font file this tool can read. It reads TTF, OTF, WOFF and WOFF2.');
      info.format = sig === 'ttcf' ? 'TrueType collection (first font shown)' : ver === 'OTTO' ? 'OpenType (CFF)' : 'TrueType';
      const n = dv.getUint16(base + 4);
      for (let i = 0; i < n; i++) { const o = base + 12 + i * 16; tables[tagAt(dv, o)] = { off: dv.getUint32(o + 8), len: dv.getUint32(o + 12) }; }
    }
    info.tables = Object.keys(tables).sort().map((t) => [t, tables[t].len]);
    // Names
    const name = await get('name'); info.names = {};
    if (name) {
      const count = name.getUint16(2), so = name.getUint16(4), pick = {};
      for (let i = 0; i < count; i++) {
        const o = 6 + i * 12, pid = name.getUint16(o), eid = name.getUint16(o + 2), lid = name.getUint16(o + 4), nid = name.getUint16(o + 6), len = name.getUint16(o + 8), off = name.getUint16(o + 10);
        if (!NAME_IDS[nid]) continue;
        const rank = pid === 3 && (lid === 0x409) ? 3 : pid === 3 || pid === 0 ? 2 : pid === 1 && lid === 0 ? 1 : 0;
        if (!rank || (pick[nid] && pick[nid] >= rank)) continue;
        let s = '';
        if (pid === 1) for (let j = 0; j < len; j++) s += String.fromCharCode(name.getUint8(so + off + j));
        else for (let j = 0; j + 1 < len; j += 2) s += String.fromCharCode(name.getUint16(so + off + j));
        if (eid === 0 && pid === 3 && /[-]/.test(s)) continue;
        pick[nid] = rank; info.names[NAME_IDS[nid]] = s.replace(/\u0000/g, '').trim();
      }
    }
    const head = await get('head');
    if (head) {
      info.unitsPerEm = head.getUint16(18);
      const date = (o) => { const secs = head.getUint32(o) * 4294967296 + head.getUint32(o + 4); const d = new Date(Date.UTC(1904, 0, 1) + secs * 1000); return isNaN(d) || d.getUTCFullYear() < 1980 || d.getUTCFullYear() > 2100 ? null : d.toISOString().slice(0, 10); };
      info.created = date(20); info.modified = date(28);
      info.bbox = [head.getInt16(36), head.getInt16(38), head.getInt16(40), head.getInt16(42)];
    }
    const hhea = await get('hhea'); if (hhea) { info.ascender = hhea.getInt16(4); info.descender = hhea.getInt16(6); info.lineGap = hhea.getInt16(8); }
    const os2 = await get('OS/2');
    if (os2) {
      const v = os2.getUint16(0); info.weight = os2.getUint16(4); info.widthClass = os2.getUint16(6);
      const fs = os2.getUint16(8); info.embedding = fs & 2 ? 'Restricted: may not be embedded' : fs & 4 ? 'Preview and print only' : fs & 8 ? 'Editable embedding' : 'Installable (no limits set)';
      if (os2.byteLength >= 62) info.vendor = tagAt(os2, 58).trim();
      if (os2.byteLength >= 78) { info.typoAscender = os2.getInt16(68); info.typoDescender = os2.getInt16(70); info.winAscent = os2.getUint16(74); info.winDescent = os2.getUint16(76); }
      if (v >= 2 && os2.byteLength >= 90) { info.xHeight = os2.getInt16(86); info.capHeight = os2.getInt16(88); }
    }
    const maxp = await get('maxp'); if (maxp) info.glyphs = maxp.getUint16(4);
    const post = await get('post'); if (post) { info.italicAngle = post.getInt32(4) / 65536; info.monospace = post.getUint32(12) !== 0; }
    const fvar = await get('fvar');
    if (fvar) {
      const ao = fvar.getUint16(4), n = fvar.getUint16(8), size = fvar.getUint16(10); info.axes = [];
      for (let i = 0; i < n; i++) { const o = ao + i * size; info.axes.push({ tag: tagAt(fvar, o), min: fvar.getInt32(o + 4) / 65536, def: fvar.getInt32(o + 8) / 65536, max: fvar.getInt32(o + 12) / 65536 }); }
      info.instances = fvar.getUint16(12);
    }
    const feats = new Set();
    for (const tg of ['GSUB', 'GPOS']) {
      const t = await get(tg); if (!t || t.byteLength < 10) continue;
      const fl = t.getUint16(6), n = t.getUint16(fl);
      for (let i = 0; i < n && fl + 2 + i * 6 + 4 <= t.byteLength; i++) feats.add(tagAt(t, fl + 2 + i * 6));
    }
    info.features = [...feats].sort();
    // Characters (cmap): format 12 if there is one, else format 4.
    const cmap = await get('cmap'); const ranges = [];
    if (cmap) {
      const n = cmap.getUint16(2); let f4 = null, f12 = null;
      for (let i = 0; i < n; i++) { const pid = cmap.getUint16(4 + i * 8), eid = cmap.getUint16(6 + i * 8), off = cmap.getUint32(8 + i * 8), fmt = cmap.getUint16(off); if (fmt === 12 && (pid === 3 || pid === 0)) f12 = off; if (fmt === 4 && (pid === 3 && eid !== 0 || pid === 0)) f4 = f4 == null ? off : f4; }
      if (f12 != null) { const g = cmap.getUint32(f12 + 12); for (let i = 0; i < g; i++) ranges.push([cmap.getUint32(f12 + 16 + i * 12), cmap.getUint32(f12 + 20 + i * 12)]); }
      else if (f4 != null) {
        const seg = cmap.getUint16(f4 + 6) / 2, ends = f4 + 14, starts = ends + seg * 2 + 2, deltas = starts + seg * 2, ros = deltas + seg * 2;
        for (let s = 0; s < seg; s++) {
          const end = cmap.getUint16(ends + s * 2), start = cmap.getUint16(starts + s * 2), delta = cmap.getInt16(deltas + s * 2), ro = cmap.getUint16(ros + s * 2);
          if (start === 0xffff) continue;
          let runStart = null;
          for (let c = start; c <= end; c++) {
            let gid;
            if (!ro) gid = (c + delta) & 0xffff; else { const gi = ros + s * 2 + ro + (c - start) * 2; gid = gi + 1 < cmap.byteLength ? cmap.getUint16(gi) : 0; if (gid) gid = (gid + delta) & 0xffff; }
            if (gid && runStart == null) runStart = c;
            if ((!gid || c === end) && runStart != null) { ranges.push([runStart, gid ? c : c - 1]); runStart = null; }
          }
        }
      }
    }
    info.ranges = ranges;
    info.chars = ranges.reduce((a, [s, e]) => a + e - s + 1, 0);
    info.blocks = BLOCKS.map(([s, e, nm]) => { let have = 0; for (const [a, b] of ranges) { const lo = Math.max(a, s), hi = Math.min(b, e); if (hi >= lo) have += hi - lo + 1; } return { name: nm, have, total: e - s + 1 }; }).filter((b) => b.have);
    return info;
  }
  const weightName = (w) => WEIGHTS[Math.round((w || 400) / 100) * 100] || String(w);
  function sampleChars(info, max) {
    const out = [];
    for (const [s, e] of info.ranges || []) { for (let c = Math.max(s, 0x21); c <= e && out.length < max; c++) if (!(c >= 0x7f && c < 0xa1) && !(c >= 0xd800 && c < 0xe000)) out.push(c); if (out.length >= max) break; }
    return out;
  }

  /* ================================================================
   * Placeholder text
   * ================================================================ */
  const LOREM = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum praesent elementum facilisis leo vel fringilla nunc mattis enim ut tellus pellentesque habitant morbi tristique senectus netus malesuada fames ac turpis egestas integer feugiat scelerisque varius vitae justo eget magna fermentum iaculis diam phasellus vestibulum quam sapien nec sagittis aliquam purus gravida cursus risus ultrices viverra accumsan lacus vel facilisis volutpat est velit egestas dui mauris rhoncus aenean nisl pretium vulputate tincidunt ornare massa eget egestas donec adipiscing tristique arcu cursus euismod blandit turpis placerat orci nulla pellentesque dignissim cras semper auctor neque porttitor lacus luctus sollicitudin tortor posuere'.split(' ');
  const OPENING = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit';
  function lorem(o) {
    const r = seeded(o.seed || 1), n = clamp(o.count | 0, 1, o.unit === 'words' ? 5000 : 500);
    const word = () => LOREM[Math.floor(r() * LOREM.length)];
    const sentence = () => { const len = 6 + Math.floor(r() * 10), w = Array.from({ length: len }, word); if (len > 9 && r() < 0.5) w[Math.floor(len / 2)] += ','; const s = w.join(' '); return s[0].toUpperCase() + s.slice(1) + '.'; };
    const para = () => Array.from({ length: 3 + Math.floor(r() * 4) }, sentence).join(' ');
    let items;
    if (o.unit === 'words') { const w = Array.from({ length: n }, word); if (o.classic) { const op = OPENING.toLowerCase().replace(',', '').split(' '); op.slice(0, n).forEach((x, i) => (w[i] = x)); } items = [w.join(' ')]; items[0] = items[0][0].toUpperCase() + items[0].slice(1); }
    else if (o.unit === 'sentences') { items = Array.from({ length: n }, sentence); if (o.classic) items[0] = OPENING + '.'; items = [items.join(' ')]; }
    else if (o.unit === 'list') { items = Array.from({ length: n }, () => { const s = Array.from({ length: 2 + Math.floor(r() * 4) }, word).join(' '); return s[0].toUpperCase() + s.slice(1); }); if (o.classic) items[0] = 'Lorem ipsum dolor'; }
    else { items = Array.from({ length: n }, para); if (o.classic) items[0] = OPENING + '. ' + items[0].split('. ').slice(1).join('. '); }
    const f = o.format || 'text', esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    if (o.unit === 'list') return f === 'html' ? '<ul>\n' + items.map((x) => '  <li>' + esc(x) + '</li>').join('\n') + '\n</ul>' : items.map((x) => (f === 'markdown' ? '- ' : '') + x).join('\n');
    if (f === 'html') return items.map((x) => '<p>' + esc(x) + '</p>').join('\n');
    return items.join('\n\n');
  }

  PW.designCore = {
    clamp, rnd, num, parseColor, toHex, rgbToHsl, hslToRgb, rgbToHwb, rgbToOklab, rgbToOklch, oklchToRgb, rgbToCmyk, formats, luminance, contrast, grade, fixContrast, mixRgb, textOn, shift, rgba, over,
    SCHEMES, palette, paletteExport, gradient, boxShadow, borderRadius, TEXT_SHADOW_STYLES, textShadow, glass, neumorph, NEU_DIRS, brutal, button, rule, seeded, blobRadius, blobPath, noiseSvg, svgUrl,
    fluid, RATIOS, typeScale, spacing, pxToRem, convertCssPx, gridCalc, gcd, ratioOf, screenPpi, PHI, tokenizeCss, formatCss,
    parseXml, serialize, optimizeSvg, minifyPath, prettySvg, inspectSvg, svgSize, readFont, weightName, sampleChars, lorem, byteLen,
  };
})(window.PW);
