// Checks the PowerPoint-style features of the PowerPoint Editor: slide shortcuts (Ctrl+M, Ctrl+D,
// Delete, Ctrl+Up/Down, Page Up/Down, F5), selecting, dragging, resizing, nudging, copying and
// deleting objects, whole-box formatting (Ctrl+B/I/U, Ctrl+E/L/R, Ctrl+]/[), stacking order,
// undo and redo, and that all of it is saved into the .pptx. SAVE_TO=/path keeps the saved file.
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const root = path.resolve(__dirname, '..');
const errors = [];
const vc = new VirtualConsole();
vc.on('jsdomError', (e) => { if (!/Not implemented|Could not load img/.test(e.message)) errors.push(e.message); });
vc.on('error', (e) => errors.push(String(e)));
const results = [];
const check = (name, ok, info) => { results.push({ name, ok: !!ok }); console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || info === undefined ? '' : '  (' + info + ')')); };

JSDOM.fromFile(path.join(root, 'index.html'), {
  runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc, url: 'file://' + root + '/index.html',
  beforeParse(w) {
    w.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.document.execCommand = () => true;
  },
}).then((dom) => new Promise((r) => dom.window.addEventListener('load', () => setTimeout(() => r(dom), 300)))).then(async (dom) => {
  const w = dom.window, d = w.document, $$ = (s, r) => Array.from((r || d).querySelectorAll(s));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (fn()) return true; } catch (e) { /* not yet */ } await sleep(50); } return false; };
  const host = d.createElement('div'); d.body.appendChild(host);
  await until(() => w.PW && w.PW.loadScript);
  await w.PW.loadScript('tools/powerpoint-editor.js');
  const tool = w.PW.tools['powerpoint-editor'];
  const api = await tool.mount(host).ready;
  await api.load(null, true);
  await until(() => api.model && api.frames.length);
  const m = api.model, K = w.PW.officeKit;
  const key = (k, o = {}, target) => { const ev = new w.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o)); (target || d.activeElement || d.body).dispatchEvent(ev); return ev; };
  const mouse = (type, el, x, y, o = {}) => (el || d).dispatchEvent(new w.MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y }, o)));
  const titles = () => m.slides.map((s) => (K.findAll(s.doc, 't')[0] || { textContent: '' }).textContent);
  const shapesOf = (i) => { const tree = K.find(m.slides[i].doc, 'spTree'); return Array.from(tree.children).filter((x) => /^(sp|pic|graphicFrame|cxnSp|grpSp)$/.test(x.localName)); };
  const off = (el) => { const o = K.find(el, 'off'), e = K.find(el, 'ext'); return o ? { x: +o.getAttribute('x'), y: +o.getAttribute('y'), w: +e.getAttribute('cx'), h: +e.getAttribute('cy') } : null; };
  const list = host.querySelector('.pe-list');
  list.focus();
  const n0 = m.slides.length, t0 = titles().join('|');
  check('the sample opens with its slides', n0 === 3, n0);

  // --- slides ---
  key('m', { ctrlKey: true });
  const ns = m.slides[1];
  check('Ctrl+M adds a new slide after the selected one', m.slides.length === n0 + 1 && api.cur === 1 && ns.isNew);
  check('a new slide after a title slide uses the Title and Content layout', ns.layout !== m.slides[0].layout && K.xml(m.files, ns.layout).documentElement.getAttribute('type') === 'obj', ns.layout);
  const hints = $$('.pe-blank', api.frames[1]).map((x) => x.dataset.hint);
  check('its empty placeholders say "Click to add title" and "Click to add text"', hints.includes('Click to add title') && hints.includes('Click to add text'), hints.join(','));
  check('the new slide points only at its layout', (K.dec(m.files['ppt/slides/_rels/' + ns.path.replace(/^.*\//, '') + '.rels']).match(/<Relationship /g) || []).length === 1);
  key('z', { ctrlKey: true });
  check('Ctrl+Z takes the new slide away', m.slides.length === n0 && titles().join('|') === t0);
  key('y', { ctrlKey: true });
  check('Ctrl+Y puts it back', m.slides.length === n0 + 1 && m.slides[1] === ns);
  key('z', { ctrlKey: true });
  key('d', { ctrlKey: true });
  check('Ctrl+D with no object selected duplicates the slide', m.slides.length === n0 + 1 && titles()[1] === titles()[0]);
  key('z', { ctrlKey: true });
  api.select(null); list.focus(); api.frames[0].click();
  key('ArrowDown', { ctrlKey: true });
  check('Ctrl+Down moves the slide down', titles()[1] === t0.split('|')[0] && api.cur === 1, titles().join('|'));
  key('ArrowUp', { ctrlKey: true });
  check('Ctrl+Up moves it back up', titles().join('|') === t0);
  key('PageDown'); const a1 = api.cur; key('End'); const a2 = api.cur; key('Home'); const a3 = api.cur; key('PageUp');
  check('Page Down, End, Home and Page Up move between slides', a1 === 1 && a2 === n0 - 1 && a3 === 0 && api.cur === 0, [a1, a2, a3, api.cur].join(','));
  key('End'); key('Delete');
  check('Delete with no object selected removes the slide', m.slides.length === n0 - 1);
  key('z', { ctrlKey: true });
  check('Ctrl+Z brings the deleted slide back in its place', m.slides.length === n0 && titles().join('|') === t0);
  key('Home');

  // --- objects: select, drag, resize, nudge ---
  const si = 1; // slide 2 has the picture
  const frame = () => api.frames[si];
  const img = frame().querySelector('.pe-shape[data-idx] img');
  const picNode = img.closest('.pe-shape'), picIdx = +picNode.dataset.idx;
  mouse('mousedown', img, 100, 100); mouse('mouseup', d, 100, 100);
  check('clicking a picture selects it with eight handles', api.sel && api.sel.i === si && api.sel.idx === picIdx && $$('.pe-hd', frame()).length === 8);
  const tb = host.querySelector('.ok-toolbar');
  const boldBtn = Array.from(tb.querySelectorAll('button')).find((b) => /Bold/.test(b.getAttribute('aria-label') || b.title || ''));
  check('the object buttons are on while something is selected', boldBtn && !boldBtn.disabled);
  const picEl = () => shapesOf(si)[picIdx];
  const S = 960 / m.W; // the editor draws slides 960 px wide
  const b0 = off(picEl());
  let n = frame().querySelector('.pe-shape[data-idx="' + picIdx + '"]');
  mouse('mousedown', n.querySelector('img'), 200, 200); mouse('mousemove', d, 250, 230); mouse('mousemove', d, 300, 240); mouse('mouseup', d, 300, 240);
  const b1 = off(picEl());
  check('dragging an object moves it and saves the new place', Math.abs(b1.x - b0.x - 100 / S) < 2 && Math.abs(b1.y - b0.y - 40 / S) < 2 && b1.w === b0.w, JSON.stringify([b0, b1]));
  n = frame().querySelector('.pe-shape[data-idx="' + picIdx + '"]');
  mouse('mousedown', n.querySelector('.pe-hd-se'), 0, 0); mouse('mousemove', d, 60, 30); mouse('mouseup', d, 60, 30);
  const b2 = off(picEl());
  check('dragging the corner handle resizes it', Math.abs(b2.w - b1.w - 60 / S) < 2 && Math.abs(b2.h - b1.h - 30 / S) < 2 && b2.x === b1.x);
  n = frame().querySelector('.pe-shape[data-idx="' + picIdx + '"]');
  mouse('mousedown', n.querySelector('.pe-hd-nw'), 0, 0); mouse('mousemove', d, -40, -5, { shiftKey: true }); mouse('mouseup', d, -40, -5);
  const b3 = off(picEl());
  check('Shift while dragging a corner keeps the shape', Math.abs(b3.w / b3.h - b2.w / b2.h) < 0.01 && b3.x < b2.x && Math.abs(b3.x + b3.w - (b2.x + b2.w)) < 2, JSON.stringify([b2, b3]));
  key('ArrowRight'); const b4 = off(picEl()); key('ArrowDown', { ctrlKey: true }); const b5 = off(picEl());
  check('the arrow keys nudge it, Ctrl+arrow by a small step', b4.x - b3.x === 76200 && b5.y - b4.y === 12700, [b4.x - b3.x, b5.y - b4.y].join(','));
  key('z', { ctrlKey: true }); key('z', { ctrlKey: true });
  check('Ctrl+Z undoes nudges one at a time', JSON.stringify(off(picEl())) === JSON.stringify(b3));

  // --- copy, paste, cut, duplicate, delete ---
  api.select(si, picIdx);
  const c0 = shapesOf(si).length;
  key('c', { ctrlKey: true }); key('v', { ctrlKey: true });
  const pasted = shapesOf(si)[api.sel.idx];
  const ids = K.findAll(m.slides[si].doc, 'cNvPr').map((x) => x.getAttribute('id'));
  check('Ctrl+C and Ctrl+V paste a copy a little lower and to the right, selected', shapesOf(si).length === c0 + 1 && pasted.localName === 'pic' && off(pasted).x === b3.x + 182880 && off(pasted).y === b3.y + 182880);
  check('every shape on the slide still has its own id', new Set(ids).size === ids.length, ids.join(','));
  key('d', { ctrlKey: true });
  check('Ctrl+D with an object selected duplicates the object, not the slide', shapesOf(si).length === c0 + 2 && m.slides.length === n0);
  key('Delete');
  check('Delete removes the selected object', shapesOf(si).length === c0 + 1 && !api.sel);
  key('z', { ctrlKey: true });
  check('Ctrl+Z brings the object back', shapesOf(si).length === c0 + 2);
  api.select(si, picIdx); key('x', { ctrlKey: true });
  check('Ctrl+X cuts the object', shapesOf(si).length === c0 + 1);
  key('Home'); api.select(null); api.frames[0].click(); list.focus(); key('v', { ctrlKey: true });
  const onFirst = shapesOf(0).find((x) => x.localName === 'pic');
  const rel0 = K.dec(m.files['ppt/slides/_rels/' + m.slides[0].path.replace(/^.*\//, '') + '.rels']);
  const emb = onFirst && K.find(onFirst, 'blip').getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
  check('pasting on another slide brings the picture with it', !!onFirst && JSON.stringify(off(onFirst)) === JSON.stringify(b3) && new RegExp('Id="' + emb + '"[^>]*media/').test(rel0), emb);
  check('the pasted picture is drawn', !!api.frames[0].querySelector('.pe-shape img'));
  key('z', { ctrlKey: true }); key('z', { ctrlKey: true });
  check('undo takes back the paste and the cut', !shapesOf(0).some((x) => x.localName === 'pic') && shapesOf(si).length === c0 + 2);

  // --- stacking order ---
  api.select(si, picIdx);
  key('}', { ctrlKey: true, shiftKey: true, code: 'BracketRight' });
  check('Ctrl+Shift+] brings it to the front', shapesOf(si)[shapesOf(si).length - 1].localName === 'pic' && api.sel.idx === shapesOf(si).length - 1);
  key('{', { ctrlKey: true, shiftKey: true, code: 'BracketLeft' });
  check('Ctrl+Shift+[ sends it to the back', shapesOf(si)[0].localName === 'pic' && api.sel.idx === 0);
  key('z', { ctrlKey: true }); key('z', { ctrlKey: true });
  check('undo puts the stacking order back', shapesOf(si)[0].localName === 'sp' && shapesOf(si)[picIdx].localName === 'pic');

  // --- text boxes ---
  const tIdx = 0; // slide 2's title
  api.select(null);
  let ed = api.frames[1].querySelector('.pe-shape[data-idx="' + tIdx + '"] .pe-edit');
  mouse('mousedown', ed, 10, 10); ed.focus();
  check('clicking text puts the caret in it and marks the box', d.activeElement === ed && api.sel && api.sel.i === 1 && api.sel.idx === tIdx);
  key('Escape');
  check('Esc while typing selects the whole box', d.activeElement === list && api.sel && api.sel.idx === tIdx);
  const title = () => shapesOf(1)[tIdx];
  const rprs = () => K.findAll(title(), 'rPr').concat(K.findAll(title(), 'endParaRPr'));
  key('b', { ctrlKey: true });
  check('Ctrl+B makes the whole box bold', rprs().length && rprs().every((x) => x.getAttribute('b') === '1') && api.frames[1].querySelector('.pe-shape[data-idx="0"] span[style*="font-weight"]'));
  key('b', { ctrlKey: true });
  check('Ctrl+B again takes bold off', rprs().every((x) => x.getAttribute('b') === '0'));
  key('i', { ctrlKey: true }); key('u', { ctrlKey: true });
  check('Ctrl+I and Ctrl+U set italic and underline', rprs().every((x) => x.getAttribute('i') === '1' && x.getAttribute('u') === 'sng'));
  const al = (a) => K.findAll(title(), 'pPr').every((p) => p.getAttribute('algn') === a);
  key('e', { ctrlKey: true }); const ae = al('ctr'); key('r', { ctrlKey: true }); const ar = al('r'); key('l', { ctrlKey: true });
  check('Ctrl+E, Ctrl+R and Ctrl+L center, right-align and left-align', ae && ar && al('l'));
  const sz = () => +rprs()[0].getAttribute('sz');
  key(']', { ctrlKey: true, code: 'BracketRight' }); const s1 = sz(); key(']', { ctrlKey: true, code: 'BracketRight' }); const s2 = sz(); key('[', { ctrlKey: true, code: 'BracketLeft' });
  check('Ctrl+] and Ctrl+[ step through PowerPoint\'s font sizes', s1 > 0 && s2 > s1 && sz() === s1, [s1, s2, sz()].join(','));
  key('>', { ctrlKey: true, shiftKey: true, code: 'Period' });
  check('Ctrl+Shift+> grows the text too', sz() === s2);
  key('Enter');
  ed = api.frames[1].querySelector('.pe-shape[data-idx="0"] .pe-edit');
  check('Enter starts typing in the selected box', d.activeElement === ed);
  key('b', { ctrlKey: true });
  check('Ctrl+B while typing bolds the box and keeps it selected', rprs().every((x) => x.getAttribute('b') === '1') && api.sel && api.sel.idx === 0);
  // typing is saved and can be undone as one step
  ed = api.frames[1].querySelector('.pe-shape[data-idx="0"] .pe-edit'); ed.focus();
  const sp = Array.from(ed.querySelectorAll('span')).filter((x) => !x.classList.contains('pe-bu')).pop();
  sp.textContent += ' now'; ed.dispatchEvent(new w.Event('input', { bubbles: true })); key('Escape');
  check('typed text goes into the slide when you leave the box', /What changed now/.test(K.findAll(title(), 't').map((x) => x.textContent).join('')));
  key('z', { ctrlKey: true });
  check('Ctrl+Z takes the typing back', K.findAll(title(), 't').map((x) => x.textContent).join('') === 'What changed');
  key('y', { ctrlKey: true });
  check('Ctrl+Y puts the typing back', /now$/.test(K.findAll(title(), 't').map((x) => x.textContent).join('')));
  api.select(1, 0); key('Tab'); const tab1 = api.sel.idx; key('Tab', { shiftKey: true });
  check('Tab and Shift+Tab move between objects on the slide', tab1 === 1 && api.sel.idx === 0);
  key('Escape');
  check('Esc clears the selection and the object buttons turn off', !api.sel && boldBtn.disabled && !$$('.pe-hd', host).length);
  mouse('mousedown', api.frames[1].querySelector('.pe-shape[data-idx="1"] .pe-edit'), 5, 5);
  mouse('mousedown', api.frames[1].querySelector('.pe-scale'), 1, 1);
  check('clicking an empty part of the slide clears the selection', !api.sel);
  api.select(1, 0);
  const nb = api.frames[1].querySelector('.pe-shape[data-idx="0"]'), nb0 = nb.getBoundingClientRect ? 0 : 0;
  mouse('mousedown', nb.querySelector('.pe-edit'), 50, 50); mouse('mouseup', d, 50, 50);
  check('a click without dragging on a selected text box goes back to typing', d.activeElement === api.frames[1].querySelector('.pe-shape[data-idx="0"] .pe-edit') && nb0 === 0);
  key('Escape'); key('Escape');
  api.addText();
  check('an added text box is selected and can be undone', api.sel && /New text/.test(K.ser(shapesOf(api.cur)[api.sel.idx])));
  key('z', { ctrlKey: true });
  check('Ctrl+Z removes the added text box', !shapesOf(api.cur).some((x) => /New text/.test(K.ser(x))));

  // --- slide show ---
 key('Home'); key('F5');
  const show = d.querySelector('.pe-show'), counter = () => show.querySelector('.pe-show-bar span').textContent.trim();
  check('F5 starts the slide show from the first slide', show && /^1 \//.test(counter()));
  key('n', {}, d.body); const c2 = counter(); key('b', {}, d.body); const black = !!show.querySelector('.pe-show-cover'); key('b', {}, d.body); key('w', {}, d.body); const white = show.querySelector('.pe-show-cover') && show.querySelector('.pe-show-cover').dataset.c === '#fff'; key('p', {}, d.body); key('p', {}, d.body);
  check('N, P, B (black screen) and W (white screen) work in the slide show', /^2 \//.test(c2) && black && white && !show.querySelector('.pe-show-cover') && /^1 \//.test(counter()), c2 + ' ' + counter());
  key('Escape', {}, d.body);
  check('Esc ends the slide show', !d.querySelector('.pe-show'));
  list.focus(); key('End'); key('F5', { shiftKey: true });
  check('Shift+F5 starts from the selected slide', d.querySelector('.pe-show') && new RegExp('^' + n0 + ' /').test(d.querySelector('.pe-show-bar span').textContent.trim()));
  key('Escape', {}, d.body);

  // --- save ---
  key('Home'); key('m', { ctrlKey: true });
  ed = api.frames[1].querySelector('.pe-shape[data-idx="0"] .pe-edit'); ed.focus();
  ed.querySelector('.pe-p').textContent = 'Added with Ctrl+M'; ed.dispatchEvent(new w.Event('input', { bubbles: true })); ed.blur();
  let saved = null; w.PW.download = (blob, nm) => { saved = { blob, nm }; };
  list.focus(); key('s', { ctrlKey: true });
  await until(() => saved);
  check('Ctrl+S saves a .pptx', saved && /\.pptx$/.test(saved.nm));
  const bytes = new Uint8Array(await saved.blob.arrayBuffer());
  if (process.env.SAVE_TO) require('fs').writeFileSync(process.env.SAVE_TO, Buffer.from(bytes));
  const m2 = await tool.readPptx(bytes);
  const tx = (s) => K.findAll(s.doc, 't').map((x) => x.textContent).join(' ');
  check('the saved file has the new slide with its text', m2.slides.length === n0 + 1 && /Added with Ctrl\+M/.test(tx(m2.slides[1])), m2.slides.map(tx).join(' | '));
  const t2 = K.findAll(m2.slides[2].doc, 'sp')[0];
  check('the saved title keeps bold, italic, underline, size and alignment', K.findAll(t2, 'rPr').every((x) => x.getAttribute('b') === '1' && x.getAttribute('i') === '1' && x.getAttribute('u') === 'sng' && +x.getAttribute('sz') === s2) && K.findAll(t2, 'pPr').every((p) => p.getAttribute('algn') === 'l'));
  const pic2 = K.findAll(m2.slides[2].doc, 'pic');
  check('the saved slide keeps the moved, resized and copied pictures', pic2.length === 3 && pic2.some((p) => JSON.stringify(off(p)) === JSON.stringify(b3)), pic2.map((p) => JSON.stringify(off(p))).join(' '));
  const names = Object.keys(m2.files).filter((x) => /^ppt\/slides\/slide\d+\.xml$/.test(x));
  check('no slides left over from undone changes are in the file', names.length === n0 + 1, names.join(','));
  check('no script errors', !errors.length, errors.slice(0, 3).join(' | '));
  const fails = results.filter((r) => !r.ok).length;
  console.log('\n' + (results.length - fails) + ' / ' + results.length + ' passed');
  process.exit(fails ? 1 : 0);
}).catch((e) => { console.error(e && (e.stack || e.message || e.name), e && e.name); process.exit(1); });
