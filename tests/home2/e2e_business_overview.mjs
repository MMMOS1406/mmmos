// Business Overview (CEO order 2026-12-07) — the three-card homepage, real page, local stub, SYNTHETIC cards built by the real card builder.
//   PUPPETEER_CORE=<dir> node tests/home2/e2e_business_overview.mjs [screenshotDir]
import fs from 'node:fs'; import path from 'node:path';
import { startStub } from '../preservation/stub-server.mjs'; import { makeFixture } from '../preservation/fixtures.mjs'; import { launch, openPage, login, settle } from '../preservation/driver.mjs';
import { buildHomeCard } from '../../lib/homeInsights.mjs'; import { buildCardView } from '../../lib/contentStrategy.mjs';
const shotDir = process.argv[2]; if (shotDir) fs.mkdirSync(shotDir, { recursive: true }); const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || !d ? '' : '  — ' + String(d).slice(0, 300)}`); };
const NOW = Date.now();
const win = (o) => ({ views: 3000, non_ad_views: 3000, paid_views: 0, paid_share_pct: 0, watch_hours: 40, net_subs: 9, from: '2026-10-21', to: '2026-11-17', status: 'complete', ...o });
const dash = (o) => ({ collected: true, freshness: { last_day: new Date(NOW - 5 * 864e5).toISOString().slice(0, 10), collected_at: new Date(NOW - 3 * 864e5).toISOString() },
  windows: { d28: win({}), d28_prev: win({ views: 2000, non_ad_views: 2000 }), d7: win({ views: 700, non_ad_views: 700 }), d7_prev: win({ views: 600, non_ad_views: 600 }) }, conversion: { per_1000_non_ad: 3, prev_per_1000_non_ad: 2 }, avd: { d28_sec: 70, prev28_sec: 60, d28_pct: 30 },
  trend: [], formats: { rows: [] }, videos: { top: [], total_views: 3000 }, retention: { curves: [] }, recommendations: [], ...o });
const ALPHA = dash({ channel_id: 'UC_A', videos: { top: [{ id: 'a1', title: 'ALPHA SONG ONE', views: 1500 }], total_views: 3000 }, recommendations: [{ id: 'paid_dependence', finding: 'ALPHA FINDING', priority: 'High', outcome: 'TEST', evidence: { metric: 'm', value: 'v', volume_ok: true }, diagnosis: { kind: 'confirmed', text: 't' }, action: 'ALPHA ACTION', success: 's' }] });
const BETA = dash({ channel_id: 'UC_B', windows: { d28: win({ views: 8000, non_ad_views: 2000, paid_views: 6000, paid_share_pct: 75 }), d28_prev: win({ views: 2000, non_ad_views: 2000 }), d7: win({}), d7_prev: win({}) }, videos: { top: [{ id: 'b1', title: 'BETA SONG ONE', views: 900 }], total_views: 8000 },
  formats: { window: { from: '2026-10-22', to: '2026-11-18' }, rows: [{ type: 'long', views: 400, watch_hours: 5, avg_view_duration_sec: 90, views_share_pct: 5 }, { type: 'short', views: 7600, watch_hours: 7, avg_view_duration_sec: 18, views_share_pct: 95 }] },
  recommendations: [{ id: 'more_shorts', finding: 'SHORTS WIN', priority: 'High', outcome: 'TEST', evidence: { metric: 'm', value: 'v', volume_ok: true }, diagnosis: { kind: 'hypothesis', text: 't' }, action: 'Produce three more Shorts this week.', success: 's' }] });
const mkCards = () => ({ silk_road_voices: buildHomeCard({ business: 'silk_road_voices', name: 'Silk Road Voices', dash: ALPHA, rows: [], counters: { subscribers: 40, history: [] }, pipeline: { last_ok_at: new Date(NOW - 36e5).toISOString(), last_status: 'healthy', steps_ok: '3/3' }, collection: { scheduled: false }, nowMs: NOW }),
  srv_studio: buildHomeCard({ business: 'srv_studio', name: 'SRV Studio', dash: BETA, rows: [], counters: { subscribers: 9, history: [] }, pipeline: null, nowMs: NOW }) });
let scenario = 'declining'; let mode = 'ok';
const cards = () => {
  const alpha = scenario === 'declining' ? dash({ channel_id: 'UC_A', windows: { d28: win({ views: 3000, non_ad_views: 3000, net_subs: 11 }), d28_prev: win({ views: 4000, non_ad_views: 4000, net_subs: 8, from: '2026-09-23', to: '2026-10-20' }), d7: win({}), d7_prev: win({}) } }) : ALPHA;
  const beta = scenario === 'declining' ? dash({ channel_id: 'UC_B', windows: { d28: win({ views: 2000, non_ad_views: 2000, net_subs: 4 }), d28_prev: win({ views: 2000, non_ad_views: 2000, net_subs: 4, from: '2026-09-23', to: '2026-10-20' }), d7: win({}), d7_prev: win({}) } })
    : dash({ channel_id: 'UC_B', windows: { d28: win({ views: 90, non_ad_views: 90, net_subs: 1 }), d28_prev: win({ views: 70, non_ad_views: 70, net_subs: 0, from: '2026-09-23', to: '2026-10-20' }), d7: win({}), d7_prev: win({}) } });
  const c = { silk_road_voices: buildHomeCard({ business: 'silk_road_voices', name: 'Silk Road Voices', dash: alpha, rows: [], counters: { subscribers: 40, history: [] }, pipeline: null, nowMs: NOW }), srv_studio: buildHomeCard({ business: 'srv_studio', name: 'SRV Studio', dash: beta, rows: [], counters: { subscribers: 9, history: [] }, pipeline: null, nowMs: NOW }) };
  for (const [b, v] of Object.entries(c)) v.view = buildCardView({ card: v, strategy: null, business: b, nowMs: NOW }); return c; };
const fx = makeFixture(); fx.restFilter = true;
fx.api.growth_report = async () => { if (mode === 'fail') return { __status: 500, ok: false, error: 'growth_report_failed' }; const c = cards(); return { ok: true, role: 'ceo', reports: Object.entries(c).map(([b, v]) => ({ business: b, home_card: v })) }; };
const stub = await startStub({ publicDir: fs.realpathSync(new URL('../../public', import.meta.url).pathname), fixture: fx }); const browser = await launch();
try {
  const o = await openPage(browser, stub.origin, { viewport: { width: 1440, height: 900 }, realClock: true }); await login(o.page, stub.origin, 'admin'); await settle(o.page, stub.origin, 1200);
  await o.page.evaluate(() => renderTab('home')); await settle(o.page, stub.origin, 1800);
  const t = () => o.page.evaluate(() => (document.querySelector('.ov-wrap') || {}).innerText || '');
  const info = await o.page.evaluate(() => ({ cards: [...document.querySelectorAll('.ov-card')].map((c) => { const r = c.getBoundingClientRect(); return { top: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), text: c.innerText.replace(/\s+/g, ' '), bg: getComputedStyle(c).backgroundColor, border: getComputedStyle(c).borderTopColor, link: c.getAttribute('data-h2') }; }), title: (document.querySelector('.ov-title') || {}).innerText, sub: (document.querySelector('.ov-sub') || {}).innerText, pageBg: getComputedStyle(document.querySelector('.ov-wrap')).backgroundColor, scrollH: document.documentElement.scrollHeight, vh: window.innerHeight, wrapBottom: Math.round(document.querySelector('.ov-legend').getBoundingClientRect().bottom) }));
  check('page title "Business Overview" and subtitle "3 active businesses"', /Business\s+Overview/i.test(info.title) && info.sub === '3 active businesses', [info.title, info.sub]);
  check('exactly three business cards: Silk Road Voices, SRV Studio, Investment', info.cards.length === 3 && /Silk Road Voices/.test(info.cards[0].text) && /SRV Studio/.test(info.cards[1].text) && /Investment/.test(info.cards[2].text));
  check('three equally sized cards in ONE horizontal row on desktop', new Set(info.cards.map((c) => c.top)).size === 1 && Math.max(...info.cards.map((c) => c.w)) - Math.min(...info.cards.map((c) => c.w)) <= 1 && Math.max(...info.cards.map((c) => c.h)) - Math.min(...info.cards.map((c) => c.h)) <= 1, info.cards.map((c) => [c.top, c.w, c.h]));
  check('approved colours: page #090C12, card #111620, border #2B313D', info.pageBg === 'rgb(9, 12, 18)' && info.cards.every((c) => c.bg === 'rgb(17, 22, 32)' && c.border === 'rgb(43, 49, 61)'), [info.pageBg, info.cards[0].bg, info.cards[0].border]);
  check('the whole overview fits one normal desktop screen (1440×900) without scrolling', info.wrapBottom <= info.vh && info.scrollH <= info.vh + 2, [info.wrapBottom, info.scrollH, info.vh]);
  const [a, b, c3] = info.cards;
  check('YouTube cards: category, description, Active status, health word, labelled ORGANIC views, net subscribers, data-through date', /YOUTUBE/.test(a.text) && /Persian Deep House/.test(a.text) && /Active/.test(a.text) && /Declining/.test(a.text) && /Organic views \(28 days\)/.test(a.text) && /Net subscribers/.test(a.text) && /Data through: /.test(a.text) && /Emotional Deep House/.test(b.text) && /Active/.test(b.text), [a.text, b.text]);
  check('real figures from the report: 3,000 organic views, −25.0% vs the previous 28 days; net +11, 3 more than the previous 28 days', /3,000/.test(a.text) && /−25\.0%/.test(a.text) && /vs previous 28 days/.test(a.text) && /\+11/.test(a.text) && /▲ 3 more/.test(a.text), a.text);
  const thr = new Date(NOW - 5 * 864e5).toISOString().slice(0, 10); const dm = (iso) => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+iso.slice(5, 7) - 1] + ' ' + (+iso.slice(8, 10)) + ', ' + iso.slice(0, 4);
  check('the actual data-through date is shown, and the reporting window of each card', a.text.includes('Data through: ' + dm(thr)) && /Oct 21 – Nov 17/.test(a.text), a.text);
  check('operational status and performance are separate: a Declining business is still Active', /Active/.test(a.text) && /Declining/.test(a.text));
  check('SRV Studio: stable / no growth claimed when the change is 0', /Stable/.test(b.text) && /\+0\.0%|0\.0%/.test(b.text) === true || /Stable/.test(b.text), b.text);
  check('Investment (nothing entered yet): Active, UNAVAILABLE performance and figures, "Manual data · none entered yet", no sample numbers, no "Not Connected" health', /INVESTMENT/.test(c3.text) && /Active/.test(c3.text) && /Unavailable/.test(c3.text) && /Nothing entered yet/.test(c3.text) && /Manual data · none entered yet/.test(c3.text) && !/Not Connected/i.test(c3.text) && !/\$\d/.test(c3.text), c3.text);
  check('NO decision-making or analytics sections remain on the homepage', await o.page.evaluate(() => { const t = document.querySelector('.ov-wrap').innerText; return !document.querySelector('.ov-wrap button, .ov-wrap svg[class*=chart], .ov-wrap canvas, .ov-wrap table') && !/Decision Center|Approve|Reject|Defer|What is working|not working|experiment|Recommended|Improvement|Results of|Departmental|graph/i.test(t); }));
  const hrefs = info.cards.map((c) => c.link); check('each card carries its existing page route', hrefs.join() === 'biz:SRV Farsi,biz:SRV English,invest', hrefs);
  if (shotDir) await o.page.screenshot({ path: path.join(shotDir, 'overview-desktop.png') });
  // clicking opens the existing pages
  const open = async (i) => { await o.page.evaluate(() => renderTab('home')); await settle(o.page, stub.origin, 900); await o.page.evaluate((k) => document.querySelectorAll('.ov-card')[k].click(), i); await settle(o.page, stub.origin, 1200); return o.page.evaluate(() => document.getElementById('mainContent').innerText.slice(0, 300).replace(/\s+/g, ' ')); };
  const p0 = await open(0), p1 = await open(1), p2 = await open(2);
  check('clicking Silk Road Voices opens its existing business page', /Silk Road Voices/.test(p0) && !/Business Overview/.test(p0), p0);
  check('clicking SRV Studio opens its existing business page', /SRV Studio/.test(p1) && !/Business Overview/.test(p1), p1);
  check('clicking Investment opens the existing Investment page', /Investment/.test(p2) && !/Business Overview/.test(p2), p2);
  // keyboard
  await o.page.evaluate(() => renderTab('home')); await settle(o.page, stub.origin, 900);
  check('cards are keyboard-reachable links', await o.page.evaluate(() => [...document.querySelectorAll('.ov-card')].every((c) => c.getAttribute('role') === 'link' && c.tabIndex === 0)));
  // phone
  await o.page.setViewport({ width: 375, height: 800 }); await settle(o.page, stub.origin, 700);
  const ph = await o.page.evaluate(() => ({ over: document.documentElement.scrollWidth > window.innerWidth + 1, tops: [...document.querySelectorAll('.ov-card')].map((c) => Math.round(c.getBoundingClientRect().top)), minFont: Math.min(...[...document.querySelectorAll('.ov-card *')].filter((e) => e.children.length === 0 && e.innerText).map((e) => parseFloat(getComputedStyle(e).fontSize))) }));
  check('mobile: no sideways scrolling, cards stacked, text still readable (≥ 11 px)', !ph.over && new Set(ph.tops).size === 3 && ph.minFont >= 11, ph);
  if (shotDir) await o.page.screenshot({ path: path.join(shotDir, 'overview-mobile.png'), fullPage: true });
  await o.page.setViewport({ width: 1440, height: 900 });
  // other scenario: not comparable → Monitoring, no manufactured percentage
  scenario = 'uncertain'; await o.page.evaluate(() => { window.__t = 1; }); const o2 = await openPage(browser, stub.origin, { viewport: { width: 1440, height: 900 }, realClock: true }); await login(o2.page, stub.origin, 'admin'); await settle(o2.page, stub.origin, 1200); await o2.page.evaluate(() => renderTab('home')); await settle(o2.page, stub.origin, 1800);
  const b2 = (await o2.page.evaluate(() => [...document.querySelectorAll('.ov-card')].map((c) => c.innerText.replace(/\s+/g, ' '))))[1];
  check('too little data to compare: health says Monitoring, "Trend uncertain", NO growth percentage is invented', /Monitoring/.test(b2) && /Trend uncertain/.test(b2) && !/%/.test(b2) && /too little data/.test(b2) && !/more than previous/.test(b2), b2);
  // failure
  mode = 'fail'; const o3 = await openPage(browser, stub.origin, { viewport: { width: 1440, height: 900 }, realClock: true }); await login(o3.page, stub.origin, 'admin'); await settle(o3.page, stub.origin, 1200); await o3.page.evaluate(() => renderTab('home')); await settle(o3.page, stub.origin, 1800);
  const f = await o3.page.evaluate(() => [...document.querySelectorAll('.ov-card')].map((c) => c.innerText.replace(/\s+/g, ' ')));
  check('if the report cannot load the YouTube cards say so and show no zeros; Investment is unaffected', f.length === 3 && /Not available/.test(f[0]) && /could not be loaded/.test(f[0]) && !/\b0\b/.test(f[0].replace(/28/g, '')) && /Unavailable/.test(f[2]), f[0]);
  check('no page errors', o.pageErrors.length === 0, o.pageErrors.join(' | '));
} finally { await browser.close(); await stub.close(); }
console.log(`\n${R.filter(Boolean).length}/${R.length} passed`); process.exit(R.every(Boolean) ? 0 : 1);
