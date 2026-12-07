/* Manual Investment ledger (CEO order 2026-12-07): the CEO types purchases, sales, contributions, withdrawals, market prices and dated portfolio snapshots from Delta and Robinhood.
 * Nothing here connects to anything. Everything is CEO-entered and NOT externally verified.
 * PURE rules: no network, no database, no clock (callers pass `today`). The ledger lives inside the existing portfolio record (D.portfolio.ledger), so it is saved, merged and
 * restored by the existing shared-state path. Maps keyed by id/date (never arrays) so the existing three-way merge combines edits safely.
 *   ledger = { v:1, tx:{ id:{ id,type,date,symbol,name,assetType,qty,price,amount,note,at,editedAt,voidedAt,rev:[] } },
 *              px:{ SYMBOL:{ 'YYYY-MM-DD': price } }, snaps:{ 'YYYY-MM-DD':{ date,value,contrib,at,prev:[] } }, updatedAt }
 * Method: AVERAGE COST. Remaining holdings' cost basis = quantity × average cost; a sale realizes (price − average cost) × quantity sold.
 * Contributions and withdrawals are cash flows: never profit. Unrealized gain/return are on holdings only (cash is shown apart). Nothing is estimated: a holding without a market
 * price makes the portfolio figures unavailable (named), never zero and never the purchase price. History is the CEO's recorded snapshots only; missing periods stay missing. */
