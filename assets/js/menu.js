/* PocketNimbus menu: every category in a side panel, collapsed. Tap a category's name to open it,
 * or tap its arrow to expand it right in the menu and pick a tool. Works offline, like the rest. */
(function (PW) {
  'use strict';
  const h = PW.h;
  let panel = null, shade = null, opener = null, list = null, allBtn = null, closeBtn = null, ov = null;
  const open = {}; // category id -> expanded

  const count = (c) => PW.REGISTRY.filter((t) => PW.app.inCat(t, c)).length;

  function current() {
    const hash = location.hash || '#/';
    if (hash.startsWith('#/c/')) return { cat: decodeURIComponent(hash.slice(4)) };
    if (hash.startsWith('#/t/')) { const t = PW.toolMeta(decodeURIComponent(hash.slice(4))); return t ? { cat: t.cat, tool: t.id } : {}; }
    return {};
  }

  function group(c, here) {
    const id = 'pn-mg-' + c.id;
    const tools = h('ul', { class: 'mn-tools', id, hidden: true });
    const toggle = h('button', { type: 'button', class: 'mn-toggle', 'aria-expanded': 'false', 'aria-controls': id, 'aria-label': 'Show the tools in ' + c.name },
      PW.icon('chevron-down', 18));
    const link = h('a', { class: 'mn-cat' + (here.cat === c.id ? ' on' : ''), href: '#/c/' + encodeURIComponent(c.id) },
      h('span', { class: 'mn-ico tint-' + c.tint }, PW.icon(c.icon, 16)), h('span', { class: 'mn-name' }, c.name), h('span', { class: 'mn-n mono' }, count(c)));
    const row = h('li', { class: 'mn-group', dataset: { cat: c.id } }, h('div', { class: 'mn-row' }, link, toggle), tools);
    row.setOpen = (on) => {
      open[c.id] = on;
      toggle.setAttribute('aria-expanded', on ? 'true' : 'false');
      row.classList.toggle('open', on);
      if (on && !tools.childNodes.length) {
        const item = (t) => h('li', null,
          h('a', { href: '#/t/' + t.id, class: here.tool === t.id ? 'on' : null, 'aria-current': here.tool === t.id ? 'page' : null }, PW.icon(t.icon, 15), h('span', null, t.name)));
        const all = PW.REGISTRY.filter((t) => PW.app.inCat(t, c)), parts = c.subs || [];
        const inPart = new Set(parts.flatMap((p) => p.ids));
        all.filter((t) => !inPart.has(t.id)).forEach((t) => tools.appendChild(item(t)));
        parts.forEach((p) => {
          tools.appendChild(h('li', { class: 'mn-sub' }, p.name));
          p.ids.map((id) => all.find((t) => t.id === id)).filter(Boolean).forEach((t) => tools.appendChild(item(t)));
        });
      }
      tools.hidden = !on;
      syncAll();
    };
    toggle.addEventListener('click', () => row.setOpen(!open[c.id]));
    return row;
  }

  function syncAll() {
    if (!allBtn) return;
    const any = PW.CATEGORIES.some((c) => open[c.id]);
    allBtn.lastChild.textContent = any ? 'Collapse all' : 'Expand all';
    allBtn.setAttribute('aria-pressed', any ? 'true' : 'false');
  }

  function build() {
    const here = current();
    list = h('ul', { class: 'mn-list' },
      h('li', { class: 'mn-group' }, h('div', { class: 'mn-row' },
        h('a', { class: 'mn-cat' + (!here.cat && (location.hash || '#/') === '#/' ? ' on' : ''), href: '#/' },
          h('span', { class: 'mn-ico tint-pine' }, PW.icon('layout-grid', 16)), h('span', { class: 'mn-name' }, 'All tools'), h('span', { class: 'mn-n mono' }, PW.REGISTRY.length)))),
      PW.CATEGORIES.map((c) => group(c, here)));
    allBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm mn-all', 'aria-pressed': 'false' }, PW.icon('chevrons-up-down', 15), h('span', null, 'Expand all'));
    allBtn.addEventListener('click', () => {
      const any = PW.CATEGORIES.some((c) => open[c.id]);
      PW.$$('.mn-group[data-cat]', list).forEach((g) => g.setOpen(!any));
    });
    const close = h('button', { type: 'button', class: 'mn-close', 'aria-label': 'Close the menu' }, PW.icon('x', 20));
    close.addEventListener('click', hide); closeBtn = close;
    panel = h('aside', { class: 'mn-panel', id: 'pn-menu', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Categories', tabindex: '-1' },
      h('div', { class: 'mn-head' }, h('b', null, 'Categories'), allBtn, close),
      h('nav', { class: 'mn-body', 'aria-label': 'All categories' }, list),
      h('p', { class: 'mn-foot' }, 'Tap a name to open it. Tap the arrow to see its tools here.'));
    // following any link closes the menu (the page changes underneath)
    // (it takes the menu's place in history, so back then goes to the page before, not to an empty step)
    panel.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a) return;
      const href = a.getAttribute('href') || '';
      if (href.charAt(0) === '#' && ov && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
        e.preventDefault(); const o = ov; ov = null; hide(); o.go(href);
      } else hide();
    });
    panel.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); hide(); return; }
      if (e.key !== 'Tab') return; // keep focus inside the open menu
      const f = PW.$$('a[href], button', panel).filter((x) => !x.closest('[hidden]'));
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    shade = h('div', { class: 'mn-shade' });
    shade.addEventListener('click', hide);
    document.body.appendChild(shade); document.body.appendChild(panel);
    // on a tool or category page, its own group starts open
    if (here.cat) { const g = PW.$('.mn-group[data-cat="' + here.cat + '"]', list); if (g) g.setOpen(true); }
    else syncAll();
  }

  function show() {
    if (panel) { panel.remove(); shade.remove(); }
    PW.CATEGORIES.forEach((c) => { open[c.id] = false; });
    build();
    document.documentElement.classList.add('mn-lock');
    requestAnimationFrame(() => { panel.classList.add('in'); shade.classList.add('in'); });
    if (opener) opener.setAttribute('aria-expanded', 'true');
    const on = PW.$('.mn-tools a.on', panel) || PW.$('.mn-cat.on', panel);
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'center' });
    if (closeBtn) closeBtn.focus({ preventScroll: true });
    // the phone's back button closes the menu (see PW.overlay)
    if (PW.overlay && !ov) ov = PW.overlay(null, () => { ov = null; hide(); });
  }

  function hide() {
    if (ov) { const o = ov; ov = null; o.done(); }
    if (!panel || !panel.classList.contains('in')) return;
    panel.classList.remove('in'); shade.classList.remove('in');
    document.documentElement.classList.remove('mn-lock');
    if (opener) { opener.setAttribute('aria-expanded', 'false'); opener.focus({ preventScroll: true }); }
  }

  PW.menu = { show, hide, get panel() { return panel; }, get isOpen() { return !!panel && panel.classList.contains('in'); } };

  function init() {
    opener = document.getElementById('open-menu');
    if (opener) opener.addEventListener('click', () => (PW.menu.isOpen ? hide() : show()));
    window.addEventListener('hashchange', hide);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window.PW);
