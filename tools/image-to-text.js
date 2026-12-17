/* Image to Text (OCR): read the words in photos, screenshots and scans, then copy them or save a .txt.
 * The page is built by the OCR kit in tools/_ocr-kit.js (Tesseract, offline). This file sets its wording and output. */
(function (PW) {
  'use strict';
  const PRESET = { id: 'image-to-text', output: 'text', title: 'Drop a picture or scan to read its text', hint: 'Photos, screenshots, scans and PDFs. Several at once is fine.' };
  const kit = () => PW.loadScript('tools/_pdf-kit.js').then(() => PW.loadScript('tools/_ocr-kit.js')).then(() => PW.ocrKit);
  kit().catch(() => {}); // start loading straight away

  PW.define(PRESET.id, {
    mountWait: 1500,
    testFiles: ['ocr.png'],
    mount(root) {
      const ready = kit().then((k) => k.mount(root, PRESET));
      ready.catch(() => root.appendChild(PW.ui.error('This tool could not load. Reload the page to try again.')));
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    selfTest(t) { return kit().then((k) => k.selfTest(t, PRESET)); },
  });
})(window.PW);
