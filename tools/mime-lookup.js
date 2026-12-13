/* MIME Type Lookup: an offline reference. Type an extension (.webp), a MIME type (application/json), a status
 * code (404) or a header name (Cache-Control) and see what it means. Three lists: file types, HTTP status codes
 * and common HTTP headers. Tap a row to copy its main value. Uses the file type list in tools/_file-kit.js. */
(function (PW) {
  'use strict';
  const KIT = 'tools/_file-kit.js', h = (...a) => PW.h(...a);

  const STATUS = [
    [100, 'Continue', 'Go ahead and send the rest of the request.'], [101, 'Switching Protocols', 'The server is changing protocol, for example to WebSocket.'], [103, 'Early Hints', 'Hints about files to start loading while the answer is prepared.'],
    [200, 'OK', 'It worked.'], [201, 'Created', 'Something new was made, often with its address in Location.'], [202, 'Accepted', 'Taken on, but not finished yet.'], [204, 'No Content', 'It worked and there is nothing to send back.'],
    [206, 'Partial Content', 'Only part of the file, as asked for with Range.'], [301, 'Moved Permanently', 'It lives at a new address for good. Search engines follow this.'], [302, 'Found', 'For now, look at another address.'],
    [303, 'See Other', 'Get the result from another address, with GET.'], [304, 'Not Modified', 'Your saved copy is still current.'], [307, 'Temporary Redirect', 'Try another address for now, with the same method.'],
    [308, 'Permanent Redirect', 'Moved for good, keep the same method.'], [400, 'Bad Request', 'The request was malformed.'], [401, 'Unauthorized', 'You need to sign in or send credentials.'],
    [402, 'Payment Required', 'Reserved; some services use it for billing problems.'], [403, 'Forbidden', 'Understood, but you are not allowed.'], [404, 'Not Found', 'Nothing at this address.'],
    [405, 'Method Not Allowed', 'This address does not take that method (GET, POST and so on).'], [406, 'Not Acceptable', 'No version matches what Accept asked for.'], [408, 'Request Timeout', 'The request took too long to arrive.'],
    [409, 'Conflict', 'Clashes with the current state, for example an edit conflict.'], [410, 'Gone', 'It was here and has been removed for good.'], [411, 'Length Required', 'Send Content-Length.'],
    [412, 'Precondition Failed', 'An If- header condition was not met.'], [413, 'Content Too Large', 'The body is bigger than the server accepts.'], [414, 'URI Too Long', 'The address is too long.'],
    [415, 'Unsupported Media Type', 'The server does not take that Content-Type.'], [416, 'Range Not Satisfiable', 'The asked-for part is outside the file.'], [418, "I'm a teapot", 'An old April Fools joke, kept for fun.'],
    [422, 'Unprocessable Content', 'Well formed, but the data does not make sense, for example a failed validation.'], [425, 'Too Early', 'Not safe to handle a replayed request yet.'], [426, 'Upgrade Required', 'Switch to another protocol first.'],
    [428, 'Precondition Required', 'Send a condition such as If-Match.'], [429, 'Too Many Requests', 'Slow down; you hit a rate limit. Retry-After may say when.'], [431, 'Request Header Fields Too Large', 'The headers are too big.'],
    [451, 'Unavailable For Legal Reasons', 'Blocked for a legal reason.'], [500, 'Internal Server Error', 'Something broke on the server.'], [501, 'Not Implemented', 'The server can not do that method.'],
    [502, 'Bad Gateway', 'A server in the middle got a bad answer from the one behind it.'], [503, 'Service Unavailable', 'Down or overloaded for now.'], [504, 'Gateway Timeout', 'A server in the middle gave up waiting.'],
    [505, 'HTTP Version Not Supported', 'That HTTP version is not supported.'], [507, 'Insufficient Storage', 'The server is out of room.'], [511, 'Network Authentication Required', 'Sign in to the network first, as on hotel Wi-Fi.'],
  ];
  const HEADERS = [
    ['Accept', 'Request', 'Which kinds of answer the client can use, such as application/json.'], ['Accept-Encoding', 'Request', 'Which compressions the client understands, such as gzip, br.'],
    ['Accept-Language', 'Request', 'Preferred languages, such as en-CA, fr.'], ['Authorization', 'Request', 'Credentials, such as Bearer followed by a token.'],
    ['Cache-Control', 'Both', 'How long and where a response may be kept, such as max-age=3600 or no-store.'], ['Connection', 'Both', 'Whether to keep the connection open.'],
    ['Content-Disposition', 'Response', 'attachment; filename="x.pdf" makes the browser download instead of show.'], ['Content-Encoding', 'Response', 'How the body was compressed, such as gzip or br.'],
    ['Content-Length', 'Both', 'Body size in bytes.'], ['Content-Security-Policy', 'Response', 'Which scripts, styles and sources a page may load.'],
    ['Content-Type', 'Both', 'The MIME type of the body, with a charset for text.'], ['Cookie', 'Request', 'Cookies the browser sends back.'],
    ['Set-Cookie', 'Response', 'Asks the browser to store a cookie, with options such as Secure and HttpOnly.'], ['Date', 'Both', 'When the message was made.'],
    ['ETag', 'Response', 'A version tag for the content, used with If-None-Match.'], ['Expires', 'Response', 'An older way to say when a cached copy goes stale.'],
    ['Host', 'Request', 'Which site on the server is wanted.'], ['If-Modified-Since', 'Request', 'Send it only if it changed after this date.'],
    ['If-None-Match', 'Request', 'Send it only if the ETag changed; otherwise 304.'], ['Last-Modified', 'Response', 'When the content last changed.'],
    ['Location', 'Response', 'Where to go next, with 3xx and 201.'], ['Origin', 'Request', 'The site a request comes from, used by CORS.'],
    ['Access-Control-Allow-Origin', 'Response', 'Which sites may read this response from a script (CORS).'], ['Access-Control-Allow-Methods', 'Response', 'Methods allowed across sites (CORS).'],
    ['Access-Control-Allow-Headers', 'Response', 'Headers allowed across sites (CORS).'], ['Range', 'Request', 'Ask for part of a file, such as bytes=0-1023.'],
    ['Referer', 'Request', 'The page that linked here (the misspelling is official).'], ['Referrer-Policy', 'Response', 'How much of the address to send as Referer.'],
    ['Retry-After', 'Response', 'How long to wait before trying again, with 429 or 503.'], ['Server', 'Response', 'The server software.'],
    ['Strict-Transport-Security', 'Response', 'Always use https for this site from now on.'], ['Transfer-Encoding', 'Both', 'chunked means the body comes in pieces.'],
    ['User-Agent', 'Request', 'The browser or app making the request.'], ['Vary', 'Response', 'Which request headers change the response, for caches.'],
    ['WWW-Authenticate', 'Response', 'How to sign in, sent with 401.'], ['X-Content-Type-Options', 'Response', 'nosniff stops the browser guessing a different type.'],
    ['X-Frame-Options', 'Response', 'Whether the page may be shown inside a frame on another site.'], ['Permissions-Policy', 'Response', 'Which features (camera, location) a page may use.'],
    ['Upgrade', 'Both', 'Ask to switch protocol, such as websocket.'], ['Forwarded', 'Request', 'Who the original client was, when passing through proxies.'],
  ];

  function search(K, tab, q) {
    q = String(q || '').trim().toLowerCase().replace(/^\./, '');
    if (tab === 'types') {
      const rows = K.TYPES.filter((t) => t[0] !== 'ts-code' && t[0] !== 'macho' && t[0] !== 'elf');
      if (!q) return rows;
      return rows.filter((t) => t[0] === q || t[1].toLowerCase().includes(q) || t[2].toLowerCase().includes(q) || t[3].toLowerCase().includes(q)).sort((a, b) => (b[0] === q) - (a[0] === q));
    }
    if (tab === 'status') return q ? STATUS.filter((s) => String(s[0]).startsWith(q) || s[1].toLowerCase().includes(q) || s[2].toLowerCase().includes(q)) : STATUS;
    return q ? HEADERS.filter((x) => x[0].toLowerCase().includes(q) || x[2].toLowerCase().includes(q)) : HEADERS;
  }

  function mountTool(root) {
    const K = PW.fileKit;
    const st = { tab: 'types', q: '' };
    let box, input;
    function render() {
      PW.clear(box);
      const rows = search(K, st.tab, st.q);
      const cols = st.tab === 'types' ? ['Extension', 'MIME type', 'What it is'] : st.tab === 'status' ? ['Code', 'Name', 'Meaning'] : ['Header', 'Sent in', 'What it does'];
      const tb = h('tbody');
      rows.forEach((r) => {
        const copyVal = st.tab === 'types' ? r[1] : st.tab === 'status' ? r[0] + ' ' + r[1] : r[0];
        const cells = st.tab === 'types' ? ['.' + r[0], r[1], r[2] + ' · ' + r[3]] : st.tab === 'status' ? [String(r[0]), r[1], r[2]] : [r[0], r[1], r[2]];
        tb.appendChild(h('tr', { style: 'cursor:pointer', title: 'Copy ' + copyVal, onClick: () => K.copy(copyVal) },
          h('td', { class: 'mono', style: 'white-space:nowrap' }, cells[0]), h('td', { class: st.tab === 'types' ? 'fk-hash' : '' }, cells[1]), h('td', null, cells[2])));
      });
      box.appendChild(h('p', { class: 'fk-muted' }, K.plural(rows.length, 'result') + '. Tap a row to copy it.'));
      box.appendChild(h('div', { class: 'fk-scroll' }, h('table', { class: 'fk-table' }, h('thead', null, h('tr', null, ...cols.map((c) => h('th', null, c)))), tb)));
    }
    const sh = PW.shell(root, {
      start: true, stage: false, mode: 'file',
      onReady(s) {
        box = h('div');
        input = h('input', { class: 'input', type: 'search', placeholder: 'Try .webp, json, 404 or cache', 'aria-label': 'Search', style: 'width:100%;font-size:16px' });
        input.addEventListener('input', () => { st.q = input.value; render(); });
        const tabs = h('div', { class: 'seg', role: 'tablist' }, ...[['types', 'File types'], ['status', 'Status codes'], ['headers', 'Headers']].map(([v, l]) => {
          const b = h('button', { type: 'button', role: 'tab', class: 'seg-btn' + (v === st.tab ? ' on' : ''), 'aria-selected': String(v === st.tab) }, l);
          b.addEventListener('click', () => { st.tab = v; Array.from(tabs.children).forEach((c) => { const on = c === b; c.classList.toggle('on', on); c.setAttribute('aria-selected', String(on)); }); render(); });
          return b;
        }));
        s.main.appendChild(K.card('Look up', [], h('div', { style: 'display:grid;gap:10px;margin-bottom:10px' }, tabs, input), box));
        s.panelBody.appendChild(PW.ui.panel([{ type: 'note', text: 'Works offline. To find out what a file really is from its contents, use File Type Detector.' }], {}, () => {}));
        render();
      },
    });
    return { load() {}, st, render, get box() { return box; }, search: (tab, q) => search(K, tab, q) };
  }

  PW.define('mime-lookup', {
    mountWait: 300,
    mount(root) { const ready = PW.loadScript(KIT).then(() => mountTool(root)); return { load: async () => {}, ready }; },
    async selfTest() {
      await PW.loadScript(KIT);
      const out = [], root = h('div'); document.body.appendChild(root);
      const api = await this.mount(root).ready;
      out.push({ name: '.webp finds image/webp first', ok: api.search('types', '.webp')[0][1] === 'image/webp' });
      out.push({ name: 'a MIME type finds its extension', ok: api.search('types', 'application/json')[0][0] === 'json' });
      out.push({ name: '404 is Not Found', ok: api.search('status', '404')[0][1] === 'Not Found' });
      out.push({ name: 'cache finds Cache-Control', ok: api.search('headers', 'cache').some((x) => x[0] === 'Cache-Control') });
      api.st.tab = 'status'; api.st.q = '5'; api.render();
      out.push({ name: 'table shows only 5xx codes for "5"', ok: Array.from(api.box.querySelectorAll('tbody tr')).every((r) => r.firstChild.textContent.startsWith('5')) && api.box.querySelectorAll('tbody tr').length >= 8 });
      root.remove();
      return out;
    },
  });
})(window.PW);
