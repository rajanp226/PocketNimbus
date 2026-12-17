/* OCR PDF: turn a scanned PDF into one you can search and copy text from, or get its text as a .txt.
 * The page is built by the OCR kit in tools/_ocr-kit.js (Tesseract, offline). This file sets its wording and output. */
(function (PW) {
  'use strict';
  const PRESET = { id: 'pdf-ocr', output: 'pdf', title: 'Drop a scanned PDF to make it searchable', hint: 'Every page is read on this device. Pictures work too.' };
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
