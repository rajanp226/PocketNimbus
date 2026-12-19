/* Image Compressor: one image or many. Compress by quality (Light, Balanced, Strong, Tiny or any value)
 * or by file size ("make it 100 KB or less"). Keeps or changes the format, reduces PNG colours like
 * TinyPNG, limits the width and height, and never gives back a file bigger than the original.
 * The preview is the real saved file decoded again, so you see the true result.
 * Shares its engine with Batch Compress (tools/batch-compress.js) and tools/_batch-kit.js. */
(function (PW) {
  'use strict';

  PW.define('image-compress', {
    testFiles: ['photo.jpg', 'screenshot.png', 'animation.gif', 'vector.svg'],
    mount(root) {
      const ready = PW.loadScript('tools/_batch-kit.js')
        .then(() => PW.loadScript('tools/batch-compress.js'))
        .then(() => PW.batchKit.create(root, PW.compressSpec(PW.batchKit, {
          id: 'image-compress', icon: 'file-down', zipName: 'compressed-images',
          title: 'Drop images to compress',
          hint: 'JPG, PNG, WebP, AVIF, TIFF and more. One image or a whole folder. The preview shows the real compressed result.',
        })));
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) {
      const host = t.document.createElement('div'); t.document.body.appendChild(host);
      const api = await this.mount(host).ready;
      await api.load([t.files['photo.jpg'], t.files['screenshot.png']]);
      const run = async (x) => { Object.assign(api.o, x); api.changed(); return api.processAll(); };
      const q = await run({ goal: 'quality', format: 'keep', quality: 50, maxW: 0, maxH: 0, pngColors: 64 });
      const goal = Math.round(t.files['photo.jpg'].size / 1024 / 3);
      const sz = await run({ goal: 'size', targetKB: goal, format: 'keep' });
      // GIFs stay animated GIFs and SVGs stay SVGs when the format is kept
      await api.load([t.files['animation.gif'], t.files['vector.svg']]);
      const gs = (await run({ goal: 'quality', format: 'keep', quality: 50, maxW: 0, maxH: 0 })).slice(-2).map((r) => r || { blob: new Blob([]) });
      const head = async (b) => new TextDecoder().decode(new Uint8Array(await b.slice(0, 200).arrayBuffer()));
      const gifHead = await head(gs[0].blob), svgHead = await head(gs[1].blob);
      let gifFrames = 0; try { await PW.loadScript('tools/_gif-kit.js'); gifFrames = (await PW.gifKit.decode(await gs[0].blob.arrayBuffer())).frames.length; } catch (e) { /* stays 0 */ }
      host.remove();
      return [
        { name: 'an animated GIF stays an animated GIF, never bigger', ok: gifHead.startsWith('GIF') && gifFrames > 1 && gs[0].blob.size <= t.files['animation.gif'].size, info: gifFrames + ' frames, ' + PW.formatBytes(gs[0].blob.size) },
        { name: 'an SVG stays an SVG, never bigger', ok: /<svg|<\?xml/.test(svgHead) && gs[1].blob.size <= t.files['vector.svg'].size, info: PW.formatBytes(gs[1].blob.size) + ' from ' + PW.formatBytes(t.files['vector.svg'].size) },
        { name: 'quality 50 makes the photo smaller', ok: q[0].blob.size < t.files['photo.jpg'].size, info: PW.formatBytes(q[0].blob.size) },
        { name: 'file size goal fits', ok: sz[0].blob.size <= goal * 1024, info: PW.formatBytes(sz[0].blob.size) + ' for ' + goal + ' KB' },
        { name: 'nothing comes out bigger', ok: q.every((r, i) => r.blob.size <= [t.files['photo.jpg'], t.files['screenshot.png']][i].size) },
      ];
    },
  });
})(window.PW);
