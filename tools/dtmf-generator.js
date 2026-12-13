/* DTMF Generator: the tones a phone keypad makes, for any digits, to play or save as WAV. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';
  const h = PW.h;

  const spec = (K) => ({
    id: 'dtmf-generator', icon: 'phone', previewSec: 0,
    defaults: { digits: '555 0123', toneMs: 150, gapMs: 100, vol: 0.5 },
    controls: [
      { type: 'text', key: 'digits', label: 'Keys', placeholder: '0-9, *, #, A-D', hint: 'A comma makes a half-second pause. Other characters are skipped.' },
      { type: 'slider', key: 'toneMs', label: 'Tone length', min: 40, max: 1000, step: 10, unit: ' ms', reset: 150 },
      { type: 'slider', key: 'gapMs', label: 'Gap', min: 20, max: 1000, step: 10, unit: ' ms', reset: 100 },
      { type: 'slider', key: 'vol', label: 'Volume', min: 0.05, max: 1, step: 0.05, fmt: (v) => Math.round(v * 100) + '%', reset: 0.5 },
    ],
    readout: (o) => [K.dtmfClean(o.digits).replace(/,/g, ' ') || '—', '', 'Each key is two tones played together, as on a phone.'],
    view(api) {
      const pad = h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '8px', maxWidth: '360px' } });
      '123A456B789C*0#D'.split('').forEach((k) => {
        const b = h('button', { type: 'button', class: 'btn btn-soft', style: { fontFamily: 'var(--mono)', fontSize: '18px', padding: '12px 0', justifyContent: 'center' } }, k);
        b.addEventListener('click', () => { K.play(K.dtmf({ digits: k, toneMs: 200, gapMs: 0, vol: api.o.vol, sampleRate: 8000 })); api.set('digits', (api.o.digits || '') + k); });
        pad.appendChild(b);
      });
      const clr = h('button', { type: 'button', class: 'btn btn-ghost btn-sm' }, PW.icon('delete', 15), 'Clear');
      clr.addEventListener('click', () => api.set('digits', ''));
      api.pad = pad;
      document.querySelector && setTimeout(() => {}, 0);
      return h('div', { class: 'out-card ak-card' }, h('div', { class: 'ak-head' }, h('h3', null, 'Keypad'), clr), pad);
    },
    render: (o) => { const b = K.dtmf({ digits: o.digits || '0', toneMs: o.toneMs, gapMs: o.gapMs, vol: o.vol, sampleRate: 8000 }); return K.len(b) ? b : K.make(8000, 1, 800); },
    name: (o) => 'dtmf-' + (K.dtmfClean(o.digits).replace(/[^0-9A-D]/g, (c) => (c === '*' ? 's' : c === '#' ? 'h' : '')) || 'tones'),
  });
  PW.define('dtmf-generator', {
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.gen(spec(PW.audioKit)).mount(root));
      return { load: async () => {}, ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [], def = this;
      const host = t.document.createElement('div'); t.document.body.appendChild(host);
      const api = await def.mount(host).ready;

      api.set('digits', '1#'); api.set('toneMs', 200); api.set('gapMs', 50);
      const b = api.buffer(), sp = K.spectrogram(K.slice(b, 0, 1600), 1024, 1);
      const top = [...sp.data.keys()].sort((a, c) => sp.data[c] - sp.data[a]).slice(0, 6).map((k) => k * 8000 / 1024);
      const has = (f) => top.some((x) => Math.abs(x - f) < 12);
      out.push({ name: 'key 1 is 697 Hz plus 1209 Hz', ok: has(697) && has(1209), info: top.map(Math.round).join(',') });
      out.push({ name: 'two keys take 2 × (200 + 50) ms', ok: Math.abs(K.duration(b) - 0.5) < 0.002 });
      out.push({ name: 'keypad has 16 keys', ok: host.querySelectorAll('button').length >= 16 });
      const n0 = t.downloads.length; api.download();
      const dl = t.downloads[n0], back = dl ? await K.wavOf(dl.blob) : null;
      out.push({ name: 'downloads a WAV', ok: !!back && K.len(back) > 0 && /\.wav$/.test(dl.name), info: dl && dl.name });
      host.remove();
      return out;
    },
  });
})(window.PW);