(function (root) {
  'use strict';
  var TYPES = ['buy', 'sell', 'deposit', 'withdraw', 'cash_set'];
  var ASSET_TYPES = ['stock', 'etf', 'crypto', 'other'];
  var INCEPTION = '2021-01-01';
  var EPS = 1e-9;
  var isNum = function (x) { return typeof x === 'number' && isFinite(x); };
  var isDay = function (s) { return /^\d{4}-\d\d-\d\d$/.test(String(s || '')) && !isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s; };
  var round8 = function (x) { return Math.round(x * 1e8) / 1e8; };
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var str = function (s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n); };

  function empty() { return { v: 1, tx: {}, px: {}, snaps: {}, updatedAt: null }; }
  // Accepts whatever is stored; returns a well-formed ledger. Malformed entries are dropped, never repaired into figures.
  function normalize(raw) {
    var L = empty(); if (!raw || typeof raw !== 'object') return L;
    L.updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : null;
    Object.keys(raw.tx || {}).forEach(function (id) {
      var t = raw.tx[id]; if (!t || typeof t !== 'object' || TYPES.indexOf(t.type) < 0 || !isDay(t.date)) return;
      var o = { id: String(id), type: t.type, date: t.date, note: str(t.note, 200), at: typeof t.at === 'string' ? t.at : null };
      if (t.type === 'buy' || t.type === 'sell') { if (!isNum(t.qty) || !(t.qty > 0) || !isNum(t.price) || !(t.price >= 0) || !str(t.symbol, 20)) return; o.symbol = str(t.symbol, 20).toUpperCase(); o.name = str(t.name, 80); o.assetType = ASSET_TYPES.indexOf(t.assetType) >= 0 ? t.assetType : 'other'; o.qty = t.qty; o.price = t.price; }
      else { if (!isNum(t.amount) || (t.type === 'cash_set' ? t.amount < 0 : !(t.amount > 0))) return; o.amount = t.amount; }
      if (typeof t.editedAt === 'string') o.editedAt = t.editedAt; if (typeof t.voidedAt === 'string') o.voidedAt = t.voidedAt; if (Array.isArray(t.rev)) o.rev = t.rev.slice(-20);
      L.tx[o.id] = o;
    });
    Object.keys(raw.px || {}).forEach(function (sym) {
      var m = raw.px[sym]; if (!m || typeof m !== 'object') return; var S = str(sym, 20).toUpperCase(); if (!S) return;
      Object.keys(m).forEach(function (d) { if (isDay(d) && isNum(m[d]) && m[d] >= 0) { L.px[S] = L.px[S] || {}; L.px[S][d] = m[d]; } });
    });
    Object.keys(raw.snaps || {}).forEach(function (d) {
      var s = raw.snaps[d]; if (!isDay(d) || !s || !isNum(s.value) || s.value < 0) return;
      L.snaps[d] = { date: d, value: s.value, contrib: isNum(s.contrib) ? s.contrib : null, src: s.src === 'prices' ? 'prices' : 'manual', at: typeof s.at === 'string' ? s.at : null, prev: Array.isArray(s.prev) ? s.prev.slice(-10) : [] };
    });
    return L;
  }

  // ── validation ──
  function checkTx(input, today) {
    var e = [], t = input || {};
    if (TYPES.indexOf(t.type) < 0) e.push('Choose what you are recording.');
    if (!isDay(t.date)) e.push('Enter a valid date.'); else if (t.date > today) e.push('The date cannot be in the future.'); else if (t.date < '2000-01-01') e.push('The date is too early.');
    if (t.type === 'buy' || t.type === 'sell') {
      if (!str(t.symbol, 20)) e.push('Enter the asset symbol (for example AAPL, VTI or BTC).');
      if (!isNum(t.qty) || !(t.qty > 0)) e.push('Quantity must be a number above zero (fractions are allowed).');
      if (!isNum(t.price) || !(t.price >= 0)) e.push('Price per unit must be a number, zero or more.');
    } else if (t.type === 'deposit' || t.type === 'withdraw') { if (!isNum(t.amount) || !(t.amount > 0)) e.push('Enter an amount above zero.'); }
    else if (t.type === 'cash_set') { if (!isNum(t.amount) || t.amount < 0) e.push('Enter the cash balance (zero or more).'); }
    return e;
  }
  var RANK = { buy: 0, deposit: 0, cash_set: 1, sell: 2, withdraw: 2 };
  function activeTx(L, asOf) {
    return Object.keys(L.tx).map(function (k) { return L.tx[k]; }).filter(function (t) { return !t.voidedAt && (!asOf || t.date <= asOf); })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (RANK[a.type] - RANK[b.type]) || String(a.at || '').localeCompare(String(b.at || '')) || (a.id < b.id ? -1 : 1); });
  }

  // ── the position and cash arithmetic ──
  function compute(raw, asOf) {
    var L = normalize(raw), list = activeTx(L, asOf), pos = {}, problems = [], realized = 0, cash = 0, cashTracked = false, deposits = 0, withdrawals = 0, order = [];
    list.forEach(function (t) {
      if (t.type === 'deposit') { cash += t.amount; deposits += t.amount; cashTracked = true; return; }
      if (t.type === 'withdraw') { cash -= t.amount; withdrawals += t.amount; cashTracked = true; return; }
      if (t.type === 'cash_set') { cash = t.amount; cashTracked = true; return; }
      var p = pos[t.symbol]; if (!p) { p = pos[t.symbol] = { symbol: t.symbol, name: t.name, assetType: t.assetType, qty: 0, cost: 0, realized: 0, firstDate: t.date, lots: 0 }; order.push(t.symbol); }
      if (t.name) p.name = t.name; if (t.assetType !== 'other' || !p.assetType) p.assetType = t.assetType;
      if (t.type === 'buy') { p.cost += t.qty * t.price; p.qty = round8(p.qty + t.qty); p.lots++; cash -= t.qty * t.price; }
      else {
        if (t.qty > p.qty + EPS) { problems.push({ id: t.id, symbol: t.symbol, date: t.date, held: p.qty, sold: t.qty, msg: 'Sale of ' + t.qty + ' ' + t.symbol + ' on ' + t.date + ' is more than the ' + p.qty + ' held on that date.' }); return; }
        var avg = p.qty > 0 ? p.cost / p.qty : 0, g = t.qty * (t.price - avg); p.realized += g; realized += g; p.cost -= avg * t.qty; p.qty = round8(p.qty - t.qty); if (p.qty < EPS) { p.qty = 0; p.cost = 0; }
        cash += t.qty * t.price;
      }
    });
    var holdings = [], missing = [], value = 0, cost = 0;
    order.forEach(function (sym) {
      var p = pos[sym]; if (!(p.qty > 0)) return;
      var px = priceOf(L, sym, asOf), h = { symbol: sym, name: p.name, assetType: p.assetType, qty: p.qty, avgCost: p.cost / p.qty, cost: p.cost, price: px ? px.price : null, priceDate: px ? px.date : null, value: px ? p.qty * px.price : null, realized: p.realized };
      if (px) { h.gain = h.value - h.cost; h.returnPct = h.cost > 0 ? h.gain / h.cost * 100 : null; value += h.value; } else { missing.push(sym); h.gain = null; h.returnPct = null; }
      cost += p.cost; holdings.push(h);
    });
    var complete = missing.length === 0, hasData = list.length > 0;
    var totals = { hasData: hasData, complete: complete, missingPrices: missing, problems: problems, holdingsValue: complete ? value : null, cost: cost, cash: cashTracked ? cash : null, cashTracked: cashTracked,
      cashShortfall: cashTracked && cash < -0.005,   // purchases recorded exceed the contributions recorded: the cash balance is NOT counted in the portfolio value (it would understate it)
      portfolioValue: complete && (holdings.length || cashTracked) ? value + (cashTracked && cash >= -0.005 ? cash : 0) : null,
      unrealized: complete && holdings.length ? value - cost : null, unrealizedPct: complete && holdings.length && cost > 0 ? (value - cost) / cost * 100 : null,
      realized: realized, deposits: deposits, withdrawals: withdrawals, netContributions: cashTracked ? deposits - withdrawals : null, txCount: list.length };
    // allocation of the portfolio value (only when every price is known)
    var alloc = { byType: [], byHolding: [] };
    if (complete && totals.portfolioValue > 0) {
      var tv = totals.portfolioValue, ty = {};
      holdings.forEach(function (h) { ty[h.assetType] = (ty[h.assetType] || 0) + h.value; alloc.byHolding.push({ symbol: h.symbol, value: h.value, pct: h.value / tv * 100 }); });
      if (cashTracked && cash > 0) { ty.cash = (ty.cash || 0) + cash; alloc.byHolding.push({ symbol: 'Cash', value: cash, pct: cash / tv * 100 }); }
      Object.keys(ty).forEach(function (k) { alloc.byType.push({ type: k, value: ty[k], pct: ty[k] / tv * 100 }); });
      alloc.byType.sort(function (a, b) { return b.value - a.value; }); alloc.byHolding.sort(function (a, b) { return b.value - a.value; });
    }
    return { holdings: holdings, totals: totals, allocation: alloc, closed: order.filter(function (s) { return !(pos[s].qty > 0); }).map(function (s) { return { symbol: s, realized: pos[s].realized }; }) };
  }
  function priceOf(L, sym, asOf) {
    var m = L.px[sym]; if (!m) return null; var best = null;
    Object.keys(m).forEach(function (d) { if ((!asOf || d <= asOf) && (!best || d > best)) best = d; });
    return best ? { price: m[best], date: best } : null;
  }

  // ── changes (each returns { ledger, error?, ... }; the input is never modified) ──
  function stamp(L, nowIso) { L.updatedAt = nowIso; return L; }
  function newId(L, nowIso) { var id; var n = 0; do { id = 't_' + nowIso.replace(/[^0-9]/g, '').slice(0, 14) + '_' + (++n); } while (L.tx[id]); return id; }
  function cleanTx(t) {
    var o = { type: t.type, date: t.date, note: str(t.note, 200) };
    if (t.type === 'buy' || t.type === 'sell') { o.symbol = str(t.symbol, 20).toUpperCase(); o.name = str(t.name, 80); o.assetType = ASSET_TYPES.indexOf(t.assetType) >= 0 ? t.assetType : 'other'; o.qty = round8(Number(t.qty)); o.price = Number(t.price); }
    else o.amount = Number(t.amount);
    return o;
  }
  function addTx(raw, input, today, nowIso) {
    var errs = checkTx(input, today); if (errs.length) return { error: errs.join(' '), errors: errs };
    var L = clone(normalize(raw)), t = cleanTx(input); t.id = newId(L, nowIso); t.at = nowIso; L.tx[t.id] = t;
    var c = compute(L, today); if (c.totals.problems.length) return { error: c.totals.problems[0].msg, errors: c.totals.problems.map(function (p) { return p.msg; }) };
    return { ledger: stamp(L, nowIso), id: t.id };
  }
  function editTx(raw, id, input, today, nowIso) {
    var L = clone(normalize(raw)), old = L.tx[id]; if (!old || old.voidedAt) return { error: 'That entry no longer exists.' };
    var errs = checkTx(input, today); if (errs.length) return { error: errs.join(' '), errors: errs };
    var t = cleanTx(input); t.id = id; t.at = old.at; t.editedAt = nowIso; t.rev = (old.rev || []).concat([{ at: nowIso, was: { type: old.type, date: old.date, symbol: old.symbol, name: old.name, assetType: old.assetType, qty: old.qty, price: old.price, amount: old.amount, note: old.note } }]).slice(-20);
    L.tx[id] = t; var c = compute(L, today); if (c.totals.problems.length) return { error: c.totals.problems[0].msg, errors: c.totals.problems.map(function (p) { return p.msg; }) };
    return { ledger: stamp(L, nowIso), id: id };
  }
  // An entry is never deleted: voiding keeps it in the history and removes it from every figure.
  function voidTx(raw, id, today, nowIso) {
    var L = clone(normalize(raw)), t = L.tx[id]; if (!t || t.voidedAt) return { error: 'That entry no longer exists.' };
    t.voidedAt = nowIso; var c = compute(L, today); if (c.totals.problems.length) { return { error: 'Removing this entry would leave a later sale larger than the holding. Edit or remove that sale first.' }; }
    return { ledger: stamp(L, nowIso), id: id };
  }
  function restoreTx(raw, id, today, nowIso) {
    var L = clone(normalize(raw)), t = L.tx[id]; if (!t || !t.voidedAt) return { error: 'That entry is not removed.' };
    delete t.voidedAt; var c = compute(L, today); if (c.totals.problems.length) return { error: c.totals.problems[0].msg };
    return { ledger: stamp(L, nowIso), id: id };
  }
  // prices: { SYMBOL: price } recorded for one date (history is kept, a date is never duplicated: the same date replaces)
  function setPrices(raw, prices, date, today, nowIso) {
    if (!isDay(date) || date > today) return { error: 'Enter a valid price date (not in the future).' };
    var L = clone(normalize(raw)), n = 0;
    Object.keys(prices || {}).forEach(function (sym) {
      var v = prices[sym]; if (v === '' || v == null) return; var p = Number(v); if (!isNum(p) || p < 0) return; var S = str(sym, 20).toUpperCase(); if (!S) return;
      L.px[S] = L.px[S] || {}; L.px[S][date] = p; n++;
    });
    if (!n) return { error: 'Enter at least one price.' };
    return { ledger: stamp(L, nowIso), updated: n };
  }
  function upsertSnapshot(raw, input, today, nowIso) {
    var d = input && input.date, v = input && input.value, c = input && input.contrib;
    if (!isDay(d)) return { error: 'Enter a valid snapshot date.' };
    if (d > today) return { error: 'A snapshot cannot be dated in the future.' };
    if (d < INCEPTION) return { error: 'The portfolio began in 2021: use a date from 2021-01-01.' };
    v = v === '' || v == null ? NaN : Number(v); if (!isNum(v) || v < 0) return { error: 'Enter the actual portfolio value on that date (zero or more).' };
    c = c === '' || c == null ? null : Number(c); if (c !== null && !isNum(c)) return { error: 'Net contributions must be a number, or left empty if unknown.' };
    var L = clone(normalize(raw)), old = L.snaps[d], replaced = !!old;
    var s = { date: d, value: v, contrib: c, src: input && input.src === 'prices' ? 'prices' : 'manual', at: nowIso, prev: old ? (old.prev || []).concat([{ at: old.at, value: old.value, contrib: old.contrib, src: old.src }]).slice(-10) : [] };
    L.snaps[d] = s; return { ledger: stamp(L, nowIso), replaced: replaced };
  }
  // The value of the portfolio on ONE date, only when it can be stated honestly: the holdings are those held ON that date (never today's holdings for an earlier date), every one of them
  // has a market price recorded for exactly that date, and the cash balance is consistent. Otherwise: not available, with the reason.
  function valuationFor(raw, date, today) {
    if (!isDay(date) || date > today) return { ok: false, reason: 'date' };
    if (date < INCEPTION) return { ok: false, reason: 'before_2021' };
    var L = normalize(raw), c = compute(L, date), t = c.totals;
    if (!t.hasData || (!c.holdings.length && !t.cashTracked)) return { ok: false, reason: 'no_holdings' };
    if (t.problems.length) return { ok: false, reason: 'ledger_problem', detail: t.problems[0].msg };
    var missing = c.holdings.filter(function (h) { return h.priceDate !== date; }).map(function (h) { return h.symbol; });
    if (missing.length) return { ok: false, reason: 'prices', missing: missing };
    if (t.cashShortfall) return { ok: false, reason: 'cash' };
    if (t.portfolioValue == null) return { ok: false, reason: 'incomplete' };
    return { ok: true, value: t.portfolioValue, contrib: t.netContributions };
  }
  // After a complete set of prices is saved: record (or update) the dated snapshot. A snapshot the CEO typed by hand is never replaced by this; an earlier automatic one for the same date is updated
  // and its previous value kept in its revision history.
  function autoSnapshot(raw, date, today, nowIso) {
    var v = valuationFor(raw, date, today); if (!v.ok) return { skipped: v };
    var L = normalize(raw), ex = L.snaps[date];
    if (ex && ex.src !== 'prices') return { skipped: { reason: 'manual_exists', value: ex.value } };
    var r = upsertSnapshot(L, { date: date, value: v.value, contrib: v.contrib, src: 'prices' }, today, nowIso);
    if (r.error) return { skipped: { reason: 'invalid', detail: r.error } };
    return { ledger: r.ledger, replaced: r.replaced, value: v.value, contrib: v.contrib };
  }
  function removeSnapshot(raw, date, nowIso) {
    var L = clone(normalize(raw)); if (!L.snaps[date]) return { error: 'That snapshot no longer exists.' };
    // kept as a record of what was entered: moved out of the series
    L.snaps[date].removedAt = nowIso; var keep = clone(L.snaps[date]); delete L.snaps[date];
    L.removedSnaps = (L.removedSnaps || []).concat([keep]).slice(-50);
    return { ledger: stamp(L, nowIso) };
  }

  // ── history: recorded snapshots only ──
  function series(raw) { var L = normalize(raw); return Object.keys(L.snaps).sort().map(function (d) { return L.snaps[d]; }); }
  function mkey(d) { return d.slice(0, 7); }
  function qkey(d) { return d.slice(0, 4) + '-Q' + (Math.floor((+d.slice(5, 7) - 1) / 3) + 1); }
  function ykey(d) { return d.slice(0, 4); }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function label(mode, key, date) {
    if (mode === 'monthly') return MON[+key.slice(5, 7) - 1] + ' ' + key.slice(0, 4);
    if (mode === 'quarterly') return key.slice(5) + ' ' + key.slice(0, 4);
    if (mode === 'yearly') return key;
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(date); return MON[+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1];
  }
  function periodsBetween(mode, a, b) {   // every period key from a to b (inclusive), to count what is missing
    var out = [], y = +a.slice(0, 4), m = +a.slice(5, 7) || 1, guard = 0;
    if (mode === 'yearly') { for (var yy = +a; yy <= +b; yy++) out.push(String(yy)); return out; }
    if (mode === 'quarterly') { var q = Math.floor((m - 1) / 3), end = b; while (guard++ < 400) { var k = y + '-Q' + (q + 1); out.push(k); if (k === end) break; q++; if (q > 3) { q = 0; y++; } } return out; }
    var ym = a; while (guard++ < 1200) { out.push(ym); if (ym === b) break; var yy2 = +ym.slice(0, 4), mm = +ym.slice(5, 7) + 1; if (mm > 12) { mm = 1; yy2++; } ym = yy2 + '-' + (mm < 10 ? '0' : '') + mm; }
    return out;
  }
  // mode: 'monthly' (the last 24 months), 'quarterly', 'yearly', 'all' (every recorded snapshot). Value of a period = the LAST value recorded in it.
  function aggregate(raw, mode, today) {
    var s = series(raw), res = { mode: mode, points: [], missing: [], first: s.length ? s[0].date : null, last: s.length ? s[s.length - 1].date : null, recorded: s.length };
    if (!s.length) return res;
    if (mode === 'all') { res.points = s.map(function (p) { return { key: p.date, label: label('all', p.date, p.date), date: p.date, value: p.value, contrib: p.contrib }; }); return res; }
    var kf = mode === 'monthly' ? mkey : mode === 'quarterly' ? qkey : ykey, by = {};
    s.forEach(function (p) { by[kf(p.date)] = p; });   // sorted ascending: the last snapshot of each period wins
    var keys = Object.keys(by).sort(), startKey = keys[0];
    if (mode === 'monthly') { var cut = today ? (function () { var y = +today.slice(0, 4), m = +today.slice(5, 7) - 23; while (m < 1) { m += 12; y--; } return y + '-' + (m < 10 ? '0' : '') + m; })() : null; if (cut) keys = keys.filter(function (k) { return k >= cut; }); startKey = keys[0]; if (!keys.length) return res; }
    keys.forEach(function (k) { var p = by[k]; res.points.push({ key: k, label: label(mode, k, p.date), date: p.date, value: p.value, contrib: p.contrib }); });
    var span = periodsBetween(mode, keys[0], keys[keys.length - 1]); res.missing = span.filter(function (k) { return !by[k]; });
    res.periods = span.length; return res;
  }
  // Investment gain at a snapshot needs the net contributions recorded with it; otherwise unavailable (never estimated).
  function snapshotGain(p) { if (!p || !isNum(p.contrib)) return { available: false }; var g = p.value - p.contrib; return { available: true, gain: g, pct: p.contrib > 0 ? g / p.contrib * 100 : null }; }
  // Between two snapshots: change in value (includes money added) versus investment return (money added removed). Needs contributions at both ends.
  function change(p0, p1) {
    if (!p0 || !p1) return { available: false };
    var dv = p1.value - p0.value;
    if (!isNum(p0.contrib) || !isNum(p1.contrib)) return { valueChange: dv, available: false };
    var flow = p1.contrib - p0.contrib, gain = dv - flow, base = p0.value + flow;
    return { valueChange: dv, flow: flow, available: true, gain: gain, pct: base > 0 ? gain / base * 100 : null };
  }

  // ── what the CEO Homepage and the Overview show ──
  function summary(raw, today) {
    var L = normalize(raw), c = compute(L, today), t = c.totals, s = series(L);
    var out = { state: !t.hasData ? 'none' : (t.portfolioValue == null ? 'incomplete' : 'ok'), value: t.portfolioValue, invested: t.hasData ? t.cost : null, gain: t.unrealized, pct: t.unrealizedPct, cash: t.cash, cashShortfall: t.cashShortfall, realized: t.realized,
      missing: t.missingPrices, problems: t.problems, lastUpdated: L.updatedAt ? L.updatedAt.slice(0, 10) : null, spark: s.map(function (p) { return p.value; }).slice(-12), recorded: s.length };
    out.status = out.state !== 'ok' || t.unrealized == null ? 'unavailable' : t.unrealized > EPS ? 'positive' : t.unrealized < -EPS ? 'negative' : 'neutral';
    return out;
  }

  root.InvLedger = { TYPES: TYPES, ASSET_TYPES: ASSET_TYPES, INCEPTION: INCEPTION, empty: empty, normalize: normalize, checkTx: checkTx, compute: compute, addTx: addTx, editTx: editTx, voidTx: voidTx, restoreTx: restoreTx, setPrices: setPrices, upsertSnapshot: upsertSnapshot, valuationFor: valuationFor, autoSnapshot: autoSnapshot, removeSnapshot: removeSnapshot,
    series: series, aggregate: aggregate, snapshotGain: snapshotGain, change: change, summary: summary, priceOf: function (raw, sym, asOf) { return priceOf(normalize(raw), String(sym).toUpperCase(), asOf); }, isDay: isDay };
})(typeof window !== 'undefined' ? window : globalThis);
