/* Screen Recorder: record a screen, window or browser tab, with its sound and your
   microphone if you like. Uses tools/_video-kit.js. Phones can't share their screen
   from a web page, so this works on computers. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_video-kit.js';
  const spec = (V) => ({
    id: 'screen-recorder', base: 'screen-recording', icon: 'monitor', what: 'screen', heading: 'Screen recorder', startLabel: 'Choose what to record',
    intro: 'Press the button, pick a screen, window or tab, and recording starts. Stop it here or with your browser’s Stop sharing button.',
    defaults: { fps: 30, audio: true, mic: false, vbps: 5000000 },
    controls: [
      { type: 'seg', key: 'fps', label: 'Frames per second', options: [[15, '15'], [30, '30'], [60, '60']] },
      { type: 'select', key: 'vbps', label: 'Quality', options: [[2500000, 'Smaller file'], [5000000, 'Balanced'], [10000000, 'Sharper']] },
      { type: 'toggle', key: 'audio', label: 'Record the sound it plays' },
      { type: 'toggle', key: 'mic', label: 'Record my microphone too' },
    ],
    note: 'Chrome and Edge can record a tab’s sound (and on Windows, the whole screen’s sound). Safari and Firefox record the picture only, plus your microphone if you turn it on.',
    unsupported: () => {
      const md = navigator.mediaDevices;
      if (!md || !md.getDisplayMedia) return /iPhone|iPad|Android/i.test(navigator.userAgent || '') ? 'Phones and tablets don’t let web pages record the screen. Use the screen recording built into your phone, or open this page on a computer.' : 'This browser can’t share the screen with a web page. Try Chrome, Edge, Firefox or Safari on a computer.';
      return V.hasRecorder() ? '' : 'This browser can’t record. Chrome, Edge, Firefox and Safari 14.1 or newer can.';
    },
    async getStream(o) {
      const md = navigator.mediaDevices;
      const scr = await md.getDisplayMedia({ video: { frameRate: { ideal: +o.fps || 30 } }, audio: !!o.audio });
      let mic = null;
      if (o.mic) { try { mic = await md.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch (e) { mic = null; } }
      const sys = scr.getAudioTracks();
      if (!mic) return { stream: scr };
      if (!sys.length) return { stream: new MediaStream([...scr.getVideoTracks(), ...mic.getAudioTracks()]), done: () => mic.getTracks().forEach((t) => t.stop()) };
      // Mix the screen's sound and the microphone into one track.
      const AC = window.AudioContext || window.webkitAudioContext, ctx = new AC(), dest = ctx.createMediaStreamDestination();
      ctx.createMediaStreamSource(new MediaStream(sys)).connect(dest);
      ctx.createMediaStreamSource(mic).connect(dest);
      return { stream: new MediaStream([...scr.getVideoTracks(), ...dest.stream.getAudioTracks()]), done: () => { scr.getTracks().forEach((t) => t.stop()); mic.getTracks().forEach((t) => t.stop()); ctx.close().catch(() => {}); } };
    },
    extra(api, box) {
      const b = PW.h('button', { type: 'button', class: 'btn btn-ghost btn-block' }, PW.icon('scissors', 16), PW.h('span', null, 'Trim it in Video Trimmer'));
      b.addEventListener('click', () => api.openIn('video-trim'));
      box.appendChild(b);
    },
  });
  PW.define('screen-recorder', {
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.videoKit.recTool(spec(PW.videoKit)).mount(root)); return { load: async () => {}, ready }; },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const out = [], host = t.document.createElement('div'); t.document.body.appendChild(host);
      const api = await this.mount(host).ready;
      out.push({ name: 'says plainly when screen recording isn’t possible here', ok: !api.msgEl.hidden && /screen/i.test(api.msgEl.textContent) && api.startBtn.disabled, info: api.msgEl.textContent });
      host.remove();
      return out;
    },
  });
})(window.PW);
