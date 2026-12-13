/* Decrypt File: open a .pnenc file made with Encrypt File. Type the passphrase and get the original file back
 * with its original name. Everything happens on the device. Uses tools/_file-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_file-kit.js', h = (...a) => PW.h(...a);

  function mountTool(root) {
    const K = PW.fileKit;
    const st = { pass: '', show: false };
    let files = [], list, info, passInput;
    function render() {
      if (!list) return;
      PW.clear(list);
      files.forEach((r) => list.appendChild(h('div', { class: 'fk-head', style: 'border-bottom:1px solid var(--line);padding:6px 0;margin:0' },
        h('span', { class: 'fk-name' }, r.file.name), h('span', { class: r.ok ? 'fk-muted' : 'fk-bad' }, r.ok ? PW.formatBytes(r.file.size) : 'Not a file from Encrypt File'))));
      info.textContent = files.some((r) => r.ok) ? 'Type the passphrase that was used to lock ' + (files.length > 1 ? 'them' : 'it') + '.' : '';
    }
    async function run() {
      const ok = files.filter((r) => r.ok);
      if (!ok.length) return PW.toast('Add a .pnenc file first.', 'error');
      if (!st.pass) return PW.toast('Type the passphrase.', 'error');
      const outs = [];
      for (const r of ok) {
        info.textContent = 'Opening ' + r.file.name + '…'; await PW.nextFrame();
        try { outs.push(await K.decrypt(await K.bytesOf(r.file), st.pass)); }
        catch (e) { info.textContent = ''; PW.toast(r.file.name + ': ' + e.message, 'error'); if (passInput) passInput.select(); return null; }
      }
      if (outs.length === 1) PW.download(new Blob([outs[0].bytes], { type: K.mimeOfName(outs[0].name) }), outs[0].name);
      else PW.download(await K.zip.make(outs.map((o) => ({ name: o.name, data: o.bytes })), 6, true), 'unlocked-files.zip');
      info.textContent = 'Unlocked: ' + outs.map((o) => o.name + ' (' + PW.formatBytes(o.bytes.length) + ')').join(', ') + '.';
      return outs;
    }
    const api = { st, run, get files() { return files; }, load: (f, s) => sh.load(f, s) };
    const sh = K.frame(root, {
      title: 'Drop a locked .pnenc file', icon: 'lock-open', accept: '.pnenc,*/*',
      hint: 'Files made with Encrypt File. You need the passphrase that locked them.',
      sampleLabel: 'or try a locked sample',
      samples: async (all) => [new File([await K.encrypt(new Uint8Array(await all[0].arrayBuffer()), all[0].name, 'pocketnimbus')], 'notes.txt.pnenc')],
      onReady(s) {
        list = h('div');
        s.main.appendChild(K.card('Locked files', [K.btn('Add files', 'plus', () => s.pick())], list));
        s.panelBody.appendChild(PW.ui.panel([
          { type: 'custom', render: (state, set) => { passInput = h('input', { class: 'input', type: 'password', autocomplete: 'current-password', placeholder: 'Passphrase', 'aria-label': 'Passphrase' }); passInput.addEventListener('input', () => set('pass', passInput.value)); passInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); }); return h('div', null, h('label', { class: 'fk-muted' }, 'Passphrase'), passInput); }, sync: (el, state) => { el.querySelector('input').type = state.show ? 'text' : 'password'; } },
          { type: 'toggle', key: 'show', label: 'Show passphrase' },
          { type: 'note', text: 'The sample is locked with the passphrase pocketnimbus.' },
        ], st, () => {}));
        info = h('div', { class: 'fk-result' });
        s.footer.appendChild(K.exportBox('Unlock', info, K.bigBtn('Decrypt and download', 'lock-open', run, true)));
      },
      async onLoad(fs) { for (const f of fs) files.push({ file: f, ok: K.isEncrypted(await K.head(f, 8)) }); render(); },
      onReset() { files = []; },
    });
    return api;
  }

  PW.define('file-decrypt', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => mountTool(root)); return { load: async (f, s) => (await ready).load(f, s), ready }; },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.fileKit, out = [];
      const root = h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready;
      const plain = new TextEncoder().encode('secret plan');
      const locked = new File([await K.encrypt(plain, 'plan.txt', 'hunter22')], 'plan.txt.pnenc');
      await api.load([locked, t.files['logo.png']]);
      out.push({ name: 'a .pnenc file is recognised, a PNG is not', ok: api.files[0].ok && !api.files[1].ok });
      api.st.pass = 'wrong-one';
      out.push({ name: 'a wrong passphrase gives nothing', ok: (await api.run()) === null });
      api.st.pass = 'hunter22'; t.downloads.length = 0;
      await api.run();
      const d = t.downloads[0];
      out.push({ name: 'the right passphrase gives back plan.txt', ok: d && d.name === 'plan.txt' && new TextDecoder().decode(await t.blobBytes(d.blob)) === 'secret plan' });
      root.remove();
      return out;
    },
  });
})(window.PW);
