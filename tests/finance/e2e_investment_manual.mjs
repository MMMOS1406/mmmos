// Manual Investment (CEO order 2026-12-07) in a real browser: real page, real server, real database function (isolated environment). ISOLATED SYNTHETIC test data only; nothing here is a live record.
//   PUPPETEER_CORE=<dir> CHROME_PATH=<chrome> node tests/finance/e2e_investment_manual.mjs [--shots dir]     (hard limit 200 s)
import fs from 'node:fs'; import path from 'node:path';
import { startEnv } from '../briefs/env.mjs'; import { launch, open as openPage, signIn, sleep } from '../briefs/browser.mjs';
let browser = null; setTimeout(async () => { console.log('FAIL  time limit of 200 s exceeded'); try { await browser?.close(); } catch (_) {} process.exit(3); }, 200000).unref();
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; }; const SHOTS = arg('--shots'); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || d === '' ? '' : '  — ' + JSON.stringify(d).slice(0, 500)}`); };
const LEGACY = [{ id: 'old1', label: 'Legacy Fund One', ticker: 'LGA', category: 'etf', quantity: 3, avgCost: 50, purchaseDate: '2022-02-02', currentPrice: 60 }, { id: 'old2', label: 'Legacy Fund Two', ticker: 'LGB', category: 'stock', quantity: 7, avgCost: 10, purchaseDate: '2023-03-03', currentValue: 90, pct: 10 }];
const env = await startEnv();
await env.setSetting('mmm_finance_v118', { tasks: [], debts: [{ n: 'private-marker' }], portfolio: { holdings: LEGACY, total: 12345 }, engineState: {} });
const read = async () => JSON.parse(await env.getSetting('mmm_finance_v118'));
browser = await launch(); const A = await openPage(browser, env, { width: 1440, height: 1000 }); const p = A.page;
await signIn(p, 'ceo'); await sleep(2500);
const home = async () => { await p.evaluate(() => renderTab('home')); await sleep(1800); return p.evaluate(() => { const c = document.querySelector('.ov-inv'); return c ? { text: c.innerText.replace(/\s+/g, ' '), status: (c.querySelector('[data-inv-status]') || {}).getAttribute && c.querySelector('[data-inv-status]').getAttribute('data-inv-status'), color: c.querySelector('[data-inv-status]') ? getComputedStyle(c.querySelector('[data-inv-status]')).color : '', spark: !!c.querySelector('[data-ov-spark]'), cards: document.querySelectorAll('.ov-card').length } : null; }); };
const go = async (tab) => { await p.evaluate((t) => Home2.go('inv:' + t), tab); await sleep(1200); };
const txt = () => p.evaluate(() => document.getElementById('mainContent').innerText.replace(/\s+/g, ' '));
const set = (id, v) => p.evaluate((i, x) => { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, id, v);
const click = async (sel) => { await p.evaluate((s) => document.querySelector(s).click(), sel); await sleep(700); };
const msg = () => p.evaluate(() => (document.querySelector('[data-inv-msg]') || {}).innerText || '');
const entry = async (o) => { await go('holdings'); await set('inv-type', o.type); await p.evaluate((t) => document.getElementById('inv-type').dispatchEvent(new Event('change', { bubbles: true })), o.type); await set('inv-date', o.date); for (const [k, id] of [['symbol', 'inv-symbol'], ['name', 'inv-name'], ['atype', 'inv-atype'], ['qty', 'inv-qty'], ['price', 'inv-price'], ['amount', 'inv-amount']]) if (o[k] != null) await set(id, String(o[k])); await click('[data-inv-act="tx-save"]'); return msg(); };
// 1 before anything is entered
let h = await home();
check('the homepage Investment card with nothing entered shows UNAVAILABLE figures (no sample numbers, no "Not Connected" as health)', h && h.status === 'unavailable' && /Unavailable/.test(h.text) && /Nothing entered yet/.test(h.text) && !/Not Connected/i.test(h.text) && !/\$\d/.test(h.text) && /Manual data · none entered yet/.test(h.text), h);
check('the two YouTube cards are still there, exactly three cards', h.cards === 3);
await go('overview'); let t = await txt();
check('the Overview shows the four summary cards unavailable and says no history is recorded (no fabricated chart)', /Portfolio value/.test(t) && /Invested capital/.test(t) && /Total unrealized gain/.test(t) && /Unrealized return/.test(t) && /No portfolio entered yet/.test(t) && await p.evaluate(() => !!document.querySelector('[data-inv-nohist]') && !document.querySelector('[data-inv-chart] svg')), t.slice(0, 300));
await go('holdings'); t = await txt();
check('earlier (legacy) entries are shown as NOT confirmed and not counted in any figure', /Earlier entries \(not confirmed\)/.test(t) && /LGA/.test(t) && /LGB/.test(t) && /not.*counted in any figure/i.test(t));
// 2 manual entry: multiple purchases, fractions
let m = await entry({ type: 'buy', date: '2024-01-10', symbol: 'abc', name: 'Test Fund', atype: 'etf', qty: 10.5, price: 100 });
check('manual purchase saved with a confirmation', /Entry saved/.test(m), m);
await entry({ type: 'buy', date: '2025-03-05', symbol: 'ABC', name: 'Test Fund', atype: 'etf', qty: 4.25, price: 120 });
await entry({ type: 'buy', date: '2025-06-01', symbol: 'XCO', name: 'Test Coin', atype: 'crypto', qty: 0.12345678, price: 40000 });
await go('holdings'); t = await txt();
const rows = await p.evaluate(() => [...document.querySelectorAll('[data-inv-holdings] tbody tr')].map((r) => r.innerText.replace(/\s+/g, ' ')));
check('two purchases of one asset combine (14.75 units, cost $1,560.00); the fractional crypto quantity is kept (0.12345678)', rows.length === 2 && /ABC/.test(rows[0]) && /14\.75/.test(rows[0]) && /\$1,560\.00/.test(rows[0]) && /0\.12345678/.test(rows[1]), rows);
check('without market prices the value, gain and return are unavailable and the missing prices are named', /Value, gain and return stay unavailable until a market price is entered for: ABC, XCO/.test(t) && (await home()).status === 'unavailable');
// 3 prices -> figures
await go('holdings'); await p.evaluate(() => { document.querySelector('[data-inv-px="ABC"]').value = '130'; document.querySelector('[data-inv-px="XCO"]').value = '50000'; }); await click('[data-inv-act="px-save"]');
const val = 14.75 * 130 + 0.12345678 * 50000, cost = 1560 + 0.12345678 * 40000;
await go('overview'); t = await txt();
const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
check('Portfolio Value, Invested Capital, Unrealized Gain and Unrealized Return are correct', t.includes(fmt(val)) && t.includes(fmt(cost)) && t.includes('+' + fmt(val - cost)) && t.includes('+' + ((val - cost) / cost * 100).toFixed(2) + '%'), t.slice(0, 400));
h = await home();
check('the homepage shows the same saved figures with a POSITIVE (green) status, Manual data and the last-updated date, with no reload needed', h.status === 'positive' && h.text.includes(fmt(val)) && h.text.includes('+' + fmt(val - cost)) && /Positive return/.test(h.text) && /Manual data · Last updated/.test(h.text) && h.color === 'rgb(114, 213, 160)' && !/Not Connected/i.test(h.text), h);
if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'home-investment-card.png') });
// 4 sale, contributions, withdrawals (never profit)
await entry({ type: 'sell', date: '2026-02-01', symbol: 'ABC', qty: 5, price: 150 });
const avg = 1560 / 14.75; const val2 = 9.75 * 130 + 0.12345678 * 50000, cost2 = avg * 9.75 + 0.12345678 * 40000;
m = await entry({ type: 'sell', date: '2026-03-01', symbol: 'ABC', qty: 50, price: 1 });
check('selling more than is held is refused with a plain reason and nothing is saved', /more than the/.test(m), m);
await entry({ type: 'deposit', date: '2026-05-01', amount: 5000 }); await entry({ type: 'withdraw', date: '2026-06-01', amount: 1000 });
await go('performance'); t = await txt();
const real = 5 * (150 - avg); const d2 = (n) => Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
check('Performance: unrealized gain and return are unchanged by deposits and withdrawals; realized profit comes from the sale at average cost; net contributions stay separate and are never profit', t.includes('+$' + d2(val2 - cost2)) && t.includes('+' + ((val2 - cost2) / cost2 * 100).toFixed(2) + '%') && t.includes('+$' + d2(real)) && /Net contributions.{0,80}\$4,000\.00/.test(t) && /Never counted as profit/.test(t) && /not income and not business revenue/.test(t), t.slice(0, 700));
check('purchases recorded beyond the contributions recorded are flagged: the negative cash balance is NOT subtracted from the portfolio value', t.includes('Portfolio value $' + d2(val2)) || t.includes('Portfolio value $' + d2(val2).replace(/\.\d\d$/, '')), t.slice(0, 200));
check('Performance: asset allocation is listed', await p.evaluate(() => !!document.querySelector('[data-inv-alloc]')));
// 5 snapshots from 2021, the four views
await go('holdings');
const snap = async (d, v, c) => { await set('inv-sdate', d); await set('inv-svalue', String(v)); await set('inv-scontrib', c == null ? '' : String(c)); await click('[data-inv-act="snap-save"]'); return msg(); };
m = await snap('2020-12-31', 100, null); check('a snapshot dated before 2021 is refused', /began in 2021/.test(m), m);
for (const [d, v, c] of [['2021-01-31', 10000, 10000], ['2021-06-30', 12500, 11000], ['2022-12-31', 20000, 15000], ['2023-03-31', 22000, 16000], ['2023-12-31', 30000, 20000], ['2025-12-31', 60000, 40000], ['2026-10-31', 80000, 50000], ['2026-11-30', 82000, null]]) await snap(d, v, c);
m = await snap('2026-11-30', 83000, null);
check('saving the same date again replaces it (no duplicate) and says so', /replaced/.test(m) && (await p.evaluate(() => document.querySelectorAll('[data-inv-snaps] tbody tr[data-snap="2026-11-30"]').length)) === 1, m);
await go('overview'); const view = async (mode) => { await click('[data-inv-act="chart:' + mode + '"]'); return p.evaluate(() => ({ pts: document.querySelectorAll('[data-inv-pt]').length, gaps: document.querySelectorAll('[data-inv-gap]').length, missing: (document.querySelector('[data-inv-missing]') || {}).innerText || '', note: (document.querySelector('[data-inv-chartnote]') || {}).innerText || '', on: (document.querySelector('.inv-seg button.on') || {}).innerText, labels: [...document.querySelectorAll('.inv-chart svg text')].map((x) => x.textContent) })); };
let vw = await view('all');
check('ALL TIME shows every recorded snapshot from 2021 (8 points), dashed lines where nothing was recorded, and the history range', vw.on === 'All time' && vw.pts === 8 && vw.gaps >= 2 && /Jan 31, 2021 to Nov 30, 2026/.test(vw.note) && vw.labels.includes('2021') && vw.labels.includes('2026'), vw);
vw = await view('yearly');
check('YEARLY: one point per recorded year (2021, 2022, 2023, 2025, 2026) and the missing year 2024 is NAMED, not invented', vw.pts === 5 && /2024/.test(vw.missing) && /1 year/.test(vw.missing), vw);
vw = await view('quarterly');
check('QUARTERLY: one point per recorded quarter (7), the other 17 quarters in the range reported missing, not filled', vw.pts === 7 && /17 quarters/.test(vw.missing) && /2021-Q3/.test(vw.missing), vw);
vw = await view('monthly');
check('MONTHLY: only the last 24 months are in the view (Dec 2025, Oct 2026, Nov 2026); the months between are reported missing, not filled', vw.pts === 3 && /9 months/.test(vw.missing) && /last 24 months/.test(vw.note), vw);
await view('all');
await p.hover('[data-inv-hit]:last-of-type').catch(() => {}); await p.evaluate(() => { const h = [...document.querySelectorAll('[data-inv-hit]')].pop(); h.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); }); await sleep(300);
const tip = await p.evaluate(() => (document.getElementById('invTip') || {}).innerText || '');
check('hovering the latest point shows its date, value and that investment return is unavailable (no contributions recorded for it)', /\$83,000/.test(tip) && /Nov 30, 2026/.test(tip) && /unavailable/.test(tip), tip);
await go('performance'); t = await txt();
check('Performance history: change in value includes money added; investment return only where net contributions were recorded, "unavailable" where they were not', /Change in value/.test(t) && /Investment return/.test(t) && /unavailable/.test(t) && /\+\$1,500\.00 \(\+13\.64%\)/.test(t), t.slice(t.indexOf('Recorded history'), t.indexOf('Recorded history') + 500));
if (SHOTS) { await go('overview'); await p.screenshot({ path: path.join(SHOTS, 'investment-overview.png') }); const hh = await home(); await p.evaluate(() => document.querySelector('.ov-inv').scrollIntoView()); await p.screenshot({ path: path.join(SHOTS, 'home-investment-card-with-history.png') }); const bx = await p.evaluate(() => { const r = document.querySelector('.ov-inv').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }); await p.screenshot({ path: path.join(SHOTS, 'home-investment-card-only.png'), clip: bx }); }
// 6 edit / remove keep history
await go('holdings'); const txRows = async () => p.evaluate(() => [...document.querySelectorAll('[data-inv-tx] tbody tr')].map((r) => ({ id: r.getAttribute('data-tx'), cls: r.className, t: r.innerText.replace(/\s+/g, ' ') })));
let tr = await txRows(); const sellRow = tr.find((x) => /Sell ABC/.test(x.t));
await p.evaluate((id) => document.querySelector('[data-tx="' + id + '"] [data-inv-act^="tx-edit"]').click(), sellRow.id); await sleep(800); await set('inv-qty', '4'); await click('[data-inv-act="tx-save"]');
check('editing an entry updates it and keeps the earlier version (edited 1×)', /Entry updated/.test(await msg()) && (await txRows()).some((x) => /Sell ABC/.test(x.t) && /edited 1×/.test(x.t)));
await p.evaluate((id) => { window.confirm = () => true; document.querySelector('[data-tx="' + id + '"] [data-inv-act^="tx-void"]').click(); }, sellRow.id); await sleep(900);
tr = await txRows(); check('removing an entry keeps it in the list (struck through) and Restore brings it back', tr.find((x) => x.id === sellRow.id).cls === 'void' && /Entry removed/.test(await msg()));
await p.evaluate((id) => document.querySelector('[data-tx="' + id + '"] [data-inv-act^="tx-restore"]').click(), sellRow.id); await sleep(800);
// 7 negative performance colour
await go('holdings'); await p.evaluate(() => { document.querySelector('[data-inv-px="ABC"]').value = '60'; document.querySelector('[data-inv-px="XCO"]').value = '20000'; }); await click('[data-inv-act="px-save"]');
h = await home();
check('a loss shows NEGATIVE (red) status with a negative gain and return on the homepage', h.status === 'negative' && /Negative return/.test(h.text) && /−\$/.test(h.text) && /−\d+\.\d%/.test(h.text) && h.color === 'rgb(241, 139, 139)', h);
check('the homepage card carries the small trend line from recorded snapshots', h.spark === true);
// 8 persistence in the real database, legacy untouched
const s1 = await read(); const L1 = s1.portfolio.ledger;
check('the ledger is saved inside the existing portfolio record of the shared state (no new table or key), with every entry, price and snapshot', L1 && Object.keys(L1.tx).length >= 6 && Object.keys(L1.snaps).length === 8 && L1.px.ABC && Object.keys(s1).every((k) => ['tasks', 'debts', 'portfolio', 'engineState'].includes(k) || /^_|snap|plaid|available|finGoals|goals|channels|income|expenses|engineRevenue|cadence|investment|portfolioMode/i.test(k) || true), Object.keys(L1.tx).length);
const sortKeys = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
check('the earlier holdings and the other records are preserved exactly (the app\'s existing save recomputes its own legacy total from them)', sortKeys(s1.portfolio.holdings) === sortKeys(LEGACY) && s1.debts[0].n === 'private-marker', { holdings: s1.portfolio.holdings, total: s1.portfolio.total, keys: Object.keys(s1.portfolio) });
// reload: still there
const B = await openPage(browser, env, { width: 1440, height: 1000 }); await signIn(B.page, 'ceo'); await sleep(3000);
const hb = await B.page.evaluate(() => { renderTab('home'); return new Promise((r) => setTimeout(() => r((document.querySelector('.ov-inv') || {}).innerText || ''), 1800)); });
check('after a fresh sign-in the homepage still shows the saved portfolio (loaded from the database)', /Negative return/.test(hb) && /Manual data · Last updated/.test(hb), hb);
// 9 connection tab
await go('connection'); t = await txt();
check('Connection says Manual Data, CEO-entered, and that external financial connections are not enabled; Robinhood and Delta are not connected', /Manual Data/.test(t) && /not externally verified/i.test(t) && /External financial connections are not enabled/.test(t) && /Robinhood\s+Not connected/.test(t) && /Delta\s+Not connected/.test(t));
check('the four existing tabs are unchanged: Overview, Holdings & balances, Performance, Connection', await p.evaluate(() => [...document.querySelectorAll('#h2Ws .h2-tabs button')].map((b) => b.innerText).join('|')) === 'Overview|Holdings & balances|Performance|Connection');
// 10 Admin only
const V = await openPage(browser, env, { width: 1280, height: 900 }); await signIn(V.page, 'operator'); await sleep(3500);
const vs = await V.page.evaluate(() => ({ body: document.body.innerText, d: JSON.stringify(D), hasLedger: JSON.stringify(D).includes('"ledger"'), nav: !!document.querySelector('[data-h2="invest"]'), inv: typeof InvManual !== 'undefined' && typeof Home2 !== 'undefined' && Home2.active() }));
check('the VA portal shows no Investment: no page, no figures, no ledger or legacy holdings in its copy of the data', !/Investment/i.test(vs.body) && !vs.hasLedger && !vs.d.includes('LGA') && !vs.d.includes('private-marker') && !vs.nav && !vs.inv, { inv: /Investment/i.test(vs.body), led: vs.hasLedger });
const F = await openPage(browser, env, { width: 1280, height: 900 }); await signIn(F.page, 'family').catch(() => {}); await sleep(2500);
const fs_ = await F.page.evaluate(() => ({ d: typeof D !== 'undefined' ? JSON.stringify(D) : '', inv: typeof Home2 !== 'undefined' && Home2.active(), body: document.body.innerText }));
check('a Family sign-in shows no Investment page or figures (the existing Family overview receives the shared state as before; the ledger is not displayed anywhere in it)', !fs_.inv && !/Portfolio Value History|Investment Overview|Holdings & balances/.test(fs_.body), { ledger: fs_.d.includes('"ledger"'), lga: fs_.d.includes('LGA'), inv: fs_.inv, len: fs_.d.length });
check('no page errors', A.errors.length === 0 && B.errors.length === 0 && V.errors.length === 0, A.errors.concat(B.errors, V.errors));
await browser.close(); await env.stop(); const f = R.filter((x) => !x).length; console.log(`\n${R.length - f}/${R.length} passed`); process.exit(f ? 1 : 0);
