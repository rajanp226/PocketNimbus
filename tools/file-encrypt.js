/* Encrypt File: lock any file with a passphrase. AES-256-GCM, with the key made from the passphrase by
 * PBKDF2-SHA-256 (600,000 rounds) and a fresh random salt each time. The file's name goes inside the locked
 * part too. The result is a .pnenc file that Decrypt File opens. Uses the browser's own Web Crypto and
 * tools/_file-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_file-kit.js', h = (...a) => PW.h(...a);

  function strength(p) {
    if (!p) return ['', ''];
    let pool = 0; if (/[a-z]/.test(p)) pool += 26; if (/[A-Z]/.test(p)) pool += 26; if (/\d/.test(p)) pool += 10; if (/[^a-zA-Z0-9]/.test(p)) pool += 33;
    const words = p.trim().split(/[\s\-_.]+/).filter((w) => w.length >= 3).length;
    const bits = Math.max(p.length * Math.log2(pool || 1), words >= 4 ? words * 11 : 0);
    return bits < 40 ? ['Weak', 'fk-bad'] : bits < 64 ? ['Fair', 'fk-muted'] : ['Strong', 'fk-ok'];
  }

  function mountTool(root) {
    const K = PW.fileKit;
    const st = { pass: '', pass2: '', show: false };
    let files = [], list, info, meter, panel;
    function render() {
      if (!list) return;
      PW.clear(list);
      files.forEach((f) => list.appendChild(h('div', { class: 'fk-head', style: 'border-bottom:1px solid var(--line);padding:6px 0;margin:0' },
        h('span', { class: 'fk-name' }, f.name), h('span', { class: 'fk-muted' }, PW.formatBytes(f.size), ' ', K.btn('', 'x', () => { files.splice(files.indexOf(f), 1); render(); })))));
      const [w, c] = strength(st.pass);
      meter.className = c; meter.textContent = w ? 'Passphrase: ' + w + (w === 'Weak' ? '. Use a longer one, such as four or five random words.' : '') : '';
      info.textContent = files.length ? K.plural(files.length, 'file') + ' to lock. Keep the passphrase safe: without it the file can not be opened again, by anyone.' : '';
    }
    async function run() {
      if (!files.length) return PW.toast('Add a file first.', 'error');
      if (st.pass.length < 6) return PW.toast('Use a passphrase of at least 6 characters.', 'error');
      if (st.pass !== st.pass2) return PW.toast('The two passphrases are not the same.', 'error');
      const outs = [];
      try {
        for (let i = 0; i < files.length; i++) {
          info.textContent = 'Locking ' + files[i].name + (files.length > 1 ? ' (' + (i + 1) + ' of ' + files.length + ')' : '') + '…';
          await PW.nextFrame();
          outs.push({ name: files[i].name + '.pnenc', blob: await K.encrypt(await K.bytesOf(files[i]), files[i].name, st.pass) });
        }
      } catch (e) { PW.toast(e.message, 'error'); info.textContent = ''; return null; }
      if (outs.length === 1) PW.download(outs[0].blob, outs[0].name);
      else { const items = []; for (const o of outs) items.push({ name: o.name, data: new Uint8Array(await o.blob.arrayBuffer()) }); PW.download(await K.zip.make(items, 0), 'locked-files.zip'); }
      info.textContent = 'Done. ' + K.plural(outs.length, 'file') + ' locked. Open ' + (outs.length > 1 ? 'them' : 'it') + ' again with Decrypt File and the same passphrase.';
      return outs;
    }
    const api = { st, get files() { return files; }, run, load: (f, s) => sh.load(f, s) };
    const sh = K.frame(root, {
      title: 'Drop a file to lock it', icon: 'lock',
      hint: 'Any kind of file. It is locked here on your device with AES-256, and never uploaded.',
      samples: (all) => [all[0]],
      onReady(s) {
        list = h('div');
        s.main.appendChild(K.card('Files to lock', [K.btn('Add files', 'plus', () => s.pick())], list));
        panel = PW.ui.panel([
          { type: 'custom', render: (state, set) => { const i = h('input', { class: 'input', type: 'password', autocomplete: 'new-password', placeholder: 'Passphrase', 'aria-label': 'Passphrase' }); i.addEventListener('input', () => set('pass', i.value)); return h('div', null, h('label', { class: 'fk-muted' }, 'Passphrase'), i); }, sync: (el, state) => { el.querySelector('input').type = state.show ? 'text' : 'password'; } },
          { type: 'custom', render: (state, set) => { const i = h('input', { class: 'input', type: 'password', autocomplete: 'new-password', placeholder: 'Type it again', 'aria-label': 'Passphrase again' }); i.addEventListener('input', () => set('pass2', i.value)); return h('div', null, h('label', { class: 'fk-muted' }, 'Again, to be sure'), i); }, sync: (el, state) => { el.querySelector('input').type = state.show ? 'text' : 'password'; } },
          { type: 'toggle', key: 'show', label: 'Show passphrase' },
          { type: 'custom', render: () => (meter = h('div')) },
          { type: 'note', text: 'AES-256-GCM, with the key made from your passphrase (PBKDF2-SHA-256, 600,000 rounds). Nobody, including PocketNimbus, can recover a lost passphrase.' },
        ], st, () => render());
        s.panelBody.appendChild(panel);
        info = h('div', { class: 'fk-result' });
        s.footer.appendChild(K.exportBox('Lock', info, K.bigBtn('Encrypt and download', 'lock', run, true)));
      },
      async onLoad(fs) { fs.forEach((f) => files.push(f)); render(); },
      onReset() { files = []; },
    });
    return api;
  }

  PW.define('file-encrypt', {
    testFiles: ['logo.png'], mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => mountTool(root)); return { load: async (f, s) => (await ready).load(f, s), ready }; },
    strength,
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.fileKit, out = [];
      const root = h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready;
      await api.load([t.files['logo.png']]);
      api.st.pass = api.st.pass2 = 'correct horse battery staple';
      t.downloads.length = 0;
      const outs = await api.run(), d = t.downloads[0];
      const bytes = d ? await t.blobBytes(d.blob) : new Uint8Array();
      out.push({ name: 'one .pnenc file downloaded, starting with the PNCRYPT1 mark', ok: !!outs && d.name === 'logo.png.pnenc' && K.isEncrypted(bytes) });
      const orig = await t.blobBytes(t.files['logo.png']);
      out.push({ name: 'the locked file does not contain the original bytes', ok: bytes.length > orig.length && K.toHex(bytes.subarray(40, 72)) !== K.toHex(orig.subarray(0, 32)) });
      const back = await K.decrypt(bytes, 'correct horse battery staple');
      out.push({ name: 'it opens again with the passphrase, same name and bytes', ok: back.name === 'logo.png' && back.bytes.length === orig.length && back.bytes.every((v, i) => v === orig[i]) });
      let wrong = false; try { await K.decrypt(bytes, 'nope'); } catch (e) { wrong = !!e.wrong; }
      out.push({ name: 'a wrong passphrase is refused', ok: wrong });
      api.st.pass2 = 'different';
      out.push({ name: 'mismatched passphrases stop the run', ok: (await api.run()) === undefined });
      out.push({ name: 'strength meter', ok: strength('abc')[0] === 'Weak' && strength('maple river lantern quiet')[0] === 'Strong' });
      root.remove();
      return out;
    },
  });
})(window.PW);
