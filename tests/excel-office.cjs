// Checks the Office-style spreadsheet features of the Excel Editor: selecting ranges, keyboard
// shortcuts, copy and paste, formatting, Merge & Center, table style, the pivot summary, the new
// formulas, and that formatting and merges are saved into the .xlsx file.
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
  beforeParse(w) { w.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }); },
}).then((dom) => new Promise((r) => dom.window.addEventListener('load', () => setTimeout(() => r(dom), 300)))).then(async (dom) => {
  const w = dom.window, d = w.document, $ = (s, r) => (r || d).querySelector(s), $$ = (s, r) => Array.from((r || d).querySelectorAll(s));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (fn()) return true; } catch (e) { /* not yet */ } await sleep(50); } return false; };
  const root2 = d.createElement('div'); d.body.appendChild(root2);
  await until(() => w.PW && w.PW.loadScript);
  await w.PW.loadScript('tools/excel-editor.js');
  const api = await w.PW.tools['excel-editor'].mount(root2).ready;
  await api.load(null, true);
  await until(() => api.model);
  const grid = api.grid, td = (r, c) => $('td[data-r="' + r + '"][data-c="' + c + '"]', root2);
  const key = (k, o = {}) => { const tgt = d.activeElement && d.activeElement.classList.contains('xe-edit') ? d.activeElement : grid; tgt.dispatchEvent(new w.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, o))); };
  const mouse = (type, el, o = {}) => el.dispatchEvent(new w.MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, button: 0, buttons: type === 'mouseup' ? 0 : 1, detail: 1 }, o)));
  const disp = (a) => api.display(a), raw = (a) => { const c = api.sheet[a]; return c ? (c.f ? '=' + c.f : String(c.v)) : ''; };
  const rg = () => { const g = api.range; return [g.r0, g.c0, g.r1, g.c1].join(','); };
  const name = () => $('.xe-name', root2).textContent;
  grid.focus();
  w.prompt = () => null; w.confirm = () => true;

  // --- cell behaviour like Excel ---
  mouse('mousedown', td(2, 0)); mouse('mouseup', td(2, 0)); mouse('click', td(2, 0));
  check('one click selects a cell without editing it', api.sel.r === 2 && api.sel.c === 0 && !$('.xe-edit', root2) && name() === 'A3');
  w.Date.now = ((n) => () => n() + 5000)(w.Date.now.bind(w.Date));
  mouse('dblclick', td(2, 1));
  check('double-click edits the cell in place', !!$('.xe-edit', root2) && $('.xe-edit', root2).value === '1500');
  key('Escape');
  check('Escape cancels the edit and keeps the value', !$('.xe-edit', root2) && disp('B3') === '$1,500.00');
  api.select(9, 0); key('7');
  check('typing on a selected cell starts editing with that key', $('.xe-edit', root2) && $('.xe-edit', root2).value === '7');
  $('.xe-edit', root2).value = '77'; key('ArrowRight');
  check('an arrow key after typing saves the value and moves right', raw('A10') === '77' && api.sel.r === 9 && api.sel.c === 1 && !$('.xe-edit', root2));
  key('F2');
  check('F2 edits the selected cell', !!$('.xe-edit', root2));
  $('.xe-edit', root2).value = 'hello'; key('ArrowLeft');
  check('in F2 editing, arrow keys stay inside the text', !!$('.xe-edit', root2));
  key('Enter');
  check('Enter saves and moves down', raw('B10') === 'hello' && api.sel.r === 10 && api.sel.c === 1);
  key('Enter', { shiftKey: true });
  check('Shift+Enter moves up', api.sel.r === 9);
  key('Tab'); check('Tab moves right', api.sel.c === 2);
  key('Tab', { shiftKey: true }); check('Shift+Tab moves left', api.sel.c === 1);
  key('Backspace');
  check('Backspace clears the cell and starts editing it', $('.xe-edit', root2) && $('.xe-edit', root2).value === '');
  key('Escape');
  key('Delete'); check('Delete clears the cell', raw('B10') === '');
  key('z', { ctrlKey: true }); check('Ctrl+Z brings it back', raw('B10') === 'hello');
  key('y', { ctrlKey: true }); check('Ctrl+Y does it again', raw('B10') === '');
  key('z', { ctrlKey: true });

  // --- selecting ranges ---
  api.select(2, 1); key('ArrowDown', { shiftKey: true }); key('ArrowDown', { shiftKey: true }); key('ArrowRight', { shiftKey: true });
  check('Shift+arrows select a block of cells', rg() === '2,1,4,2' && name() === 'B3:C5' && $$('td.rng', root2).length === 6, rg() + ' ' + name());
  api.select(2, 1, false, false); mouse('click', td(5, 2), { shiftKey: true });
  check('Shift+click selects from the active cell to the clicked cell', rg() === '2,1,5,2');
  mouse('mousedown', td(2, 0)); mouse('mouseover', td(3, 1)); mouse('mouseover', td(5, 2)); mouse('mouseup', td(5, 2)); mouse('click', td(5, 2));
  check('dragging across cells selects them', rg() === '2,0,5,2', rg());
  mouse('click', $('th[data-c="2"]', root2));
  check('clicking a column letter selects the whole column', api.range.c0 === 2 && api.range.c1 === 2 && api.range.r0 === 0 && api.range.r1 === api.model.rows - 1);
  mouse('click', $('th[data-r="3"]', root2));
  check('clicking a row number selects the whole row', api.range.r0 === 3 && api.range.r1 === 3 && api.range.c0 === 0 && api.range.c1 === api.model.cols - 1);
  api.select(0, 0, false, false); key('a', { ctrlKey: true });
  check('Ctrl+A selects all the data', rg() === '0,0,9,2', rg());
  api.select(2, 0, false, false); key('ArrowDown', { ctrlKey: true });
  check('Ctrl+Down jumps to the end of the data', api.sel.r === 6 && api.sel.c === 0, api.sel.r);
  key('ArrowRight', { ctrlKey: true }); check('Ctrl+Right jumps to the last filled cell', api.sel.c === 2);
  key('ArrowUp', { ctrlKey: true, shiftKey: true }); check('Ctrl+Shift+Up selects to the top of the data', rg() === '1,2,6,2', rg());
  key('Home', { ctrlKey: true }); check('Ctrl+Home goes to A1', api.sel.r === 0 && api.sel.c === 0 && !api.range.r1);
  key('End', { ctrlKey: true }); check('Ctrl+End goes to the last used cell', api.sel.r >= 9 && api.sel.c === 2, api.sel.r + ',' + api.sel.c);
  api.select(4, 2); key('Home'); check('Home goes to the start of the row', api.sel.c === 0 && api.sel.r === 4);
  api.selectRange(2, 1, 3, 2); key('Enter'); key('Enter'); key('Enter');
  check('Enter moves inside the selected block and wraps', api.sel.r === 3 && api.sel.c === 2 && rg() === '2,1,3,2', api.sel.r + ',' + api.sel.c + ' ' + rg());

  // --- copy, cut and paste ---
  const cd = () => { const store = {}; return { setData: (t, v) => { store[t] = v; }, getData: (t) => store[t] || '', store }; };
  const clip = (type, data) => { const e = new w.Event(type, { bubbles: true, cancelable: true }); e.clipboardData = data; grid.dispatchEvent(e); return e; };
  api.selectRange(2, 0, 3, 1); let dt = cd(); clip('copy', dt);
  check('Ctrl+C copies the cells as text with tabs and lines', dt.store['text/plain'] === 'Rent\t$1,500.00\nGroceries\t$450.00', JSON.stringify(dt.store['text/plain']));
  check('copied cells get the dashed border', $$('td.clip', root2).length === 4);
  api.select(12, 0, false, false); clip('paste', dt);
  check('Ctrl+V pastes the copied cells', raw('A13') === 'Rent' && raw('B14') === '450' && raw('A14') === 'Groceries');
  api.select(6, 1, false, false); dt = cd(); clip('copy', dt); api.select(6, 3, false, false); clip('paste', dt);
  check('a pasted formula moves its references like Excel', raw('D7') === '=SUM(D3:D6)', raw('D7'));
  api.select(20, 0, false, false); clip('paste', (() => { const x = cd(); x.setData('text/plain', 'a\tb\n1\t2\n'); return x; })());
  check('text from another app pastes into cells', raw('A21') === 'a' && raw('B22') === '2' && rg() === '20,0,21,1', rg());
  api.selectRange(20, 0, 21, 1); dt = cd(); clip('cut', dt); api.select(24, 0, false, false); clip('paste', dt);
  check('cut and paste moves the cells', raw('A25') === 'a' && raw('B26') === '2' && raw('A21') === '' && raw('B22') === '');
  key('z', { ctrlKey: true }); check('one undo puts a cut and paste back', raw('A21') === 'a' && raw('A25') === '');
  api.select(30, 0, false, false); api.setCell(30, 0, '5'); dt = cd(); clip('copy', dt); api.selectRange(31, 0, 33, 1); clip('paste', dt);
  check('one copied cell pastes into every selected cell', raw('A32') === '5' && raw('B34') === '5');

  // --- fill and other shortcuts ---
  api.setCell(40, 0, '=B3*2'); api.selectRange(40, 0, 42, 0); key('d', { ctrlKey: true });
  check('Ctrl+D fills down and moves the references', raw('A42') === '=B4*2' && raw('A43') === '=B5*2', raw('A43'));
  api.selectRange(40, 0, 40, 2); key('r', { ctrlKey: true });
  check('Ctrl+R fills right', raw('B41') === '=C3*2' && raw('C41') === '=D3*2', raw('C41'));
  api.select(44, 0, false, false); key(';', { ctrlKey: true });
  check('Ctrl+; puts in today\'s date', api.sheet.A45 && api.sheet.A45.t === 'n' && api.sheet.A45.v > 46000, JSON.stringify(api.sheet.A45));
  api.select(7, 1, false, false); api.setCell(7, 1, ''); api.select(50, 4); api.setCell(50, 4, '1'); api.setCell(51, 4, '2'); api.select(52, 4);
  key('=', { altKey: true }); check('Alt+= adds a SUM of the numbers above', raw('E53') === '=SUM(E51:E52)' && disp('E53') === '3');
  api.selectRange(50, 4, 51, 4); api.select(51, 4, true, true); const e2 = cd(); api.select(55, 4, false, false);
  w.prompt = (q) => 'Groceries'; api.select(0, 0, false, false); key('f', { ctrlKey: true });
  check('Ctrl+F finds the next matching cell', api.sel.r === 3 && api.sel.c === 0);
  let asks = 0; w.prompt = () => (++asks === 1 ? 'Groceries' : 'Food'); key('h', { ctrlKey: true });
  check('Ctrl+H replaces the text', raw('A4') === 'Food' && raw('A14') === 'Food', raw('A4'));
  key('z', { ctrlKey: true }); check('undo brings replaced text back', raw('A4') === 'Groceries');
  w.prompt = () => null;

  // --- formatting ---
  api.selectRange(2, 0, 3, 0); key('b', { ctrlKey: true });
  check('Ctrl+B makes the selected cells bold', /font-weight:700/.test(td(2, 0).getAttribute('style')) && /font-weight:700/.test(td(3, 0).getAttribute('style')));
  key('b', { ctrlKey: true }); check('Ctrl+B again takes bold off', /font-weight:400/.test(td(2, 0).getAttribute('style')));
  key('i', { ctrlKey: true }); key('u', { ctrlKey: true });
  check('Ctrl+I and Ctrl+U set italic and underline', /italic/.test(td(2, 0).getAttribute('style')) && /underline/.test(td(3, 0).getAttribute('style')));
  key('z', { ctrlKey: true }); check('undo takes the underline back off', !/text-decoration:underline/.test(td(3, 0).getAttribute('style')));
  key('y', { ctrlKey: true });
  api.fmt({ fill: 'FFF2CC', h: 'right' });
  check('fill colour and alignment show on the cells', /background:#FFF2CC/.test(td(2, 0).getAttribute('style')) && /text-align:right/.test(td(3, 0).getAttribute('style')));
  const tb = $$('.ok-toolbar button', root2).map((b) => b.getAttribute('aria-label'));
  check('the toolbar has cut, copy, paste, bold, italic, underline, alignment, merge, table, pivot, AutoSum and find', ['Cut (Ctrl+X)', 'Copy (Ctrl+C)', 'Paste (Ctrl+V)', 'Bold (Ctrl+B)', 'Italic (Ctrl+I)', 'Underline (Ctrl+U)', 'Center', 'Merge & Center', 'Unmerge cells', 'Format as table (Ctrl+T)', 'Summary table (pivot) on a new sheet', 'AutoSum (Alt+=)', 'Find (Ctrl+F)'].every((x) => tb.includes(x)), tb.join('|'));
  check('the toolbar buttons have icons, not text', $$('.ok-toolbar .ok-tb-txt', root2).length === 0, $$('.ok-toolbar .ok-tb-txt', root2).map((x) => x.textContent).join(','));

  // --- merge & center ---
  api.setCell(60, 0, 'Title'); api.setCell(60, 1, 'gone'); api.selectRange(60, 0, 60, 3);
  $$('.ok-toolbar button', root2).find((b) => b.getAttribute('aria-label') === 'Merge & Center').click();
  check('Merge & Center joins the cells and centres the text', td(60, 0).getAttribute('colspan') === '4' && /text-align:center/.test(td(60, 0).getAttribute('style')) && !td(60, 1));
  check('merging keeps only the top-left value, as Excel does', raw('A61') === 'Title' && raw('B61') === '');
  key('z', { ctrlKey: true }); check('undo splits the cells and brings the value back', !td(60, 0).getAttribute('colspan') && raw('B61') === 'gone');
  key('y', { ctrlKey: true }); check('redo merges again', td(60, 0).getAttribute('colspan') === '4' && raw('B61') === '');
  api.select(60, 0, false, false); api.unmerge(); check('Unmerge splits merged cells', !td(60, 0).getAttribute('colspan'));
  api.selectRange(60, 0, 61, 2); api.mergeCenter();
  check('merging a block over two rows uses rowspan', td(60, 0).getAttribute('rowspan') === '2' && td(60, 0).getAttribute('colspan') === '3');

  // --- format as table ---
  api.selectRange(1, 0, 6, 2); key('t', { ctrlKey: true });
  check('Ctrl+T styles the header and bands the rows', /background:#1A73E8/.test(td(1, 0).getAttribute('style')) && /color:#FFFFFF/.test(td(1, 0).getAttribute('style')) && /background:#E8F0FE/.test(td(3, 1).getAttribute('style')), td(1, 0).getAttribute('style'));

  // --- new formulas ---
  const F = [['=SUMIFS(C3:C6,B3:B6,">200")', '2012.4'], ['=COUNTIFS(B3:B6,">100",C3:C6,"<500")', '2'], ['=AVERAGEIFS(C3:C6,A3:A6,"<>Rent")', '292.4666666666667'], ['=MAXIFS(C3:C6,B3:B6,"<1000")', '512.4'], ['=MINIFS(C3:C6,B3:B6,">100")', '120'], ['=MEDIAN(B3:B6)', '325'], ['=SUMPRODUCT(B3:B6,C3:C6)', '2548780'], ['=IFS(C7>3000,"big",C7>2000,"mid",TRUE,"small")', 'mid'], ['=XLOOKUP("Fun",A3:A6,C3:C6)', '245'], ['=XLOOKUP("Nope",A3:A6,C3:C6,"none")', 'none']];
  F.forEach((x, i) => api.setCell(70 + i, 0, x[0]));
  const got = F.map((x, i) => disp('A' + (71 + i)));
  check('new formulas: SUMIFS, COUNTIFS, AVERAGEIFS, MAXIFS, MINIFS, MEDIAN, SUMPRODUCT, IFS, XLOOKUP', got.every((v, i) => v === F[i][1] || (+v && Math.abs(+v - +F[i][1]) < 1e-6)), got.join(' | '));

  // --- save keeps formatting and merges in the original file ---
  let saved = null; const realDl = w.PW.download; w.PW.download = (blob, n) => { saved = { blob, n }; };
  key('s', { ctrlKey: true });
  check('Ctrl+S saves the file', await until(() => saved && /\.xlsx$/.test(saved.n)), saved && saved.n);
  w.PW.download = realDl;
  const fflate = await w.PW.lib('fflate'), X = w.XLSX;
  const bytes = new Uint8Array(await saved.blob.arrayBuffer());
  if (process.env.SAVE_TO) require('fs').writeFileSync(process.env.SAVE_TO, Buffer.from(bytes));
  const z = fflate.unzipSync(bytes);
  const sx = new w.TextDecoder().decode(z['xl/worksheets/sheet1.xml']), st = new w.TextDecoder().decode(z['xl/styles.xml']);
  const p = new w.DOMParser(), sd = p.parseFromString(sx, 'application/xml'), sdoc = p.parseFromString(st, 'application/xml');
  check('the saved sheet and styles are valid XML', !sd.querySelector('parsererror') && !sdoc.querySelector('parsererror'));
  const xfs = Array.from(sdoc.getElementsByTagName('cellXfs')[0].getElementsByTagName('xf')), fonts = Array.from(sdoc.getElementsByTagName('fonts')[0].getElementsByTagName('font')), fills = Array.from(sdoc.getElementsByTagName('fills')[0].getElementsByTagName('fill'));
  check('style counts match the lists', +sdoc.getElementsByTagName('cellXfs')[0].getAttribute('count') === xfs.length && +sdoc.getElementsByTagName('fonts')[0].getAttribute('count') === fonts.length && +sdoc.getElementsByTagName('fills')[0].getAttribute('count') === fills.length);
  const cellS = (a) => { const c = Array.from(sd.getElementsByTagName('c')).find((x) => x.getAttribute('r') === a); return c ? +(c.getAttribute('s') || 0) : null; };
  const xA3 = xfs[cellS('A3')], fA3 = fonts[+xA3.getAttribute('fontId')];
  const xA4 = xfs[cellS('A4')];
  check('saved: A3 is italic, not bold, right aligned, with no fill after the table banding', !!fA3.getElementsByTagName('i').length && !fA3.getElementsByTagName('b').length && xA3.getAttribute('fillId') === '0' && xA3.getElementsByTagName('alignment')[0].getAttribute('horizontal') === 'right');
  check('saved: A4 is underlined with the light blue band fill', fonts[+xA4.getAttribute('fontId')].getElementsByTagName('u').length === 1 && /E8F0FE/.test(new w.XMLSerializer().serializeToString(fills[+xA4.getAttribute('fillId')])));
  const fontOk = fonts.every((f) => { const order = ['b', 'i', 'strike', 'condense', 'extend', 'outline', 'shadow', 'u', 'vertAlign', 'sz', 'color', 'name', 'family', 'charset', 'scheme']; const k = Array.from(f.children).map((x) => order.indexOf(x.localName)); return k.every((v, i) => i === 0 || v >= k[i - 1]); });
  check('saved fonts keep the order Excel requires', fontOk);
  check('saved cell formats keep alignment as their first child', xfs.every((x) => !x.getElementsByTagName('alignment').length || x.firstElementChild.localName === 'alignment'));
  const xB2 = xfs[cellS('A2')];
  check('saved: the table header is white bold text on blue', /1A73E8/.test(new w.XMLSerializer().serializeToString(fills[+xB2.getAttribute('fillId')])) && /FFFFFFFF/.test(new w.XMLSerializer().serializeToString(fonts[+xB2.getAttribute('fontId')])) && fonts[+xB2.getAttribute('fontId')].getElementsByTagName('b').length === 1);
  const merges = Array.from(sd.getElementsByTagName('mergeCell')).map((m) => m.getAttribute('ref'));
  check('saved: merged cells are written', merges.includes('A1:C1') && merges.includes('A61:C62') && sd.getElementsByTagName('mergeCells')[0].getAttribute('count') === String(merges.length), merges.join(','));
  const order = Array.from(sd.documentElement.children).map((x) => x.localName);
  check('saved: merged cells sit right after the sheet data', order.indexOf('mergeCells') === order.indexOf('sheetData') + 1, order.join(','));
  check('saved: newer functions get the _xlfn. prefix Excel needs', /<f>_xlfn\.IFS\(/.test(sx) && /<f>_xlfn\.XLOOKUP\(/.test(sx) && /<f>_xlfn\.MAXIFS\(/.test(sx) && /<f>SUMIFS\(/.test(sx), (sx.match(/<f>[^<]*IFS[^<]*<\/f>/g) || []).join(' '));
  const T = w.PW.tools['excel-editor'];
  check('the prefix is added only to function names, never inside text, and read back without it', T.addXlfn('IFS(A1>1,"IFS(x)",TRUE,FILTER(A:A,B:B))+SUM(A1)') === '_xlfn.IFS(A1>1,"IFS(x)",TRUE,_xlfn._xlws.FILTER(A:A,B:B))+SUM(A1)' && T.stripXlfn('_xlfn.IFS(A1,"_xlfn.x")') === 'IFS(A1,"_xlfn.x")' && T.addXlfn('_xlfn.CONCAT(A1)') === '_xlfn.CONCAT(A1)', T.addXlfn('IFS(A1>1,"IFS(x)",TRUE,FILTER(A:A,B:B))+SUM(A1)'));
  const wb2 = X.read(bytes, { type: 'array', cellFormula: true });
  const s2 = wb2.Sheets.Budget;
  check('saved: values and formulas read back', s2.A13.v === 'Rent' && s2.D7.f === 'SUM(D3:D6)' && s2.A71.f && s2.A61.v === 'Title' && (s2['!merges'] || []).length === 2);

  // a file with _xlfn. formulas works out again in the editor and shows without the prefix
  api.setCell(90, 0, '=_xlfn.IFS(1>2,"a",TRUE,"b")');
  check('formulas written with _xlfn. still work and show plainly', disp('A91') === 'b' && (api.select(90, 0, false, false), $('.xe-fx', root2).value === '=IFS(1>2,"a",TRUE,"b")'), $('.xe-fx', root2).value);
  // --- pivot summary ---
  api.selectRange(1, 0, 5, 2); api.pivot();
  check('the summary box opens with grouping choices', !!$('.xe-pv', root2) && $$('.xe-pv select', root2).length === 3);
  $$('.xe-pv button', root2).find((b) => /Make summary/.test(b.textContent)).click();
  await sleep(50);
  const ps = api.sheet;
  check('a summary sheet is added and shown', api.model.wb.SheetNames.includes('Summary 1') && api.model.wb.SheetNames[api.view] === 'Summary 1', api.model.wb.SheetNames.join(','));
  check('the summary has one row per group and live totals', disp('A1') === 'Item' && /Sum of/.test(disp('B1')) && disp('A6') === 'Grand total' && ps.B2.f && /SUMIF\(Budget!\$A\$3:\$A\$6,A2,Budget!\$B\$3:\$B\$6\)/.test(ps.B2.f), ps.B2 && ps.B2.f);
  const total = ['B2', 'B3', 'B4', 'B5'].map(disp);
  check('summary values add up', total.join(',') === '200,450,1500,160' && disp('B6') === '2310', total.join(',') + ' / ' + disp('B6'));
  api.view = 0; api.setCell(5, 1, '300'); api.view = api.model.wb.SheetNames.indexOf('Summary 1');
  check('the summary updates when the data changes', disp('B2') === '300' && disp('B6') === '2410', disp('B2') + ' / ' + disp('B6'));

  // --- view only blocks changes ---
  api.setMode(true); api.select(0, 0, false, false); const before = raw('A1'); key('x'); key('Delete'); key('b', { ctrlKey: true });
  check('read-only mode ignores typing, Delete and Ctrl+B', raw('A1') === before && !$('.xe-edit', root2));
  api.setMode(false);

  check('no script errors', !errors.length, errors.slice(0, 3).join(' | '));
  const fails = results.filter((x) => !x.ok).length;
  console.log('\n' + (results.length - fails) + '/' + results.length + ' passed');
  process.exit(fails ? 1 : 0);
}).catch((e) => { console.error(e); process.exit(1); });
