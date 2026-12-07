/* MMMOS — CEO homepage and navigation (blueprint CEO_017_SIMPLIFIED_INTERFACE.md). DEFAULT for the Admin (CEO decisions 2026-11-10).
 *
 * Loaded for every session but acts ONLY for the Admin; Family and VA never see it (this file then only passes every call through).
 * One authoritative destination per function:
 *   Home ................ the two businesses + finance and analytics summaries (every card/row links to its destination)
 *   Silk Road Voices (identifier SRV Farsi) / SRV Studio (identifier SRV English) .. ONE workspace per business with five tabs: Overview, Production (tasks), Packages, Analytics, Avatars —
 *                         each tab is the app's existing screen, scoped to that business only
 *   Investment .......... its own business page (Finance V2 3B): verified data only, isolated from the music businesses
 *   Analytics ........... the cross-business analytics screen        Finance ........ the existing Finance screen
 *   Brain / Engineering / Integrations / Access-Settings ... the existing screens, shown on their own (no department-dashboard filler, no chip row that duplicates the sidebar)
 * It READS only (one packages read and one analytics read per business), writes nothing, calls no write action, and sends no credential.
 * There is no opt-in flag, no "classic navigation" switch and no second CEO homepage; rollback is a deployment rollback.
 */
(function () {
  'use strict';
  if (window.Home2) return;
  function isAdmin() { return typeof currentUser !== 'undefined' && !!currentUser && currentUser.id === 'admin'; }
  function authorized() { return isAdmin(); }
  function active() { return authorized(); }
  var _renderTab = window.renderTab;
  if (typeof _renderTab !== 'function') return;

  var BIZ = [['SRV Farsi', 'srv_farsi'], ['SRV English', 'srv_english']];   // CEO portfolio decision 2026-11-09: two retained businesses
  var CH = { 'SRV Farsi': /SRV Farsi|Silk Road/i, 'SRV English': /SRV English|Studio English/i };   // how each business is named on the analytics screen
  // CEO-facing display names ONLY. Stored identifiers, engine keys, package/task/analytics queries and channel mappings keep their existing values (the music business is still engine 'SRV English' / srv_english).
  // CEO decision (PM correction order, Phase 3B): 'Silk Road Voices' is the CEO-facing name for SRV Farsi. Display only — the engine key 'SRV Farsi', srv_farsi, silk_road_voices, channel titles and published text are unchanged.
  var DISPLAY = { 'SRV Farsi': 'Silk Road Voices', 'SRV English': 'SRV Studio' };
  function dn(name) { return DISPLAY[name] || name; }
  var SIDE = [
    ['home', 'Home'], ['biz:SRV Farsi', dn('SRV Farsi')], ['biz:SRV English', dn('SRV English')], ['invest', 'Investment'],
    ['analytics', 'Analytics'], ['finance', 'Finance'], ['engineering', 'Engineering'], ['integrations', 'Integrations'], ['settings', 'Access / Settings']
  ];
  var TABS = [['overview', 'Overview'], ['production', 'Production'], ['packages', 'Packages'], ['analytics', 'Analytics'], ['avatars', 'Avatars']];
  var AVKEY = { 'SRV Farsi': 'srv_farsi', 'SRV English': 'srv_english' };
  var S = { cur: 'home', biz: null, lastBiz: null, data: null, at: 0, loading: false };

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function trunc(x, n) { x = String(x == null ? '' : x); return x.length > n ? x.slice(0, n - 1) + '…' : x; }
  function money(n) { return (n < 0 ? '-$' : '$') + Math.abs(Math.round(n || 0)).toLocaleString('en-US'); }
  function safe(fn, fb) { try { return fn(); } catch (e) { return fb; } }
  function ago(t) { if (!t) return 'never'; var m = Math.round((Date.now() - new Date(t).getTime()) / 60000); if (isNaN(m)) return 'unknown'; if (m < 1) return 'just now'; return m < 90 ? m + ' min ago' : m < 2880 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; }
  function ageDays(t) { var d = (Date.now() - new Date(t).getTime()) / 86400000; return isNaN(d) ? null : d; }
  function bizIndex(engine) { return BIZ.map(function (b) { return b[0]; }).indexOf(engine); }

  /* ------------------------------------------------------------ styles */
  function style() {
    if ($('h2Style')) return;
    var s = document.createElement('style'); s.id = 'h2Style';
    s.textContent = [
      '#appScreen.show.h2-on{display:grid;grid-template-columns:230px minmax(0,1fr);grid-template-rows:auto 1fr;align-items:start}',
      '#appScreen.h2-on>.topbar{grid-column:1/-1}#appScreen.h2-on>#navBar{display:none}',
      '#appScreen.h2-on>#h2Side{grid-column:1;grid-row:2;position:sticky;top:58px;padding:14px 10px;border-right:1px solid var(--border);min-height:calc(100vh - 58px);display:flex;flex-direction:column;gap:2px}',
      '#appScreen.h2-on>#mainContent{grid-column:2;grid-row:2;max-width:1000px}',
      '#h2Side button{background:none;border:0;color:var(--dim);text-align:left;padding:10px 12px;border-radius:8px;font-size:13px;font-weight:700;cursor:pointer;font-family:inherit}',
      '#h2Side button:hover{color:var(--text);background:rgba(255,255,255,.04)}#h2Side button.on{color:var(--gold);background:rgba(201,168,76,.12)}',
      '#h2Side .sp{flex:1}',
      '@media(max-width:860px){#appScreen.show.h2-on{grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto 1fr}',
      '#appScreen.h2-on>#h2Side{grid-column:1;grid-row:2;position:static;flex-direction:row;overflow-x:auto;min-height:0;border-right:0;border-bottom:1px solid var(--border);padding:6px;scrollbar-width:none}',
      '#h2Side button{white-space:nowrap;flex-shrink:0;padding:9px 11px}#h2Side .sp{display:none}#appScreen.h2-on>#mainContent{grid-column:1;grid-row:3}}',
      '.h2-wrap{font-family:"Syne",sans-serif;padding-bottom:30px}.h2-title{font-size:22px;font-weight:800;color:#fff;margin:2px 0 14px}',
      '.h2-lab{font-size:10px;font-weight:700;letter-spacing:1.5px;color:var(--dim);font-family:"JetBrains Mono",monospace;text-transform:uppercase;margin:18px 0 8px}',
      '.h2-grid{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}@media(min-width:900px){.h2-grid.c2{grid-template-columns:repeat(2,minmax(0,1fr))}.h2-grid.c3{grid-template-columns:repeat(3,minmax(0,1fr))}.h2-grid.c4{grid-template-columns:repeat(4,minmax(0,1fr))}}',
      '.h2-card{background:rgba(255,255,255,.02);border:1px solid var(--border);border-radius:var(--radius);padding:14px;min-width:0}',
      '.h2-card.lnk{cursor:pointer}.h2-card.lnk:hover,.h2-card.lnk:focus{border-color:rgba(201,168,76,.5);background:rgba(201,168,76,.04);outline:0}',
      '.h2-card h3{margin:0 0 8px;font-size:15px;color:#fff;display:flex;align-items:center;gap:8px}',
      '.h2-dot{display:inline-block;width:9px;height:9px;border-radius:50%;flex-shrink:0}',
      '.h2-kv{display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-bottom:1px solid var(--border);font-size:12px;color:#8b9cc4}.h2-kv:last-of-type{border-bottom:0}.h2-kv>span{flex-shrink:0;white-space:nowrap}.h2-kv b{color:#fff;text-align:right;min-width:0;overflow-wrap:anywhere}',
      '.h2-kv[data-h2]{cursor:pointer}.h2-kv[data-h2]:hover>span,.h2-kv[data-h2]:focus>span{color:var(--gold)}.h2-kv[data-h2]:focus{outline:0}',
      '.h2-btn{background:rgba(201,168,76,.12);border:1px solid rgba(201,168,76,.4);color:var(--gold);border-radius:8px;padding:8px 13px;font-size:12px;font-weight:800;cursor:pointer;font-family:inherit;margin-top:10px}',
      '.h2-big{font-size:20px;font-weight:800;color:#fff}.h2-sm{font-size:11px;color:var(--dim)}.h2-empty{font-size:12px;color:var(--dim);padding:6px 0}',
      '.h2-go{font-size:11px;color:var(--gold);font-weight:700;margin-top:6px}',
      '.h2-ws{font-family:"Syne",sans-serif;margin-bottom:14px}.h2-crumb{font-size:11px;color:var(--dim);margin-bottom:6px}.h2-crumb a{color:var(--gold);cursor:pointer;font-weight:700;text-decoration:none}',
      '.h2-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 4px;padding-bottom:10px;border-bottom:1px solid var(--border)}',
      '.h2-tabs button{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08);color:var(--text);padding:7px 13px;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit}',
      '.h2-tabs button.on{background:rgba(201,168,76,.15);border-color:rgba(201,168,76,.45);color:var(--gold);font-weight:800}',
      '.h2-div{font-size:10px;font-weight:700;letter-spacing:1.5px;color:var(--dim);font-family:"JetBrains Mono",monospace;text-transform:uppercase;margin:22px 0 10px;padding-top:14px;border-top:1px solid var(--border)}',
      '.h2d-stack{display:grid;gap:16px;grid-template-columns:minmax(0,1fr)}',
      '.h2dx{background:rgba(255,255,255,.025);border:1px solid var(--border);border-radius:var(--radius);padding:16px;min-width:0;font-family:"Syne",sans-serif;color:var(--text)}.h2dx .h2d-h h3{margin:0 0 6px;font-size:17px;color:#fff}.h2dx .h2d-dx{margin-top:2px}',
      '.h2d{background:rgba(255,255,255,.025);border:1px solid var(--border);border-radius:var(--radius);padding:16px;min-width:0;font-family:"Syne",sans-serif;color:var(--text)}',
      '.h2d-h{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.h2d-h h3{margin:0;font-size:19px;color:#fff}',
      '.h2d-pill{border:1px solid;border-radius:999px;padding:4px 12px;font-size:12px;font-weight:800;letter-spacing:.5px}',
      '.h2d-fresh{display:flex;gap:6px 18px;flex-wrap:wrap;font-size:12px;color:var(--dim);margin:6px 0 2px}.h2d-fresh b{color:#fff}',
      '.h2d-why{font-size:14px;color:#fff;margin:8px 0 4px;line-height:1.45}',
      '.h2d-sm{font-size:11px;color:var(--dim);line-height:1.4}.h2d-na{font-size:12px;color:var(--dim);padding:4px 0}',
      '.h2d-warn{background:rgba(245,158,11,.1);border:1px solid rgba(245,158,11,.4);color:#fbbf24;border-radius:8px;padding:8px 10px;font-size:12px;margin:8px 0}',
      '.h2d-tiles{display:grid;gap:10px;grid-template-columns:repeat(2,minmax(0,1fr));margin:10px 0}@media(min-width:900px){.h2d-tiles{grid-template-columns:repeat(4,minmax(0,1fr))}}',
      '.h2d-t{background:rgba(255,255,255,.03);border:1px solid var(--border);border-radius:10px;padding:10px;min-width:0}',
      '.h2d-l{font-size:10px;letter-spacing:.6px;text-transform:uppercase;color:var(--dim);font-weight:700}.h2d-v{font-size:24px;font-weight:800;color:#fff;margin:2px 0}.h2d-mute{color:#9aa4bd}.h2d-s{font-size:12px;color:#c3cde6}',
      '.h2d-d{font-weight:800}.h2d-d.up{color:#22c55e}.h2d-d.dn{color:#ef4444}',
      '.h2d-bar{display:flex;height:8px;border-radius:4px;overflow:hidden;background:#222;margin:6px 0}.h2d-bar i{background:#34d399;display:block}.h2d-bar b{background:#f59e0b;display:block}',
      '.h2d-sec{font-size:10px;font-weight:700;letter-spacing:1.3px;color:var(--dim);font-family:"JetBrains Mono",monospace;text-transform:uppercase;margin:14px 0 6px}',
      '.h2d-cols{display:grid;gap:14px;grid-template-columns:minmax(0,1fr)}@media(min-width:760px){.h2d-cols{grid-template-columns:repeat(2,minmax(0,1fr))}}',
      '.h2d-li{display:flex;flex-direction:column;gap:1px;padding:5px 0;border-bottom:1px solid var(--border);font-size:13px;color:#fff}.h2d-li em{font-style:normal;font-size:11px;color:var(--dim)}',
      '.h2d-ret{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:12px;color:#c3cde6}.h2d-ret b{color:#fff}.h2d-ret i{color:var(--dim);font-style:normal}',
      '.h2d-money{display:grid;gap:10px;grid-template-columns:minmax(0,1fr)}@media(min-width:760px){.h2d-money{grid-template-columns:repeat(2,minmax(0,1fr))}}.h2d-money>div{background:rgba(255,255,255,.03);border:1px dashed var(--border);border-radius:8px;padding:8px 10px;font-size:12px;color:#fff}',
      '.h2d-recs{list-style:none;margin:0;padding:0;display:grid;gap:10px}.h2d-rec{border:1px solid var(--border);border-left:3px solid var(--gold);border-radius:8px;padding:10px;background:rgba(255,255,255,.02)}',
      '.h2d-rt{display:flex;gap:8px;align-items:flex-start;font-size:14px;color:#fff}.h2d-chip{border:1px solid;border-radius:5px;padding:1px 6px;font-size:10px;font-weight:800;flex-shrink:0;margin-top:2px}',
      '.h2d-ra{font-size:13px;color:#e5e9f7;margin:6px 0 2px}.h2d-ra span{color:var(--gold);font-weight:800}',
      '.h2d details summary{cursor:pointer;font-size:11px;color:var(--dim)}.h2d-ev{font-size:11px;color:#9aa4bd;line-height:1.5;margin-top:4px}',
      '.h2d-ops{display:flex;gap:6px 20px;flex-wrap:wrap;font-size:12px;color:var(--dim);margin-top:14px;padding-top:10px;border-top:1px solid var(--border)}.h2d-ops b{color:#fff}',
      '.h2d-lim{margin-top:10px}.h2d-lim ul{margin:6px 0 0;padding-left:18px;font-size:11px;color:#9aa4bd;line-height:1.5}',
      '.h2d-btns{display:flex;gap:8px;flex-wrap:wrap}.h2d .h2d-tt{unicode-bidi:plaintext;text-align:left}',
      '.h2d-sum{display:grid;gap:10px;grid-template-columns:repeat(4,minmax(0,1fr));margin:10px 0 8px}@media(max-width:900px){.h2d-sum{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:640px){.h2d-act>div{flex-direction:column;gap:2px;align-items:flex-start}.h2d-k{min-width:0}.h2d-sum{grid-template-columns:repeat(2,minmax(0,1fr))}.h2d-sum .h2d-st:first-child{grid-column:1/-1}}',
      '.h2d-st{background:rgba(255,255,255,.03);border:1px solid var(--border);border-radius:10px;padding:9px 11px;min-width:0}.h2d-st .h2d-v{font-size:26px;line-height:1.1}.h2d-st .h2d-v small{font-size:11px;color:var(--dim);font-weight:600}.h2d-st .h2d-s{font-size:11px;color:#c3cde6;display:flex;flex-direction:column;gap:2px}',
      '.h2s{display:grid;gap:12px;margin:10px 0 6px}.h2s-top{display:flex;gap:10px;flex-wrap:wrap}.h2s-top .h2d-st{flex:1 1 150px}.h2s-why{font-size:13px;color:#c3cde6;line-height:1.5}',
      '.h2s-sec{font-size:11px;font-weight:700;letter-spacing:1.2px;color:var(--dim);font-family:"JetBrains Mono",monospace;text-transform:uppercase;margin:4px 0 4px}',
      '.h2s-list{margin:0;padding:0;list-style:none;display:grid;gap:5px}.h2s-list li{font-size:13px;line-height:1.45;color:#e6ebf7;padding-left:16px;position:relative}.h2s-list li:before{content:"";position:absolute;left:2px;top:7px;width:7px;height:7px;border-radius:50%;background:var(--dim)}.h2s-list.ok li:before{background:#22c55e}.h2s-list.bad li:before{background:#ef4444}.h2s-list.sig li:before{background:#60a5fa}',
      '.h2s-none{font-size:13px;color:var(--dim)}.h2s-grade{font-size:10px;font-family:"JetBrains Mono",monospace;color:var(--dim);margin-left:6px;white-space:nowrap}',
      '.h2s-comp{display:grid;gap:4px}.h2s-row{display:grid;grid-template-columns:140px 150px minmax(0,1fr);gap:8px;align-items:baseline;font-size:13px;padding:4px 0;border-bottom:1px solid rgba(255,255,255,.05)}@media(max-width:640px){.h2s-row{grid-template-columns:1fr;gap:2px}}',
      '.h2s-chip{display:inline-block;border:1px solid;border-radius:999px;padding:1px 10px;font-size:11px;font-weight:700;white-space:nowrap}.h2s-r{color:var(--dim);font-size:12px;line-height:1.4}',
      '.h2s-chg{margin:0;padding:0;list-style:none;display:grid;gap:8px;counter-reset:c}.h2s-chg li{counter-increment:c;border:1px solid var(--border);border-left:3px solid var(--gold);border-radius:8px;padding:9px 12px;background:rgba(255,255,255,.02);font-size:13px;line-height:1.5}.h2s-chg li b{color:#fff}.h2s-tag{font-size:10px;font-family:"JetBrains Mono",monospace;letter-spacing:1px;text-transform:uppercase;color:var(--gold);margin-right:6px}.h2s-m{display:flex;gap:14px;flex-wrap:wrap;margin-top:4px;font-size:12px;color:#c3cde6}',
      '.h2s-det{margin-top:10px}.h2s-det>summary{cursor:pointer;font-size:12px;font-weight:700;color:var(--gold);padding:8px 0}',
      '.h2f-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;margin-top:8px}@media(min-width:900px){.h2f-grid{grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}}',
      '.h2f{border:1px solid var(--border);border-radius:var(--radius);padding:14px;background:rgba(255,255,255,.025);min-width:0;font-family:"Syne",sans-serif;color:var(--text);overflow-wrap:anywhere}.h2f *{box-sizing:border-box}',
      '.h2f-h{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.h2f-h h3{margin:0;font-size:18px;font-weight:800}',
      '.h2f-pill{border:1px solid;border-radius:999px;padding:3px 11px;font-size:12px;font-weight:800;white-space:nowrap}',
      '.h2f-k{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:10px 0 4px}',
      '.h2f-t{background:rgba(255,255,255,.03);border:1px solid var(--border);border-radius:10px;padding:8px 8px 7px;min-width:0}.h2f-l{font-size:10.5px;line-height:1.25;color:var(--dim);min-height:26px}.h2f-v{font-size:20px;font-weight:800;line-height:1.15;margin-top:2px;white-space:nowrap}.h2f-v small{display:block;font-size:10px;font-weight:600;color:var(--dim);margin:2px 0 0}.h2f-n{font-size:10.5px;line-height:1.3;margin-top:2px;color:#c3cde6}.h2f-n.up{color:#22c55e}.h2f-n.down{color:#ef4444}',
      '.h2f-per{font-size:11px;color:var(--dim);margin:0 0 4px}',
      '.h2f-s{font-size:11px;font-weight:700;letter-spacing:1.1px;color:var(--dim);font-family:"JetBrains Mono",monospace;text-transform:uppercase;margin:12px 0 5px}',
      '.h2f-ul{margin:0;padding:0;list-style:none;display:grid;gap:5px}.h2f-ul li{font-size:14px;line-height:1.4;padding-left:15px;position:relative}.h2f-ul li:before{content:"";position:absolute;left:1px;top:7px;width:7px;height:7px;border-radius:50%;background:var(--dim)}.h2f-ul.ok li:before{background:#22c55e}.h2f-ul.bad li:before{background:#ef4444}',
      '.h2f-r{display:flex;justify-content:space-between;align-items:center;gap:8px;min-height:34px;border-bottom:1px solid rgba(255,255,255,.05);font-size:14px}.h2f-r:last-child{border-bottom:0}.h2f-c{border:1px solid;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:700;white-space:nowrap}',
      '.h2f-ol{margin:0;padding:0;list-style:none;display:grid;gap:7px}.h2f-ol li{font-size:14px;line-height:1.4;border-left:3px solid var(--gold);padding:2px 0 2px 10px}.h2f-ol b{color:var(--gold)}.h2f-keep{font-size:12px;color:var(--dim);margin-top:6px}',
      '.h2f-d{margin-top:12px;padding:10px 12px;border:1px solid rgba(201,168,76,.4);border-radius:10px;background:rgba(201,168,76,.06);font-size:14px;line-height:1.4}.h2f-d.none{border-color:var(--border);background:transparent;color:var(--dim)}.h2f-b{margin-top:8px;min-height:44px;width:100%;padding:10px 14px;border-radius:10px;border:1px solid var(--gold);background:rgba(201,168,76,.18);color:var(--gold);font-weight:800;font-size:14px;cursor:pointer;font-family:inherit}.h2f-b:disabled{opacity:.5}',
      '.h2f-f{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:12px;font-size:12px;color:var(--dim)}.h2f-f.stale span{color:#f59e0b}.h2f-a{min-height:44px;display:inline-flex;align-items:center;padding:0 4px;color:var(--gold);font-weight:700;font-size:13px;text-decoration:none;cursor:pointer}',
      '.ov-wrap{background:#090C12;color:#F2F4F8;font-family:"Syne",sans-serif;padding:6px 2px 14px;max-width:1240px}.ov-title{margin:0;font-size:34px;line-height:1.1;font-weight:800;letter-spacing:-.5px}.ov-title em{font-style:normal;color:#D7B66A}.ov-sub{color:#929BAA;font-size:15px;margin:6px 0 16px}',
      '.ov-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}@media(min-width:1000px){.ov-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}',
      '.ov-card{background:#111620;border:1px solid #2B313D;border-radius:16px;padding:16px 16px 14px;min-width:0;cursor:pointer;display:flex;flex-direction:column;transition:border-color .15s}.ov-card:hover,.ov-card:focus-visible{border-color:#D7B66A;outline:0}',
      '.ov-top{display:flex;justify-content:space-between;align-items:center;gap:8px}.ov-cat{display:flex;align-items:center;gap:8px;font:700 11px "JetBrains Mono",monospace;letter-spacing:1.4px;color:#929BAA}.ov-cat svg{width:24px;height:17px}',
      '.ov-pill{display:inline-flex;align-items:center;gap:6px;border:1px solid #2B313D;border-radius:999px;padding:4px 12px;font-size:13px;font-weight:700;white-space:nowrap;width:fit-content}.ov-on{color:#72D5A0;border-color:#72D5A0;background:#72D5A01f}.ov-on i{width:8px;height:8px;border-radius:50%;background:#72D5A0}.ov-grey{color:#929BAA;border-color:#929BAA;background:#929BAA1a}.ov-h{font-size:16px;padding:6px 14px}',
      '.ov-id{display:flex;align-items:center;gap:12px;margin:12px 0 12px}.ov-ic{flex:0 0 56px;width:56px;height:56px;border:1px solid #2B313D;border-radius:14px;background:#161C28;display:flex;align-items:center;justify-content:center}.ov-ic svg{width:36px;height:36px}.ov-id h3{margin:0;font-size:21px;font-weight:800;line-height:1.15}.ov-desc{color:#929BAA;font-size:14px;margin-top:2px}',
      '.ov-rule{border-top:1px solid #2B313D;margin:2px 0 12px}.ov-lab{font:700 11px "JetBrains Mono",monospace;letter-spacing:1.3px;color:#929BAA;margin-bottom:8px}',
      '.ov-met{display:grid;grid-template-columns:1.25fr 1fr;gap:12px;margin:16px 0 14px;flex:1}.ov-lab2{font-size:13px;color:#929BAA}.ov-big{font-size:38px;font-weight:800;line-height:1.1;margin:4px 0 4px;letter-spacing:-.5px}.ov-chg{font-size:14px;font-weight:700}.ov-chg span{font-weight:400;color:#929BAA;font-size:12px}.ov-mute{color:#929BAA}.ov-per{font-size:11.5px;color:#929BAA;margin-top:3px}.ov-note{font-size:13px;color:#929BAA;margin:10px 0}',
      '.ov-foot{font-size:13px;color:#929BAA;display:flex;gap:6px;align-items:center}.ov-foot b{color:#f59e0b;font-weight:700}.ov-stale{color:#c9a24a}',
      '.ov-legend{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin-top:14px;border:1px solid #2B313D;border-radius:14px;padding:10px 14px;background:#0d111a}.ov-legend div{display:flex;align-items:center;gap:8px;font-size:12px;color:#929BAA;flex-wrap:wrap}.ov-legend i{width:12px;height:12px;border-radius:50%;flex:0 0 12px}.ov-legend b{color:#F2F4F8;font-size:14px}@media(max-width:700px){.ov-legend{grid-template-columns:repeat(2,minmax(0,1fr))}.ov-title{font-size:28px}.ov-big{font-size:32px}}',
      '.h2f-msg{font-size:12px;color:#c3cde6;margin-top:6px}.h2f-ex{font-size:14px;color:var(--dim)}',
      '.h2s-tg{margin-top:8px}.h2s-tg>summary{cursor:pointer;font-size:12px;font-weight:700;color:var(--gold);padding:8px 0}.h2s-tgb{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr))}.h2s-tgb>.h2s-r,.h2s-tgb>.h2f-b,.h2s-tgb>.h2s-tgm{grid-column:1/-1}.h2s-tl{display:grid;gap:3px;font-size:11px;color:var(--dim)}.h2s-tl select,.h2s-tl input{min-height:40px;border-radius:8px;border:1px solid var(--border);background:rgba(255,255,255,.04);color:var(--text);padding:0 8px;font-size:14px;font-family:inherit;min-width:0;width:100%}',
      '.h2f-dt{font-weight:700}.h2f-pl{margin:6px 0 0;padding:0;list-style:none;display:grid;gap:3px}.h2f-pl li{font-size:12.5px;line-height:1.4;color:#c3cde6}.h2f-pl b{color:#e6ebf7;font-weight:700}.h2f-run{font-size:13px;line-height:1.4}.h2f-rec{font-size:12.5px;color:#c3cde6;margin-top:4px}.h2f-c.early{border-style:dashed}',
      '.h2x{margin-top:8px;border:1px solid var(--border);border-radius:10px;padding:10px 12px;font-size:13px}.h2x table{width:100%;border-collapse:collapse;margin-top:6px;font-size:12px}.h2x td,.h2x th{padding:4px 6px;border-bottom:1px solid rgba(255,255,255,.06);text-align:left}.h2x .h2f-b{width:auto;min-height:40px;margin-right:6px}',
      '.h2d-act{display:grid;gap:5px;margin:8px 0;padding:10px 12px;border:1px solid rgba(201,168,76,.35);border-left:3px solid var(--gold);border-radius:8px;background:rgba(201,168,76,.05)}.h2d-act>div{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;font-size:14px;color:#fff}.h2d-act b{font-weight:700}',
      '.h2d-k{font-size:10px;letter-spacing:.8px;text-transform:uppercase;color:var(--gold);font-weight:800;min-width:92px;font-family:"JetBrains Mono",monospace}.h2d-adv{font-size:10px;color:var(--dim)}',
      '.h2d-obs{font-size:11px;color:#9aa4bd;line-height:1.45;margin:2px 0}.h2d-obs b{color:#c3cde6}.h2d-cav{font-size:11px;color:#fbbf24;margin:3px 0}',
      '.h2d-meta{display:flex;gap:4px 16px;flex-wrap:wrap;font-size:11px;color:var(--dim);margin:6px 0 4px}.h2d-meta b{color:#fff}.h2d-stale{color:#fbbf24;font-weight:700}',
      '.h2d-imp{margin-top:14px;border-top:1px solid var(--border);padding-top:10px}.h2d-prs{list-style:none;margin:8px 0;padding:0;display:grid;gap:10px}.h2d-pr{border:1px solid var(--border);border-left:3px solid var(--gold);border-radius:8px;padding:10px;background:rgba(255,255,255,.02);font-size:12px;color:#e5e9f7}.h2d-pm{display:flex;flex-wrap:wrap;gap:4px 16px;margin:6px 0;font-size:12px;color:var(--dim)}.h2d-pm b{color:#fff}.h2d-goal{font-size:12px;color:#fff;margin:6px 0;padding:6px 8px;border:1px dashed var(--border);border-radius:8px}',
      '.h2d-it{border:1px solid var(--border);border-radius:8px;padding:8px 10px;margin:6px 0;font-size:12px;color:#e5e9f7}.h2d-it>summary{cursor:pointer}.h2d-form{display:grid;gap:6px;margin:8px 0}.h2d-form label{display:grid;gap:3px;font-size:11px;color:var(--dim)}.h2d-form textarea,.h2d-form input,.h2d-form select{background:rgba(255,255,255,.05);border:1px solid var(--border);border-radius:6px;color:#fff;padding:6px;font:inherit;font-size:12px}.h2d-hist{margin:6px 0 0;padding-left:16px;color:var(--dim);font-size:11px}.h2d-imsg{font-size:12px;color:var(--gold);min-height:16px;margin:4px 0}',
      '.h2d-more{margin-top:12px;border-top:1px solid var(--border);padding-top:8px}.h2d-more>summary{cursor:pointer;font-size:12px;color:var(--gold);font-weight:700}',
      '.h2d-dx{margin:12px 0 4px;border:1px solid var(--border);border-radius:10px;padding:10px 12px;background:rgba(255,255,255,.02)}.h2d-dxh{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:6px;color:#fff;font-size:14px}',
      '.h2d-rc{font-size:11px;font-weight:800;border-radius:6px;padding:3px 8px;letter-spacing:.4px}.h2d-rc.no{background:rgba(239,68,68,.12);color:#f87171;border:1px solid #ef4444}.h2d-rc.ok{background:rgba(34,197,94,.12);color:#4ade80;border:1px solid #22c55e}',
      '.h2d-dr{display:grid;grid-template-columns:20px 150px minmax(0,1fr);gap:6px;padding:5px 0;border-top:1px solid var(--border);font-size:12px;color:#e5e9f7;line-height:1.45}@media(max-width:640px){.h2d-dr{grid-template-columns:18px minmax(0,1fr)}.h2d-dr>div{grid-column:2}}.h2d-dn{color:var(--gold);font-weight:800}.h2d-dl{color:var(--dim);font-weight:700}.h2d-dr ul{margin:0;padding-left:16px}.h2d-dr b{color:#fff}',
      '.h2d-out{font-size:12px;color:#fff;margin:2px 0 6px}.h2d-out span{color:var(--dim)}.h2d-dd ul{margin:4px 0;padding-left:16px}.h2d-dpol{margin-top:6px}.h2d-dd{margin-top:8px}.h2d-dd>summary{cursor:pointer;font-size:12px;color:var(--gold);font-weight:700}',
      '.h2d-cat{margin:8px 0;padding:8px 10px;border:1px solid var(--border);border-radius:8px;font-size:12px;color:#e5e9f7}.h2d-ch{display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap;align-items:center;margin-bottom:4px}.h2d-cat ul{margin:4px 0;padding-left:16px;line-height:1.5}.h2d-hy{color:#fbbf24;margin:4px 0}.h2d-ex{margin-top:4px;padding:6px 8px;border-left:3px solid var(--gold);background:rgba(201,168,76,.05)}.h2d-ex span{color:var(--dim);font-size:11px}',
      '.h2d-plan{width:100%;border-collapse:collapse;font-size:11px;margin-top:6px}.h2d-plan th,.h2d-plan td{border:1px solid var(--border);padding:4px 6px;vertical-align:top;text-align:left;color:#c3cde6}.h2d-plan th{color:var(--dim)}'
    ].join('\n');
    document.head.appendChild(s);
  }

  /* ------------------------------------------------------------ chrome */
  function paintSide() {
    var el = $('h2Side'), app = $('appScreen'); if (!app) return;
    if (!el) { el = document.createElement('nav'); el.id = 'h2Side'; el.setAttribute('aria-label', 'Main'); app.insertBefore(el, $('mainContent')); }
    el.innerHTML = SIDE.map(function (s) { return '<button type="button" data-h2="' + s[0] + '" class="' + (S.cur === s[0] ? 'on' : '') + '"' + (S.cur === s[0] ? ' aria-current="page"' : '') + '>' + esc(s[1]) + '</button>'; }).join('') +
      '<div class="sp"></div>';
    app.classList.add('h2-on');
  }
  function scrub() {
    var el = $('h2Side'); if (el && el.parentNode) el.parentNode.removeChild(el);
    var app = $('appScreen'); if (app) app.classList.remove('h2-on');
  }
  function paintMain(html) { var c = $('mainContent'); if (c) c.innerHTML = html; }

  /* which sidebar item owns each router tab / system sub-tab (so the highlight always matches what is on screen) */
  function sysOwner(sub) { return { settings: 'settings', integrations: 'integrations', engineering: 'engineering', brain_validation: 'engineering' }[sub] || 'engineering'; }
  function curFor(tab) {
    if (S.biz && (tab === 'tasks' || tab === 'packages' || tab === 'analytics')) return 'biz:' + S.biz;
    if (tab === 'analytics' || tab === 'content' || tab === 'engines') return 'analytics';
    if (tab === 'finance' || tab === 'integrations' || tab === 'settings') return tab;
    if (tab === 'system') return sysOwner(typeof currentSystemSub !== 'undefined' ? currentSystemSub : 'engineering');
    return null;
  }

  /* ------------------------------------------------------------ business workspaces */
  function wsHeader(engine, tab) {
    return '<div class="h2-ws" id="h2Ws"><div class="h2-crumb"><a data-h2="home" role="link" tabindex="0">← Home</a> › ' + esc(dn(engine)) + ' › ' + esc((TABS.filter(function (t) { return t[0] === tab; })[0] || ['', ''])[1]) + '</div>' +
      '<div class="h2-title" style="margin-bottom:6px">' + esc(dn(engine)) + '</div>' +
      '<div class="h2-tabs" role="tablist">' + TABS.map(function (t) { return '<button type="button" role="tab" data-h2="ws:' + esc(engine) + ':' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '"' + (t[0] === tab ? ' aria-selected="true"' : '') + '>' + t[1] + '</button>'; }).join('') + '</div></div>';
  }
  function openWs(engine, tab) {
    if (bizIndex(engine) < 0) return go('home');
    tab = TABS.some(function (t) { return t[0] === tab; }) ? tab : 'overview';
    S.biz = engine; S.lastBiz = engine; S.wsTab = tab; S.cur = 'biz:' + engine;
    try { window.pkgFilterEngine = tab === 'packages' ? engine : ''; } catch (e) { /* ignore */ }
    try { if (tab === 'packages') viewingPackageId = null; } catch (e) { /* ignore */ }
    paintSide();
    if (tab === 'overview') { paintMain(wsHeader(engine, tab) + overviewPage(engine)); load(function () { if (S.biz === engine && S.wsTab === 'overview' && active()) paintMain(wsHeader(engine, tab) + overviewPage(engine)); }); return; }
    if (tab === 'avatars') {   // avatar library manager (avatar-library.js): add / upload / replace / remove, per business
      window._analyticsScope = '';
      paintMain(wsHeader(engine, tab) + '<div class="h2-wrap"><div id="h2AvBody"></div></div>');
      if (window.AvatarLibrary) window.AvatarLibrary.mount($('h2AvBody'), AVKEY[engine]); else $('h2AvBody').innerHTML = '<div class="h2-empty">The avatar library is not available.</div>';
      return;
    }
    var legacyTab = tab === 'production' ? 'tasks' : tab;
    window.renderTab(legacyTab);
  }
  /* scoping of the existing screens to ONE business. Analytics is scoped where its rows are built (window._analyticsScope, see renderEngineAnalytics);
     Packages through its own engine filter; Production (tasks) by hiding the other business's panel. */
  function scopeTasks(engine) {
    var c = $('mainContent'); if (!c) return;
    var other = BIZ.filter(function (b) { return b[0] !== engine; }).map(function (b) { return b[0].toUpperCase(); });
    var op = null;
    [].slice.call(c.children).forEach(function (el) { if (!op && /OPERATOR MODE/.test(el.innerText || '') && !el.classList.contains('h2-ws')) op = el; });
    if (op) {
      [].slice.call(op.querySelectorAll('.card')).forEach(function (card) { var head = (card.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40).toUpperCase(); if (other.some(function (n) { return head.indexOf(n) >= 0; })) card.style.display = 'none'; });
    }
    if (op) [].slice.call(op.querySelectorAll('[data-queue-engine]')).forEach(function (row) { row.style.display = row.getAttribute('data-queue-engine') === engine ? 'flex' : 'none'; });
    if (op) [].slice.call(op.querySelectorAll('[data-engine-panel]')).forEach(function (card) { card.style.display = card.getAttribute('data-engine-panel') === engine ? '' : 'none'; });   // a business page shows its own production panel only
    var planner = [];
    [].slice.call(c.children).forEach(function (el) {
      if (el === op || el.id === 'h2Ws') return;
      var head = (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40).toUpperCase();
      if (/^CURRENT TASK/.test(head) || /^OPERATOR PROGRESS/.test(head)) { el.style.display = 'none'; return; }   // generic slots that count both businesses
      planner.push(el);
    });
    var ws = $('h2Ws');
    if (op && ws && ws.nextSibling !== op) c.insertBefore(op, ws.nextSibling);   // the business's own production panel first
    if (planner.length) { var d = document.createElement('div'); d.className = 'h2-div'; d.textContent = 'Maintenance — both businesses'; c.insertBefore(d, planner[0]); }
  }
  function scopePackages() {
    var el = $('pkgList'); if (!el) return;
    var sel = el.querySelector('select'); if (sel && /engine/i.test((sel.innerText || '') + (sel.options && sel.options[0] ? sel.options[0].text : ''))) sel.style.display = 'none';   // the engine filter would let the other business back in
    [].slice.call(el.querySelectorAll('button')).forEach(function (b) { if (/clear/i.test(b.innerText || '')) b.style.display = 'none'; });
  }

  /* ------------------------------------------------------------ navigation */
  function go(id) {
    if (id === 'home') { S.biz = null; window.renderTab('home'); return; }
    if (id === 'invest') return openInvest('overview');
    if (id.indexOf('inv:') === 0) return openInvest(id.slice(4));
    if (id.indexOf('biz:') === 0) return openWs(id.slice(4), 'overview');
    if (id.indexOf('ws:') === 0) { var p = id.split(':'); return openWs(p[1], p[2]); }
    S.biz = null; try { window.pkgFilterEngine = ''; } catch (e) { /* ignore */ }
    if (id === 'analytics') { window.renderTab('analytics'); return; }
    if (id === 'finance') { window.renderTab('finance'); return; }
    var sub = { engineering: 'engineering', integrations: 'integrations', settings: 'settings' }[id];
    if (sub) { window.renderTab('system'); window.setSystemSub(sub); return; }
    window.renderTab(id);
  }

  /* ------------------------------------------------------------ data (reads only) */
  function rest(path) {
    return fetch(SUPABASE_URL + '/rest/v1/' + path, { headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY, 'Cache-Control': 'no-cache' } })
      .then(function (r) { return r.ok ? r.json().then(function (rows) { return { ok: true, rows: Array.isArray(rows) ? rows : [] }; }) : { ok: false, rows: [] }; })
      .catch(function () { return { ok: false, rows: [] }; });
  }
  function load(done0) {
    // Home also needs the household import status (verified / pending months) — one CEO-only read, once; Home repaints when it arrives
    var done = function () {
      var f = window._finImpLoad, st = window._finImp, g = window._finSnapLoad, sn = window._finSnap, ps = [];
      if (typeof f === 'function' && st && !st.loaded && !st.loading) ps.push(f());
      if (typeof g === 'function' && sn && !sn.loaded && !sn.loading) ps.push(g());   // CEO-attested Rocket Money figures (one CEO-only read)
      if (ps.length) Promise.all(ps.map(function (x) { return Promise.resolve(x).catch(function () { return null; }); })).then(function () { done0(); }); else done0();
    };
    loadHome(done0);   // analytics cards (Analytics tab detail; own request)
    if (S.loading) return;
    if (S.data && Date.now() - S.at < 60000) { done(); return; }
    S.loading = true;
    var pk = BIZ.map(function (b) { return rest('packages?engine=eq.' + encodeURIComponent(b[0]) + '&select=id,title,created_at,published_at,youtube_video_id,full_package&order=created_at.desc&limit=1'); });
    // per-channel totals are read per channel: the app's shared analytics loader caps at 200 rows across ALL channels and so understates a business
    Promise.all([Promise.all(pk), rest('youtube_channels?select=channel_id,mmm_engine&mmm_engine=not.is.null')]).then(function (r) {
      var chans = r[1].rows, yt = {};
      // The corrected analytics rules live in ONE place (/growth/growthAnalytics.mjs, also used by the detailed Analytics screen): the numbers below are the
      // latest Analytics window of that business's own channel (older windows are never added in), so Home and the detailed screen always agree.
      var GM = import('/growth/growthAnalytics.mjs').catch(function () { return null; });
      return Promise.all(BIZ.map(function (b) {
        var ch = chans.filter(function (c) { return c.mmm_engine === b[0]; })[0];
        if (!ch) { yt[b[0]] = { ok: r[1].ok, channel: false }; return null; }
        return Promise.all([GM, rest('youtube_videos_analytics?channel_id=eq.' + encodeURIComponent(ch.channel_id) + '&analytics_synced_at=not.is.null&select=channel_id,video_id,title,views,watch_time_min,subs_gained,analytics_synced_at,synced_at&limit=1000')]).then(function (x) {
          var G = x[0], a = x[1], last = null;
          a.rows.forEach(function (r0) { if (r0.analytics_synced_at && (!last || r0.analytics_synced_at > last)) last = r0.analytics_synced_at; });
          var biz = G && Object.keys(G.GROWTH_BUSINESSES).map(function (k) { return G.GROWTH_BUSINESSES[k]; }).filter(function (q) { return q.channelId === ch.channel_id; })[0];
          var ws = null; try { if (G && biz && a.ok) ws = G.buildWorkspace(a.rows.map(G.normaliseRow), { business: biz }); } catch (e) { ws = null; }
          // no corrected figure available (module or data missing) => show "—", never a legacy sum
          yt[b[0]] = { ok: a.ok, channel: true, videos: ws ? ws.rows.inWindow : 0, views: ws ? ws.metrics.views_window.value : null, subs: ws ? ws.metrics.subs_attributed_window.value : null,
            lastSync: last, periodTo: ws && ws.period ? ws.period.to : null, periodDays: ws && ws.period ? ws.period.days : null, partial: !!(ws && ws.metrics.views_window.status === 'partial') };
        });
      })).then(function () {
        S.data = { pkg: r[0].map(function (x) { return { ok: x.ok, row: x.rows[0] || null }; }), yt: yt };
        S.at = Date.now(); S.loading = false; done();
      });
    }).catch(function () { S.data = S.data || { pkg: BIZ.map(function () { return { ok: false, row: null }; }), yt: {} }; S.loading = false; done(); });
  }
  function openTasks(engine) {
    return safe(function () { return (D.tasks || []).filter(function (t) { return t && t.engine === engine && t.status !== 'done' && t.status !== 'uploaded' && t.status !== 'posted'; }).sort(function (a, b) { return (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0); }); }, []);
  }

  /* ------------------------------------------------------------ views */
  function health(engine) {
    var e = S.data && S.data.yt[engine];
    if (!S.data) return ['#6b7280', 'Loading…'];
    if (!e || !e.ok) return ['#6b7280', 'Could not load'];
    if (!e.channel) return ['#f59e0b', 'No YouTube channel linked'];
    var d = e.lastSync ? ageDays(e.lastSync) : null;
    return d == null ? ['#6b7280', 'No analytics synced yet'] : d <= 3 ? ['#22c55e', 'Connected · last sync ' + ago(e.lastSync)] : ['#f59e0b', 'Needs attention · last sync ' + ago(e.lastSync)];
  }
  function stage(x) {
    if (!x) return 'Loading…'; if (!x.ok) return 'Could not load'; var p = x.row; if (!p) return 'No packages yet';
    var fp = {}; try { fp = typeof p.full_package === 'string' ? JSON.parse(p.full_package) : (p.full_package || {}); } catch (e) { fp = {}; }
    var pub = fp.srvPublish || {}, vid = p.youtube_video_id || fp.youtubeVideoId || fp._srvYtLongId || pub.videoId || (fp.srvProduction || {}).youtubeVideoId || (fp.srvVa || {}).youtubeVideoId || (fp.srvPilot || {}).youtubeVideoId;
    if (vid || p.published_at) return pub.privacyStatus === 'private' ? 'On YouTube (private)' : pub.privacyStatus === 'public' ? 'Published' : 'On YouTube';
    if (fp.lifecycleStage) return 'In production · ' + String(fp.lifecycleStage);
    if (fp.srvRender) return 'Rendered, not uploaded';
    return 'Generated (draft)';
  }
  function facts(i) {
    var b = BIZ[i], px = S.data && S.data.pkg[i], p = px && px.row, h = health(b[0]), e = S.data && S.data.yt[b[0]] && S.data.yt[b[0]].ok ? S.data.yt[b[0]] : null, t = openTasks(b[0]);
    return {
      b: b, px: px, p: p, h: h, e: e, t: t,
      next: t.length ? esc(trunc(t[0].name || t[0].title || 'Open task', 44)) + ' · ' + esc(t[0].status || '') + (t.length > 1 ? ' (+' + (t.length - 1) + ')' : '') : 'Nothing waiting',
      last: p ? esc(trunc(p.title || ('#' + p.id), 48)) : (S.data ? (px && px.ok ? 'None yet' : 'Could not load') : 'Loading…'),
      views: e && e.videos && e.views !== null ? Number(e.views).toLocaleString() + (e.partial ? ' (partial)' : '') : '—', subs: e && e.videos && e.subs !== null ? '+' + Number(e.subs).toLocaleString() : '—',
      win: e && e.periodTo ? e.periodDays + '-day window to ' + e.periodTo : 'latest analytics window'
    };
  }
  function row(label, value, dest) { return '<div class="h2-kv"' + (dest ? ' data-h2="' + esc(dest) + '" role="link" tabindex="0"' : '') + '><span>' + esc(label) + '</span><b>' + value + '</b></div>'; }
  function bizCard(i) {
    var f = facts(i), n = f.b[0];
    return '<div class="h2-card"><h3><span class="h2-dot" style="background:' + f.h[0] + '"></span>' + esc(dn(n)) + '</h3>' +
      row('Last package', f.last, 'ws:' + n + ':packages') + row('Stage', esc(stage(f.px)), 'ws:' + n + ':packages') + row('Next action', f.next, 'ws:' + n + ':production') +
      row('YouTube', esc(f.h[1]), 'ws:' + n + ':analytics') + row('Views (' + f.win + ')', f.views, 'ws:' + n + ':analytics') + row('Subscribers gained (from videos, same window)', f.subs, 'ws:' + n + ':analytics') +
      '<button type="button" class="h2-btn" data-h2="biz:' + esc(n) + '">Open ' + esc(dn(n)) + '</button></div>';
  }
  /* Finance V2 phase 3B — VERIFIED DATA ONLY. A figure is shown only when its source, reporting period and verification status are known (public/finance/finVerified.js);
     otherwise the tile says "No verified data" with the reason, never 0. Stored entries are preserved in the database and simply not displayed. Display only: nothing here writes, saves or recalculates anything. */
  function finCtx() { return safe(function () { var c = window.FinSrc ? window.FinSrc.buildCtx(D, Date.now()) : null; if (c && window.FinVerified) { window.FinVerified.withImports(c, window._finImp && window._finImp.status); window.FinVerified.withSnapshots(c, window._finSnap && window._finSnap.status); } return c; }, null); }   // import months (CEO-verified or pending) travel with the context
  function FV() { return window.FinVerified; }
  function nv(key) { return safe(function () { var c = finCtx(); return c && FV() ? FV().nvHtml(key, c) : '<span>No verified data</span>'; }, '<span>No verified data</span>'); }
  function verifiedFigure(key, fmt) { return safe(function () { var c = finCtx(); if (!c || !FV()) return nv(key); return FV().show(key, c, function () { return esc(fmt()); }); }, nv(key)); }
  function moneyStrip() {
    var lnk = function (inner) { return '<div class="h2-card lnk" data-h2="finance" role="link" tabindex="0">' + inner + '<div class="h2-go">Open Finance →</div></div>'; };
    var an = BIZ.map(function (b, i) { var f = facts(i); return '<div class="h2-kv"><span>' + esc(dn(b[0])) + '</span><b>' + f.views + ' views · ' + f.subs + ' subs</b></div>'; }).join('');
    var F = function () { return computeFinanceState(); };
    return '<div class="h2-grid c4">' +
      lnk('<div class="h2-sm">Household income</div><div class="h2-big">' + verifiedFigure('income', function () { return money(F().incomeTotal); }) + '</div>') +
      lnk('<div class="h2-sm">Household spending</div><div class="h2-big">' + verifiedFigure('expenses', function () { return money(F().expenseTotal); }) + '</div>') +
      lnk('<div class="h2-sm">Net (income minus spending)</div><div class="h2-big">' + verifiedFigure('cashflow', function () { return money(F().cashflow); }) + '</div>') +
      '<div class="h2-card lnk" data-h2="analytics" role="link" tabindex="0"><div class="h2-sm" style="margin-bottom:4px">Analytics (latest analytics window)</div>' + an + '<div class="h2-go">Open Analytics →</div></div></div>';
  }
  /* Goals are OPTIONAL targets. A target appears only after the CEO has set it; a default that shipped with the app is never shown as approved. Current values follow the same verified-only rule. */
  function goalsCard() {
    var c = finCtx();
    if (!c || !FV()) return '<div class="h2-card" id="h2Goals"><h3>Goals — optional targets</h3><div class="h2-empty">No verified data.</div></div>';
    return '<div class="h2-card lnk" data-h2="finance" role="link" tabindex="0" id="h2Goals"><h3>Goals — optional targets</h3>' + FV().goalRows(c, {}) + '<div class="h2-go">Open Finance →</div></div>';
  }
  /* Investment — its own business (sidebar and page); on Home it is a card beside the two music businesses. Value and performance follow the verified-only rule; nothing is typed-in or reconstructed. */
  function investCard() {
    var c = finCtx(), src = c && FV() ? FV().sources(c, null, Date.now()).filter(function (r) { return r.id === 'robinhood'; })[0] : null;
    return '<div class="h2-card" id="h2Invest"><h3><span class="h2-dot" style="background:#6b7280"></span>Investment</h3>' +
      row('Value', nv('investmentValue').split('<div')[0]) + row('Market gain / loss (not income)', nv('investmentGain').split('<div')[0]) + row('Data source', esc(src ? src.state === 'unavailable' ? 'Not connected' : src.state : 'Not connected'), 'inv:connection') +
      '<div class="h2-sm" style="margin-top:6px">Separate from the music businesses. Performance is never business revenue or household income.</div>' +
      '<button type="button" class="h2-btn" data-h2="invest">Open Investment</button></div>';
  }
  /* SRV Circle Advisors — placeholder only. No record of this business exists in the system yet, so nothing about it (status, revenue, activity) is shown or invented. */
  function circleCard() {
    return '<div class="h2-card" id="h2Circle"><h3><span class="h2-dot" style="background:#6b7280"></span>SRV Circle Advisors</h3>' +
      '<div class="h2-sm"><b>Unconfigured</b> — the business identity is not confirmed yet.</div>' +
      '<div class="h2-empty">No status, revenue or activity is shown: nothing is connected and no record exists for this business.</div></div>';
  }
  /* ------------------------------------------------------------ CEO business dashboard (G2): one card per music business, built by the server (api/ops.js growth_report {home:true} → lib/homeInsights.mjs).
     Display only. A figure is shown only when it was collected; otherwise the card says "Not available" and names the work required. Total views are never labelled organic. */
  var HBIZ = { silk_road_voices: 'SRV Farsi', srv_studio: 'SRV English' };
  var H = { at: 0, loading: false, cards: null, err: null, msg: '', msgBiz: '' };
  var HB_KEY = { silk_road_voices: 'silk_road_voices', srv_studio: 'srv_studio' };
  function loadHome(cb) {
    if (H.loading) return; if (H.cards && Date.now() - H.at < 60000) return;
    var tok = ''; try { tok = (typeof _ceoGetSessionToken === 'function' && _ceoGetSessionToken()) || ''; } catch (e) { tok = ''; }
    if (!tok) { H.err = 'no_session'; return; }
    H.loading = true;
    fetch('/api/ops?action=growth_report', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MMM-CEO-Session': tok }, body: JSON.stringify({ home: true }) })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('http_' + r.status)); })
      .then(function (j) { var m = {}; (j.reports || []).forEach(function (x) { if (x && x.business) m[x.business] = x.home_card || { state: 'unavailable', business: x.business, reason: 'The report could not be built.' }; }); H.cards = m; H.err = null; H.at = Date.now(); })
      .catch(function (e) { H.err = String(e && e.message || e).slice(0, 40); })
      .then(function () { H.loading = false; try { expSync(); } catch (e) { } try { cb && cb(); } catch (e) { } });
  }
  function tsMs(t) { if (!t) return NaN; var s = String(t).replace(' ', 'T'); if (/[+-]\d\d$/.test(s)) s += ':00'; return Date.parse(s); }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function dShort(iso) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(iso || '')); return m ? MON[+m[2] - 1] + ' ' + (+m[3]) : '—'; }
  function dTime(t) { var ms = tsMs(t); if (isNaN(ms)) return '—'; var d = new Date(ms); return MON[d.getUTCMonth()] + ' ' + d.getUTCDate() + ', ' + ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2) + ' UTC'; }
  function n0(x) { return x === null || x === undefined || isNaN(x) ? '—' : Math.round(x).toLocaleString('en-US'); }
  function sgn(x) { return x === null || x === undefined ? '—' : (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toLocaleString('en-US'); }
  function pct(x) { return x === null || x === undefined ? '—' : (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x) + '%'; }
  function dur(sec) { return sec === null || sec === undefined ? '—' : sec >= 60 ? Math.floor(sec / 60) + 'm ' + ('0' + Math.round(sec % 60)).slice(-2) + 's' : Math.round(sec) + 's'; }
  var PILL = { growing: ['#22c55e', '▲'], declining: ['#ef4444', '▼'], flat: ['#eab308', '■'], reset: ['#60a5fa', '◆'], unknown: ['#9ca3af', '?'] };
  function spark(tr) {
    if (!tr || !tr.length) return '';
    var mx = Math.max.apply(null, tr.map(function (t) { return t.views || 0; })) || 1, w = 26, g = 8, H0 = 54, out = '';
    tr.forEach(function (t, i) {
      var x = 4 + i * (w + g), tot = Math.max(1, Math.round((t.views || 0) / mx * H0)), org = t.organic === null || t.organic === undefined ? tot : Math.round(t.organic / mx * H0), paid = tot - org;
      out += '<rect x="' + x + '" y="' + (H0 - org + 4) + '" width="' + w + '" height="' + Math.max(org, t.views ? 1 : 0) + '" fill="#34d399"><title>' + esc(dShort(t.from) + ' – ' + dShort(t.to) + ': ' + n0(t.views) + ' views (' + n0(t.organic) + ' organic, ' + n0(t.paid) + ' paid)') + '</title></rect>';
      if (paid > 0) out += '<rect x="' + x + '" y="' + (H0 - tot + 4) + '" width="' + w + '" height="' + paid + '" fill="#f59e0b"><title>' + esc(dShort(t.from) + ' – ' + dShort(t.to) + ': ' + n0(t.paid) + ' paid views') + '</title></rect>';
      out += '<text x="' + (x + w / 2) + '" y="' + (H0 + 16) + '" text-anchor="middle" font-size="8" fill="#8b9cc4">' + esc(dShort(t.from).replace(/^\w+ /, function (m) { return m; })) + '</text>';
    });
    return '<svg viewBox="0 0 ' + (4 + tr.length * (w + g)) + ' ' + (H0 + 22) + '" role="img" aria-label="Weekly views, organic and paid" style="width:100%;max-width:' + (tr.length * 44) + 'px;height:auto;display:block">' + out + '</svg>';
  }
  function vlist(items, kind) {
    if (!items || !items.length) return '<div class="h2d-na">' + (kind === 'attn' ? 'Not enough recent uploads with views to rank.' : 'No video data.') + '</div>';
    return items.map(function (v) {
      var meta = kind === 'attn' ? n0(v.total_views) + (v.total_views === 1 ? ' view in ' : ' views in ') + Math.max(1, Math.round((Date.now() - Date.parse(v.published)) / 86400000)) + ' days (' + (v.per_day === null ? '—' : v.per_day) + '/day)' + (v.avg_pct !== null && v.avg_pct !== undefined ? ' · ' + v.avg_pct + '% viewed' : '') + (v.sample === 'insufficient' ? ' · too early to judge (under 100 views)' : '')
        : n0(v.views) + ' views (28 d)' + (v.avg_pct !== null && v.avg_pct !== undefined ? ' · ' + v.avg_pct + '% viewed' : '') + (v.subs ? ' · +' + v.subs + ' subs' : '');
      return '<div class="h2d-li"><span dir="auto" class="h2d-tt">' + esc(v.title) + '</span><em>' + esc(meta) + '</em></div>';
    }).join('');
  }
  function recItem(r) {
    var col = r.priority === 'High' ? '#ef4444' : r.priority === 'Medium' ? '#eab308' : '#9ca3af';
    return '<li class="h2d-rec"><div class="h2d-rt"><span class="h2d-chip" style="border-color:' + col + ';color:' + col + '">' + esc(r.priority) + '</span><b dir="auto" class="h2d-tt">' + esc(r.title) + '</b></div>' +
      '<div class="h2d-ra"><span>Do next:</span> ' + esc(r.action) + '</div>' +
      '<details><summary>Evidence and how we will know</summary><div class="h2d-ev">Evidence (' + esc(r.evidence_period || 'period n/a') + '): ' + esc(r.evidence) + '<br>' + esc(r.diagnosis) + '<br>Success: ' + esc(r.success) + '<br>Confidence: ' + esc(r.confidence) + ' · Owner: ' + esc(r.owner) + ' · Review by ' + esc(dShort(r.review_by)) + ' · Advisory only: nothing changes automatically.</div></details></li>';
  }
  function navBtns(engine) { var nm = dn(engine); return '<div class="h2d-btns"><button type="button" class="h2-btn" data-h2="biz:' + esc(engine) + '">Open ' + esc(nm) + '</button><button type="button" class="h2-btn" data-h2="ws:' + esc(engine) + ':analytics">Detailed analytics</button><button type="button" class="h2-btn" data-h2="ws:' + esc(engine) + ':production">Production tasks</button></div>'; }

  var DXST = { problem_observed: ['#ef4444', 'Problem observed'], insufficient_evidence: ['#eab308', 'Insufficient evidence'], no_problem_observed: ['#22c55e', 'No problem observed'] };
  function diagBlock(c) {
    var d = c.diagnosis; if (!d || d.state !== 'ok') return '';
    var nt = d.next_test, why = d.hypotheses && d.hypotheses.length ? d.hypotheses.map(function (h) { return '<b>Hypothesis (not tested):</b> ' + esc(h.text); }).join('<br>') : '';
    var miss = d.cause_or_missing && d.cause_or_missing.length ? '<b>Evidence missing:</b> ' + d.cause_or_missing.map(esc).join('; ') + '.' : '';
    var row = function (n, l, v) { return '<div class="h2d-dr"><span class="h2d-dn">' + n + '</span><span class="h2d-dl">' + l + '</span><div>' + v + '</div></div>'; };
    var cats = d.categories.map(function (k) {
      var st = (k.status === 'problem_observed' && !k.supported) ? ['#eab308', 'Observed — cause not established'] : (k.status === 'problem_observed' ? ['#ef4444', 'Supported by evidence'] : (DXST[k.status] || DXST.insufficient_evidence));
      return '<div class="h2d-cat"><div class="h2d-ch"><b>' + esc(k.label) + '</b><span class="h2d-chip" style="border-color:' + st[0] + ';color:' + st[0] + '">' + st[1] + ' · confidence ' + esc(k.confidence) + '</span></div>' +
        '<ul>' + k.confirmed.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' + (k.support_note ? '<div class="h2d-sm"><b>Evidence rule:</b> ' + esc(k.support_note) + '</div>' : '') +
        (k.hypothesis ? '<div class="h2d-hy"><b>Hypothesis (not tested):</b> ' + esc(k.hypothesis) + '</div>' : '') +
        (k.missing && k.missing.length ? '<div class="h2d-sm"><b>Missing evidence:</b> ' + k.missing.map(esc).join('; ') + '</div>' : '') +
        (k.experiment ? '<div class="h2d-ex"><b>Experiment:</b> ' + esc(k.experiment.text) + '<br><span>Owner: ' + esc(k.experiment.owner) + ' · Review by ' + esc(dShort(k.experiment.review_by)) + ' · Success: ' + esc(k.experiment.success) + ' · Needs: ' + esc(k.experiment.needs) + '</span></div>' : '') + '</div>';
    }).join('');
    var plan = '<table class="h2d-plan"><thead><tr><th>Metric</th><th>Today</th><th>Change</th><th>Authorization</th></tr></thead><tbody>' + d.data_plan.map(function (p0) { return '<tr><td><b>' + esc(p0.id) + '</b> ' + esc(p0.metric) + '</td><td>' + esc(p0.now) + '</td><td>' + esc(p0.change) + '</td><td>' + esc(p0.auth) + '</td></tr>'; }).join('') + '</tbody></table>';
    var q = d.data_quality || {}; var dq = '<div class="h2d-sm"><b>Data quality</b> · traffic-source coverage ' + (q.traffic_coverage_pct === null || q.traffic_coverage_pct === undefined ? '—' : q.traffic_coverage_pct + '%') + ' · reconciliation ' + (q.reconciliation_ok === null || q.reconciliation_ok === undefined ? '—' : q.reconciliation_ok ? 'passes' : 'has a difference') + '<ul>' + (q.flags || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
    var rules = '<div class="h2d-sm"><b>How confidence is decided</b><ul>' + (d.confidence_rules || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
    var outline = '<div class="h2d-out"><b>Outcome:</b> ' + esc(d.outcome_label || '') + (d.outcome_caveat ? ' <span>' + esc(d.outcome_caveat) + '</span>' : '') + '</div>';
    return '<section class="h2d-dx" aria-label="Diagnosis"><div class="h2d-dxh"><b>Diagnosis</b><span class="h2d-rc ' + (d.established ? 'ok' : 'no') + '">' + esc(d.root_cause_label) + '</span></div>' + outline +
      row(1, 'What is wrong?', esc(d.what_is_wrong)) +
      row(2, 'Evidence', '<ul>' + d.evidence.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>') +
      row(3, d.established ? 'Likely cause' : 'Likely cause / missing evidence', (why || '') + (why && miss ? '<br>' : '') + miss) +
      row(4, 'Test next', nt ? esc(nt.short || nt.text) : 'No test is proposed until more evidence exists.') +
      row(5, 'Owner', nt ? esc(nt.owner) : '—') + row(6, 'Review', nt ? esc(dShort(nt.review_by)) + ' (' + nt.review_days + ' days)' : '—') + row(7, 'Success', nt ? esc(nt.success) : '—') +
      '<div class="h2d-sm h2d-dpol">Advisory only. ' + esc(d.policy || '') + '</div>' +
      '<details class="h2d-dd"><summary>Diagnosis by cause — distribution, retention, packaging, audience (confirmed facts vs hypotheses)</summary><div class="h2d-sm">' + esc(d.classification.note) + ' ' + esc(d.classification.basis) + '</div>' + cats + '</details>' +
      '<details class="h2d-dd"><summary>Data quality, confidence rules, missing data and the collection plan (what needs your authorization)</summary>' + dq + rules + plan + '</details></section>';
  }

  /* ---- recommended improvements + tracking (records only: nothing here changes production; every creative / title / thumbnail / schedule / ad-setting change stays the CEO's own decision) ---- */
  var IMP_ST = { proposed: 'Proposed — awaiting your approval', approved: 'Approved — not started', in_progress: 'In progress', completed: 'Completed', abandoned: 'Stopped' };
  var OUTC = { successful: ['#22c55e', 'Successful'], unsuccessful: ['#ef4444', 'Unsuccessful'], inconclusive: ['#eab308', 'Inconclusive'] };
  function mval(m) { if (!m) return '—'; var v = m.value; if (v === null || v === undefined) return '—'; var u = /pct|share/.test(m.metric || '') ? '%' : ''; return (typeof v === 'number' ? (Math.round(v * 100) / 100).toLocaleString('en-US') : esc(v)) + u; }
  function mline(b, t) { return '<span>Today <b>' + mval(b) + '</b></span><span>Target <b>' + mval(t) + '</b></span>'; }
  function propHtml(p, key) {
    var trk = p.tracking, col = p.evidence_status === 'supported' ? '#ef4444' : p.evidence_status === 'insufficient evidence' ? '#9ca3af' : '#eab308';
    var chip = '<span class="h2d-chip" style="border-color:' + col + ';color:' + col + '">' + esc(p.evidence_status) + '</span>';
    var tracked = trk ? '<span class="h2d-sm">Tracked: <b>' + esc(IMP_ST[trk.status] || trk.status) + '</b>' + (trk.outcome ? ' · ' + esc(trk.outcome) : '') + (trk.review_by ? ' · review ' + esc(dShort(trk.review_by)) : '') + '</span>' : '';
    var startBtn = '<button type="button" class="h2-btn" data-imp-act="start" data-biz="' + esc(key) + '" data-key="' + esc(p.key) + '">' + (trk ? 'Track again' : 'Track this improvement') + '</button>' + (p.requires_approval ? '<span class="h2d-sm"> Needs your approval before anything starts.</span>' : '');
    var blocked = !p.can_start && p.blocked && p.blocked.reason === 'previously_unsuccessful';
    var state = blocked ? '<div class="h2d-warn">Not offered again: ' + esc(p.blocked.detail) + (p.blocked.lessons ? ' Lesson recorded: ' + esc(p.blocked.lessons) : '') + '</div>' + tracked
      : (!p.can_start ? tracked : tracked + (p.can_start ? startBtn : ''));
    return '<li class="h2d-pr"><div class="h2d-rt">' + chip + '<b dir="auto" class="h2d-tt">' + esc(p.problem) + '</b></div>' +
      '<div class="h2d-ra"><span>Change or test:</span> ' + esc(p.short) + '</div>' +
      '<div class="h2d-pm"><span>Owner <b>' + esc(p.owner) + '</b></span>' + mline(p.baseline, p.target) + '<span>Review <b>' + esc(dShort(p.review_by)) + '</b></span></div>' +
      '<details><summary>Evidence, reasoning and how success is judged</summary><div class="h2d-ev">Evidence: <ul>' + p.evidence.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul>Why it might help: ' + esc(p.why) + '<br>Full proposal: ' + esc(p.action) + '<br>Target: ' + esc((p.target && p.target.rule) || '—') + '<br>Success: ' + esc(p.success) + '<br>Failure: ' + esc(p.failure) + '<br>Inconclusive: ' + esc(p.inconclusive) + '<br>Confidence: ' + esc(p.confidence) + (p.requires_approval ? ' · needs CEO approval' : '') + ' · advisory only</div></details>' + state + '</li>';
  }
  function itemHtml(it, key, ev) {
    var o = it.result && OUTC[it.result.outcome], terminal = it.status === 'completed' || it.status === 'abandoned', e = ev && ev[it.id];
    var evl = e ? '<div class="h2d-sm">Data reading: <b>' + esc(e.state.replace('_', ' ')) + '</b> — ' + esc(e.reason || '') + '</div>' : '';
    var btn = function (act, label) { return '<button type="button" class="h2-btn" data-imp-act="' + act + '" data-biz="' + esc(key) + '" data-id="' + esc(it.id) + '">' + label + '</button>'; };
    var acts = '';
    if (it.status === 'proposed') acts = btn('approve', 'Approve') + btn('decline', 'Decline');
    else if (it.status === 'approved') acts = btn('progress', 'Mark as started') + btn('abandon', 'Stop');
    else if (it.status === 'in_progress') acts = btn('abandon', 'Stop');
    var done = it.status === 'in_progress' ? '<div class="h2d-form"><label>Outcome <select data-f="outcome"><option value="">Use the data reading' + (e && /successful|unsuccessful|inconclusive/.test(e.state) ? ' (' + esc(e.state) + ')' : '') + '</option><option value="successful">Successful</option><option value="unsuccessful">Unsuccessful</option><option value="inconclusive">Inconclusive</option></select></label>' +
      '<label>Note (needed if it differs from the data reading or the review date has not come) <textarea data-f="note" rows="2"></textarea></label>' + btn('complete', 'Complete and record result') + '</div>' : '';
    var notes = '<div class="h2d-form"><label>Lessons learned <textarea data-f="lessons" rows="2">' + esc(it.lessons || '') + '</textarea></label><label>Recommended next action <input data-f="next_action" value="' + esc(it.next_action || '') + '"></label>' + btn('notes', 'Save notes') + '</div>';
    return '<details class="h2d-it" data-id="' + esc(it.id) + '"><summary><span class="h2d-chip" style="border-color:' + (o ? o[0] : '#60a5fa') + ';color:' + (o ? o[0] : '#60a5fa') + '">' + esc(o ? o[1] : IMP_ST[it.status] || it.status) + '</span> <span dir="auto" class="h2d-tt">' + esc(it.problem) + '</span> <span class="h2d-sm">· ' + esc(it.owner) + ' · review ' + esc(dShort(it.review_by)) + '</span></summary>' +
      '<div class="h2d-pm">' + mline(it.baseline, it.target) + '<span>Status <b>' + esc(IMP_ST[it.status] || it.status) + '</b></span></div>' + evl +
      (it.result ? '<div class="h2d-sm">Result: <b>' + esc(it.result.outcome) + '</b>' + (it.result.actual && it.result.actual.value !== null ? ' · measured ' + esc(String(it.result.actual.value)) : '') + (it.result.early ? ' · early' : '') + ' · by ' + esc(it.result.evaluated_by) + (it.result.note ? ' — ' + esc(it.result.note) : '') + '</div>' : '') +
      '<div class="h2d-sm">' + esc(it.action) + '</div>' + (it.lessons || it.next_action ? '<div class="h2d-sm">' + (it.lessons ? 'Lessons: <b>' + esc(it.lessons) + '</b>' : '') + (it.lessons && it.next_action ? '<br>' : '') + (it.next_action ? 'Next action: <b>' + esc(it.next_action) + '</b>' : '') + '</div>' : '') + (acts ? '<div class="h2d-btns">' + acts + '</div>' : '') + done + notes +
      '<ul class="h2d-hist">' + it.history.slice(-6).map(function (h) { return '<li>' + esc(String(h.at).slice(0, 10)) + ' · ' + esc(h.event.replace(/_/g, ' ')) + (h.detail ? ' — ' + esc(h.detail) : '') + '</li>'; }).join('') + '</ul></details>';
  }
  function improveBlock(c, key) {
    var pl = c.plan, im = c.improvements; if (!pl) return '';
    var goal = pl.goal ? '<div class="h2d-goal"><b>28-day goal:</b> ' + esc(pl.goal.label) + ' — today <b>' + mval({ metric: pl.goal.metric, value: pl.goal.baseline }) + '</b>' + (pl.goal.target !== null && pl.goal.target !== undefined ? ', target <b>' + mval({ metric: pl.goal.metric, value: pl.goal.target }) + '</b>' : '') + '. ' + esc(pl.goal.rule) + ' Review ' + esc(dShort(pl.goal.review_by)) + '.</div>' : '';
    var props = pl.proposals.length ? '<ol class="h2d-prs">' + pl.proposals.map(function (p) { return propHtml(p, key); }).join('') + '</ol>' : '<div class="h2d-na">No improvement is proposed: nothing is observed that the data can act on.</div>';
    var list = im && im.items && im.items.length ? im.items.map(function (it) { return itemHtml(it, key, im.evaluations); }).join('') : '<div class="h2d-na">' + (im && im.error ? 'The improvement list could not be loaded.' : 'No improvement has been tracked yet.') + '</div>';
    var last = im && im.summary && im.summary.last_result ? '<div class="h2d-sm">Last result: <b>' + esc(im.summary.last_result.outcome) + '</b> — ' + esc(im.summary.last_result.problem) + (im.summary.last_result.lessons ? ' · lesson: ' + esc(im.summary.last_result.lessons) : '') + '</div>' : '';
    return '<div class="h2d-imp" data-biz="' + key + '"><div class="h2d-dxh"><b>Recommended improvements</b><span class="h2d-sm">advisory — nothing changes unless you decide</span></div>' + goal + props +
      '<div class="h2d-sec">Improvement history and tracking</div>' + last + '<div class="h2d-imsg" role="status">' + esc(H.msg && H.msgBiz === key ? H.msg : '') + '</div>' + list + '</div>';
  }
  // Repaint whatever the CEO is looking at: the Home cards, or the growth panel inside a business's Analytics tab.
  function repaint() { if (!active()) return; expSync(); var pn = $('h2AnPanel'); if (pn && S.biz) { pn.outerHTML = analyticsPanel(S.biz); return; } if (S.cur === 'home') paintMain(homePage()); }
  function impAction(t) {
    var biz = t.getAttribute('data-biz'), act = t.getAttribute('data-imp-act'), id = t.getAttribute('data-id'), key = t.getAttribute('data-key'); var box = t.closest('.h2d-it'); var f = function (n) { var e = box && box.querySelector('[data-f="' + n + '"]'); return e ? e.value : ''; };
    var tok = ''; try { tok = (typeof _ceoGetSessionToken === 'function' && _ceoGetSessionToken()) || ''; } catch (e) { tok = ''; }
    var req, body;
    if (act === 'start') { req = 'growth_improvement_start'; body = { business: HB_KEY[biz], key: key }; }
    else { req = 'growth_improvement_update'; var patch = {}; var card = H.cards && H.cards[biz]; var rev = card && card.improvements ? card.improvements.rev : undefined;
      if (act === 'approve') patch.approval = { status: 'approved' }; else if (act === 'decline') patch.approval = { status: 'declined' }; else if (act === 'progress') patch.status = 'in_progress'; else if (act === 'abandon') patch.status = 'abandoned';
      else if (act === 'complete') { patch.status = 'completed'; if (f('outcome') || f('note')) patch.result = { outcome: f('outcome') || undefined, note: f('note') || undefined }; if (f('lessons')) patch.lessons = f('lessons'); if (f('next_action')) patch.next_action = f('next_action'); }
      else if (act === 'notes') { patch.lessons = f('lessons'); patch.next_action = f('next_action'); }
      body = { business: HB_KEY[biz], id: id, patch: patch, base_rev: rev }; }
    if (!tok) { H.msg = 'Sign in again to record this.'; H.msgBiz = biz; repaint(); return; }
    t.disabled = true;
    fetch('/api/ops?action=' + req, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MMM-CEO-Session': tok }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) { H.msg = x.ok ? 'Saved.' : ('Not saved: ' + ((x.j && (x.j.detail || x.j.error)) || 'error')); H.msgBiz = biz; H.at = 0; H.cards = H.cards; loadHome(repaint); })
      .catch(function () { H.msg = 'Not saved: network error.'; H.msgBiz = biz; t.disabled = false; repaint(); });
  }
  function diagSection(key) {
    var engine = HBIZ[key], nm = dn(engine), c = H.cards && H.cards[key]; if (!c || c.state !== 'ok') return '';
    return '<section class="h2dx" data-biz="' + key + '" aria-label="' + esc(nm) + ' diagnosis"><div class="h2d-h"><h3>' + esc(nm) + ' — diagnosis</h3></div>' + diagBlock(c) + improveBlock(c, key) + '</section>';
  }
  function tagForm(key, st) {
    var tg = st.taggable || []; if (!tg.length || !st.tag_fields) return '';
    var opts = tg.map(function (v) { return '<option value="' + esc(v.id) + '">' + esc(trunc(v.title, 48)) + (v.pub ? ' · ' + esc(v.pub) : '') + (v.tagged ? ' ✓' : '') + '</option>'; }).join('');
    var sel = function (k, f) { return '<label class="h2s-tl">' + esc(f.label) + '<select data-tg="' + k + '"><option value="">—</option>' + f.options.map(function (o) { return '<option value="' + esc(o) + '">' + esc(o.replace(/_/g, ' ')) + '</option>'; }).join('') + '</select></label>'; };
    var tf = st.tag_fields, fields = Object.keys(tf).filter(function (k) { return tf[k].options; }).map(function (k) { return sel(k, tf[k]); }).join('');
    var txt = Object.keys(tf).filter(function (k) { return !tf[k].options; }).map(function (k) { return '<label class="h2s-tl">' + esc(tf[k].label) + '<input type="text" maxlength="40" data-tg="' + k + '" autocomplete="off"></label>'; }).join('');
    return '<details class="h2s-tg"><summary>Record production details (opening, motion, thumbnail, genre, vocal style)</summary><div class="h2s-tgb" data-biz="' + key + '"><div class="h2s-r">Tag a recent Long so the content assessment can compare it. Nothing in production changes.</div><label class="h2s-tl">Video<select data-tg="video_id">' + opts + '</select></label>' + fields + txt + '<button type="button" class="h2f-b" data-tag-save="' + key + '">Save details</button><div class="h2f-msg h2s-tgm" role="status"></div></div></details>';
  }
  function saveTags(btn) {
    var box = btn.closest('.h2s-tgb'), biz = btn.getAttribute('data-tag-save'); var tok = ''; try { tok = (typeof _ceoGetSessionToken === 'function' && _ceoGetSessionToken()) || ''; } catch (e) { tok = ''; }
    var msg = box.querySelector('.h2s-tgm'); var say = function (t) { if (msg) msg.textContent = t; };
    if (!tok) { say('Sign in again to save.'); return; }
    var tags = {}, vid = ''; [].slice.call(box.querySelectorAll('[data-tg]')).forEach(function (e) { var k = e.getAttribute('data-tg'), v = String(e.value || '').trim(); if (k === 'video_id') vid = v; else if (v) tags[k] = v; });
    if (!vid || !Object.keys(tags).length) { say('Choose a video and at least one detail.'); return; }
    btn.disabled = true;
    fetch('/api/ops?action=growth_tags_set', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MMM-CEO-Session': tok }, body: JSON.stringify({ business: biz, video_id: vid, tags: tags }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) { btn.disabled = false; say(x.ok ? 'Saved. The assessment updates with the next refresh.' : 'Not saved: ' + ((x.j && (x.j.detail || x.j.error)) || 'error')); if (x.ok) { H.at = 0; } })
      .catch(function () { btn.disabled = false; say('Not saved: network error.'); });
  }
  var ARM_STATE = { 'measured': 'measured', 'published': 'published (not yet 14 days)', 'in production': 'in production', 'waiting for the VA': 'waiting for the VA' };
  function expPanel(key) {
    var c = cardOf(key), x = X(); if (!c || !x || !c.improvements || !Array.isArray(c.improvements.items)) return '';
    var items = c.improvements.items.filter(function (q) { return q.plan && x.EXPERIMENTS[q.plan.experiment]; }).slice(0, 3); if (!items.length) return '';
    return '<div class="h2s-sec" style="margin-top:10px">Experiments in the production workflow</div>' + items.map(function (q) {
      var run = { id: q.id, exp: q.plan.experiment }; var live = q.status === 'approved' || q.status === 'in_progress'; var tr = trackFor(key, run);
      var head = '<b>' + esc(q.plan.label) + '</b> — ' + esc(IMP_ST[q.status] || q.status) + (q.review_by ? ' · review ' + esc(dShort(q.review_by)) : '');
      if (!tr || !tr.rows.length) return '<div class="h2x" data-biz="' + key + '">' + head + '<div class="h2s-r">No production task is tagged yet. The next ' + q.plan.releases + ' Long tasks are tagged as they appear.</div>' + (live ? '<button type="button" class="h2f-b" data-exp-stop="' + esc(q.id) + '" data-biz="' + key + '">Stop this test</button>' : '') + '</div>';
      var rows = tr.rows.map(function (r) { return '<tr><td>' + r.slot + '</td><td>' + esc(trunc(r.name, 34)) + '</td><td>' + esc(r.arm) + '</td><td>' + esc(ARM_STATE[r.state] || r.state) + '</td><td>' + (r.per_day !== null && r.per_day !== undefined ? esc(String(Math.round(r.per_day * 10) / 10)) + '/day' : r.excluded_paid ? 'excluded (advertising)' : '—') + '</td></tr>'; }).join('');
      var A = tr.arms.A, Bm = tr.arms.B, fm = function (a) { return a.median === null ? '—' : String(Math.round(a.median * 10) / 10) + (a.metric === 'pct' ? '%' : '/day'); };
      var rec = tr.recommendation, ctrl = '';
      if (live && rec.verdict !== 'pending') ctrl += '<button type="button" class="h2f-b" data-exp-complete="' + esc(q.id) + '" data-verdict="' + esc(rec.verdict) + '" data-biz="' + key + '">Record this result</button>';
      if (live) ctrl += '<button type="button" class="h2f-b" data-exp-stop="' + esc(q.id) + '" data-biz="' + key + '">Stop this test</button>';
      return '<div class="h2x" data-biz="' + key + '">' + head + '<div class="h2s-r">' + esc(x.statusLine(tr, null)) + '</div><table><tr><th>#</th><th>Release (task)</th><th>Arm</th><th>State</th><th>Result</th></tr>' + rows + '</table><div class="h2s-r" style="margin-top:6px">Arm A median ' + fm(A) + ' (' + A.measured + ' measured) · arm B median ' + fm(Bm) + ' (' + Bm.measured + ' measured)</div><div class="h2f-rec">' + esc(rec.text) + '</div>' + (ctrl ? '<div style="margin-top:6px">' + ctrl + '</div>' : '') + '</div>';
    }).join('');
  }
  function expStop(btn) {
    var biz = btn.getAttribute('data-biz'), id = btn.getAttribute('data-exp-stop'), c = cardOf(biz); var tok = ''; try { tok = (typeof _ceoGetSessionToken === 'function' && _ceoGetSessionToken()) || ''; } catch (e) { tok = ''; } if (!tok) { H.msg = 'Sign in again to record this.'; H.msgBiz = biz; repaint(); return; }
    btn.disabled = true;
    fetch('/api/ops?action=growth_improvement_update', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MMM-CEO-Session': tok }, body: JSON.stringify({ business: biz, id: id, patch: { status: 'abandoned' }, base_rev: c && c.improvements ? c.improvements.rev : undefined }) })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(); }).then(function () { var n = X() ? X().untagTasks({ tasks: dTasks(), packages: dPkgs(), itemId: id }) : 0; if (n) { try { if (typeof saveAppState === 'function') saveAppState(); } catch (e) { } } H.msg = 'Test stopped. ' + n + ' task tag' + (n === 1 ? '' : 's') + ' removed from tasks the VA had not started.'; H.msgBiz = biz; H.at = 0; loadHome(repaint); repaint(); })
      .catch(function () { btn.disabled = false; H.msg = 'Not saved.'; H.msgBiz = biz; repaint(); });
  }
  function expComplete(btn) {
    var biz = btn.getAttribute('data-biz'), id = btn.getAttribute('data-exp-complete'), verdict = btn.getAttribute('data-verdict'), c = cardOf(biz); var tok = ''; try { tok = (typeof _ceoGetSessionToken === 'function' && _ceoGetSessionToken()) || ''; } catch (e) { tok = ''; } if (!tok) { H.msg = 'Sign in again to record this.'; H.msgBiz = biz; repaint(); return; }
    var outcome = verdict === 'retain' ? 'successful' : verdict === 'discontinue' ? 'unsuccessful' : 'inconclusive'; var it = c && c.improvements && c.improvements.items.filter(function (q) { return q.id === id; })[0]; var tr = it ? trackFor(biz, { id: id, exp: it.plan.experiment }) : null;
    btn.disabled = true;
    fetch('/api/ops?action=growth_improvement_update', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MMM-CEO-Session': tok }, body: JSON.stringify({ business: biz, id: id, patch: { status: 'completed', result: { outcome: outcome, note: 'Recommendation recorded by the CEO: ' + (tr ? tr.recommendation.text : verdict) }, lessons: tr ? tr.recommendation.text : '' }, base_rev: c && c.improvements ? c.improvements.rev : undefined }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); }).then(function (x) { H.msg = x.ok ? 'Result recorded.' : 'Not saved: ' + ((x.j && (x.j.detail || x.j.error)) || 'error'); H.msgBiz = biz; H.at = 0; loadHome(repaint); repaint(); })
      .catch(function () { btn.disabled = false; H.msg = 'Not saved.'; H.msgBiz = biz; repaint(); });
  }
  var CS_COL = { working: '#22c55e', improve: '#f59e0b', not_working: '#ef4444', test: '#60a5fa', insufficient: '#9ca3af' };
  function liStrip(items0, cls, none) { var items = items0 ? items0.slice(0, 3) : items0; var more = items0 && items0.length > 3 ? '<div class="h2s-r">+' + (items0.length - 3) + ' more in Detailed analytics</div>' : ''; return items && items.length ? '<ul class="h2s-list ' + cls + '">' + items.map(function (i) { return '<li dir="auto">' + esc(i.text) + (i.grade ? '<span class="h2s-grade">' + esc(i.grade) + (i.note ? ' · ' + esc(i.note) : '') + '</span>' : '') + '</li>'; }).join('') + '</ul>' + more : '<div class="h2s-none">' + esc(none) + '</div>'; }
  function scoreBody(c, nm) {
    var st = c.strategy, k = c.kpis, sp = c.split, f = c.freshness;
    var tile = function (l, b, sub) { return '<div class="h2d-st"><div class="h2d-l">' + l + '</div><div class="h2d-v">' + b + '</div><div class="h2d-s">' + sub + '</div></div>'; };
    var org = k.organic.value === null ? 'Not available' : n0(k.organic.value);
    var orgSub = k.organic.comparable && k.organic.delta_pct !== null ? '<span class="h2d-d ' + (k.organic.delta_pct >= 0 ? 'up' : 'dn') + '">' + pct(k.organic.delta_pct) + '</span> vs previous 28 days' : '<span>no comparable previous period</span>';
    var paid = sp.verifiable ? sp.paid_share_pct + '% <small>paid</small>' : 'Not available';
    var sub = (k.subscribers.net_28d === null ? '—' : sgn(k.subscribers.net_28d)) + ' <small>net, 28 d</small>';
    var top = '<div class="h2s-top">' + tile('Organic views · 28 d', org, orgSub) + tile('Advertising share', paid, sp.verifiable ? '<span>of the last 28 days\' views</span>' : '<span>' + esc(sp.note || '') + '</span>') + tile('Subscribers', sub, '<span>' + n0(k.subscribers.total) + ' total</span>') + '</div>';
    if (!st || st.state !== 'ok') return top + '<div class="h2s-none">The content assessment is being prepared' + (st && st.reason ? ': ' + esc(st.reason) : '') + '.</div>';
    var comps = '<div class="h2s-comp">' + st.components.map(function (x) { var col = CS_COL[x.key === undefined ? 'insufficient' : (x.word === 'Working' ? 'working' : x.word === 'Needs improvement' ? 'improve' : x.word === 'Not working' ? 'not_working' : x.word === 'Needs testing' ? 'test' : 'insufficient')]; return '<div class="h2s-row"><b>' + esc(x.label) + '</b><span><span class="h2s-chip" style="color:' + col + ';border-color:' + col + '55;background:' + col + '15">' + esc(x.word) + '</span></span><span class="h2s-r" dir="auto" title="' + esc(x.why) + '">' + esc(x.short || trunc(x.why, 90)) + '</span></div>'; }).join('') + '</div>';
    var chg = st.changes && st.changes.length ? '<ol class="h2s-chg">' + st.changes.map(function (r) { return '<li><span class="h2s-tag">' + (r.kind === 'correction' ? 'Confirmed correction' : 'Proposed experiment') + '</span><b dir="auto">' + esc(r.change) + '</b><div class="h2s-r" dir="auto" style="margin-top:3px">Why: ' + esc(r.why_short || trunc(r.why, 150)) + '</div><div class="h2s-m">' + (r.baseline ? '<span>Baseline <b>' + esc(String(r.baseline.value)) + '</b> ' + esc(r.baseline.metric) + '</span>' : '') + (r.target ? '<span>Target <b>' + esc(String(r.target.value)) + '</b></span>' : '') + '<span>Owner <b>' + esc(r.owner || r.department) + '</b></span><span>Review <b>' + esc(dShort(r.review_by)) + '</b></span></div></li>'; }).join('') + '</ol>' : '<div class="h2s-none">No change is recommended on the evidence available.</div>';
    var pv = st.previous || {}; var prevHtml = (pv.done && pv.done.length) ? '<ul class="h2s-list">' + pv.done.map(function (d) { return '<li dir="auto">' + esc(d.title) + ' — <b>' + esc(d.outcome) + '</b>' + (d.lesson ? '. ' + esc(d.lesson) : '') + '</li>'; }).join('') + '</ul>' : '<div class="h2s-none">No approved change has been completed and measured yet.</div>';
    var act = pv.active && pv.active.length ? '<div class="h2s-r" style="margin-top:4px">In progress: ' + pv.active.map(function (a) { return esc(a.title) + ' (review ' + esc(dShort(a.review_by)) + ')'; }).join('; ') + '</div>' : '';
    return top + '<div class="h2s-why" dir="auto">' + esc(trunc(st.status.reason || '', 150)) + '</div>' +
      '<div><div class="h2s-sec">What is working</div>' + liStrip(st.working, 'ok', 'Nothing can be confirmed as working yet.') + (st.early_signals && st.early_signals.length ? '<div class="h2s-sec" style="margin-top:8px">Early signals (not yet proof)</div>' + liStrip(st.early_signals, 'sig', '') : '') + '</div>' +
      '<div><div class="h2s-sec">What is not working</div>' + liStrip(st.not_working, 'bad', 'Nothing is confirmed as not working.') + '</div>' +
      '<div><div class="h2s-sec">Content strategy</div>' + comps + (st.policy ? '<div class="h2s-r" style="margin-top:4px">' + esc(st.policy) + '</div>' : '') + '</div>' +
      '<div><div class="h2s-sec">What needs to change</div>' + chg + '</div>' +
      '<div><div class="h2s-sec">Results of previous improvements</div>' + prevHtml + act + '</div>' + expPanel(c.business || '') + tagForm(c.business || '', st);
  }
  function detailCard(key) {
    var engine = HBIZ[key], nm = dn(engine), c = H.cards && H.cards[key];
    var head = function (pill, sub) { return '<div class="h2d-h"><h3>' + esc(nm) + '</h3>' + (pill || '') + '</div>' + (sub || ''); };
    if (!c) return '<section class="h2d" data-biz="' + key + '" aria-label="' + esc(nm) + '">' + head('', '<div class="h2d-na">' + (H.err ? 'The analytics report could not be loaded (' + esc(H.err) + '). The business pages below still work.' : 'Loading analytics…') + '</div>') + navBtns(engine) + '</section>';
    if (c.state !== 'ok') return '<section class="h2d" data-biz="' + key + '">' + head('', '<div class="h2d-na">' + esc(c.reason || 'No analytics are available for this business.') + '</div>') + navBtns(engine) + '</section>';
    var s = c.status, pc = PILL[s.code] || PILL.unknown, f = c.freshness, k = c.kpis, sp = c.split, rt = c.retention, co = c.content;
    var pill = '<span class="h2d-pill" style="background:' + pc[0] + '22;border-color:' + pc[0] + ';color:' + pc[0] + '">' + pc[1] + ' ' + esc(s.label) + '</span>';
    var fresh = '<div class="h2d-fresh"><span>Data through <b>' + esc(dShort(f.data_through)) + '</b>' + (f.age_days !== null ? ' (' + f.age_days + ' d ago)' : '') + '</span><span>Last successful sync <b>' + esc(dTime(f.last_ok_sync)) + '</b></span><span class="h2d-sm">Channel counters synced ' + esc(dTime(f.counters_synced_at)) + '</span></div>';
    var why = '<div class="h2d-why">' + esc(s.reason) + (s.momentum ? ' ' + esc(s.momentum.text) + '.' : '') + (s.weekly ? '<div class="h2d-sm">' + esc(s.weekly.text) + '</div>' : '') + '</div>';
    var stale = c.stale_banner ? '<div class="h2d-warn">' + esc(c.stale_banner) + '</div>' : '';
    var orgDelta = k.organic.comparable && k.organic.delta_pct !== null ? '<span class="h2d-d ' + (k.organic.delta_pct >= 0 ? 'up' : 'dn') + '">' + pct(k.organic.delta_pct) + '</span> vs ' + n0(k.organic.prev) + ' before' : '<span class="h2d-sm">previous 28 days: ' + n0(k.organic.prev) + ' — not comparable</span>';
    var t1 = '<div class="h2d-t"><div class="h2d-l">Organic views · last 28 d</div><div class="h2d-v">' + (k.organic.value === null ? 'Not available' : n0(k.organic.value)) + '</div><div class="h2d-s">' + orgDelta + '</div><div class="h2d-sm">' + esc(dShort(c.window.from)) + ' – ' + esc(dShort(c.window.to)) + ' vs ' + esc(dShort(c.window.prev_from)) + ' – ' + esc(dShort(c.window.prev_to)) + '</div></div>';
    var t2 = sp.verifiable ? '<div class="h2d-t"><div class="h2d-l">Paid vs organic</div><div class="h2d-v">' + (sp.paid_share_pct === 0 ? '0% paid' : sp.paid_share_pct + '% paid') + '</div><div class="h2d-bar" aria-hidden="true"><i style="width:' + (100 - (sp.paid_share_pct || 0)) + '%"></i><b style="width:' + (sp.paid_share_pct || 0) + '%"></b></div><div class="h2d-s">' + n0(sp.organic) + ' organic · ' + n0(sp.paid) + ' paid</div></div>'
      : '<div class="h2d-t"><div class="h2d-l">Paid vs organic</div><div class="h2d-v">Not available</div><div class="h2d-sm">' + esc(sp.note) + '</div></div>';
    var t3 = '<div class="h2d-t"><div class="h2d-l">Subscribers</div><div class="h2d-v">' + n0(k.subscribers.total) + '</div><div class="h2d-s"><b>' + sgn(k.subscribers.net_28d) + '</b> net from videos (28 d)' + (k.subscribers.prev_net_28d !== null ? ' vs ' + sgn(k.subscribers.prev_net_28d) + ' before' : '') + '</div><div class="h2d-sm">' + (k.subscribers.per_1000_organic !== null ? k.subscribers.per_1000_organic + ' per 1,000 organic views' + (k.subscribers.prev_per_1000_organic !== null ? ' (was ' + k.subscribers.prev_per_1000_organic + ')' : '') : 'Conversion not available') + '</div></div>';
    var t4 = '<div class="h2d-t"><div class="h2d-l">All views incl. paid · 28 d</div><div class="h2d-v h2d-mute">' + n0(k.total.value) + '</div><div class="h2d-s"><span class="h2d-sm">' + n0(k.watch_hours.value) + ' watch hours' + (k.watch_hours.value !== null ? '' : '') + '</span></div><div class="h2d-sm">Total, not organic.' + (f.since_through ? ' Since ' + esc(dShort(f.since_through.from)) + ': ' + sgn(f.since_through.views) + ' views, ' + sgn(f.since_through.subs) + ' subs (public counters, incl. paid).' : '') + '</div></div>';
    var cont = '<div class="h2d-cols"><div><div class="h2d-sec">Top content · last 28 d</div>' + vlist(co.top, 'top') + (c.policy ? '<div class="h2d-sm">Includes historical Shorts. ' + esc(c.policy.note) + '</div>' : '') + '</div><div><div class="h2d-sec">Lowest recent performers · early signals</div>' + vlist(co.attention, 'attn') +
      '<div class="h2d-sm">' + esc(co.attention_basis) + '. ' + (co.zero_view_uploads ? co.zero_view_uploads + ' recent upload' + (co.zero_view_uploads > 1 ? 's have' : ' has') + ' no views recorded. ' : '') + 'Uploads: ' + co.uploads.last28 + ' in the last 28 d vs ' + co.uploads.prev28 + ' before.</div></div></div>';
    var ret = '<div class="h2d-sec">Retention and engagement</div><div class="h2d-ret"><span>Avg view duration <b>' + dur(rt.avd_sec) + '</b>' + (rt.avd_prev_sec !== null ? ' <i>(was ' + dur(rt.avd_prev_sec) + ')</i>' : '') + '</span><span>Avg % viewed <b>' + (rt.avg_pct !== null ? rt.avg_pct + '%' : '—') + '</b></span><span>Watch ratio at 25% <b>' + (rt.median_at25 !== null ? rt.median_at25 : '—') + '</b> <i>(' + rt.curves + ' videos; ' + rt.early_loss + ' lose half early)</i></span><span>Views from subscribers <b>' + (rt.subscriber_view_share_pct !== null ? rt.subscriber_view_share_pct + '%' : '—') + '</b></span>' + (c.engagement ? '<span>Likes <b>' + c.engagement.likes_per_1000 + '</b> and comments <b>' + c.engagement.comments_per_1000 + '</b> per 1,000 views <i>(lifetime, incl. paid)</i></span>' : '<span class="h2d-na">Likes and comments: not available</span>') + '<span class="h2d-na">Shares: not collected</span></div>';
    var fm = c.formats, au = c.audience, ew = c.engagement_window;
    var fmt2 = function (x) { return x ? n0(x.views) + ' (' + (x.share_pct === null ? '—' : x.share_pct + '%') + ')' : '—'; };
    var mixLine = fm && fm.mix ? ' · Mix ' + n0(fm.mix.views) + ' views from ' + fm.mix.videos + ' videos (by title; counted in Long)' : '';
    var more2 = '<div class="h2d-sec">Format, audience and engagement</div><div class="h2d-ret">' + (fm ? '<span>Long <b>' + fmt2(fm.long) + '</b> · Short <b>' + fmt2(fm.short) + '</b>' + esc(mixLine) + (c.policy ? ' <i>(Shorts are historical — Long only)</i>' : '') + '</span>' : '<span class="h2d-na">Format split not available</span>') +
      (au && au.countries ? '<span>Top countries: <b>' + au.countries.map(function (x) { return esc(x.country) + ' ' + x.share_pct + '%'; }).join(' · ') + '</b> <i>(' + esc(au.countries_note) + ')</i></span>' : '<span class="h2d-na">Countries: not collected yet</span>') +
      (au && au.demographics ? '<span>Largest viewer groups: <b>' + au.demographics.map(function (x) { return esc(x.age) + ' ' + esc(x.gender) + ' ' + x.pct + '%'; }).join(' · ') + '</b> <i>(' + esc(au.demographics_note) + ')</i></span>' : '<span class="h2d-na">Age and gender: not collected yet</span>') +
      (ew ? '<span>Likes <b>' + ew.likes_per_1000 + '</b> · comments <b>' + ew.comments_per_1000 + '</b> · shares <b>' + (ew.shares_per_1000 === null ? '—' : ew.shares_per_1000) + '</b> per 1,000 views <i>(28-day window incl. paid)</i></span>' : '') +
      '<span class="h2d-na">Returning-viewer share: not available from YouTube\'s API (Studio only)</span></div>';
    var money = '<div class="h2d-sec">Revenue and expenses</div><div class="h2d-money">' + c.money.map(function (m) { return '<div><b>' + esc(m.label) + ': Not available</b><div class="h2d-sm">' + esc(m.reason) + '<br><u>Needed:</u> ' + esc(m.needed) + '</div></div>'; }).join('') + '</div>';
    var recs = '<div class="h2d-sec">Top 3 recommended actions</div>' + (c.recommendations.length ? '<ol class="h2d-recs">' + c.recommendations.map(recItem).join('') + '</ol>' : '<div class="h2d-na">No recommendation has enough evidence yet.</div>');
    var lim = '<details class="h2d-lim"><summary>Not measured yet (' + c.limitations.length + ') and the work required</summary><ul>' + c.limitations.map(function (l) { return '<li><b>' + esc(l.label) + '</b> — ' + esc(l.reason) + ' <u>Work:</u> ' + esc(l.work) + '</li>'; }).join('') + '</ul></details>';
    var ix = bizIndex(engine), ff = ix >= 0 ? facts(ix) : null;
    var ops = ff ? '<div class="h2d-ops"><span>Production: next action <b>' + ff.next + '</b></span><span>Stage <b>' + esc(stage(ff.px)) + '</b></span></div>' : '';
    var btns = navBtns(engine);
    var sm = c.summary || { problem: '—', action: '—', owner: '—', observed: '', hypothesis: null, caveats: [] };
    var orgBig = k.organic.value === null ? 'Not available' : n0(k.organic.value);
    var orgSub = k.organic.comparable && k.organic.delta_pct !== null ? '<span class="h2d-d ' + (k.organic.delta_pct >= 0 ? 'up' : 'dn') + '">' + (k.organic.delta_pct >= 0 ? '▲ ' : '▼ ') + Math.abs(k.organic.delta_pct) + '%' + '</span> vs previous 28 days (' + n0(k.organic.prev) + ')' : 'Previous 28 days not comparable (' + n0(k.organic.prev) + ' views)';
    var paidBig = sp.verifiable ? sp.paid_share_pct + '%' : 'Not available';
    var paidSub = sp.verifiable ? '<div class="h2d-bar" aria-hidden="true"><i style="width:' + (100 - (sp.paid_share_pct || 0)) + '%"></i><b style="width:' + (sp.paid_share_pct || 0) + '%"></b></div><span>' + n0(sp.organic) + ' organic · ' + n0(sp.paid) + ' paid</span>' : '<span>Paid and organic cannot be separated for the whole period</span>';
    var subBig = (k.subscribers.net_28d === null ? '—' : sgn(k.subscribers.net_28d)) + ' <small>net, 28 d</small>';
    var subSub = n0(k.subscribers.total) + ' subscribers' + (k.subscribers.per_1000_organic !== null ? ' · ' + k.subscribers.per_1000_organic + ' per 1,000 organic views' : '');
    var stat = function (l, b, sub) { return '<div class="h2d-st"><div class="h2d-l">' + l + '</div><div class="h2d-v">' + b + '</div><div class="h2d-s">' + sub + '</div></div>'; };
    var staleFlag = f.stale ? '<span class="h2d-stale">⚠ Data is ' + f.age_days + ' days old</span>' : '';
    var wo = k.watch_organic || {}; var woBig = wo.value === null || wo.value === undefined ? 'Not available' : n0(wo.value) + ' <small>h</small>';
    var woSub = wo.value === null || wo.value === undefined ? '<span>' + esc(wo.note || '') + '</span>' : (wo.comparable && wo.delta_pct !== null ? '<span class="h2d-d ' + (wo.delta_pct >= 0 ? 'up' : 'dn') + '">' + (wo.delta_pct >= 0 ? '▲ ' : '▼ ') + Math.abs(wo.delta_pct) + '%</span> vs previous 28 days (' + n0(wo.prev) + ' h)' : '<span>Previous 28 days not comparable</span>') + '<span>Organic only; all views incl. paid: ' + n0(k.watch_hours.value) + ' h</span>';
    var im = c.improvements && c.improvements.summary ? c.improvements.summary : null;
    var impLine = !im ? 'not available' : im.active ? esc(IMP_ST[im.active.status] || im.active.status) + ' — ' + esc(im.active.problem) + ' (owner ' + esc(im.active.owner) + ', review ' + esc(dShort(im.active.review_by)) + (im.active.overdue ? ', overdue' : '') + ')' : 'none started' + (im.last_result ? ' · last result: ' + esc(im.last_result.outcome) : '');
    var mon = c.monetization || {}; var monLine = mon.state && mon.state !== 'not_captured' ? esc(mon.eligibility || mon.state) : 'not known — no Studio Earn capture is stored';
    var summary = '<div class="h2d-sum">' + stat('Organic views · last 28 d', orgBig, orgSub) + stat('Advertising share of views', paidBig, paidSub) + stat('Subscriber growth', subBig, subSub) + stat('Organic watch time · 28 d', woBig, woSub) + '</div>' +
      '<div class="h2d-act"><div><span class="h2d-k">Main problem</span><b dir="auto" class="h2d-tt">' + esc(sm.problem) + '</b></div>' +
      '<div><span class="h2d-k">Next action</span><b dir="auto" class="h2d-tt">' + esc(sm.action) + '</b></div>' +
      '<div><span class="h2d-k">Owner</span><b>' + esc(sm.owner) + '</b> <span class="h2d-adv">advisory — nothing changes automatically</span></div>' +
      '<div><span class="h2d-k">Improvement</span><b>' + impLine + '</b></div></div>' +
      '<div class="h2d-obs"><b>Observed:</b> ' + esc(sm.observed) + (sm.hypothesis ? ' <b>' + esc(sm.hypothesis.replace(/: .*/, '')) + ':</b> ' + esc(sm.hypothesis.replace(/^[^:]*: /, '')) : '') + '</div>' +
      (sm.caveats && sm.caveats.length ? '<div class="h2d-cav">' + sm.caveats.map(esc).join(' ') + '</div>' : '') +
      '<div class="h2d-meta"><span>Data through <b>' + esc(dShort(f.data_through)) + '</b></span><span>Last successful sync <b>' + esc(dTime(f.last_ok_sync)) + '</b></span>' + staleFlag + '<span>Monetization: ' + monLine + '</span><span>Revenue and expenses: not available</span></div>';
    var more = '<details class="h2d-more"><summary>Detailed view — trend, content, retention, all recommendations, data notes</summary>' + fresh + why + stale + '<div class="h2d-tiles">' + t1 + t2 + t3 + t4 + '</div>' +
      '<div class="h2d-sec">Weekly views · <i style="color:#34d399">■</i> organic <i style="color:#f59e0b">■</i> paid</div>' + spark(c.trend) + cont + ret + more2 + money + recs + ops + lim + '</details>';
    var sc = c.strategy ? c.strategy.status : null;
    var spill = sc ? (function () { var col = { growing: '#22c55e', declining: '#ef4444', flat: '#eab308', unknown: '#9ca3af', reset: '#9ca3af' }[sc.code] || '#9ca3af'; return '<span class="h2d-pill" style="background:' + col + '22;border-color:' + col + ';color:' + col + '">' + (PILL[sc.code] || PILL.unknown)[1] + ' ' + esc(sc.word.toUpperCase()) + '</span>'; })() : pill;
    var detail = '<details class="h2d-more h2s-det"' + (H.det && H.det[key] ? ' open' : '') + '><summary>Detailed analytics — evidence, diagnosis, data quality and engineering notes</summary>' + summary + more.replace(/^<details class="h2d-more">/, '<details class="h2d-more" open>').replace(/<summary>[^<]*<\/summary>/, '<summary>Trend, content, retention and data notes</summary>') + diagSection(key) + (c.strategy && c.strategy.state === 'ok' ? '<div class="h2d-sec">How the content assessment was made</div><div class="h2d-sm">' + esc(c.strategy.linkage.note || '') + ' Not recorded for any video: ' + c.strategy.unknown.map(esc).join('; ') + '.</div>' : '') + '</details>';
    return '<section class="h2d" data-biz="' + key + '" aria-label="' + esc(nm) + '">' + head(spill, '') + '<div class="h2s">' + scoreBody(c, nm) + '</div>' + detail + '</section>';
  }
  // ── approved experiments: tags on the EXISTING production tasks (pure logic shared with the server: public/contentExperiments.js) ──
  function X() { return window.MMMExp || null; }
  function dTasks() { return (typeof D !== 'undefined' && D && Array.isArray(D.tasks)) ? D.tasks : []; }
  function dPkgs() { return (typeof D !== 'undefined' && D && Array.isArray(D.packages)) ? D.packages : []; }
  function cardOf(key) { return H.cards && H.cards[key]; }
  function trackFor(key, run) { var x = X(), c = cardOf(key); if (!x || !run) return null; try { return x.trackExperiment({ itemId: run.id, expKey: run.exp, tasks: dTasks(), packages: dPkgs(), perf: (c && c.strategy && c.strategy.video_perf) || {}, nowMs: Date.now() }); } catch (e) { return null; } }
  // Tag the next eligible Long tasks of THIS business with the experiment (idempotent; fills remaining slots as new tasks appear). Saves through the normal shared-state path.
  function expApply(key, itemId, itemKey, expKey) {
    var x = X(); if (!x || !expKey) return { tagged: 0, open: 0 };
    var r = x.tagTasks({ tasks: dTasks(), packages: dPkgs(), business: key, itemId: itemId, key: itemKey, expKey: expKey }); var now = Date.now(); dTasks().forEach(function (t) { if (t && t.experiment && t.experiment.id === itemId && !t.experiment.tagged_at) t.experiment.tagged_at = now; });
    if (r.tagged.length) { try { if (typeof saveAppState === 'function') saveAppState(); else if (typeof saveData === 'function') saveData(); } catch (e) { } }
    return { tagged: r.tagged.length, open: r.slots_open };
  }
  function expSync() { try { if (!active() || !H.cards) return; ['silk_road_voices', 'srv_studio'].forEach(function (k) { var c = cardOf(k), run = c && c.view && c.view.running; if (run && run.status === 'in_progress') expApply(k, run.id, run.key, run.exp); }); } catch (e) { } }
  function planLines(key, plan) {
    var x = X(), n = x ? x.eligibleTasks(dTasks(), dPkgs(), key).length : 0;
    return '<ul class="h2f-pl"><li><b>Changes:</b> ' + esc(plan.changes) + '</li><li><b>Affects:</b> the next ' + plan.releases + ' Long releases (' + plan.per_arm + ' per arm), ' + n + ' already assigned</li><li><b>Executed by:</b> ' + esc(plan.executor) + '</li><li><b>Unchanged:</b> ' + esc(plan.unchanged.join(', ')) + '</li>' + (plan.review_by ? '<li><b>Result review:</b> ' + esc(dShort(plan.review_by)) + '</li>' : '') + '</ul>';
  }
  function runningBox(key, run) {
    var x = X(), tr = trackFor(key, run); if (!tr) return '<div class="h2f-d none">' + esc(run.label) + ' is running.</div>';
    var line = x.statusLine(tr, run.review_by ? dShort(run.review_by) : null);
    return '<div class="h2f-d none"><div class="h2f-run" dir="auto">' + esc(run.label) + ' — ' + esc(line) + '</div>' + (tr.recommendation.verdict !== 'pending' ? '<div class="h2f-rec">' + esc(tr.recommendation.text) + '</div>' : '') + '</div>';
  }
  // ── Business Overview (CEO order 2026-12-07): three cards, nothing else. Reads the existing growth_report home card (already collected, verified data); writes nothing, decides nothing. ──
  var MONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function ovDate(iso, year) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(iso || '')); return m ? MONS[+m[2] - 1] + ' ' + (+m[3]) + (year ? ', ' + m[1] : '') : null; }
  var OV_HEALTH = { growing: ['Growing', 'up', '#72D5A0'], stable: ['Stable', 'flat', '#D7B66A'], declining: ['Declining', 'down', '#F18B8B'], early: ['Monitoring', 'flat', '#8CB9F5'] };
  var OV_ICON = {
    silk_road_voices: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 36 L19 18 L26 27 L31 21 L42 36 Z" fill="#D7B66A"/><circle cx="33" cy="13" r="5" fill="#F2C97A"/></svg>',
    srv_studio: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 28v-4a14 14 0 0 1 28 0v4" fill="none" stroke="#D7B66A" stroke-width="3.5" stroke-linecap="round"/><rect x="7" y="27" width="8" height="12" rx="3" fill="#D7B66A"/><rect x="33" y="27" width="8" height="12" rx="3" fill="#D7B66A"/><path d="M20 30v6M24 26v14M28 30v6" stroke="#D7B66A" stroke-width="2.4" stroke-linecap="round"/></svg>',
    invest: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="8" y="28" width="7" height="12" rx="1.5" fill="#D7B66A"/><rect x="20" y="21" width="7" height="19" rx="1.5" fill="#D7B66A"/><rect x="32" y="13" width="7" height="27" rx="1.5" fill="#D7B66A"/><path d="M8 20l12-8 8 5 12-10" fill="none" stroke="#F2C97A" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' };
  var YT_BADGE = '<svg viewBox="0 0 28 20" aria-hidden="true"><rect width="28" height="20" rx="5" fill="#E5322D"/><path d="M11 5.5l8 4.5-8 4.5z" fill="#fff"/></svg>';
  var BAR_BADGE = '<svg viewBox="0 0 24 20" aria-hidden="true"><rect x="2" y="10" width="4" height="8" fill="#D7B66A"/><rect x="9" y="5" width="4" height="13" fill="#D7B66A"/><rect x="16" y="1" width="4" height="17" fill="#D7B66A"/></svg>';
  function ovNum(x) { return typeof x === 'number' && isFinite(x) ? Math.round(x).toLocaleString('en-US') : '—'; }
  function ovPct(x) { return (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(Math.round(x * 10) / 10).toFixed(1) + '%'; }
  // Reads ONLY fields the existing report already carries. Nothing is estimated: without a comparable earlier period the card says so.
  function ovFacts(key) {
    var c = H.cards && H.cards[key];
    if (!c) return { loading: !H.err, err: H.err };
    if (c.state !== 'ok' || !c.kpis) return { unavailable: true, reason: c.reason || 'No analytics are stored for this business yet.' };
    var k = c.kpis, org = k.organic || {}, sub = k.subscribers || {}, fr = c.freshness || {}, w = c.window || {}, code = c.view && c.view.state === 'ok' && c.view.status ? c.view.status.code : 'early';
    var callable = code === 'growing' || code === 'stable' || code === 'declining';   // a percentage is shown only where the report itself can call a trend (enough organic volume, comparable earlier period)
    var comp = callable && !!org.comparable && typeof org.delta_pct === 'number';
    var net = typeof sub.net_28d === 'number' ? sub.net_28d : null, prev = typeof sub.prev_net_28d === 'number' ? sub.prev_net_28d : null;
    var subDiff = comp && net !== null && prev !== null ? net - prev : null;
    return { why: c.status && c.status.code === 'reset' ? 'earlier period not comparable (catalog was reset)' : 'too little data to call a trend', code: OV_HEALTH[code] ? code : 'early', views: typeof org.value === 'number' ? org.value : null, delta: comp ? org.delta_pct : null, net: net, subDiff: subDiff, from: w.from || null, to: w.to || null, through: fr.data_through || null, age: typeof fr.age_days === 'number' ? fr.age_days : null, stale: !!fr.stale };
  }
  function ovBizCard(key) {
    var engine = HBIZ[key], nm = dn(engine), desc = key === 'silk_road_voices' ? 'Persian Deep House' : 'Emotional Deep House', f = ovFacts(key);
    var head = '<div class="ov-top"><span class="ov-cat">' + YT_BADGE + '<span>YOUTUBE</span></span><span class="ov-pill ov-on"><i></i>Active</span></div>' +
      '<div class="ov-id"><div class="ov-ic">' + OV_ICON[key] + '</div><div><h3>' + esc(nm) + '</h3><div class="ov-desc">' + esc(desc) + '</div></div></div><div class="ov-rule"></div>';
    var link = ' data-h2="biz:' + esc(engine) + '" role="link" tabindex="0" aria-label="Open ' + esc(nm) + '"';
    if (f.loading || f.err || f.unavailable) {
      var msg = f.loading ? 'Loading…' : f.err ? 'The figures could not be loaded (' + esc(f.err) + ').' : esc(f.reason);
      return '<section class="ov-card"' + link + ' data-biz="' + key + '">' + head + '<div class="ov-lab">BUSINESS HEALTH</div><span class="ov-pill ov-grey">Not available</span><div class="ov-note">' + msg + '</div><div class="ov-rule"></div><div class="ov-foot">Data through: —</div></section>';
    }
    var hl = OV_HEALTH[f.code], arrow = { up: '▲', down: '▼', flat: '–' }[hl[1]];
    var health = '<span class="ov-pill ov-h" style="color:' + hl[2] + ';border-color:' + hl[2] + ';background:' + hl[2] + '1f">' + arrow + ' ' + esc(hl[0]) + '</span>';
    var period = f.from && f.to ? ovDate(f.from) + ' – ' + ovDate(f.to) : 'last 28 days';
    var vChange = f.delta !== null ? '<div class="ov-chg" style="color:' + (f.delta < 0 ? '#F18B8B' : f.delta > 0 ? '#72D5A0' : '#929BAA') + '">' + (f.delta < 0 ? '▼ ' : f.delta > 0 ? '▲ ' : '– ') + ovPct(f.delta) + ' <span>vs previous 28 days</span></div>' : '<div class="ov-chg ov-mute">– Trend uncertain <span>' + esc(f.why) + '</span></div>';
    var sChange = f.subDiff !== null ? '<div class="ov-chg" style="color:' + (f.subDiff > 0 ? '#72D5A0' : f.subDiff < 0 ? '#F18B8B' : '#929BAA') + '">' + (f.subDiff > 0 ? '▲ ' + f.subDiff + ' more' : f.subDiff < 0 ? '▼ ' + Math.abs(f.subDiff) + ' fewer' : '– same') + ' <span>than previous 28 days</span></div>' : '<div class="ov-chg ov-mute">– <span>' + esc(f.why) + '</span></div>';
    var through = f.through ? 'Data through: ' + esc(ovDate(f.through, true)) + (f.stale && f.age !== null ? ' <b>· ' + f.age + ' days old</b>' : '') : 'Data through: not recorded';
    return '<section class="ov-card"' + link + ' data-biz="' + key + '">' + head +
      '<div class="ov-lab">BUSINESS HEALTH</div>' + health +
      '<div class="ov-met"><div><div class="ov-lab2">Organic views (28 days)</div><div class="ov-big">' + ovNum(f.views) + '</div>' + vChange + '<div class="ov-per">' + esc(period) + '</div></div>' +
      '<div><div class="ov-lab2">Net subscribers</div><div class="ov-big">' + (f.net === null ? '—' : (f.net > 0 ? '+' : f.net < 0 ? '−' : '') + Math.abs(f.net)) + '</div>' + sChange + '</div></div>' +
      '<div class="ov-rule"></div><div class="ov-foot' + (f.stale ? ' ov-stale' : '') + '">' + through + '</div></section>';
  }
  function ovInvestCard() {
    return '<section class="ov-card" data-h2="invest" role="link" tabindex="0" aria-label="Open Investment" data-biz="investment">' +
      '<div class="ov-top"><span class="ov-cat">' + BAR_BADGE + '<span>INVESTMENT</span></span><span class="ov-pill ov-on"><i></i>Active</span></div>' +
      '<div class="ov-id"><div class="ov-ic">' + OV_ICON.invest + '</div><div><h3>Investment</h3><div class="ov-desc">Long-term portfolio</div></div></div><div class="ov-rule"></div>' +
      '<div class="ov-lab">BUSINESS HEALTH</div><span class="ov-pill ov-grey">– Not Connected</span>' +
      '<div class="ov-met"><div><div class="ov-lab2">Portfolio Value</div><div class="ov-big">—</div><div class="ov-chg ov-mute">Awaiting connection</div></div><div><div class="ov-lab2">Performance</div><div class="ov-big">—</div><div class="ov-chg ov-mute">No verified data</div></div></div>' +
      '<div class="ov-rule"></div><div class="ov-foot">Data source not connected</div></section>';
  }
  // What YouTube data is collected, pending verification, or unavailable for this business — stated plainly; nothing is estimated.
  function capPanel(m) {
    if (!m || !m.items) return '';
    var LAB = { collected: 'Collected', pending: 'Pending verification', unavailable: 'Unavailable' }, COL = { collected: '#22c55e', pending: '#eab308', unavailable: '#9ca3af' };
    var rows = m.items.map(function (i) { return '<tr><td>' + esc(i.label) + '</td><td style="color:' + COL[i.state] + ';white-space:nowrap">' + esc(LAB[i.state]) + '</td><td>' + esc([i.source, i.note].filter(Boolean).join(' — ')) + '</td></tr>'; }).join('');
    return '<details class="h2d-more h2cap"><summary>Data coverage — ' + m.counts.collected + ' collected, ' + m.counts.pending + ' pending verification, ' + m.counts.unavailable + ' unavailable</summary><table class="h2d-tb" style="width:100%;font-size:12px;border-collapse:collapse"><tbody>' + rows + '</tbody></table></details>';
  }
  function keyOfEngine(engine) { return Object.keys(HBIZ).filter(function (k) { return HBIZ[k] === engine; })[0] || null; }
  // The full growth intelligence (scorecard detail, diagnosis, improvement tracking, data notes) lives in the business's Analytics tab, not on the homepage.
  function analyticsPanel(engine) {
    var key = keyOfEngine(engine); if (!key) return '';
    var c = H.cards && H.cards[key];
    var inner = c ? detailCard(key).replace(/<details class="h2d-more h2s-det"( open)?/, '<details class="h2d-more h2s-det" open') : '<div class="h2d-na">' + (H.err ? 'The growth report could not be loaded (' + esc(H.err) + ').' : 'Loading the growth analytics…') + '</div>';
    var cap = c && c.capability ? capPanel(c.capability) : '';
    return '<div class="h2an" id="h2AnPanel" data-biz="' + key + '"><div class="h2-lab">Growth intelligence — detail</div>' + inner + cap + '</div>';
  }
  function homePage() {
    expSync();   // keeps a running test's task tags current (idempotent); unchanged
    var legend = [['#72D5A0', 'Growing', 'Performance increasing'], ['#D7B66A', 'Stable', 'Performance steady'], ['#F18B8B', 'Declining', 'Performance decreasing'], ['#8CB9F5', 'Monitoring', 'Trend not yet clear'], ['#929BAA', 'Not Connected', 'Data not available']].map(function (l) { return '<div><i style="background:' + l[0] + '"></i><b>' + l[1] + '</b><span>' + l[2] + '</span></div>'; }).join('');
    return '<div class="ov-wrap"><h1 class="ov-title">Business <em>Overview</em></h1><div class="ov-sub">3 active businesses</div><div class="ov-grid">' + ovBizCard('silk_road_voices') + ovBizCard('srv_studio') + ovInvestCard() + '</div><div class="ov-legend">' + legend + '</div></div>';
  }
  function overviewPage(engine) {
    var i = bizIndex(engine), f = facts(i), n = engine;
    var lnk = function (title, line, dest) { return '<div class="h2-card lnk" data-h2="' + esc(dest) + '" role="link" tabindex="0"><h3>' + esc(title) + '</h3><div class="h2-sm">' + line + '</div><div class="h2-go">Open ' + esc(title) + ' →</div></div>'; };
    return '<div class="h2-wrap"><div class="h2-grid c2"><div class="h2-card"><h3><span class="h2-dot" style="background:' + f.h[0] + '"></span>' + esc(dn(n)) + ' — status</h3>' +
      row('Last package', f.last) + row('Stage', esc(stage(f.px))) + row('Next action', f.next) + row('YouTube', esc(f.h[1])) + row('Views (' + f.win + ')', f.views) + row('Subscribers gained (from videos, same window)', f.subs) + '</div>' +
      '<div class="h2-grid" style="grid-template-columns:minmax(0,1fr)">' +
      lnk('Production', f.t.length ? f.t.length + ' open task' + (f.t.length > 1 ? 's' : '') + ' · next: ' + f.next : 'No open tasks', 'ws:' + n + ':production') +
      lnk('Packages', 'Package history for ' + esc(dn(n)) + ' only', 'ws:' + n + ':packages') +
      lnk('Analytics', esc(dn(n)) + ' channel only · ' + f.views + ' views', 'ws:' + n + ':analytics') +
      lnk('Avatars', 'Add, upload, replace or remove ' + esc(dn(n)) + ' avatar photos', 'ws:' + n + ':avatars') + '</div></div></div>';
  }

  /* ------------------------------------------------------------ Investment business page (Finance V2 3B) */
  var INV_TABS = [['overview', 'Overview'], ['holdings', 'Holdings & balances'], ['performance', 'Performance'], ['connection', 'Connection']];
  function invHeader(tab) {
    return '<div class="h2-ws" id="h2Ws"><div class="h2-crumb"><a data-h2="home" role="link" tabindex="0">← Home</a> › Investment › ' + esc((INV_TABS.filter(function (t) { return t[0] === tab; })[0] || ['', ''])[1]) + '</div>' +
      '<div class="h2-title" style="margin-bottom:6px">Investment</div>' +
      '<div class="h2-tabs" role="tablist">' + INV_TABS.map(function (t) { return '<button type="button" role="tab" data-h2="inv:' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '"' + (t[0] === tab ? ' aria-selected="true"' : '') + '>' + t[1] + '</button>'; }).join('') + '</div></div>';
  }
  function invNote(t) { return '<div class="h2-sm" style="margin-top:8px;line-height:1.5">' + t + '</div>'; }
  function invFigure(key, fmt) { return verifiedFigure(key, fmt); }
  function invPage(tab) {
    var c = finCtx(), V = FV(); var F = function () { return computeFinanceState(); };
    var srcs = c && V ? V.sources(c, null, Date.now()) : [];
    var rh = srcs.filter(function (r) { return r.id === 'robinhood'; })[0];
    var preserved = c && V ? V.preservedHtml(c) : '';
    var iso = '<div class="h2-card"><h3>Isolation</h3><div class="h2-sm" style="line-height:1.5">Investment is a separate business. No music-business task, package, channel or analytics figure appears here, and investment performance is never counted as business revenue or household income. Household figures typed from Rocket Money (Finance) are never used or added here, and nothing here is added to them.</div></div>';
    if (tab === 'holdings') {
      return '<div class="h2-wrap"><div class="h2-card" id="h2InvHold"><h3>Holdings and balances</h3>' + row('Total value', invFigure('investmentValue', function () { return money(F().portfolioTotal); })) +
        invNote('Holdings and balances appear only from a connected read-only source with a known sync date. Nothing typed in, reconstructed or defaulted is shown. Nothing is connected today.') + preserved + '</div></div>';
    }
    if (tab === 'performance') {
      return '<div class="h2-wrap"><div class="h2-card" id="h2InvPerf"><h3>Performance</h3>' + row('Market gain / loss (not income)', nv('investmentGain').split('<div')[0]) +
        invNote('Market gain or loss is investment performance. It is <b>not</b> earned income, not household income and not business revenue, and it is never added to machine income. Performance appears only from verified source data with a stated reporting period.') + '</div>' + iso + '</div>';
    }
    if (tab === 'connection') {
      return '<div class="h2-wrap"><div class="h2-card" id="h2InvConn"><h3>Connection — CEO-controlled, read-only</h3>' +
        '<div class="h2-sm" style="margin-bottom:8px"><b>Status: ' + esc(rh && rh.state !== 'unavailable' ? rh.state : 'Not connected') + '.</b> No account has been connected and no vendor account has been created.</div>' +
        '<div class="h2-sm" style="line-height:1.6"><b>Planned route:</b> SnapTrade Personal, Robinhood by OAuth. SnapTrade lists Robinhood as read-only: it cannot place trades. The connection is requested as <b>read</b> only; trading is never requested.<br>' +
        '<b>Steps (each needs your explicit go-ahead):</b> 1) authorize creating the SnapTrade account and confirm the written cost terms; 2) engineering prepares the read-only link page; 3) <b>you</b> open the link and approve on Robinhood\'s own screen; 4) engineering verifies holdings, balances and the sync date, then you decide whether to keep it.<br>' +
        '<b>Stop rules:</b> abort if any screen asks for a Robinhood password, a trading permission, or a payment method.<br>' +
        '<b>Requirements before any connection (none is done):</b> (1) you authorize creating the SnapTrade account and obtain written Personal-plan terms; (2) the existing encrypted credential vault seals SnapTrade\'s per-user secret — no new secret store; (3) the link is requested as read-only (connection type read) with no trade permission; (4) you open the link and approve on Robinhood\'s own screen; (5) you compare the first holdings, balances and sync date with the Robinhood app before any figure is shown. Until then every Investment figure says "No verified data".<br>' +
        '<b>Freshness:</b> SnapTrade documents holdings once per day on daily plans and transactions once per day, so this is a daily snapshot, not live. <b>Cost:</b> Personal is listed as free for your own accounts, but SnapTrade also says personal access is free "for a limited time" with no end date, so written confirmation of the terms is required before connecting.</div></div>' + iso + '</div>';
    }
    return '<div class="h2-wrap"><div class="h2-grid c2"><div class="h2-card" id="h2InvOv"><h3>Investment — status</h3>' +
      row('Value', invFigure('investmentValue', function () { return money(F().portfolioTotal); })) + row('Market gain / loss (not income)', nv('investmentGain').split('<div')[0]) + row('Data source', esc(rh ? (rh.state === 'unavailable' ? 'Not connected' : rh.state) : 'Not connected'), 'inv:connection') +
      invNote('No value is shown until a read-only source is connected and verified.') + preserved + '</div>' + iso + '</div></div>';
  }
  function openInvest(tab) {
    tab = INV_TABS.some(function (t) { return t[0] === tab; }) ? tab : 'overview';
    S.biz = null; S.cur = 'invest'; S.invTab = tab;
    try { window.pkgFilterEngine = ''; window._analyticsScope = ''; } catch (e) { /* ignore */ }
    if (typeof currentTab !== 'undefined') currentTab = 'investment';
    style(); paintSide(); paintMain(invHeader(tab) + invPage(tab));
  }

  /* ------------------------------------------------------------ router hook */
  var KNOWN = ['home', 'investment', 'finance', 'tasks', 'engines', 'marketing', 'human_resources', 'legal_compliance', 'system', 'analytics', 'content', 'packages', 'integrations', 'factory', 'continuity', 'settings'];
  window.renderTab = function (tab) {
    if (active() && KNOWN.indexOf(tab) < 0) tab = 'home';
    if (!active()) { var r0 = _renderTab.apply(this, arguments); if (!authorized()) scrub(); return r0; }
    if (tab === 'investment') return openInvest(S.invTab || 'overview');
    if (tab === 'home') {
      if (typeof currentTab !== 'undefined') currentTab = 'home';
      S.biz = null; S.cur = 'home'; style(); paintSide(); paintMain(homePage()); load(function () { if (S.cur === 'home' && active()) paintMain(homePage()); });
      return;
    }
    // the shared Tasks/Packages screens carry both businesses: only ever open them inside a business workspace
    if ((tab === 'tasks' || tab === 'packages') && !S.biz) { return openWs(S.lastBiz || BIZ[0][0], tab === 'tasks' ? 'production' : 'packages'); }
    if (tab === 'engines') { tab = 'analytics'; S.biz = null; }   // the Operations overview repeated Home; its Analytics/Packages tabs now live in Analytics and the business workspaces
    if (tab !== 'tasks' && tab !== 'packages' && tab !== 'analytics') S.biz = null;
    window._analyticsScope = (S.biz && tab === 'analytics') ? S.biz : '';
    var r = _renderTab.apply(this, [tab].concat([].slice.call(arguments, 1)));
    if (S.biz && (tab === 'tasks' || tab === 'packages' || tab === 'analytics')) {
      var c = $('mainContent');
      if (c && tab === 'analytics') { c.insertAdjacentHTML('afterbegin', analyticsPanel(S.biz)); if (!(H.cards && H.cards[keyOfEngine(S.biz)])) loadHome(function () { var pn = $('h2AnPanel'); if (pn && S.biz && active()) pn.outerHTML = analyticsPanel(S.biz); }); }
      if (c) { c.insertAdjacentHTML('afterbegin', wsHeader(S.biz, tab === 'tasks' ? 'production' : tab)); S.wsTab = tab === 'tasks' ? 'production' : tab; }
      if (tab === 'tasks') scopeTasks(S.biz); else if (tab === 'packages') scopePackages();
    }
    var cur = curFor(tab); S.cur = cur; style(); paintSide();
    return r;
  };
  /* Sub-tab changes made by the screens' own buttons (and the business-scoping above) must keep the sidebar highlight truthful */
  var _setSys = window.setSystemSub;
  if (typeof _setSys === 'function') window.setSystemSub = function (sub) { var r = _setSys.apply(this, arguments); if (active()) { S.biz = null; S.cur = sysOwner(sub); paintSide(); } return r; };
  var _loadPk = window.loadAndShowPackages;
  if (typeof _loadPk === 'function') window.loadAndShowPackages = function () { var r = _loadPk.apply(this, arguments); Promise.resolve(r).then(function () { if (active() && S.biz) scopePackages(); }); return r; };
  /* Admin: Finance, and the Technology sections, show their own content only — the department-dashboard header (placeholder mission / manager / SOP rows) and the sub-tab chip row that repeated the sidebar are not shown */
  var _fin = window.renderFinanceWithDept;
  if (typeof _fin === 'function' && typeof window.renderFinance === 'function') window.renderFinanceWithDept = function () { return active() ? window.renderFinance() : _fin.apply(this, arguments); };
  var _sys = window.renderSystemShell;
  if (typeof _sys === 'function') window.renderSystemShell = function () {
    if (!active()) return _sys.apply(this, arguments);
    var cur = typeof currentSystemSub !== 'undefined' ? currentSystemSub : 'engineering', body = '';
    try {
      if (cur === 'settings' && typeof renderSettings === 'function') body = renderSettings();
      else if (cur === 'integrations' && typeof renderIntegrations === 'function') body = renderIntegrations();
      else if (cur === 'factory' && typeof renderFactory === 'function') body = renderFactory();
      else if (cur === 'continuity' && typeof renderContinuity === 'function') body = renderContinuity();
      else if (cur === 'engineering' && typeof renderEngineeringBrain === 'function') body = renderEngineeringBrain();
      else if (cur === 'brain_validation' && typeof renderBrainValidation === 'function') body = renderBrainValidation();
    } catch (e) { body = '<div style="color:#ef4444;padding:12px">Render error in ' + esc(cur) + ': ' + esc(e.message) + '</div>'; }
    return body || _sys.apply(this, arguments);
  };
  /* The app's own saveAppState() ends in syncState(), which writes the LEGACY Home straight into #mainContent (it bypasses the router).
     For the Admin that would bring the old dashboard back after the first save, so it repaints the new Home instead. Other roles: untouched. */
  var _syncState = window.syncState;
  if (typeof _syncState === 'function') {
    window.syncState = function () {
      if (active() && typeof currentTab !== 'undefined' && currentTab === 'home' && $('mainContent')) { paintMain(homePage()); return; }
      return _syncState.apply(this, arguments);
    };
  }
  function activate(ev, t) {
    if (!t || !active()) return;
    var id = t.getAttribute('data-h2'); if (!id) return;
    if (ev) ev.preventDefault();
    go(id);
  }
  document.addEventListener('click', function (ev) { var xs = ev.target && ev.target.closest && ev.target.closest('[data-exp-stop]'); if (xs) { ev.preventDefault(); expStop(xs); return; } var xc = ev.target && ev.target.closest && ev.target.closest('[data-exp-complete]'); if (xc) { ev.preventDefault(); expComplete(xc); return; } var tsv = ev.target && ev.target.closest && ev.target.closest('[data-tag-save]'); if (tsv) { ev.preventDefault(); saveTags(tsv); return; } var ia = ev.target && ev.target.closest && ev.target.closest('[data-imp-act]'); if (ia) { ev.preventDefault(); impAction(ia); return; } activate(ev, ev.target && ev.target.closest && ev.target.closest('[data-h2]')); });
  document.addEventListener('keydown', function (ev) { if (ev.key !== 'Enter' && ev.key !== ' ') return; var t = ev.target && ev.target.closest && ev.target.closest('[data-h2][role="link"]'); if (t && t.tagName !== 'BUTTON') activate(ev, t); });
  var app = $('appScreen');
  if (app && window.MutationObserver) new MutationObserver(function () { if (!app.classList.contains('show') || !authorized()) { if ($('h2Side') || app.classList.contains('h2-on')) scrub(); } }).observe(app, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('toggle', function (e) { var t = e.target; if (t && t.classList && t.classList.contains('h2s-det')) { var sec = t.closest ? t.closest('section.h2d') : null; if (sec && sec.dataset.biz) { H.det = H.det || {}; H.det[sec.dataset.biz] = t.open; } } }, true);   // keep the Detailed analytics area open across repaints (an action inside it must not collapse it)
  window.Home2 = { active: active, go: go, panel: analyticsPanel, sync: expSync };
  style();
  if (active() && $('appScreen') && $('appScreen').classList.contains('show')) window.renderTab('home');
})();
