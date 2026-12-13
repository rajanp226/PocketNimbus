/* Noise Generator: white, pink and brown noise for focus, sleep or testing speakers, to play or save as WAV. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';
  const h = PW.h;

  const spec = (K) => ({
    id: 'noise-generator', icon: 'waves', previewSec: 0.05,
    defaults: { color: 'pink', vol: 0.3, dur: 30, stereo: true },
    controls: [
      { type: 'seg', key: 'color', label: 'Colour', options: [['white', 'White'], ['pink', 'Pink'], ['brown', 'Brown']] },
      { type: 'note', text: (o) => ({ white: 'Even across all frequencies: bright and hissy.', pink: 'Softer highs, like steady rain. A common pick for focus.', brown: 'Deep and rumbly, like a waterfall far away.' })[o.color] },
      { type: 'slider', key: 'vol', label: 'Volume', min: 0.01, max: 1, step: 0.01, fmt: (v) => Math.round(v * 100) + '%', reset: 0.3 },
      { type: 'toggle', key: 'stereo', label: 'Stereo', hint: 'A different noise on each side sounds wider.' },
      { type: 'slider', key: 'dur', label: 'Length of the download', min: 5, max: 600, step: 5, unit: ' s', reset: 30 },
    ],
    readout: (o) => [o.color[0].toUpperCase() + o.color.slice(1) + ' noise', '', 'It loops while it plays, so you can leave it running.'],
    render: (o) => K.noise({ color: o.color, dur: o.dur, vol: o.vol, sampleRate: 44100, stereo: o.stereo }),
    loop: () => true,
    name: (o) => o.color + '-noise-' + o.dur + 's',
  });
  PW.define('noise-generator', {
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.gen(spec(PW.audioKit)).mount(root));
      return { load: async () => {}, ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [], def = this;
      const host = t.document.createElement('div'); t.document.body.appendChild(host);
      const api = await def.mount(host).ready;

      api.set('dur', 5);
      const lvl = {};
      for (const c of ['white', 'pink', 'brown']) { api.set('color', c); const b = api.buffer(), sp = K.spectrogram(b, 4096, 4); let lo = 0, hi = 0; for (let x = 0; x < 4; x++) { for (let k = 5; k < 50; k++) lo += sp.data[x * 2048 + k]; for (let k = 1500; k < 1545; k++) hi += sp.data[x * 2048 + k]; } lvl[c] = (lo - hi) / 180; }
      out.push({ name: 'white is flat, pink and brown lean to the lows', ok: Math.abs(lvl.white) < 6 && lvl.pink > 15 && lvl.brown > lvl.pink, info: Object.entries(lvl).map(([k, v]) => k + ' ' + v.toFixed(1)).join(', ') });
      const n0 = t.downloads.length; api.download();
      const dl = t.downloads[n0], back = dl ? await K.wavOf(dl.blob) : null;
      out.push({ name: 'downloads a WAV', ok: !!back && K.len(back) > 0 && /\.wav$/.test(dl.name), info: dl && dl.name });
      host.remove();
      return out;
    },
  });
})(window.PW);
