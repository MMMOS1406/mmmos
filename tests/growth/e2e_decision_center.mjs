// Business Decision Center — real browser, real page, real server (isolated environment). SYNTHETIC data. No production, no network.
//   PUPPETEER_CORE=<dir> CHROME_PATH=<chrome> node tests/growth/e2e_decision_center.mjs [--shots dir]     (hard limit 150 s)
import fs from 'node:fs'; import path from 'node:path';
import { startEnv } from '../briefs/env.mjs'; import { launch, open, signIn, sleep } from '../briefs/browser.mjs';
import { emptyImprovements } from '../../lib/growthImprovements.mjs'; import * as L from '../../lib/growthLifecycle.mjs';
let browser = null; setTimeout(async () => { console.log('FAIL  time limit of 150 s exceeded'); try { await browser?.close(); } catch (_) {} process.exit(3); }, 150000).unref();
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; }; const SHOTS = arg('--shots'); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || !d ? '' : '  — ' + String(d).slice(0, 300)}`); };
const B = 'silk_road_voices', S = 'srv_studio';
const prop = (business, o = {}) => ({ key: `retention:${business}`, business, category: 'retention', priority: 1, problem: 'Viewers leave Long songs early', evidence: ['Half of viewers have left a Long song by 25% of its runtime.'], evidence_status: 'observed, cause not established', confidence: 'Medium', action: 'Change only the first 10 seconds of one upcoming Long.', why: 'Hypothesis: the opening may be the cause.', owner: 'Production', requires_approval: true, baseline: { metric: 'long_median_at25', value: 0.3, n: 5, label: 'Watch ratio at 25%' }, target: { metric: 'long_median_at25', value: 0.5, label: 'Watch ratio at 25%', rule: 'median at 25% of at least 0.5' }, review_days: 28, review_by: '2027-01-03', success: 'The median watch ratio at 25% reaches 0.5 on at least 3 Longs.', ...o });
const env = await startEnv();
await env.setSetting('mmm_finance_v118', { tasks: [], engineState: {} });
const seed = async (business, list) => { let doc = emptyImprovements(business); for (const o of list) doc = L.openDecision(doc, prop(business, o), { nowMs: Date.now() }).doc; await env.setSetting('growth_improvements_' + business, JSON.stringify(doc)); };
await seed(S, [{ problem: 'Viewers leave <img src=x onerror=window.__xss=1> early' }, { key: `audience:${S}`, category: 'audience', problem: 'Few viewers subscribe', action: 'Test a subscribe prompt.' }, { key: `publishing:${S}`, category: 'publishing', problem: 'Upload pace changed', action: 'Review the schedule.' }]);
await seed(B, [{ key: `collect_stale:${B}`, category: 'collect_stale', dept: 'engineering', problem: 'Analytics data is out of date', action: 'Investigate the collection schedule.' }]);
browser = await launch();
const o = await open(browser, env, { width: 1280, height: 900 }); const page = o.page;
await signIn(page, 'ceo'); await page.evaluate(() => renderTab('home'));
await page.waitForSelector('.h2dc[data-biz="srv_studio"] .h2dc-d', { timeout: 20000 });
const card = (biz) => page.evaluate((b) => { const e = document.querySelector('.h2dc[data-biz="' + b + '"]'); return e ? e.innerText.replace(/[ \t]+/g, ' ') : ''; }, biz);
const studio = await card(S), farsi = await card(B);
const head = await page.evaluate(() => ({ lab: (document.querySelector('.h2-lab') || {}).innerText, names: [...document.querySelectorAll('.h2dc h3')].map((h) => h.innerText) }));
check('the homepage is titled Business Decision Center and shows both businesses as decision pages', /Business Decision Center/i.test(head.lab) && head.names.length === 2 && /SRV Studio/.test(head.names.join()) && /Silk Road Voices/.test(head.names.join()), JSON.stringify(head));
const parts = ['What is working', 'What is not working', 'What needs to change', 'Decisions for you', 'Approved improvements being executed', 'Results of completed improvements'];
check('each business shows its health and the six remaining parts, in plain language', [studio, farsi].every((t) => parts.every((p) => t.toLowerCase().includes(p.toLowerCase()))));
check('a decision shows problem, evidence, recommendation, why it may help, benefit, confidence/limits, responsible department, measure and review date', ['Business problem', 'Supporting evidence', 'Recommended change', 'Why it may help', 'Expected business benefit', 'Confidence and limitations', 'Responsible department', 'How success is measured', 'When results are reviewed'].every((h) => new RegExp(h, 'i').test(studio)));
check('Approve, Reject and Defer are offered', await page.evaluate(() => ['approve', 'reject', 'defer-open'].every((a) => !!document.querySelector('.h2dc [data-dc="' + a + '"]'))));
check('the Engineering decision names Engineering as the owner', /Engineering/.test(farsi) && !/VA Department/.test(farsi));
check('NO analytics on the homepage: no KPI tiles, charts, graphs, format statistics or "last 28 days" figures', await page.evaluate(() => !document.querySelector('.h2f-k, .h2f-t, .h2dc svg, .h2dc canvas, .h2dc table') && !/last 28 days|watch hours|impressions|click-through|per 1000|views_share/i.test(document.querySelector('#mainContent').innerText)));
check('text from data is escaped (nothing executes)', !(await page.evaluate(() => window.__xss)) && await page.evaluate(() => !document.querySelector('.h2dc img')));
check('a link to the Analytics department remains', await page.evaluate(() => !!document.querySelector('.h2dc [data-h2$=":analytics"]')));
if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'decision-center-desktop.png'), fullPage: true });
// Approve the first Studio decision
const approveStudio = () => page.evaluate(() => { const b = document.querySelector('.h2dc[data-biz="srv_studio"] [data-dc="approve"]'); b.click(); });
await approveStudio(); await page.waitForFunction(() => /Approved\. The instruction/.test((document.querySelector('.h2dc[data-biz="srv_studio"] .h2f-msg') || {}).innerText || ''), { timeout: 15000 });
const briefs = JSON.parse(await env.getSetting('creative_briefs_srv_studio') || '{"briefs":[]}').briefs;
check('Approve creates exactly one VA instruction in SRV Studio only', briefs.length === 1 && /^\[SRE-D\d+\]/.test(briefs[0].versions[0].content.title) && !(await env.getSetting('creative_briefs_silk_road_voices')));
await sleep(1200); const after = await card(S);
check('the approved item moves to "being executed" with its reference and department', /SRE-D\d+/.test(after) && /VA Department/.test(after) && /Task Center/.test(after));
// Reject one, defer one
await page.evaluate(() => document.querySelector('.h2dc[data-biz="srv_studio"] [data-dc="reject"]').click());
await page.waitForFunction(() => /Rejected/.test((document.querySelector('.h2dc[data-biz="srv_studio"] .h2f-msg') || {}).innerText || ''), { timeout: 15000 });
await sleep(1200);
await page.evaluate(() => document.querySelector('.h2dc[data-biz="srv_studio"] [data-dc="defer-open"]').click()); await page.waitForSelector('.h2dc [data-dc-until]');
const until = new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10); await page.evaluate((d) => { document.querySelector('.h2dc [data-dc-until]').value = d; document.querySelector('.h2dc [data-dc="defer"]').click(); }, until);
await page.waitForFunction(() => /Deferred/.test((document.querySelector('.h2dc[data-biz="srv_studio"] .h2f-msg') || {}).innerText || ''), { timeout: 15000 }); await sleep(1200);
const fin = await card(S); const doc = JSON.parse(await env.getSetting('growth_improvements_srv_studio'));
check('Reject and Defer are recorded (permanent history, a return date) and neither created another instruction', doc.items.filter((i) => i.status === 'rejected').length === 1 && doc.items.filter((i) => i.status === 'deferred').length === 1 && doc.items.find((i) => i.status === 'deferred').lc.decision.until === until && JSON.parse(await env.getSetting('creative_briefs_srv_studio')).briefs.length === 1);
check('with nothing left to decide the page says so instead of inventing a recommendation', /No decision is needed|not yet enough data/i.test(fin) && !/Business problem/.test(fin), fin.slice(-400));
check('the other business was not affected by any of these actions', JSON.parse(await env.getSetting('growth_improvements_silk_road_voices')).items.every((i) => i.status === 'proposed') && !(await env.getSetting('creative_briefs_silk_road_voices')));
// phone width
await page.setViewport({ width: 375, height: 800 }); await sleep(500);
check('no sideways scrolling on a phone', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'decision-center-mobile.png'), fullPage: true });
check('no page errors', o.errors.length === 0, o.errors.join(' | '));
await browser.close(); await env.stop(); const f = R.filter((x) => !x).length; console.log(`\n${R.length - f} passed, ${f} failed`); process.exit(f ? 1 : 0);
