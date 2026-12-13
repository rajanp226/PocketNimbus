/* Audio Waveform: turn a sound file into a waveform picture (PNG or SVG) in your colours, for posts,
 * thumbnails or a podcast cover. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';
  const h = PW.h;

  /** Draw the picture. o = { width, height, style: bars|line|mirror, color, bg, bars, gap, round, transparent } */
  function render(K, b, o) {
    const W = o.width, H = o.height, c = PW.createCanvas(W, H), x = PW.ctx2d(c);
    if (!o.transparent) { x.fillStyle = o.bg; x.fillRect(0, 0, W, H); }
    x.fillStyle = o.color; x.strokeStyle = o.color;
    const pad = Math.round(H * 0.08), mid = H / 2, amp = H / 2 - pad;
    if (o.style === 'line') {
      const p = K.peaks(b, W);
      x.lineWidth = Math.max(1, W / 900); x.beginPath();
      for (let i = 0; i < W; i++) { x.moveTo(i + 0.5, mid - p.maxs[i] * amp); x.lineTo(i + 0.5, mid - p.mins[i] * amp + 0.5); }
      x.stroke();
      return c;
    }
    const n = Math.max(8, Math.round(o.bars)), p = K.peaks(b, n), slot = W / n, bw = Math.max(1, slot * (1 - o.gap / 100));
    let mx = 0; for (let i = 0; i < n; i++) mx = Math.max(mx, p.maxs[i], -p.mins[i]);
    for (let i = 0; i < n; i++) {
      const v = Math.max(p.maxs[i], -p.mins[i]) / (mx || 1), bh = Math.max(bw * 0.6, v * (o.style === 'mirror' ? 2 * amp : 2 * amp)), xx = i * slot + (slot - bw) / 2;
      const y = o.style === 'mirror' ? mid - bh / 2 : H - pad - bh, r = o.round ? Math.min(bw / 2, bh / 2) : 0;
      if (r && x.roundRect) { x.beginPath(); x.roundRect(xx, y, bw, bh, r); x.fill(); } else x.fillRect(xx, y, bw, bh);
    }
    return c;
  }
  function svg(K, b, o) {
    const n = Math.max(8, Math.round(o.bars)), p = K.peaks(b, n), W = o.width, H = o.height, slot = W / n, bw = Math.max(1, slot * (1 - o.gap / 100)), pad = H * 0.08, amp = H / 2 - pad;
    let mx = 0; for (let i = 0; i < n; i++) mx = Math.max(mx, p.maxs[i], -p.mins[i]);
    const rects = [];
    for (let i = 0; i < n; i++) {
      const v = Math.max(p.maxs[i], -p.mins[i]) / (mx || 1), bh = Math.max(bw * 0.6, v * 2 * amp), xx = i * slot + (slot - bw) / 2, y = o.style === 'bars' ? H - pad - bh : H / 2 - bh / 2;
      rects.push('<rect x="' + xx.toFixed(2) + '" y="' + y.toFixed(2) + '" width="' + bw.toFixed(2) + '" height="' + bh.toFixed(2) + '"' + (o.round ? ' rx="' + (bw / 2).toFixed(2) + '"' : '') + '/>');
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">' + (o.transparent ? '' : '<rect width="100%" height="100%" fill="' + o.bg + '"/>') + '<g fill="' + o.color + '">' + rects.join('') + '</g></svg>';
  }

  const spec = (K) => {
    let pic;
    const paint = (api) => { if (!api.buf || !pic) return; const c = render(K, selected(api), api.o); pic.width = c.width; pic.height = c.height; PW.ctx2d(pic).drawImage(c, 0, 0); };
    const selected = (api) => (api.o.sel ? K.slice(api.buf, api.o.sel[0] * api.buf.sampleRate, api.o.sel[1] * api.buf.sampleRate) : api.buf);
    return {
      id: 'audio-waveform', title: 'Drop a sound file to draw its waveform', icon: 'audio-waveform', output: 'none', select: true,
      defaults: { style: 'mirror', bars: 90, gap: 35, round: true, color: '#e0552e', bg: '#1f1c18', transparent: false, width: 1600, height: 400 },
      controls: [
        { type: 'seg', key: 'style', label: 'Style', options: [['mirror', 'Centred bars'], ['bars', 'Bars'], ['line', 'Detailed']] },
        { type: 'slider', key: 'bars', label: 'Bars', min: 20, max: 300, step: 1, reset: 90, when: (o) => o.style !== 'line' },
        { type: 'slider', key: 'gap', label: 'Gap', min: 0, max: 80, step: 1, unit: '%', reset: 35, when: (o) => o.style !== 'line' },
        { type: 'toggle', key: 'round', label: 'Rounded bars', when: (o) => o.style !== 'line' },
        { type: 'color', key: 'color', label: 'Wave colour' },
        { type: 'color', key: 'bg', label: 'Background', when: (o) => !o.transparent },
        { type: 'toggle', key: 'transparent', label: 'Transparent background' },
        { type: 'section', label: 'Size' },
        { type: 'row', items: [{ type: 'number', key: 'width', label: 'Width', min: 100, max: 6000, unit: 'px' }, { type: 'number', key: 'height', label: 'Height', min: 40, max: 3000, unit: 'px' }] },
      ],
      view(api) {
        pic = PW.createCanvas(1600, 400); pic.style.cssText = 'display:block;width:100%;height:auto;border-radius:12px;background:repeating-conic-gradient(#eee 0 25%, #fff 0 50%) 0 0/16px 16px';
        api.main.appendChild(h('div', { class: 'out-card ak-card' }, h('div', { class: 'ak-head' }, h('h3', null, 'Picture')), pic));
      },
      update: paint,
      footer(api, foot) {
        const png = h('button', { type: 'button', class: 'btn btn-primary btn-block btn-download' }, PW.icon('download', 18), h('span', null, 'Download PNG'));
        const sv = h('button', { type: 'button', class: 'btn btn-soft btn-block' }, PW.icon('file-code', 17), 'Download SVG');
        png.addEventListener('click', async () => { if (!api.buf) return; PW.download(await PW.encode(render(K, selected(api), api.o), 'png'), api.name + '-waveform.png'); });
        sv.addEventListener('click', () => { if (!api.buf) return; if (api.o.style === 'line') { PW.toast('SVG is for the bar styles. Pick Bars or Centred bars.', 'error'); return; } PW.download(new Blob([svg(K, selected(api), api.o)], { type: 'image/svg+xml' }), api.name + '-waveform.svg'); });
        foot.appendChild(h('div', { class: 'export' }, h('div', { class: 'export-head' }, h('span', null, 'Export')), h('div', { class: 'export-actions' }, png), sv));
        api.png = png; api.svgBtn = sv;
      },
    };
  };

  PW.define('audio-waveform', {
    render, svg,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.mountWith(root, spec).ready);
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [];
      const sr = 8000, b = K.join([K.tone({ type: 'sine', freq: 200, dur: 1, vol: 0.9, sampleRate: sr }), K.make(sr, 1, sr)], 0, 0);
      const o = { style: 'bars', bars: 20, gap: 20, round: false, color: '#ff0000', bg: '#000000', transparent: false, width: 200, height: 100 };
      const c = render(K, b, o), d = PW.ctx2d(c, true);
      const px = (x, y) => Array.from(d.getImageData(x, y, 1, 1).data);
      out.push({ name: 'loud first half has tall red bars, quiet half is flat', ok: px(25, 50)[0] > 200 && px(175, 50)[0] < 30 && c.width === 200, info: px(25, 50).join(',') + ' / ' + px(175, 50).join(',') });
      const s = svg(K, b, o);
      out.push({ name: 'SVG has one rect per bar plus the background', ok: (s.match(/<rect/g) || []).length === 21 && /fill="#ff0000"/.test(s) });
      const m = await K.mountForTest(t, this), api = m.api;
      const n0 = t.downloads.length; api.png.click(); await t.sleep(80);
      out.push({ name: 'PNG download from the tool', ok: t.downloads.length === n0 + 1 && /-waveform\.png$/.test(t.downloads[n0].name), info: t.downloads[n0] && t.downloads[n0].name });
      m.done();
      return out;
    },
  });
})(window.PW);
