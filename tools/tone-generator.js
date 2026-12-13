/* Tone Generator: play and save a steady tone from 20 Hz to 20 kHz as a sine, square, sawtooth or triangle wave. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';
  const h = PW.h;

  const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const noteOf = (f) => { const n = Math.round(12 * Math.log2(f / 440)) + 69, cents = Math.round(1200 * Math.log2(f / (440 * Math.pow(2, (n - 69) / 12)))); return NOTES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1) + (cents ? ' ' + (cents > 0 ? '+' : '') + cents + '¢' : ''); };
  const spec = (K) => ({
    id: 'tone-generator', icon: 'audio-waveform', previewSec: 0.01,
    defaults: { freq: 440, type: 'sine', vol: 0.3, dur: 5 },
    controls: [
      { type: 'custom', render: (s, set) => {
        const r = h('input', { type: 'range', min: 0, max: 1000, step: 1, 'aria-label': 'Frequency' });
        r.addEventListener('input', () => { const f = 20 * Math.pow(1000, r.value / 1000); set('freq', f < 100 ? Math.round(f * 10) / 10 : Math.round(f)); });
        return h('div', { class: 'field' }, h('label', { class: 'field-label' }, h('span', null, 'Frequency'), h('output', { class: 'field-value' }, '')), r);
      }, sync: (el, s) => { const r = el.querySelector('input'), p = Math.log(s.freq / 20) / Math.log(1000) * 1000; r.value = p; r.style.setProperty('--p', p / 10 + '%'); el.querySelector('output').textContent = s.freq + ' Hz'; } },
      { type: 'number', key: 'freq', label: 'Exact frequency', min: 20, max: 20000, step: 0.1, unit: 'Hz' },
      { type: 'chips', key: 'freq', options: [[60, '60 Hz'], [100, '100'], [261.63, 'C4'], [440, 'A4'], [1000, '1 kHz'], [10000, '10 kHz']].map(([v, l]) => ({ value: v, label: l })) },
      { type: 'seg', key: 'type', label: 'Wave', options: [['sine', 'Sine'], ['square', 'Square'], ['sawtooth', 'Saw'], ['triangle', 'Triangle']] },
      { type: 'slider', key: 'vol', label: 'Volume', min: 0.01, max: 1, step: 0.01, fmt: (v) => Math.round(v * 100) + '%', reset: 0.3 },
      { type: 'slider', key: 'dur', label: 'Length of the download', min: 1, max: 60, step: 1, unit: ' s', reset: 5 },
    ],
    readout: (o) => [Number(o.freq).toLocaleString(undefined, { maximumFractionDigits: 1 }), 'Hz', 'Nearest note: ' + noteOf(o.freq) + '. You can change the frequency while it plays.'],
    live: (o, ac, dest) => K.liveOsc(ac, dest, o, false),
    render: (o) => K.tone({ type: o.type, freq: o.freq, dur: o.dur, vol: o.vol, sampleRate: 44100 }),
    name: (o) => 'tone-' + Math.round(o.freq) + 'hz-' + o.type,
    note: 'Start with a low volume, above all with headphones. Very high and very low tones may be hard to hear and can still be loud. On an iPhone, sound from this page follows the ring and silent switch.',
  });
  PW.define('tone-generator', {
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.gen(spec(PW.audioKit)).mount(root));
      return { load: async () => {}, ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [], def = this;
      const host = t.document.createElement('div'); t.document.body.appendChild(host);
      const api = await def.mount(host).ready;

      api.set('freq', 1000); api.set('type', 'sine'); api.set('dur', 1);
      const b = api.buffer();
      out.push({ name: '1 kHz sine for 1 s', ok: Math.abs(K.dominant(b, 4000, 8192) - 1000) < 6 && Math.abs(K.duration(b) - 1) < 0.001 });
      api.set('type', 'square'); const sq = api.buffer().channels[0];
      out.push({ name: 'square wave is flat at the top', ok: Math.abs(Math.abs(sq[2000]) - api.o.vol) < 1e-6 });
      const n0 = t.downloads.length; api.download();
      const dl = t.downloads[n0], back = dl ? await K.wavOf(dl.blob) : null;
      out.push({ name: 'downloads a WAV', ok: !!back && K.len(back) > 0 && /\.wav$/.test(dl.name), info: dl && dl.name });
      host.remove();
      return out;
    },
  });
})(window.PW);
