/* Metronome: a steady click with your tempo, beats per bar and accent, with tap tempo and a WAV click track. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';
  const h = PW.h;

  const spec = (K) => {
    let beatEl;
    return {
      id: 'metronome', icon: 'timer', previewSec: 0, panelTitle: 'Tempo',
      defaults: { bpm: 100, beats: 4, accent: true, sound: 'click', vol: 0.8, bars: 8 },
      controls: [
        { type: 'slider', key: 'bpm', label: 'Tempo', min: 20, max: 300, step: 1, unit: ' BPM', reset: 100 },
        { type: 'chips', key: 'bpm', options: [60, 80, 100, 120, 140, 160].map((v) => ({ value: v, label: String(v) })) },
        { type: 'seg', key: 'beats', label: 'Beats per bar', options: [[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6'], [7, '7']] },
        { type: 'toggle', key: 'accent', label: 'Accent the first beat' },
        { type: 'seg', key: 'sound', label: 'Sound', options: [['click', 'Click'], ['wood', 'Wood'], ['beep', 'Beep']] },
        { type: 'slider', key: 'vol', label: 'Volume', min: 0.05, max: 1, step: 0.05, fmt: (v) => Math.round(v * 100) + '%', reset: 0.8 },
        { type: 'slider', key: 'bars', label: 'Bars in the download', min: 1, max: 200, step: 1, reset: 8 },
      ],
      readout: (o) => [String(o.bpm), 'BPM', o.beats + ' beats per bar. Press T or the Tap button in time to set the tempo.'],
      extraButtons(api) {
        const taps = [];
        const tap = h('button', { type: 'button', class: 'btn btn-soft btn-lg' }, PW.icon('hand', 18), 'Tap');
        const doTap = () => { const n = performance.now(); if (taps.length && n - taps[taps.length - 1] > 2000) taps.length = 0; taps.push(n); if (taps.length > 6) taps.shift(); if (taps.length >= 2) { const avg = (taps[taps.length - 1] - taps[0]) / (taps.length - 1); api.set('bpm', Math.max(20, Math.min(300, Math.round(60000 / avg)))); if (api.playing) api.play(); } };
        tap.addEventListener('click', doTap);
        const onKey = (e) => { if (!document.body.contains(tap)) { document.removeEventListener('keydown', onKey); return; } if ((e.key === 't' || e.key === 'T') && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) doTap(); if (e.code === 'Space' && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName)) { e.preventDefault(); api.playing ? api.stop() : api.play(); } };
        document.addEventListener('keydown', onKey);
        beatEl = h('div', { style: { display: 'flex', gap: '8px', marginLeft: '6px' } });
        api.tap = doTap;
        return [tap, beatEl];
      },
      live(o, ac, dest) {
        let next = ac.currentTime + 0.08, beat = 0, cur = Object.assign({}, o);
        const bufs = {};
        const clickBuf = (acc) => { const k = cur.sound + acc + cur.vol; if (!bufs[k]) { const c = new Float32Array(Math.round(ac.sampleRate * 0.08)); K.click(c, 0, ac.sampleRate, acc, cur.sound, cur.vol); const ab = ac.createBuffer(1, c.length, ac.sampleRate); ab.getChannelData(0).set(c); bufs[k] = ab; } return bufs[k]; };
        const dots = () => { PW.clear(beatEl); for (let i = 0; i < cur.beats; i++) beatEl.appendChild(h('span', { style: { width: '14px', height: '14px', borderRadius: '50%', background: 'var(--line-2)', transition: 'background .05s' } })); };
        dots();
        const flash = (i, when) => setTimeout(() => { const d = beatEl.children; for (let j = 0; j < d.length; j++) d[j].style.background = j === i ? (i === 0 && cur.accent ? 'var(--persimmon)' : 'var(--ink)') : 'var(--line-2)'; }, Math.max(0, (when - ac.currentTime) * 1000));
        const timer = setInterval(() => {
          while (next < ac.currentTime + 0.12) {
            const i = beat % cur.beats, s = ac.createBufferSource();
            s.buffer = clickBuf(cur.accent && i === 0); s.connect(dest); s.start(next); flash(i, next);
            next += 60 / cur.bpm; beat++;
          }
        }, 25);
        return { update(o2) { const nb = o2.beats !== cur.beats; cur = Object.assign({}, o2); if (nb) { beat = 0; dots(); } }, stop() { clearInterval(timer); PW.clear(beatEl); } };
      },
      render: (o) => K.clickTrack({ bpm: o.bpm, beats: o.beats, bars: o.bars, accent: o.accent, sound: o.sound, vol: o.vol, sampleRate: 44100 }),
      name: (o) => 'metronome-' + o.bpm + 'bpm-' + o.beats + '-' + o.bars + 'bars',
      note: 'The click is timed by the sound system, so it stays steady. On an iPhone, sound from this page follows the ring and silent switch.',
    };
  };
  PW.define('metronome', {
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.gen(spec(PW.audioKit)).mount(root));
      return { load: async () => {}, ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [], def = this;
      const host = t.document.createElement('div'); t.document.body.appendChild(host);
      const api = await def.mount(host).ready;

      api.set('bpm', 120); api.set('beats', 3); api.set('bars', 2); api.set('accent', true);
      const b = api.buffer(), c = b.channels[0], sr = b.sampleRate, at = (s) => { let m = 0; for (let i = Math.round(s * sr); i < Math.round(s * sr) + 200; i++) m = Math.max(m, Math.abs(c[i])); return m; };
      out.push({ name: '6 clicks half a second apart, the first of each bar louder', ok: Math.abs(K.duration(b) - 3.1) < 0.01 && at(0) > at(0.5) * 1.2 && at(1.5) > at(1.0) * 1.2 && at(0.25) < 0.01, info: [0, 0.5, 1, 1.5].map((s) => at(s).toFixed(2)).join(' ') });
      const t0 = Date.now(); let fake = 0; const real = t.window.performance.now; t.window.performance.now = () => fake;
      for (let i = 0; i < 4; i++) { fake = i * 500; api.tap(); }
      t.window.performance.now = real;
      out.push({ name: 'tapping every 500 ms sets 120 BPM', ok: api.o.bpm === 120, info: String(api.o.bpm) });
      const n0 = t.downloads.length; api.download();
      const dl = t.downloads[n0], back = dl ? await K.wavOf(dl.blob) : null;
      out.push({ name: 'downloads a WAV', ok: !!back && K.len(back) > 0 && /\.wav$/.test(dl.name), info: dl && dl.name });
      host.remove();
      return out;
    },
  });
})(window.PW);
