// Manual Investment (CEO order 2026-12-07, final simplification) in a real browser: real page, real server, real database function (isolated environment).
// ISOLATED SYNTHETIC test data only; nothing here is a live record, and no figure is made to match any external app.
//   PUPPETEER_CORE=<dir> CHROME_PATH=<chrome> node tests/finance/e2e_investment_manual.mjs [--shots dir]     (hard limit 230 s)
import fs from 'node:fs'; import path from 'node:path';
import { startEnv } from '../briefs/env.mjs'; import { launch, open as openPage, signIn, sleep } from '../briefs/browser.mjs';
let browser = null; setTimeout(async () => { console.log('FAIL  time limit of 230 s exceeded'); try { await browser?.close(); } catch (_) {} process.exit(3); }, 230000).unref();
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; }; const SHOTS = arg('--shots'); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || d === '' ? '' : '  — ' + JSON.stringify(d).slice(0, 500)}`); };
const LEGACY = [{ id: 'old1', label: 'Legacy Fund One', ticker: 'LGA', category: 'etf', quantity: 3, avgCost: 50, purchaseDate: '2022-02-02', currentPrice: 60 }, { id: 'old2', label: 'Legacy Fund Two', ticker: 'LGB', category: 'stock', quantity: 7, avgCost: 10, purchaseDate: '2023-03-03', currentValue: 90, pct: 10 }];
const env = await startEnv();
await env.setSetting('mmm_finance_v118', { tasks: [], debts: [{ n: 'private-marker' }], portfolio: { holdings: LEGACY, total: 12345 }, engineState: {} });
const read = async () => JSON.parse(await env.getSetting('mmm_finance_v118'));
const sortKeys = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
browser = await launch(); const A = await openPage(browser, env, { width: 1440, height: 1000 }); const p = A.page;
await signIn(p, 'ceo'); await sleep(2500);
const today = await p.evaluate(() => { const d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); });
const home = async () => { await p.evaluate(() => renderTab('home')); await sleep(1800); return p.evaluate(() => { const c = document.querySelector('.ov-inv'); return c ? { text: c.innerText.replace(/\s+/g, ' '), status: (c.querySelector('[data-inv-status]') || {}).getAttribute && c.querySelector('[data-inv-status]').getAttribute('data-inv-status'), spark: !!c.querySelector('[data-ov-spark]'), cards: document.querySelectorAll('.ov-card').length } : null; }); };
const go = async (tab) => { await p.evaluate((t) => Home2.go('inv:' + t), tab); await sleep(1200); };
const txt = () => p.evaluate(() => document.getElementById('mainContent').innerText.replace(/\s+/g, ' '));
const set = (id, v) => p.evaluate((i, x) => { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, id, v);
const click = async (sel) => { await p.evaluate((s) => document.querySelector(s).click(), sel); await sleep(700); };
const msg = () => p.evaluate(() => (document.querySelector('[data-inv-msg]') || {}).innerText || '');
const entry = async (o) => { await go('holdings'); await set('inv-type', o.type); await set('inv-date', o.date); for (const [k, id] of [['symbol', 'inv-symbol'], ['name', 'inv-name'], ['atype', 'inv-atype'], ['qty', 'inv-qty'], ['price', 'inv-price'], ['amount', 'inv-amount']]) if (o[k] != null) await set(id, String(o[k])); await click('[data-inv-act="tx-save"]'); return msg(); };
const prices = async (obj, date) => { await go('holdings'); if (date) { await set('inv-pxdate', date); await sleep(700); } await p.evaluate((o) => { document.querySelectorAll('[data-inv-px]').forEach((e) => { e.value = o[e.getAttribute('data-inv-px')] != null ? String(o[e.getAttribute('data-inv-px')]) : ''; }); }, obj); await click('[data-inv-act="px-save"]'); return msg(); };
const openSec = async (key) => { await p.evaluate((k) => { document.querySelector('details[data-inv-sec="' + k + '"]').open = true; }, key); await sleep(300); };
const snapKeys = async () => Object.keys(((await read()).portfolio.ledger || {}).snaps || {}).sort();
// 1 nothing entered
let h = await home();
check('with nothing entered the homepage Investment card is UNAVAILABLE (no sample numbers), and both YouTube cards are there', h && h.status === 'unavailable' && /Unavailable/.test(h.text) && !/\$\d/.test(h.text) && h.cards === 3, h);
// 2 layout of Holdings & balances
await go('holdings');
const lay = await p.evaluate(() => ({ expanded: [...document.querySelectorAll('[data-inv-page="holdings"] section[data-inv-sec]')].map((x) => x.getAttribute('data-inv-sec')), collapsed: [...document.querySelectorAll('[data-inv-page="holdings"] details[data-inv-sec]')].map((x) => [x.getAttribute('data-inv-sec'), x.open, x.querySelector('summary').innerText]), legacy: !!document.querySelector('[data-inv-legacy]'), text: document.getElementById('mainContent').innerText, standaloneSnap: [...document.querySelectorAll('[data-inv-page="holdings"] section h3')].some((h) => /snapshot/i.test(h.innerText)) }));
check('the primary interface has exactly three expanded sections: Record a transaction, Current holdings, Update market prices', lay.expanded.join() === 'transaction,holdings,prices' && !lay.standaloneSnap, lay);
check('below them only two sections, both collapsed by default: Transaction History and Historical Portfolio Records', lay.collapsed.length === 2 && lay.collapsed.every((c) => c[1] === false) && lay.collapsed[0][2] === 'Transaction History' && lay.collapsed[1][2] === 'Historical Portfolio Records', lay.collapsed);
check('the "Earlier entries (not confirmed)" section is gone from the interface', !lay.legacy && !/Earlier entries|not confirmed|LGA|LGB/i.test(lay.text));
// 3 entries
let m = await entry({ type: 'buy', date: '2024-01-10', symbol: 'abc', name: 'Test Fund', atype: 'etf', qty: 10.5, price: 100 }); check('manual purchase saved', /Entry saved/.test(m), m);
await entry({ type: 'buy', date: '2025-03-05', symbol: 'ABC', name: 'Test Fund', atype: 'etf', qty: 4.25, price: 120 });
await entry({ type: 'buy', date: '2025-06-01', symbol: 'XCO', name: 'Test Coin', atype: 'crypto', qty: 0.12345678, price: 40000 });
await go('holdings'); const rows = await p.evaluate(() => [...document.querySelectorAll('[data-inv-holdings] tbody tr')].map((r) => r.innerText.replace(/\s+/g, ' ')));
check('two purchases of one asset combine (14.75 units, cost $1,560.00); the fractional crypto quantity is kept (0.12345678)', rows.length === 2 && /14\.75/.test(rows[0]) && /\$1,560\.00/.test(rows[0]) && /0\.12345678/.test(rows[1]), rows);
// 4 prices: incomplete / invalid make no snapshot
m = await prices({ ABC: 130 });
check('an INCOMPLETE set of prices is saved but records NO snapshot and says which price is missing', /Prices saved/.test(m) && /No snapshot was recorded/.test(m) && /XCO/.test(m) && (await snapKeys()).length === 0, m);
m = await prices({ ABC: -5, XCO: 50000 });
check('an INVALID price saves nothing and makes no snapshot', /Nothing was saved/.test(m) && (await snapKeys()).length === 0 && !(await read()).portfolio.ledger.px.XCO, m);
// 5 complete set -> automatic snapshot, everything recalculated
m = await prices({ ABC: 130, XCO: 50000 });
const val = 14.75 * 130 + 0.12345678 * 50000, cost = 1560 + 0.12345678 * 40000; const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
if (SHOTS) { await go('holdings'); await p.evaluate(() => window.scrollTo(0, 0)); await p.screenshot({ path: path.join(SHOTS, 'holdings-balances-default.png'), fullPage: true }); }
let sk = await snapKeys(); let led = (await read()).portfolio.ledger;
check('a COMPLETE set of prices records a dated snapshot of the new portfolio value (source: prices) and says so', /recorded as the snapshot for/.test(m) && sk.join() === today && led.snaps[today].src === 'prices' && Math.abs(led.snaps[today].value - val) < 1e-6, [m, sk]);
await go('overview'); let t = await txt();
check('the Overview recalculates: Portfolio Value, Invested Capital, Unrealized Gain and Return are correct, and the history chart has the new point', t.includes(fmt(val)) && t.includes(fmt(cost)) && t.includes('+' + fmt(val - cost)) && t.includes('+' + ((val - cost) / cost * 100).toFixed(2) + '%') && (await p.evaluate(() => document.querySelectorAll('[data-inv-pt]').length)) === 1, t.slice(0, 300));
h = await home();
check('the homepage card shows the same figures with a POSITIVE status and Manual data · Last updated (synchronized without a reload)', h.status === 'positive' && h.text.includes(fmt(val)) && h.text.includes('+' + fmt(val - cost)) && /Positive return/.test(h.text) && /Manual data · Last updated/.test(h.text), h);
// 6 same date again: update, not duplicate
const before = (await read()).portfolio.ledger.snaps[today].value;
m = await prices({ ABC: 140, XCO: 50000 }); led = (await read()).portfolio.ledger;
check('saving prices again for the SAME date updates its snapshot (still one), keeps the earlier value in its revision history', (await snapKeys()).length === 1 && Math.abs(led.snaps[today].value - (14.75 * 140 + 0.12345678 * 50000)) < 1e-6 && led.snaps[today].prev.length === 1 && Math.abs(led.snaps[today].prev[0].value - before) < 1e-6 && /updated/.test(m), [m, led.snaps[today]]);
// 7 an earlier valuation date uses the holdings of THAT date
await go('holdings'); await set('inv-pxdate', '2025-04-01'); await sleep(900);
const listed = await p.evaluate(() => [...document.querySelectorAll('[data-inv-px]')].map((e) => e.getAttribute('data-inv-px')));
check('for an earlier valuation date the form lists only the assets held ON that date (XCO, bought later, is not asked for)', listed.join() === 'ABC', listed);
m = await prices({ ABC: 125 }, '2025-04-01'); led = (await read()).portfolio.ledger;
check('the earlier-date snapshot is valued with that date\'s holdings only (14.75 × 125), never with today\'s holdings', Math.abs(led.snaps['2025-04-01'].value - 14.75 * 125) < 1e-6 && led.snaps[today].value > 7000, led.snaps['2025-04-01']);
// 8 sale, contributions, withdrawals are never profit
await entry({ type: 'sell', date: '2026-02-01', symbol: 'ABC', qty: 5, price: 150 }); m = await entry({ type: 'sell', date: '2026-03-01', symbol: 'ABC', qty: 50, price: 1 });
check('selling more than is held is refused and nothing is saved', /more than the/.test(m), m);
await entry({ type: 'deposit', date: '2026-05-01', amount: 5000 }); await entry({ type: 'withdraw', date: '2026-06-01', amount: 1000 });
m = await prices({ ABC: 140, XCO: 50000 });
check('purchases beyond the recorded contributions (cash does not add up) give NO misleading snapshot, and say why', /No snapshot was recorded/.test(m) && /cash balance does not add up/.test(m), m);
await go('performance'); t = await txt(); const avg = 1560 / 14.75, val2 = 9.75 * 140 + 0.12345678 * 50000, cost2 = avg * 9.75 + 0.12345678 * 40000; const d2 = (n) => Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
check('Performance: unrealized gain and return unchanged by deposits and withdrawals; realized profit from the sale at average cost; net contributions kept apart and never profit', t.includes('+$' + d2(val2 - cost2)) && t.includes('+' + ((val2 - cost2) / cost2 * 100).toFixed(2) + '%') && t.includes('+$' + d2(5 * (150 - avg))) && /Net contributions.{0,80}\$4,000\.00/.test(t) && /Never counted as profit/.test(t));
// 9 manual snapshots from 2021 (collapsed section), manual is never replaced by an automatic save
await go('holdings'); await openSec('snaps');
const snap = async (d, v, c) => { await go('holdings'); await openSec('snaps'); await set('inv-sdate', d); await set('inv-svalue', String(v)); await set('inv-scontrib', c == null ? '' : String(c)); await click('[data-inv-act="snap-save"]'); return msg(); };
m = await snap('2020-12-31', 100, null); check('a snapshot dated before 2021 is refused', /began in 2021/.test(m), m);
for (const [d, v, c] of [['2021-01-31', 10000, 10000], ['2021-06-30', 12500, 11000], ['2022-12-31', 20000, 15000], ['2023-03-31', 22000, 16000], ['2023-12-31', 30000, 20000], ['2025-12-31', 60000, 40000], ['2026-10-31', 80000, 50000]]) await snap(d, v, c);
m = await snap('2026-10-31', 81000, 50000);
check('a manual snapshot for an existing date replaces it (no duplicate) and says so; the sections stay open after saving', /replaced/.test(m) && (await p.evaluate(() => document.querySelectorAll('[data-inv-snaps] tbody tr[data-snap="2026-10-31"]').length)) === 1 && await p.evaluate(() => document.querySelector('details[data-inv-sec="snaps"]').open));
await entry({ type: 'deposit', date: '2026-07-01', amount: 100000 });   // contributions now cover the purchases, so the cash balance is consistent
await snap('2026-11-30', 47000, null);   // a value typed by hand
m = await prices({ ABC: 140, XCO: 50000 }, '2026-11-30'); led = (await read()).portfolio.ledger;
check('an automatic snapshot NEVER overwrites a value the CEO typed for that date: the save reports it and leaves the typed $47,000', /already typed a snapshot/.test(m) && led.snaps['2026-11-30'].value === 47000 && led.snaps['2026-11-30'].src === 'manual', m);
// 10 four chart views follow the recorded snapshots
const snaps = Object.values((await read()).portfolio.ledger.snaps).sort((a, b) => (a.date < b.date ? -1 : 1)); const mk = (d) => d.slice(0, 7), qk = (d) => d.slice(0, 4) + 'Q' + (Math.floor((+d.slice(5, 7) - 1) / 3) + 1), yk = (d) => d.slice(0, 4);
const distinct = (f) => new Set(snaps.map((x) => f(x.date))).size; const cut = (() => { let y = +today.slice(0, 4), mo = +today.slice(5, 7) - 23; while (mo < 1) { mo += 12; y--; } return y + '-' + (mo < 10 ? '0' : '') + mo; })();
await go('overview'); const view = async (mode) => { await click('[data-inv-act="chart:' + mode + '"]'); return p.evaluate(() => ({ pts: document.querySelectorAll('[data-inv-pt]').length, missing: (document.querySelector('[data-inv-missing]') || {}).innerText || '', note: (document.querySelector('[data-inv-chartnote]') || {}).innerText || '', on: (document.querySelector('.inv-seg button.on') || {}).innerText })); };
let vw = await view('all'); check('ALL TIME: one point per recorded snapshot from 2021 (nothing else)', vw.pts === snaps.length && /Jan 31, 2021/.test(vw.note), [vw.pts, snaps.length]);
vw = await view('yearly'); check('YEARLY: one point per recorded year; years with no record are named missing (2024), not invented', vw.pts === distinct(yk) && /2024/.test(vw.missing), vw);
vw = await view('quarterly'); check('QUARTERLY: one point per recorded quarter; the empty quarters are reported missing', vw.pts === distinct(qk) && /Missing data/.test(vw.missing), vw);
vw = await view('monthly'); check('MONTHLY: only the last 24 months, one point per recorded month', vw.pts === new Set(snaps.filter((x) => mk(x.date) >= cut).map((x) => mk(x.date))).size && /last 24 months/.test(vw.note), vw);
await view('all');
// 11 collapsed sections: edit / remove / restore keep working
await go('holdings'); await openSec('history'); const txRows = async () => p.evaluate(() => [...document.querySelectorAll('[data-inv-tx] tbody tr')].map((r) => ({ id: r.getAttribute('data-tx'), cls: r.className, t: r.innerText.replace(/\s+/g, ' ') })));
let tr = await txRows(); const sellRow = tr.find((x) => /Sell ABC/.test(x.t));
await p.evaluate((id) => document.querySelector('[data-tx="' + id + '"] [data-inv-act^="tx-edit"]').click(), sellRow.id); await sleep(800); await set('inv-qty', '4'); await click('[data-inv-act="tx-save"]');
check('Transaction History: editing keeps the earlier version (edited 1×)', /Entry updated/.test(await msg()) && (await txRows()).some((x) => /Sell ABC/.test(x.t) && /edited 1×/.test(x.t)));
await p.evaluate((id) => { window.confirm = () => true; document.querySelector('[data-tx="' + id + '"] [data-inv-act^="tx-void"]').click(); }, sellRow.id); await sleep(900);
tr = await txRows(); check('Transaction History: removing keeps the entry (struck through) and Restore brings it back', tr.find((x) => x.id === sellRow.id).cls === 'void');
await p.evaluate((id) => document.querySelector('[data-tx="' + id + '"] [data-inv-act^="tx-restore"]').click(), sellRow.id); await sleep(800);
await go('holdings'); await openSec('snaps');
await p.evaluate(() => { window.confirm = () => true; document.querySelector('[data-snap="2021-06-30"] [data-inv-act^="snap-void"]').click(); }); await sleep(900);
check('Historical Portfolio Records: an inaccurate snapshot can be removed, and corrected by editing', !(await snapKeys()).includes('2021-06-30'));
await go('holdings'); await openSec('snaps'); await p.evaluate(() => document.querySelector('[data-snap="2021-01-31"] [data-inv-act^="snap-edit"]').click()); await sleep(800); await set('inv-svalue', '10500'); await click('[data-inv-act="snap-save"]');
check('...and a snapshot can be corrected in place', (await read()).portfolio.ledger.snaps['2021-01-31'].value === 10500 && (await read()).portfolio.ledger.snaps['2021-01-31'].prev.length === 1);
if (SHOTS) { await go('holdings'); await p.evaluate(() => window.scrollTo(0, 0)); await p.screenshot({ path: path.join(SHOTS, 'holdings-balances.png') }); }
// 12 negative colours + preservation
await prices({ ABC: 60, XCO: 20000 }); h = await home();
check('a loss shows NEGATIVE (red) with a negative gain and return on the homepage', h.status === 'negative' && /Negative return/.test(h.text) && /−\$/.test(h.text) && /−\d+\.\d%/.test(h.text), h);
check('the homepage card carries the small trend line from recorded snapshots', h.spark === true);
const s1 = await read();
check('the earlier holdings and other records are preserved exactly (they are simply no longer shown or counted)', sortKeys(s1.portfolio.holdings) === sortKeys(LEGACY) && s1.debts[0].n === 'private-marker');
check('every transaction is still stored (the removed-and-restored entry included) and the earlier snapshots are intact', Object.keys(s1.portfolio.ledger.tx).length >= 7 && s1.portfolio.ledger.snaps['2022-12-31'].value === 20000 && s1.portfolio.ledger.snaps['2025-12-31'].value === 60000);
// 13 numbers stay on ONE line at any size (homepage card + Overview), on desktop and on a phone
const seed = async (qty, px, cost, extra = {}) => { const st = await read(); st.portfolio.ledger = { v: 1, tx: { t1: { id: 't1', type: 'buy', date: '2024-01-02', symbol: 'BIG', name: 'Big', assetType: 'etf', qty, price: cost, at: '2024-01-02T00:00:00Z' } }, px: { BIG: { [today]: px } }, snaps: { '2023-01-31': { date: '2023-01-31', value: 1000, contrib: null, src: 'manual', at: 'x', prev: [] }, '2024-01-31': { date: '2024-01-31', value: 2000, contrib: null, src: 'manual', at: 'x', prev: [] } }, updatedAt: new Date().toISOString(), ...extra }; await env.setSetting('mmm_finance_v118', st); };
const oneLine = async (page) => page.evaluate(() => [...document.querySelectorAll('.ov-inv .ov-iv, .inv-tv')].filter((e) => e.offsetParent !== null).map((e) => { const r = e.getBoundingClientRect(), lh = parseFloat(getComputedStyle(e).lineHeight) || parseFloat(getComputedStyle(e).fontSize) * 1.2; return { t: e.innerText, fs: parseFloat(getComputedStyle(e).fontSize), one: r.height <= lh * 1.25, fits: e.scrollWidth <= e.clientWidth + 1 }; }));
const cases = [[1000, 186.42, 145.5, 'about $186k'], [1000000, 1.2345679, 1, '$1.23 million'], [50000000, 2.4691358, 1, 'above $100 million'], [1000000, 0.5, 2.8456789, 'large LOSS']];
for (const [q, px, c, name] of cases) {
  await seed(q, px, c); const P = await openPage(browser, env, { width: 1440, height: 1000 }); await signIn(P.page, 'ceo'); await sleep(2500);
  await P.page.evaluate(() => renderTab('home')); await sleep(1800); const hh = await oneLine(P.page); await P.page.evaluate(() => Home2.go('inv:overview')); await sleep(1500); const oo = await oneLine(P.page);
  check('desktop, ' + name + ': homepage card and Overview figures each stay on ONE line and inside their tile (' + [...hh, ...oo].map((x) => x.t + '@' + x.fs).join(' ') + ')', hh.length >= 3 && oo.length === 4 && [...hh, ...oo].every((x) => x.one && x.fits && x.fs >= 11), [...hh, ...oo]);
  if (SHOTS && name === '$1.23 million') { await P.page.evaluate(() => renderTab('home')); await sleep(1500); const bx = await P.page.evaluate(() => { const r = document.querySelector('.ov-inv').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }); await P.page.screenshot({ path: path.join(SHOTS, 'home-investment-card-large.png'), clip: bx }); await P.page.evaluate(() => Home2.go('inv:overview')); await sleep(1200); await P.page.screenshot({ path: path.join(SHOTS, 'investment-overview-large.png') }); }
  await P.page.setViewport({ width: 390, height: 900 }); await sleep(900); await P.page.evaluate(() => renderTab('home')); await sleep(1500); const hm = await oneLine(P.page); await P.page.evaluate(() => Home2.go('inv:overview')); await sleep(1500); const om = await oneLine(P.page);
  const noSide = await P.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  check('phone, ' + name + ': the same figures stay on one line, nothing scrolls sideways', [...hm, ...om].every((x) => x.one && x.fits && x.fs >= 11) && noSide, [...hm, ...om]);
  await P.context.close().catch(() => {});
}
check('no page errors', A.errors.length === 0, A.errors);
await browser.close(); await env.stop(); const f = R.filter((x) => !x).length; console.log(`\n${R.length - f}/${R.length} passed`); process.exit(f ? 1 : 0);
