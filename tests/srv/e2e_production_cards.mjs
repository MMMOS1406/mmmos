// The production card (CEO order 2026-12-07) in a real browser: one card per business, the same for the VA and for Admin; no visible queue; the recommended task is the
// Short of a scheduled Long, waiting until that Long is public; Open Task, Long/Short/Mix selection, the duplicate December Mix. Real page, real server, real database function
// (isolated environment). SYNTHETIC records shaped like the live ones of 2026-12-07. No production.
//   PUPPETEER_CORE=<dir> CHROME_PATH=<chrome> node tests/srv/e2e_production_cards.mjs [--shots dir]
import fs from 'node:fs'; import path from 'node:path';
import '../../public/cadence.js';
import { startEnv } from '../briefs/env.mjs'; import { launch, open as openPage, signIn, sleep } from '../briefs/browser.mjs';
let browser = null; setTimeout(async () => { console.log('FAIL  time limit of 200 s exceeded'); try { await browser?.close(); } catch (_) {} process.exit(3); }, 200000).unref();
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; }; const SHOTS = arg('--shots'); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || d === '' ? '' : '  — ' + JSON.stringify(d).slice(0, 600)}`); };
const C = globalThis.MMMCadence, now = new Date(), cur = C.weekKey(now), nxt = C.weekKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7, 12)), month = C.monthKey(now), nowMs = Date.now(), DONE = new Date(nowMs - 86400000).toISOString(), iso = C.isoDay(now);
const F = 'SRV Farsi', E = 'SRV English';
const T = (id, engine, f, o = {}) => ({ id, engine, srvUid: 'u' + id, contentType: f[0].toUpperCase() + f.slice(1), contentFormat: f, cadenceFormat: f, isLong: f === 'long', status: 'assigned', autoCreated: true, autoAssigned: true, isoDate: iso, day: 'Monday', platform: 'YouTube', name: engine + ' ' + f + ' #' + id, createdAt: nowMs - 86400000 + id, ...o });
const tasks = [
  T(242, F, 'mix', { status: 'done', cadencePeriod: month, isMix: true, updatedAt: DONE, reviewStatus: 'not_required' }), T(250, F, 'mix', { cadencePeriod: month, isMix: true, autoCreated: false, assignmentReason: '[requested] from task 246' }),
  T(245, F, 'long', { status: 'done', cadencePeriod: cur, queueCycle: cur, updatedAt: DONE }), T(246, F, 'short', { name: 'SRV Farsi — Short of #245 (auto)', cadencePeriod: cur, queueCycle: cur, cadenceShortOfTask: 245 }),
  T(253, F, 'long', { cadencePeriod: nxt, queueCycle: nxt }), T(254, F, 'short', { name: 'SRV Farsi — Short of #253 (auto)', cadencePeriod: nxt, queueCycle: nxt, cadenceShortOfTask: 253 }),
  T(248, E, 'mix', { status: 'done', cadencePeriod: month, queueCycle: cur, srvMixTask: true, updatedAt: DONE, completedAt: DONE, mixVideoId: 'xg_zWJvjZpY' }),
  T(243, E, 'long', { status: 'done', cadencePeriod: cur, queueCycle: cur, updatedAt: DONE }), T(244, E, 'short', { name: 'SRV English — Short of #243 (auto)', cadencePeriod: cur, queueCycle: cur, cadenceShortOfTask: 243, srvPromo: true, srvShortRequestedFrom: 243 }),
  T(251, E, 'long', { cadencePeriod: nxt, queueCycle: nxt }), T(252, E, 'short', { name: 'SRV English — Short of #251 (auto)', cadencePeriod: nxt, queueCycle: nxt, cadenceShortOfTask: 251, srvPromo: true, srvShortRequestedFrom: 251 }),
];
const env = await startEnv();
await env.setSetting('srv_studio_v2_enabled', 'true');
await env.setSetting('srv_studio_v2_production', { enabled: true, format: 'long', formats: ['long', 'short'], dailyCap: 5, channelId: 'UC0nzWQX6AaUqlF5FozNpWPg' });
await env.setSetting('srv_studio_v2_mix', { enabled: true, channelId: 'UC0nzWQX6AaUqlF5FozNpWPg' });
await env.setSetting('srv_farsi_mix', { enabled: true, channelId: 'UCCUa5BLzGh2eRBoqqWBCK_g' });
await env.setSetting('mmm_finance_v118', { tasks: tasks.concat([{ id: 800, engine: 'NextWave', status: 'assigned', name: 'other business' }]), debts: [{ n: 'private-marker' }], engineState: {} });
for (const [id, engine, task, vid] of [['pkg_243', E, 243, 'NPnYqEYES4g'], ['pkg_245', F, 245, 'uVTuH20Gcnk']]) {
  await env.insert('packages', { package_id: id, engine, task_id: String(task), full_package: JSON.stringify({ id, engine, taskId: task, srvTaskUid: 'u' + task, title: 'Song ' + task, generatedAt: DONE, srvProduction: { youtubeVideoId: vid }, youtubeVideoId: vid, _srvYtLongId: vid, _srvLongVideoUrl: 'https://isolated.supabase.test/x.mp4', artist: 'Female', isTest: false, contentFormat: 'long' }) });
}
const read = async () => JSON.parse(await env.getSetting('mmm_finance_v118'));
const norm = (s) => String(s || '').replace(/\s+/g, '');
browser = await launch();
const va = await openPage(browser, env, { width: 1280, height: 900 });
const alerts = []; va.page.on('dialog', (d) => { alerts.push(d.message()); });
await signIn(va.page, 'operator');
await va.page.waitForFunction(() => document.querySelector('[data-production-card]') && (D.tasks || []).some((t) => t.id === 250 && t.status === 'cancelled'), { timeout: 40000 }).catch(() => {});
await sleep(1500);
const cards = () => va.page.evaluate(() => [...document.querySelectorAll('[data-production-card]')].map((c) => ({ eng: c.getAttribute('data-production-card'), text: c.innerText.replace(/\s+/g, ' ').trim(), btns: c.querySelectorAll('[data-open-task]').length, task: (c.querySelector('[data-open-task]') || {}).getAttribute && c.querySelector('[data-open-task]').getAttribute('data-open-task'), fmt: (c.querySelector('[data-rec-format]') || {}).getAttribute && c.querySelector('[data-rec-format]').getAttribute('data-rec-format'), st: c.querySelector('[data-open-task]') && c.querySelector('[data-open-task]').getAttribute('data-rec-state'), top: Math.round(c.getBoundingClientRect().top), left: Math.round(c.getBoundingClientRect().left) })));
let cs = await cards();
check('1 the VA sees exactly one production card per business', cs.length === 2 && cs.map((c) => c.eng).sort().join() === 'SRV English,SRV Farsi', cs.map((c) => c.eng));
check('3 no separate Production Queue remains (no queue card, no queue rows, no queue heading)', await va.page.evaluate(() => !document.querySelector('[data-music-queue],[data-queue-task],[data-queue-engine]') && !/PRODUCTION QUEUE|READY work first|waits without blocking/i.test(document.getElementById('mainContent').innerText)));
check('4 each business has ONE primary Open Task button', cs.every((c) => c.btns === 1 && /Open Task/.test(c.text)), cs.map((c) => [c.eng, c.btns]));
const fa = cs.find((c) => c.eng === F), en = cs.find((c) => c.eng === E);
check('the recommendation is the Short of the scheduled Long, not the Mix or the new Long (Silk Road Voices: #246 of #245; SRV Studio: #244 of #243)', fa.task === '246' && fa.fmt === 'short' && /From Long #245/.test(fa.text) && en.task === '244' && en.fmt === 'short' && /From Long #243/.test(en.text), cs.map((c) => [c.eng, c.task, c.fmt]));
check('7 the Short is shown as waiting for its Long to become public, with a short message', /Waiting for Long #245 to become public/.test(fa.text) && /Waiting for Long #243 to become public/.test(en.text) && fa.st === 'deferred' && en.st === 'deferred', [fa.text, en.text]);
check('each card shows the business, its Active status, the lifecycle and the type-selection hint', cs.every((c) => /Active/.test(c.text) && /Generate/i.test(c.text) && /Long · Short · Mix selection inside task/.test(c.text)) && /SILK ROAD VOICES/.test(fa.text) && /SRV STUDIO/.test(en.text));
check('the two cards sit side by side on a desktop screen', fa.top === en.top && fa.left !== en.left, [fa.top, en.top]);
const s0 = await read(); const t250 = s0.tasks.find((t) => t.id === 250);
check('the duplicate December Mix #250 was reconciled: cancelled with the reason, kept in the records, the finished Mix #242 untouched, no new Mix made', t250 && t250.status === 'cancelled' && t250.mixDuplicateOf === 242 && /already covered by task #242/.test(t250.cancelReason) && s0.tasks.find((t) => t.id === 242).status === 'done' && s0.tasks.filter((t) => t.contentFormat === 'mix' && t.engine === F && t.status !== 'cancelled').length === 1, s0.tasks.filter((t) => t.contentFormat === 'mix').map((t) => [t.id, t.engine, t.status]));
check('the Mix of SRV Studio (#248) is unchanged; SRV Studio gets no duplicate handling', s0.tasks.find((t) => t.id === 248 && t.engine === E).status === 'done' && !s0.tasks.some((t) => t.engine === E && t.mixDuplicateOf));
check('the existing VA Task Center and the avatar libraries are still on the page', await va.page.evaluate(() => !!document.querySelector('[data-tc-center]') && !!document.getElementById('avlBar')) && /SRV Farsi|Silk Road Voices/.test(await va.page.evaluate(() => (document.querySelector('[data-tc-center]') || {}).innerText || '')), await va.page.evaluate(() => ({ tc: !!document.querySelector('[data-tc-center]'), avl: !!document.getElementById('avlBar') })));
check('Operator Progress (compact) is still shown for the VA', await va.page.evaluate(() => /OPERATOR PROGRESS/i.test(document.getElementById('mainContent').innerText)));
if (SHOTS) await va.page.screenshot({ path: path.join(SHOTS, 'va-production-desktop.png'), fullPage: true });
// phone width
await va.page.setViewport({ width: 390, height: 900 }); await sleep(600);
const ph = await cards();
check('on a phone the two cards stack and nothing scrolls sideways', ph.length === 2 && ph[0].left === ph[1].left && ph[1].top > ph[0].top && await va.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), ph.map((c) => [c.top, c.left]));
if (SHOTS) await va.page.screenshot({ path: path.join(SHOTS, 'va-production-mobile.png'), fullPage: true });
await va.page.setViewport({ width: 1280, height: 900 });
// Admin: the same card and the same state
const ceo = await openPage(browser, env, { width: 1280, height: 900 }); await signIn(ceo.page, 'ceo'); await sleep(2500);
await ceo.page.evaluate(() => renderTab('tasks')); await sleep(2500);
const adminCards = await ceo.page.evaluate(() => [...document.querySelectorAll('[data-production-card]')].map((c) => ({ eng: c.getAttribute('data-production-card'), text: c.innerText.replace(/\s+/g, ' ').trim(), task: c.querySelector('[data-open-task]') && c.querySelector('[data-open-task]').getAttribute('data-open-task') })));
check('2 Admin sees the same two cards with the same state as the VA (same recommended task, type, stage and waiting message)', adminCards.length === 2 && adminCards.every((a) => { const v = cs.find((c) => c.eng === a.eng); return v && norm(v.text) === norm(a.text) && v.task === a.task; }), adminCards.map((a) => [a.eng, a.task, norm(a.text), norm((cs.find((c) => c.eng === a.eng) || {}).text)]));
check('Admin has no visible queue either, and keeps its own protected maintenance (closed) and operator progress', await ceo.page.evaluate(() => !document.querySelector('[data-music-queue]') && !!document.querySelector('[data-maintenance]') && !document.querySelector('[data-maintenance]').open));
await ceo.page.evaluate(() => Home2.go('ws:SRV Farsi:production')); await sleep(3000);
const biz = await ceo.page.evaluate(() => [...document.querySelectorAll('[data-production-card]')].map((c) => ({ eng: c.getAttribute('data-production-card'), shown: c.offsetParent !== null })));
check('Admin opening one business\'s Production page sees that business\'s card (the other is not shown)', biz.filter((b) => b.shown).map((b) => b.eng).join() === F, biz);
if (SHOTS) await ceo.page.screenshot({ path: path.join(SHOTS, 'admin-production-business.png') });
// Open Task
const taskCount = async () => (await read()).tasks.length;
const n0 = await taskCount();
await va.page.evaluate(() => document.querySelector('[data-production-card="SRV Farsi"] [data-open-task]').click()); await sleep(5000);
let panel = await va.page.evaluate(() => ({ text: document.getElementById('appScreen').innerText, exec: String(activeExec), bar: [...document.querySelectorAll('[data-srvf-format]')].map((b) => b.getAttribute('data-srvf-format')) }));
check('5 Open Task opens the recommended existing task (#246, the Short of #245) and says what it waits for', panel.exec === '246' && /SRV Farsi · Short/.test(panel.text) && /belongs to Long #245/.test(panel.text) && /once that Long is public/.test(panel.text), panel.text.slice(panel.text.indexOf('This Short') - 20, panel.text.indexOf('This Short') + 260));
check('6 the Long, Short and Mix selection is still there, with the current type preselected', panel.bar.join() === 'long,short,mix' && await va.page.evaluate(() => /rgba\(201/.test(document.querySelector('[data-srvf-format="short"]').getAttribute('style') || '') || document.querySelector('[data-srvf-format="short"]').style.borderColor !== ''));
await va.page.evaluate(() => document.querySelector('[data-srvf-format="long"]').click()); await sleep(4000);
check('choosing Long opens the existing open Long (#253): no task is created, cancelled or lost', (await va.page.evaluate(() => String(activeExec))) === '253' && (await taskCount()) === n0 && (await read()).tasks.find((t) => t.id === 246).status === 'assigned');
await va.page.evaluate(() => { renderTab('tasks'); openExec('246'); }); await sleep(3500);
alerts.length = 0; await va.page.evaluate(() => document.querySelector('[data-srvf-format="mix"]').click()); await sleep(2500);
check('choosing Mix when this month\'s Mix is already done makes NO second Mix: it says so, the pending Short stays', alerts.some((a) => /already done \(task #242\)|already in progress|Only one Mix is made each month/.test(a)) && (await taskCount()) === n0 && (await va.page.evaluate(() => String(activeExec))) === '246', alerts);
// the Long becomes public (read from YouTube through the existing status action): the Short becomes eligible
await va.page.evaluate(() => { renderTab('tasks'); window._publishAuthedFetch = async (url, b) => new Response(JSON.stringify(b.video_id === 'uVTuH20Gcnk' ? { ok: true, privacyStatus: 'public', raw: { items: [{ status: { privacyStatus: 'public' } }] } } : { ok: true, privacyStatus: 'private', raw: { items: [{ status: { privacyStatus: 'private', publishAt: new Date(Date.now() + 2 * 86400000).toISOString() } }] } }), { status: 200 }); window._srvPublicCheckAt = 0; }); await sleep(800);
const changed = await va.page.evaluate(async () => { const n = await _srvCheckLongsPublic(); renderTab('tasks'); return n; }); await sleep(1500);
cs = await cards(); const fa2 = cs.find((c) => c.eng === F), en2 = cs.find((c) => c.eng === E);
check('8 a Long verified PUBLIC on YouTube makes its Short eligible: the card stops waiting and the Short stays the recommendation', changed === 2 && fa2.task === '246' && fa2.st === 'actionable' && !/Waiting/.test(fa2.text), [fa2.text, changed]);
check('a Long that YouTube reports as scheduled for later keeps its Short waiting and the card says when', en2.task === '244' && en2.st === 'deferred' && /Waiting for Long #243 to become public · expected /.test(en2.text), en2.text);
await sleep(1500); const s1 = await read();
check('the confirmation is recorded on the Long task only (video id, public flag); nothing else changed', s1.tasks.find((t) => t.id === 245 && t.engine === F).publicConfirmed === true && s1.tasks.find((t) => t.id === 245).publicVideoId === 'uVTuH20Gcnk' && !s1.tasks.find((t) => t.id === 243).publicConfirmed && !!s1.tasks.find((t) => t.id === 243).publicAt && s1.tasks.length === n0, s1.tasks.filter((t) => [243, 245].includes(t.id)).map((t) => [t.id, t.publicConfirmed, t.publicAt]));
check('the VA copy holds no other business and no finance data', await va.page.evaluate(() => (D.tasks || []).every((t) => t.engine === 'SRV Farsi' || t.engine === 'SRV English') && !JSON.stringify(D).includes('private-marker')));
check('no page errors', va.errors.length === 0 && ceo.errors.length === 0, va.errors.concat(ceo.errors));
await browser.close(); await env.stop(); const f = R.filter((x) => !x).length; console.log(`\n${R.length - f}/${R.length} passed`); process.exit(f ? 1 : 0);
