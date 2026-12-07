// Manual Investment ledger: calculations, validation, history. PURE; ISOLATED SYNTHETIC numbers only (never live records).   node tests/finance/test_inv_ledger.mjs
import '../../public/finance/invLedger.js';
const I = globalThis.InvLedger; let pass = 0, fail = 0; const ok = (n, c, d) => { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (d !== undefined ? '  ' + JSON.stringify(d).slice(0, 300) : '')); } };
const T = '2026-12-07', NOW = '2026-12-07T15:00:00.000Z', near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
let L = I.empty(); const add = (x) => { const r = I.addTx(L, x, T, NOW + L.updatedAt); if (r.error) throw new Error(r.error); L = r.ledger; return r.id; };
// 1 empty
ok('an empty ledger has no data and every figure is unavailable (never zero)', (() => { const s = I.summary(L, T); return s.state === 'none' && s.value === null && s.gain === null && s.pct === null && s.status === 'unavailable'; })());
// 2 multiple purchases of one asset at different dates and prices, fractional quantities
add({ type: 'buy', date: '2024-01-10', symbol: 'abc', name: 'Test Fund', assetType: 'etf', qty: 10.5, price: 100 });
add({ type: 'buy', date: '2025-03-05', symbol: 'ABC', name: 'Test Fund', assetType: 'etf', qty: 4.25, price: 120 });
add({ type: 'buy', date: '2025-06-01', symbol: 'XCO', name: 'Test Coin', assetType: 'crypto', qty: 0.12345678, price: 40000 });
let c = I.compute(L, T), h = Object.fromEntries(c.holdings.map((x) => [x.symbol, x]));
ok('two purchases of the same asset are combined: quantity 14.75, cost basis 1560, average cost = cost / quantity', near(h.ABC.qty, 14.75) && near(h.ABC.cost, 10.5 * 100 + 4.25 * 120) && near(h.ABC.avgCost, 1560 / 14.75), h.ABC);
ok('fractional quantities are kept to 8 decimals (crypto)', h.XCO.qty === 0.12345678 && near(h.XCO.cost, 0.12345678 * 40000, 1e-6));
ok('symbols are case-insensitive: "abc" and "ABC" are one asset', c.holdings.filter((x) => x.symbol === 'ABC').length === 1);
ok('with no market price the value, gain and return are UNAVAILABLE and the missing price is named (the purchase price is never used)', c.totals.portfolioValue === null && c.totals.unrealized === null && c.totals.unrealizedPct === null && c.totals.missingPrices.sort().join() === 'ABC,XCO' && h.ABC.value === null);
// 3 prices
let r = I.setPrices(L, { ABC: 130, XCO: 50000 }, '2026-12-05', T, NOW); L = r.ledger; c = I.compute(L, T); h = Object.fromEntries(c.holdings.map((x) => [x.symbol, x]));
ok('market value = quantity × latest price on or before the date; gain and return per holding', near(h.ABC.value, 14.75 * 130) && near(h.ABC.gain, 14.75 * 130 - 1560) && near(h.ABC.returnPct, (14.75 * 130 - 1560) / 1560 * 100) && h.ABC.priceDate === '2026-12-05');
const cost = 1560 + 0.12345678 * 40000, val = 14.75 * 130 + 0.12345678 * 50000;
ok('portfolio value, invested capital (cost basis of what is held), unrealized gain and unrealized % are correct', near(c.totals.holdingsValue, val) && near(c.totals.cost, cost) && near(c.totals.unrealized, val - cost) && near(c.totals.unrealizedPct, (val - cost) / cost * 100) && c.totals.portfolioValue === c.totals.holdingsValue);
ok('summary reports a positive status for a gain', I.summary(L, T).status === 'positive');
r = I.setPrices(L, { ABC: 90 }, '2026-12-06', T, NOW); const c2 = I.compute(r.ledger, T);
ok('a later price replaces the earlier one for current value; an older price date never overrides a newer one', near(c2.holdings.find((x) => x.symbol === 'ABC').price, 90) && I.priceOf(L, 'ABC', '2026-12-05').price === 130 && I.priceOf(r.ledger, 'ABC', '2026-12-05').price === 130);
ok('a loss gives a negative status and a negative return', (() => { const s = I.summary(I.setPrices(r.ledger, { XCO: 20000 }, '2026-12-06', T, NOW).ledger, T); return s.status === 'negative' && s.gain < 0 && s.pct < 0; })());
// 4 sales: average cost, realized, remaining
const before = L; add({ type: 'sell', date: '2026-02-01', symbol: 'ABC', qty: 5, price: 150 });
c = I.compute(L, T); h = Object.fromEntries(c.holdings.map((x) => [x.symbol, x]));
const avg = 1560 / 14.75;
ok('a sale reduces the holding at average cost and realizes (price − average cost) × quantity', near(h.ABC.qty, 9.75) && near(h.ABC.cost, avg * 9.75) && near(c.totals.realized, 5 * (150 - avg)), [h.ABC, c.totals.realized]);
ok('the avg cost of what remains is unchanged by a sale; unrealized uses only what is held', near(h.ABC.avgCost, avg));
ok('selling more than is held (on that date) is refused and nothing is saved', (() => { const x = I.addTx(L, { type: 'sell', date: '2026-03-01', symbol: 'ABC', qty: 50, price: 1 }, T, NOW); return !!x.error && /more than/.test(x.error); })());
ok('a sale dated BEFORE the purchase is refused (cannot sell what was not yet held)', !!I.addTx(L, { type: 'sell', date: '2023-01-01', symbol: 'ABC', qty: 1, price: 1 }, T, NOW).error);
add({ type: 'sell', date: '2026-04-01', symbol: 'XCO', qty: 0.12345678, price: 45000 });
c = I.compute(L, T);
ok('a fully sold asset leaves the holdings, keeps its realized result, and the sale proceeds are exact', !c.holdings.some((x) => x.symbol === 'XCO') && c.closed.some((x) => x.symbol === 'XCO' && near(x.realized, 0.12345678 * 5000)) && near(c.totals.realized, 5 * (150 - avg) + 0.12345678 * 5000), c.closed);
// 5 cash flows are never profit
const base = I.compute(L, T).totals; add({ type: 'deposit', date: '2026-05-01', amount: 5000 }); add({ type: 'withdraw', date: '2026-06-01', amount: 1000 });
c = I.compute(L, T);
ok('deposits and withdrawals change cash and net contributions but NOT unrealized gain, return or realized profit', near(c.totals.unrealized, base.unrealized) && near(c.totals.unrealizedPct, base.unrealizedPct) && near(c.totals.realized, base.realized) && near(c.totals.netContributions, 4000) && near(c.totals.deposits, 5000) && near(c.totals.withdrawals, 1000));
const cashExpected = 5000 - 1000 - (10.5 * 100 + 4.25 * 120 + 0.12345678 * 40000) + 5 * 150 + 0.12345678 * 45000;
ok('cash follows the ledger: contributions − withdrawals − purchases + sale proceeds (can be negative when purchases exceed recorded deposits)', near(c.totals.cash, cashExpected), [c.totals.cash, cashExpected]);
ok('portfolio value = holdings + cash when cash is tracked, and the gain still excludes cash', near(c.totals.portfolioValue, c.totals.holdingsValue + c.totals.cash));
add({ type: 'cash_set', date: '2026-07-01', amount: 2500 }); c = I.compute(L, T);
ok('a stated cash balance resets the running cash at its date; later flows continue from it', near(c.totals.cash, 2500) && near(c.totals.netContributions, 4000));
ok('without any cash entry cash is "not tracked" (null), not zero', I.compute((() => { const q = I.addTx(I.empty(), { type: 'buy', date: '2025-01-01', symbol: 'Q', qty: 1, price: 10 }, T, NOW).ledger; return q; })(), T).totals.cash === null);
// 5b a negative cash balance never silently lowers the portfolio value
{ let Q = I.addTx(I.empty(), { type: 'buy', date: '2025-01-01', symbol: 'N', qty: 10, price: 100 }, T, NOW).ledger; Q = I.addTx(Q, { type: 'deposit', date: '2025-01-02', amount: 200 }, T, NOW + '1').ledger; Q = I.setPrices(Q, { N: 120 }, T, T, NOW).ledger; const cq = I.compute(Q, T).totals;
  ok('purchases larger than the contributions recorded give a negative cash balance that is FLAGGED and NOT subtracted from the portfolio value', cq.cashShortfall === true && near(cq.cash, -800) && near(cq.portfolioValue, 1200) && near(cq.unrealized, 200) && I.summary(Q, T).cashShortfall === true, cq); }
