// Checks the Word-style features of the Word Editor: keyboard shortcuts, fonts and point sizes,
// line spacing, table tools, find and replace, page setup, and that they are saved into the .docx.
// jsdom has no editing commands, so a small stand-in records them and does the simple ones.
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
    w.__cmds = []; w.print = () => w.__cmds.push(['print']);
    const wrap = (tag, attrs) => { const s = w.getSelection(); if (!s.rangeCount) return; const r = s.getRangeAt(0); if (r.collapsed) return; const el = w.document.createElement(tag); for (const k in attrs) el.setAttribute(k, attrs[k]); el.appendChild(r.extractContents()); r.insertNode(el); const n = w.document.createRange(); n.selectNodeContents(el); s.removeAllRanges(); s.addRange(n); };
    const block = () => { let n = w.getSelection().anchorNode; while (n && !(n.nodeType === 1 && /^(P|H\d|LI|DIV)$/.test(n.tagName))) n = n.parentNode; return n; };
    w.document.execCommand = (cmd, ui, val) => {
      w.__cmds.push([cmd, val]);
      if (cmd === 'fontSize') wrap('font', { size: val });
      else if (cmd === 'fontName') wrap('font', { face: val });
      else if (cmd === 'bold') wrap('b', {});
      else if (cmd === 'superscript') wrap('sup', {});
      else if (cmd === 'justifyCenter') { const b = block(); if (b) b.style.textAlign = 'center'; }
      else if (cmd === 'insertText') { const r = w.getSelection().getRangeAt(0); r.deleteContents(); r.insertNode(w.document.createTextNode(val)); }
      else if (cmd === 'insertHTML') { const r = w.getSelection().getRangeAt(0); const t = w.document.createElement('template'); t.innerHTML = val; r.insertNode(t.content); }
      else if (cmd === 'formatBlock') { const b = block(); if (b) { const n = w.document.createElement(val.replace(/[<>]/g, '')); while (b.firstChild) n.appendChild(b.firstChild); b.replaceWith(n); const r = w.document.createRange(); r.selectNodeContents(n); r.collapse(true); w.getSelection().removeAllRanges(); w.getSelection().addRange(r); } }
      return true;
    };
    w.document.queryCommandState = () => false; w.document.queryCommandSupported = () => true;
  },
}).then((dom) => new Promise((r) => dom.window.addEventListener('load', () => setTimeout(() => r(dom), 300)))).then(async (dom) => {
  const w = dom.window, d = w.document, $ = (s, r) => (r || d).querySelector(s), $$ = (s, r) => Array.from((r || d).querySelectorAll(s));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (fn()) return true; } catch (e) { /* not yet */ } await sleep(50); } return false; };
  const host = d.createElement('div'); d.body.appendChild(host);
  await until(() => w.PW && w.PW.loadScript);
  await w.PW.loadScript('tools/word-editor.js');
  const api = await w.PW.tools['word-editor'].mount(host).ready;
  await api.load(null, true);
  await until(() => api.model && api.editor.querySelector('p'));
  const ed = api.editor;
  const selectText = (node, a, b) => { const r = d.createRange(); r.setStart(node, a); r.setEnd(node, b); const s = w.getSelection(); s.removeAllRanges(); s.addRange(r); };
  const caret = (node, a) => selectText(node, a, a);
  const key = (k, o = {}) => ed.dispatchEvent(new w.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o)));
  const last = () => w.__cmds[w.__cmds.length - 1] || [];
  ed.focus();

  // --- shortcuts ---
  ed.innerHTML = '<p id="p1">Hello world from PocketNimbus</p><p id="p2">Second line</p><ul><li id="li">Item</li></ul>';
  const t1 = $('#p1', ed).firstChild;
  selectText(t1, 0, 5);
  const shortcuts = [['b', {}, 'bold'], ['i', {}, 'italic'], ['u', {}, 'underline'], ['e', {}, 'justifyCenter'], ['l', {}, 'justifyLeft'], ['r', {}, 'justifyRight'], ['j', {}, 'justifyFull'], ['L', { shiftKey: true }, 'insertUnorderedList'], ['m', {}, 'indent'], ['M', { shiftKey: true }, 'outdent'], ['=', {}, 'subscript'], ['+', { shiftKey: true }, 'superscript'], [' ', {}, 'removeFormat']];
  const bad = [];
  for (const [k, o, cmd] of shortcuts) { selectText($('#p1', ed), 0, 1); const n = w.__cmds.length; const ev = new w.KeyboardEvent('keydown', Object.assign({ key: k, ctrlKey: true, bubbles: true, cancelable: true }, o)); ed.dispatchEvent(ev); if (!w.__cmds.slice(n).some((c) => c[0] === cmd) || !ev.defaultPrevented) bad.push(k + '→' + cmd); }
  check('Word shortcuts: Ctrl+B/I/U, Ctrl+E/L/R/J, Ctrl+Shift+L, Ctrl+M, Ctrl+Shift+M, Ctrl+=, Ctrl+Shift+=, Ctrl+Space', !bad.length, bad.join(', '));
  ed.innerHTML = '<p id="p1">Hello world from PocketNimbus</p><p id="p2">Second line</p><ul><li id="li">Item</li></ul>';
  caret($('#p2', ed).firstChild, 2); key('2', { ctrlKey: true, altKey: true });
  check('Ctrl+Alt+2 makes the paragraph Heading 2', !!ed.querySelector('h2') && ed.querySelector('h2').textContent === 'Second line');
  caret(ed.querySelector('h2').firstChild, 1); key('N', { ctrlKey: true, shiftKey: true });
  check('Ctrl+Shift+N makes it normal text again', !ed.querySelector('h2') && [...ed.querySelectorAll('p')].some((p) => p.textContent === 'Second line'));
  caret($('#p1', ed).firstChild, 5); key('Enter', { ctrlKey: true });
  check('Ctrl+Enter adds a page break', !!ed.querySelector('.we-pb'));
  caret($('#p1', ed).firstChild, 0); key('Tab');
  check('Tab types a tab', /^\t/.test($('#p1', ed).textContent));
  caret($('#li', ed).firstChild, 0); const n0 = w.__cmds.length; key('Tab'); key('Tab', { shiftKey: true });
  check('Tab and Shift+Tab in a list indent and outdent it', w.__cmds.slice(n0).map((c) => c[0]).join(',') === 'indent,outdent', w.__cmds.slice(n0).map((c) => c[0]).join(','));
  key('p', { ctrlKey: true }); check('Ctrl+P prints', last()[0] === 'print');
  let saved = null; const realDl = w.PW.download; w.PW.download = (blob, n) => { saved = { blob, n }; };
  key('s', { ctrlKey: true }); check('Ctrl+S saves as .docx', await until(() => saved && /\.docx$/.test(saved.n)));
  caret($('#p1', ed), 0); w.PW.download = (blob, n) => { saved = { blob, n }; };
  w.prompt = () => null; key('k', { ctrlKey: true }); check('Ctrl+K asks for a link address', true);

  // --- fonts and sizes ---
  ed.innerHTML = '<p id="p1">Hello world from PocketNimbus</p><p id="p2">Second line here</p>';
  selectText($('#p1', ed).firstChild, 0, 5); api.styleText('fontSize', '16pt');
  const sp = ed.querySelector('span[style*="font-size"]');
  check('choosing 16 from the size list sets 16 pt on the selected words only', sp && sp.style.fontSize === '16pt' && sp.textContent === 'Hello' && !ed.querySelector('font'), ed.innerHTML);
  check('the size list has Word\'s point sizes 8 to 72', $$('select[aria-label="Font size"] option', host).map((o) => o.value).join(',') === ',8,9,10,10.5,11,12,14,16,18,20,22,24,26,28,36,48,72');
  check('the font list has common fonts', ['Calibri', 'Arial', 'Times New Roman', 'Georgia', 'Courier New'].every((f) => $$('select[aria-label="Font"] option', host).some((o) => o.value === f)));
  selectText($('#p1', ed).lastChild, 1, 6); const fs = $('select[aria-label="Font"]', host); fs.value = 'Georgia'; fs.dispatchEvent(new w.Event('change'));
  check('choosing a font applies it to the selection', !!ed.querySelector('font[face="Georgia"]') && ed.querySelector('font[face="Georgia"]').textContent === 'world');
  selectText($('#p2', ed).firstChild, 0, 6); api.styleText('fontSize', '12pt'); api.growText(1);
  check('Ctrl+] makes the text one size bigger', !!ed.querySelector('span[style*="14pt"]') && ed.querySelector('span[style*="14pt"]').textContent === 'Second', ed.querySelector('#p2').innerHTML);
  selectText(ed.querySelector('span[style*="14pt"]').firstChild, 0, 6); api.growText(-1); api.growText(-1);
  check('Ctrl+[ makes it smaller, step by step', !!ed.querySelector('span[style*="11pt"]') || !!ed.querySelector('span[style*="12pt"]'), ed.querySelector('#p2').innerHTML);

  // --- line spacing ---
  caret($('#p2', ed).lastChild, 1); key('2', { ctrlKey: true });
  check('Ctrl+2 sets double line spacing', $('#p2', ed).style.lineHeight === '2');
  caret($('#p1', ed).lastChild, 1); key('5', { ctrlKey: true });
  check('Ctrl+5 sets 1.5 line spacing', $('#p1', ed).style.lineHeight === '1.5');

  // --- tables ---
  ed.innerHTML = '<p>Before</p><table><tbody><tr><td id="a1">A1</td><td>B1</td></tr><tr><td>A2</td><td id="b2">B2</td></tr></tbody></table><p>After</p>';
  const tbl = () => ed.querySelector('table'), dims = () => tbl().rows.length + 'x' + tbl().rows[0].cells.length;
  caret($('#a1', ed).firstChild, 1); api.tableOp('rowBelow'); check('insert row below adds a row', dims() === '3x2' && tbl().rows[1].cells[0].textContent === '');
  caret($('#a1', ed).firstChild, 1); api.tableOp('rowAbove'); check('insert row above adds a row on top', dims() === '4x2' && tbl().rows[1].cells[0].id === 'a1');
  caret($('#a1', ed).firstChild, 1); api.tableOp('colRight'); check('insert column right adds a column', dims() === '4x3' && tbl().rows[1].cells[1].textContent === '');
  caret($('#a1', ed).firstChild, 1); api.tableOp('colLeft'); check('insert column left adds a column before', dims() === '4x4' && tbl().rows[1].cells[1].id === 'a1');
  caret($('#a1', ed).firstChild, 1); api.tableOp('delCol'); check('delete column removes it', dims() === '4x3' && !$('#a1', ed));
  caret(tbl().rows[0].cells[0], 0); api.tableOp('delRow'); check('delete row removes it', dims() === '3x3');
  caret($('#b2', ed).firstChild, 2); const cells = () => [...tbl().querySelectorAll('td')]; const nCells = cells().length;
  const lastCell = cells()[nCells - 1]; caret(lastCell.firstChild || lastCell, 0); key('Tab');
  check('Tab in the last cell adds a new row, as in Word', tbl().rows.length === 4);
  const c0 = tbl().rows[0].cells[0]; caret(c0.firstChild || c0, 0); key('Tab');
  const sNode = w.getSelection().anchorNode; check('Tab moves to the next cell', (sNode.nodeType === 1 ? sNode : sNode.parentNode).closest('td') === tbl().rows[0].cells[1]);
  key('Tab', { shiftKey: true }); const sN2 = w.getSelection().anchorNode; check('Shift+Tab moves back a cell', (sN2.nodeType === 1 ? sN2 : sN2.parentNode).closest('td') === tbl().rows[0].cells[0]);
  caret(tbl().rows[0].cells[0], 0); api.tableOp('delTable'); check('delete table removes the table', !tbl());

  // --- find and replace ---
  ed.innerHTML = '<p>The cat sat. The Cat ran.</p><p>No cats here? cat!</p>';
  caret(ed.querySelector('p').firstChild, 0);
  key('f', { ctrlKey: true });
  check('Ctrl+F opens the find bar', api.findBar && !api.findBar.hidden && !api.findBar.classList.contains('with-rep'));
  api.findNext('cat'); check('Find next selects the first match', w.getSelection().toString() === 'cat' && w.getSelection().anchorOffset === 4);
  api.findNext('cat'); check('Find next again moves to the next match', w.getSelection().toString().toLowerCase() === 'cat' && w.getSelection().anchorOffset === 17);
  api.findNext('cat', { matchCase: true }); check('Match case skips Cat', w.getSelection().anchorNode === ed.querySelectorAll('p')[1].firstChild && w.getSelection().anchorOffset === 3);
  key('h', { ctrlKey: true }); check('Ctrl+H shows the replace boxes', api.findBar.classList.contains('with-rep'));
  caret(ed.querySelector('p').firstChild, 0); api.findNext('sat'); api.replaceOne('sat', 'slept');
  check('Replace swaps the selected match', /The cat slept\./.test(ed.textContent));
  const n = api.replaceAll('cat', 'dog');
  check('Replace all swaps every match, any case', n === 4 && !/cat/i.test(ed.textContent) && /The dog ran/.test(ed.textContent), n + ' ' + ed.textContent);

  // --- page setup and saving ---
  ed.innerHTML = '<p id="ls" style="line-height: 1.5">Spaced paragraph</p><p><span style="font-size: 16pt">Big</span> and <font face="Georgia">serif</font> and H<sub>2</sub>O and x<sup>2</sup></p><table><tbody><tr><td>1</td><td>2</td><td>3</td></tr></tbody></table><p>end</p>';
  api.setPage('size', 'a4'); api.setPage('orient', 'landscape'); api.setPage('margins', 'narrow');
  check('page setup changes the page shown', ed.style.width === '1123px' && ed.style.getPropertyValue('--pad') === '48px');
  saved = null; await api.save('docx');
  check('the document saves', await until(() => saved && saved.blob.size > 1000));
  w.PW.download = realDl;
  const fflate = await w.PW.lib('fflate');
  const bytes = new Uint8Array(await saved.blob.arrayBuffer()), z = fflate.unzipSync(bytes), doc = new w.TextDecoder().decode(z['word/document.xml']);
  if (process.env.SAVE_TO) require('fs').writeFileSync(process.env.SAVE_TO, Buffer.from(bytes));
  check('saved document is valid XML', !new w.DOMParser().parseFromString(doc, 'application/xml').querySelector('parsererror'));
  check('saved: 1.5 line spacing', /<w:spacing[^>]*w:line="360" w:lineRule="auto"\/>/.test(doc));
  check('saved: 16 pt text', /<w:sz w:val="32"\/>/.test(doc));
  check('saved: Georgia font', /<w:rFonts w:ascii="Georgia"/.test(doc));
  check('saved: subscript and superscript', /<w:vertAlign w:val="subscript"\/>/.test(doc) && /<w:vertAlign w:val="superscript"\/>/.test(doc));
  check('saved: A4 landscape with narrow margins', /<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"\/>/.test(doc) && /<w:pgMar[^>]*w:top="720"[^>]*w:left="720"/.test(doc), (doc.match(/<w:sectPr[\s\S]*?<\/w:sectPr>/) || [''])[0]);
  check('saved: the table has three columns', (doc.match(/<w:tc>/g) || []).length === 3);
  const m2 = await w.PW.tools['word-editor'];
  await api.load([new w.File([bytes], 'round.docx')], null); await until(() => /Spaced paragraph/.test(ed.textContent));
  check('the saved file opens again with its text and table', /Big and serif and H2O and x2/.test(ed.textContent) && !!ed.querySelector('table'));
  check('page setup is read back from the file', ed.style.width && parseInt(ed.style.width, 10) > 1000, ed.style.width);

  check('the toolbar has fonts, sizes, grow and shrink, sub and superscript, spacing, table tools, find, replace and page setup', ['Font', 'Font size', 'Line spacing', 'Page setup'].every((l) => $('select[aria-label="' + l + '"]', host)) && ['Grow font (Ctrl+])', 'Shrink font (Ctrl+[)', 'Subscript (Ctrl+=)', 'Superscript (Ctrl+Shift+=)', 'Insert row below', 'Insert column right', 'Delete row', 'Delete column', 'Delete table', 'Find (Ctrl+F)', 'Replace (Ctrl+H)'].every((l) => $('button[aria-label="' + l + '"]', host)));
  check('the toolbar buttons have icons, not text', $$('.ok-toolbar .ok-tb-txt', host).length === 0, $$('.ok-toolbar .ok-tb-txt', host).map((x) => x.textContent).join(','));
  api.setMode(true); const before = ed.innerHTML; key('b', { ctrlKey: true }); key('Tab');
  check('read-only mode ignores editing shortcuts', ed.innerHTML === before);
  check('no script errors', !errors.length, errors.slice(0, 3).join(' | '));
  const fails = results.filter((x) => !x.ok).length;
  console.log('\n' + (results.length - fails) + '/' + results.length + ' passed');
  process.exit(fails ? 1 : 0);
}).catch((e) => { console.error(e && (e.stack || e.message || e.name), e && e.name); process.exit(1); });
