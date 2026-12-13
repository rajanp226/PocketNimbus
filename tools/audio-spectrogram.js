/* Audio Spectrogram: a picture of which frequencies sound when, from any sound file, with a frequency
 * scale, colour choices and PNG download. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';
  const h = PW.h;

  /** The spectrogram with a frequency scale on the left and a time scale under it. */
  function picture(K, b, o) {
    const W = o.width || 1200, H = o.height || 420, L = 56, B = 26;
    const sp = K.drawSpectrogram(b, { width: W - L, height: H - B, size: +o.size, palette: o.palette, log: o.scale === 'log', maxFreq: +o.maxFreq || 0, floor: o.floor });
    const c = PW.createCanvas(W, H), x = PW.ctx2d(c);
    x.fillStyle = '#16140f'; x.fillRect(0, 0, W, H); x.drawImage(sp, L, 0);
    x.fillStyle = '#d8d0c4'; x.font = '12px system-ui, sans-serif'; x.textBaseline = 'middle';
    const fmt = (f) => (f >= 1000 ? (f / 1000).toFixed(f % 1000 ? 1 : 0) + 'k' : Math.round(f) + '');
    const ticks = o.scale === 'log' ? [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].filter((f) => f <= sp.maxFreq) : [0, 0.2, 0.4, 0.6, 0.8, 1].map((r) => r * sp.maxFreq);
    for (const f of ticks) {
      const r = o.scale === 'log' ? Math.log(f / 20) / Math.log(sp.maxFreq / 20) : f / sp.maxFreq, y = (H - B) * (1 - r);
      x.fillRect(L - 6, Math.round(y), 5, 1); x.textAlign = 'right'; x.fillText(fmt(f), L - 9, Math.min(H - B - 7, Math.max(7, y)));
    }
    const d = K.duration(b), step = d > 600 ? 120 : d > 120 ? 30 : d > 30 ? 5 : d > 8 ? 1 : 0.5;
    x.textAlign = 'center'; x.textBaseline = 'top';
    for (let s = 0; s <= d + 1e-6; s += step) { const xx = L + (W - L) * s / d; x.fillRect(Math.round(xx), H - B, 1, 5); x.fillText(K.fmtTime(s, step < 1), Math.min(W - 18, Math.max(L + 12, xx)), H - B + 7); }
    x.textAlign = 'left'; x.fillText('Hz', 6, 4);
    return c;
  }

  const spec = (K) => {
    let view;
    return {
      id: 'audio-spectrogram', title: 'Drop a sound file to see its spectrogram', icon: 'chart-spline', output: 'none',
      defaults: { size: 2048, palette: 'fire', scale: 'log', maxFreq: 0, floor: -100 },
      controls: [
        { type: 'seg', key: 'scale', label: 'Frequency scale', options: [['log', 'Musical (log)'], ['linear', 'Even (linear)']] },
        { type: 'select', key: 'maxFreq', label: 'Highest frequency', options: [[0, 'Everything'], [4000, '4 kHz (speech)'], [8000, '8 kHz'], [12000, '12 kHz'], [16000, '16 kHz']] },
        { type: 'seg', key: 'size', label: 'Detail', options: [[512, 'Time'], [2048, 'Balanced'], [8192, 'Pitch']], hint: 'More time detail shows quick sounds; more pitch detail separates notes.' },
        { type: 'slider', key: 'floor', label: 'Quietest shown', min: -140, max: -40, step: 5, unit: ' dB', reset: -100 },
        { type: 'seg', key: 'palette', label: 'Colours', options: [['fire', 'Fire'], ['ocean', 'Ocean'], ['mono', 'Grey']] },
      ],
      view(api) {
        view = PW.createCanvas(1200, 420); view.style.cssText = 'display:block;width:100%;height:auto;border-radius:12px';
        api.main.appendChild(h('div', { class: 'out-card ak-card' }, h('div', { class: 'ak-head' }, h('h3', null, 'Spectrogram'), h('span', { class: 'ak-meta' }, 'low sounds at the bottom, time left to right')), view));
      },
      update(api) {
        if (!api.buf || !view) return;
        const c = picture(K, api.buf, api.o); PW.ctx2d(view).drawImage(c, 0, 0); api.pic = c;
      },
      footer(api, foot) {
        const png = h('button', { type: 'button', class: 'btn btn-primary btn-block btn-download' }, PW.icon('download', 18), h('span', null, 'Download PNG'));
        png.addEventListener('click', async () => { if (!api.buf) return; PW.download(await PW.encode(picture(K, api.buf, Object.assign({}, api.o, { width: 2400, height: 840 })), 'png'), api.name + '-spectrogram.png'); });
        foot.appendChild(h('div', { class: 'export' }, h('div', { class: 'export-head' }, h('span', null, 'Export')), h('div', { class: 'export-actions' }, png)));
        api.png = png;
      },
    };
  };

  PW.define('audio-spectrogram', {
    picture,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.mountWith(root, spec).ready);
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [], sr = 16000;
      const b = K.tone({ type: 'sine', freq: 2000, dur: 1, vol: 0.8, sampleRate: sr });
      const sp = K.drawSpectrogram(b, { width: 100, height: 160, size: 1024, palette: 'mono', log: false });
      const d = PW.ctx2d(sp, true), lum = (y) => d.getImageData(50, y, 1, 1).data[0];
      let yMax = 0; for (let y = 1; y < 160; y++) if (lum(y) > lum(yMax)) yMax = y;
      const yTone = Math.round(159 * (1 - 2000 / 8000));
      out.push({ name: 'a 2 kHz tone is a bright line a quarter of the way up', ok: Math.abs(yMax - yTone) <= 2 && lum(yMax) > 150 && lum(20) < 60 && lum(155) < 60, info: 'row ' + yMax + ' (' + lum(yMax) + ') vs ' + lum(20) });
      const m = await K.mountForTest(t, this), api = m.api;
      const n0 = t.downloads.length; api.png.click(); await t.sleep(150);
      out.push({ name: 'PNG with scales downloads', ok: t.downloads.length === n0 + 1 && /-spectrogram\.png$/.test(t.downloads[n0].name) });
      m.done();
      return out;
    },
  });
})(window.PW);
