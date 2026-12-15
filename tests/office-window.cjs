// Checks the full-screen app window that the Word, Excel and PowerPoint editors open in.
// Runs the real site in jsdom with a stand-in for the browser's full screen API.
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
    w.__fs = { req: 0, exit: 0 }; w.__fsOn = true; w.__reject = false; w.__phone = false; w.__online = true;
    let el = null;
    Object.defineProperty(w.document, 'fullscreenEnabled', { get: () => w.__fsOn });
    Object.defineProperty(w.document, 'fullscreenElement', { get: () => el });
    Object.defineProperty(w.navigator, 'onLine', { get: () => w.__online });
    w.HTMLElement.prototype.requestFullscreen = function () {
      w.__fs.req++;
      if (!w.__fsOn || w.__reject) return Promise.reject(new Error('denied'));
      el = this; w.document.dispatchEvent(new w.Event('fullscreenchange')); return Promise.resolve();
    };
    w.document.exitFullscreen = function () { w.__fs.exit++; el = null; w.document.dispatchEvent(new w.Event('fullscreenchange')); return Promise.resolve(); };
    w.matchMedia = (q) => ({ matches: /max-width: ?700px/.test(q) ? !!w.__phone : false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  },
}).then((dom) => new Promise((r) => dom.window.addEventListener('load', () => setTimeout(() => r(dom), 300)))).then(async (dom) => {
  const w = dom.window, d = w.document, $ = (s, r) => (r || d).querySelector(s), $$ = (s, r) => Array.from((r || d).querySelectorAll(s));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (fn()) return true; } catch (e) { /* not yet */ } await sleep(50); } return false; };
  const go = (hash) => { w.location.hash = hash; };
  const click = (el) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
  const desks = () => $$('.ow-desk');
  const label = (el) => el && el.getAttribute('aria-label');

  // 1. opening the Word Editor from its card goes full screen in the same tap and shows the window
  await until(() => $('a[href="#/t/word-editor"]'));
  const link = $('a[href="#/t/word-editor"]');
  link.addEventListener('click', (e) => e.preventDefault(), { once: true });
  click(link);
  check('tapping the Word Editor card asks for full screen in that tap', w.__fs.req === 1 && d.fullscreenElement === d.documentElement, w.__fs.req);
  go('#/t/word-editor');
  check('the Word Editor opens in the app window', await until(() => $('.ow-desk .ow-body .tool-root .dropzone')));
  const desk = $('.ow-desk'), win = $('.ow-win');
  check('only one window is open', desks().length === 1);
  check('the page behind stops scrolling while the window is open', d.documentElement.classList.contains('ow-open'));
  check('the window starts maximized', win.classList.contains('is-max') && desk.classList.contains('win-max'));
  check('the title bar names the app and shows Start before a file is open', $('.ow-app').textContent === 'Word Editor' && $('.ow-doc').textContent === 'Start');
  check('the title bar has minimize, maximize and close', !!$('.ow-ctls .ow-min') && !!$('.ow-ctls .ow-max') && !!$('.ow-ctls .ow-close'));
  check('the taskbar lists the three editors with Word marked open', $$('.ow-task').length === 3 && $('.ow-task.on').dataset.app === 'word-editor');
  check('the taskbar button says Exit full screen while full screen', label($('.ow-fs')) === 'Exit full screen' && !$('.ow-fs').hidden);
  check('no full screen tip shows while already full screen', $('.ow-hint').hidden);
  check('the clock shows a time', /\d/.test($('.ow-clock').textContent));
  check('the status shows Online when connected', /Online|Ready offline/.test($('.ow-net').textContent));

  // 2. a sample file opens inside the window and its name goes in the title bar
  click($('.ow-body .dropzone .btn-ghost'));
  check('a document opens inside the window', await until(() => $('.ow-body .we-page')));
  await sleep(1100);
  check('the title bar shows the file name', /\.docx$/.test($('.ow-doc').textContent), $('.ow-doc').textContent);
  check('the browser tab title shows the file and app', /\.docx · Word Editor/.test(d.title), d.title);
  check('the editor toolbar sticks to the top of the window', w.getComputedStyle($('.ow-body .ok-toolbar')).top === '0px', w.getComputedStyle($('.ow-body .ok-toolbar')).top);

  let saved = null; const realDl = w.PW.download; w.PW.download = (blob, name) => { saved = { blob, name }; };
  click($$('.ow-body .ok-saves .btn-primary')[0]);
  check('saving from inside the window downloads a .docx', await until(() => saved && /\.docx$/.test(saved.name) && saved.blob.size > 1000), saved && saved.name);
  w.PW.download = realDl;
  // 3. minimize and restore
  click($('.ow-min'));
  check('minimize hides the window and shows the desktop icons', win.classList.contains('is-min') && desk.classList.contains('show-desk') && $$('.ow-icon').length === 4);
  check('the taskbar shows Word as minimized', $('.ow-task.on').classList.contains('min'));
  click($('.ow-task.on'));
  check('tapping Word on the taskbar brings the window back', !win.classList.contains('is-min') && win.classList.contains('is-max'));
  click($('.ow-task.on'));
  check('tapping it again minimizes it', win.classList.contains('is-min'));
  click($('.ow-icon[data-app="word-editor"]'));
  check('the desktop icon brings it back too', !win.classList.contains('is-min'));

  // 4. maximize and restore down
  click($('.ow-max'));
  check('restore down makes a smaller window', !win.classList.contains('is-max') && label($('.ow-max')) === 'Maximize' && !desk.classList.contains('win-max'));
  win.style.left = '30px';
  $('.ow-title').dispatchEvent(new w.MouseEvent('dblclick', { bubbles: true }));
  check('double-clicking the title bar maximizes it', win.classList.contains('is-max') && label($('.ow-max')) === 'Restore down');
  click($('.ow-max')); click($('.ow-min')); click($('.ow-task.on'));
  check('a smaller window comes back smaller after minimize', !win.classList.contains('is-max') && !win.classList.contains('is-min'));
  click($('.ow-max'));

  // 5. the PocketNimbus menu
  click($('.ow-start'));
  check('the menu button opens the menu', !$('.ow-menu').hidden && $('.ow-start').getAttribute('aria-expanded') === 'true');
  d.body.dispatchEvent(new w.MouseEvent('pointerdown', { bubbles: true }));
  check('tapping elsewhere closes the menu', $('.ow-menu').hidden);
  click($('.ow-start'));
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  check('Escape closes the menu', $('.ow-menu').hidden);
  check('the menu lists the editors, full screen and Back to all tools', $$('.ow-menu button').map((b) => b.textContent).join('|') === 'Word Editor|Excel Editor|PowerPoint Editor|Exit full screen|Back to all tools', $$('.ow-menu button').map((b) => b.textContent).join('|'));

  // 6. leaving and coming back to full screen with the button
  click($('.ow-fs'));
  await sleep(30);
  check('the taskbar button leaves full screen', !d.fullscreenElement && label($('.ow-fs')) === 'Full screen' && !$('.ow-hint').hidden);
  check('the window stays open after leaving full screen', desks().length === 1 && desk.classList.contains('is-fs') === false);
  click($('.ow-hint .btn'));
  await sleep(30);
  check('the tip button goes back to full screen', !!d.fullscreenElement && $('.ow-hint').hidden && desk.classList.contains('is-fs'));
  // pressing Esc in a real browser leaves full screen without the button
  d.exitFullscreen(); await sleep(30);
  check('leaving full screen with the keyboard keeps the window and offers the tip', desks().length === 1 && !$('.ow-hint').hidden);
  click($('.ow-hint .ow-ctl'));
  check('the tip can be hidden', $('.ow-hint').hidden);
  await sleep(1100);
  check('a hidden tip stays hidden', $('.ow-hint').hidden);
  click($('.ow-fs')); await sleep(30);

  // 7. offline status
  w.__online = false; w.dispatchEvent(new w.Event('offline'));
  check('the taskbar says Offline with no connection', /Offline/.test($('.ow-net').textContent));
  w.__online = true; w.dispatchEvent(new w.Event('online'));
  check('and goes back when the connection returns', !/^Offline/.test($('.ow-net').textContent));

  // 8. closing with unsaved changes asks first
  const page = $('.ow-body .we-page');
  page.appendChild(d.createTextNode(' edited')); page.dispatchEvent(new w.Event('input', { bubbles: true }));
  await sleep(1100);
  check('unsaved changes show a dot after the name', $('.ow-doc').classList.contains('dirty'));
  click($('.ow-close'));
  await sleep(20);
  check('close asks before losing unsaved changes', !!$('.ow-dlg') && /unsaved changes/.test($('.ow-dlg').textContent));
  click($('.ow-dlg .btn:not(.btn-primary)'));
  await sleep(20);
  check('Keep editing keeps the window and the edit', !$('.ow-dlg') && desks().length === 1 && /edited/.test($('.ow-body .we-page').textContent));
  click($('.ow-task[data-app="excel-editor"]'));
  await sleep(20);
  check('switching apps with unsaved changes asks too', !!$('.ow-dlg'));
  click($('.ow-dlg .btn:not(.btn-primary)'));
  const exitsBefore = w.__fs.exit;
  click($('.ow-close')); await sleep(20);
  click($('.ow-dlg .btn-primary')); await sleep(50);
  check('Leave closes the window and returns to the site', desks().length === 0 && w.location.hash === '#/' && !d.documentElement.classList.contains('ow-open'));
  check('closing leaves full screen', w.__fs.exit === exitsBefore + 1 && !d.fullscreenElement);
  check('the home page shows again', await until(() => $('.tool-card')));

  // 9. switching between editors from the taskbar stays full screen
  w.__fs.req = 0;
  go('#/t/word-editor');
  await until(() => $('.ow-desk .dropzone'));
  check('opening without a tap still tries full screen', w.__fs.req >= 1 && !!d.fullscreenElement);
  const ex0 = w.__fs.exit;
  click($('.ow-task[data-app="excel-editor"]'));
  await sleep(20);
  check('switching to Excel with no changes needs no question', !$('.ow-dlg') && w.location.hash === '#/t/excel-editor');
  check('Excel opens in a new window', await until(() => $('.ow-desk .dropzone') && $('.ow-app').textContent === 'Excel Editor'));
  check('still one window and still full screen', desks().length === 1 && w.__fs.exit === ex0 && !!d.fullscreenElement);
  click($('.ow-body .dropzone .btn-ghost'));
  check('a spreadsheet opens in the window', await until(() => $('.ow-body .xe-grid')));
  await sleep(1100);
  check('the title bar shows the spreadsheet name', /\.xlsx$/.test($('.ow-doc').textContent), $('.ow-doc').textContent);
  click($('.ow-start'));
  click($$('.ow-menu button').find((b) => b.textContent === 'PowerPoint Editor'));
  check('the menu opens PowerPoint', await until(() => $('.ow-desk .dropzone') && $('.ow-app').textContent === 'PowerPoint Editor') && desks().length === 1);
  click($('.ow-body .dropzone .btn-ghost'));
  check('a presentation opens in the window', await until(() => $('.ow-body .pe-slide, .ow-body .pe-stage, .ow-body [data-slide]')));

  // 10. the back button leaves the window and full screen
  const ex1 = w.__fs.exit;
  go('#/about');
  await sleep(60);
  check('going back to another page closes the window and full screen', desks().length === 0 && w.__fs.exit === ex1 + 1 && !d.documentElement.classList.contains('ow-open'));

  // 11. viewers stay normal pages
  go('#/t/word-viewer');
  await until(() => $('.tool-root .dropzone'));
  await sleep(200);
  check('the Word Viewer opens as a normal page, not a window', desks().length === 0 && !!$('main .tool-root .dropzone'));

  // 12. a browser that refuses full screen gets the tip and a working window
  w.__reject = true;
  go('#/t/word-editor');
  await until(() => $('.ow-desk .dropzone'));
  await sleep(50);
  check('when full screen is refused the window still opens with the tip', desks().length === 1 && !d.fullscreenElement && !$('.ow-hint').hidden);
  click($('.ow-hint .btn')); await sleep(50);
  check('a refused tap shows a message and keeps the tip', !d.fullscreenElement && !$('.ow-hint').hidden && /full screen/i.test(($('.toast:last-child') || {}).textContent || ''));
  w.__reject = false;
  click($('.ow-close')); await sleep(50);

  // 13. iPhone Safari: no page full screen, so the window fills the page
  w.__fsOn = false; w.__phone = true; w.__fs.req = 0;
  go('#/t/powerpoint-editor');
  await until(() => $('.ow-desk .dropzone'));
  await sleep(50);
  check('on iPhone the window opens without asking for full screen', desks().length === 1 && w.__fs.req === 0);
  check('on iPhone the full screen button, menu item and tip are hidden', $('.ow-fs').hidden && $('.ow-menu-fs').hidden && $('.ow-hint').hidden);
  click($('.ow-max'));
  check('on a phone the window stays maximized', $('.ow-win').classList.contains('is-max'));
  click($('.ow-min'));
  check('on a phone minimize still works', $('.ow-win').classList.contains('is-min'));
  click($('.ow-icon[data-app="home"]')); await sleep(50);
  check('the All tools icon closes the window', desks().length === 0 && w.location.hash === '#/');

  check('no script errors', errors.length === 0, errors.join(' | ').slice(0, 300));
  const bad = results.filter((r) => !r.ok).length;
  console.log(results.length - bad + '/' + results.length + ' window checks passed');
  process.exit(bad ? 1 : 0);
}).catch((e) => { console.error(e); process.exit(1); });
