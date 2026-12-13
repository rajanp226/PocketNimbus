/* Audio Converter: open MP3, M4A, OGG, FLAC or WAV and save it as WAV, with the sample rate and channels you need. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';

  const spec = (K) => ({
    id: 'audio-converter', title: 'Drop a sound file to convert it to WAV', icon: 'repeat-2',
    defaults: { rate: 0, ch: 'keep' },
    controls: [
      { type: 'select', key: 'rate', label: 'Sample rate', options: [[0, 'Keep as it is'], [8000, '8 kHz (phone)'], [16000, '16 kHz (speech)'], [22050, '22.05 kHz'], [44100, '44.1 kHz (CD)'], [48000, '48 kHz (video)'], [96000, '96 kHz']] },
      { type: 'seg', key: 'ch', label: 'Channels', options: [['keep', 'Keep'], ['mono', 'Mono'], ['stereo', 'Stereo']] },
    ],
    note: 'Browsers read most formats but can only write WAV here without extra downloads. 16-bit WAV is what most apps expect.',
    process(b, o) {
      let r = +o.rate ? K.resampleTo(b, +o.rate) : b;
      if (o.ch === 'mono') r = K.toMono(r); else if (o.ch === 'stereo') r = K.toChannels(r, 2);
      return r;
    },
    suffix: '', summary: (api) => K.describe(api.buf) + ' → ' + K.describe(api.out),
  });
  PW.define('audio-converter', {
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.mountWith(root, spec).ready);
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [], def = this;

      const m = await K.mountForTest(t, def), api = m.api;
      api.o.rate = 16000; api.o.ch = 'mono'; await api.run();
      out.push({ name: '22.05 kHz stereo to 16 kHz mono', ok: api.out.sampleRate === 16000 && api.out.channels.length === 1 && Math.abs(K.duration(api.out) - K.duration(api.buf)) < 0.01, info: K.describe(api.out) });
      api.o.rate = 0; api.o.ch = 'keep'; await api.run();
      out.push({ name: 'keep leaves rate and channels', ok: api.out.sampleRate === api.buf.sampleRate && api.out.channels.length === 2 });
      m.done();
      return out;
    },
  });
})(window.PW);
