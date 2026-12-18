/*!
 * Pixelwell app shell: routing, home page, tool pages, quick search.
 */
(function (PW) {
  'use strict';
  const h = PW.h;
  const app = (PW.app = {});
  const main = () => document.getElementById('main');

  /* ------------------------------------------------------------------ *
   * Favourites + recents
   * ------------------------------------------------------------------ */
  const pins = () => PW.store.get('pins', []);
  const recents = () => PW.store.get('recent', []);
  const togglePin = (id) => { const p = pins(); const i = p.indexOf(id); if (i >= 0) p.splice(i, 1); else p.unshift(id); PW.store.set('pins', p); return i < 0; };
  const pushRecent = (id) => { const r = recents().filter((x) => x !== id); r.unshift(id); PW.store.set('recent', r.slice(0, 6)); };

  /* ------------------------------------------------------------------ *
   * Search
   * ------------------------------------------------------------------ */
  function score(t, q) {
    if (!q) return 1;
    const name = t.name.toLowerCase(), hay = (t.name + ' ' + t.blurb + ' ' + t.keywords + ' ' + PW.category(t.cat).name).toLowerCase();
    let s = 0;
    for (const w of q.toLowerCase().split(/\s+/).filter(Boolean)) {
      if (name.startsWith(w)) s += 6; else if (name.includes(w)) s += 4;
      else if (hay.includes(w)) s += 1.5; else return 0;
    }
    if (name.replace(/[^a-z0-9]+/g, ' ').includes(q.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim())) s += 3; // whole phrase in the name, in order
    return s;
  }
  app.search = (q) => PW.REGISTRY.map((t) => [t, score(t, q)]).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).map(([t]) => t);

  /* ------------------------------------------------------------------ *
   * Cards
   * ------------------------------------------------------------------ */
  // A category can also list tools that live in another group (its extra list), so each tool keeps one page.
  const inCat = (t, c) => !!c && (t.cat === c.id || (c.extra || []).includes(t.id));
  app.inCat = inCat;
  // what a tool's upload box takes, before the tool itself has loaded (refined from the box once it has)
  const guessKind = (t) => t.cat === 'pdf' || /^pdf-/.test(t.id) ? 'PDF'
    : t.cat === 'tiff' ? (t.id === 'images-to-tiff' ? 'image' : 'TIFF')
    : /excel|xlsx|spreadsheet/.test(t.id) ? 'Excel file' : /word-|docx/.test(t.id) ? 'Word file' : /powerpoint|pptx/.test(t.id) ? 'PowerPoint file'
    : t.cat === 'media' ? (/video|gif|frames|thumbnail|mute/.test(t.id) ? 'video' : /audio|sound|silence|mono|recorder/.test(t.id) ? 'audio file' : 'file')
    : t.cat === 'files' ? 'file' : 'image';

  function card(t, i) {
    const cat = PW.category(t.cat);
    const a = h('a', { class: 'tool-card tint-' + cat.tint, href: '#/t/' + t.id, draggable: 'false', style: { '--i': i || 0 } },
      h('span', { class: 'tc-icon' }, PW.icon(t.icon, 22)),
      h('span', { class: 'tc-body' },
        h('span', { class: 'tc-name' }, t.name),
        h('span', { class: 'tc-blurb' }, t.blurb)),
      h('span', { class: 'tc-go' }, PW.icon('arrow-up-right', 16)));
    if (pins().includes(t.id)) a.classList.add('pinned');
    return a;
  }

  function reveal(scope) {
    const els = PW.$$('.reveal', scope);
    if (PW.reducedMotion() || typeof IntersectionObserver === 'undefined') { els.forEach((e) => e.classList.add('in')); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -40px 0px' });
    els.forEach((e) => io.observe(e));
  }

  /* ------------------------------------------------------------------ *
   * Home
   * ------------------------------------------------------------------ */
  let homeState = { q: '', cat: 'all' };

  function renderHome() {
    document.title = 'PocketNimbus · Free image, PDF and Office tools that never upload your files';
    const m = PW.clear(main());
    const input = h('input', { type: 'search', class: 'search-input', placeholder: 'Search ' + PW.REGISTRY.length + ' tools: resize, remove background, favicon…', 'aria-label': 'Search tools', value: homeState.q, autocomplete: 'off' });
    const count = h('span', { class: 'search-count mono' });
    const results = h('div', { class: 'home-results' });
    const chips = h('nav', { class: 'cat-chips', 'aria-label': 'Categories' });

    const title = h('h1', { class: 'hero-title' }, 'Every file chore, ', h('em', null, 'handled'), ' in your browser.');
    const statNum = (n) => { const b = h('b', null, '0'); b.dataset.n = n; return b; };
    // a count card that opens the list of the tools it counts
    const statCard = (g, n, label, d) => {
      const b = h('button', { type: 'button', class: 'nb-stat nb-in', style: { '--d': d + 'ms' }, 'aria-label': 'Show the ' + n + ' ' + (g ? 'tools ' + label : 'tools') },
        statNum(n), h('span', null, label));
      b.addEventListener('click', () => showGroup(g ? 'g:' + g.id : 'all'));
      return b;
    };
    const showGroup = (id) => {
      homeState.cat = id; homeState.q = ''; input.value = '';
      PW.$$('.cat-chip', chips).forEach((x) => x.classList.toggle('on', x.dataset.cat === id));
      draw(true);
      const to = PW.$('.group-head', results) || PW.$('.cat-bar', m);
      if (to && to.scrollIntoView) to.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    const popular = ['image-compress', 'remove-background', 'image-resize', 'pdf-merge', 'pdf-compress', 'pdf-to-jpg']
      .map(PW.toolMeta).filter(Boolean);
    const tiles = h('div', { class: 'nb-tiles' }, PW.CATEGORIES.map((c, i) => {
      const n = PW.REGISTRY.filter((t) => inCat(t, c)).length;
      const b = h('button', { type: 'button', class: 'nb-tile nb-in tint-' + c.tint, style: { '--d': (i * 45) + 'ms' } },
        h('span', { class: 'ti' }, PW.icon(c.icon, 20)), h('b', null, c.name), h('small', null, n + (n === 1 ? ' tool' : ' tools')));
      b.addEventListener('click', () => showGroup(c.id));
      return b;
    }));
    const smart = PW.smartDrop ? PW.smartDrop.card() : null;
    PW.handoff = null;
    const hero = h('section', { class: 'hero nb-hero' },
      h('div', { class: 'hero-copy' },
        h('p', { class: 'eyebrow' }, h('span', { class: 'dot' }), PW.REGISTRY.length + ' tools · works offline · nothing uploaded'),
        PW.fx ? PW.fx.words(title) : title,
        h('p', { class: 'hero-sub' }, 'Compress, convert, retouch and cut out images. Merge, split, sign and convert PDFs. Trim and convert sound and video. It all runs on this device, so your files never leave it and there is nothing to sign up for.'),
        h('label', { class: 'search' }, PW.icon('search', 20), input, h('kbd', null, '/'), count),
        smart ? smart.el : null,
        popular.length ? h('div', { class: 'nb-pop' }, h('span', null, 'Popular:'), popular.map((t) => h('a', { href: '#/t/' + t.id }, t.name))) : null,
        h('div', { class: 'nb-stats' },
          statCard(null, PW.REGISTRY.length, 'free tools', 0),
          PW.GROUPS.map((g, i) => statCard(g, PW.groupTools(g).length, g.label, (i + 1) * 80)),
          h('div', { class: 'nb-stat nb-in', style: { '--d': ((PW.GROUPS.length + 1) * 80) + 'ms' } }, h('b', null, '0'), h('span', null, 'files uploaded')))),
      tiles);

    const cats = [{ id: 'all', short: 'All tools', icon: 'layout-grid' }].concat(PW.CATEGORIES);
    cats.forEach((c) => {
      const n = c.id === 'all' ? PW.REGISTRY.length : PW.REGISTRY.filter((t) => inCat(t, c)).length;
      const b = h('button', { type: 'button', class: 'cat-chip' + (homeState.cat === c.id ? ' on' : ''), dataset: { cat: c.id } },
        PW.icon(c.icon, 16), h('span', null, c.short), h('span', { class: 'n mono' }, n));
      b.addEventListener('click', () => { homeState.cat = c.id; PW.$$('.cat-chip', chips).forEach((x) => x.classList.toggle('on', x.dataset.cat === c.id)); draw(true); });
      chips.appendChild(b);
    });

    function section(title, sub, list, icon, tint) {
      return h('section', { class: 'cat-section reveal' },
        h('header', { class: 'cat-head' },
          h('span', { class: 'cat-badge tint-' + (tint || 'pine') }, PW.icon(icon || 'layout-grid', 18)),
          h('div', null, h('h2', null, title), sub ? h('p', null, sub) : null),
          h('span', { class: 'cat-count mono' }, list.length + (list.length === 1 ? ' tool' : ' tools'))),
        h('div', { class: 'card-grid' }, list.map((t, i) => card(t, i))));
    }

    // A category with parts (Developer tools has Markdown): its own tools first, then a section for each part
    function catSections(c, list, title, sub) {
      const parts = (c && c.subs) || [];
      if (!parts.length) return [section(title || c.name, sub === undefined ? c.blurb : sub, list, c.icon, c.tint)];
      const inPart = new Set(parts.flatMap((p) => p.ids));
      const own = list.filter((t) => !inPart.has(t.id));
      const out = own.length ? [section(title || c.name, sub === undefined ? c.blurb : sub, own, c.icon, c.tint)] : [];
      parts.forEach((p) => {
        const l = p.ids.map((id) => list.find((t) => t.id === id)).filter(Boolean);
        if (l.length) out.push(section(c.short + ': ' + p.name, p.blurb, l, p.icon || c.icon, p.tint || c.tint));
      });
      return out;
    }

    function draw(animate) {
      PW.clear(results);
      const q = homeState.q.trim();
      let list = app.search(q);
      const grp = /^g:/.test(homeState.cat) ? PW.group(homeState.cat.slice(2)) : null;
      if (/^g:/.test(homeState.cat) && !grp) homeState.cat = 'all';
      if (grp) list = list.filter((t) => grp.cats.includes(t.cat));
      else if (homeState.cat !== 'all') { const c = PW.category(homeState.cat); list = list.filter((t) => inCat(t, c)); }
      count.textContent = q ? list.length + ' found' : '';
      // while searching, the matches come straight after the search box (the drop box, counts and tiles step aside)
      hero.classList.toggle('is-searching', !!q);
      results.classList.toggle('is-q', !!q);
      if (!list.length) {
        results.appendChild(h('div', { class: 'empty' }, PW.icon('search-x', 28), h('p', null, 'No tool matches “' + q + '”.'),
          h('button', { class: 'btn btn-soft', type: 'button', onClick: () => { homeState.q = ''; input.value = ''; homeState.cat = 'all'; renderHome(); } }, 'Show all tools')));
      } else if (grp && !q) {
        // one of the big groups: a heading with its count and a way back, then each of its categories
        results.appendChild(h('div', { class: 'group-head' },
          h('h2', null, grp.name, ' ', h('span', { class: 'cat-count mono' }, list.length + ' tools')),
          h('button', { type: 'button', class: 'btn btn-soft', onClick: () => showGroup('all') }, 'Show all tools')));
        grp.cats.map(PW.category).filter(Boolean).forEach((c) => {
          const sub = list.filter((t) => t.cat === c.id);
          if (sub.length) catSections(c, sub).forEach((x) => results.appendChild(x));
        });
      } else if (q || homeState.cat !== 'all') {
        const c = PW.category(homeState.cat);
        if (q || !c) results.appendChild(section(q ? 'Results' : c.name, q ? null : c.blurb, list, c ? c.icon : 'search', c ? c.tint : 'pine'));
        else catSections(c, list).forEach((x) => results.appendChild(x));
      } else {
        const p = pins().map(PW.toolMeta).filter(Boolean);
        const r = recents().map(PW.toolMeta).filter(Boolean).filter((t) => !pins().includes(t.id)).slice(0, 4);
        if (p.length) results.appendChild(section('Pinned', 'Your favourites, one click away.', p, 'star', 'ochre'));
        if (r.length) results.appendChild(section('Recently used', null, r, 'history', 'sky'));
        PW.CATEGORIES.forEach((c) => catSections(c, list.filter((t) => inCat(t, c))).forEach((x) => results.appendChild(x)));
      }
      if (animate) results.classList.remove('fade'), void results.offsetWidth, results.classList.add('fade');
      reveal(results);
    }
    input.addEventListener('input', PW.debounce(() => { homeState.q = input.value; draw(false); }, 80));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { const first = PW.$('.tool-card', results); if (first) location.hash = first.getAttribute('href'); }
      if (e.key === 'Escape') { input.value = ''; homeState.q = ''; draw(false); }
    });

    const promise = h('section', { class: 'promise reveal' },
      [['shield-check', 'Private by design', 'Images are processed with your own device’s CPU. There is no server to send them to.'],
        ['wifi-off', 'Works offline', 'Once the page has loaded, every tool keeps working without a connection.'],
        ['infinity', 'No limits, no marks', 'No accounts, no watermarks, no daily caps. Batch as many files as you like.']]
        .map(([ic, t, d]) => h('div', { class: 'promise-item' }, h('span', { class: 'promise-icon' }, PW.icon(ic, 22)), h('h3', null, t), h('p', null, d))));

    m.appendChild(hero);
    m.appendChild(h('div', { class: 'cat-bar' }, chips));
    m.appendChild(results);
    m.appendChild(promise);
    draw(false);
    reveal(m);
    if (PW.fx) {
      PW.fx.observe(m);
      PW.$$('[data-n]', hero).forEach((b) => PW.fx.count(b, +b.dataset.n));
    } else PW.$$('[data-n]', hero).forEach((b) => { b.textContent = b.dataset.n; });
    app.focusSearch = () => input.focus();
  }

  /* ------------------------------------------------------------------ *
   * Tool page
   * ------------------------------------------------------------------ */
  async function renderTool(id) {
    const meta = PW.toolMeta(id);
    if (!meta) return renderNotFound();
    const cat = PW.category(meta.cat);
    document.title = meta.name + ' · PocketNimbus';
    pushRecent(id);
    const m = PW.clear(main());
    const pinBtn = h('button', { type: 'button', class: 'icon-btn pin' + (pins().includes(id) ? ' on' : ''), title: 'Pin to home page', 'aria-pressed': pins().includes(id) },
      PW.icon('star', 18));
    pinBtn.addEventListener('click', () => { const on = togglePin(id); pinBtn.classList.toggle('on', on); pinBtn.setAttribute('aria-pressed', on); PW.toast(on ? 'Pinned to your home page' : 'Unpinned'); });
    const toolRoot = h('div', { class: 'tool-root' }, h('div', { class: 'tool-loading' }, h('span', { class: 'spinner' }), 'Loading tool…'));
    const related = PW.REGISTRY.filter((t) => t.cat === meta.cat && t.id !== id).slice(0, 4);

    m.appendChild(h('section', { class: 'tool-page tint-' + cat.tint },
      h('header', { class: 'tool-head' },
        h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' },
          h('a', { href: '#/' }, 'All tools'), PW.icon('chevron-right', 14),
          h('a', { href: '#/c/' + encodeURIComponent(meta.cat) }, cat.name)),
        h('div', { class: 'tool-title-row' },
          h('span', { class: 'tool-badge' }, PW.icon(meta.icon, 26)),
          h('div', null, h('h1', { class: 'tool-title' }, meta.name), h('p', { class: 'tool-blurb' }, meta.blurb)),
          pinBtn)),
      toolRoot,
      h('section', { class: 'tool-foot reveal' },
        h('div', { class: 'how' },
          h('h2', null, 'How it works'),
          meta.cat === 'social' && /image|thumbnail|banner|header|instagram|picture/.test(id) ? h('ol', null,
            h('li', null, h('b', null, 'Make it. '), 'Type your words, or add a photo. It starts at the exact size the site wants.'),
            h('li', null, h('b', null, 'Adjust. '), 'Colours, text and placement update the preview as you go.'),
            h('li', null, h('b', null, 'Download. '), 'Your image is made on this device and never uploaded.')) :
          meta.cat === 'social' ? h('ol', null,
            h('li', null, h('b', null, 'Paste your text. '), 'Type it or paste a post, caption or list. An example shows you what it does.'),
            h('li', null, h('b', null, 'Check it. '), 'The result updates as you type. Options are in the side panel.'),
            h('li', null, h('b', null, 'Copy it. '), 'Tap copy and paste it into your app. Nothing is uploaded.')) :
          meta.cat === 'viewers' ? h('ol', null,
            h('li', null, h('b', null, 'Open your file. '), id === 'dicom-viewer' ? 'Drop in one scan or a whole folder of slices.' : id === 'dwg-viewer' ? 'Drop in a DWG or DXF drawing.' : 'Drop in any file. Its contents, not its name, decide how it is shown.'),
            h('li', null, h('b', null, 'Look around. '), id === 'dicom-viewer' ? 'Change brightness, move through slices, measure, and read every tag as a table or text.' : id === 'dwg-viewer' ? 'Zoom, measure, hide layers and switch between 2D and 3D.' : 'Use Show as to see it another way, such as text or hex bytes.'),
            h('li', null, h('b', null, 'Save what you need. '), 'Export a picture or the data. The file is read on this device and never uploaded.')) :
          meta.cat === 'writing' ? h('ol', null,
            h('li', null, h('b', null, 'Add your text. '), 'Paste it, type it or open a text file. An example shows you what the tool does.'),
            h('li', null, h('b', null, 'Check it. '), 'The result updates as you type. Options are in the side panel.'),
            h('li', null, h('b', null, 'Copy or save it. '), 'It all runs in your browser on this device. Your text is never uploaded.')) :
          meta.cat === 'security' ? h('ol', null,
            h('li', null, h('b', null, 'Choose or paste. '), 'Set the length and options in the side panel, or paste the token, text or key you want to check.'),
            h('li', null, h('b', null, 'Check it. '), 'Results update as you go, with strength and warnings in plain words.'),
            h('li', null, h('b', null, 'Copy or save it. '), 'It is made with your browser’s own crypto on this device. Nothing is uploaded, and passwords, keys and secrets are never saved.')) :
          meta.cat === 'data' ? h('ol', null,
            h('li', null, h('b', null, 'Add your data. '), 'Open a CSV, JSON or YAML file, or paste it in. An example shows you what the tool does.'),
            h('li', null, h('b', null, 'Check it. '), 'The result updates as you change the options in the side panel. Errors show the line to fix.'),
            h('li', null, h('b', null, 'Copy or save it. '), 'It all runs in your browser on this device. Your data is never uploaded or saved.')) :
          meta.cat === 'design' ? h('ol', null,
            h('li', null, h('b', null, 'Pick your settings. '), id === 'font-inspector' ? 'Drop in a font file. It is read on this device.' : /^svg-|css-formatter/.test(id) ? 'Paste your code or open a file. An example shows you what the tool does.' : 'Choose colours, sizes and options in the side panel.'),
            h('li', null, h('b', null, 'See it live. '), 'The preview and the code update as you go.'),
            h('li', null, h('b', null, 'Copy or save it. '), 'Copy the CSS or download the file. It all runs in your browser, and nothing is uploaded.')) :
          meta.cat === 'utilities' ? h('ol', null, ({
            'scientific-calculator': [['Type a sum. ', 'Use the keys or your keyboard. Switch between degrees and radians for sin, cos and tan.'], ['Press =. ', 'The answer shows straight away, and each sum goes into the history.'], ['Reuse it. ', 'Tap a line in the history to use it again, or copy the answer. It all works offline.']],
            stopwatch: [['Press Start. ', 'Pause and start again whenever you like.'], ['Tap Lap. ', 'Each lap shows its own time and the running total.'], ['Copy the laps. ', 'Paste them anywhere. It keeps time even if you switch apps, and works offline.']],
            timer: [['Set the time. ', 'Type hours, minutes and seconds.'], ['Press Start. ', 'A beep sounds when time is up, so keep the sound on.'], ['Keep the page open. ', 'On iPhone the browser pauses pages in the background. It works offline.']],
            'pomodoro-timer': [['Set the lengths. ', 'Choose minutes for work, short breaks and long breaks.'], ['Press Start. ', 'It moves between work and breaks by itself and beeps at each change.'], ['Keep the page open. ', 'On iPhone the browser pauses pages in the background. It works offline.']],
            'countdown-timer': [['Pick a date and time. ', 'Name the event if you like.'], ['Watch it count down. ', 'Days, hours, minutes and seconds update live.'], ['Come back any time. ', 'It remembers your event on this device and works offline.']],
            'world-clock': [['Add places. ', 'Pick the cities or time zones you care about.'], ['See the times. ', 'Each clock updates live and shows how many hours it is from the first place.'], ['Come back any time. ', 'It remembers your list on this device and works offline.']],
            'qr-scanner': [['Start the camera or choose a photo. ', 'Allow the camera when asked. On iPhone, use Safari.'], ['Hold the code in view. ', 'It reads the code on this device and shows what it holds, like a link or Wi-Fi details.'], ['Copy or open it. ', 'Copy the text, or tap Open link after checking the address. It works offline, and nothing is uploaded.']],
          }[id] || [['Type your numbers. ', 'Change the example values to yours. Options are in the boxes and the side panel.'], ['See the answer. ', 'Results update as you go, worked out on this device.'], ['Copy it. ', 'Copy the results to paste elsewhere. It all works offline, and nothing is uploaded.']]).map((st) => h('li', null, h('b', null, st[0]), st[1]))) :
          meta.cat === 'dev' ? h('ol', null, ((g) => ({
            'api-tester': [['Write a request. ', 'Type the address, or paste a cURL command. Add headers, a body and sign-in details if the API needs them.'], ['Send it. ', 'The reply shows with its status, time and headers. Your browser sends it, so the API has to allow calls from web pages (CORS).'], ['Keep it. ', 'Save requests in collections, copy them as code, or export them. They stay on this device.']],
            'html-playground': [['Write your code. ', 'Type HTML, CSS and JavaScript in the three boxes. An example gets you started.'], ['See it live. ', 'The preview updates as you type, and console messages show below it.'], ['Save it. ', 'Download it as one .html file. Your code runs in a sealed frame and cannot load anything from the internet.']],
            'javascript-playground': [['Write some JavaScript. ', 'An example shows how console.log and console.table work.'], ['Run it. ', 'Results and errors show in the console below. It runs in a sealed frame, away from this site.'], ['Save it. ', 'Download it as an .html file. Your last code is kept on this device.']],
            'keyboard-tester': [['Tap the box. ', 'On a phone this brings up the keyboard.'], ['Press keys. ', 'Each one shows its key, code and which modifiers are held.'], ['Check the list. ', 'Every key you have pressed is listed, so you can spot one that does not work.']],
            'browser-info': [['Open it. ', 'It reads your browser, screen and settings straight away.'], ['Look it over. ', 'See what your browser supports, like WebGL or the share sheet.'], ['Copy it. ', 'Paste it into a bug report. Nothing is sent anywhere.']],
            'markdown-builder': [['Pick a start. ', 'Choose a template like a README, docs page or meeting notes, or start with an empty page.'], ['Add sections. ', 'Tap a kind of section to add it after the one you are editing, fill it in, and move it up or down.'], ['Take it with you. ', 'Copy the Markdown, save it as .md or .html, or make a PDF. Your page stays on this device between visits.']],
            'readme-generator': [['Fill in the form. ', 'Name, what it does, features, install and usage. Empty boxes leave their section out.'], ['Pick the extras. ', 'Badges, a table of contents, a license and how to contribute are in the side panel.'], ['Save README.md. ', 'Or open it in the Markdown Builder to move and add sections.']],
            'markdown-table-generator': [['Type in the grid. ', 'Enter moves down a row. Paste cells from a spreadsheet straight into a cell.'], ['Set the alignment. ', 'Pick left, centre or right above each column.'], ['Copy the table. ', 'The Markdown is lined up so it reads well as plain text too.']],
            'markdown-badge-generator': [['Type the two halves. ', 'Like build and passing, or start from a quick pick.'], ['Pick a colour and style. ', 'The preview updates as you type.'], ['Copy or download. ', 'Copy Markdown or HTML for your README, or download the badge as an SVG file.']],
            'markdown-merger': [['Drop your files. ', 'Two or more .md or .txt files.'], ['Put them in order. ', 'Move files up or down, and choose a table of contents, headings or lines between them.'], ['Download merged.md. ', 'Or make a PDF from it. The files never leave this device.']],
            'word-to-markdown': [['Drop a Word file. ', 'A .docx file, read on this device.'], ['Check the Markdown. ', 'Headings, lists, links and tables come across. Pictures are left out.'], ['Copy or download it. ', 'Or open it in the Markdown Builder to keep editing.']],
            'markdown-slides': [['Write your slides. ', 'Put --- on its own line between slides. A line that says Notes: starts speaker notes.'], ['Press Present. ', 'Tap the right side or swipe for the next slide. Esc closes it.'], ['Save the deck. ', 'Download one HTML file that works offline and prints one slide per page.']],
            'markdown-cheat-sheet': [['Search. ', 'Type a word like table, link or bold.'], ['Compare. ', 'What you type sits next to how it looks.'], ['Copy. ', 'Tap the copy button on any example.']],
          }[id] || (g ? [['Look it up. ', 'Search by a word or a number.'], ['Read it. ', 'Each entry says what it means in plain words, with an example.'], ['Copy it. ', 'Copy what you need. It all works offline.']]
            : [['Paste or type. ', 'Add your text, code or values. An example shows you what the tool does.'], ['See the result. ', 'It updates as you type. Options are in the side panel.'], ['Copy or save it. ', 'It all runs in your browser on this device, works offline, and nothing is uploaded.']])))(/^(http-status-codes|http-headers|git-commands|ascii-table|regex-library)$/.test(id)).map((st) => h('li', null, h('b', null, st[0]), st[1]))) :
          meta.cat === 'business' ? h('ol', null,
            h('li', null, h('b', null, 'Fill it in. '), 'Type your numbers or details. Example values show you where things go.'),
            h('li', null, h('b', null, 'Check it. '), 'Results and previews update as you type.'),
            h('li', null, h('b', null, 'Keep it. '), 'Copy the result or download the PDF. Nothing is uploaded, and your details stay on this device.')) :
          h('ol', null,
            h('li', null, h('b', { class: 'hw-add' }, 'Add your ' + guessKind(meta) + '. '), h('span', { class: 'hw-how' }, guessKind(meta) === 'image' ? 'Drop it in, choose it, or paste it.' : 'Drop it in or choose it.')),
            h('li', null, h('b', null, 'Adjust. '), guessKind(meta) === 'image' ? 'The preview updates as you go, at full quality on export.' : 'Pick your options. Everything happens on this device.'),
            h('li', null, h('b', null, 'Download. '), 'Your file is made on this device and never uploaded.'))),
        related.length ? h('div', { class: 'related' }, h('h2', null, 'More in ' + cat.name),
          h('div', { class: 'card-grid compact' }, related.map((t, i) => card(t, i)))) : null)));
    reveal(m);

    try {
      // the three Office viewers live in their editor's file
      const FILE_OF = { 'word-viewer': 'word-editor', 'excel-viewer': 'excel-editor', 'powerpoint-viewer': 'powerpoint-editor' };
      if (!PW.tools[id]) await PW.loadScript('tools/' + (FILE_OF[id] || id) + '.js');
      const def = PW.tools[id];
      if (!def) throw new Error('This tool did not load.');
      PW.clear(toolRoot);
      if (location.hash.replace(/^#\/t\//, '') !== id) return; // navigated away meanwhile
      def.mount(toolRoot, { meta, category: cat });
      // name the real file type in "How it works", from the tool's own upload box
      const dzk = PW.$('.dropzone[data-kind]', toolRoot), add = PW.$('.hw-add', m);
      if (dzk && add && dzk.dataset.kind !== 'file') {
        add.textContent = 'Add your ' + dzk.dataset.kind + '. ';
        if (dzk.dataset.kind !== 'image') { const how = PW.$('.hw-how', m); if (how) how.textContent = 'Drop it in or choose it.'; }
      }
    } catch (e) {
      console.error(e);
      PW.clear(toolRoot).appendChild(PW.ui.error('Sorry, this tool could not start: ' + e.message));
    }
  }

  /* ------------------------------------------------------------------ *
   * About
   * ------------------------------------------------------------------ */
  /** A line on the About page that says whether this device has the whole site stored for offline use. */
  function offlineNote() {
    const p = h('p', { class: 'ab-offline' });
    const paint = (st) => {
      if (!('serviceWorker' in navigator) || location.protocol === 'file:') { p.textContent = 'Opened from a file on this device, so every tool already works without a connection.'; return; }
      if (!st) { p.textContent = 'Getting the offline copy ready…'; return; }
      p.textContent = st.have >= st.total ? 'Ready offline: all ' + st.total + ' files of PocketNimbus are stored on this device, so every tool works with no connection.' : 'Storing PocketNimbus for offline use: ' + st.have + ' of ' + st.total + ' files so far. The Word, Excel and PowerPoint tools already work offline.';
    };
    paint(PW.offline);
    const on = (e) => { if (!p.isConnected) { document.removeEventListener('pw-offline', on); return; } paint(e.detail); };
    document.addEventListener('pw-offline', on);
    if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage({ type: 'status' });
    return p;
  }

  function renderAbout() {
    document.title = 'About · PocketNimbus';
    const m = PW.clear(main());
    const R = PW.REGISTRY, cats = PW.CATEGORIES.filter((c) => R.some((t) => t.cat === c.id));
    const inCat = (id) => { const c = PW.category(id), l = R.filter((t) => app.inCat(t, c)); return l.filter((t) => t.cat === id).concat(l.filter((t) => t.cat !== id)); }; // same counts as the home page; a group's own tools first, then the ones it borrows
    const nPdf = R.filter((t) => t.cat === 'pdf').length, nOff = R.filter((t) => t.cat === 'office').length, nMedia = R.filter((t) => t.cat === 'media').length, nImg = PW.groupTools(PW.group('images')).length, nTiff = R.filter((t) => t.cat === 'tiff').length, nDay = PW.groupTools(PW.group('everyday')).length;
    const link = (id, text) => { const t = PW.toolMeta(id); return t ? h('a', { href: '#/t/' + id }, text || t.name) : h('span', null, text || id); };
    const jump = (id) => { const el = document.getElementById('guide-' + id); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    const libs = [
      ['pdf.js', 'Apache-2.0', 'Shows PDF pages and reads their text', 'vendor/pdfjs/LICENSE'],
      ['pdf-lib', 'MIT', 'Reads, changes and writes PDFs', 'vendor/pdf-lib/LICENSE.md'],
      ['fflate', 'MIT', 'Builds ZIP downloads', 'vendor/fflate/LICENSE'],
      ['gifenc', 'MIT', 'Encodes animated GIFs', 'vendor/gifenc/LICENSE.md'],
      ['gifuct-js', 'MIT', 'Decodes GIF frames', 'vendor/gifuct/LICENSE'],
      ['exifr', 'MIT', 'Reads EXIF, IPTC and XMP', 'vendor/exifr/LICENSE'],
      ['EFF Large Wordlist', 'CC BY 3.0 US', 'Words for the Passphrase Generator', 'vendor/eff-wordlist/LICENSE.txt'],
      ['js-yaml', 'MIT', 'Reading and writing YAML in the YAML to JSON Converter', 'vendor/js-yaml/LICENSE'],
      ['jsQR', 'Apache-2.0', 'Reading QR codes in the QR Scanner', 'vendor/jsqr/LICENSE'],
      ['LibreDWG', 'GPL-3.0', 'Reads DWG and DXF drawings in the DWG Viewer', 'vendor/libredwg/LICENSE'],
      ['pydicom dictionary', 'MIT', 'Names the tags in the DICOM Viewer', 'vendor/pydicom-dict/LICENSE'],
      ['Lucide icons', 'ISC', 'Interface icons', 'vendor/LICENSE-lucide.txt'],
      ['Fraunces, Instrument Sans, JetBrains Mono, Anton, Caveat', 'SIL OFL 1.1', 'Typefaces', 'vendor/fonts/'],
    ];
    const step = (n, title, text) => h('li', { class: 'ab-step' }, h('span', { class: 'ab-num mono' }, String(n)), h('div', null, h('b', null, title), h('p', null, text)));
    const faq = [
      ['Do my files get uploaded anywhere?', 'No. Every tool works inside this browser tab. Files are read from your device, changed in memory and saved to your downloads. There is no server that receives them.'],
      ['Is it free? Do I need an account?', 'Yes, it is free, and no. There are no accounts, no sign-ups, no watermarks and no daily limits. The only limit is your device\'s memory.'],
      ['Does it work on a phone?', 'Yes. Every tool works in a modern mobile browser. Very large files and long batches go faster on a computer.'],
      ['Can I use it without internet?', 'Once a tool has opened, it keeps working without a connection, because all the work happens on your device.'],
      ['Can it open locked PDFs?', 'Unlock PDF and Change PDF Password open a PDF when you know its password. Nothing here guesses or breaks passwords.'],
      ['Which browsers work best?', 'Recent Chrome, Edge, Firefox and Safari. AVIF saving appears only in browsers that can make AVIF files.'],
    ];

    // Tool guide with a filter
    const filter = h('input', { type: 'search', class: 'input ab-filter', placeholder: 'Filter the guide, for example "compress" or "password"', 'aria-label': 'Filter the tool guide' });
    const guideEl = h('div', { class: 'ab-guide' });
    const emptyEl = h('p', { class: 'ab-empty', hidden: true }, 'No tool matches that. Try another word.');
    function drawGuide() {
      const q = filter.value.trim().toLowerCase();
      const hit = (t) => !q || (t.name + ' ' + t.blurb + ' ' + (t.keywords || '') + ' ' + PW.guideFor(t)).toLowerCase().includes(q);
      PW.clear(guideEl); let shown = 0;
      cats.forEach((c) => {
        const list = inCat(c.id).filter(hit);
        if (!list.length) return;
        shown += list.length;
        guideEl.appendChild(h('section', { class: 'ab-group tint-' + c.tint, id: 'guide-' + c.id },
          h('div', { class: 'cat-head' }, h('span', { class: 'cat-badge' }, PW.icon(c.icon, 20)), h('div', null, h('h3', null, c.name), h('p', null, c.blurb)), h('span', { class: 'cat-count mono' }, list.length + (list.length === 1 ? ' tool' : ' tools'))),
          h('ul', { class: 'ab-tools' }, list.map((t) => h('li', null,
            h('a', { class: 'ab-tool-name', href: '#/t/' + t.id }, h('span', { class: 'ab-ico' }, PW.icon(t.icon, 17)), t.name),
            h('p', { class: 'ab-what' }, t.blurb),
            h('p', { class: 'ab-how' }, h('b', null, 'How: '), PW.guideFor(t)))))));
      });
      emptyEl.hidden = shown > 0;
    }
    filter.addEventListener('input', PW.debounce(drawGuide, 120));
    drawGuide();

    m.appendChild(h('section', { class: 'about' },
      h('p', { class: 'eyebrow' }, h('span', { class: 'dot' }), 'About PocketNimbus'),
      (PW.fx ? PW.fx.words : (x) => x)(h('h1', { class: 'hero-title small' }, 'Every tool, ', h('em', null, 'explained.'))),
      h('p', { class: 'ab-lede' }, 'PocketNimbus is ' + R.length + ' free tools: ' + nImg + ' for images, ' + nPdf + ' for PDFs, ' + nTiff + ' for TIFFs, ' + nOff + ' for Word, Excel and PowerPoint files, ' + nMedia + ' for audio and video, and ' + nDay + ' everyday tools for text, data, code and more. They all run inside your web browser, so your files never leave your device. Below is what each tool does and how to use it.'),
      h('ul', { class: 'ab-pills' }, ['Free to use', 'Nothing is uploaded', 'No sign-up', 'No watermarks', 'Works offline after your first visit'].map((x) => h('li', null, PW.icon('check', 15), x))),
      offlineNote(),

      h('div', { class: 'about-grid ab-top' },
        h('div', { class: 'prose' },
          h('h2', null, 'Your files stay in this browser'),
          h('p', null, 'When you open a file, it is read from your disk into this page\'s memory, changed by your own device and saved back to your downloads. No part of it is sent anywhere, so there are no queues, no accounts and no limits beyond your device\'s memory.'),
          h('h3', null, 'Check it yourself'),
          h('ol', { class: 'ab-steps' },
            step(1, 'Open your browser\'s developer tools', 'Press F12, or right-click and choose Inspect, then open the Network tab.'),
            step(2, 'Use any tool', 'Drop a file and download the result. No request carries your file.'),
            step(3, 'Go offline', 'Turn off Wi-Fi after a tool has opened. It keeps working, because the work happens on your device.'))),
        h('div', null,
          h('h2', { class: 'ab-h2' }, 'How every tool works'),
          h('ol', { class: 'ab-steps boxed' },
            step(1, 'Pick a tool', 'Search on the home page, or press Ctrl K (Cmd K on a Mac) anywhere to jump to one.'),
            step(2, 'Add your files', 'Drag them in, choose them, or paste an image straight from the clipboard.'),
            step(3, 'Adjust and download', 'Change the settings while the preview updates, then download. Many files come back as one ZIP.')),
          h('p', { class: 'ab-note' }, 'Settings you change are remembered in this browser only.'))),

      h('h2', { class: 'ab-h2' }, 'All ' + cats.length + ' groups at a glance'),
      h('div', { class: 'ab-table-wrap' }, h('table', { class: 'ab-table' },
        h('thead', null, h('tr', null, h('th', null, 'Group'), h('th', null, 'Tools'), h('th', null, 'What it is for'), h('th', null, 'Popular'))),
        h('tbody', null, cats.map((c) => h('tr', null,
          h('td', null, h('button', { type: 'button', class: 'ab-jump', onClick: () => jump(c.id) }, c.name)),
          h('td', { class: 'mono' }, String(inCat(c.id).length)),
          h('td', null, c.blurb),
          h('td', { class: 'ab-pop' }, inCat(c.id).slice(0, 3).map((t, k) => [k ? ', ' : '', link(t.id)]))))))),

      h('h2', { class: 'ab-h2' }, 'Quick recipes'),
      h('ul', { class: 'ab-recipes' },
        h('li', null, h('b', null, 'Send a big scan by email: '), link('pdf-merge'), ' the pages, then ', link('pdf-compress'), ' to make it smaller, and ', link('pdf-protect'), ' if it is private.'),
        h('li', null, h('b', null, 'Get photos ready for a website: '), link('batch-resize'), ' them, then ', link('batch-convert'), ' to WebP, and ', link('remove-metadata'), ' to drop the location.'),
        h('li', null, h('b', null, 'Share a screenshot that looks good: '), link('screenshot-studio'), ' for a background and shadow, ', link('blur-redact'), ' for anything private.'),
        h('li', null, h('b', null, 'Sign and return a form: '), link('pdf-sign'), ' to add your signature, then ', link('pdf-flatten'), ' so the answers stay fixed.'),
        h('li', null, h('b', null, 'Give a talk from a PDF: '), link('pdf-annotate'), ' to mark it up, then ', link('pdf-presentation'), ' to show it full screen with a timer.')),

      h('div', { class: 'ab-guide-head' },
        h('h2', { class: 'ab-h2', id: 'tool-guide' }, 'Tool guide'),
        h('p', null, 'Every tool, with what it does and how to use it, by group.')),
      filter, guideEl, emptyEl,

      h('div', { class: 'about-grid ab-bottom' },
        h('div', { class: 'prose' },
          h('h2', null, 'Questions'),
          h('div', { class: 'ab-faq' }, faq.map(([q, a]) => h('details', null, h('summary', null, q), h('p', null, a)))),
          h('h2', null, 'Good to know'),
          h('ul', null,
            h('li', null, 'Very large images are previewed at a lighter size while you edit, then saved at full resolution.'),
            h('li', null, 'PDF tools keep the real text of your pages, except Redact PDF, which turns pages into pictures on purpose so nothing hidden is left.'),
            h('li', null, 'Password limits on printing or copying are respected by most PDF apps, but not all of them.'),
            h('li', null, 'Video tools that make a new file play the clip through once, so they take about as long as the part you picked. Keep the tab open and in front while they work.'),
            h('li', null, 'Chrome, Edge and Firefox save new videos as WebM (newer Chrome also MP4); Safari saves MP4. Screen Recorder needs a computer, because phones don’t let web pages record the screen.'))),
        h('div', { class: 'credits' },
          h('h2', null, 'Open-source credits'),
          h('ul', { class: 'credit-list' }, libs.map(([n, l, d, p]) => h('li', null, h('div', null, h('b', null, n), h('span', null, d)), h('a', { href: p, class: 'mono' }, l))))))));
  }

  function renderNotFound() {
    const m = PW.clear(main());
    m.appendChild(h('section', { class: 'empty big' }, PW.icon('image-off', 34), h('h1', null, 'That page isn’t here.'), h('a', { class: 'btn btn-primary', href: '#/' }, 'Browse all tools')));
  }

  /* ------------------------------------------------------------------ *
   * Quick switcher (Ctrl/Cmd + K)
   * ------------------------------------------------------------------ */
  function openSwitcher() {
    if (PW.$('.switcher')) return;
    const input = h('input', { type: 'search', class: 'switcher-input', placeholder: 'Jump to a tool…', autocomplete: 'off', 'aria-label': 'Jump to a tool' });
    const list = h('ul', { class: 'switcher-list', role: 'listbox' });
    let idx = 0, items = [], ov = null;
    // back on a phone closes it (see PW.overlay); a button or Esc also takes its history entry off
    const hide = () => { dlg.classList.add('out'); setTimeout(() => dlg.remove(), 180); };
    const close = () => { if (ov) ov.done(); hide(); };
    const go = (t) => { hide(); if (ov) ov.go('#/t/' + t.id); else location.hash = '#/t/' + t.id; };
    const draw = () => {
      items = app.search(input.value).slice(0, 8); idx = 0; PW.clear(list);
      items.forEach((t, i) => {
        const li = h('li', { role: 'option', class: i === idx ? 'on' : '' }, PW.icon(t.icon, 18), h('span', null, t.name), h('small', null, PW.category(t.cat).short));
        li.addEventListener('click', () => go(t)); li.addEventListener('mousemove', () => { idx = i; mark(); });
        list.appendChild(li);
      });
    };
    const mark = () => PW.$$('li', list).forEach((li, i) => li.classList.toggle('on', i === idx));
    input.addEventListener('input', draw);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { idx = Math.min(items.length - 1, idx + 1); mark(); e.preventDefault(); }
      if (e.key === 'ArrowUp') { idx = Math.max(0, idx - 1); mark(); e.preventDefault(); }
      if (e.key === 'Enter' && items[idx]) go(items[idx]);
      if (e.key === 'Escape') close();
    });
    const dlg = h('div', { class: 'switcher', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Jump to a tool' },
      h('div', { class: 'switcher-scrim', onClick: close }),
      h('div', { class: 'switcher-box' }, h('div', { class: 'switcher-head' }, PW.icon('search', 18), input, h('kbd', null, 'esc')), list));
    document.body.appendChild(dlg);
    if (PW.overlay) ov = PW.overlay(dlg, hide);
    draw(); input.focus();
  }
  app.openSwitcher = openSwitcher;

  /* ------------------------------------------------------------------ *
   * Router
   * ------------------------------------------------------------------ */
  function route() {
    const hash = location.hash || '#/';
    // a newer version took over while this page was open: load it now, between pages, so no work is lost
    // (but not while a file is being handed to the next tool: a reload would drop it)
    if (PW.updateWaiting && !(PW.handoff && PW.handoff.length)) { location.reload(); return; }
    const run = () => {
      if (hash.startsWith('#/t/')) renderTool(decodeURIComponent(hash.slice(4)));
      else if (hash === '#/about') renderAbout();
      else if (hash.startsWith('#/c/')) {
        // a category opened from the menu: the home page, filtered to it, scrolled to its tools
        const c = PW.category(decodeURIComponent(hash.slice(4)));
        homeState.cat = c ? c.id : 'all'; homeState.q = '';
        renderHome();
        const bar = PW.$('.cat-bar', main());
        if (bar && bar.scrollIntoView) setTimeout(() => bar.scrollIntoView({ block: 'start' }), 0);
        if (c) document.title = c.name + ' · PocketNimbus';
      }
      else renderHome();
      PW.$$('.nav-link').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === (hash.startsWith('#/t/') ? '#/' : hash)));
    };
    const scrollTop = () => window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    if (document.startViewTransition && !PW.reducedMotion()) {
      document.startViewTransition(() => { scrollTop(); run(); });
    } else {
      scrollTop(); run();
      const el = main(); el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter');
    }
  }

  function boot() {
    window.addEventListener('hashchange', route);
    // opening the Word, Excel or PowerPoint editor switches to full screen in that same tap, as browsers require
    document.addEventListener('click', (e) => {
      const el = e.target && e.target.closest && e.target.closest('a[href],[data-pn-app]');
      if (!el || document.fullscreenElement || document.webkitFullscreenElement) return;
      const to = el.dataset.pnApp ? '#/t/' + el.dataset.pnApp : el.getAttribute('href');
      if (!/^#\/t\/(word|excel|powerpoint)-editor$/.test(to)) return;
      const d = document.documentElement, f = d.requestFullscreen || d.webkitRequestFullscreen;
      if (f && (document.fullscreenEnabled || document.webkitFullscreenEnabled)) { try { const r = f.call(d, { navigationUI: 'hide' }); if (r && r.catch) r.catch(() => {}); } catch (err) { /* the window offers a button instead */ } }
    }, true);
    document.addEventListener('keydown', (e) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '') || (e.target && e.target.isContentEditable);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSwitcher(); }
      else if (e.key === '/' && !typing) { e.preventDefault(); if (app.focusSearch && PW.$('.search-input')) app.focusSearch(); else openSwitcher(); }
    });
    const sw = PW.$('#open-switcher');
    if (sw) sw.addEventListener('click', openSwitcher);
    const y = PW.$('#year'); if (y) y.textContent = new Date().getFullYear();
    // Offline: a service worker keeps a copy of the site on this device (not over file://, where it is not allowed)
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) {
      if (navigator.serviceWorker.startMessages) navigator.serviceWorker.startMessages();
      navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'offline-status') { PW.offline = e.data; document.dispatchEvent(new CustomEvent('pw-offline', { detail: e.data })); } });
      // When a newer version takes over, reload at once unless a tool is open with someone's work in it;
      // then reload on the next page change instead.
      const hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || PW.updateWaiting) return;
        const h = location.hash || '#/';
        const id = h.startsWith('#/t/') ? decodeURIComponent(h.slice(4)) : '';
        if (!id || !PW.toolMeta(id)) location.reload(); else PW.updateWaiting = true;
      });
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then((reg) => {
          const save = navigator.connection && navigator.connection.saveData;
          setTimeout(() => { if (reg.active) reg.active.postMessage({ type: save ? 'status' : 'warm' }); }, 4000);
        }).catch(() => {});
      });
    }
    // "Buy me a coffee": shown only once an https address is set in assets/js/support.js
    const sup = PW.$('#support-link'), supUrl = String(window.PW_SUPPORT_URL || '').trim();
    if (sup && /^https:\/\/[^\s"'<>]+$/i.test(supUrl)) { sup.href = supUrl; sup.prepend(PW.icon('coffee', 15)); sup.hidden = false; }
    // A file dropped where no box takes it must never be opened or saved by the browser itself.
    // On a tool page it goes to the tool's upload box while that box is showing.
    const hasFiles = (e) => !!e.dataTransfer && Array.from(e.dataTransfer.types || []).some((t) => t === 'Files' || t === 'application/x-moz-file');
    const openZone = () => PW.$$('.dropzone', main()).find((z) => z.take && z.offsetParent !== null);
    document.addEventListener('dragover', (e) => { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    document.addEventListener('drop', (e) => {
      if (!hasFiles(e) || e.defaultPrevented) return; // a box on the page already took it
      e.preventDefault();
      if (PW.$('.nb-drop', main())) return; // the home page's "drop any file" card handles it
      const files = Array.from(e.dataTransfer.files || []);
      if (!files.length) return;
      const z = openZone();
      if (z) { z.take(files); return; }
      const reset = PW.$('.ws-panel-head .link-btn', main());
      PW.toast(reset ? 'To open another file, press “' + reset.textContent.trim() + '” first, then drop it on the box.' : 'This page has no box for files.');
    });
    // header shadow on scroll
    const head = PW.$('.site-head');
    const onScroll = () => head && head.classList.toggle('scrolled', window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
    route();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(window.PW);
