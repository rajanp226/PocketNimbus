/* Extract Audio: take the sound out of a video (MP4, WebM, MOV) or any media file and save it as WAV. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';

  const spec = (K) => ({
    id: 'extract-audio', title: 'Drop a video to take its sound out', icon: 'audio-lines',
    hint: 'MP4, WebM, MOV or any audio file. The video itself is not changed or uploaded.',
    defaults: { ch: 'keep', rate: 0 },
    controls: [
      { type: 'seg', key: 'ch', label: 'Channels', options: [['keep', 'As in the video'], ['mono', 'Mono']] },
      { type: 'select', key: 'rate', label: 'Sample rate', options: [[0, 'As in the video'], [16000, '16 kHz (speech, small)'], [44100, '44.1 kHz'], [48000, '48 kHz']] },
    ],
    note: 'Which video formats open depends on the browser: MP4 works almost everywhere, WebM not in older Safari.',
    process(b, o) { let r = +o.rate ? K.resampleTo(b, +o.rate) : b; return o.ch === 'mono' ? K.toMono(r) : r; },
    suffix: '-audio',
  });
  PW.define('extract-audio', {
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.mountWith(root, spec).ready);
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [], def = this;

      const m = await K.mountForTest(t, def), api = m.api;
      api.o.ch = 'mono'; await api.run();
      api.download(); const dl = t.downloads[t.downloads.length - 1];
      out.push({ name: 'sound saved as a mono WAV', ok: api.out.channels.length === 1 && /-audio\.wav$/.test(dl.name), info: dl.name });
      m.done();
      return out;
    },
  });
})(window.PW);
