/* Binaural Beats: a slightly different tone in each ear, for headphones, to play or save as a stereo WAV. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';
  const h = PW.h;

  const BANDS = [[2, 'Delta, about 2 Hz'], [6, 'Theta, about 6 Hz'], [10, 'Alpha, about 10 Hz'], [18, 'Beta, about 18 Hz'], [40, 'Gamma, about 40 Hz']];
  const spec = (K) => ({
    id: 'binaural-beats', icon: 'headphones', previewSec: 0,
    defaults: { base: 200, beat: 10, vol: 0.25, dur: 300, noise: 0 },
    controls: [
      { type: 'slider', key: 'base', label: 'Base tone', min: 40, max: 1000, step: 1, unit: ' Hz', reset: 200 },
      { type: 'slider', key: 'beat', label: 'Beat', min: 0.5, max: 45, step: 0.5, unit: ' Hz', reset: 10 },
      { type: 'chips', key: 'beat', options: BANDS.map(([v, l]) => ({ value: v, label: l.split(',')[0] })) },
      { type: 'slider', key: 'noise', label: 'Pink noise under it', min: 0, max: 0.5, step: 0.01, fmt: (v) => Math.round(v * 200) + '%', reset: 0 },
      { type: 'slider', key: 'vol', label: 'Volume', min: 0.01, max: 1, step: 0.01, fmt: (v) => Math.round(v * 100) + '%', reset: 0.25 },
      { type: 'slider', key: 'dur', label: 'Length of the download', min: 10, max: 1800, step: 10, fmt: (v) => K.fmtTime(v), reset: 300 },
    ],
    readout: (o) => [o.beat + ' Hz', 'beat', 'Left ear ' + o.base + ' Hz, right ear ' + (o.base + o.beat) + ' Hz. Use headphones: on speakers the effect is lost.'],
    live: (o, ac, dest) => {
      const osc = K.liveOsc(ac, dest, { freq: o.base, freqR: o.base + o.beat, vol: o.vol, type: 'sine' }, true);
      let nz = null;
      const setNoise = (v) => { if (nz) { nz(); nz = null; } if (v > 0) { const g = ac.createGain(); g.gain.value = 1; nz = K.play(K.noise({ color: 'pink', dur: 6, vol: v, sampleRate: 22050, stereo: true }), true); } };
      setNoise(o.noise);
      let lastN = o.noise;
      return { update(o2) { osc.update({ freq: o2.base, freqR: o2.base + o2.beat, vol: o2.vol, type: 'sine' }); if (o2.noise !== lastN) { lastN = o2.noise; setNoise(o2.noise); } }, stop() { osc.stop(); if (nz) nz(); } };
    },
    render: (o) => {
      const b = K.tone({ type: 'sine', freq: o.base, freqR: o.base + o.beat, stereo: true, dur: o.dur, vol: o.vol, sampleRate: 22050, fade: 2 });
      if (o.noise > 0) { const n = K.noise({ color: 'pink', dur: o.dur, vol: o.noise, sampleRate: 22050, stereo: true }); b.channels.forEach((c, i) => { const m = n.channels[i]; for (let j = 0; j < c.length; j++) c[j] += m[j]; }); }
      return b;
    },
    name: (o) => 'binaural-' + o.base + 'hz-' + o.beat + 'hz-beat',
    note: 'Not a medical treatment. Do not listen while driving. Start with the volume low. On an iPhone, sound from this page follows the ring and silent switch.',
  });
  PW.define('binaural-beats', {
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.gen(spec(PW.audioKit)).mount(root));
      return { load: async () => {}, ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [], def = this;
      const host = t.document.createElement('div'); t.document.body.appendChild(host);
      const api = await def.mount(host).ready;

      api.set('base', 300); api.set('beat', 10); api.set('dur', 10); api.set('noise', 0);
      const b = api.buffer(), L = K.dominant({ sampleRate: b.sampleRate, channels: [b.channels[0]] }, 44100, 16384), R = K.dominant({ sampleRate: b.sampleRate, channels: [b.channels[1]] }, 44100, 16384);
      out.push({ name: 'left 300 Hz, right 310 Hz, stereo', ok: b.channels.length === 2 && Math.abs(L - 300) < 3 && Math.abs(R - 310) < 3, info: L.toFixed(1) + ' / ' + R.toFixed(1) });
      const n0 = t.downloads.length; api.download();
      const dl = t.downloads[n0], back = dl ? await K.wavOf(dl.blob) : null;
      out.push({ name: 'downloads a WAV', ok: !!back && K.len(back) > 0 && /\.wav$/.test(dl.name), info: dl && dl.name });
      host.remove();
      return out;
    },
  });
})(window.PW);
