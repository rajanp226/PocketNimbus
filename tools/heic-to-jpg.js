/* HEIC to JPG: turn iPhone HEIC and HEIF photos into JPGs, one or many at once, on this device.
 * The page is built by the shared converter engine in tools/_format-convert.js, which reads HEIC with
 * libheif (tools/_heic.js and vendor/libheif/). This file sets its formats, copy and defaults. */
(function (PW) {
  'use strict';
  const CFG = {
    id: 'heic-to-jpg',
    from: 'heic',
    to: 'jpeg',
    frames: true,
    accept: '.heic,.heif,image/heic,image/heif,image/*',
    title: 'Drop HEIC photos to turn into JPG',
    hint: 'Add one HEIC or a whole batch from your iPhone. Other image types work too.',
    intro: 'iPhones save photos as HEIC, which many apps, sites and Windows PCs cannot open. Turn them into JPGs that open anywhere. The photo is read on this device and never uploaded.',
    notes: ['Photos come out the right way up, as the iPhone shows them.',
      'Live Photos give the still picture. Some HEIC files hold several pictures; pick one or save them all.'],
    defaults: { quality: 92 },
    testFiles: ['sample.heic', 'multi.heic'],
  };
  const kit = () => PW.loadScript('tools/_format-convert.js').then(() => PW.formatConvert);
  kit().catch(() => {}); // start loading the engine straight away
  PW.loadScript('tools/_heic.js').then(() => PW.heic.lib()).catch(() => {}); // and the HEIC reader

  PW.define(CFG.id, {
    testFiles: CFG.testFiles,
    mount(root) {
      const api = kit().then((k) => k.mount(root, CFG));
      api.catch(() => root.appendChild(PW.ui.error('This tool could not load. Reload the page to try again.')));
      return { load: (files, sample) => api.then((a) => a.load(files, sample)), api };
    },
    selfTest(t) { return kit().then((k) => k.selfTest(t, CFG)); },
  });
})(window.PW);
