/* Video Thumbnails: a contact sheet of evenly spaced frames from a video, with times,
   saved as one picture. Uses tools/_video-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_video-kit.js';
  const h = PW.h;

  /** Lay out the sheet: n frames in cols columns, each tw wide. */
  function layout(vw, vh, o) {
    const n = Math.max(1, +o.count || 12), cols = Math.min(n, Math.max(1, +o.cols || 4));
    const rows = Math.ceil(n / cols), gap = +o.gap || 0, pad = gap, tw = Math.round(((+o.sheet || 1600) - pad * 2 - gap * (cols - 1)) / cols);
    const th = Math.round(tw * vh / vw), head = o.header ? 56 : 0;
    return { n, cols, rows, tw, th, gap, pad, head, W: pad * 2 + cols * tw + gap * (cols - 1), H: pad * 2 + head + rows * th + gap * (rows - 1) };
  }
  function draw(frames, times, L, o, title, meta) {
    const c = PW.createCanvas(L.W, L.H), x = PW.ctx2d(c);
    x.fillStyle = o.bg || '#111'; x.fillRect(0, 0, L.W, L.H);
    const hx = String(o.bg || '#111').replace('#', ''), full = hx.length === 3 ? hx.replace(/./g, '$&$&') : hx;
    const light = (parseInt(full.slice(0, 2), 16) * 0.3 + parseInt(full.slice(2, 4), 16) * 0.59 + parseInt(full.slice(4, 6), 16) * 0.11) > 140;
    if (L.head) {
      x.fillStyle = light ? '#111' : '#fff'; x.font = '600 20px system-ui, sans-serif'; x.textBaseline = 'top';
      x.fillText(title, L.pad + 4, L.pad + 4, L.W - L.pad * 2);
      x.font = '14px system-ui, sans-serif'; x.globalAlpha = 0.7; x.fillText(meta, L.pad + 4, L.pad + 30, L.W - L.pad * 2); x.globalAlpha = 1;
    }
    frames.forEach((f, i) => {
      const cx = L.pad + (i % L.cols) * (L.tw + L.gap), cy = L.pad + L.head + Math.floor(i / L.cols) * (L.th + L.gap);
      x.drawImage(f, cx, cy, L.tw, L.th);
      if (o.times) {
        const s = PW.videoKit.fmtTime(times[i]); x.font = '600 ' + Math.max(11, Math.round(L.tw / 16)) + 'px ui-monospace, monospace';
        const w = x.measureText(s).width + 10, hh = Math.max(16, Math.round(L.tw / 11));
        x.fillStyle = 'rgba(0,0,0,.65)'; x.fillRect(cx + L.tw - w - 4, cy + L.th - hh - 4, w, hh);
        x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(s, cx + L.tw - w + 1, cy + L.th - hh / 2 - 4);
      }
    });
    return c;
  }
  const spec = (V) => ({
    id: 'video-thumbnails', title: 'Drop a video to make a sheet of thumbnails', icon: 'layout-grid', trim: true,
    defaults: { count: 12, cols: 4, sheet: 1600, gap: 8, times: true, header: true, bg: '#111111', format: 'jpg' },
    controls: () => [
      { type: 'section', label: 'Sheet' },
      { type: 'slider', key: 'count', label: 'Thumbnails', min: 1, max: 48, step: 1 },
      { type: 'slider', key: 'cols', label: 'Columns', min: 1, max: 8, step: 1 },
      { type: 'select', key: 'sheet', label: 'Sheet width', options: [[1000, '1000 px'], [1600, '1600 px'], [2400, '2400 px'], [3200, '3200 px']] },
      { type: 'slider', key: 'gap', label: 'Space between', min: 0, max: 40, step: 1, fmt: (v) => v + ' px' },
      { type: 'toggle', key: 'times', label: 'Show the time on each' },
      { type: 'toggle', key: 'header', label: 'Name and details at the top' },
      { type: 'color', key: 'bg', label: 'Background' },
      { type: 'seg', key: 'format', label: 'Format', options: [['jpg', 'JPG'], ['png', 'PNG']] },
    ],
    button: 'Make the sheet', buttonIcon: 'layout-grid', working: 'Taking frames…', resultTitle: 'Thumbnail sheet',
    estimate(api) { const L = layout(api.src.width, api.src.height, api.o); return L.W + '×' + L.H; },
    async run(api, progress, isStale) {
      const s = api.selOf(), o = api.o, L = layout(api.src.width, api.src.height, o), src = await V.open(api.file);
      try {
        const times = V.times(s[0], s[1], { count: L.n });
        const frames = await V.frames(src.video, times, L.tw, L.th, {}, (v) => progress(v * 0.9, 'Taking frames… ' + Math.round(v * 100) + '%'), isStale);
        if (!frames) return null;
        const meta = V.fmtTime(api.src.duration) + ' · ' + api.src.width + '×' + api.src.height + ' · ' + V.fmtBytes(api.file.size || 0);
        const c = draw(frames, times, L, o, api.file.name || 'video', meta);
        const blob = await PW.encode(c, o.format === 'png' ? 'png' : 'jpeg', { quality: 0.9 });
        return { blob, kind: 'image', name: V.outName(api, '-thumbnails', o.format === 'png' ? 'png' : 'jpg'), summary: L.n + ' thumbnails, ' + L.W + '×' + L.H + '.' };
      } finally { src.close(); }
    },
  });
  PW.define('video-thumbnails', {
    needsVideo: true,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.videoKit.mountWith(root, spec).ready);
      return { load: async (f) => (await ready).load(f), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const out = [];
      const L = layout(1920, 1080, { count: 10, cols: 4, sheet: 1608, gap: 8, header: false });
      out.push({ name: '10 thumbnails in 4 columns make 3 rows', ok: L.rows === 3 && L.tw === 392 && L.th === 221, info: L.rows + ' ' + L.tw + 'x' + L.th });
      const fr = [0, 1, 2].map((i) => { const c = PW.createCanvas(40, 30), x = PW.ctx2d(c, true); x.fillStyle = ['#ff0000', '#00ff00', '#0000ff'][i]; x.fillRect(0, 0, 40, 30); return c; });
      const L2 = layout(40, 30, { count: 3, cols: 3, sheet: 120, gap: 0, header: false });
      const c = draw(fr, [0, 1, 2], L2, { bg: '#000', times: false }, 'x', 'y'), x = PW.ctx2d(c, true);
      const mid = x.getImageData(60, 15, 1, 1).data, right = x.getImageData(100, 15, 1, 1).data;
      out.push({ name: 'frames are placed left to right', ok: mid[1] > 200 && right[2] > 200, info: mid.join(',') + ' ' + right.join(',') });
      const m = await PW.videoKit.mountForTest(t, this);
      out.push({ name: 'shows a Choose a video button', ok: Array.from(m.host.querySelectorAll('button')).some((b) => /Choose a video/.test(b.textContent)) });
      m.done();
      return out;
    },
  });
})(window.PW);
