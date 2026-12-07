/* Investment — manual portfolio pages (CEO order 2026-12-07). Admin only. Renders the four existing Investment tabs from the CEO-entered ledger (D.portfolio.ledger, see invLedger.js).
 * Everything shown is labelled CEO-entered, not externally verified. Nothing connects to Robinhood, Delta or any market-data service. Saving goes through the existing saveAppState(). */
(function (root) {
  'use strict';
  if (root.InvManual) return;
  var I = root.InvLedger;
  var ST = { chart: 'all', editing: null, snapEditing: null, msg: '', ok: true, type: 'buy', prefill: null };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var isAdmin = function () { return typeof currentUser !== 'undefined' && !!currentUser && currentUser.id === 'admin'; };   // page-level bindings (let/const) are not window properties: read them by name
  var D_ = function () { return typeof D !== 'undefined' ? D : null; };
  var ledger = function () { var d = D_(); return d && d.portfolio && d.portfolio.ledger ? d.portfolio.ledger : null; };
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function fmt0(n) { return typeof n === 'number' && isFinite(n) ? Math.round(Math.abs(n)).toLocaleString('en-US') : '—'; }
  function money(n, d) { return typeof n === 'number' && isFinite(n) ? (n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }) : '—'; }
  function sgnMoney(n, d) { return typeof n === 'number' && isFinite(n) ? (n > 0 ? '+' : n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }) : '—'; }
  function sgnPct(n, d) { return typeof n === 'number' && isFinite(n) ? (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(d == null ? 2 : d) + '%' : '—'; }
  function qty(n) { return typeof n === 'number' ? String(Math.round(n * 1e8) / 1e8) : '—'; }
  function dLong(iso) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(iso || '')); return m ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[2] - 1] + ' ' + (+m[3]) + ', ' + m[1] : '—'; }
  var COL = { pos: '#72D5A0', neg: '#F18B8B', gold: '#D7B66A', grey: '#929BAA' };
  var tone = function (n) { return typeof n !== 'number' || !isFinite(n) ? COL.grey : n > 0 ? COL.pos : n < 0 ? COL.neg : COL.grey; };

  function style() {
    if (document.getElementById('invCss')) return;
    var s = document.createElement('style'); s.id = 'invCss';
    s.textContent = [
      '.inv-wrap{color:#F2F4F8;font-family:"Syne",sans-serif;max-width:1240px}.inv-wrap *{box-sizing:border-box}',
      '.inv-hd{border:1px solid #D7B66A;border-radius:16px;padding:16px;background:#0d111a}.inv-hd-top{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}',
      '.inv-ttl{display:flex;align-items:center;gap:12px}.inv-ttl svg{width:42px;height:42px}.inv-ttl h2{margin:0;font-size:27px;font-weight:800;line-height:1.1}.inv-ttl h2 em{font-style:normal;color:#D7B66A}.inv-ttl div div{color:#929BAA;font-size:14px}',
      '.inv-pill{display:inline-flex;align-items:center;gap:6px;border:1px solid #72D5A0;color:#72D5A0;background:#72D5A01f;border-radius:999px;padding:4px 14px;font-size:14px;font-weight:700}',
      '.inv-tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-top:14px}@media(max-width:900px){.inv-tiles{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:520px){.inv-tiles{grid-template-columns:minmax(0,1fr)}}',
      '.inv-tile{background:#111620;border:1px solid #2B313D;border-radius:14px;padding:14px;display:flex;gap:12px;align-items:center;min-width:0}.inv-tile svg{flex:0 0 34px;width:34px;height:34px}.inv-tl{font-size:13px;color:#C8CFDB}.inv-tv{font-size:28px;font-weight:800;line-height:1.15;margin-top:2px;overflow-wrap:anywhere}.inv-tn{font-size:11.5px;color:#929BAA;margin-top:2px}',
      '.inv-card{background:#111620;border:1px solid #2B313D;border-radius:16px;padding:14px;margin-top:14px;min-width:0}.inv-card h3{margin:0 0 8px;font-size:18px;font-weight:800}',
      '.inv-chart-h{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px}.inv-seg{display:flex;gap:8px;flex-wrap:wrap}.inv-seg button{background:#161C28;border:1px solid #2B313D;color:#F2F4F8;border-radius:999px;padding:7px 16px;font-size:13px;font-weight:700;cursor:pointer;min-height:36px}.inv-seg button.on{background:#D7B66A;color:#10131a;border-color:#D7B66A}',
      '.inv-chart{position:relative}.inv-chart svg{width:100%;height:auto;display:block}.inv-tip{position:absolute;pointer-events:none;background:#0d111a;border:1px solid #D7B66A;border-radius:10px;padding:8px 10px;font-size:12px;line-height:1.4;white-space:nowrap;z-index:5;display:none}.inv-tip b{font-size:15px}',
      '.inv-note{font-size:12.5px;color:#929BAA;line-height:1.5;margin-top:6px}.inv-warn{border:1px solid #d9a03a;background:#d9a03a14;border-radius:10px;padding:8px 10px;font-size:12.5px;color:#f0c060;margin-top:8px}',
      '.inv-foot{display:flex;gap:16px;flex-wrap:wrap;justify-content:space-between;border:1px solid #D7B66A;border-radius:12px;padding:12px 14px;margin-top:14px;font-size:14px;color:#C8CFDB;background:#0d111a}.inv-foot span{display:flex;align-items:center;gap:8px}',
      '.inv-tag{display:inline-block;border:1px solid #D7B66A66;color:#D7B66A;border-radius:6px;padding:1px 8px;font-size:11px;font-weight:700;letter-spacing:.4px}',
      '.inv-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;align-items:end}.inv-form label{display:block;font-size:11.5px;color:#929BAA;margin-bottom:3px}.inv-form input,.inv-form select{width:100%;background:#0d111a;border:1px solid #2B313D;border-radius:8px;color:#F2F4F8;padding:9px 10px;font-size:14px;min-height:40px;font-family:inherit}',
      '.inv-form[data-t=deposit] .inv-fa,.inv-form[data-t=withdraw] .inv-fa,.inv-form[data-t=cash_set] .inv-fa{display:none}.inv-form[data-t=buy] .inv-fc,.inv-form[data-t=sell] .inv-fc{display:none}',
      '.inv-btn{background:#D7B66A;color:#10131a;border:0;border-radius:10px;padding:10px 18px;font-weight:800;font-size:14px;cursor:pointer;min-height:40px}.inv-btn.sec{background:#161C28;color:#D7B66A;border:1px solid #D7B66A66}.inv-btn.sm{padding:5px 10px;font-size:12px;min-height:30px}',
      '.inv-msg{margin-top:8px;font-size:13px;font-weight:700}.inv-tbl{width:100%;border-collapse:collapse;font-size:13px}.inv-tbl th{font-size:11px;color:#929BAA;text-align:left;font-weight:700;letter-spacing:.5px;padding:6px 8px;border-bottom:1px solid #2B313D;white-space:nowrap}.inv-tbl td{padding:8px;border-bottom:1px solid #1d2330;vertical-align:top}.inv-tbl .r{text-align:right}.inv-tbl tr.void td{opacity:.45;text-decoration:line-through}',
      '.inv-scroll{overflow-x:auto}.inv-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}@media(max-width:900px){.inv-two{grid-template-columns:minmax(0,1fr)}}',
    ].join('\n');
    document.head.appendChild(s);
  }

  // ── icons ──
  var IC = {
    bars: '<svg viewBox="0 0 40 40"><rect x="5" y="22" width="7" height="13" rx="1.5" fill="#D7B66A"/><rect x="16" y="14" width="7" height="21" rx="1.5" fill="#D7B66A"/><rect x="27" y="5" width="7" height="30" rx="1.5" fill="#D7B66A"/></svg>',
    coins: '<svg viewBox="0 0 40 40"><ellipse cx="20" cy="9" rx="12" ry="4.5" fill="none" stroke="#D7B66A" stroke-width="2.4"/><path d="M8 9v7c0 2.5 5.4 4.5 12 4.5S32 18.5 32 16V9M8 16v7c0 2.5 5.4 4.5 12 4.5S32 25.5 32 23v-7M8 23v7c0 2.5 5.4 4.5 12 4.5S32 32.5 32 30v-7" fill="none" stroke="#D7B66A" stroke-width="2.4"/></svg>',
    trend: function (c) { return '<svg viewBox="0 0 40 40"><path d="M5 30l10-10 7 6 13-15" fill="none" stroke="' + c + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M27 11h8v8" fill="none" stroke="' + c + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>'; },
    pct: function (c) { return '<svg viewBox="0 0 40 40"><circle cx="12" cy="12" r="5" fill="none" stroke="' + c + '" stroke-width="3"/><circle cx="28" cy="28" r="5" fill="none" stroke="' + c + '" stroke-width="3"/><path d="M31 8L9 32" stroke="' + c + '" stroke-width="3" stroke-linecap="round"/></svg>'; },
  };

  // ── the figures ──
  function model() { var L = ledger(), t = today(); return { L: L, c: I.compute(L, t), s: I.summary(L, t), t: t }; }
  function tiles(m) {
    var s = m.s, none = s.state === 'none', inc = s.state === 'incomplete';
    var why = none ? 'No portfolio entered yet' : inc ? 'Market price missing: ' + s.missing.join(', ') : '';
    var T = function (icon, label, value, color, note) { return '<div class="inv-tile">' + icon + '<div><div class="inv-tl">' + esc(label) + '</div><div class="inv-tv" style="color:' + color + '">' + value + '</div>' + (note ? '<div class="inv-tn">' + esc(note) + '</div>' : '') + '</div></div>'; };
    var gc = s.state !== 'ok' ? COL.grey : tone(s.gain);
    return '<div class="inv-tiles" data-inv-tiles>' +
      T(IC.bars, 'Portfolio value', s.value == null ? '—' : money(s.value), s.value == null ? COL.grey : '#F2F4F8', s.value == null ? why : (s.cashShortfall ? 'cash not counted: purchases recorded exceed contributions recorded' : s.cash != null ? 'includes ' + money(s.cash) + ' cash' : '')) +
      T(IC.coins, 'Invested capital', s.invested == null ? '—' : money(s.invested), s.invested == null ? COL.grey : '#F2F4F8', s.invested == null ? why : 'cost basis of what is held') +
      T(IC.trend(gc), 'Total unrealized gain', s.gain == null ? '—' : sgnMoney(s.gain), gc, s.gain == null ? why : '') +
      T(IC.pct(gc), 'Unrealized return', s.pct == null ? '—' : sgnPct(s.pct), gc, s.pct == null ? why : '') + '</div>';
  }

  // ── chart ──
  var MODES = [['monthly', 'Monthly'], ['quarterly', 'Quarterly'], ['yearly', 'Yearly'], ['all', 'All time']];
  function niceMax(v) { if (!(v > 0)) return 1000; var p = Math.pow(10, Math.floor(Math.log10(v))), m = v / p, n = m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10; return n * p; }
  function chartSvg(agg) {
    var pts = agg.points; if (!pts.length) return '';
    var W = 920, H = 340, ml = 78, mr = 22, mt = 20, mb = 38, iw = W - ml - mr, ih = H - mt - mb;
    var ts = pts.map(function (p) { return Date.parse(p.date + 'T00:00:00Z'); }), t0 = ts[0], t1 = ts[ts.length - 1], span = t1 - t0 || 1;
    var vmax = niceMax(Math.max.apply(null, pts.map(function (p) { return p.value; })) * 1.05);
    var X = function (i) { return pts.length === 1 ? ml + iw / 2 : ml + (ts[i] - t0) / span * iw; }, Y = function (v) { return mt + ih - v / vmax * ih; };
    var thr = { monthly: 45, quarterly: 135, yearly: 548, all: 70 }[agg.mode] * 86400000;
    var g = '<defs><linearGradient id="invg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2fd36b" stop-opacity=".45"/><stop offset="100%" stop-color="#2fd36b" stop-opacity=".02"/></linearGradient></defs>';
    for (var k = 0; k <= 5; k++) { var v = vmax * k / 5, y = Y(v); g += '<line x1="' + ml + '" x2="' + (W - mr) + '" y1="' + y + '" y2="' + y + '" stroke="#ffffff14"/><text x="' + (ml - 8) + '" y="' + (y + 4) + '" text-anchor="end" fill="#C8CFDB" font-size="13">$' + Math.round(v).toLocaleString('en-US') + '</text>'; }
    var runs = [], cur = [0];
    for (var i = 1; i < pts.length; i++) { if (ts[i] - ts[i - 1] <= thr) cur.push(i); else { runs.push(cur); cur = [i]; } } runs.push(cur);
    var base = mt + ih, gaps = '';
    runs.forEach(function (r) { if (r.length > 1) { var d = r.map(function (i, j) { return (j ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(pts[i].value).toFixed(1); }).join(' '); g += '<path d="' + d + ' L' + X(r[r.length - 1]).toFixed(1) + ' ' + base + ' L' + X(r[0]).toFixed(1) + ' ' + base + ' Z" fill="url(#invg)"/><path d="' + d + '" fill="none" stroke="#2fd36b" stroke-width="2.6" stroke-linejoin="round"/>'; } });
    for (var j = 1; j < runs.length; j++) { var a = runs[j - 1][runs[j - 1].length - 1], b = runs[j][0]; gaps += '<line data-inv-gap x1="' + X(a).toFixed(1) + '" y1="' + Y(pts[a].value).toFixed(1) + '" x2="' + X(b).toFixed(1) + '" y2="' + Y(pts[b].value).toFixed(1) + '" stroke="#929BAA" stroke-width="1.6" stroke-dasharray="5 5"/>'; }
    g += gaps;
    // x labels: year starts for long spans, otherwise the points' own labels (thinned)
    if (span > 1.6 * 365 * 86400000) { var y0 = +pts[0].date.slice(0, 4), y1 = +pts[pts.length - 1].date.slice(0, 4); for (var yy = y0; yy <= y1; yy++) { var tt = Date.parse(yy + '-01-01T00:00:00Z'); var xx = pts.length === 1 ? ml + iw / 2 : ml + (Math.max(tt, t0) - t0) / span * iw; g += '<text x="' + xx.toFixed(1) + '" y="' + (H - 12) + '" text-anchor="middle" fill="#C8CFDB" font-size="14">' + yy + '</text>'; } }
    else { var step = Math.ceil(pts.length / 8); pts.forEach(function (p, i) { if (i % step === 0 || i === pts.length - 1) g += '<text x="' + X(i).toFixed(1) + '" y="' + (H - 12) + '" text-anchor="middle" fill="#C8CFDB" font-size="13">' + esc(p.label) + '</text>'; }); }
    pts.forEach(function (p, i) {
      var gain = I.snapshotGain(p), tip = ['<b>$' + Math.round(p.value).toLocaleString('en-US') + '</b>', esc(p.mode === 'all' || agg.mode === 'all' ? dLong(p.date) : p.label + ' (recorded ' + dLong(p.date) + ')'), p.contrib != null ? 'Net contributions $' + Math.round(p.contrib).toLocaleString('en-US') : 'Net contributions not recorded', gain.available ? 'Gain vs contributions ' + sgnMoney(gain.gain) + (gain.pct != null ? ' (' + sgnPct(gain.pct) + ')' : '') : 'Investment return unavailable'].join('<br>');
      g += '<circle data-inv-pt cx="' + X(i).toFixed(1) + '" cy="' + Y(p.value).toFixed(1) + '" r="' + (i === pts.length - 1 ? 6 : 3.6) + '" fill="#2fd36b" stroke="' + (i === pts.length - 1 ? '#fff' : '#0d111a') + '" stroke-width="2"/><circle data-inv-hit data-tip="' + esc(tip) + '" cx="' + X(i).toFixed(1) + '" cy="' + Y(p.value).toFixed(1) + '" r="15" fill="transparent"/>';
    });
    g += '<line x1="' + ml + '" x2="' + (W - mr) + '" y1="' + base + '" y2="' + base + '" stroke="#ffffff55"/>';
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Portfolio value history">' + g + '</svg>';
  }
  function chartCard(m) {
    var agg = I.aggregate(m.L, ST.chart, m.t), pts = agg.points;
    var seg = '<div class="inv-seg" role="group" aria-label="History view">' + MODES.map(function (x) { return '<button type="button" data-inv-act="chart:' + x[0] + '" class="' + (ST.chart === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>';
    var body;
    if (!agg.recorded) body = '<div class="inv-note" data-inv-nohist style="padding:30px 6px;font-size:14px">No history has been recorded yet. Add the actual portfolio value on any date from 2021 in <b>Holdings &amp; balances → Record a portfolio snapshot</b>. Nothing is estimated or filled in.</div>';
    else if (!pts.length) body = '<div class="inv-note" data-inv-nohist style="padding:30px 6px;font-size:14px">No value was recorded in this view\'s period. Recorded history: ' + esc(dLong(agg.first)) + ' to ' + esc(dLong(agg.last)) + '. Try Yearly or All time.</div>';
    else body = '<div class="inv-chart" data-inv-chart>' + chartSvg(agg) + '<div class="inv-tip" id="invTip"></div></div>';
    var note = '';
    if (agg.recorded) {
      var what = { monthly: 'the last 24 months, one point per month (the last value recorded in it)', quarterly: 'one point per quarter (the last value recorded in it)', yearly: 'one point per year (the last value recorded in it)', all: 'every recorded snapshot' }[ST.chart];
      note = '<div class="inv-note" data-inv-chartnote>Showing ' + what + '. Recorded history runs ' + esc(dLong(agg.first)) + ' to ' + esc(dLong(agg.last)) + ' (' + agg.recorded + ' snapshot' + (agg.recorded === 1 ? '' : 's') + '). Only values you recorded are plotted; dashed lines mark stretches with no record.</div>';
      if (agg.missing && agg.missing.length) note += '<div class="inv-warn" data-inv-missing>Missing data: ' + agg.missing.length + ' ' + ({ monthly: 'month', quarterly: 'quarter', yearly: 'year', all: 'period' }[ST.chart]) + (agg.missing.length === 1 ? '' : 's') + ' in this range ha' + (agg.missing.length === 1 ? 's' : 've') + ' no recorded value (' + esc(agg.missing.slice(0, 6).join(', ')) + (agg.missing.length > 6 ? ', …' : '') + '). They are left empty, not estimated.</div>';
    }
    return '<div class="inv-card"><div class="inv-chart-h"><h3>Portfolio Value History</h3>' + seg + '</div>' + body + note + '</div>';
  }
  function footStrip(m) {
    return '<div class="inv-foot"><span>' + IC.coins.replace('<svg', '<svg style="width:26px;height:26px"') + 'Data source: Manual entry <span class="inv-tag">CEO-ENTERED · NOT EXTERNALLY VERIFIED</span></span><span>Last updated: <b>' + (m.s.lastUpdated ? esc(dLong(m.s.lastUpdated)) : 'never') + '</b></span></div>';
  }

  function header(m, title) {
    return '<div class="inv-hd"><div class="inv-hd-top"><div class="inv-ttl">' + IC.bars + '<div><h2>Investment <em>' + esc(title) + '</em></h2><div>Long-term portfolio · Manually managed</div></div></div><span class="inv-pill">● Active</span></div>' + tiles(m) + '</div>';
  }

  // ── Overview ──
  function overview() {
    var m = model();
    var warn = m.s.problems && m.s.problems.length ? '<div class="inv-warn">' + esc(m.s.problems[0].msg) + ' Fix it in Holdings &amp; balances.</div>' : '';
    return '<div class="inv-wrap" data-inv-page="overview">' + header(m, 'Overview') + warn + chartCard(m) + footStrip(m) + '</div>';
  }

  // ── Holdings & balances ──
  function formHtml(m) {
    var e = ST.editing && m.L && m.L.tx && m.L.tx[ST.editing] ? m.L.tx[ST.editing] : null, p = ST.prefill || {}, v = function (k, d) { var x = e ? e[k] : p[k]; return x == null ? (d == null ? '' : d) : x; };
    var type = e ? e.type : (p.type || ST.type), held = m.c.holdings.map(function (h) { return h.symbol; });
    var sel = function (o, cur) { return o.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === cur ? ' selected' : '') + '>' + x[1] + '</option>'; }).join(''); };
    return '<form class="inv-form" id="invTxForm" data-t="' + esc(type) + '" onsubmit="return false">' +
      '<div><label>What</label><select id="inv-type" data-inv-type>' + sel([['buy', 'Buy / add purchase'], ['sell', 'Sell'], ['deposit', 'Cash contribution (deposit)'], ['withdraw', 'Cash withdrawal'], ['cash_set', 'Set cash balance']], type) + '</select></div>' +
      '<div><label>Date</label><input type="date" id="inv-date" max="' + m.t + '" value="' + esc(v('date', m.t)) + '"></div>' +
      '<div class="inv-fa"><label>Symbol</label><input id="inv-symbol" list="invSyms" maxlength="20" placeholder="AAPL, VTI, BTC" value="' + esc(v('symbol')) + '"><datalist id="invSyms">' + held.map(function (s) { return '<option value="' + esc(s) + '">'; }).join('') + '</datalist></div>' +
      '<div class="inv-fa"><label>Asset name</label><input id="inv-name" maxlength="80" value="' + esc(v('name')) + '"></div>' +
      '<div class="inv-fa"><label>Asset type</label><select id="inv-atype">' + sel([['stock', 'Stock'], ['etf', 'ETF'], ['crypto', 'Cryptocurrency'], ['other', 'Other']], v('assetType', 'stock')) + '</select></div>' +
      '<div class="inv-fa"><label>Quantity (fractions allowed)</label><input id="inv-qty" type="number" step="any" min="0" value="' + esc(v('qty')) + '"></div>' +
      '<div class="inv-fa"><label>Price per unit ($)</label><input id="inv-price" type="number" step="any" min="0" value="' + esc(v('price')) + '"></div>' +
      '<div class="inv-fc"><label>Amount ($)</label><input id="inv-amount" type="number" step="any" min="0" value="' + esc(v('amount')) + '"></div>' +
      '<div><label>Note (optional)</label><input id="inv-note" maxlength="200" value="' + esc(v('note')) + '"></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="inv-btn" data-inv-act="tx-save">' + (e ? 'Update entry' : 'Save entry') + '</button>' + (e || ST.prefill ? '<button type="button" class="inv-btn sec" data-inv-act="tx-cancel">Cancel</button>' : '') + '</div></form>';
  }
  function holdingsTable(m) {
    if (!m.c.holdings.length) return '<div class="inv-note">No holdings yet. Record a purchase above.</div>';
    var tv = m.s.value;
    return '<div class="inv-scroll"><table class="inv-tbl" data-inv-holdings><thead><tr><th>Asset</th><th class="r">Quantity</th><th class="r">Avg cost</th><th class="r">Cost basis</th><th class="r">Price</th><th class="r">Value</th><th class="r">Gain / loss</th><th class="r">Return</th><th class="r">Share</th></tr></thead><tbody>' + m.c.holdings.map(function (h) {
      var pr = h.price == null ? '<span style="color:#d9a03a">no price</span>' : money(h.price, 2) + '<div class="inv-tn">' + esc(dLong(h.priceDate)) + '</div>';
      return '<tr data-sym="' + esc(h.symbol) + '"><td><b>' + esc(h.symbol) + '</b><div class="inv-tn">' + esc(h.name || '') + ' · ' + esc(h.assetType) + '</div></td><td class="r">' + qty(h.qty) + '</td><td class="r">' + money(h.avgCost, 2) + '</td><td class="r">' + money(h.cost, 2) + '</td><td class="r">' + pr + '</td><td class="r">' + (h.value == null ? '—' : money(h.value, 2)) + '</td><td class="r" style="color:' + tone(h.gain) + '">' + (h.gain == null ? '—' : sgnMoney(h.gain, 2)) + '</td><td class="r" style="color:' + tone(h.returnPct) + '">' + (h.returnPct == null ? '—' : sgnPct(h.returnPct)) + '</td><td class="r">' + (h.value != null && tv ? (h.value / tv * 100).toFixed(1) + '%' : '—') + '</td></tr>';
    }).join('') + '</tbody></table></div>' + (m.s.cash != null ? '<div class="inv-note">Cash balance (from your entries): <b>' + money(m.s.cash, 2) + '</b>' + (m.s.cash < 0 ? ' — negative: purchases recorded exceed the contributions recorded. Add the missing contribution or set the cash balance.' : '') + '</div>' : '');
  }
  function priceForm(m) {
    if (!m.c.holdings.length) return '<div class="inv-note">Prices are entered for assets you hold.</div>';
    return '<div class="inv-form" id="invPxForm"><div><label>Price date</label><input type="date" id="inv-pxdate" max="' + m.t + '" value="' + m.t + '"></div>' + m.c.holdings.map(function (h) { return '<div><label>' + esc(h.symbol) + ' price ($)</label><input type="number" step="any" min="0" data-inv-px="' + esc(h.symbol) + '" placeholder="' + (h.price != null ? esc(String(h.price)) : 'enter price') + '"></div>'; }).join('') + '<div><button type="button" class="inv-btn" data-inv-act="px-save">Save prices</button></div></div><div class="inv-note">Market prices are typed from Delta or Robinhood. The newest price date is used for current value; older prices are kept.</div>';
  }
  function snapForm(m) {
    var ed = ST.snapEditing && m.L && m.L.snaps ? m.L.snaps[ST.snapEditing] : null, d = ed ? ed.date : m.t;
    return '<div class="inv-form" id="invSnapForm"><div><label>Snapshot date (from 2021)</label><input type="date" id="inv-sdate" min="2021-01-01" max="' + m.t + '" value="' + esc(d) + '"></div><div><label>Actual portfolio value ($)</label><input type="number" step="any" min="0" id="inv-svalue" value="' + (ed ? esc(ed.value) : '') + '"></div><div><label>Net contributions to date ($, if known)</label><input type="number" step="any" id="inv-scontrib" value="' + (ed && ed.contrib != null ? esc(ed.contrib) : '') + '"></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="inv-btn" data-inv-act="snap-save">Save snapshot</button><button type="button" class="inv-btn sec" data-inv-act="snap-fill" title="Fill today\'s figures from the entries above">Use today\'s figures</button>' + (ed ? '<button type="button" class="inv-btn sec" data-inv-act="snap-cancel">Cancel</button>' : '') + '</div></div><div class="inv-note">One snapshot per date: saving the same date again replaces it and keeps the earlier value in its history. Record the value shown by Delta or Robinhood on that date. Past months are never estimated.</div>';
  }
  var TL = { buy: 'Buy', sell: 'Sell', deposit: 'Contribution', withdraw: 'Withdrawal', cash_set: 'Cash balance set' };
  function txList(m) {
    var L = m.L; if (!L || !Object.keys(L.tx || {}).length) return '<div class="inv-note">No entries yet.</div>';
    var rows = Object.keys(L.tx).map(function (k) { return L.tx[k]; }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : String(b.at || '').localeCompare(String(a.at || '')); });
    return '<div class="inv-scroll"><table class="inv-tbl" data-inv-tx><thead><tr><th>Date</th><th>Entry</th><th class="r">Quantity</th><th class="r">Price / amount</th><th></th></tr></thead><tbody>' + rows.map(function (t) {
      var d = t.type === 'buy' || t.type === 'sell' ? '<b>' + esc(t.symbol) + '</b> ' + esc(t.name || '') : '', pa = t.type === 'buy' || t.type === 'sell' ? money(t.price, 2) : money(t.amount, 2);
      return '<tr class="' + (t.voidedAt ? 'void' : '') + '" data-tx="' + esc(t.id) + '"><td>' + esc(dLong(t.date)) + '</td><td>' + esc(TL[t.type]) + ' ' + d + (t.note ? '<div class="inv-tn">' + esc(t.note) + '</div>' : '') + (t.rev && t.rev.length ? '<div class="inv-tn">edited ' + t.rev.length + '×</div>' : '') + '</td><td class="r">' + (t.qty != null ? qty(t.qty) : '') + '</td><td class="r">' + pa + '</td><td class="r">' + (t.voidedAt ? '<button type="button" class="inv-btn sec sm" data-inv-act="tx-restore:' + esc(t.id) + '">Restore</button>' : '<button type="button" class="inv-btn sec sm" data-inv-act="tx-edit:' + esc(t.id) + '">Edit</button> <button type="button" class="inv-btn sec sm" data-inv-act="tx-void:' + esc(t.id) + '">Remove</button>') + '</td></tr>';
    }).join('') + '</tbody></table></div><div class="inv-note">Removed entries stay in this list (struck through) and can be restored. They are left out of every figure.</div>';
  }
  function snapList(m) {
    var s = I.series(m.L); if (!s.length) return '<div class="inv-note">No snapshots recorded yet.</div>';
    return '<div class="inv-scroll"><table class="inv-tbl" data-inv-snaps><thead><tr><th>Date</th><th class="r">Value</th><th class="r">Net contributions</th><th class="r">Gain vs contributions</th><th></th></tr></thead><tbody>' + s.slice().reverse().map(function (p) { var g = I.snapshotGain(p); return '<tr data-snap="' + esc(p.date) + '"><td>' + esc(dLong(p.date)) + '</td><td class="r">' + money(p.value, 2) + '</td><td class="r">' + (p.contrib != null ? money(p.contrib, 2) : '<span style="color:#929BAA">not recorded</span>') + '</td><td class="r" style="color:' + tone(g.gain) + '">' + (g.available ? sgnMoney(g.gain, 2) + (g.pct != null ? ' (' + sgnPct(g.pct) + ')' : '') : '<span style="color:#929BAA">unavailable</span>') + '</td><td class="r"><button type="button" class="inv-btn sec sm" data-inv-act="snap-edit:' + esc(p.date) + '">Edit</button> <button type="button" class="inv-btn sec sm" data-inv-act="snap-void:' + esc(p.date) + '">Remove</button></td></tr>'; }).join('') + '</tbody></table></div>';
  }
  function legacyPanel() {
    var d = D_(), hs = d && d.portfolio && Array.isArray(d.portfolio.holdings) ? d.portfolio.holdings : [];
    if (!hs.length) return '';
    return '<div class="inv-card" data-inv-legacy><h3>Earlier entries (not confirmed)</h3><div class="inv-note" style="margin:0 0 8px">These ' + hs.length + ' holding' + (hs.length === 1 ? '' : 's') + ' were typed before the ledger existed. They are kept exactly as they are, are <b>not</b> counted in any figure above, and are not treated as accurate. Review each one against Delta or Robinhood, then add it to the ledger.</div><div class="inv-scroll"><table class="inv-tbl"><thead><tr><th>Entry</th><th class="r">Quantity</th><th class="r">Avg cost</th><th>Purchased</th><th></th></tr></thead><tbody>' + hs.map(function (h, i) {
      var q = Number(h.quantity), c = Number(h.avgCost); return '<tr><td><b>' + esc(h.ticker || '') + '</b><div class="inv-tn">' + esc(h.label || '') + '</div></td><td class="r">' + (isFinite(q) && h.quantity !== '' && h.quantity != null ? qty(q) : '—') + '</td><td class="r">' + (isFinite(c) && h.avgCost !== '' && h.avgCost != null ? money(c, 2) : '—') + '</td><td>' + esc(h.purchaseDate || '—') + '</td><td class="r"><button type="button" class="inv-btn sec sm" data-inv-act="legacy:' + i + '">Review &amp; add</button></td></tr>';
    }).join('') + '</tbody></table></div></div>';
  }
  function holdings() {
    var m = model(), msg = ST.msg ? '<div class="inv-msg" data-inv-msg style="color:' + (ST.ok ? COL.pos : COL.neg) + '">' + esc(ST.msg) + '</div>' : '<div class="inv-msg" data-inv-msg></div>';
    return '<div class="inv-wrap" data-inv-page="holdings"><div class="inv-card" style="margin-top:0"><h3>Holdings &amp; balances <span class="inv-tag">CEO-ENTERED · NOT EXTERNALLY VERIFIED</span></h3><div class="inv-note" style="margin:0 0 6px">Type your portfolio from Delta and Robinhood. Nothing here is connected to either app.</div>' + msg + '</div>' +
      '<div class="inv-card"><h3>' + (ST.editing ? 'Edit entry' : 'Record an entry') + '</h3>' + formHtml(m) + '</div>' +
      '<div class="inv-card"><h3>Current holdings</h3>' + holdingsTable(m) + (m.s.state === 'incomplete' ? '<div class="inv-warn">Value, gain and return stay unavailable until a market price is entered for: ' + esc(m.s.missing.join(', ')) + '.</div>' : '') + '</div>' +
      '<div class="inv-card"><h3>Update market prices</h3>' + priceForm(m) + '</div>' +
      '<div class="inv-card"><h3>' + (ST.snapEditing ? 'Edit snapshot' : 'Record a portfolio snapshot') + '</h3>' + snapForm(m) + '</div>' +
      '<div class="inv-two"><div class="inv-card"><h3>Entries</h3>' + txList(m) + '</div><div class="inv-card"><h3>Recorded snapshots</h3>' + snapList(m) + '</div></div>' + legacyPanel() + '</div>';
  }

  // ── Performance ──
  function performance() {
    var m = model(), c = m.c, t = c.totals, s = m.s;
    var row = function (l, v, col, note) { return '<tr><td>' + l + (note ? '<div class="inv-tn">' + note + '</div>' : '') + '</td><td class="r" style="color:' + (col || '#F2F4F8') + ';font-weight:700">' + v + '</td></tr>'; };
    var un = t.hasData ? '' : 'No entries yet';
    var A = '<table class="inv-tbl" data-inv-perf><tbody>' +
      row('Portfolio value', s.value == null ? '—' : money(s.value, 2), '#F2F4F8', s.value == null ? esc(un || (s.missing.length ? 'Market price missing: ' + s.missing.join(', ') : '')) : '') +
      row('Invested capital (cost basis of holdings)', t.hasData ? money(t.cost, 2) : '—') +
      row('Unrealized gain / loss', t.unrealized == null ? '—' : sgnMoney(t.unrealized, 2), tone(t.unrealized), 'Market value of what is held minus its cost') +
      row('Unrealized return', t.unrealizedPct == null ? '—' : sgnPct(t.unrealizedPct), tone(t.unrealizedPct), 'Unrealized gain ÷ cost basis of holdings') +
      row('Realized profit / loss', t.txCount && c.closed.concat(c.holdings).some(function (x) { return x.realized; }) ? sgnMoney(t.realized, 2) : (t.hasData ? money(0, 2) : '—'), tone(t.realized), 'From recorded sales, at average cost') +
      '</tbody></table>';
    var B = '<table class="inv-tbl"><tbody>' + row('Contributions recorded', t.cashTracked ? money(t.deposits, 2) : '—') + row('Withdrawals recorded', t.cashTracked ? money(t.withdrawals, 2) : '—') + row('Net contributions', t.netContributions == null ? '—' : money(t.netContributions, 2), '#F2F4F8', 'Cash you added or took out. Never counted as profit.') + row('Cash balance', t.cash == null ? 'not tracked' : money(t.cash, 2)) + '</tbody></table>';
    var al = c.allocation, C = al.byType.length ? '<table class="inv-tbl" data-inv-alloc><thead><tr><th>Asset type</th><th class="r">Value</th><th class="r">Share</th></tr></thead><tbody>' + al.byType.map(function (x) { return '<tr><td>' + esc(x.type === 'cash' ? 'Cash' : x.type) + '</td><td class="r">' + money(x.value, 2) + '</td><td class="r">' + x.pct.toFixed(1) + '%</td></tr>'; }).join('') + '</tbody></table><table class="inv-tbl" style="margin-top:10px"><thead><tr><th>Holding</th><th class="r">Value</th><th class="r">Share</th></tr></thead><tbody>' + al.byHolding.map(function (x) { return '<tr><td>' + esc(x.symbol) + '</td><td class="r">' + money(x.value, 2) + '</td><td class="r">' + x.pct.toFixed(1) + '%</td></tr>'; }).join('') + '</tbody></table>' : '<div class="inv-note">Allocation appears once every holding has a market price.</div>';
    var ser = I.series(m.L), H = '';
    if (!ser.length) H = '<div class="inv-note">No history recorded. Record snapshots in Holdings &amp; balances.</div>';
    else {
      H = '<div class="inv-scroll"><table class="inv-tbl" data-inv-hist><thead><tr><th>Date</th><th class="r">Value</th><th class="r">Change in value</th><th class="r">of which money added</th><th class="r">Investment return</th></tr></thead><tbody>' + ser.map(function (p, i) {
        var ch = i ? I.change(ser[i - 1], p) : null;
        return '<tr><td>' + esc(dLong(p.date)) + '</td><td class="r">' + money(p.value, 2) + '</td><td class="r">' + (ch ? sgnMoney(ch.valueChange, 2) : '—') + '</td><td class="r">' + (ch && ch.available ? sgnMoney(ch.flow, 2) : '<span style="color:#929BAA">unknown</span>') + '</td><td class="r" style="color:' + (ch && ch.available ? tone(ch.gain) : COL.grey) + '">' + (ch && ch.available ? sgnMoney(ch.gain, 2) + (ch.pct != null ? ' (' + sgnPct(ch.pct) + ')' : '') : (ch ? '<span>unavailable</span>' : '—')) + '</td></tr>';
      }).join('') + '</tbody></table></div><div class="inv-note"><b>Change in value</b> includes money you added or took out. <b>Investment return</b> removes it, and is shown only when net contributions were recorded on both dates; otherwise it is unavailable, never estimated.</div>';
    }
    return '<div class="inv-wrap" data-inv-page="performance"><div class="inv-card" style="margin-top:0"><h3>Performance <span class="inv-tag">CEO-ENTERED · NOT EXTERNALLY VERIFIED</span></h3>' + A + '<div class="inv-note">Portfolio value growth and investment return are different things: value also grows when you add money. Unrealized gains are investment performance. They are not income and not business revenue. Method: average cost.</div></div>' +
      '<div class="inv-two"><div class="inv-card"><h3>Cash flows</h3>' + B + '</div><div class="inv-card"><h3>Asset allocation</h3>' + C + '</div></div><div class="inv-card"><h3>Recorded history</h3>' + H + '</div></div>';
  }

  // ── Connection ──
  function connection() {
    var m = model();
    return '<div class="inv-wrap" data-inv-page="connection"><div class="inv-card" style="margin-top:0"><h3>Connection</h3>' +
      '<table class="inv-tbl"><tbody><tr><td>Current mode</td><td class="r"><b style="color:#D7B66A">Manual Data</b></td></tr><tr><td>Data source</td><td class="r">CEO-entered, not externally verified</td></tr><tr><td>Last updated</td><td class="r">' + (m.s.lastUpdated ? esc(dLong(m.s.lastUpdated)) : 'never') + '</td></tr><tr><td>Robinhood</td><td class="r" style="color:#929BAA">Not connected</td></tr><tr><td>Delta</td><td class="r" style="color:#929BAA">Not connected</td></tr><tr><td>Market-data service</td><td class="r" style="color:#929BAA">None</td></tr></tbody></table>' +
      '<div class="inv-note">External financial connections are not enabled. Nothing in MMMOS reads, writes or trades in any brokerage or crypto account. You keep the portfolio up to date by hand in Holdings &amp; balances, using what Delta and Robinhood show.</div></div></div>';
  }

  // ── actions ──
  function val(id) { var e = document.getElementById(id); return e ? e.value : ''; }
  function num(id) { var v = val(id); return v === '' ? NaN : Number(v); }
  function commit(res, okMsg) {
    if (res.error) { ST.msg = res.error; ST.ok = false; repaint(); return false; }
    var d = D_(); if (!d.portfolio || typeof d.portfolio !== 'object') d.portfolio = { holdings: [], total: 0 };
    d.portfolio.ledger = res.ledger; ST.msg = okMsg; ST.ok = true; ST.editing = null; ST.snapEditing = null; ST.prefill = null;
    try { if (typeof saveAppState === 'function') saveAppState(); } catch (e) { /* the app's own save-failed banner reports it */ }
    repaint(); return true;
  }
  function repaint() { if (root.Home2 && typeof root.Home2.invRepaint === 'function') root.Home2.invRepaint(); }
  function act(a) {
    if (!isAdmin()) return;
    var L = ledger() || I.empty(), t = today(), now = new Date().toISOString(), p = a.split(':'), k = p[0], arg = p.slice(1).join(':');
    if (k === 'chart') { ST.chart = arg; repaint(); return; }
    if (k === 'tx-cancel') { ST.editing = null; ST.prefill = null; ST.msg = ''; repaint(); return; }
    if (k === 'snap-cancel') { ST.snapEditing = null; repaint(); return; }
    if (k === 'tx-edit') { ST.editing = arg; ST.msg = ''; repaint(); window.scrollTo(0, 0); return; }
    if (k === 'snap-edit') { ST.snapEditing = arg; ST.msg = ''; repaint(); return; }
    if (k === 'legacy') { var d = D_(), h = (d.portfolio.holdings || [])[+arg] || {}; var q = Number(h.quantity), c = Number(h.avgCost); ST.prefill = { type: 'buy', symbol: String(h.ticker || ''), name: String(h.label || ''), qty: isFinite(q) && h.quantity !== '' ? q : '', price: isFinite(c) && h.avgCost !== '' ? c : '', date: I.isDay(h.purchaseDate) ? h.purchaseDate : '', assetType: 'stock', note: 'Reviewed from an earlier entry' }; ST.editing = null; ST.msg = 'Check the figures against Delta or Robinhood, then save. The earlier entry is left untouched.'; ST.ok = true; repaint(); window.scrollTo(0, 0); return; }
    if (k === 'tx-save') {
      var type = val('inv-type'), x = { type: type, date: val('inv-date'), note: val('inv-note') };
      if (type === 'buy' || type === 'sell') { x.symbol = val('inv-symbol'); x.name = val('inv-name'); x.assetType = val('inv-atype'); x.qty = num('inv-qty'); x.price = num('inv-price'); } else x.amount = num('inv-amount');
      ST.type = type; var r = ST.editing ? I.editTx(L, ST.editing, x, t, now) : I.addTx(L, x, t, now); commit(r, ST.editing ? 'Entry updated.' : 'Entry saved.'); return;
    }
    if (k === 'tx-void') { if (!window.confirm('Remove this entry? It stays in the list and can be restored.')) return; commit(I.voidTx(L, arg, t, now), 'Entry removed (kept in the list; Restore brings it back).'); return; }
    if (k === 'tx-restore') { commit(I.restoreTx(L, arg, t, now), 'Entry restored.'); return; }
    if (k === 'px-save') { var pr = {}; [].slice.call(document.querySelectorAll('[data-inv-px]')).forEach(function (e) { pr[e.getAttribute('data-inv-px')] = e.value; }); commit(I.setPrices(L, pr, val('inv-pxdate'), t, now), 'Prices saved.'); return; }
    if (k === 'snap-fill') { var m = model(); if (m.s.value == null) { ST.msg = 'Today\'s figures are unavailable until every holding has a price.'; ST.ok = false; repaint(); return; } var e1 = document.getElementById('inv-svalue'), e2 = document.getElementById('inv-scontrib'); if (e1) e1.value = Math.round(m.s.value * 100) / 100; if (e2) e2.value = m.c.totals.netContributions == null ? '' : Math.round(m.c.totals.netContributions * 100) / 100; return; }
    if (k === 'snap-save') { var rs = I.upsertSnapshot(L, { date: val('inv-sdate'), value: val('inv-svalue'), contrib: val('inv-scontrib') }, t, now); var rep = rs.replaced; commit(rs, rep ? 'Snapshot for that date replaced (the earlier value is kept in its history).' : 'Snapshot saved.'); return; }
    if (k === 'snap-void') { if (!window.confirm('Remove this snapshot from the history?')) return; commit(I.removeSnapshot(L, arg, now), 'Snapshot removed.'); return; }
  }
  document.addEventListener('click', function (ev) { var b = ev.target && ev.target.closest && ev.target.closest('[data-inv-act]'); if (b) { ev.preventDefault(); act(b.getAttribute('data-inv-act')); } });
  document.addEventListener('change', function (ev) { var s = ev.target && ev.target.matches && ev.target.matches('[data-inv-type]') ? ev.target : null; if (s) { var f = document.getElementById('invTxForm'); if (f) f.setAttribute('data-t', s.value); ST.type = s.value; } });
  document.addEventListener('mouseover', function (ev) {
    var h = ev.target && ev.target.closest && ev.target.closest('[data-inv-hit]'), tip = document.getElementById('invTip'); if (!tip) return;
    if (!h) { tip.style.display = 'none'; return; }
    var box = h.closest('[data-inv-chart]').getBoundingClientRect(), r = h.getBoundingClientRect(); tip.innerHTML = h.getAttribute('data-tip'); tip.style.display = 'block';
    var left = r.left - box.left + r.width / 2 + 12, top = r.top - box.top - tip.offsetHeight - 6; if (left + tip.offsetWidth > box.width) left = r.left - box.left - tip.offsetWidth - 12; tip.style.left = Math.max(0, left) + 'px'; tip.style.top = Math.max(0, top) + 'px';
  });

  root.InvManual = { overview: function () { style(); return overview(); }, holdings: function () { style(); return holdings(); }, performance: function () { style(); return performance(); }, connection: function () { style(); return connection(); }, state: ST, style: style };
})(typeof window !== 'undefined' ? window : globalThis);
