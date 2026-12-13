/* Voice Recorder: record from the microphone, pause and carry on, then download it,
   save it as WAV or open it in Audio Trimmer. Uses tools/_video-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_video-kit.js';
  const h = PW.h;
  const spec = (V) => ({
    id: 'voice-recorder', base: 'voice-recording', icon: 'mic', what: 'microphone', heading: 'Voice recorder', audioOnly: true,
    intro: 'Press Start and talk. You can pause and carry on. The bar shows how loud it is.',
    defaults: { clean: true, abps: 128000 },
    controls: [
      { type: 'toggle', key: 'clean', label: 'Reduce echo and background noise' },
      { type: 'select', key: 'abps', label: 'Quality', options: [[64000, 'Smaller file (voice)'], [128000, 'Balanced'], [192000, 'Best (music)']] },
    ],
    note: 'Turn noise reduction off to record music. On an iPhone, recording stops if you leave Safari or lock the screen.',
    unsupported: V.noRecorder,
    async getStream(o) {
      const c = !!o.clean;
      return { stream: await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: c, noiseSuppression: c, autoGainControl: c } }) };
    },
    extra(api, box) {
      const wav = h('button', { type: 'button', class: 'btn btn-soft btn-block' }, PW.icon('download', 16), h('span', null, 'Save as WAV'));
      const trim = h('button', { type: 'button', class: 'btn btn-ghost btn-block' }, PW.icon('scissors', 16), h('span', null, 'Trim it in Audio Trimmer'));
      wav.addEventListener('click', async () => {
        if (!api.blob) return;
        await PW.loadScript('tools/_audio-kit.js');
        const K = PW.audioKit;
        try { const b = await K.decode(new File([api.blob], api.name, { type: api.blob.type })); PW.download(K.encodeWav(b, 16), api.name.replace(/\.[^.]+$/, '') + '.wav'); }
        catch (e) { PW.toast('This browser can’t turn its own recording into WAV. Download it as it is instead.'); }
      });
      trim.addEventListener('click', () => api.openIn('audio-trimmer'));
      box.append(wav, trim);
    },
  });
  PW.define('voice-recorder', {
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.videoKit.recTool(spec(PW.videoKit)).mount(root)); return { load: async () => {}, ready }; },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const out = [], host = t.document.createElement('div'); t.document.body.appendChild(host);
      const api = await this.mount(host).ready;
      out.push({ name: 'says plainly when the microphone can’t be used here', ok: !api.msgEl.hidden && api.startBtn.disabled, info: api.msgEl.textContent });
      out.push({ name: 'has Save as WAV and Trim buttons', ok: /Save as WAV/.test(host.textContent) && /Audio Trimmer/.test(host.textContent) });
      const R = PW.videoKit;
      out.push({ name: 'recordings are named by type', ok: R.extFor('audio/mp4') === 'm4a' && R.extFor('audio/webm') === 'webm' && R.extFor('video/mp4') === 'mp4' && R.extFor('audio/ogg') === 'ogg' });
      host.remove();
      return out;
    },
  });
})(window.PW);
