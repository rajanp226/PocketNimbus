/* Video Inspector: the facts about a video file (length, size, frame rate, codecs, sound,
   rotation, when it was made). MP4 and MOV headers are read directly; other files report
   what the browser can tell. Uses tools/_video-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_video-kit.js';
  const h = PW.h;
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const ratio = (w, hh) => { const g = gcd(w, hh) || 1, a = w / g, b = hh / g; if (a <= 64 && b <= 64) return a + ':' + b; return (w / hh).toFixed(2) + ':1'; };

  /** Rows of [label, value] (a null value starts a section). */
  function facts(V, file, src, info, sound) {
    const rows = [], add = (k, v) => { if (v != null && v !== '') rows.push([k, String(v)]); };
    const ext = (PW.extOf(file.name || '') || '').toUpperCase();
    rows.push(['File', null]);
    add('Name', file.name); add('Size', V.fmtBytes(file.size || 0) + ' (' + (file.size || 0).toLocaleString('en-US') + ' bytes)');
    add('Type', (file.type || 'unknown') + (ext ? ' · .' + ext.toLowerCase() : ''));
    if (info && info.brand) add('Container brand', info.brand);
    if (file.lastModified) add('Last changed', new Date(file.lastModified).toLocaleString());
    if (info && info.created && info.created.getFullYear() > 1970) add('Recorded', info.created.toLocaleString());
    const dur = src.duration || (info && info.duration) || 0;
    add('Length', V.fmtTime(dur, true) + ' (' + dur.toFixed(3) + ' s)');
    if (dur) add('Average bitrate', Math.round((file.size || 0) * 8 / dur / 1000).toLocaleString('en-US') + ' kbit/s');
    rows.push(['Picture', null]);
    const vt = info && info.tracks.find((t) => t.kind === 'vide');
    add('Size on screen', src.width + ' × ' + src.height + ' (' + ratio(src.width, src.height) + ')');
    if (vt && vt.codedW && (vt.codedW !== src.width || vt.codedH !== src.height)) add('Stored size', vt.codedW + ' × ' + vt.codedH);
    if (vt && vt.rotation) add('Turned', vt.rotation + '° (players turn it when they show it)');
    if (vt) add('Codec', V.codecName(vt.codec));
    if (vt && vt.fps) add('Frame rate', (Math.round(vt.fps * 100) / 100) + ' frames per second');
    if (vt && vt.samples) add('Frames', vt.samples.toLocaleString('en-US'));
    const pixels = src.width * src.height;
    add('Class', pixels >= 3840 * 2000 ? '4K' : pixels >= 2560 * 1400 ? '1440p' : pixels >= 1900 * 1000 ? '1080p (Full HD)' : pixels >= 1270 * 700 ? '720p (HD)' : pixels >= 850 * 470 ? '480p' : 'Small');
    rows.push(['Sound', null]);
    const at = info && info.tracks.filter((t) => t.kind === 'soun');
    if (at && at.length) at.forEach((t, i) => {
      const p = at.length > 1 ? 'Track ' + (i + 1) + ' ' : '';
      add(p + 'Codec', V.codecName(t.codec));
      add(p + 'Channels', t.channels === 1 ? '1 (mono)' : t.channels === 2 ? '2 (stereo)' : t.channels);
      if (t.sampleRate) add(p + 'Sample rate', t.sampleRate.toLocaleString('en-US') + ' Hz');
      if (t.language) add(p + 'Language', t.language);
    });
    else if (info) add('Sound', 'None');
    else add('Sound', sound == null ? 'This browser can’t tell for this kind of file' : sound ? 'Yes, ' + sound + (sound === 1 ? ' channel' : ' channels') : 'None found');
    const other = info ? info.tracks.filter((t) => t.kind !== 'vide' && t.kind !== 'soun').map((t) => t.kind) : [];
    if (other.length) { rows.push(['Other', null]); add('Other tracks', other.map((k) => ({ text: 'subtitles', sbtl: 'subtitles', tmcd: 'timecode', meta: 'metadata' }[k] || k)).join(', ')); }
    return rows;
  }
  const asText = (rows) => rows.map(([k, v]) => (v == null ? '\n' + k.toUpperCase() : k + ': ' + v)).join('\n').trim();

  const spec = (V) => ({
    id: 'video-inspector', title: 'Drop a video to see its details', icon: 'scan-search', output: 'none',
    view(api) { api.factsEl = h('div', { class: 'out-card vk-card', hidden: true }, h('div', { class: 'vk-head' }, h('h3', null, 'Details'))); api.main.appendChild(api.factsEl); },
    footer(api, el) {
      const copy = h('button', { type: 'button', class: 'btn btn-soft btn-block' }, PW.icon('copy', 17), h('span', null, 'Copy the details'));
      const save = h('button', { type: 'button', class: 'btn btn-primary btn-block btn-download' }, PW.icon('download', 18), h('span', null, 'Save as text'));
      copy.addEventListener('click', async () => { if (api.rows) { await PW.copyText(asText(api.rows)); PW.toast('Copied'); } });
      save.addEventListener('click', () => { if (api.rows) PW.download(new Blob([asText(api.rows) + '\n'], { type: 'text/plain' }), V.base(api.file.name) + '-details.txt'); });
      el.appendChild(h('div', { class: 'export' }, h('div', { class: 'export-head' }, h('span', null, 'Export')), copy, save));
    },
    async onOpen(api) {
      let info = null, sound = null;
      try { info = await V.mp4Info(api.file); } catch (e) { info = null; }
      if (!info && (api.file.size || 0) < 150 * 1048576) {
        try { await PW.loadScript('tools/_audio-kit.js'); const b = await PW.audioKit.decode(api.file); sound = b && PW.audioKit.len(b) ? b.channels.length : 0; } catch (e) { sound = 0; }
      }
      api.rows = facts(V, api.file, api.src, info, sound);
      const tb = h('tbody');
      api.rows.forEach(([k, v]) => tb.appendChild(v == null ? h('tr', { class: 'vk-sec' }, h('th', { colspan: 2 }, k)) : h('tr', null, h('th', null, k), h('td', null, v))));
      const card = api.factsEl; while (card.children.length > 1) card.lastChild.remove();
      card.appendChild(h('table', { class: 'vk-facts' }, tb)); card.hidden = false;
    },
  });
  PW.define('video-inspector', {
    needsVideo: true,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.videoKit.mountWith(root, spec).ready);
      return { load: async (f) => (await ready).load(f), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const V = PW.videoKit, out = [];
      // A small MP4 header made by hand: ftyp + moov with one video and one sound track.
      const B = [];
      const box = (type, ...parts) => { const body = [].concat(...parts); const n = body.length + 8; return [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255, ...type.split('').map((c) => c.charCodeAt(0)), ...body]; };
      const u32 = (n) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255], u16 = (n) => [(n >> 8) & 255, n & 255], z = (k) => new Array(k).fill(0);
      const matrix90 = [...u32(0), ...u32(65536), ...u32(0), ...u32((-65536) >>> 0), ...u32(0), ...u32(0), ...u32(0), ...u32(0), ...u32(0x40000000)];
      const tkhd = (w, hh, m) => box('tkhd', [0, 0, 0, 3], z(20), z(8), z(8), m, u32(w * 65536), u32(hh * 65536));
      const mdhd = (ts, du) => box('mdhd', [0, 0, 0, 0], z(8), u32(ts), u32(du), u16(((5 << 10) | (14 << 5) | 7)), z(2));
      const hdlr = (k) => box('hdlr', z(4), z(4), k.split('').map((c) => c.charCodeAt(0)), z(12), [0]);
      const vEntry = box('avc1', z(6), u16(1), z(16), u16(1920), u16(1080), z(50));
      const aEntry = box('mp4a', z(6), u16(1), z(8), u16(2), u16(16), z(4), u32(48000 * 65536));
      const stbl = (entry, frames, delta) => box('stbl', box('stsd', z(4), u32(1), entry), box('stts', z(4), u32(1), u32(frames), u32(delta)));
      const vtrak = box('trak', tkhd(1920, 1080, matrix90), box('mdia', mdhd(30000, 300000), hdlr('vide'), box('minf', stbl(vEntry, 300, 1000))));
      const atrak = box('trak', tkhd(0, 0, z(36)), box('mdia', mdhd(48000, 480000), hdlr('soun'), box('minf', stbl(aEntry, 469, 1024))));
      const mvhd = box('mvhd', z(4), u32(3786912000), z(4), u32(1000), u32(10000), z(80));
      B.push(...box('ftyp', 'isom'.split('').map((c) => c.charCodeAt(0)), z(4)), ...box('mdat', z(32)), ...box('moov', mvhd, vtrak, atrak));
      const file = new File([new Uint8Array(B)], 'clip.mp4', { type: 'video/mp4' });
      const info = await V.mp4Info(file);
      const vt = info && info.tracks[0], at = info && info.tracks[1];
      out.push({ name: 'reads the length and brand', ok: info && info.duration === 10 && info.brand === 'isom', info: info && info.duration + ' ' + info.brand });
      out.push({ name: 'reads the picture: H.264, 30 fps, turned 90°', ok: vt && vt.kind === 'vide' && V.codecName(vt.codec) === 'H.264' && Math.abs(vt.fps - 30) < 1e-6 && vt.rotation === 90 && vt.codedW === 1920, info: vt && JSON.stringify(vt) });
      out.push({ name: 'reads the sound: AAC stereo 48 kHz', ok: at && at.kind === 'soun' && V.codecName(at.codec) === 'AAC' && at.channels === 2 && at.sampleRate === 48000 && at.language === 'eng', info: at && JSON.stringify(at) });
      out.push({ name: 'reads when it was recorded', ok: info.created && info.created.getUTCFullYear() === 2024, info: String(info.created) });
      const rows = facts(V, file, { width: 1080, height: 1920, duration: 10 }, info, null);
      const text = asText(rows);
      out.push({ name: 'the report lists frame rate, codecs and sound', ok: /Frame rate: 30 frames/.test(text) && /Codec: AAC/.test(text) && /Size on screen: 1080 × 1920 \(9:16\)/.test(text), info: text.slice(0, 200) });
      const none = await V.mp4Info(new File([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4, 5, 6, 7, 8])], 'x.webm'));
      out.push({ name: 'a WebM file is not read as MP4', ok: none === null });
      return out;
    },
  });
})(window.PW);
