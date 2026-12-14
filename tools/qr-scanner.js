/* QR Scanner: Read a QR code with the camera or from a photo, on this device. Built on tools/_util-kit.js and vendor/jsqr. */
(function (PW) {
  'use strict';
  const load = () => PW.loadScript('tools/_util-core.js').then(() => PW.loadScript('tools/_util-kit.js')).then(() => PW.lib('jsqr')).then(() => PW.loadScript('tools/_code-kit.js'));
  PW.define('qr-scanner', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.utilKit.mount(root, 'qr-scanner')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const K = PW.utilKit, U = PW.utilCore, out = [], root = PW.h('div'); document.body.appendChild(root);
      const api = await K.mount(root, 'qr-scanner'); await PW.sleep(30);
      out.push({ name: 'shows its screen', ok: !!root.querySelector('.out-card') });
      const text = 'WIFI:S:Home Net;T:WPA;P:pass\\;word;;';
      const got = api.decode(U.qrPixels(PW.codeKit.qr(text, 'M'), 4));
      out.push({ name: 'reads a QR code made by the QR Generator', ok: got === text, detail: String(got) });
      out.push({ name: 'reads the Wi-Fi details', ok: U.qrMeaning(text).some((r) => r[0] === 'Network name' && r[1] === 'Home Net') });
      api.show(text); out.push({ name: 'shows the result', ok: /Home Net/.test(root.textContent) });
      api.stop(); root.remove();
      return out;
    },
  });
})(window.PW);
