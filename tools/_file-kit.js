/* Shared helpers for the Files tools: file type detection from the first bytes, checksums (MD5, SHA, CRC32),
 * reading ZIP, TAR and GZ archives entry by entry, passphrase encryption, CSV, and a few UI bits.
 * Loaded on demand with PW.loadScript('tools/_file-kit.js'); sets PW.fileKit. Everything stays on the device. */
(function (PW) {
  'use strict';
  if (PW.fileKit) return;
  const h = (...a) => PW.h(...a);

  PW.addStyle('file-kit', `
    .fk-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    .fk-table th, .fk-table td { text-align: left; padding: 7px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
    .fk-table th { font-weight: 600; color: var(--muted); font-size: 12px; text-transform: uppercase; letter-spacing: .03em; }
    .fk-table td.num, .fk-table th.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .fk-table tfoot td { font-weight: 600; border-bottom: 0; }
    .fk-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
    .fk-name { word-break: break-all; }
    .fk-hash { font-family: var(--mono); font-size: 12px; word-break: break-all; }
    .fk-ok { color: var(--pine-ink, var(--pine)); font-weight: 600; }
    .fk-bad { color: var(--persimmon-ink, var(--persimmon)); font-weight: 600; }
    .fk-muted { color: var(--muted); font-size: 12.5px; }
    .fk-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 10px; }
    .fk-head h3 { margin: 0; }
    .fk-tools { display: flex; gap: 6px; flex-wrap: wrap; }
    .fk-big { font-size: 28px; font-weight: 700; line-height: 1.1; margin: 2px 0 10px; }
    .fk-actions { display: grid; gap: 8px; }
    .fk-result { font-size: 13.5px; color: var(--ink-2); margin: 6px 0 10px; }
    .fk-tag { display: inline-block; padding: 1px 7px; border-radius: 99px; background: var(--surface-2); font-size: 12px; margin: 2px 4px 2px 0; }
    .fk-bar { height: 8px; border-radius: 99px; background: var(--surface-2); overflow: hidden; min-width: 60px; }
    .fk-bar > i { display: block; height: 100%; background: var(--pine); border-radius: 99px; }
    .fk-card + .fk-card { margin-top: 14px; }
    @media (max-width: 640px) { .fk-table { font-size: 12.5px; } .fk-table th, .fk-table td { padding: 6px 5px; } .fk-hide-sm { display: none; } }
  `);

  const plural = (n, w, ws) => n.toLocaleString('en-US') + ' ' + (n === 1 ? w : ws || w + 's');
  const exact = (n) => plural(n, 'byte');
  const extOf = (name) => ((String(name || '').toLowerCase().match(/\.([a-z0-9]{1,10})$/) || [])[1] || '');
  const baseOf = (name) => String(name || 'file').replace(/\.[a-z0-9]{1,10}$/i, '');
  const enc = new TextEncoder();
  const ascii = (u8, a, b) => { let s = ''; for (let i = a; i < Math.min(b, u8.length); i++) s += String.fromCharCode(u8[i]); return s; };
  const toHex = (u8, sep) => Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join(sep == null ? '' : sep);
  async function head(file, n) { return new Uint8Array(await file.slice(0, n || 4096).arrayBuffer()); }
  async function bytesOf(file) { return new Uint8Array(await file.arrayBuffer()); }

  /* ---------- file types: [ext, mime, label, group] ---------- */
  const TYPES = [
    ['jpg', 'image/jpeg', 'JPEG image', 'Images'], ['png', 'image/png', 'PNG image', 'Images'], ['gif', 'image/gif', 'GIF image', 'Images'],
    ['webp', 'image/webp', 'WebP image', 'Images'], ['avif', 'image/avif', 'AVIF image', 'Images'], ['heic', 'image/heic', 'HEIC photo (iPhone)', 'Images'],
    ['heif', 'image/heif', 'HEIF image', 'Images'], ['bmp', 'image/bmp', 'Bitmap image', 'Images'], ['tif', 'image/tiff', 'TIFF image', 'Images'],
    ['ico', 'image/vnd.microsoft.icon', 'Icon file', 'Images'], ['cur', 'image/x-icon', 'Cursor file', 'Images'], ['svg', 'image/svg+xml', 'SVG vector image', 'Images'],
    ['psd', 'image/vnd.adobe.photoshop', 'Photoshop document', 'Images'], ['jxl', 'image/jxl', 'JPEG XL image', 'Images'], ['apng', 'image/apng', 'Animated PNG', 'Images'],
    ['dng', 'image/x-adobe-dng', 'Camera raw (DNG)', 'Images'], ['cr2', 'image/x-canon-cr2', 'Canon raw photo', 'Images'], ['nef', 'image/x-nikon-nef', 'Nikon raw photo', 'Images'],
    ['mp4', 'video/mp4', 'MP4 video', 'Video'], ['m4v', 'video/x-m4v', 'M4V video', 'Video'], ['mov', 'video/quicktime', 'QuickTime video', 'Video'],
    ['webm', 'video/webm', 'WebM video', 'Video'], ['mkv', 'video/x-matroska', 'Matroska video', 'Video'], ['avi', 'video/x-msvideo', 'AVI video', 'Video'],
    ['3gp', 'video/3gpp', '3GP video', 'Video'], ['ogv', 'video/ogg', 'Ogg video', 'Video'], ['mpeg', 'video/mpeg', 'MPEG video', 'Video'],
    ['ts', 'video/mp2t', 'MPEG transport stream', 'Video'], ['flv', 'video/x-flv', 'Flash video', 'Video'], ['wmv', 'video/x-ms-wmv', 'Windows Media video', 'Video'],
    ['mp3', 'audio/mpeg', 'MP3 audio', 'Audio'], ['m4a', 'audio/mp4', 'M4A audio', 'Audio'], ['aac', 'audio/aac', 'AAC audio', 'Audio'],
    ['wav', 'audio/wav', 'WAV audio', 'Audio'], ['ogg', 'audio/ogg', 'Ogg audio', 'Audio'], ['opus', 'audio/opus', 'Opus audio', 'Audio'],
    ['flac', 'audio/flac', 'FLAC audio', 'Audio'], ['aiff', 'audio/aiff', 'AIFF audio', 'Audio'], ['caf', 'audio/x-caf', 'Core Audio file', 'Audio'],
    ['mid', 'audio/midi', 'MIDI music', 'Audio'], ['weba', 'audio/webm', 'WebM audio', 'Audio'], ['amr', 'audio/amr', 'AMR voice recording', 'Audio'],
    ['pdf', 'application/pdf', 'PDF document', 'Documents'], ['docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'Word document', 'Documents'],
    ['xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Excel spreadsheet', 'Documents'],
    ['pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'PowerPoint presentation', 'Documents'],
    ['doc', 'application/msword', 'Old Word document', 'Documents'], ['xls', 'application/vnd.ms-excel', 'Old Excel spreadsheet', 'Documents'],
    ['ppt', 'application/vnd.ms-powerpoint', 'Old PowerPoint file', 'Documents'], ['msg', 'application/vnd.ms-outlook', 'Outlook message', 'Documents'],
    ['odt', 'application/vnd.oasis.opendocument.text', 'OpenDocument text', 'Documents'], ['ods', 'application/vnd.oasis.opendocument.spreadsheet', 'OpenDocument spreadsheet', 'Documents'],
    ['odp', 'application/vnd.oasis.opendocument.presentation', 'OpenDocument presentation', 'Documents'], ['rtf', 'application/rtf', 'Rich text document', 'Documents'],
    ['epub', 'application/epub+zip', 'EPUB e-book', 'Documents'], ['pages', 'application/vnd.apple.pages', 'Apple Pages document', 'Documents'],
    ['numbers', 'application/vnd.apple.numbers', 'Apple Numbers spreadsheet', 'Documents'], ['key', 'application/vnd.apple.keynote', 'Apple Keynote presentation', 'Documents'],
    ['txt', 'text/plain', 'Plain text', 'Text and code'], ['csv', 'text/csv', 'CSV table', 'Text and code'], ['tsv', 'text/tab-separated-values', 'Tab-separated table', 'Text and code'],
    ['html', 'text/html', 'Web page', 'Text and code'], ['css', 'text/css', 'CSS stylesheet', 'Text and code'], ['js', 'text/javascript', 'JavaScript', 'Text and code'],
    ['mjs', 'text/javascript', 'JavaScript module', 'Text and code'], ['json', 'application/json', 'JSON data', 'Text and code'], ['xml', 'application/xml', 'XML data', 'Text and code'],
    ['md', 'text/markdown', 'Markdown text', 'Text and code'], ['yaml', 'application/yaml', 'YAML data', 'Text and code'], ['toml', 'application/toml', 'TOML data', 'Text and code'],
    ['ics', 'text/calendar', 'Calendar event', 'Text and code'], ['vcf', 'text/vcard', 'Contact card', 'Text and code'], ['srt', 'application/x-subrip', 'Subtitles (SRT)', 'Text and code'],
    ['vtt', 'text/vtt', 'Subtitles (WebVTT)', 'Text and code'], ['sh', 'application/x-sh', 'Shell script', 'Text and code'], ['py', 'text/x-python', 'Python script', 'Text and code'],
    ['ts-code', 'application/typescript', 'TypeScript', 'Text and code'], ['sql', 'application/sql', 'SQL script', 'Text and code'], ['log', 'text/plain', 'Log file', 'Text and code'],
    ['ps', 'application/postscript', 'PostScript', 'Text and code'], ['eml', 'message/rfc822', 'Email message', 'Text and code'], ['wasm', 'application/wasm', 'WebAssembly module', 'Text and code'],
    ['zip', 'application/zip', 'ZIP archive', 'Archives'], ['gz', 'application/gzip', 'Gzip archive', 'Archives'], ['tar', 'application/x-tar', 'TAR archive', 'Archives'],
    ['7z', 'application/x-7z-compressed', '7-Zip archive', 'Archives'], ['rar', 'application/vnd.rar', 'RAR archive', 'Archives'], ['bz2', 'application/x-bzip2', 'Bzip2 archive', 'Archives'],
    ['xz', 'application/x-xz', 'XZ archive', 'Archives'], ['zst', 'application/zstd', 'Zstandard archive', 'Archives'], ['dmg', 'application/x-apple-diskimage', 'Mac disk image', 'Archives'],
    ['iso', 'application/x-iso9660-image', 'Disc image', 'Archives'], ['jar', 'application/java-archive', 'Java archive', 'Archives'], ['apk', 'application/vnd.android.package-archive', 'Android app', 'Archives'],
    ['ipa', 'application/octet-stream', 'iPhone app package', 'Archives'], ['cab', 'application/vnd.ms-cab-compressed', 'Windows cabinet', 'Archives'],
    ['ttf', 'font/ttf', 'TrueType font', 'Fonts'], ['otf', 'font/otf', 'OpenType font', 'Fonts'], ['woff', 'font/woff', 'Web font (WOFF)', 'Fonts'], ['woff2', 'font/woff2', 'Web font (WOFF2)', 'Fonts'],
    ['exe', 'application/vnd.microsoft.portable-executable', 'Windows program', 'Programs and data'], ['dll', 'application/vnd.microsoft.portable-executable', 'Windows library', 'Programs and data'],
    ['msi', 'application/x-msi', 'Windows installer', 'Programs and data'], ['elf', 'application/x-elf', 'Linux program', 'Programs and data'],
    ['macho', 'application/x-mach-binary', 'Mac program', 'Programs and data'], ['class', 'application/java-vm', 'Java class', 'Programs and data'],
    ['sqlite', 'application/vnd.sqlite3', 'SQLite database', 'Programs and data'], ['bin', 'application/octet-stream', 'Binary data', 'Programs and data'],
    ['pnenc', 'application/octet-stream', 'PocketNimbus encrypted file', 'Programs and data'], ['pem', 'application/x-pem-file', 'Certificate or key (PEM)', 'Programs and data'],
    ['torrent', 'application/x-bittorrent', 'Torrent file', 'Programs and data'], ['webmanifest', 'application/manifest+json', 'Web app manifest', 'Programs and data'],
  ];
  const ALIAS = { jpeg: 'jpg', jpe: 'jpg', tiff: 'tif', htm: 'html', mpg: 'mpeg', aif: 'aiff', midi: 'mid', yml: 'yaml', markdown: 'md', oga: 'ogg', tgz: 'gz', ics: 'ics' };
  const BY_EXT = {}; TYPES.forEach((t) => { if (!BY_EXT[t[0]]) BY_EXT[t[0]] = t; });
  BY_EXT.ts = BY_EXT.ts; // MPEG-TS wins over TypeScript for .ts
  function typeFor(ext) { ext = String(ext || '').toLowerCase().replace(/^\./, ''); const t = BY_EXT[ALIAS[ext] || ext]; return t ? { ext: t[0], mime: t[1], label: t[2], group: t[3] } : null; }
  const T = (ext, extra) => Object.assign(typeFor(ext) || { ext, mime: 'application/octet-stream', label: ext.toUpperCase() + ' file', group: 'Other' }, extra || {});

  /** Work out a file's real type from its first bytes. name only breaks ties (e.g. ZIP-based formats). */
  function detect(u8, name) {
    const s = (a, str) => ascii(u8, a, a + str.length) === str;
    const b = (a, arr) => arr.every((v, i) => u8[a + i] === v);
    const e = extOf(name);
    if (!u8.length) return T('bin', { label: 'Empty file', empty: true });
    if (s(0, 'PNCRYPT1')) return T('pnenc');
    if (s(0, '%PDF')) return T('pdf');
    if (b(0, [0x89, 0x50, 0x4e, 0x47])) return T(/acTL/.test(ascii(u8, 0, 200)) ? 'apng' : 'png');
    if (b(0, [0xff, 0xd8, 0xff])) return T('jpg');
    if (s(0, 'GIF87a') || s(0, 'GIF89a')) return T('gif');
    if (s(0, 'RIFF') && s(8, 'WEBP')) return T('webp');
    if (s(0, 'RIFF') && s(8, 'WAVE')) return T('wav');
    if (s(0, 'RIFF') && s(8, 'AVI ')) return T('avi');
    if (s(4, 'ftyp')) {
      const brand = ascii(u8, 8, 12), all = ascii(u8, 8, 40);
      if (/avi[fs]/.test(all)) return T('avif');
      if (/hei[cxs]|hevc|mif1|msf1/.test(brand)) return T('heic');
      if (brand === 'qt  ') return T('mov');
      if (/^M4A|^M4B/.test(brand)) return T('m4a');
      if (/^3g/.test(brand)) return T('3gp');
      if (/^M4V/.test(brand)) return T('m4v');
      if (/^crx/.test(brand)) return T('cr2');
      return T('mp4');
    }
    if (s(4, 'moov') || s(4, 'mdat') || s(4, 'wide')) return T('mov');
    if (b(0, [0x1a, 0x45, 0xdf, 0xa3])) return T(/webm/.test(ascii(u8, 0, 64)) ? (e === 'weba' ? 'weba' : 'webm') : 'mkv');
    if (s(0, 'ID3') || (u8[0] === 0xff && (u8[1] & 0xe0) === 0xe0 && (u8[1] & 0x06) !== 0)) {
      if (u8[0] === 0xff && (u8[1] & 0xf6) === 0xf0) return T('aac');
      return T('mp3');
    }
    if (s(0, 'OggS')) return T(/OpusHead/.test(ascii(u8, 0, 64)) ? 'opus' : /theora/.test(ascii(u8, 0, 64)) ? 'ogv' : 'ogg');
    if (s(0, 'fLaC')) return T('flac');
    if (s(0, 'FORM') && /AIF[FC]/.test(ascii(u8, 8, 12))) return T('aiff');
    if (s(0, 'caff')) return T('caf');
    if (s(0, 'MThd')) return T('mid');
    if (s(0, '#!AMR')) return T('amr');
    if (s(0, 'FLV')) return T('flv');
    if (u8[0] === 0x47 && u8[188] === 0x47) return T('ts');
    if (b(0, [0, 0, 1, 0xba]) || b(0, [0, 0, 1, 0xb3])) return T('mpeg');
    if (b(0, [0x30, 0x26, 0xb2, 0x75])) return T('wmv');
    if (s(0, 'PK\x03\x04') || s(0, 'PK\x05\x06') || s(0, 'PK\x07\x08')) {
      const txt = ascii(u8, 0, u8.length);
      const mt = txt.match(/mimetype(application\/[a-z0-9.+-]+)/);
      if (mt) {
        if (/epub/.test(mt[1])) return T('epub');
        if (/opendocument\.text/.test(mt[1])) return T('odt');
        if (/opendocument\.spreadsheet/.test(mt[1])) return T('ods');
        if (/opendocument\.presentation/.test(mt[1])) return T('odp');
      }
      if (/word\//.test(txt)) return T('docx');
      if (/xl\//.test(txt)) return T('xlsx');
      if (/ppt\//.test(txt)) return T('pptx');
      if (/AndroidManifest\.xml|classes\.dex/.test(txt)) return T('apk');
      if (/Payload\//.test(txt)) return T('ipa');
      if (/META-INF\/MANIFEST\.MF/.test(txt)) return T('jar');
      if (['docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp', 'epub', 'jar', 'apk', 'ipa', 'pages', 'numbers', 'key'].includes(e)) return T(e, { zipBased: true });
      return T('zip');
    }
    if (b(0, [0x1f, 0x8b])) return T('gz');
    if (s(257, 'ustar')) return T('tar');
    if (s(0, 'Rar!\x1a\x07')) return T('rar');
    if (b(0, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) return T('7z');
    if (s(0, 'BZh')) return T('bz2');
    if (b(0, [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00])) return T('xz');
    if (b(0, [0x28, 0xb5, 0x2f, 0xfd])) return T('zst');
    if (s(0, 'MSCF')) return T('cab');
    if (s(0, 'koly') || s(32769, 'CD001')) return T(s(0, 'koly') ? 'dmg' : 'iso');
    if (b(0, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return T(['doc', 'xls', 'ppt', 'msg', 'msi'].includes(e) ? e : 'doc', { label: 'Old Microsoft Office file (Word, Excel, PowerPoint or Outlook)' });
    if (s(0, 'MZ')) return T(e === 'dll' ? 'dll' : 'exe');
    if (s(0, '\x7fELF')) return T('elf');
    if (b(0, [0xcf, 0xfa, 0xed, 0xfe]) || b(0, [0xce, 0xfa, 0xed, 0xfe]) || b(0, [0xfe, 0xed, 0xfa, 0xcf])) return T('macho');
    if (b(0, [0xca, 0xfe, 0xba, 0xbe])) return T(e === 'class' ? 'class' : 'macho', { label: 'Mac program or Java class' });
    if (b(0, [0x00, 0x61, 0x73, 0x6d])) return T('wasm');
    if (b(0, [0, 0, 1, 0])) return T('ico');
    if (b(0, [0, 0, 2, 0])) return T('cur');
    if (s(0, 'BM') && u8.length > 26 && u8[14] >= 12 && u8[15] === 0) return T('bmp');
    if (s(0, 'II*\x00') || s(0, 'MM\x00*')) return T(['dng', 'cr2', 'nef'].includes(e) ? e : 'tif');
    if (s(0, '8BPS')) return T('psd');
    if (b(0, [0xff, 0x0a]) || s(4, 'JXL ')) return T('jxl');
    if (s(0, 'wOFF')) return T('woff');
    if (s(0, 'wOF2')) return T('woff2');
    if (s(0, 'OTTO')) return T('otf');
    if (b(0, [0, 1, 0, 0, 0]) || s(0, 'true')) return T('ttf');
    if (s(0, 'SQLite format 3\x00')) return T('sqlite');
    if (s(0, '{\\rtf')) return T('rtf');
    if (s(0, '%!PS')) return T('ps');
    if (s(0, 'd8:announce')) return T('torrent');
    // Text?
    const t = textInfo(u8);
    if (!t.text) return T('bin', { label: 'Binary data (unknown kind)', unknown: true });
    const str = t.sample.replace(/^\uFEFF/, '').trimStart();
    const low = str.slice(0, 600).toLowerCase();
    let x;
    if (/^<\?xml[^>]*>\s*(<!--[\s\S]*?-->\s*)*(<!doctype svg|<svg)/.test(low) || low.startsWith('<svg')) x = T('svg');
    else if (low.startsWith('<!doctype html') || /^<(html|head|body|meta|div|p|script)[\s>]/.test(low)) x = T('html');
    else if (low.startsWith('<?xml')) x = T('xml');
    else if (low.startsWith('begin:vcard')) x = T('vcf');
    else if (low.startsWith('begin:vcalendar')) x = T('ics');
    else if (low.startsWith('webvtt')) x = T('vtt');
    else if (/^-----begin [a-z ]+-----/.test(low)) x = T('pem');
    else if (/^1\r?\n\d\d:\d\d:\d\d,\d{3} --> /.test(str)) x = T('srt');
    else if (/^#!.*\b(ba|z)?sh\b/.test(low)) x = T('sh');
    else if (/^#!.*python/.test(low)) x = T('py');
    else if (/^(from|received|return-path|mime-version|message-id):/im.test(str.slice(0, 300)) && /\n(subject|to):/i.test(str)) x = T('eml');
    else if (/^[[{]/.test(str) && looksJson(str, t.complete)) x = T(e === 'webmanifest' ? 'webmanifest' : 'json');
    else if (['csv', 'tsv', 'md', 'css', 'js', 'mjs', 'yaml', 'toml', 'sql', 'log', 'py', 'sh', 'json', 'xml', 'html', 'srt', 'txt', 'ts'].includes(ALIAS[e] || e)) x = T((ALIAS[e] || e) === 'ts' ? 'ts-code' : (ALIAS[e] || e), { byName: true });
    else x = T('txt');
    x.encoding = t.encoding;
    return x;
  }
  function looksJson(str, complete) { if (complete) { try { JSON.parse(str); return true; } catch (e) { return false; } } return /^[[{]\s*("|\]|\}|\[|\{|-?\d|true|false|null)/.test(str); }

  /** Is this text? Returns { text, encoding, sample, complete }. */
  function textInfo(u8) {
    if (!u8.length) return { text: false };
    let enc8 = 'utf-8';
    if (u8[0] === 0xff && u8[1] === 0xfe) enc8 = 'utf-16le'; else if (u8[0] === 0xfe && u8[1] === 0xff) enc8 = 'utf-16be';
    if (enc8 === 'utf-8') {
      let ctrl = 0;
      for (let i = 0; i < u8.length; i++) { const c = u8[i]; if (c === 0) return { text: false }; if (c < 9 || (c > 13 && c < 32 && c !== 27)) ctrl++; }
      if (ctrl > u8.length * 0.02) return { text: false };
      // cut a possible half character at the end
      let end = u8.length; for (let k = 1; k <= 3 && end - k >= 0; k++) { const c = u8[end - k]; if ((c & 0xc0) === 0xc0) { end -= k; break; } if ((c & 0x80) === 0) break; }
      try { const sample = new TextDecoder('utf-8', { fatal: true }).decode(u8.subarray(0, end)); return { text: true, encoding: u8[0] === 0xef && u8[1] === 0xbb ? 'UTF-8 with BOM' : (/[^\x00-\x7f]/.test(sample) ? 'UTF-8' : 'ASCII'), sample, complete: false }; }
      catch (e) { const sample = new TextDecoder('windows-1252').decode(u8); return { text: true, encoding: 'Windows-1252 (Western)', sample, complete: false }; }
    }
    return { text: true, encoding: enc8 === 'utf-16le' ? 'UTF-16 LE' : 'UTF-16 BE', sample: new TextDecoder(enc8).decode(u8), complete: false };
  }

  /** Detect from a File, reading only what is needed. Looks inside ZIPs for Office, EPUB and app files. */
  async function detectFile(file) {
    const n = file.size > 40000 ? 32774 : file.size;
    const u8 = await head(file, n);
    let d = detect(u8, file.name);
    if (d.ext === 'txt' || d.ext === 'json') { // whole text for small files, so JSON can be checked properly
      if (file.size <= 2e6) { const all = await bytesOf(file); const t = textInfo(all); if (t.text && d.ext === 'json') { try { JSON.parse(t.sample.replace(/^\uFEFF/, '')); } catch (e) { d = T('txt', { encoding: d.encoding }); } } }
    }
    if (d.ext === 'zip' && file.size > 0) {
      try {
        const names = (await zip.list(file)).map((x) => x.name);
        const has = (re) => names.some((x) => re.test(x));
        if (has(/^word\//)) d = T('docx'); else if (has(/^xl\//)) d = T('xlsx'); else if (has(/^ppt\//)) d = T('pptx');
        else if (has(/^AndroidManifest\.xml$/)) d = T('apk'); else if (has(/^Payload\/.+\.app\//)) d = T('ipa');
        else if (has(/^META-INF\/container\.xml$/)) d = T('epub'); else if (has(/^META-INF\/MANIFEST\.MF$/)) d = T('jar');
        else if (has(/^Index\/Document\.iwa$/)) d = T(['pages', 'numbers', 'key'].includes(extOf(file.name)) ? extOf(file.name) : 'pages', { label: 'Apple iWork document' });
      } catch (e) { /* keep zip */ }
    }
    d.reported = file.type || '';
    d.extName = extOf(file.name);
    const same = d.extName && (d.extName === d.ext || ALIAS[d.extName] === d.ext || (typeFor(d.extName) && typeFor(d.extName).mime === d.mime) || (d.ext === 'bin' && d.unknown) || (d.ext === 'txt' && typeFor(d.extName) && typeFor(d.extName).group === 'Text and code') || (d.ext === 'zip' && ['zip', 'zipx'].includes(d.extName)) || (d.ext === 'doc' && ['doc', 'xls', 'ppt', 'msg', 'msi', 'dot', 'xlt', 'pot'].includes(d.extName)) || (d.ext === 'macho' && d.extName === 'class') || (d.ext === 'heic' && d.extName === 'heif') || (d.ext === 'mov' && ['mp4', 'm4v'].includes(d.extName)) || (d.ext === 'mp4' && ['m4v', 'mov', 'm4a', 'm4b', 'm4p'].includes(d.extName)) || (d.ext === 'ts-code' && d.extName === 'ts'));
    d.match = d.empty || d.unknown ? null : !!same;
    d.goodExt = d.ext === 'ts-code' ? 'ts' : d.ext === 'macho' ? '' : d.ext === 'elf' ? '' : d.ext;
    return d;
  }

  function entropy(u8) {
    if (!u8.length) return 0;
    const c = new Uint32Array(256); for (let i = 0; i < u8.length; i++) c[u8[i]]++;
    let e = 0; for (let i = 0; i < 256; i++) if (c[i]) { const p = c[i] / u8.length; e -= p * Math.log2(p); }
    return e;
  }

  /* ---------- checksums ---------- */
  let CRC_T;
  function crc32(u8, crc) {
    if (!CRC_T) { CRC_T = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC_T[n] = c >>> 0; } }
    let c = (crc == null ? 0 : crc) ^ 0xffffffff;
    for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  const K_MD5 = new Int32Array(64).map((_, i) => (Math.abs(Math.sin(i + 1)) * 4294967296) | 0);
  const S_MD5 = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  function md5(u8) {
    const len = u8.length, total = ((len + 8) >>> 6) + 1, w = new Int32Array(total * 16);
    for (let i = 0; i < len; i++) w[i >> 2] |= u8[i] << ((i % 4) * 8);
    w[len >> 2] |= 0x80 << ((len % 4) * 8);
    w[total * 16 - 2] = (len * 8) | 0; w[total * 16 - 1] = Math.floor(len / 536870912);
    let a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476;
    for (let o = 0; o < w.length; o += 16) {
      let A = a0, B = b0, C = c0, D = d0;
      for (let i = 0; i < 64; i++) {
        let F, g; const r = i >> 4;
        if (r === 0) { F = (B & C) | (~B & D); g = i; } else if (r === 1) { F = (D & B) | (~D & C); g = (5 * i + 1) & 15; }
        else if (r === 2) { F = B ^ C ^ D; g = (3 * i + 5) & 15; } else { F = C ^ (B | ~D); g = (7 * i) & 15; }
        const tmp = D; D = C; C = B;
        const x = (A + F + K_MD5[i] + w[o + g]) | 0, s = S_MD5[r * 4 + (i & 3)];
        B = (B + ((x << s) | (x >>> (32 - s)))) | 0; A = tmp;
      }
      a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
    }
    const out = new Uint8Array(16), dv = new DataView(out.buffer);
    [a0, b0, c0, d0].forEach((v, i) => dv.setInt32(i * 4, v, true));
    return toHex(out);
  }
  const subtle = () => (window.crypto && window.crypto.subtle) || null;
  const SHA = { 'SHA-1': 'SHA-1', 'SHA-256': 'SHA-256', 'SHA-384': 'SHA-384', 'SHA-512': 'SHA-512' };
  async function digest(alg, u8) {
    if (alg === 'MD5') return md5(u8);
    if (alg === 'CRC32') return crc32(u8).toString(16).padStart(8, '0');
    const s = subtle(); if (!s) throw new Error('This browser only allows SHA hashes on secure (https) pages.');
    return toHex(new Uint8Array(await s.digest(SHA[alg], u8)));
  }
  async function hashFile(file, algs) {
    const u8 = await bytesOf(file), out = {};
    for (const a of algs) out[a] = await digest(a, u8);
    return out;
  }
  const sha256 = async (fileOrBytes) => digest('SHA-256', fileOrBytes instanceof Uint8Array ? fileOrBytes : await bytesOf(fileOrBytes));

  /* ---------- archives ---------- */
  const lib = () => PW.lib('fflate').then(() => window.fflate);
  const u16 = (u8, o) => u8[o] | (u8[o + 1] << 8);
  const u32 = (u8, o) => (u8[o] | (u8[o + 1] << 8) | (u8[o + 2] << 16) | (u8[o + 3] << 24)) >>> 0;
  const u64 = (u8, o) => u32(u8, o) + u32(u8, o + 4) * 4294967296;
  function dosDate(t, d) { if (!d) return null; return new Date(((d >> 9) & 127) + 1980, ((d >> 5) & 15) - 1, d & 31, (t >> 11) & 31, (t >> 5) & 63, (t & 31) * 2); }


  /* The bundled fflate build only has zipSync and unzipSync, so raw DEFLATE data is unpacked by wrapping it
     in a one-entry ZIP, and packed by taking it back out of one. */
  function wrapZip(data, usize, crc) {
    const n = 1, lh = new Uint8Array(30 + n), ch = new Uint8Array(46 + n), eo = new Uint8Array(22);
    const L = new DataView(lh.buffer), C = new DataView(ch.buffer), E = new DataView(eo.buffer);
    L.setUint32(0, 0x04034b50, true); L.setUint16(4, 20, true); L.setUint16(8, 8, true); L.setUint16(12, 0x21, true);
    L.setUint32(14, crc >>> 0, true); L.setUint32(18, data.length, true); L.setUint32(22, usize >>> 0, true); L.setUint16(26, n, true); lh[30] = 120;
    C.setUint32(0, 0x02014b50, true); C.setUint16(4, 20, true); C.setUint16(6, 20, true); C.setUint16(10, 8, true); C.setUint16(14, 0x21, true);
    C.setUint32(16, crc >>> 0, true); C.setUint32(20, data.length, true); C.setUint32(24, usize >>> 0, true); C.setUint16(28, n, true); ch[46] = 120;
    E.setUint32(0, 0x06054b50, true); E.setUint16(8, 1, true); E.setUint16(10, 1, true); E.setUint32(12, ch.length, true); E.setUint32(16, lh.length + data.length, true);
    const out = new Uint8Array(lh.length + data.length + ch.length + eo.length);
    out.set(lh); out.set(data, lh.length); out.set(ch, lh.length + data.length); out.set(eo, lh.length + data.length + ch.length);
    return out;
  }
  async function inflateRaw(data, usize, crc) { const f = await lib(); return f.unzipSync(wrapZip(data, usize, crc || 0)).x; }
  async function deflateRaw(u8, level) {
    const f = await lib(), z = f.zipSync({ x: [u8, { level: level == null ? 6 : level }] });
    const start = 30 + u16(z, 26) + u16(z, 28), cs = u32(z, 18);
    return { data: z.subarray(start, start + cs), method: u16(z, 8) };
  }
  async function gzip(u8, name) {
    const d = await deflateRaw(u8, 6);
    if (d.method !== 8) { const f = await lib(); const z = f.zipSync({ x: [u8, { level: 1 }] }); const st = 30 + u16(z, 26) + u16(z, 28); d.data = z.subarray(st, st + u32(z, 18)); }
    const nm = name ? enc.encode(name + '\0') : new Uint8Array(0), hd = new Uint8Array([0x1f, 0x8b, 8, name ? 8 : 0, 0, 0, 0, 0, 0, 255]);
    const tr = new Uint8Array(8), dv = new DataView(tr.buffer); dv.setUint32(0, crc32(u8), true); dv.setUint32(4, u8.length >>> 0, true);
    return new Blob([hd, nm, d.data, tr], { type: 'application/gzip' });
  }

  const zip = {
    /** List a ZIP's entries from its central directory, without unpacking anything. */
    async list(file) {
      const size = file.size, tailN = Math.min(size, 65557), tail = new Uint8Array(await file.slice(size - tailN).arrayBuffer());
      let p = -1;
      for (let i = tail.length - 22; i >= 0; i--) if (tail[i] === 0x50 && tail[i + 1] === 0x4b && tail[i + 2] === 5 && tail[i + 3] === 6) { p = i; break; }
      if (p < 0) throw new Error('This is not a ZIP file, or it is damaged.');
      let count = u16(tail, p + 10), cdSize = u32(tail, p + 12), cdOff = u32(tail, p + 16);
      if (cdOff === 0xffffffff || count === 0xffff) {
        const lp = p - 20;
        if (lp >= 0 && u32(tail, lp) === 0x07064b50) {
          const zoff = u64(tail, lp + 8), z = new Uint8Array(await file.slice(zoff, zoff + 56).arrayBuffer());
          count = u64(z, 32); cdSize = u64(z, 40); cdOff = u64(z, 48);
        }
      }
      const cd = new Uint8Array(await file.slice(cdOff, cdOff + cdSize).arrayBuffer()), out = [];
      let o = 0;
      const utf = new TextDecoder('utf-8'), dos = new TextDecoder('ibm866', { fatal: false });
      while (o + 46 <= cd.length && u32(cd, o) === 0x02014b50 && out.length < count) {
        const flags = u16(cd, o + 8), method = u16(cd, o + 10), nl = u16(cd, o + 28), xl = u16(cd, o + 30), cl = u16(cd, o + 32);
        let csize = u32(cd, o + 20), usize = u32(cd, o + 24), off = u32(cd, o + 42);
        const nameBytes = cd.subarray(o + 46, o + 46 + nl);
        let name = (flags & 0x800) || !/[\x80-\xff]/.test(ascii(nameBytes, 0, nl)) ? utf.decode(nameBytes) : (() => { try { const s = new TextDecoder('utf-8', { fatal: true }).decode(nameBytes); return s; } catch (e) { return dos.decode(nameBytes); } })();
        let x = o + 46 + nl; const xe = x + xl;
        while (x + 4 <= xe) {
          const id = u16(cd, x), sz = u16(cd, x + 2);
          if (id === 1) { let q = x + 4; if (usize === 0xffffffff) { usize = u64(cd, q); q += 8; } if (csize === 0xffffffff) { csize = u64(cd, q); q += 8; } if (off === 0xffffffff) off = u64(cd, q); }
          x += 4 + sz;
        }
        name = name.replace(/\\/g, '/');
        out.push({ name, dir: name.endsWith('/'), size: usize, csize, method, encrypted: !!(flags & 1), crc: u32(cd, o + 16), date: dosDate(u16(cd, o + 12), u16(cd, o + 14)), offset: off });
        o += 46 + nl + xl + cl;
      }
      return out;
    },
    /** Unpack one entry. Returns its bytes; checks the CRC. */
    async read(file, en) {
      if (en.encrypted) throw new Error(en.name + ' has a password. PocketNimbus can not open password-protected ZIP entries.');
      const lh = new Uint8Array(await file.slice(en.offset, en.offset + 30).arrayBuffer());
      if (u32(lh, 0) !== 0x04034b50) throw new Error(en.name + ' could not be found inside the ZIP.');
      const start = en.offset + 30 + u16(lh, 26) + u16(lh, 28), data = new Uint8Array(await file.slice(start, start + en.csize).arrayBuffer());
      let out;
      if (en.method === 0) out = data;
      else if (en.method === 8) out = await inflateRaw(data, en.size, en.crc);
      else throw new Error(en.name + ' uses a kind of compression (' + ({ 12: 'bzip2', 14: 'LZMA', 93: 'Zstandard', 95: 'XZ', 99: 'AES encryption' }[en.method] || 'method ' + en.method) + ') that PocketNimbus can not unpack.');
      if (crc32(out) !== en.crc) throw new Error(en.name + ' is damaged (its checksum does not match).');
      return out;
    },
    /** Build a ZIP. items: [{ name, data(Uint8Array), date? }], level 0..9, smart: store already-packed kinds. */
    async make(items, level, smart) {
      const f = await lib(), obj = {};
      const packed = /\.(jpe?g|png|gif|webp|avif|heic|mp4|mov|m4v|webm|mkv|mp3|m4a|aac|ogg|opus|flac|zip|gz|7z|rar|xz|bz2|zst|docx|xlsx|pptx|epub|pdf|woff2?)$/i;
      const used = new Set();
      for (const it of items) {
        let n = it.name.replace(/^\/+/, ''); let k = 2;
        const b = n.replace(/(\.[^./]+)?$/, ''), x = n.slice(b.length);
        while (used.has(n.toLowerCase())) n = b + ' (' + (k++) + ')' + x;
        used.add(n.toLowerCase());
        let lvl = smart && packed.test(n) ? 0 : level;
        // never bigger: a file that does not shrink is stored as it is
        if (lvl > 0 && it.data && it.data.length && f.zipSync({ x: [it.data, { level: lvl }] }).length >= f.zipSync({ x: [it.data, { level: 0 }] }).length) lvl = 0;
        obj[n] = [it.data, { level: lvl, mtime: it.date || new Date() }];
      }
      return new Blob([f.zipSync(obj)], { type: 'application/zip' });
    },
  };

  /** TAR entries from bytes. */
  function tarList(u8) {
    const out = []; let o = 0, longName = null;
    const str = (a, n) => { let e = a; while (e < a + n && u8[e]) e++; return new TextDecoder().decode(u8.subarray(a, e)); };
    while (o + 512 <= u8.length) {
      if (u8[o] === 0 && u8[o + 1] === 0) break;
      const size = parseInt(str(o + 124, 12).trim() || '0', 8) || 0, type = String.fromCharCode(u8[o + 156] || 48);
      let name = str(o, 100); const prefix = ascii(u8, o + 257, o + 262) === 'ustar' ? str(o + 345, 155) : '';
      if (prefix) name = prefix + '/' + name;
      const data = u8.subarray(o + 512, o + 512 + size);
      if (type === 'L') longName = new TextDecoder().decode(data).replace(/\0+$/, '');
      else if (type === 'x' || type === 'g') { const m = new TextDecoder().decode(data).match(/\d+ path=([^\n]+)\n/); if (m) longName = m[1]; }
      else { if (longName) { name = longName; longName = null; } const mt = parseInt(str(o + 136, 12).trim() || '0', 8); out.push({ name, dir: type === '5' || name.endsWith('/'), size, data, date: mt ? new Date(mt * 1000) : null }); }
      o += 512 + Math.ceil(size / 512) * 512;
    }
    return out;
  }

  /** Open any supported archive. Returns { kind, entries: [{name, dir, size, csize?, date, read()}] }. */
  async function openArchive(file) {
    const u8h = await head(file, 300), d = detect(u8h, file.name);
    if (d.ext === 'zip' || ['docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp', 'epub', 'jar', 'apk', 'ipa'].includes(d.ext) || d.zipBased) {
      const list = await zip.list(file);
      return { kind: d.ext === 'zip' ? 'ZIP' : d.label + ' (ZIP inside)', entries: list.map((e) => Object.assign(e, { read: () => zip.read(file, e) })) };
    }
    if (d.ext === 'gz') {
      const all = await bytesOf(file);
      let st = 10; const fl = all[3];
      if (fl & 4) st += 2 + u16(all, 10);
      if (fl & 8) { while (st < all.length && all[st]) st++; st++; }
      if (fl & 16) { while (st < all.length && all[st]) st++; st++; }
      if (fl & 2) st += 2;
      const raw = await inflateRaw(all.subarray(st, all.length - 8), u32(all, all.length - 4), u32(all, all.length - 8));
      if (crc32(raw) !== u32(all, all.length - 8)) throw new Error('This GZ file is damaged, or holds more than one part.');
      if (ascii(raw, 257, 262) === 'ustar') return { kind: 'TAR.GZ', entries: tarList(raw).map((e) => Object.assign(e, { read: async () => e.data })) };
      let nm = baseOf(file.name) || 'file';
      if (u8h[3] & 8) { let e = 10; if (u8h[3] & 4) e += 2 + u16(u8h, 10); let s = e; while (s < u8h.length && u8h[s]) s++; const n2 = new TextDecoder().decode(u8h.subarray(e, s)); if (n2) nm = n2; }
      return { kind: 'GZ', entries: [{ name: nm, dir: false, size: raw.length, csize: file.size, date: u32(u8h, 4) ? new Date(u32(u8h, 4) * 1000) : null, read: async () => raw }] };
    }
    if (d.ext === 'tar') { const all = await bytesOf(file); return { kind: 'TAR', entries: tarList(all).map((e) => Object.assign(e, { read: async () => e.data })) }; }
    if (['7z', 'rar', 'bz2', 'xz', 'zst', 'cab', 'dmg', 'iso'].includes(d.ext)) throw new Error('This is a ' + d.label + '. PocketNimbus can open ZIP, TAR and GZ archives, but not this kind yet.');
    throw new Error((file.name || 'This file') + ' is not an archive PocketNimbus can open (ZIP, TAR or GZ).');
  }

  /* ---------- passphrase encryption (AES-256-GCM, key from PBKDF2-SHA-256) ---------- */
  const MAGIC = 'PNCRYPT1', ITER = 600000;
  async function keyFrom(pass, salt, iter) {
    const s = subtle(); if (!s) throw new Error('This browser only allows encryption on secure (https) pages.');
    const base = await s.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return s.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  /* Layout: "PNCRYPT1" | iterations u32 BE | salt 16 | iv 12 | AES-GCM( u16 nameLen | name | bytes ) */
  async function encrypt(u8, name, pass) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const nm = enc.encode(String(name || 'file').slice(0, 500)), plain = new Uint8Array(2 + nm.length + u8.length);
    plain[0] = nm.length >> 8; plain[1] = nm.length & 255; plain.set(nm, 2); plain.set(u8, 2 + nm.length);
    const key = await keyFrom(pass, salt, ITER), ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, key, plain));
    const headr = new Uint8Array(8 + 4 + 16 + 12); headr.set(enc.encode(MAGIC)); new DataView(headr.buffer).setUint32(8, ITER); headr.set(salt, 12); headr.set(iv, 28);
    return new Blob([headr, ct], { type: 'application/octet-stream' });
  }
  function isEncrypted(u8) { return ascii(u8, 0, 8) === MAGIC; }
  async function decrypt(u8, pass) {
    if (!isEncrypted(u8)) throw new Error('This is not a file made with Encrypt File.');
    const iter = new DataView(u8.buffer, u8.byteOffset + 8, 4).getUint32(0);
    if (iter < 1000 || iter > 10000000) throw new Error('This file is damaged.');
    const key = await keyFrom(pass, u8.slice(12, 28), iter);
    let plain;
    try { plain = new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: u8.slice(28, 40) }, key, u8.subarray(40))); }
    catch (e) { const er = new Error('Wrong passphrase, or the file was changed or damaged.'); er.wrong = true; throw er; }
    const nl = (plain[0] << 8) | plain[1];
    return { name: new TextDecoder().decode(plain.subarray(2, 2 + nl)), bytes: plain.subarray(2 + nl) };
  }

  /* ---------- misc ---------- */
  function csv(rows) {
    const q = (v) => { v = v == null ? '' : String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    return rows.map((r) => r.map(q).join(',')).join('\r\n') + '\r\n';
  }
  function fmtDate(d) { if (!d || isNaN(d)) return ''; const p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
  async function copy(text) { try { await navigator.clipboard.writeText(text); PW.toast('Copied.'); } catch (e) { PW.toast('Copying is not allowed here. Select the text and copy it instead.', 'error'); } }
  function mimeOfName(name) { const t = typeFor(extOf(name)); return t ? t.mime : 'application/octet-stream'; }
  const pathOf = (f) => f.webkitRelativePath || f.relPath || f.name;

  /** A small set of sample files: text, JSON, a PNG, a ZIP, a renamed file and an exact copy. */
  async function sampleFiles() {
    const now = Date.now();
    const txt = 'PocketNimbus sample notes\n\nThis little text file is here so you can try the tool.\nNothing you drop is uploaded.\n';
    const json = JSON.stringify({ name: 'PocketNimbus', kind: 'sample', tools: ['zip', 'hash', 'hex'], offline: true }, null, 2) + '\n';
    const png = await PW.encode(PW.sampleImage(320, 200, 1).canvas, 'png');
    const f = await lib();
    const z = f.zipSync({ 'notes.txt': [enc.encode(txt), { mtime: new Date(now) }], 'data/info.json': [enc.encode(json), { mtime: new Date(now) }], 'data/readme.md': [enc.encode('# Inside a ZIP\n\nThese files were packed for the sample.\n'), { mtime: new Date(now) }] });
    return [
      new File([txt], 'notes.txt', { type: 'text/plain', lastModified: now }),
      new File([json], 'info.json', { type: 'application/json', lastModified: now }),
      new File([png], 'picture.png', { type: 'image/png', lastModified: now }),
      new File([z], 'bundle.zip', { type: 'application/zip', lastModified: now }),
      new File([png], 'picture-copy.jpg', { type: 'image/jpeg', lastModified: now }),
      new File([txt], 'notes (1).txt', { type: 'text/plain', lastModified: now }),
    ];
  }

  /** The usual "files in, results out" frame. o: { id, title, hint, icon, multiple, accept, samples(all)->Files, onReady(sh), onLoad(files, sh), onReset, folder } */
  function frame(root, o) {
    let picker;
    const sh = PW.shell(root, {
      mode: 'file', multiple: o.multiple !== false, accept: o.accept || '*/*', stage: false, icon: o.icon || 'files', wide: o.wide,
      title: o.title, hint: o.hint || 'Any kind of file. It is only read on this device, never uploaded.',
      chooseLabel: o.multiple === false ? 'Choose a file' : 'Choose files', sampleLabel: o.sampleLabel || (o.multiple === false ? 'or try a sample' : 'or try samples'),
      onSample: async () => { try { const all = await sampleFiles(); await sh.load(o.samples ? await o.samples(all) : all); } catch (e) { PW.toast(e.message, 'error'); } },
      onReady(s) {
        if (s.ws && s.ws.reset && s.ws.reset.lastChild) s.ws.reset.lastChild.textContent = 'Start over';
        picker = h('input', { type: 'file', accept: o.accept || '*/*', multiple: o.multiple !== false, hidden: true });
        picker.addEventListener('change', () => { if (picker.files.length) s.load(Array.from(picker.files)); picker.value = ''; });
        s.main.appendChild(picker);
        s.pick = () => picker.click();
        if (o.onReady) o.onReady(s);
      },
      async onLoad(items, s) {
        try { await o.onLoad(items.map((it) => (it instanceof Blob ? it : null)).filter(Boolean), s); }
        catch (e) { PW.toast(e.message, 'error'); }
      },
      onReset(s) { if (o.onReset) o.onReset(s); },
    });
    if (o.folder) addFolderButton(sh.dz, (files) => sh.load(files));
    const baseLoad = sh.load;
    sh.load = async (files, smp) => {
      if (smp && !(smp instanceof Blob)) { const all = await sampleFiles(); files = o.samples ? await o.samples(all) : all; smp = null; }
      return baseLoad(files, smp);
    };
    return sh;
  }
  /** Adds "Choose a folder" where the browser can pick folders (desktop browsers; not iPhone). */
  function addFolderButton(zone, onFiles) {
    const inp = h('input', { type: 'file', multiple: true, hidden: true });
    if (!('webkitdirectory' in inp)) return null;
    inp.webkitdirectory = true;
    inp.addEventListener('change', () => { if (inp.files.length) onFiles(Array.from(inp.files)); inp.value = ''; });
    const btn = h('button', { type: 'button', class: 'btn btn-soft' }, PW.icon('folder', 17), 'Choose a folder');
    btn.addEventListener('click', () => inp.click());
    const acts = zone && zone.querySelector ? zone.querySelector('.dz-actions') : null;
    if (acts) { acts.insertBefore(btn, acts.children[1] || null); acts.appendChild(inp); }
    return btn;
  }
  function card(title, tools, ...body) {
    return h('div', { class: 'out-card fk-card' }, h('div', { class: 'fk-head' }, h('h3', null, title), h('div', { class: 'fk-tools' }, ...(tools || []))), ...body);
  }
  function btn(label, icon, onClick, cls) { return h('button', { type: 'button', class: 'btn ' + (cls || 'btn-ghost btn-sm'), onClick }, icon ? PW.icon(icon, 15) : null, label); }
  function exportBox(title, info, ...buttons) { return h('div', { class: 'export' }, h('div', { class: 'export-head' }, h('span', null, title)), info, h('div', { class: 'fk-actions' }, ...buttons)); }
  function bigBtn(label, icon, onClick, primary) { return h('button', { type: 'button', class: 'btn btn-block ' + (primary ? 'btn-primary btn-download' : 'btn-soft'), onClick }, PW.icon(icon, 17), h('span', null, label)); }

  PW.fileKit = { plural, exact, extOf, baseOf, toHex, ascii, head, bytesOf, TYPES, typeFor, detect, detectFile, textInfo, entropy, crc32, md5, digest, inflateRaw, deflateRaw, gzip, hashFile, sha256, zip, tarList, openArchive, encrypt, decrypt, isEncrypted, csv, fmtDate, copy, mimeOfName, pathOf, sampleFiles, frame, addFolderButton, card, btn, exportBox, bigBtn, lib, ITER };
})(window.PW);
