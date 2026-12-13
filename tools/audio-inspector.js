/* Audio Inspector: what is inside a sound file: format, length, sample rate, channels, levels,
 * clipping, DC offset and the main pitch, with a waveform per channel. Uses tools/_audio-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_audio-kit.js';
  const h = PW.h;

  /** All the facts shown, as [label, value] rows. */
  function facts(K, file, b) {
    const s = K.stats(b), u = new Uint8Array(0);
    const rows = [
      ['File', file ? file.name : 'sample'], ['File size', file ? PW.formatBytes(file.size) : '—'], ['Type', (file && file.type) || PW.extOf((file && file.name) || '').toUpperCase() || '—'],
      ['Length', K.fmtTime(K.duration(b), true) + ' (' + K.duration(b).toFixed(3) + ' s)'], ['Sample rate', b.sampleRate.toLocaleString() + ' Hz'],
      ['Channels', b.channels.length + (b.channels.length === 1 ? ' (mono)' : b.channels.length === 2 ? ' (stereo)' : '')], ['Samples per channel', K.len(b).toLocaleString()],
      ['Bit rate (file)', file && K.duration(b) ? Math.round(file.size * 8 / K.duration(b) / 1000) + ' kbps' : '—'],
      ['Peak level', K.fmtDb(s.peakDb)], ['Average level (RMS)', K.fmtDb(s.rmsDb)], ['Headroom', isFinite(s.peakDb) ? Math.max(0, -s.peakDb).toFixed(1) + ' dB' : '—'],
      ['Clipped samples', s.clipped ? s.clipped.toLocaleString() + ' (may sound distorted)' : 'None'],
    ];
    s.per.forEach((p, i) => { if (b.channels.length > 1) rows.push([(b.channels.length === 2 ? ['Left', 'Right'][i] : 'Channel ' + (i + 1)) + ' channel', 'peak ' + K.fmtDb(K.db(p.peak)) + ', average ' + K.fmtDb(K.db(p.rms))]); });
    const dc = Math.max(...s.per.map((p) => Math.abs(p.dc)));
    rows.push(['DC offset', dc > 0.01 ? (dc * 100).toFixed(1) + '% (shifted off centre)' : 'None to speak of']);
    if (b.channels.length === 2) {
      let diff = 0; const L = b.channels[0], R = b.channels[1];
      for (let i = 0; i < L.length; i += 7) diff = Math.max(diff, Math.abs(L[i] - R[i]));
      rows.push(['Stereo', diff < 1e-4 ? 'Both sides are the same (mono in stereo)' : 'Left and right differ']);
    }
    if (K.len(b) >= 4096 && s.peak > 0) {
      let loud = 0, best = 0; const fr = 4096;
      for (let i = 0; i + fr < K.len(b); i += fr) { let e = 0; for (const c of b.channels) for (let j = i; j < i + fr; j += 8) e += c[j] * c[j]; if (e > best) { best = e; loud = i; } }
      rows.push(['Strongest pitch', Math.round(K.dominant(b, loud, Math.min(8192, K.len(b) - loud >= 8192 ? 8192 : 4096))) + ' Hz (in its loudest part)']);
    }
    return rows;
  }

  const spec = (K) => {
    let table, waves;
    return {
      id: 'audio-inspector', title: 'Drop a sound file to see what is in it', icon: 'scan-search', output: 'none',
      defaults: {}, controls: [], note: 'Nothing is changed. Copy the details with the button below.',
      view(api) {
        table = h('table', { class: 'ak-kv' });
        waves = h('div', { class: 'ak-card' });
        api.main.append(h('div', { class: 'out-card ak-card' }, h('div', { class: 'ak-head' }, h('h3', null, 'Details')), table), h('div', { class: 'out-card ak-card' }, h('div', { class: 'ak-head' }, h('h3', null, 'Each channel')), waves));
      },
      update(api) {
        if (!api.buf) return;
        const rows = facts(K, api.list[0] && api.list[0].file, api.buf); api.rows = rows;
        PW.clear(table); rows.forEach(([k, v]) => table.appendChild(h('tr', null, h('th', null, k), h('td', null, v))));
        PW.clear(waves);
        api.buf.channels.forEach((c, i) => {
          const cv = K.waveCanvas('small', () => K.drawWave(cv, api.buf, { channel: i, color: i ? '#2f7a64' : '#e0552e' }));
          waves.append(h('span', { class: 'ak-meta' }, api.buf.channels.length === 2 ? ['Left', 'Right'][i] : 'Channel ' + (i + 1)), cv);
          setTimeout(() => cv.redraw(), 0);
        });
      },
      footer(api, foot) {
        const copy = h('button', { type: 'button', class: 'btn btn-primary btn-block' }, PW.icon('copy', 17), 'Copy details');
        copy.addEventListener('click', async () => { if (!api.rows) return; try { await navigator.clipboard.writeText(api.rows.map((r) => r.join(': ')).join('\n')); PW.toast('Copied'); } catch (e) { PW.toast('Copy is blocked here.', 'error'); } });
        const txt = h('button', { type: 'button', class: 'btn btn-soft btn-block' }, PW.icon('download', 17), 'Save as text');
        txt.addEventListener('click', () => { if (api.rows) PW.download(new Blob([api.rows.map((r) => r.join(': ')).join('\n') + '\n'], { type: 'text/plain' }), api.name + '-info.txt'); });
        foot.appendChild(h('div', { class: 'export' }, h('div', { class: 'export-actions' }, copy), txt));
      },
    };
  };

  PW.define('audio-inspector', {
    facts,
    mount(root) {
      const ready = PW.loadScript(KIT).then(() => PW.audioKit.mountWith(root, spec).ready);
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) {
      await PW.loadScript(KIT);
      const K = PW.audioKit, out = [];
      const b = K.tone({ type: 'sine', freq: 1000, dur: 1, vol: 0.5, sampleRate: 48000, stereo: true });
      const f = new File([K.encodeWav(b, 24)], 'tone.wav', { type: 'audio/wav' });
      const rows = Object.fromEntries(facts(K, f, b));
      out.push({ name: 'rate, channels and length', ok: /48,000|48000/.test(rows['Sample rate']) && /stereo/.test(rows.Channels) && /1\.000 s/.test(rows.Length), info: rows['Sample rate'] + ' ' + rows.Channels });
      out.push({ name: 'peak -6 dB, no clipping, same on both sides', ok: /-6\.0 dB/.test(rows['Peak level']) && rows['Clipped samples'] === 'None' && /same/.test(rows.Stereo), info: rows['Peak level'] });
      out.push({ name: 'finds the 1000 Hz tone', ok: Math.abs(parseInt(rows['Strongest pitch'], 10) - 1000) < 10, info: rows['Strongest pitch'] });
      const m = await K.mountForTest(t, this, f);
      out.push({ name: 'tool lists the details', ok: m.host.querySelectorAll('.ak-kv tr').length >= 12 });
      m.done();
      return out;
    },
  });
})(window.PW);
