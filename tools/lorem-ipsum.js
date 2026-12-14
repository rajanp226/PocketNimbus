/* Lorem Ipsum: Placeholder paragraphs, sentences, words or lists as text, HTML or Markdown. Built on tools/_design-kit.js. */
(function (PW) {
  'use strict';
  const CORE = 'tools/_design-core.js', KIT = 'tools/_design-kit.js';
  const load = () => PW.loadScript(CORE).then(() => PW.loadScript(KIT)).then(() => PW.designKit.ready());
  PW.define('lorem-ipsum', {
    mountWait: 300,
    mount(root) { const ready = load().then(() => PW.designKit.mount(root, 'lorem-ipsum')); return { load: async () => {}, ready }; },
    async selfTest() {
      await load();
      const D = PW.designCore, K = PW.designKit, out = [];
      out.push({ name: 'Starts with Lorem ipsum', ok: /^Lorem ipsum dolor sit amet/.test(D.lorem({ unit: 'paragraphs', count: 2, classic: true, seed: 3 })) });
      return out;
    },
  });
})(window.PW);
