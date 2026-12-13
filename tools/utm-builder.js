/* UTM Builder: Add campaign tracking tags to a link. Built on tools/_biz-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_biz-kit.js';
  PW.define('utm-builder', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => PW.bizKit.utm(root)); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const B = PW.bizKit.buildUtm, out = [];
      const r = B({ url: 'example.com/a?x=1', utm_source: 'News Letter', utm_medium: 'Email', utm_campaign: 'spring' }, true);
      out.push({ name: 'adds tags and keeps existing ones', ok: r.url === 'https://example.com/a?x=1&utm_source=news_letter&utm_medium=email&utm_campaign=spring' });
      out.push({ name: 'flags missing campaign', ok: B({ url: 'https://a.b', utm_source: 's' }, true).missing.includes('utm_campaign') });
      out.push({ name: 'rejects an empty address', ok: !!B({ url: '' }).error });
      return out;
    },
  });
})(window.PW);
