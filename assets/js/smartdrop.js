/* "Drop any file" on the home page: works out what kind of file it is and
   offers the tools that can open it. The file stays on this device and is
   handed straight to the tool page that is picked. */
(function () {
  const PW = window.PW;
  const h = PW.h;
  const IMG = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif', 'svg', 'ico', 'tif', 'tiff', 'heic', 'heif'];
  const DOCS = { ttf: ['font-inspector'], otf: ['font-inspector'], woff: ['font-inspector'], woff2: ['font-inspector'], ttc: ['font-inspector'], docx: ['word-editor', 'word-viewer', 'word-to-pdf'], xlsx: ['excel-editor', 'excel-viewer', 'excel-to-pdf'], xlsm: ['excel-editor', 'excel-viewer', 'excel-to-pdf'], xls: ['excel-editor', 'excel-viewer', 'excel-to-pdf'], ods: ['excel-editor', 'excel-viewer', 'excel-to-pdf'], csv: ['csv-studio', 'excel-editor', 'csv-analyzer', 'csv-cleaner', 'csv-to-json', 'csv-chart', 'csv-sort-filter', 'csv-duplicates', 'csv-validator', 'excel-viewer', 'csv-missing', 'csv-to-sql', 'csv-to-tsv', 'csv-delimiter', 'csv-formatter', 'csv-split-column', 'csv-merge-columns'], tsv: ['tsv-to-csv', 'csv-studio', 'excel-editor', 'csv-analyzer', 'excel-viewer'], json: ['json-studio', 'json-viewer', 'json-formatter', 'json-to-csv', 'json-validator', 'yaml-json', 'json-to-typescript', 'json-schema', 'json-minifier', 'json-sort-keys', 'json-flatten', 'json-path', 'json-to-sql'], yaml: ['yaml-json'], yml: ['yaml-json'], html: ['html-to-pdf'], htm: ['html-to-pdf'], md: ['markdown-to-pdf'], markdown: ['markdown-to-pdf'], txt: ['text-to-pdf', 'markdown-to-pdf'], pptx: ['powerpoint-viewer', 'powerpoint-editor', 'powerpoint-to-pdf'] };
  // medical scans and CAD drawings open in their viewers
  Object.assign(DOCS, { dcm: ['dicom-viewer', 'universal-viewer'], dicom: ['dicom-viewer', 'universal-viewer'], ima: ['dicom-viewer', 'universal-viewer'], dwg: ['dwg-viewer', 'universal-viewer'], dxf: ['dwg-viewer', 'universal-viewer'] });
  const DOC_TOOLS = ['word-editor', 'word-viewer', 'excel-editor', 'excel-viewer', 'powerpoint-editor', 'powerpoint-viewer', 'powerpoint-to-pdf', 'word-to-pdf', 'excel-to-pdf', 'html-to-pdf', 'markdown-to-pdf', 'text-to-pdf'];
  const TOP_PDF = ['pdf-viewer', 'pdf-editor', 'pdf-studio', 'pdf-compress', 'pdf-to-word', 'pdf-merge', 'pdf-split', 'pdf-organize', 'pdf-to-jpg', 'pdf-sign', 'pdf-protect', 'pdf-to-text', 'pdf-ocr', 'pdf-to-excel', 'pdf-to-markdown', 'pdf-rotate', 'pdf-watermark', 'pdf-page-numbers'];
  const AUDIO = ['mp3', 'wav', 'wave', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'flac', 'aif', 'aiff', 'weba', 'caf'];
  const VIDEO = ['mp4', 'm4v', 'mov', 'webm', 'mkv', 'ogv', '3gp'];
  const TOP_AUDIO = ['audio-trimmer', 'audio-converter', 'audio-volume', 'normalize-audio', 'audio-fade', 'audio-tempo', 'audio-pitch', 'audio-speed', 'remove-silence', 'audio-inspector', 'audio-waveform', 'audio-spectrogram'];
  const TOP_VIDEO = ['video-to-gif', 'video-trim', 'video-compress', 'extract-audio', 'mute-video', 'video-converter', 'video-frames', 'video-thumbnails', 'video-resize', 'video-crop', 'video-rotate', 'video-speed', 'video-inspector', 'audio-inspector'];
  const TOP_IMG = ['image-compress', 'image-resize', 'image-convert', 'remove-background', 'image-crop', 'images-to-pdf', 'image-rotate', 'image-watermark', 'remove-metadata', 'image-to-ico', 'image-upscale', 'passport-photo'];

  const ext = (f) => ((f.name || '').toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
  function kindOf(f) {
    const e = ext(f), t = (f.type || '').toLowerCase();
    if (e === 'pdf' || t === 'application/pdf') return 'pdf';
    if (e === 'tif' || e === 'tiff' || t === 'image/tiff') return 'tiff';
    if (DOCS[e]) return e === 'htm' ? 'html' : e === 'markdown' ? 'md' : e;
    if (e === 'doc') return 'doc';
    if (e === 'ppt') return 'ppt';
    if (t.startsWith('image/') || IMG.includes(e)) return 'image';
    if (t.startsWith('video/') || VIDEO.includes(e)) return 'video';
    if (t.startsWith('audio/') || AUDIO.includes(e)) return 'audio';
    return 'other';
  }
  const LABEL = { ttf: 'Font', otf: 'Font', woff: 'Font', woff2: 'Font', ttc: 'Font', pdf: 'PDF', tiff: 'TIFF image', image: 'Image', docx: 'Word document', pptx: 'PowerPoint file', xlsx: 'Excel spreadsheet', xlsm: 'Excel spreadsheet', xls: 'Old Excel spreadsheet', ods: 'Spreadsheet', csv: 'CSV file', zip: 'ZIP archive', pnenc: 'Locked file', tsv: 'Tab-separated file', json: 'JSON file', yaml: 'YAML file', yml: 'YAML file', ppt: 'Old PowerPoint file', html: 'Web page', md: 'Markdown file', txt: 'Text file', doc: 'Old Word document', audio: 'Sound file', video: 'Video', other: 'File' };

  Object.assign(LABEL, { dcm: 'DICOM scan', dicom: 'DICOM scan', ima: 'DICOM scan', dwg: 'AutoCAD drawing', dxf: 'DXF drawing' });

  /** The tools that fit these files, best first. */
  function suggest(files) {
    const kind = kindOf(files[0]), e = ext(files[0]).replace('jpeg', 'jpg').replace('tiff', 'tif').replace('heif', 'heic');
    const many = files.length > 1;
    const R = PW.REGISTRY;
    let ids = [];
    if (kind === 'pdf') {
      ids = (many ? ['pdf-merge', 'pdf-page-counter', 'pdf-compare'] : []).concat(TOP_PDF, R.filter((t) => t.id.startsWith('pdf-')).map((t) => t.id));
    } else if (kind === 'tiff') {
      const img = R.filter((t) => ['image-compress', 'image-resize', 'image-convert', 'image-crop', 'image-rotate', 'images-to-pdf', 'remove-metadata'].includes(t.id)).map((t) => t.id);
      ids = (many ? ['tiff-to-pdf', 'tiff-compress'] : []).concat(['tiff-viewer', 'tiff-editor', 'tiff-to-pdf', 'tiff-to-images', 'tiff-split', 'tiff-compress'], img);
    } else if (kind === 'image' && e === 'heic') {
      // most image tools need the browser to open the picture, and browsers cannot open HEIC; these tools read it themselves
      ids = ['heic-to-jpg', 'image-to-text', 'jpg-to-png', 'jpg-to-webp', 'png-to-jpg'];
    } else if (kind === 'image') {
      const ok = R.filter((t) => t.cat !== 'pdf' && t.cat !== 'generate' && t.cat !== 'media' && t.cat !== 'dev' && t.cat !== 'business' && t.cat !== 'social' && t.cat !== 'security' && t.cat !== 'data' && t.cat !== 'design' && t.cat !== 'writing' && t.cat !== 'utilities' && (t.cat !== 'tiff' || t.id === 'images-to-tiff') && !t.id.startsWith('pdf-') && !DOC_TOOLS.includes(t.id)).map((t) => t.id);
      const exact = ok.filter((id) => id.startsWith(e + '-to-'));
      const gifFirst = e === 'gif' && !many ? ['gif-editor', 'gif-compress', 'gif-resize', 'gif-crop', 'gif-speed', 'gif-reverse', 'gif-frames'] : [];
      ids = gifFirst.concat(exact).concat(many ? ['images-to-pdf', 'photo-collage', 'image-compress', 'batch-resize'] : [], TOP_IMG, ok);
    } else if (kind === 'audio') {
      ids = (many ? ['audio-joiner', 'normalize-audio', 'audio-converter'] : []).concat(TOP_AUDIO, R.filter((t) => t.cat === 'media' && t.id.startsWith('audio-') || ['reverse-audio', 'stereo-to-mono'].includes(t.id)).map((t) => t.id));
    } else if (kind === 'video') {
      ids = TOP_VIDEO;
    } else if (DOCS[kind]) ids = DOCS[kind];
    const ARC = ['zip', 'tar', 'gz', 'tgz'];
    if (e === 'pnenc') ids = ['file-decrypt'].concat(ids);
    else if (ARC.includes(e)) ids = ['zip-extract', 'zip-browser'].concat(ids);
    if (kind === 'doc' || kind === 'ppt') { if (!many) ids = ['universal-viewer'].concat(ids); } // shows the text of old Word and PowerPoint files
    else ids = ids.concat(many ? ['zip-create', 'duplicate-files', 'batch-rename', 'file-size-analyzer', 'file-compare'] : [], (many ? [] : ['universal-viewer']).concat(['file-type-detector', 'file-inspector', 'file-hash', 'file-encrypt', 'hex-viewer']));
    const seen = new Set();
    return ids.filter((id) => !seen.has(id) && seen.add(id)).map(PW.toolMeta).filter(Boolean);
  }

  function size(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }

  /** Build the drop card. onCategory(catId) lets the home page show a whole group. */
  function card(onCategory) {
    const out = h('div', { class: 'nb-drop-out', hidden: true, 'aria-live': 'polite' });
    const input = h('input', { type: 'file', multiple: true, hidden: true });
    const zone = h('div', { class: 'nb-drop', role: 'button', tabindex: '0', 'aria-label': 'Drop any file, or choose one' },
      h('span', { class: 'nb-drop-icon' }, PW.icon('upload', 26)),
      h('span', { class: 'nb-drop-text' }, h('b', null, 'Drop any file here'), h('small', null, 'or click to choose one. Images, PDFs, Word, Excel, PowerPoint, HTML, Markdown, text, sound, video and ZIP files, or anything else. I’ll show what you can do with it.')),
      input);
    const open = () => input.click();
    zone.addEventListener('click', (e) => { if (e.target !== input) open(); });
    zone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    input.addEventListener('change', () => { if (input.files.length) show(Array.from(input.files)); input.value = ''; });

    function show(files) {
      const kind = kindOf(files[0]), list = suggest(files);
      PW.clear(out); out.hidden = false;
      const name = files.length > 1 ? files.length + ' files' : files[0].name;
      out.appendChild(h('p', { class: 'nb-drop-what' }, PW.icon(kind === 'pdf' ? 'file-text' : kind === 'tiff' ? 'images' : kind === 'image' ? 'image' : kind === 'audio' ? 'music' : kind === 'video' ? 'clapperboard' : 'file', 16),
        h('b', null, name), ' · ' + LABEL[kind] + (files.length > 1 ? 's' : '') + ' · ' + size(files.reduce((a, f) => a + (f.size || 0), 0))));
      if (!list.length) {
        out.appendChild(h('p', { class: 'nb-drop-none' }, kind === 'doc' || kind === 'ppt'
          ? (kind === 'doc' ? 'This is an old .doc file. Open it in Word or Google Docs, save it as .docx, then drop it here again.' : 'This is an old .ppt file. Open it in PowerPoint or Google Slides, save it as .pptx, then drop it here again.')
          : 'PocketNimbus can’t open this kind of file yet. It works with images, PDFs, Word (.docx), Excel (.xlsx, .xls), CSV, JSON, YAML, PowerPoint (.pptx), HTML, Markdown, text, sound and video files.'));
        return;
      }
      out.appendChild(h('p', { class: 'nb-drop-ask' }, 'What would you like to do?'));
      const grid = h('div', { class: 'nb-drop-tools' });
      const add = (t) => {
        const cat = PW.category(t.cat);
        const b = h('button', { type: 'button', class: 'nb-drop-tool tint-' + cat.tint },
          h('span', { class: 'ti' }, PW.icon(t.icon, 18)), h('span', null, h('b', null, t.name), h('small', null, t.blurb)));
        b.dataset.pnApp = t.id;
        b.addEventListener('click', () => { PW.handoff = files.slice(); location.hash = '#/t/' + t.id; });
        grid.appendChild(b);
      };
      list.slice(0, 9).forEach(add);
      out.appendChild(grid);
      if (list.length > 9) {
        const more = h('button', { type: 'button', class: 'btn btn-soft nb-drop-more' }, 'Show all ' + list.length + ' tools that fit');
        more.addEventListener('click', () => { list.slice(9).forEach(add); more.remove(); });
        out.appendChild(more);
      }
      if (onCategory && (kind === 'pdf' || kind === 'tiff' || kind === 'image' || kind === 'audio' || kind === 'video') && out.scrollIntoView) out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    /* drag a file anywhere over the home page */
    let depth = 0;
    const isFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
    const onEnter = (e) => { if (!isFiles(e) || !zone.isConnected) return; e.preventDefault(); depth++; zone.classList.add('over'); };
    const onOver = (e) => { if (isFiles(e) && zone.isConnected) e.preventDefault(); };
    const onLeave = () => { if (--depth <= 0) { depth = 0; zone.classList.remove('over'); } };
    const onDrop = (e) => {
      if (!zone.isConnected) { cleanup(); return; }
      if (!isFiles(e)) return;
      e.preventDefault(); depth = 0; zone.classList.remove('over');
      const files = Array.from(e.dataTransfer.files || []);
      if (files.length) show(files);
    };
    function cleanup() { ['dragenter', 'dragover', 'dragleave', 'drop'].forEach((t, i) => document.removeEventListener(t, [onEnter, onOver, onLeave, onDrop][i])); }
    document.addEventListener('dragenter', onEnter); document.addEventListener('dragover', onOver);
    document.addEventListener('dragleave', onLeave); document.addEventListener('drop', onDrop);
    window.addEventListener('hashchange', function once() { cleanup(); window.removeEventListener('hashchange', once); });

    return { el: h('div', { class: 'nb-dropwrap' }, zone, out), show };
  }

  PW.smartDrop = { card, suggest, kindOf };
})();
