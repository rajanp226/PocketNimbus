/* QR Generator: QR codes for links, text, Wi-Fi, email, phone numbers and contacts. Built on tools/_code-kit.js. */
(function (PW) {
  'use strict';
  const load = () => PW.loadScript('tools/_biz-kit.js').then(() => PW.loadScript('tools/_code-kit.js'));
  PW.define('qr-generator', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.codeKit.qrTool(root, false)); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const out = [];
      const q = PW.codeKit.qr('https://example.com', 'M'); out.push({ name: 'a short link fits in version 2', ok: q.version === 2 && q.size === 25 });
      out.push({ name: 'Wi-Fi text is escaped', ok: PW.codeKit.PAYLOADS.wifi.make({ ssid: 'My;Net', pass: 'p:w', sec: 'WPA', hidden: 'no' }) === 'WIFI:T:WPA;S:My\\;Net;P:p\\:w;;' });
      out.push({ name: 'too much text is refused', ok: (() => { try { PW.codeKit.qr('x'.repeat(3000), 'H'); return false; } catch (e) { return true; } })() });
      return out;
    },
  });
})(window.PW);
