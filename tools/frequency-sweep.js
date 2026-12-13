/* Frequency Sweep: a tone that glides from low to high (or back) to test speakers, headphones and hearing range. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';
  const h = PW.h;

  const spec = (K) => ({
    id: 'frequency-sweep', icon: 'chart-spline', previewSec: 0,
    defaults: { f0: 20, f1: 20000, dur: 20, log: true, vol: 0.3, type: 'sine' },
    controls: [
      { type: 'row', items: [{ type: 'number', key: 'f0', label: 'From', min: 1, max: 24000, unit: 'Hz' }, { type: 'number', key: 'f1', label: 'To', min: 1, max: 24000, unit: 'Hz' }] },
      { type: 'chips', key: 'preset', options: [['full', '20 Hz to 20 kHz'], ['bass', 'Bass 20 to 200'], ['down', '20 kHz down to 20']].map(([v, l]) => ({ value: v, label: l })) },
      { type: 'slider', key: 'dur', label: 'Length', min: 1, max: 120, step: 1, unit: ' s', reset: 20 },
      { type: 'seg', key: 'log', label: 'Glide', options: [[true, 'Even by octave'], [false, 'Even by Hz']] },
      { type: 'seg', key: 'type', label: 'Wave', options: [['sine', 'Sine'], ['triangle', 'Triangle']] },
      { type: 'slider', key: 'vol', label: 'Volume', min: 0.01, max: 1, step: 0.01, fmt: (v) => Math.round(v * 100) + '%', reset: 0.3 },
    ],
    onChange(o, k) { if (k !== 'preset' || !o.preset) return false; const p = { full: [20, 20000], bass: [20, 200], down: [20000, 20] }[o.preset]; o.f0 = p[0]; o.f1 = p[1]; o.preset = null; return true; },
    readout: (o) => { return [o.f0 + ' → ' + o.f1, 'Hz', o.dur + ' seconds. Note the moment it fades from hearing to find your range.']; },
    view(api, main) {
      const now = h('p', { class: 'ak-sum' }, ''); main.firstChild.insertBefore(now, main.firstChild.children[2]);
      let t0 = 0, raf = 0;
      const tick = () => { if (!api.playing) { now.textContent = ''; return; } const t = (K.context().currentTime - t0); now.textContent = 'Now about ' + Math.round(K.sweepFreqAt(api.o, Math.min(t, api.o.dur))).toLocaleString() + ' Hz'; raf = requestAnimationFrame(tick); };
      const play = api.play; api.play = () => { play(); t0 = K.context() ? K.context().currentTime : 0; cancelAnimationFrame(raf); tick(); };
    },
    render: (o) => K.sweep({ f0: o.f0, f1: o.f1, dur: o.dur, log: o.log, vol: o.vol, type: o.type, sampleRate: Math.max(44100, Math.min(96000, Math.ceil(Math.max(o.f0, o.f1) * 2.2 / 100) * 100)) }),
    name: (o) => 'sweep-' + o.f0 + '-' + o.f1 + 'hz',
    note: 'Keep the volume low: high tones can be loud even when they are hard to hear. On an iPhone, sound from this page follows the ring and silent switch.',
  });
  PW.define('frequency-sweep', {
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.gen(spec(PW.audioKit)).mount(root));
      return { load: async () => {}, ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [], def = this;
      const host = t.document.createElement('div'); t.document.body.appendChild(host);
      const api = await def.mount(host).ready;

      api.set('f0', 100); api.set('f1', 1000); api.set('dur', 2); api.set('log', false);
      const b = api.buffer(), mid = K.dominant(b, Math.round(K.duration(b) / 2 * b.sampleRate) - 2048, 4096);
      out.push({ name: 'halfway through a 100 to 1000 Hz linear sweep is about 550 Hz', ok: Math.abs(mid - 550) < 25, info: mid.toFixed(0) });
      const n0 = t.downloads.length; api.download();
      const dl = t.downloads[n0], back = dl ? await K.wavOf(dl.blob) : null;
      out.push({ name: 'downloads a WAV', ok: !!back && K.len(back) > 0 && /\.wav$/.test(dl.name), info: dl && dl.name });
      host.remove();
      return out;
    },
  });
})(window.PW);
