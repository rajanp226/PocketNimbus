/* PDF to JPG: saves the pages you pick as JPG images (photo-friendly files that are small and open anywhere).
 * The work is shared with the other page-to-image tools in tools/_pdf-pages-out.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_pdf-kit.js', OUT = 'tools/_pdf-pages-out.js';
  const both = () => PW.loadScript(KIT).then(() => PW.loadScript(OUT));

  PW.define('pdf-to-jpg', {
    mountWait: 1500,
    mount(root) {
      const ready = both().then(() => PW.pdfKit.tool(PW.pdfPagesOut.spec(PW.pdfKit, 'jpeg')).mount(root));
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    testFiles: ['pages-10.pdf', 'locked.pdf'],
    async selfTest(t) {
      await both();
      const out = await PW.pdfPagesOut.selfTest(t, this, 'jpeg');
      // A locked PDF asks for its password (answered here by the test) and then shows its pages
      const K = PW.pdfKit, keep = K.askPassword, asked = [];
      K.askPassword = async (name, wrong) => { asked.push(wrong); return asked.length === 1 ? 'nope' : 'pixel'; };
      const host = t.document.createElement('div'); t.document.body.appendChild(host);
      try {
        const api = await this.mount(host).ready;
        await api.load([t.files['locked.pdf']]);
        await new Promise((r) => setTimeout(r, 300));
        const thumbs = host.querySelectorAll('.pk-thumb, .pk-page, [data-page]').length;
        out.push({ name: 'a locked PDF asks for its password, says when it is wrong, then opens', ok: asked.length === 2 && asked[0] === false && asked[1] === true && /Opened with its password/.test(host.textContent), info: asked.length + ' asks, ' + thumbs + ' pages shown' });
      } finally { K.askPassword = keep; host.remove(); }
      return out;
    },
  });
})(window.PW);
