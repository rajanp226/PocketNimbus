/* Webcam Recorder: record video from the camera with sound, front or back camera on a
   phone, then download it or open it in Video Trimmer. Uses tools/_video-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_video-kit.js';
  const RES = { 480: [640, 480], 720: [1280, 720], 1080: [1920, 1080] };
  const spec = (V) => ({
    id: 'webcam-recorder', base: 'camera-recording', icon: 'video', what: 'camera', heading: 'Camera recorder', startLabel: 'Start recording',
    intro: 'Press Start, allow the camera, and recording begins. You can pause and carry on.',
    defaults: { facing: 'user', res: 720, mic: true, mirror: true, vbps: 5000000 },
    controls: [
      { type: 'seg', key: 'facing', label: 'Camera', options: [['user', 'Front'], ['environment', 'Back']] },
      { type: 'seg', key: 'res', label: 'Size', options: [[480, '480p'], [720, '720p'], [1080, '1080p']] },
      { type: 'select', key: 'vbps', label: 'Quality', options: [[2500000, 'Smaller file'], [5000000, 'Balanced'], [8000000, 'Sharper']] },
      { type: 'toggle', key: 'mic', label: 'Record sound' },
      { type: 'toggle', key: 'mirror', label: 'Mirror the preview (the file is not mirrored)' },
    ],
    note: 'On a computer, Front means the built-in or first camera. On an iPhone, recording stops if you leave Safari or lock the screen.',
    unsupported: V.noRecorder,
    mirror: (o) => o.mirror && o.facing === 'user',
    async getStream(o) {
      const r = RES[o.res] || RES[720];
      return { stream: await navigator.mediaDevices.getUserMedia({ video: { facingMode: o.facing || 'user', width: { ideal: r[0] }, height: { ideal: r[1] } }, audio: !!o.mic }) };
    },
    extra(api, box) {
      const b = PW.h('button', { type: 'button', class: 'btn btn-ghost btn-block' }, PW.icon('scissors', 16), PW.h('span', null, 'Trim it in Video Trimmer'));
      b.addEventListener('click', () => api.openIn('video-trim'));
      box.appendChild(b);
    },
  });
  PW.define('webcam-recorder', {
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.videoKit.recTool(spec(PW.videoKit)).mount(root)); return { load: async () => {}, ready }; },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const out = [], host = t.document.createElement('div'); t.document.body.appendChild(host);
      const api = await this.mount(host).ready;
      out.push({ name: 'says plainly when the camera can’t be used here', ok: !api.msgEl.hidden && api.startBtn.disabled, info: api.msgEl.textContent });
      out.push({ name: 'front and back camera choice', ok: /Front/.test(host.textContent) && /Back/.test(host.textContent) });
      host.remove();
      return out;
    },
  });
})(window.PW);
