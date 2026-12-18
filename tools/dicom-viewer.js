/* DICOM Viewer: open medical scans (CT, MR, X-ray, ultrasound and more) in the browser.
 * Drop one file, many slices or a whole series at once. Slices are grouped into series and put in order.
 * The image: window and level by drag or presets, pan, zoom, invert, distance measure in millimetres,
 * a slice slider with play and wheel scrolling, and corner details that can hide the patient's name.
 * The data: every tag in a searchable table or as plain text, with copy and CSV, TXT and JSON downloads.
 * Files are read by tools/_dicom.js (no library) and never leave the device. */
(function (PW) {
  'use strict';
  const h = (...a) => PW.h(...a);
  const ACCEPT = '*/*';
  const CT_PRESETS = [
    { label: 'Soft tissue', center: 40, width: 400 }, { label: 'Lung', center: -600, width: 1500 }, { label: 'Bone', center: 400, width: 1800 },
    { label: 'Brain', center: 40, width: 80 }, { label: 'Abdomen', center: 60, width: 400 }, { label: 'Liver', center: 30, width: 150 },
    { label: 'Mediastinum', center: 50, width: 350 },
  ];

  PW.addStyle('dicom-viewer', `
    .dc-bar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: 8px; border-bottom: 1px solid var(--line); font-size: 13px; }
    .dc-bar .dc-grow { flex: 1; }
    .dc-seg { display: inline-flex; border: 1px solid var(--line); border-radius: 10px; overflow: hidden; }
    .dc-seg button { border: 0; background: transparent; padding: 6px 11px; font: inherit; cursor: pointer; color: var(--ink); }
    .dc-seg button.on { background: var(--accent, #c2410c); color: #fff; }
    .dc-stage { position: relative; height: 68vh; min-height: 400px; background: #000; overflow: hidden; touch-action: none; }
    .dc-stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; cursor: crosshair; }
    .dc-ov { position: absolute; font: 12px/1.35 ui-monospace, Menlo, Consolas, monospace; color: #e8eef5; text-shadow: 0 0 3px #000, 0 0 2px #000; pointer-events: none; white-space: pre; max-width: 48%; overflow: hidden; text-overflow: ellipsis; }
    .dc-ov.tl { left: 8px; top: 6px; } .dc-ov.tr { right: 8px; top: 6px; text-align: right; } .dc-ov.bl { left: 8px; bottom: 6px; } .dc-ov.br { right: 8px; bottom: 6px; text-align: right; }
    .dc-msg { position: absolute; inset: 0; display: grid; place-items: center; color: #cfd6df; font-size: 14px; text-align: center; padding: 24px; line-height: 1.5; }
    .dc-slices { display: flex; gap: 8px; align-items: center; padding: 8px; border-top: 1px solid var(--line); font-size: 13px; }
    .dc-slices input[type=range] { flex: 1; min-width: 0; }
    .dc-slices .dc-n { font-variant-numeric: tabular-nums; min-width: 64px; text-align: right; color: var(--ink-2, #555); }
    .dc-tags-head { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: 10px; border-bottom: 1px solid var(--line); }
    .dc-tags-head h3 { margin: 0 8px 0 0; font-size: 15px; }
    .dc-tags-head .input { flex: 1; min-width: 140px; }
    .dc-tablewrap { max-height: 60vh; overflow: auto; }
    .dc-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    .dc-table th, .dc-table td { text-align: left; padding: 4px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
    .dc-table thead th { position: sticky; top: 0; background: var(--card, #fff); z-index: 1; font-weight: 600; }
    .dc-table td.t { font-family: ui-monospace, Menlo, Consolas, monospace; white-space: nowrap; color: var(--ink-2, #555); }
    .dc-table td.v { word-break: break-word; max-width: 420px; }
    .dc-table tr.item td { color: var(--ink-3, #888); font-style: italic; }
    .dc-table tr.ret td { opacity: .7; }
    .dc-table tr.hid td.v { color: var(--ink-3, #888); }
    .dc-text { width: 100%; min-height: 50vh; border: 0; padding: 10px; font: 12px/1.45 ui-monospace, Menlo, Consolas, monospace; background: transparent; color: var(--ink); resize: vertical; white-space: pre; box-sizing: border-box; }
    .dc-more { padding: 8px 10px; font-size: 12.5px; color: var(--ink-2, #555); }
    .dc-row { display: flex; flex-wrap: wrap; gap: 6px; }
    .dc-presets { display: flex; flex-wrap: wrap; gap: 6px; }
    .dc-series { display: grid; gap: 4px; }
    .dc-series button { text-align: left; justify-content: flex-start; }
    .dc-series button.on { outline: 2px solid var(--accent, #c2410c); }
    .dc-wl { display: grid; grid-template-columns: auto 1fr; gap: 6px 8px; align-items: center; font-size: 13px; }
    .dc-wl input { width: 100%; }
    .dc-note { font-size: 12.5px; color: var(--ink-2, #555); margin-top: 6px; }
    .dc-full .dc-stage { height: calc(100vh - 110px); }
    @media (max-width: 560px) { .dc-stage { height: 56vh; min-height: 300px; } .dc-ov { font-size: 10.5px; } .dc-seg button { padding: 6px 8px; } .dc-table td.v { max-width: 200px; } }
  `);

  function mountTool(root) {
    const D = PW.dicom;
    const o = Object.assign({ hidePatient: false, tagView: 'table', tool: 'wl' }, PW.store.get('opts:dicom-viewer', {}));
    const save = () => PW.store.set('opts:dicom-viewer', o);
    let series = [], cur = null, idx = 0, wl = null, invert = false, view = null, measure = null, gen = 0, play = 0;
    let shown = null; // { ds, f, img (canvas), key }
    const cache = new Map();
    let stage, cv, ov = {}, msg, card, slider, sliceN, playBtn, sliceRow, toolSeg, invBtn, hideBtn, presetsEl, seriesEl, facts, centerIn, widthIn, info;
    let tagsCard, tagSearch, tagBody, tagText, tagMore, tabSeg, tableWrap, rowsCache = null;

    const dpr = () => Math.min(2, window.devicePixelRatio || 1);
    const images = () => (cur ? cur.images : []);
    const current = () => images()[idx] || null;

    /* ---------- loading ---------- */
    async function addFiles(files) {
      const my = gen;
      const bad = [];
      msgShow('Reading ' + (files.length === 1 ? files[0].name : files.length + ' files') + '…');
      let k = 0;
      for (const file of files) {
        if (my !== gen) return;
        try {
          const ds = await D.parse(file);
          ds.file = file;
          const uid = ds.str(0x0020000e) || 'file:' + file.name;
          let s = series.find((x) => x.uid === uid);
          if (!s) {
            s = { uid, ds0: ds, files: [], images: [], desc: ds.str(0x0008103e) || '', modality: ds.str(0x00080060) || '', no: ds.str(0x00200011) || '' };
            series.push(s);
          }
          s.files.push(ds);
          const n = ds.image ? Math.max(1, ds.image.frames) : 1;
          for (let f = 0; f < n; f++) s.images.push({ ds, frame: f });
        } catch (e) { bad.push((file.name || 'File') + ': ' + (e.message || e)); }
        if (++k % 20 === 0) { msgShow('Reading files… ' + k + ' of ' + files.length); await PW.nextFrame(); }
      }
      if (my !== gen) return;
      for (const s of series) sortSeries(s);
      if (bad.length) PW.toast(bad.length === 1 ? bad[0] : bad.length + ' files could not be read. ' + bad[0], 'error');
      if (!series.length) { msgShow(bad[0] || 'No DICOM files found.'); return; }
      const pick = cur && series.includes(cur) ? cur : series.slice().sort((a, b) => b.images.length - a.images.length)[0];
      await selectSeries(pick, cur === pick ? idx : null);
    }
    function sortSeries(s) {
      const pos = (it) => {
        const im = it.ds.image; if (!im) return null;
        if (im.position && im.position.length === 3 && im.orientation && im.orientation.length === 6) {
          const [a, b, c, d, e, f] = im.orientation, n = [b * f - c * e, c * d - a * f, a * e - b * d];
          return n[0] * im.position[0] + n[1] * im.position[1] + n[2] * im.position[2];
        }
        return null;
      };
      const allPos = s.images.every((it) => it.frame === 0 && pos(it) != null) && s.files.length === s.images.length;
      s.images.sort((p, q) => {
        if (allPos) { const d = pos(q) - pos(p); if (d) return d; }
        const a = p.ds.image ? p.ds.image.instance : 0, b = q.ds.image ? q.ds.image.instance : 0;
        return (a || 0) - (b || 0) || p.frame - q.frame || String(p.ds.file.name).localeCompare(String(q.ds.file.name), undefined, { numeric: true });
      });
    }
    async function selectSeries(s, keep) {
      cur = s; idx = keep != null ? Math.min(keep, s.images.length - 1) : Math.floor((s.images.length - 1) / 2);
      if (s.images.length > 1 && keep == null && !s.images[0].ds.image) idx = 0;
      wl = null; view = null; measure = null; rowsCache = null;
      paintSeries(); paintFacts(); paintPresets();
      slider.max = String(Math.max(0, s.images.length - 1)); slider.value = String(idx);
      sliceRow.hidden = s.images.length < 2;
      await showSlice(idx);
      paintTags();
    }

    /* ---------- drawing ---------- */
    function size() {
      const r = dpr(), W = Math.max(1, Math.round(stage.clientWidth * r)), H = Math.max(1, Math.round(stage.clientHeight * r));
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    }
    async function getFrame(it) {
      const key = it.ds.file.name + '|' + it.ds.file.size + '|' + series.indexOf(cur) + '|' + it.frame + '|' + (it.ds.str(0x00080018) || '');
      if (cache.has(key)) { const v = cache.get(key); cache.delete(key); cache.set(key, v); return v; }
      const f = await D.frame(it.ds, it.frame);
      cache.set(key, f);
      while (cache.size > 160) cache.delete(cache.keys().next().value);
      return f;
    }
    let showing = 0;
    async function showSlice(i) {
      const my = ++showing;
      idx = PW.clamp(i, 0, images().length - 1);
      slider.value = String(idx);
      sliceN.textContent = (idx + 1) + ' / ' + images().length;
      const it = current();
      if (!it) return;
      const im = it.ds.image;
      if (!im) { shown = null; paintOverlay(); msgShow('This DICOM file holds no image (' + (D.uidName(it.ds.str(0x00080016)) || 'no image data') + '). Its data is in the table below.'); return; }
      if (!im.supported) { shown = null; paintOverlay(); msgShow(im.why + ' The data is still in the table below.'); return; }
      try {
        const f = await getFrame(it);
        if (my !== showing) return;
        if (!wl) wl = D.defaultWindow(it.ds, f);
        shown = { it, ds: it.ds, f, img: null };
        msg.hidden = true;
        repaintImage();
        if (!view) fit();
        drawNow();
      } catch (e) {
        if (my !== showing) return;
        shown = null; paintOverlay(); msgShow((e.message || String(e)) + ' The data is still in the table below.');
      }
      if (cur && cur.files.length > 1 && rowsCache && rowsCache.ds !== it.ds) { rowsCache = null; paintTags(); }
    }
    function repaintImage() {
      if (!shown) return;
      const id = D.render(shown.ds, shown.f, { center: wl.center, width: wl.width, invert });
      let c = shown.img;
      if (!c || c.width !== id.width || c.height !== id.height) c = shown.img = PW.createCanvas(id.width, id.height);
      c.getContext('2d').putImageData(id, 0, 0);
      centerIn.value = String(round(wl.center)); widthIn.value = String(round(wl.width));
    }
    const round = (v) => (Math.abs(v) >= 100 ? Math.round(v) : +v.toFixed(2));
    function aspect() { const sp = shown && shown.ds.image.spacing; return sp && sp.length === 2 && sp[0] > 0 && sp[1] > 0 ? sp[0] / sp[1] : 1; } // row spacing / column spacing
    function fit() {
      if (!shown) return;
      size();
      const w = shown.f.w, hh = shown.f.h * aspect();
      const s = Math.min(cv.width / w, cv.height / hh) * 0.96;
      view = { s, x: (cv.width - w * s) / 2, y: (cv.height - hh * s) / 2 };
      drawNow();
    }
    let raf = 0;
    const draw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; drawNow(); }); };
    function drawNow() {
      size();
      const ctx = cv.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height);
      if (shown && view) {
        ctx.imageSmoothingEnabled = view.s < 3; ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(shown.img, view.x, view.y, shown.f.w * view.s, shown.f.h * aspect() * view.s);
        if (measure && measure.a) drawMeasure(ctx);
      }
      paintOverlay();
    }
    const toImg = (px, py) => { const r = dpr(); return [(px * r - view.x) / view.s, (py * r - view.y) / view.s / aspect()]; };
    const toScr = (x, y) => [view.x + x * view.s, view.y + y * aspect() * view.s];
    function mmBetween(a, b) {
      const sp = shown && shown.ds.image.spacing;
      const dx = b[0] - a[0], dy = b[1] - a[1];
      if (sp && sp.length === 2 && sp[0] > 0) return { mm: Math.hypot(dx * sp[1], dy * sp[0]), px: Math.hypot(dx, dy) };
      return { mm: null, px: Math.hypot(dx, dy) };
    }
    function measureLabel() {
      if (!measure || !measure.a) return '';
      const b = measure.b || measure.hover; if (!b) return '';
      const m = mmBetween(measure.a, b);
      return m.mm != null ? m.mm.toFixed(1) + ' mm' : m.px.toFixed(1) + ' px';
    }
    function drawMeasure(ctx) {
      const r = dpr(), [ax, ay] = toScr(...measure.a), b = measure.b || measure.hover;
      ctx.save(); ctx.strokeStyle = '#facc15'; ctx.fillStyle = '#facc15'; ctx.lineWidth = 2 * r;
      ctx.beginPath(); ctx.arc(ax, ay, 3.5 * r, 0, Math.PI * 2); ctx.fill();
      if (b) {
        const [bx, by] = toScr(...b);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
        ctx.beginPath(); ctx.arc(bx, by, 3.5 * r, 0, Math.PI * 2); ctx.fill();
        const t = measureLabel(); ctx.font = (13 * r) + 'px system-ui, sans-serif'; ctx.lineWidth = 3 * r; ctx.strokeStyle = '#000';
        ctx.strokeText(t, bx + 8 * r, by - 8 * r); ctx.fillText(t, bx + 8 * r, by - 8 * r);
      }
      ctx.restore();
    }
    function paintOverlay() {
      const it = current();
      if (!it) { for (const k in ov) ov[k].textContent = ''; return; }
      const s = D.summary(it.ds), im = it.ds.image;
      const lines = (a) => a.filter((x) => x && String(x).trim()).join('\n');
      ov.tl.textContent = o.hidePatient ? 'Patient details hidden' : lines([s.patient || '(no name)', s.patientId && 'ID ' + s.patientId, [s.birth, s.sex, s.age].filter(Boolean).join('  ')]);
      ov.tr.textContent = lines([o.hidePatient ? '' : s.institution, [s.studyDate, s.studyTime].filter(Boolean).join(' '), s.studyDesc, [s.modality, s.seriesNo && 'Series ' + s.seriesNo].filter(Boolean).join('  '), s.seriesDesc]);
      ov.bl.textContent = lines([images().length > 1 ? 'Image ' + (idx + 1) + ' / ' + images().length + (im && im.frames > 1 ? '  (frame ' + (it.frame + 1) + ')' : '') : '',
        im ? im.cols + ' × ' + im.rows : '', im && im.location != null ? 'Slice ' + round(im.location) + ' mm' : '', im && im.thickness ? 'Thickness ' + round(im.thickness) + ' mm' : '', view && shown ? 'Zoom ' + Math.round(view.s / dpr() * 100) + '%' : '']);
      ov.br.textContent = lines([shown && wl && !shown.f.rgb ? 'W ' + round(wl.width) + '  L ' + round(wl.center) : '', invert ? 'Inverted' : '', measure && measure.a ? measureLabel() : '']);
    }
    function msgShow(t) { msg.hidden = false; msg.textContent = t; drawNow(); }

    /* ---------- panel ---------- */
    function setWl(c, w) { if (!shown) return; wl = { center: c, width: Math.max(1, w) }; repaintImage(); draw(); }
    function paintPresets() {
      PW.clear(presetsEl);
      const it = cur && cur.images.find((x) => x.ds.image && x.ds.image.supported);
      if (!it) { presetsEl.appendChild(h('div', { class: 'dc-note' }, 'No image to adjust.')); return; }
      const list = D.windowOptions(it.ds);
      if ((it.ds.str(0x00080060) || '').toUpperCase() === 'CT') for (const p of CT_PRESETS) if (!list.some((x) => x.label === p.label)) list.push(p);
      list.push({ label: 'Full range', full: true });
      for (const p of list) presetsEl.appendChild(h('button', { type: 'button', class: 'btn btn-soft btn-sm', onClick: () => applyPreset(p) }, p.label));
    }
    function applyPreset(p) {
      if (!shown) return;
      if (p.full) { const im = shown.ds.image, a = shown.f.min * im.slope + im.intercept, b = shown.f.max * im.slope + im.intercept; setWl((a + b) / 2, Math.max(1, b - a)); }
      else setWl(p.center, p.width);
    }
    function paintSeries() {
      PW.clear(seriesEl);
      seriesEl.parentNode.hidden = series.length < 2;
      series.forEach((s, k) => seriesEl.appendChild(h('button', { type: 'button', class: 'btn btn-ghost btn-sm' + (s === cur ? ' on' : ''), onClick: () => selectSeries(s) },
        (s.modality ? s.modality + ' · ' : '') + (s.desc || 'Series ' + (s.no || k + 1)) + ' · ' + s.images.length + ' image' + (s.images.length === 1 ? '' : 's'))));
    }
    function paintFacts() {
      const it = current() || (cur && cur.images[0]);
      if (!it) return;
      const s = D.summary(it.ds), im = it.ds.image;
      const rows = [['Modality', s.modality], ['Body part', s.bodyPart], ['Study', s.studyDesc], ['Series', s.seriesDesc], ['Study date', [s.studyDate, s.studyTime].filter(Boolean).join(' ')],
        ['Kind', s.sopClass], ['Files', cur ? String(cur.files.length) : '1'], ['Images', cur ? String(cur.images.length) : '1'], ['Image size', s.image],
        ['Pixel spacing', im && im.spacing ? im.spacing.map(round).join(' × ') + ' mm' : ''], ['Slice thickness', im && im.thickness ? round(im.thickness) + ' mm' : ''],
        ['Colour', im ? im.photometric : ''], ['Bits', im ? im.stored + ' of ' + im.bits + (im.signed ? ', signed' : '') : ''],
        ['Encoding', it.ds.tsName], ['Maker', [s.manufacturer, s.model].filter(Boolean).join(' ')]];
      if (!o.hidePatient) rows.unshift(['Patient', s.patient], ['Patient ID', s.patientId], ['Birth date', s.birth], ['Sex', s.sex]);
      PW.clear(facts).appendChild(h('tbody', null, rows.filter(([, v]) => v).map(([k, v]) => h('tr', null, h('th', null, k), h('td', null, v)))));
      info.textContent = (cur ? (cur.desc || cur.modality || 'Series') + ' · ' + cur.images.length + ' image' + (cur.images.length === 1 ? '' : 's') : '') + (series.length > 1 ? ' · ' + series.length + ' series' : '');
    }
    function setHide(v) { o.hidePatient = v; save(); hideBtn.textContent = v ? 'Show patient details' : 'Hide patient details'; paintFacts(); paintOverlay(); rowsCache = null; paintTags(); }

    /* ---------- tags ---------- */
    const PATIENT = /^\(0010,/;
    function tagRows() {
      const it = current() || (cur && cur.images[0]);
      if (!it) return [];
      if (!rowsCache || rowsCache.ds !== it.ds || rowsCache.hide !== o.hidePatient) {
        let rows = D.tagRows(it.ds);
        if (o.hidePatient) rows = rows.map((r) => (PATIENT.test(r.hex) && r.value !== '' && !r.isItem ? Object.assign({}, r, { value: '(hidden)', hid: true }) : r));
        rowsCache = { ds: it.ds, hide: o.hidePatient, rows };
      }
      return rowsCache.rows;
    }
    function filtered() {
      const q = tagSearch.value.trim().toLowerCase(), rows = tagRows();
      if (!q) return rows;
      const qn = q.replace(/[(),\s]/g, '');
      return rows.filter((r) => r.name.toLowerCase().includes(q) || String(r.value).toLowerCase().includes(q) || r.hex.replace(/[(),]/g, '').toLowerCase().includes(qn) || (r.vr || '').toLowerCase() === q);
    }
    const LIMIT = 2500;
    function paintTags() {
      if (!tagBody) return;
      const rows = filtered(), all = tagRows().length;
      Array.from(tabSeg.children).forEach((b) => b.classList.toggle('on', b.dataset.v === o.tagView));
      tableWrap.hidden = o.tagView !== 'table'; tagText.hidden = o.tagView !== 'text';
      if (o.tagView === 'table') {
        PW.clear(tagBody);
        const frag = document.createDocumentFragment();
        for (const r of rows.slice(0, LIMIT)) {
          frag.appendChild(h('tr', { class: (r.isItem ? 'item' : '') + (r.retired ? ' ret' : '') + (r.hid ? ' hid' : '') },
            h('td', { class: 't' }, r.hex), h('td', { style: r.depth ? 'padding-left:' + (8 + r.depth * 14) + 'px' : null }, (r.depth ? '› ' : '') + r.name),
            h('td', { class: 't' }, r.vr || ''), h('td', { class: 'v' }, String(r.value))));
        }
        tagBody.appendChild(frag);
      } else tagText.value = D.tagText(null, rows);
      tagMore.textContent = (rows.length === all ? all + ' tags' : rows.length + ' of ' + all + ' tags match') + (o.tagView === 'table' && rows.length > LIMIT ? ', the first ' + LIMIT + ' are shown in the table (the text view and downloads have all of them)' : '') + '.';
    }
    const tagBase = () => { const it = current(); return ((it && it.ds.file.name) || 'dicom').replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '-') + '-tags'; };
    function exportTags(kind) {
      const it = current(); if (!it) return null;
      const rows = filtered();
      let text, type, ext;
      if (kind === 'csv') { text = D.tagCsv(null, rows); type = 'text/csv'; ext = '.csv'; }
      else if (kind === 'json') {
        const j = JSON.parse(D.tagJson(it.ds));
        if (o.hidePatient) for (const k of Object.keys(j)) if (k.startsWith('0010')) delete j[k];
        text = JSON.stringify(j, null, 2); type = 'application/dicom+json'; ext = '.json';
      } else { text = D.tagText(null, rows); type = 'text/plain'; ext = '.txt'; }
      const blob = new Blob([text], { type: type + ';charset=utf-8' }), name = tagBase() + ext;
      PW.download(blob, name);
      return { blob, name, text };
    }
    async function copyTags() {
      const t = D.tagText(null, filtered());
      try { await navigator.clipboard.writeText(t); PW.toast('Copied ' + filtered().length + ' tags.'); } catch (e) { PW.toast('Copying is blocked here. Use the TXT download instead.', 'error'); }
      return t;
    }

    /* ---------- export ---------- */
    async function savePng(withView) {
      if (!shown) { PW.toast('There is no image to save.', 'error'); return null; }
      let c;
      if (withView) { drawNow(); c = PW.createCanvas(cv.width, cv.height); c.getContext('2d').drawImage(cv, 0, 0); }
      else { const a = aspect(); c = PW.createCanvas(shown.f.w, Math.round(shown.f.h * a)); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(shown.img, 0, 0, c.width, c.height); }
      const blob = await PW.encode(c, 'png');
      const name = (shown.ds.file.name || 'dicom').replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '-') + (images().length > 1 ? '-' + String(idx + 1).padStart(3, '0') : '') + '.png';
      PW.download(blob, name);
      return { blob, name, width: c.width, height: c.height };
    }

    /* ---------- tools ---------- */
    function setTool(t) {
      o.tool = t; save();
      Array.from(toolSeg.children).forEach((b) => b.classList.toggle('on', b.dataset.t === t));
      if (t !== 'measure') measure = null; else measure = {};
      cv.style.cursor = t === 'pan' ? 'grab' : 'crosshair';
      draw();
    }
    function zoomAt(f, px, py) {
      if (!view) return;
      const r = dpr(), X = px == null ? cv.width / 2 : px * r, Y = py == null ? cv.height / 2 : py * r;
      view.x = X - (X - view.x) * f; view.y = Y - (Y - view.y) * f; view.s *= f; draw();
    }
    function step(d) { if (images().length > 1) showSlice(idx + d); }
    function togglePlay() {
      if (play) { clearInterval(play); play = 0; playBtn.replaceChildren(PW.icon('play', 16)); return; }
      if (images().length < 2) return;
      playBtn.replaceChildren(PW.icon('pause', 16));
      play = setInterval(() => { if (!document.body.contains(cv)) { clearInterval(play); play = 0; return; } showSlice(idx + 1 >= images().length ? 0 : idx + 1); }, 1000 / 12);
    }

    const sh = PW.shell(root, {
      mode: 'file', multiple: true, accept: ACCEPT, stage: false, icon: 'scan', wide: true,
      title: 'Drop DICOM files', chooseLabel: 'Choose DICOM files', resetLabel: 'scan',
      hint: 'One scan or a whole series (CT, MR, X-ray, ultrasound…). .dcm files and files with no extension both work. Nothing is uploaded.',
      sampleLabel: 'or try a sample CT scan',
      onSample: () => sh.load(sampleFiles()),
      onReady(s) {
        const ib = (icon, label, fn) => h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onClick: fn, 'aria-label': label, title: label }, PW.icon(icon, 16));
        const t = (label, fn, cls) => h('button', { type: 'button', class: 'btn ' + (cls || 'btn-ghost') + ' btn-sm', onClick: fn }, label);
        toolSeg = h('div', { class: 'dc-seg', role: 'group', 'aria-label': 'Drag to' },
          h('button', { type: 'button', 'data-t': 'wl', onClick: () => setTool('wl'), title: 'Drag to change brightness (level) and contrast (window)' }, 'Window'),
          h('button', { type: 'button', 'data-t': 'pan', onClick: () => setTool('pan') }, 'Pan'),
          h('button', { type: 'button', 'data-t': 'measure', onClick: () => setTool('measure') }, 'Measure'));
        invBtn = t('Invert', () => { invert = !invert; invBtn.classList.toggle('on', invert); repaintImage(); draw(); });
        hideBtn = t(o.hidePatient ? 'Show patient details' : 'Hide patient details', () => setHide(!o.hidePatient));
        const full = ib('maximize', 'Full screen', () => { if (document.fullscreenElement) document.exitFullscreen(); else if (card.requestFullscreen) card.requestFullscreen().catch(() => {}); });
        const bar = h('div', { class: 'dc-bar' }, toolSeg, ib('focus', 'Fit the image', () => fit()), ib('minus', 'Zoom out', () => zoomAt(1 / 1.3)), ib('plus', 'Zoom in', () => zoomAt(1.3)),
          invBtn, hideBtn, h('span', { class: 'dc-grow' }), full);
        cv = h('canvas', { 'aria-label': 'Scan image' });
        for (const k of ['tl', 'tr', 'bl', 'br']) ov[k] = h('div', { class: 'dc-ov ' + k });
        msg = h('div', { class: 'dc-msg', hidden: true });
        stage = h('div', { class: 'dc-stage', tabindex: '0' }, cv, ov.tl, ov.tr, ov.bl, ov.br, msg);
        slider = h('input', { type: 'range', min: '0', max: '0', value: '0', 'aria-label': 'Slice', onInput: () => showSlice(+slider.value) });
        sliceN = h('span', { class: 'dc-n' });
        playBtn = ib('play', 'Play through the slices', togglePlay);
        sliceRow = h('div', { class: 'dc-slices', hidden: true }, ib('chevron-left', 'Previous slice', () => step(-1)), slider, ib('chevron-right', 'Next slice', () => step(1)), playBtn, sliceN);
        card = h('div', { class: 'out-card', style: 'padding:0;overflow:hidden' }, bar, stage, sliceRow);
        s.main.appendChild(card);

        // the data: tags as a table or as text
        tagSearch = h('input', { class: 'input', type: 'search', placeholder: 'Search tags, names or values', 'aria-label': 'Search tags', onInput: PW.debounce(paintTags, 150) });
        tabSeg = h('div', { class: 'dc-seg', role: 'group', 'aria-label': 'Show the data as' },
          h('button', { type: 'button', 'data-v': 'table', onClick: () => { o.tagView = 'table'; save(); paintTags(); } }, 'Table'),
          h('button', { type: 'button', 'data-v': 'text', onClick: () => { o.tagView = 'text'; save(); paintTags(); } }, 'Text'));
        tagBody = h('tbody');
        tableWrap = h('div', { class: 'dc-tablewrap' }, h('table', { class: 'dc-table' }, h('thead', null, h('tr', null, h('th', null, 'Tag'), h('th', null, 'Name'), h('th', null, 'VR'), h('th', null, 'Value'))), tagBody));
        tagText = h('textarea', { class: 'dc-text', readonly: true, spellcheck: 'false', 'aria-label': 'Tags as text', hidden: true });
        tagMore = h('div', { class: 'dc-more' });
        tagsCard = h('div', { class: 'out-card', style: 'padding:0;margin-top:14px;overflow:hidden', 'data-output': 'tags' },
          h('div', { class: 'dc-tags-head' }, h('h3', null, 'DICOM data'), tabSeg, tagSearch,
            h('div', { class: 'dc-row' }, t('Copy', copyTags), t('CSV', () => exportTags('csv')), t('TXT', () => exportTags('txt')), t('JSON', () => exportTags('json')))),
          tableWrap, tagText, tagMore);
        s.main.appendChild(tagsCard);

        // pointer: drag by tool, wheel scrolls slices (Ctrl or pinch zooms), two fingers pan and zoom
        const ptrs = new Map(); let pinch = 0, moved = 0, btn = 0;
        cv.addEventListener('contextmenu', (e) => e.preventDefault());
        cv.addEventListener('pointerdown', (e) => {
          if (!shown) return;
          ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; btn = e.button;
          try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
          if (ptrs.size === 2) { const [p, q] = [...ptrs.values()]; pinch = Math.hypot(p.x - q.x, p.y - q.y); }
        });
        cv.addEventListener('pointermove', (e) => {
          if (!shown || !view) return;
          const rc = cv.getBoundingClientRect();
          if (measure && measure.a && !measure.b) { measure.hover = toImg(e.clientX - rc.left, e.clientY - rc.top); draw(); }
          if (!ptrs.has(e.pointerId)) return;
          const prev = ptrs.get(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const dx = e.clientX - prev.x, dy = e.clientY - prev.y, r = dpr();
          moved += Math.abs(dx) + Math.abs(dy);
          if (ptrs.size === 2) {
            const [p, q] = [...ptrs.values()], d = Math.hypot(p.x - q.x, p.y - q.y);
            if (pinch) zoomAt(d / pinch, (p.x + q.x) / 2 - rc.left, (p.y + q.y) / 2 - rc.top);
            pinch = d; view.x += dx * r / 2; view.y += dy * r / 2; draw(); return;
          }
          const tool = btn === 2 || e.shiftKey ? 'pan' : btn === 1 ? 'zoom' : o.tool;
          if (tool === 'pan') { view.x += dx * r; view.y += dy * r; draw(); }
          else if (tool === 'zoom') zoomAt(Math.exp(-dy * 0.01));
          else if (tool === 'wl' && !shown.f.rgb) {
            const im = shown.ds.image, range = Math.max(1, (shown.f.max - shown.f.min) * Math.abs(im.slope || 1)), k = range / 600;
            setWl(wl.center - dy * k, wl.width + dx * k * 2);
          }
        });
        const up = (e) => {
          if (!ptrs.has(e.pointerId)) return;
          ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = 0;
          if (measure && moved < 6 && shown && btn === 0) {
            const rc = cv.getBoundingClientRect(), p = toImg(e.clientX - rc.left, e.clientY - rc.top);
            if (!measure.a || measure.b) { measure.a = p; measure.b = null; measure.hover = null; } else measure.b = p;
            draw();
          }
        };
        cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
        cv.addEventListener('wheel', (e) => {
          if (!shown && images().length < 2) return;
          e.preventDefault();
          const rc = cv.getBoundingClientRect();
          if (e.ctrlKey || e.metaKey || images().length < 2) zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - rc.left, e.clientY - rc.top);
          else step(e.deltaY > 0 ? 1 : -1);
        }, { passive: false });
        cv.addEventListener('dblclick', () => fit());
        stage.addEventListener('keydown', (e) => {
          const k = e.key;
          if (k === 'ArrowDown' || k === 'ArrowRight' || k === 'PageDown') step(1);
          else if (k === 'ArrowUp' || k === 'ArrowLeft' || k === 'PageUp') step(-1);
          else if (k === 'Home') showSlice(0); else if (k === 'End') showSlice(images().length - 1);
          else if (k === '+' || k === '=') zoomAt(1.3); else if (k === '-') zoomAt(1 / 1.3); else if (k === 'f') fit();
          else if (k === 'i') invBtn.click(); else if (k === ' ') togglePlay();
          else if (k === 'Escape' && measure) { measure = {}; draw(); } else return;
          e.preventDefault();
        });
        if (window.ResizeObserver) new ResizeObserver(() => { if (shown) { const old = view; fit(); if (!old) return; } else drawNow(); }).observe(stage);
        document.addEventListener('fullscreenchange', () => { if (card) { card.classList.toggle('dc-full', document.fullscreenElement === card); setTimeout(() => fit(), 60); } });

        // panel
        presetsEl = h('div', { class: 'dc-presets' });
        centerIn = h('input', { class: 'input', type: 'number', step: 'any', 'aria-label': 'Level (centre)', onChange: () => setWl(+centerIn.value, wl ? wl.width : 400) });
        widthIn = h('input', { class: 'input', type: 'number', step: 'any', min: '1', 'aria-label': 'Window (width)', onChange: () => setWl(wl ? wl.center : 40, +widthIn.value) });
        seriesEl = h('div', { class: 'dc-series' });
        facts = h('table', { class: 'kv' });
        s.panelBody.append(
          h('div', { class: 'panel-section' }, h('span', null, 'Brightness and contrast')), presetsEl,
          h('div', { class: 'dc-wl', style: 'margin-top:8px' }, h('label', null, 'Level'), centerIn, h('label', null, 'Window'), widthIn),
          h('div', { class: 'dc-note' }, 'Drag up and down on the image for brightness and left and right for contrast. Scroll to move through slices; Ctrl and scroll, or pinch, to zoom.'),
          h('div', null, h('div', { class: 'panel-section' }, h('span', null, 'Series')), seriesEl),
          h('div', { class: 'panel-section' }, h('span', null, 'Scan')), facts);
        info = h('div', { class: 'pk-result' });
        s.footer.appendChild(h('div', { class: 'export' }, h('div', { class: 'export-head' }, h('span', null, 'Save')), info,
          h('div', { class: 'dc-row' },
            h('button', { type: 'button', class: 'btn btn-primary btn-sm', onClick: () => savePng(false).catch((e) => PW.toast(e.message, 'error')) }, PW.icon('download', 15), ' Image as PNG'),
            h('button', { type: 'button', class: 'btn btn-soft btn-sm', onClick: () => savePng(true).catch((e) => PW.toast(e.message, 'error')) }, PW.icon('download', 15), ' Screen view as PNG')),
          h('div', { class: 'pk-result muted' }, 'For viewing and learning, not for diagnosis.')));
        setTool(o.tool === 'measure' ? 'wl' : o.tool);
      },
      async onLoad(files) { await addFiles(files); },
      onReset() { gen++; series = []; cur = null; shown = null; cache.clear(); if (play) { clearInterval(play); play = 0; } },
    });
    function sampleFiles() { return D.sampleSeries(24, 256); }
    const baseLoad = sh.load;
    sh.load = async (fs, smp) => {
      if (smp) return baseLoad(sampleFiles(), null);
      return baseLoad(fs, null);
    };
    return {
      load: (f, s) => sh.load(f, s), showSlice, setWl, applyPreset, fit, zoomAt, setTool, setHide, savePng, exportTags, copyTags, mmBetween, paintTags,
      get series() { return series; }, get cur() { return cur; }, get idx() { return idx; }, get wl() { return wl; }, get shown() { return shown; }, get cv() { return cv; },
      get overlay() { return ov; }, get tagSearch() { return tagSearch; }, get tagBody() { return tagBody; }, get tagText() { return tagText; }, get msg() { return msg; },
      set tagView(v) { o.tagView = v; paintTags(); }, get presets() { return presetsEl; },
    };
  }

  function inked(canvas) {
    const c = PW.createCanvas(canvas.width, canvas.height); c.getContext('2d').drawImage(canvas, 0, 0);
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0, sum = 0; for (let i = 0; i < d.length; i += 16) { if (d[i] + d[i + 1] + d[i + 2] > 30) n++; sum += d[i]; }
    return { ink: n / (d.length / 16), mean: sum / (d.length / 16) };
  }

  PW.define('dicom-viewer', {
    mountWait: 1500,
    accept: '.dcm,.dicom,.dic,.ima,application/dicom',
    mount(root) {
      const ready = Promise.all([PW.loadScript('tools/_dicom.js')]).then(() => PW.dicom.ready()).then(() => mountTool(root));
      return { load: async (f, s) => (await ready).load(f, s), ready };
    },
    async selfTest(t) {
      await PW.loadScript('tools/_dicom.js'); await PW.dicom.ready();
      const out = [], root = h('div', { style: 'width:1000px' }); document.body.appendChild(root);
      try {
        const api = await this.mount(root).ready;
        await api.load(null, true);
        await t.sleep(60);
        out.push({ name: 'the 24 sample slices make one series', ok: api.series.length === 1 && api.cur.images.length === 24, info: api.series.length + ' ' + (api.cur && api.cur.images.length) });
        const pos = api.cur.images.map((it) => it.ds.image.position[2]);
        const sgn = Math.sign(pos[0] - pos[1]);
        out.push({ name: 'slices are in order by position', ok: sgn !== 0 && pos.every((z, k) => !k || Math.sign(pos[k - 1] - z) === sgn), info: pos[0] + '..' + pos[23] });
        out.push({ name: 'opens on the stored soft tissue window (40 / 400)', ok: !!api.wl && api.wl.center === 40 && api.wl.width === 400 });
        const a = inked(api.cv);
        out.push({ name: 'the slice is drawn', ok: a.ink > 0.05, info: a.ink.toFixed(3) });
        out.push({ name: 'the lung preset is offered for CT', ok: /Lung/.test(api.presets.textContent) && /Bone/.test(api.presets.textContent) });
        api.applyPreset({ center: -600, width: 1500 }); await t.sleep(50);
        const b = inked(api.cv);
        out.push({ name: 'the lung window changes the picture', ok: Math.abs(a.mean - b.mean) > 2, info: a.mean.toFixed(1) + ' → ' + b.mean.toFixed(1) });
        await api.showSlice(3);
        out.push({ name: 'moving to another slice works', ok: api.idx === 3 && /Image 4 \/ 24/.test(api.overlay.bl.textContent) });
        out.push({ name: 'the corner shows the patient', ok: /Phantom Sample/.test(api.overlay.tl.textContent) });
        const m = api.mmBetween([0, 0], [100, 0]);
        out.push({ name: 'distances use the pixel spacing (100 pixels = 136.7 mm)', ok: m.mm != null && Math.abs(m.mm - 136.72) < 0.05, info: m.mm && m.mm.toFixed(2) });
        // data table and text
        const nRows = api.tagBody.children.length;
        out.push({ name: 'the data table lists the tags', ok: nRows > 40 && /Patient's Name/.test(api.tagBody.textContent), info: String(nRows) });
        api.tagSearch.value = 'modality'; api.paintTags();
        out.push({ name: 'searching the tags narrows the table', ok: api.tagBody.children.length >= 1 && api.tagBody.children.length < 5 && /CT/.test(api.tagBody.textContent), info: String(api.tagBody.children.length) });
        api.tagSearch.value = ''; api.tagView = 'text';
        out.push({ name: 'the text view shows every tag', ok: /\(0010,0010\) PN Patient's Name: Sample\^Phantom/.test(api.tagText.value) && /\(0028,0030\) DS Pixel Spacing/.test(api.tagText.value) });
        api.tagView = 'table';
        const csv = api.exportTags('csv'), js = api.exportTags('json');
        out.push({ name: 'CSV and JSON downloads hold the tags', ok: /Patient's Name/.test(csv.text) && JSON.parse(js.text)['00280010'].Value[0] === 256 });
        api.setHide(true);
        out.push({ name: 'hiding patient details hides the name in the corner, table and text', ok: !/Phantom/.test(api.overlay.tl.textContent) && !/Phantom/.test(api.tagBody.textContent) && !/Sample\^Phantom/.test(api.exportTags('txt').text) });
        api.setHide(false);
        const png = await api.savePng(false);
        out.push({ name: 'the image saves as PNG at full size', ok: !!png && png.blob.size > 1000 && png.width === 256 && png.height === 256 });
        // a file that is not DICOM
        let msg = '';
        try { await PW.dicom.parse(new File([new Uint8Array(300).fill(66)], 'x.dcm')); } catch (e) { msg = e.message; }
        out.push({ name: 'a file that is not DICOM gives a plain message', ok: /does not look like a DICOM/.test(msg) });
      } finally { root.remove(); }
      return out;
    },
  });
})(window.PW);
