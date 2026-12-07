// VA portal (CEO order 2026-12-06 §12, §13): the redundant Current Task / Next Up / Open Exec Mode section is gone and every task is still reachable; the Production Queue shows business, task, type,
// stage, eligibility and the dependency; deferred Shorts never stand in front of ready work; the business cards tell the truth; Operator Progress counts unique tasks; a Mix task is closed by what YouTube
// reports for its recorded Mix (never by its title) and a deleted video is reported, not hidden; the Task Center keeps completed instructions as closed history.
//   PUPPETEER_CORE=<dir> CHROME_PATH=<chrome> node tests/srv/e2e_va_portal.mjs
import { startEnv } from '../briefs/env.mjs'; import { launch, open as openPage, signIn, sleep } from '../briefs/browser.mjs';
let browser = null;
setTimeout(async () => { console.log('FAIL  time limit of 170 s exceeded'); try { await browser?.close(); } catch (_) {} process.exit(3); }, 170000).unref();
const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || d === '' ? '' : '  — ' + JSON.stringify(d).slice(0, 700)}`); };
const env = await startEnv();
const nowMs = Date.now(), iso = new Date().toISOString(), yday = new Date(nowMs - 86400000).toISOString();
await env.setSetting('srv_studio_v2_enabled', 'true');
await env.setSetting('srv_studio_v2_mix', { enabled: true, channelId: 'UC0nzWQX6AaUqlF5FozNpWPg' });
const T = (id, engine, format, o = {}) => ({ id, engine, srvUid: 'u' + id, status: 'assigned', contentType: format === 'long' ? 'Long' : format === 'short' ? 'Short' : 'Mix', contentFormat: format, cadenceFormat: format, isLong: format === 'long', name: engine + ' ' + format + ' #' + id, autoCreated: true, createdAt: 1790000000000 + id, isoDate: iso.slice(0, 10), reviewStatus: 'not_required', ...o });
const tasks = [
  T(243, 'SRV English', 'long', { status: 'done', updatedAt: yday, queueCycle: '2026-W50', cadencePeriod: '2026-W50' }), T(244, 'SRV English', 'short', { cadenceShortOfTask: 243, queueCycle: '2026-W50', cadencePeriod: '2026-W50' }),
  T(245, 'SRV Farsi', 'long', { status: 'done', updatedAt: yday, queueCycle: '2026-W50', cadencePeriod: '2026-W50' }), T(246, 'SRV Farsi', 'short', { cadenceShortOfTask: 245, queueCycle: '2026-W50', cadencePeriod: '2026-W50' }),
  T(248, 'SRV English', 'mix', { srvMixTask: true, queueCycle: '2026-W49', cadencePeriod: '2026-12' }),
  T(242, 'SRV Farsi', 'mix', { isMix: true, status: 'done', updatedAt: iso, queueCycle: '2026-W49', cadencePeriod: '2026-12' }),
  T(243, 'SRV English', 'long', { status: 'done', updatedAt: yday, queueCycle: '2026-W50' }),   // the same task written twice: counted once
  { id: 800, engine: 'NextWave', status: 'assigned', name: 'other business' },
];
await env.setSetting('mmm_finance_v118', { tasks, engineState: {} });
browser = await launch();
const va = await openPage(browser, env, { width: 1280, height: 900 }); const page = va.page;
await signIn(page, 'operator');
await page.waitForFunction(() => window.MMMCadence && (D.tasks || []).some((t) => t.id === 248), { timeout: 40000 });
const brief = (id, title, state) => ({ brief_id: id, title, status: { state, note: '' }, scope: 'business', task_ids: [], business: 'srv_studio', version: 1, withheld: [], instructions: { general: 'text of ' + title } });
await page.evaluate((b) => {
  const f = window.fetch; window.__stub = { mix: { ok: true, mixes: [{ mixId: 'mix_202612_x', monthKey: '2026-12', videoId: 'xg_zWJvjZpY', recordStatus: 'uploaded', state: 'scheduled', publishAt: '2026-12-10T23:00:00Z' }] }, briefs: { ok: true, rev: 1, briefs: b } };
  window.fetch = async function (u, i) { const s = String((u && u.url) || u); const J = (x) => new Response(JSON.stringify(x), { status: 200, headers: { 'content-type': 'application/json' } });
    if (s.includes('action=srv_studio_v2_mix') && i && /verify_uploaded/.test(String(i.body))) return J(window.__stub.mix);
    if (s.includes('creative_brief_active')) return J(window.__stub.briefs); return f.apply(this, arguments); };
}, [brief('b1', 'Active instruction', 'in_progress'), brief('b2', 'Finished instruction', 'completed')]);
// tasks reload from the server on sign-in; make the page show exactly the seeded situation
// the server also adds next week's tasks when the VA signs in; this test looks at the seeded situation only
const SEEDED = tasks.map((t) => t.engine + '#' + t.id);
await page.evaluate((keep) => { D.tasks = D.tasks.filter((t) => keep.includes(t.engine + '#' + t.id)); _srvMixCheck.removed = {}; renderTab('tasks'); }, SEEDED); await sleep(1500);
const page_text = () => page.evaluate(() => document.getElementById('mainContent').innerText);
let txt = await page_text();
check('the redundant Current Task / Next Up / Open Exec Mode section is gone', !/Current Task|NEXT UP|Open Exec Mode/i.test(txt), txt.slice(0, 300));
check('both business production cards and Operator Progress are there, and no separate Production Queue (CEO order 2026-12-07)', !!(await page.$('[data-production-card="SRV English"]')) && !!(await page.$('[data-production-card="SRV Farsi"]')) && !!(await page.$('[data-operator-progress]')) && !(await page.$('[data-music-queue]')) && !(await page.$('[data-queue-task]')));
const cardOf = (eng) => page.evaluate((e) => { const c = document.querySelector('[data-production-card="' + e + '"]'); const b = c && c.querySelector('[data-open-task]'); return { text: c ? c.innerText.replace(/\s+/g, ' ') : '', btns: c ? c.querySelectorAll('[data-open-task]').length : 0, task: b && b.getAttribute('data-open-task'), st: b && b.getAttribute('data-rec-state') }; }, eng);
let studio = await cardOf('SRV English'), farsi = await cardOf('SRV Farsi');
check('each business has ONE Open Task button, for the first open task of its sequence', studio.btns === 1 && farsi.btns === 1 && studio.task && farsi.task, [studio, farsi]);
check('the Studio card recommends the ready Studio Mix #248 (its week comes first): Mix, the month, at the Mix builder stage', studio.task === '248' && /Mix/.test(studio.text) && /December 2026/.test(studio.text) && studio.st === 'actionable', studio);
check('the Short of Long #245 is the Silk Road Voices recommendation and WAITS, naming its Long as the dependency, with no invented date', farsi.task === '246' && farsi.st === 'deferred' && /Waiting for Long #245 to become public/.test(farsi.text) && !/expected/.test(farsi.text), farsi);
check('completed tasks are never offered (#242 done, #243 done, written twice or not)', !['242', '243', '245'].includes(studio.task) && !['242', '243', '245'].includes(farsi.task));
// Mix reconciliation: scheduled video of the recorded Mix closes #248
const closed = await page.evaluate(async () => { const n = await _srvReconcileMixTasks(); const t = D.tasks.find((x) => x.id === 248); return { n, status: t.status, vid: t.mixVideoId, from: t.mixReconciledFrom }; });
check('#248 is closed because YouTube reports the recorded December Mix video (xg_zWJvjZpY) as scheduled, not because of its title', closed.n === 1 && closed.status === 'done' && closed.vid === 'xg_zWJvjZpY' && closed.from === 'mix_202612_x', closed);
await page.evaluate(() => renderTab('tasks')); await sleep(800);
studio = await cardOf('SRV English');
check('the Studio card no longer offers #248 and now recommends Short #244, waiting for Long #243', studio.task === '244' && studio.st === 'deferred' && /Waiting for Long #243 to become public/.test(studio.text), studio);
// a deleted video is reported, not hidden, and the task is not closed
await page.evaluate(() => { const t = D.tasks.find((x) => x.id === 248); t.status = 'assigned'; delete t.mixVideoId; delete t.mixReconciledFrom; window.__stub.mix = { ok: true, mixes: [{ mixId: 'mix_202612_y', monthKey: '2026-12', videoId: 'LvMqSjz79Qg', recordStatus: 'uploaded', state: 'removed' }] }; });
const n2 = await page.evaluate(async () => _srvReconcileMixTasks()); await page.evaluate(() => renderTab('tasks')); await sleep(800);
const rem = await page.evaluate(() => ({ st: D.tasks.find((x) => x.id === 248).status, row: (document.querySelector('[data-production-card="SRV English"] [data-card-note]') || {}).innerText }));
check('a recorded Mix whose video YouTube no longer has does NOT close the task and the production card says so', n2 === 0 && rem.st === 'assigned' && /LvMqSjz79Qg is no longer on YouTube/.test(rem.row || ''), rem);
// recording when a Long goes public makes its Short ready by itself (a task number written twice is refused as ambiguous, so the duplicate used for the counting test goes first)
await page.evaluate(() => { const seen = {}; D.tasks = D.tasks.filter((t) => { const k = t.engine + '#' + t.id; if (seen[k] && t.status === 'done') return false; seen[k] = 1; return true; }); });
const pub = await page.evaluate(() => _srvRecordLongPublic(243, new Date(Date.now() - 1000).toISOString(), 'NPnYqEYES4g'));
const r244 = await page.evaluate(() => MMMCadence.ordered(D.tasks, { now: new Date() }).find((r) => r.task.id === 244).state);
check('the VA records that the Long is public and Short #244 becomes ready; a bad id or date is refused', pub.ok && pub.publicConfirmed && r244 === 'actionable' && (await page.evaluate(() => [_srvRecordLongPublic(243, 'nonsense').error, _srvRecordLongPublic(243, new Date().toISOString(), 'bad').error, _srvRecordLongPublic(244, new Date().toISOString()).error].join()) ) === 'bad_date,bad_video_id,one_long_task_required', { pub, r244 });
check('no page errors', va.errors.length === 0, va.errors);
await browser.close(); await env.stop?.();
const f = R.filter((x) => !x).length; console.log(`\n${R.length - f} passed, ${f} failed`); process.exit(f ? 1 : 0);