// 6 allocation
const priced = I.setPrices(L, { ABC: 100 }, '2026-12-07', T, NOW).ledger; const al = I.compute(priced, T).allocation;
ok('allocation percentages cover the whole portfolio (holdings and cash) and add to 100', al.byHolding.length >= 2 && near(al.byHolding.reduce((a, x) => a + x.pct, 0), 100, 1e-6) && near(al.byType.reduce((a, x) => a + x.pct, 0), 100, 1e-6), al);
// 7 voiding keeps history
const id0 = Object.keys(L.tx)[0]; const v = I.voidTx(L, id0, T, NOW);
ok('removing the FIRST purchase is refused when a later sale depends on it', !!v.error && /later sale/.test(v.error), v.error);
const sellId = Object.keys(L.tx).find((k) => L.tx[k].type === 'sell' && L.tx[k].symbol === 'ABC'); const v2 = I.voidTx(L, sellId, T, NOW);
ok('removing an entry keeps it in the history (voided, not deleted) and removes it from the figures', !v2.error && v2.ledger.tx[sellId].voidedAt && near(I.compute(v2.ledger, T).holdings.find((x) => x.symbol === 'ABC').qty, 14.75) && I.restoreTx(v2.ledger, sellId, T, NOW).ledger.tx[sellId].voidedAt === undefined);
const e = I.editTx(L, sellId, { type: 'sell', date: '2026-02-01', symbol: 'ABC', qty: 4, price: 150 }, T, NOW + '1');
ok('editing an entry keeps the previous version in its history and recomputes', !e.error && e.ledger.tx[sellId].qty === 4 && e.ledger.tx[sellId].rev.length === 1 && e.ledger.tx[sellId].rev[0].was.qty === 5);
ok('the input ledger is never modified by a change', JSON.stringify(L.tx[sellId].qty) === '5' && !L.tx[sellId].rev);
// 8 validation
ok('invalid entries are refused with a plain reason (future date, no symbol, zero quantity, negative price)', [{ type: 'buy', date: '2027-01-01', symbol: 'A', qty: 1, price: 1 }, { type: 'buy', date: '2026-01-01', symbol: '', qty: 1, price: 1 }, { type: 'buy', date: '2026-01-01', symbol: 'A', qty: 0, price: 1 }, { type: 'buy', date: '2026-01-01', symbol: 'A', qty: 1, price: -1 }, { type: 'deposit', date: '2026-01-01', amount: 0 }, { type: 'nope', date: '2026-01-01' }].every((x) => !!I.addTx(I.empty(), x, T, NOW).error));
ok('malformed stored entries are dropped, never turned into figures', (() => { const n = I.normalize({ tx: { a: { type: 'buy', date: '2026-01-01', symbol: 'Z', qty: 'x', price: 1 }, b: { type: 'buy', date: 'bad', symbol: 'Z', qty: 1, price: 1 }, c: { type: 'deposit', date: '2026-01-01', amount: -5 } }, px: { Z: { '2026-01-01': 'no' } }, snaps: { '2026-01-01': { value: 'x' } } }); return !Object.keys(n.tx).length && !Object.keys(n.px).length && !Object.keys(n.snaps).length; })());
// 9 history snapshots
let S = I.empty(); const snap = (date, value, contrib) => { const q = I.upsertSnapshot(S, { date, value, contrib }, T, NOW); if (q.error) throw new Error(q.error); S = q.ledger; return q; };
ok('a snapshot before 2021 or in the future is refused; value must be a number', !!I.upsertSnapshot(S, { date: '2020-12-31', value: 1 }, T, NOW).error && !!I.upsertSnapshot(S, { date: '2027-01-01', value: 1 }, T, NOW).error && !!I.upsertSnapshot(S, { date: '2022-01-01', value: '' }, T, NOW).error && !!I.upsertSnapshot(S, { date: '2022-13-01', value: 1 }, T, NOW).error);
snap('2021-01-31', 10000, 10000); snap('2021-06-30', 12500, 11000); snap('2022-12-31', 20000, 15000); snap('2023-03-31', 22000, 16000); snap('2023-12-31', 30000, 20000); snap('2025-12-31', 60000, 40000); snap('2026-10-31', 80000, 50000); snap('2026-11-30', 82000, null); const q2 = snap('2026-11-30', 83000, null);
ok('saving a second snapshot for the SAME date replaces it (no duplicate) and keeps what it replaced', q2.replaced && I.series(S).filter((x) => x.date === '2026-11-30').length === 1 && I.series(S).find((x) => x.date === '2026-11-30').value === 83000 && I.series(S).find((x) => x.date === '2026-11-30').prev[0].value === 82000);
const allp = I.aggregate(S, 'all', T);
ok('ALL TIME lists every recorded snapshot from 2021 onward, and nothing else', allp.points.length === 8 && allp.points[0].date === '2021-01-31' && allp.points.every((p) => I.series(S).some((s) => s.date === p.date && s.value === p.value)), allp.points.length);
const yr = I.aggregate(S, 'yearly', T);
ok('YEARLY uses the last recorded value of each year and names the years with no record (2024) instead of inventing them', yr.points.map((p) => p.key).join() === '2021,2022,2023,2025,2026' && yr.points.find((p) => p.key === '2021').value === 12500 && yr.points.find((p) => p.key === '2026').value === 83000 && yr.missing.join() === '2024', yr);
const qu = I.aggregate(S, 'quarterly', T);
ok('QUARTERLY uses the last value in each quarter; quarters without a record are listed as missing', qu.points.find((p) => p.key === '2023-Q1').value === 22000 && qu.points.find((p) => p.key === '2023-Q4').value === 30000 && qu.missing.indexOf('2024-Q1') >= 0 && !qu.points.some((p) => p.key === '2024-Q1'));
const mo = I.aggregate(S, 'monthly', T);
ok('MONTHLY covers the last 24 months only (2021-2023 snapshots are outside it), takes the last value of each month, and lists the months with no record instead of filling them', mo.points.map((p) => p.key).join() === '2025-12,2026-10,2026-11' && mo.points.every((p) => p.key >= '2024-12') && mo.missing.length === 9 && mo.missing[0] === '2026-01' && mo.missing[8] === '2026-09', mo);
ok('with no snapshots every view is empty (no figures)', ['monthly', 'quarterly', 'yearly', 'all'].every((m) => I.aggregate(I.empty(), m, T).points.length === 0));
// 10 returns need contributions
ok('investment gain at a snapshot is value − net contributions, and UNAVAILABLE when contributions were not recorded', (() => { const a = I.snapshotGain(I.series(S)[1]), b = I.snapshotGain(I.series(S).find((x) => x.date === '2026-11-30')); return a.available && near(a.gain, 1500) && near(a.pct, 1500 / 11000 * 100) && b.available === false; })());
ok('growth in value is kept apart from investment return: money added is removed from the return, and it is unavailable without contributions at both ends', (() => { const s = I.series(S); const ch = I.change(s[0], s[1]); const none = I.change(s[6], s[7]); return ch.available && near(ch.valueChange, 2500) && near(ch.flow, 1000) && near(ch.gain, 1500) && near(ch.pct, 1500 / (10000 + 1000) * 100) && none.available === false && none.valueChange === 3000; })());
// 11 the homepage summary
const sm = I.summary(priced, T);
ok('the summary used by the CEO Homepage carries value, invested capital, gain, %, status and the last-updated date from the ledger', sm.state === 'ok' && near(sm.value, I.compute(priced, T).totals.portfolioValue) && sm.lastUpdated === '2026-12-07' && ['positive', 'negative', 'neutral'].includes(sm.status));
ok('incomplete prices make the summary "incomplete" with the missing symbols, not a partial figure', (() => { const x = I.summary(I.addTx(priced, { type: 'buy', date: '2026-12-01', symbol: 'NEW', qty: 1, price: 5 }, T, NOW).ledger, T); return x.state === 'incomplete' && x.value === null && x.missing.join() === 'NEW' && x.status === 'unavailable'; })());
ok('a future-dated entry is ignored until its date (asOf)', I.compute(I.empty(), T).totals.hasData === false && (() => { const q = I.addTx(I.empty(), { type: 'buy', date: '2026-12-07', symbol: 'F', qty: 1, price: 5 }, '2026-12-07', NOW).ledger; return I.compute(q, '2026-12-06').totals.hasData === false; })());
// 12 valuation on one date and the automatic snapshot (CEO order 2026-12-07)
{ let Q = I.empty(); const qa = (x, n) => { const r = I.addTx(Q, x, T, NOW + n); if (r.error) throw new Error(r.error); Q = r.ledger; };
  qa({ type: 'buy', date: '2025-01-10', symbol: 'AA', qty: 14.14, price: 400 }, 'a'); qa({ type: 'buy', date: '2026-01-10', symbol: 'BB', qty: 0.5, price: 40000 }, 'b'); qa({ type: 'deposit', date: '2025-01-05', amount: 40000 }, 'c'); qa({ type: 'withdraw', date: '2026-02-01', amount: 500 }, 'd');
  ok('valuation is NOT available while a held asset has no price on exactly that date (an older price does not count) and names the missing asset', (() => { const q1 = I.setPrices(Q, { AA: 450, BB: 41000 }, '2026-12-01', T, NOW).ledger; const v = I.valuationFor(q1, '2026-12-07', T); return !v.ok && v.reason === 'prices' && v.missing.join() === 'AA,BB'; })());
  Q = I.setPrices(Q, { AA: 450, BB: 41000 }, '2026-12-07', T, NOW).ledger; const v1 = I.valuationFor(Q, '2026-12-07', T);
  ok('with every price on the date the value is holdings + cash, and net contributions come from the same ledger', v1.ok && near(v1.value, 14.14 * 450 + 0.5 * 41000 + (40000 - 500 - 14.14 * 400 - 0.5 * 40000)) && near(v1.contrib, 39500), v1);
  const r1 = I.autoSnapshot(Q, '2026-12-07', T, NOW + 'z'); const sn1 = I.series(r1.ledger)[0];
  ok('saving a complete set records a dated snapshot tagged as from prices, with the value and net contributions', !r1.skipped && sn1.date === '2026-12-07' && sn1.src === 'prices' && near(sn1.value, v1.value) && near(sn1.contrib, 39500));
  let Q2 = I.setPrices(r1.ledger, { AA: 460, BB: 41000 }, '2026-12-07', T, NOW + 'y').ledger; const r2 = I.autoSnapshot(Q2, '2026-12-07', T, NOW + 'x');
  ok('a repeated save for the same date UPDATES the snapshot (one record), keeps the earlier value in its history, and the value reflects the new price', !r2.skipped && r2.replaced && I.series(r2.ledger).length === 1 && near(I.series(r2.ledger)[0].value, v1.value + 14.14 * 10) && near(I.series(r2.ledger)[0].prev[0].value, v1.value));
  const man = I.upsertSnapshot(Q, { date: '2026-12-07', value: 47000, contrib: null }, T, NOW).ledger; const r3 = I.autoSnapshot(man, '2026-12-07', T, NOW);
  ok('a snapshot the CEO typed by hand is NEVER replaced by an automatic one: the save reports it and leaves the typed value', r3.skipped && r3.skipped.reason === 'manual_exists' && r3.skipped.value === 47000 && !r3.ledger && I.series(man)[0].src === 'manual');
  // an earlier date uses the holdings of THAT date, not today's
  let Q3 = I.setPrices(Q, { AA: 430 }, '2025-06-01', T, NOW).ledger; const v2 = I.valuationFor(Q3, '2025-06-01', T);
  ok('for an earlier date only the assets held on that date are valued (BB, bought later, is not), and the cash/contributions are as of that date', v2.ok && near(v2.value, 14.14 * 430 + (40000 - 14.14 * 400)) && near(v2.contrib, 40000), v2);
  ok('an earlier date is refused if an asset held on that date has no price for it, even though today\'s holdings are priced', (() => { const v = I.valuationFor(Q, '2025-06-01', T); return !v.ok && v.reason === 'prices' && v.missing.join() === 'AA'; })());
  ok('a date before 2021, in the future, or with nothing held is not valued', !I.valuationFor(Q, '2020-12-31', T).ok && !I.valuationFor(Q, '2027-01-01', T).ok && I.valuationFor(Q, '2024-01-01', T).reason === 'no_holdings');
  ok('purchases beyond the contributions recorded (cash balance inconsistent) give NO snapshot', (() => { let W = I.addTx(I.empty(), { type: 'buy', date: '2025-01-01', symbol: 'W', qty: 10, price: 100 }, T, NOW).ledger; W = I.addTx(W, { type: 'deposit', date: '2025-01-02', amount: 200 }, T, NOW + '1').ledger; W = I.setPrices(W, { W: 120 }, '2026-12-07', T, NOW).ledger; const a = I.autoSnapshot(W, '2026-12-07', T, NOW); return a.skipped && a.skipped.reason === 'cash'; })());
  ok('the snapshot value is the portfolio value (holdings + cash) and the unrealized gain stays holdings-only, so money added never shows as profit', (() => { const c = I.compute(I.setPrices(Q, { AA: 450, BB: 41000 }, '2026-12-07', T, NOW).ledger, T).totals; return near(c.unrealized, 14.14 * 50 + 0.5 * 1000) && near(c.portfolioValue, c.holdingsValue + c.cash); })()); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
