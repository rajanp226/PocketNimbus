/* SSH Key Generator: Make an Ed25519 or RSA SSH key pair in OpenSSH format. Built on tools/_sec-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_sec-kit.js';
  PW.define('ssh-key-generator', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.secKit.mount(root, 'ssh-key-generator')); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const K = PW.secKit, out = [];
      const r = await K.sshKey({ type: 'rsa', bits: 2048, comment: 'test' }); out.push({ name: 'OpenSSH RSA key', ok: r.publicKey.startsWith('ssh-rsa AAAA') && r.privateKey.includes('BEGIN OPENSSH PRIVATE KEY') && r.fingerprint.startsWith('SHA256:') });
      return out;
    },
  });
})(window.PW);
