/* TIFF to JPG: save every page of a TIFF (or just the pages you pick) as JPG pictures.
 * The same tool as TIFF to Images, with the format set to JPG. Uses tools/tiff-to-images.js. */
(function (PW) {
  'use strict';
  const PRESET = { id: 'tiff-to-jpg', format: 'jpeg', title: 'Drop a TIFF to turn its pages into JPG', hint: 'Multi-page TIFFs give one JPG per page, in a ZIP.' };
  const host = () => (PW.tools['tiff-to-images'] ? Promise.resolve() : PW.loadScript('tools/tiff-to-images.js')).then(() => PW.tools['tiff-to-images']);
  PW.define('tiff-to-jpg', {
    mountWait: 1500,
    mount(root) {
      const ready = host().then((t) => t.mountPreset(root, PRESET).ready);
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
  });
})(window.PW);
