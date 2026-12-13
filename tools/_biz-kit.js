/* Business kit: shared code for the Business tools.
 * - calc(root, id): number calculators described by a spec (fields in, results out), plus Amount in Words and UTM Builder.
 * - doc(root, id): business documents (invoice, receipt, quote and more) with a live preview and a PDF made with pdf-lib.
 * Everything runs in the browser. Your own details and currency are remembered on this device (localStorage pw:biz:*). */
(function (PW) {
  'use strict';
  const h = (...a) => PW.h(...a);
  const store = {
    get(k, d) { try { const v = localStorage.getItem('pw:biz:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('pw:biz:' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };
  if (!document.getElementById('biz-css')) {
    document.head.appendChild(h('style', { id: 'biz-css' }, `
    .bz-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
    .bz-f label { display: block; font-size: 12.5px; color: var(--muted); margin-bottom: 4px; }
    .bz-f .input, .bz-f select, .bz-f textarea { font-size: 16px; width: 100%; }
    .bz-f textarea { min-height: 96px; resize: vertical; }
    .bz-res { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin-top: 14px; }
    .bz-r { border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; background: #fff; }
    .bz-r span { display: block; font-size: 12px; color: var(--muted); }
    .bz-r b { display: block; font-size: 20px; font-variant-numeric: tabular-nums; margin-top: 2px; word-break: break-word; }
    .bz-r.main { border-color: var(--ink); }
    .bz-note { color: var(--muted); font-size: 12.5px; margin-top: 10px; }
    .bz-out { font-family: ui-monospace, Menlo, monospace; font-size: 13.5px; word-break: break-all; background: #fff; border: 1px solid var(--line); border-radius: 10px; padding: 10px; margin-top: 10px; white-space: pre-wrap; }
    .bz-items { width: 100%; border-collapse: collapse; }
    .bz-items td { padding: 3px 3px; vertical-align: top; }
    .bz-items .input { font-size: 16px; padding: 7px 8px; }
    .bz-row-x { padding: 6px 8px; }
    .bz-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
    .bz-sheet { background: #fff; color: #1f1c18; border: 1px solid var(--line); border-radius: 6px; padding: 22px; font-size: 13px; line-height: 1.45; overflow-x: auto; }
    .bz-sheet h2 { font-size: 22px; letter-spacing: .06em; margin: 0 0 12px; }
    .bz-sheet .two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 14px; }
    .bz-sheet .lbl { font-size: 11px; color: #6b655c; text-transform: uppercase; letter-spacing: .04em; }
    .bz-sheet table { width: 100%; border-collapse: collapse; margin: 8px 0; }
    .bz-sheet th, .bz-sheet td { text-align: left; padding: 6px 4px; border-bottom: 1px solid #e6e0d6; }
    .bz-sheet .n { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .bz-sheet .tot td { border: 0; padding: 3px 4px; }
    .bz-sheet .grand td { font-weight: 700; font-size: 15px; border-top: 2px solid #1f1c18; }
    .bz-pre { white-space: pre-wrap; }
    @media (max-width: 640px) { .bz-sheet { padding: 14px; } .bz-sheet .two { grid-template-columns: 1fr; } }
    `));
  }

  /* ---------- numbers and money ---------- */
  const CURRENCIES = ['USD', 'CAD', 'EUR', 'GBP', 'AUD', 'NZD', 'INR', 'JPY', 'CNY', 'CHF', 'SEK', 'NOK', 'DKK', 'SGD', 'HKD', 'MXN', 'BRL', 'ZAR', 'AED', 'PHP'];
  let currency = store.get('cur', 'USD');
  const num = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(/[, ]/g, '')); return isFinite(n) ? n : 0; };
  const ok = (n) => typeof n === 'number' && isFinite(n);
  function money(n, cur) {
    if (!ok(n)) return '–';
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: cur || currency }).format(n); } catch (e) { return (cur || currency) + ' ' + n.toFixed(2); }
  }
  const pct = (n, d) => ok(n) ? n.toLocaleString(undefined, { maximumFractionDigits: d == null ? 2 : d }) + '%' : '–';
  const plain = (n, d) => ok(n) ? n.toLocaleString(undefined, { maximumFractionDigits: d == null ? 2 : d }) : '–';
  const fmt = (kind, n) => kind === 'money' ? money(n) : kind === 'pct' ? pct(n) : kind === 'x' ? (ok(n) ? plain(n) + '×' : '–') : kind === 'int' ? (ok(n) ? Math.ceil(n).toLocaleString() : '–') : plain(n);
  const div = (a, b) => (b ? a / b : NaN);

  function payment(principal, ratePct, months) {
    const r = ratePct / 100 / 12;
    if (!months) return NaN;
    return r ? principal * r / (1 - Math.pow(1 + r, -months)) : principal / months;
  }

  /* ---------- calculator specs ----------
   * fields: [key, label, default, kind]   kind: money | pct | num | select:<a|b|c>
   * calc(v) -> [[label, value, kind, main?]] */
  const C = {
    'profit-margin': { fields: [['cost', 'Cost', 60, 'money'], ['price', 'Selling price', 100, 'money']],
      calc: (v) => { const p = v.price - v.cost; return [['Profit', p, 'money'], ['Margin', div(p, v.price) * 100, 'pct', 1], ['Markup', div(p, v.cost) * 100, 'pct']]; },
      note: 'Margin is profit as a share of the price. Markup is profit as a share of the cost.' },
    'markup-calculator': { fields: [['cost', 'Cost', 40, 'money'], ['markup', 'Markup', 50, 'pct']],
      calc: (v) => { const price = v.cost * (1 + v.markup / 100), p = price - v.cost; return [['Selling price', price, 'money', 1], ['Profit', p, 'money'], ['Margin', div(p, price) * 100, 'pct']]; } },
    'break-even-calculator': { fields: [['fixed', 'Fixed costs', 5000, 'money'], ['price', 'Price per unit', 25, 'money'], ['variable', 'Cost per unit', 10, 'money']],
      calc: (v) => { const m = v.price - v.variable, u = m > 0 ? v.fixed / m : NaN; return [['Units to break even', u, 'int', 1], ['Sales to break even', Math.ceil(u) * v.price, 'money'], ['Profit per unit', m, 'money'], ['Contribution margin', div(m, v.price) * 100, 'pct']]; },
      note: 'Units are rounded up. If the price is not above the cost per unit, you never break even.' },
    'roi-calculator': { fields: [['spent', 'Amount invested', 1000, 'money'], ['back', 'Amount returned', 1500, 'money'], ['years', 'Years held (optional)', 0, 'num']],
      calc: (v) => { const g = v.back - v.spent, out = [['Net gain', g, 'money'], ['ROI', div(g, v.spent) * 100, 'pct', 1], ['Multiple', div(v.back, v.spent), 'x']]; if (v.years > 0 && v.spent > 0 && v.back > 0) out.push(['Yearly (annualised)', (Math.pow(v.back / v.spent, 1 / v.years) - 1) * 100, 'pct']); return out; } },
    'roas-calculator': { fields: [['spend', 'Ad spend', 500, 'money'], ['revenue', 'Revenue from ads', 2000, 'money'], ['conv', 'Conversions (optional)', 40, 'num']],
      calc: (v) => [['ROAS', div(v.revenue, v.spend), 'x', 1], ['ROAS as %', div(v.revenue, v.spend) * 100, 'pct'], ['Revenue after ad spend', v.revenue - v.spend, 'money'], ['Cost per conversion', v.conv ? v.spend / v.conv : NaN, 'money'], ['Revenue per conversion', v.conv ? v.revenue / v.conv : NaN, 'money']],
      note: 'A ROAS of 4× means every 1 spent on ads brought back 4 in revenue. It does not include your product costs.' },
    'vat-calculator': { fields: [['amount', 'Amount', 100, 'money'], ['rate', 'Tax rate', 13, 'pct'], ['mode', 'The amount is', 'before tax', 'select:before tax|including tax']],
      calc: (v) => { const r = v.rate / 100, net = v.mode === 'including tax' ? v.amount / (1 + r) : v.amount, tax = net * r; return [['Before tax', net, 'money'], ['Tax', tax, 'money'], ['Total with tax', net + tax, 'money', 1]]; },
      note: 'Works for VAT, GST, HST and sales tax.' },
    'salary-calculator': { fields: [['amount', 'Pay', 60000, 'money'], ['per', 'Per', 'year', 'select:year|month|2 weeks|week|day|hour'], ['hours', 'Hours a week', 40, 'num'], ['weeks', 'Weeks worked a year', 52, 'num']],
      calc: (v) => { const hrs = v.hours * v.weeks, mult = { year: 1, month: 12, '2 weeks': v.weeks / 2, week: v.weeks, day: v.weeks * 5, hour: hrs }[v.per] || 1, y = v.amount * mult;
        return [['Yearly', y, 'money', 1], ['Monthly', y / 12, 'money'], ['Every 2 weeks', div(y, v.weeks / 2), 'money'], ['Weekly', div(y, v.weeks), 'money'], ['Daily (5-day week)', div(y, v.weeks * 5), 'money'], ['Hourly', div(y, hrs), 'money']]; },
      note: 'Before tax. Change the hours and weeks to match your job.' },
    'freelance-rate-calculator': { fields: [['income', 'Take-home pay you want a year', 70000, 'money'], ['costs', 'Business costs a year', 6000, 'money'], ['tax', 'Tax you set aside', 25, 'pct'], ['hours', 'Billable hours a week', 25, 'num'], ['weeksOff', 'Weeks off a year', 6, 'num']],
      calc: (v) => { const need = (v.income + v.costs) / Math.max(0.01, 1 - v.tax / 100), hrs = v.hours * Math.max(0, 52 - v.weeksOff), r = div(need, hrs);
        return [['Hourly rate', r, 'money', 1], ['Day rate (8 hours)', r * 8, 'money'], ['Yearly billing needed', need, 'money'], ['Billable hours a year', hrs, 'num']]; },
      note: 'Billable hours are the ones a client pays for, not admin or finding work.' },
    'mortgage-calculator': { fields: [['price', 'Home price', 500000, 'money'], ['down', 'Down payment', 100000, 'money'], ['rate', 'Interest rate (yearly)', 5, 'pct'], ['years', 'Years', 25, 'num']],
      calc: (v) => { const loan = Math.max(0, v.price - v.down), n = Math.round(v.years * 12), m = payment(loan, v.rate, n);
        return [['Monthly payment', m, 'money', 1], ['Loan amount', loan, 'money'], ['Total interest', m * n - loan, 'money'], ['Total paid', m * n, 'money']]; },
      note: 'Assumes monthly payments and interest compounded monthly. Lenders in some countries, Canada included, compound differently, so their figure can be a little lower. Property tax and insurance are not included.' },
    'revenue-calculator': { fields: [['units', 'Units sold', 250, 'num'], ['price', 'Price per unit', 40, 'money'], ['cost', 'Cost per unit', 15, 'money']],
      calc: (v) => { const r = v.units * v.price, c = v.units * v.cost; return [['Revenue', r, 'money', 1], ['Total cost', c, 'money'], ['Gross profit', r - c, 'money'], ['Gross margin', div(r - c, r) * 100, 'pct']]; } },
    'commission-calculator': { fields: [['sale', 'Sale amount', 2500, 'money'], ['rate', 'Commission rate', 8, 'pct'], ['count', 'Number of sales', 1, 'num'], ['base', 'Base pay (optional)', 0, 'money']],
      calc: (v) => { const one = v.sale * v.rate / 100, all = one * v.count; return [['Commission per sale', one, 'money'], ['Total commission', all, 'money', 1], ['Total with base pay', all + v.base, 'money']]; } },
    'invoice-hours': { fields: [['hours', 'Hours', 12, 'num'], ['minutes', 'Minutes', 30, 'num'], ['rate', 'Hourly rate', 85, 'money'], ['tax', 'Tax', 0, 'pct']],
      calc: (v) => { const t = v.hours + v.minutes / 60, sub = t * v.rate, tax = sub * v.tax / 100; return [['Time in hours', t, 'num'], ['Subtotal', sub, 'money'], ['Tax', tax, 'money'], ['Amount to bill', sub + tax, 'money', 1]]; },
      note: 'To put this on an invoice, open Invoice Generator and use the hours as the quantity.' },
    'conversion-rate-calculator': { fields: [['visitors', 'Visitors or clicks', 4000, 'num'], ['conv', 'Conversions', 120, 'num'], ['spend', 'Spend (optional)', 600, 'money'], ['value', 'Revenue (optional)', 0, 'money']],
      calc: (v) => [['Conversion rate', div(v.conv, v.visitors) * 100, 'pct', 1], ['Cost per conversion', v.spend ? div(v.spend, v.conv) : NaN, 'money'], ['Cost per visitor', v.spend ? div(v.spend, v.visitors) : NaN, 'money'], ['Revenue per visitor', v.value ? div(v.value, v.visitors) : NaN, 'money']] },
    'ctr-calculator': { fields: [['impr', 'Impressions', 50000, 'num'], ['clicks', 'Clicks', 900, 'num'], ['spend', 'Spend (optional)', 450, 'money']],
      calc: (v) => [['Click-through rate', div(v.clicks, v.impr) * 100, 'pct', 1], ['Cost per click', v.spend ? div(v.spend, v.clicks) : NaN, 'money'], ['Cost per 1,000 views', v.spend ? div(v.spend, v.impr) * 1000 : NaN, 'money']] },
    'cpm-calculator': { fields: [['spend', 'Spend', 300, 'money'], ['impr', 'Impressions', 120000, 'num']],
      calc: (v) => [['CPM (cost per 1,000)', div(v.spend, v.impr) * 1000, 'money', 1], ['Cost per impression', div(v.spend, v.impr), 'money'], ['Impressions per 1', div(v.impr, v.spend), 'num']] },
    'cpc-calculator': { fields: [['spend', 'Spend', 300, 'money'], ['clicks', 'Clicks', 750, 'num'], ['impr', 'Impressions (optional)', 0, 'num']],
      calc: (v) => [['Cost per click', div(v.spend, v.clicks), 'money', 1], ['Clicks per 1', div(v.clicks, v.spend), 'num'], ['Click-through rate', v.impr ? div(v.clicks, v.impr) * 100 : NaN, 'pct']] },
    'interest-calculator': { fields: [['principal', 'Starting amount', 10000, 'money'], ['rate', 'Interest rate (yearly)', 5, 'pct'], ['years', 'Years', 10, 'num'], ['comp', 'Compound', 'monthly', 'select:monthly|yearly|quarterly|daily']],
      calc: (v) => { const r = v.rate / 100, simple = v.principal * r * v.years, n = { yearly: 1, quarterly: 4, monthly: 12, daily: 365 }[v.comp] || 12, comp = v.principal * Math.pow(1 + r / n, n * v.years);
        return [['Simple interest', simple, 'money'], ['Total with simple interest', v.principal + simple, 'money'], ['Total with compound interest', comp, 'money', 1], ['Compound interest earned', comp - v.principal, 'money'], ['Extra from compounding', comp - v.principal - simple, 'money']]; } },
  };

  function field(def, val, onInput) {
    const [key, label, , kind] = def;
    let el;
    if (kind.startsWith('select:')) {
      el = h('select', { class: 'input', id: 'bz-' + key }, ...kind.slice(7).split('|').map((o) => h('option', { value: o }, o)));
      el.value = val;
      el.addEventListener('change', onInput);
    } else {
      el = h('input', { class: 'input', id: 'bz-' + key, type: 'text', inputmode: 'decimal', value: String(val) });
      el.addEventListener('input', onInput);
    }
    const unit = kind === 'money' ? ' (' + currency + ')' : kind === 'pct' ? ' (%)' : '';
    return h('div', { class: 'bz-f' }, h('label', { for: 'bz-' + key }, label + unit), el);
  }
  function currencyPicker(onChange) {
    const s = h('select', { class: 'input', id: 'bz-cur', 'aria-label': 'Currency' }, ...CURRENCIES.map((c) => h('option', { value: c }, c)));
    s.value = currency;
    s.addEventListener('change', () => { currency = s.value; store.set('cur', currency); onChange(); });
    return h('div', { class: 'bz-f' }, h('label', { for: 'bz-cur' }, 'Currency'), s);
  }
  function resultBoxes(rows) {
    return h('div', { class: 'bz-res' }, ...rows.map(([l, v, k, main]) => h('div', { class: 'bz-r' + (main ? ' main' : '') }, h('span', null, l), h('b', null, fmt(k, v)))));
  }

  function mountCalc(root, id) {
    const spec = C[id];
    const saved = store.get('calc:' + id, {});
    const v = {};
    spec.fields.forEach((f) => { v[f[0]] = saved[f[0]] != null ? saved[f[0]] : f[2]; });
    let form, out;
    const values = () => { const o = {}; spec.fields.forEach((f) => { o[f[0]] = f[3].startsWith('select:') ? v[f[0]] : num(v[f[0]]); }); return o; };
    const render = () => { PW.clear(out); out.appendChild(resultBoxes(spec.calc(values()))); store.set('calc:' + id, v); };
    const build = () => {
      PW.clear(form);
      const usesMoney = spec.fields.some((f) => f[3] === 'money');
      form.appendChild(h('div', { class: 'bz-grid' }, ...spec.fields.map((f) => field(f, v[f[0]], (e) => { v[f[0]] = e.target.value; render(); })), usesMoney ? currencyPicker(() => { build(); render(); }) : null));
    };
    PW.shell(root, { start: true, stage: false, mode: 'file', onReady(s) {
      form = h('div'); out = h('div');
      s.main.appendChild(h('div', { class: 'out-card' }, form, out, spec.note ? h('p', { class: 'bz-note' }, spec.note) : null));
      const reset = h('button', { type: 'button', class: 'btn btn-soft btn-block' }, PW.icon('rotate-ccw', 16), 'Back to the example numbers');
      reset.addEventListener('click', () => { spec.fields.forEach((f) => { v[f[0]] = f[2]; }); build(); render(); });
      s.panelBody.appendChild(h('div', null, h('p', { class: 'bz-note', style: 'margin-top:0' }, 'Results update as you type. Your numbers stay on this device.'), reset));
      build(); render();
    } });
    return { set(k, val) { v[k] = val; render(); }, results: () => spec.calc(values()), out: () => out };
  }

  /* ---------- Amount in Words ---------- */
  const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  const SCALES = ['', 'thousand', 'million', 'billion', 'trillion'];
  function under1000(n) {
    const out = [];
    if (n >= 100) { out.push(ONES[Math.floor(n / 100)] + ' hundred'); n %= 100; }
    if (n >= 20) { out.push(TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '')); } else if (n > 0) out.push(ONES[n]);
    return out.join(' ');
  }
  function words(n) {
    n = Math.floor(Math.abs(n));
    if (n === 0) return 'zero';
    if (n >= 1e15) return '';
    const parts = [];
    for (let i = 0; n > 0; i++, n = Math.floor(n / 1000)) { const c = n % 1000; if (c) parts.unshift(under1000(c) + (SCALES[i] ? ' ' + SCALES[i] : '')); }
    return parts.join(' ');
  }
  const UNIT = { USD: ['dollar', 'dollars', 'cent', 'cents'], CAD: ['dollar', 'dollars', 'cent', 'cents'], AUD: ['dollar', 'dollars', 'cent', 'cents'], NZD: ['dollar', 'dollars', 'cent', 'cents'], SGD: ['dollar', 'dollars', 'cent', 'cents'], HKD: ['dollar', 'dollars', 'cent', 'cents'], EUR: ['euro', 'euros', 'cent', 'cents'], GBP: ['pound', 'pounds', 'penny', 'pence'], INR: ['rupee', 'rupees', 'paisa', 'paise'], JPY: ['yen', 'yen', '', ''], CNY: ['yuan', 'yuan', 'fen', 'fen'], CHF: ['franc', 'francs', 'centime', 'centimes'], MXN: ['peso', 'pesos', 'centavo', 'centavos'], PHP: ['peso', 'pesos', 'centavo', 'centavos'], ZAR: ['rand', 'rand', 'cent', 'cents'], BRL: ['real', 'reais', 'centavo', 'centavos'] };
  function amountInWords(amount, cur, style) {
    const neg = amount < 0, a = Math.abs(amount), u = UNIT[cur] || [cur, cur, 'cent', 'cents'];
    let whole = Math.floor(a), cents = Math.round((a - whole) * 100);
    if (cents === 100) { whole += 1; cents = 0; }
    const w = words(whole);
    if (!w) return '';
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    let s;
    if (style === 'cheque') s = cap(w) + ' and ' + String(cents).padStart(2, '0') + '/100 ' + u[1];
    else s = cap(w) + ' ' + (whole === 1 ? u[0] : u[1]) + (cents && u[2] ? ' and ' + words(cents) + ' ' + (cents === 1 ? u[2] : u[3]) : '');
    return (neg ? 'Minus ' + s.charAt(0).toLowerCase() + s.slice(1) : s);
  }
  function mountWords(root) {
    const st = { amount: store.get('words:amount', '1234.56'), style: 'cheque' };
    let out, inp, styleSel;
    const render = () => { store.set('words:amount', st.amount); const t = amountInWords(num(st.amount), currency, st.style); out.textContent = t || 'Enter an amount below one quadrillion.'; };
    PW.shell(root, { start: true, stage: false, mode: 'file', onReady(s) {
      inp = h('input', { class: 'input', id: 'bz-amount', type: 'text', inputmode: 'decimal', value: st.amount });
      inp.addEventListener('input', () => { st.amount = inp.value; render(); });
      styleSel = h('select', { class: 'input', id: 'bz-style' }, h('option', { value: 'cheque' }, 'Cheque style (and 56/100)'), h('option', { value: 'spoken' }, 'Spoken (and fifty-six cents)'));
      styleSel.addEventListener('change', () => { st.style = styleSel.value; render(); });
      out = h('div', { class: 'bz-out', style: 'font-family:inherit;font-size:17px' });
      const copy = h('button', { type: 'button', class: 'btn btn-primary' }, PW.icon('copy', 16), 'Copy');
      copy.addEventListener('click', () => copyText(out.textContent));
      s.main.appendChild(h('div', { class: 'out-card' }, h('div', { class: 'bz-grid' }, h('div', { class: 'bz-f' }, h('label', { for: 'bz-amount' }, 'Amount'), inp), h('div', { class: 'bz-f' }, h('label', { for: 'bz-style' }, 'Style'), styleSel), currencyPicker(render)), out, h('div', { class: 'bz-actions' }, copy)));
      s.panelBody.appendChild(h('p', { class: 'bz-note', style: 'margin-top:0' }, 'For writing cheques and contracts. Always check the words match the figure before you sign.'));
      render();
    } });
    return { set(a, style) { st.amount = String(a); if (style) st.style = style; render(); }, text: () => out.textContent };
  }

  /* ---------- UTM Builder ---------- */
  const UTM = [['url', 'Page address', 'https://example.com/sale'], ['utm_source', 'Source (where the click comes from)', 'newsletter'], ['utm_medium', 'Medium (email, cpc, social…)', 'email'], ['utm_campaign', 'Campaign name', 'winter_sale'], ['utm_term', 'Term (paid keywords, optional)', ''], ['utm_content', 'Content (which link or ad, optional)', ''], ['utm_id', 'Campaign ID (optional)', '']];
  function buildUtm(v, lower) {
    let u;
    const raw = String(v.url || '').trim();
    if (!raw) return { error: 'Add the page address first.' };
    try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : 'https://' + raw); } catch (e) { return { error: 'That page address does not look right.' }; }
    UTM.slice(1).forEach(([k]) => { let val = String(v[k] || '').trim(); if (lower) val = val.toLowerCase(); val = val.replace(/\s+/g, '_'); if (val) u.searchParams.set(k, val); else u.searchParams.delete(k); });
    const missing = ['utm_source', 'utm_medium', 'utm_campaign'].filter((k) => !String(v[k] || '').trim());
    return { url: u.toString(), missing };
  }
  function mountUtm(root) {
    const v = Object.assign({}, ...UTM.map(([k, , d]) => ({ [k]: d })), store.get('utm', {}));
    let lower = store.get('utm:lower', true), out, warn;
    const render = () => {
      store.set('utm', v); store.set('utm:lower', lower);
      const r = buildUtm(v, lower);
      out.textContent = r.error || r.url;
      warn.textContent = r.error ? '' : r.missing.length ? 'Usually you fill in source, medium and campaign. Missing: ' + r.missing.map((k) => k.replace('utm_', '')).join(', ') + '.' : '';
    };
    PW.shell(root, { start: true, stage: false, mode: 'file', onReady(s) {
      out = h('div', { class: 'bz-out' }); warn = h('p', { class: 'bz-note' });
      const grid = h('div', { class: 'bz-grid' }, ...UTM.map(([k, l]) => { const el = h('input', { class: 'input', id: 'bz-' + k, type: k === 'url' ? 'url' : 'text', value: v[k], autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' }); el.addEventListener('input', () => { v[k] = el.value; render(); }); return h('div', { class: 'bz-f', style: k === 'url' ? 'grid-column:1/-1' : '' }, h('label', { for: 'bz-' + k }, l), el); }));
      const copy = h('button', { type: 'button', class: 'btn btn-primary' }, PW.icon('copy', 16), 'Copy link');
      copy.addEventListener('click', () => { const r = buildUtm(v, lower); if (r.url) copyText(r.url); });
      const lc = h('input', { type: 'checkbox', id: 'bz-lower' }); lc.checked = lower; lc.addEventListener('change', () => { lower = lc.checked; render(); });
      s.main.appendChild(h('div', { class: 'out-card' }, grid, out, warn, h('div', { class: 'bz-actions' }, copy)));
      s.panelBody.appendChild(h('div', null, h('label', { style: 'display:flex;gap:8px;align-items:center' }, lc, 'Make values lowercase'), h('p', { class: 'bz-note' }, 'Spaces become underscores. Analytics tools treat Email and email as different sources, so lowercase keeps reports tidy.')));
      render();
    } });
    return { set(k, val) { v[k] = val; render(); }, text: () => out.textContent };
  }

  function copyText(t) {
    if (!t) return;
    (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => PW.toast('Copied'), () => PW.toast('Could not copy. Select the text and copy it.', 'error'));
  }

  /* ---------- Documents ----------
   * cols: item columns. 'qty' x 'price' makes the line amount unless the doc has an 'amount' column. */
  const COLS_SALE = [['desc', 'Description', 'text'], ['qty', 'Qty', 'num'], ['price', 'Unit price', 'money']];
  const D = {
    'invoice-generator': { title: 'Invoice', num: 'Invoice no.', prefix: 'INV-', to: 'Bill to', dates: [['date', 'Invoice date'], ['due', 'Due date', 14]], cols: COLS_SALE, notes: 'Payment details and terms', noteText: 'Thank you for your business. Please pay within 14 days.', totals: true, paid: true },
    'receipt-generator': { title: 'Receipt', num: 'Receipt no.', prefix: 'R-', to: 'Received from', dates: [['date', 'Date paid']], cols: COLS_SALE, notes: 'Notes', noteText: 'Paid in full. Thank you!', totals: true, method: true },
    'quote-generator': { title: 'Quote', num: 'Quote no.', prefix: 'Q-', to: 'Prepared for', dates: [['date', 'Date'], ['due', 'Valid until', 30]], cols: COLS_SALE, notes: 'Terms', noteText: 'This quote is valid for 30 days. Prices may change after that.', totals: true },
    'purchase-order': { title: 'Purchase order', num: 'PO no.', prefix: 'PO-', fromLabel: 'Buyer', to: 'Vendor', ship: 'Ship to', dates: [['date', 'Order date'], ['due', 'Deliver by', 21]], cols: COLS_SALE, notes: 'Instructions', noteText: 'Please put the PO number on every invoice and package.', totals: true },
    'proforma-invoice': { title: 'Proforma invoice', num: 'Proforma no.', prefix: 'PF-', to: 'Buyer', ship: 'Ship to', dates: [['date', 'Date'], ['due', 'Valid until', 30]], cols: COLS_SALE, notes: 'Shipping and payment terms', noteText: 'This is not a tax invoice. Goods ship once payment is received.', totals: true },
    'bill-generator': { title: 'Bill', num: 'Bill no.', prefix: 'B-', to: 'Customer', dates: [['date', 'Date']], cols: [['desc', 'Item', 'text'], ['qty', 'Qty', 'num'], ['price', 'Rate', 'money']], notes: 'Notes', noteText: 'Thank you!', totals: true },
    'expense-report': { title: 'Expense report', num: 'Report no.', prefix: 'EXP-', fromLabel: 'Employee', to: 'Submitted to', dates: [['date', 'Date submitted']], cols: [['day', 'Date', 'date'], ['cat', 'Category', 'text'], ['desc', 'Description', 'text'], ['amount', 'Amount', 'money']], notes: 'Purpose of the expenses', noteText: 'Client visit, receipts attached.', totals: true, noTax: false, advance: true },
    'packing-slip': { title: 'Packing slip', num: 'Order no.', prefix: 'SO-', fromLabel: 'Ship from', to: 'Ship to', dates: [['date', 'Ship date']], cols: [['desc', 'Item', 'text'], ['sku', 'SKU', 'text'], ['qty', 'Qty', 'num']], notes: 'Notes', noteText: 'Please check the items against this list.', totals: false },
    'credit-note': { title: 'Credit note', num: 'Credit note no.', prefix: 'CN-', to: 'Customer', ref: 'For invoice no.', dates: [['date', 'Date']], cols: COLS_SALE, notes: 'Reason', noteText: 'Refund for returned items.', totals: true },
  };
  const today = (add) => { const d = new Date(); d.setDate(d.getDate() + (add || 0)); return d.toISOString().slice(0, 10); };
  function sampleDoc(id) {
    const s = D[id], d = { number: s.prefix + '0001', to: 'Northwind Studio\n45 Harbour St\nToronto, ON M5J 2N8', ship: '', ref: '', notes: s.noteText, tax: 13, discount: 0, shipping: 0, paidAmt: 0, advance: 0, method: 'Card' };
    s.dates.forEach(([k, , add]) => { d[k] = today(add); });
    d.items = id === 'expense-report'
      ? [{ day: today(-3), cat: 'Travel', desc: 'Train to Ottawa', amount: 96.5 }, { day: today(-3), cat: 'Meals', desc: 'Lunch with client', amount: 42.8 }, { day: today(-2), cat: 'Hotel', desc: 'One night', amount: 189 }]
      : id === 'packing-slip'
        ? [{ desc: 'Ceramic mug, blue', sku: 'MUG-BL', qty: 4 }, { desc: 'Linen tea towel', sku: 'TT-01', qty: 2 }]
        : [{ desc: 'Website design', qty: 1, price: 1200 }, { desc: 'Extra page', qty: 3, price: 150 }];
    return d;
  }
  function lineAmount(s, it) { return s.cols.some((c) => c[0] === 'amount') ? num(it.amount) : num(it.qty) * num(it.price); }
  function totals(s, d) {
    const sub = d.items.reduce((a, it) => a + lineAmount(s, it), 0);
    const disc = sub * num(d.discount) / 100, taxable = sub - disc, tax = taxable * num(d.tax) / 100, ship = num(d.shipping), total = taxable + tax + ship;
    const out = [['Subtotal', sub]];
    if (disc) out.push(['Discount (' + plain(num(d.discount)) + '%)', -disc]);
    if (num(d.tax)) out.push([(d.taxName || 'Tax') + ' (' + plain(num(d.tax)) + '%)', tax]);
    if (ship) out.push(['Shipping', ship]);
    const grand = [[D.__label(s), total]];
    if (s.paid && num(d.paidAmt)) { out.push([D.__label(s), total], ['Paid', -num(d.paidAmt)]); grand[0] = ['Balance due', total - num(d.paidAmt)]; }
    if (s.advance && num(d.advance)) { out.push(['Total expenses', total], ['Advance received', -num(d.advance)]); grand[0] = ['Amount owed to employee', total - num(d.advance)]; }
    return { rows: out, grand: grand[0], total };
  }
  D.__label = (s) => s.title === 'Credit note' ? 'Total credit' : s.title === 'Receipt' ? 'Total paid' : s.title === 'Expense report' ? 'Total expenses' : 'Total';
  const cellText = (s, c, it) => c[2] === 'money' ? money(num(it[c[0]])) : c[2] === 'num' ? plain(num(it[c[0]])) : String(it[c[0]] == null ? '' : it[c[0]]);

  function meta(s, d) {
    const m = [[s.num, d.number]];
    if (s.ref && d.ref) m.push([s.ref, d.ref]);
    s.dates.forEach(([k, l]) => { if (d[k]) m.push([l, d[k]]); });
    if (s.method && d.method) m.push(['Paid by', d.method]);
    return m;
  }
  function preview(s, d, from) {
    const hasAmt = s.totals;
    const t = hasAmt ? totals(s, d) : null;
    const party = (label, text) => h('div', null, h('div', { class: 'lbl' }, label), h('div', { class: 'bz-pre' }, text || '—'));
    return h('div', { class: 'bz-sheet' },
      h('h2', null, s.title.toUpperCase()),
      h('div', { class: 'two' }, party(s.fromLabel || 'From', from), h('div', null, ...meta(s, d).map(([l, v]) => h('div', null, h('span', { class: 'lbl' }, l + ': '), v)))),
      h('div', { class: 'two' }, party(s.to, d.to), s.ship ? party(s.ship, d.ship || d.to) : h('div')),
      h('table', null, h('thead', null, h('tr', null, ...s.cols.map((c) => h('th', { class: c[2] === 'text' || c[2] === 'date' ? '' : 'n' }, c[1])), hasAmt && !s.cols.some((c) => c[0] === 'amount') ? h('th', { class: 'n' }, 'Amount') : null)),
        h('tbody', null, ...d.items.map((it) => h('tr', null, ...s.cols.map((c) => h('td', { class: c[2] === 'text' || c[2] === 'date' ? '' : 'n' }, cellText(s, c, it))), hasAmt && !s.cols.some((c) => c[0] === 'amount') ? h('td', { class: 'n' }, money(lineAmount(s, it))) : null)))),
      hasAmt ? h('table', { style: 'width:auto;margin-left:auto' }, h('tbody', null, ...t.rows.map(([l, v]) => h('tr', { class: 'tot' }, h('td', null, l), h('td', { class: 'n' }, money(v)))), h('tr', { class: 'grand' }, h('td', null, t.grand[0]), h('td', { class: 'n' }, money(t.grand[1]))))) :
        h('p', null, h('b', null, 'Total items: ' + plain(d.items.reduce((a, it) => a + num(it.qty), 0)))),
      d.notes ? h('div', { style: 'margin-top:14px' }, h('div', { class: 'lbl' }, s.notes), h('div', { class: 'bz-pre' }, d.notes)) : null);
  }

  // pdf-lib's built-in fonts only know Western European letters (WinAnsi).
  const WIN = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
  const safe = (t) => String(t == null ? '' : t).replace(/[  ]/g, ' ').replace(/[^\n\x20-\x7e\xa1-\xff]/g, (ch) => (WIN.includes(ch) ? ch : ch === '₹' ? 'Rs ' : '?'));

  async function makePdf(s, d, from) {
    const L = await PW.lib('pdflib');
    const pdf = await L.PDFDocument.create();
    pdf.setTitle(s.title + ' ' + (d.number || '')); pdf.setProducer('PocketNimbus'); pdf.setCreator('PocketNimbus');
    const font = await pdf.embedFont(L.StandardFonts.Helvetica), bold = await pdf.embedFont(L.StandardFonts.HelveticaBold);
    const W = 595.28, H = 841.89, M = 48, ink = L.rgb(0.12, 0.11, 0.09), grey = L.rgb(0.42, 0.4, 0.36), rule = L.rgb(0.88, 0.86, 0.82);
    let page = pdf.addPage([W, H]), y = H - M;
    const text = (t, x, yy, o) => { o = o || {}; const f = o.bold ? bold : font, sz = o.size || 10; t = safe(t); const w = f.widthOfTextAtSize(t, sz); page.drawText(t, { x: o.right ? x - w : x, y: yy, size: sz, font: f, color: o.color || ink }); return w; };
    const wrap = (t, f, sz, maxW) => {
      const out = [];
      safe(t).split('\n').forEach((para) => {
        let line = '';
        para.split(/\s+/).forEach((w) => { const tryL = line ? line + ' ' + w : w; if (f.widthOfTextAtSize(tryL, sz) <= maxW || !line) line = tryL; else { out.push(line); line = w; } });
        out.push(line);
      });
      return out;
    };
    const need = (hh) => { if (y - hh < M) { page = pdf.addPage([W, H]); y = H - M; } };
    text(s.title.toUpperCase(), M, y - 18, { bold: true, size: 22 });
    y -= 44;
    const colW = (W - 2 * M) / 2;
    const block = (label, body, x, yy) => { text(label.toUpperCase(), x, yy, { size: 8, color: grey }); wrap(body || '-', font, 10, colW - 12).forEach((ln, i) => text(ln, x, yy - 14 - i * 13)); return 14 + wrap(body || '-', font, 10, colW - 12).length * 13; };
    const hA = block(s.fromLabel || 'From', from, M, y);
    let my = y;
    meta(s, d).forEach(([l, v]) => { text(l + ':', M + colW, my, { size: 9, color: grey }); text(v, W - M, my, { right: true, size: 10 }); my -= 14; });
    y -= Math.max(hA, y - my) + 14;
    const hB = block(s.to, d.to, M, y), hC = s.ship ? block(s.ship, d.ship || d.to, M + colW, y) : 0;
    y -= Math.max(hB, hC) + 18;
    // items table
    const hasAmtCol = s.totals && !s.cols.some((c) => c[0] === 'amount');
    const cols = s.cols.map((c) => ({ key: c[0], label: c[1], kind: c[2] })).concat(hasAmtCol ? [{ key: '__amt', label: 'Amount', kind: 'money' }] : []);
    const narrow = { num: 50, money: 85, date: 70 };
    const fixed = cols.filter((c) => c.kind !== 'text').reduce((a, c) => a + narrow[c.kind], 0), texts = cols.filter((c) => c.kind === 'text').length;
    let x = M; cols.forEach((c) => { c.w = c.kind === 'text' ? (W - 2 * M - fixed) / texts : narrow[c.kind]; c.x = x; x += c.w; });
    const head = () => { cols.forEach((c) => text(c.label, c.kind === 'text' || c.kind === 'date' ? c.x : c.x + c.w - 4, y, { bold: true, size: 9, right: !(c.kind === 'text' || c.kind === 'date') })); y -= 8; page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1, color: ink }); y -= 14; };
    head();
    d.items.forEach((it) => {
      const cells = cols.map((c) => (c.key === '__amt' ? money(lineAmount(s, it)) : cellText(s, [c.key, c.label, c.kind], it)));
      const lines = cols.map((c, i) => (c.kind === 'text' ? wrap(cells[i], font, 10, c.w - 8) : [cells[i]]));
      const rows = Math.max(...lines.map((l) => l.length));
      need(rows * 13 + 10);
      if (y === H - M) head();
      cols.forEach((c, i) => lines[i].forEach((ln, j) => text(ln, c.kind === 'text' || c.kind === 'date' ? c.x : c.x + c.w - 4, y - j * 13, { right: !(c.kind === 'text' || c.kind === 'date') })));
      y -= rows * 13 - 4;
      page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.5, color: rule });
      y -= 14;
    });
    y -= 6;
    if (s.totals) {
      const t = totals(s, d);
      need((t.rows.length + 2) * 15 + 10);
      t.rows.forEach(([l, v]) => { text(l, W - M - 200, y, { color: grey }); text(money(v), W - M, y, { right: true }); y -= 15; });
      page.drawLine({ start: { x: W - M - 200, y: y + 9 }, end: { x: W - M, y: y + 9 }, thickness: 1.2, color: ink });
      y -= 4;
      text(t.grand[0], W - M - 200, y, { bold: true, size: 12 }); text(money(t.grand[1]), W - M, y, { bold: true, size: 12, right: true });
      y -= 26;
    } else {
      need(30); text('Total items: ' + plain(d.items.reduce((a, it) => a + num(it.qty), 0)), M, y, { bold: true }); y -= 26;
    }
    if (d.notes) {
      const ls = wrap(d.notes, font, 10, W - 2 * M);
      need(ls.length * 13 + 20);
      text(s.notes.toUpperCase(), M, y, { size: 8, color: grey }); y -= 14;
      ls.forEach((ln) => { need(13); text(ln, M, y); y -= 13; });
    }
    if (s.title === 'Packing slip' || s.method) { /* nothing extra */ }
    return pdf.save();
  }

  function mountDoc(root, id) {
    const s = D[id];
    let d = store.get('doc:' + id, null) || sampleDoc(id);
    let from = store.get('from:' + (s.fromLabel === 'Employee' ? 'emp' : 'biz'), 'Your Business Name\n123 Main St\nYour City\nyou@example.com');
    let form, prev;
    const save = () => { store.set('doc:' + id, d); store.set('from:' + (s.fromLabel === 'Employee' ? 'emp' : 'biz'), from); };
    const render = () => { save(); PW.clear(prev); prev.appendChild(preview(s, d, from)); };
    const inp = (label, val, set, o) => {
      o = o || {};
      const el = o.area ? h('textarea', { class: 'input', 'aria-label': label }) : h('input', { class: 'input', type: o.type || 'text', inputmode: o.num ? 'decimal' : null, 'aria-label': label });
      el.value = val == null ? '' : val;
      el.addEventListener('input', () => { set(el.value); render(); });
      return h('div', { class: 'bz-f', style: o.wide ? 'grid-column:1/-1' : '' }, h('label', null, label), el);
    };
    const itemsTable = () => {
      const tb = h('tbody');
      d.items.forEach((it, i) => {
        const x = h('button', { type: 'button', class: 'btn btn-ghost btn-sm bz-row-x', 'aria-label': 'Remove line ' + (i + 1) }, PW.icon('x', 15));
        x.addEventListener('click', () => { d.items.splice(i, 1); build(); render(); });
        tb.appendChild(h('tr', null, ...s.cols.map((c) => {
          const el = h('input', { class: 'input', type: c[2] === 'date' ? 'date' : 'text', inputmode: c[2] === 'text' || c[2] === 'date' ? null : 'decimal', placeholder: c[1], 'aria-label': c[1] + ' ' + (i + 1) });
          el.value = it[c[0]] == null ? '' : it[c[0]];
          el.addEventListener('input', () => { it[c[0]] = el.value; render(); });
          return h('td', { style: c[2] === 'text' ? '' : 'width:' + (c[2] === 'date' ? 140 : 90) + 'px' }, el);
        }), h('td', { style: 'width:34px' }, x)));
      });
      const add = h('button', { type: 'button', class: 'btn btn-soft btn-sm' }, PW.icon('plus', 15), 'Add a line');
      add.addEventListener('click', () => { d.items.push({}); build(); render(); });
      const thead = h('thead', null, h('tr', null, ...s.cols.map((c) => h('th', { style: 'text-align:left;font-size:12px;font-weight:500;color:var(--muted);padding:0 3px' }, c[1])), h('th')));
      return h('div', { class: 'bz-f', style: 'grid-column:1/-1' }, h('label', null, 'Lines'), h('div', { style: 'overflow-x:auto' }, h('table', { class: 'bz-items' }, thead, tb)), add);
    };
    const build = () => {
      PW.clear(form);
      const g = h('div', { class: 'bz-grid' },
        inp(s.fromLabel ? s.fromLabel + ' (remembered)' : 'Your details (remembered)', from, (v) => { from = v; }, { area: true }),
        inp(s.to, d.to, (v) => { d.to = v; }, { area: true }),
        s.ship ? inp(s.ship + ' (blank = same)', d.ship, (v) => { d.ship = v; }, { area: true }) : null,
        inp(s.num, d.number, (v) => { d.number = v; }),
        s.ref ? inp(s.ref, d.ref, (v) => { d.ref = v; }) : null,
        ...s.dates.map(([k, l]) => inp(l, d[k], (v) => { d[k] = v; }, { type: 'date' })),
        s.method ? inp('Paid by', d.method, (v) => { d.method = v; }) : null,
        s.totals ? currencyPicker(render) : null,
        itemsTable(),
        s.totals ? inp('Discount (%)', d.discount, (v) => { d.discount = v; }, { num: true }) : null,
        s.totals ? inp('Tax rate (%)', d.tax, (v) => { d.tax = v; }, { num: true }) : null,
        s.totals ? inp('Tax name', d.taxName || 'Tax', (v) => { d.taxName = v; }) : null,
        s.totals && s.cols === COLS_SALE ? inp('Shipping', d.shipping, (v) => { d.shipping = v; }, { num: true }) : null,
        s.paid ? inp('Already paid', d.paidAmt, (v) => { d.paidAmt = v; }, { num: true }) : null,
        s.advance ? inp('Advance received', d.advance, (v) => { d.advance = v; }, { num: true }) : null,
        inp(s.notes, d.notes, (v) => { d.notes = v; }, { area: true, wide: true }));
      form.appendChild(g);
    };
    const api = {
      async pdfBytes() { return makePdf(s, d, from); },
      async download() {
        try { const bytes = await makePdf(s, d, from); const name = (s.title + ' ' + (d.number || '')).trim().replace(/[^\w.-]+/g, '-').toLowerCase() + '.pdf'; PW.download(new Blob([bytes], { type: 'application/pdf' }), name); return { bytes, name }; }
        catch (e) { PW.toast('Could not make the PDF: ' + e.message, 'error'); throw e; }
      },
      get d() { return d; }, set from(v) { from = v; }, render, build, totals: () => totals(s, d), preview: () => prev,
    };
    PW.shell(root, { start: true, stage: false, mode: 'file', onReady(sh) {
      form = h('div'); prev = h('div');
      sh.main.appendChild(h('div', { class: 'out-card' }, form));
      sh.main.appendChild(h('div', { class: 'out-card', style: 'margin-top:14px' }, h('h3', { style: 'margin:0 0 10px' }, 'Preview'), prev));
      const dl = h('button', { type: 'button', class: 'btn btn-primary btn-block btn-download' }, PW.icon('download', 18), h('span', null, 'Download PDF'));
      dl.addEventListener('click', () => api.download().catch(() => {}));
      const fresh = h('button', { type: 'button', class: 'btn btn-soft btn-block', style: 'margin-top:8px' }, PW.icon('file-plus', 16), 'Start a new one');
      fresh.addEventListener('click', () => {
        const n = String(d.number || '').match(/^(.*?)(\d+)$/);
        const next = sampleDoc(id); next.items = [{}]; next.to = ''; next.number = n ? n[1] + String(+n[2] + 1).padStart(n[2].length, '0') : next.number; next.tax = d.tax; next.taxName = d.taxName; next.notes = d.notes;
        d = next; build(); render();
      });
      sh.panelBody.appendChild(h('div', null, dl, fresh, h('p', { class: 'bz-note' }, 'Your details, currency and the last ' + s.title.toLowerCase() + ' are kept on this device only. The PDF uses a standard font, so letters outside Western European alphabets show as ?.')));
      build(); render();
    } });
    return api;
  }

  PW.bizKit = { C, D, pdf: (id, d, from) => makePdf(D[id], d, from), calc: mountCalc, doc: mountDoc, words: mountWords, utm: mountUtm, amountInWords, buildUtm, money, num, totals: (id, d) => totals(D[id], d), sampleDoc, safe, payment };
})(window.PW);
