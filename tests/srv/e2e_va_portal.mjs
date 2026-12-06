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
check('the Production Queue, both business cards and Operator Progress are still there', !!(await page.$('[data-music-queue]')) && !!(await page.$('[data-engine-panel="SRV English"]')) && !!(await page.$('[data-engine-panel="SRV Farsi"]')) && !!(await page.$('[data-operator-progress]')));
const rows = await page.evaluate(() => [].map.call(document.querySelectorAll('[data-music-queue] [data-queue-task]'), (r) => ({ id: r.getAttribute('data-queue-task'), st: r.getAttribute('data-queue-state'), t: r.innerText.replace(/\s+/g, ' '), btn: (r.querySelector('button') || {}).innerText })));
const by = Object.fromEntries(rows.map((r) => [r.id, r]));
check('every task can still be opened from the queue (Open for ready work, View for waiting work)', rows.length >= 3 && rows.every((r) => r.btn === (r.st === 'actionable' ? 'Open' : 'View')), rows);
check('the queue row shows business, task number and type, stage and eligibility: #248 is a ready Studio Mix at the Mix builder', by['248'] && by['248'].st === 'actionable' && /SRV Studio · Mix December 2026/.test(by['248'].t) && /READY/.test(by['248'].t) && /Mix builder/.test(by['248'].t), by['248']);
check('Short #244 and #246 are DEFERRED, each naming its Long as the dependency, and the date is not invented', ['244', '246'].every((id) => by[id] && by[id].st === 'deferred' && /DEFERRED/.test(by[id].t) && new RegExp('Long #' + (id === '244' ? '243' : '245')).test(by[id].t)), [by['244'], by['246']]);
check('ready work comes first: no deferred row stands in front of a ready one', (() => { const seq = rows.map((r) => r.st); return seq.indexOf('deferred') === -1 || seq.slice(seq.indexOf('deferred')).every((s) => s !== 'actionable'); })(), rows.map((r) => r.id + ':' + r.st));
check('completed tasks never show as assignments (#242 done, #243 done, written twice or not)', !by['242'] && !by['243'] && !by['245']);
const cards = await page.evaluate(() => ({ eng: document.querySelector('[data-engine-panel="SRV English"]').innerText, far: document.querySelector('[data-engine-panel="SRV Farsi"]').innerText }));
check('Silk Road Voices: no ready task, so the card says Idle and names the waiting Short #246 and what it waits for (no "Open task")', /Idle — nothing is eligible now/.test(cards.far) && /Short #246 waits/.test(cards.far) && /Long #245/.test(cards.far) && !/Open task/.test(cards.far), cards.far);
check('SRV Studio: the ready Mix #248 is the one offered to open', /Open task/.test(cards.eng) && /#248|Mix/.test(cards.eng) && !/Idle/.test(cards.eng), cards.eng);
// Operator Progress counts unique tasks
const prog = await page.evaluate(() => ({ n: _srvProgressNumbers(D.tasks, new Date()), shown: document.querySelector('[data-operator-progress]').innerText.replace(/\s+/g, ' ') }));
const uniq = await page.evaluate(() => { const C = MMMCadence, seen = {}; let ready = 0, deferred = 0, doneToday = 0; (D.tasks || []).forEach((t) => { if (!t || C.CHANNELS.indexOf(t.engine) < 0 || C.isTest(t) || C.isCancelled(t)) return; const k = t.engine + '#' + t.id; if (seen[k]) return; seen[k] = 1; if (!C.isOpen(t) && new Date(t.completedAt || t.updatedAt).getTime() >= new Date().setHours(0, 0, 0, 0)) doneToday++; }); C.ordered(D.tasks, { now: new Date() }).forEach((r) => { if (r.state === 'actionable') ready++; else if (r.state === 'deferred') deferred++; }); return { ready, deferred, doneToday }; });
check('Operator Progress: ready, deferred and done-today are counts of unique tasks (a task written twice counts once); deferred is shown apart from ready', prog.n.ready === uniq.ready && prog.n.deferred === uniq.deferred && prog.n.doneToday === uniq.doneToday && prog.n.deferred >= 2 && /DEFERRED/.test(prog.shown) && /READY/.test(prog.shown), { prog: prog.n, uniq });
check('NextWave tasks are not in the music queue or progress', !rows.some((r) => r.id === '800'));
// Task Center
await page.waitForSelector('[data-tc-center][data-tc-state="ready"]', { timeout: 20000 });
await page.evaluate(() => document.querySelector('[data-tc="biz"][data-biz="srv_studio"]').click()); await page.waitForSelector('[data-tc-center] [data-tc-item]', { timeout: 15000 });
const tc = await page.evaluate(() => ({ active: [].map.call(document.querySelectorAll('[data-tc-center] [data-tc-item]'), (e) => ({ st: e.getAttribute('data-tc-state'), inDone: !!e.closest('[data-tc-done-box]') })), box: (document.querySelector('[data-tc-done-box]') || {}).open }));
check('Task Center: the in-progress instruction is shown as active, the completed one is inside a CLOSED history section', tc.active.some((a) => a.st === 'in_progress' && !a.inDone) && tc.active.some((a) => a.st === 'completed' && a.inDone) && tc.box === false, tc);
await page.evaluate(() => { window.__stub.briefs = { ok: true, rev: 2, briefs: [{ brief_id: 'b2', title: 'Finished instruction', status: { state: 'completed', note: '' }, scope: 'business', task_ids: [], business: 'srv_studio', version: 1, withheld: [], instructions: { general: 'x' } }] }; document.querySelector('[data-tc="biz"][data-biz="silk_road_voices"]').click(); });
await sleep(700); await page.evaluate(() => document.querySelector('[data-tc="biz"][data-biz="srv_studio"]').click()); await sleep(1200);
const none = await page.evaluate(() => ({ none: !!document.querySelector('[data-tc-center] [data-tc-none]'), t: document.querySelector('[data-tc-center]').innerText }));
check('Task Center: with no active instruction it says "No outstanding instructions" and keeps the completed one as history', none.none && /No outstanding instructions/.test(none.t) && /Completed instructions \(1\)/.test(none.t), none.t.slice(0, 300));
// Mix reconciliation: scheduled video of the recorded Mix closes #248
const closed = await page.evaluate(async () => { const n = await _srvReconcileMixTasks(); const t = D.tasks.find((x) => x.id === 248); return { n, status: t.status, vid: t.mixVideoId, from: t.mixReconciledFrom }; });
check('#248 is closed because YouTube reports the recorded December Mix video (xg_zWJvjZpY) as scheduled, not because of its title', closed.n === 1 && closed.status === 'done' && closed.vid === 'xg_zWJvjZpY' && closed.from === 'mix_202612_x', closed);
await page.evaluate(() => renderTab('tasks')); await sleep(800);
const after = await page.evaluate(() => ({ rows: [].map.call(document.querySelectorAll('[data-music-queue] [data-queue-task]'), (r) => r.getAttribute('data-queue-task')), eng: document.querySelector('[data-engine-panel="SRV English"]').innerText }));
check('the queue and the Studio card no longer offer #248; the Studio card is idle and names Short #244', !after.rows.includes('248') && /Idle — nothing is eligible now/.test(after.eng) && /Short #244 waits/.test(after.eng), after);
// a deleted video is reported, not hidden, and the task is not closed
await page.evaluate(() => { const t = D.tasks.find((x) => x.id === 248); t.status = 'assigned'; delete t.mixVideoId; delete t.mixReconciledFrom; window.__stub.mix = { ok: true, mixes: [{ mixId: 'mix_202612_y', monthKey: '2026-12', videoId: 'LvMqSjz79Qg', recordStatus: 'uploaded', state: 'removed' }] }; });
const n2 = await page.evaluate(async () => _srvReconcileMixTasks()); await page.evaluate(() => renderTab('tasks')); await sleep(800);
const rem = await page.evaluate(() => ({ st: D.tasks.find((x) => x.id === 248).status, row: (document.querySelector('[data-queue-task="248"]') || {}).innerText }));
check('a recorded Mix whose video YouTube no longer has does NOT close the task and the queue says so', n2 === 0 && rem.st === 'assigned' && /LvMqSjz79Qg is no longer on YouTube/.test(rem.row || ''), rem);
// recording when a Long goes public makes its Short ready by itself (a task number written twice is refused as ambiguous, so the duplicate used for the counting test goes first)
await page.evaluate(() => { const seen = {}; D.tasks = D.tasks.filter((t) => { const k = t.engine + '#' + t.id; if (seen[k] && t.status === 'done') return false; seen[k] = 1; return true; }); });
const pub = await page.evaluate(() => _srvRecordLongPublic(243, new Date(Date.now() - 1000).toISOString(), 'NPnYqEYES4g'));
const r244 = await page.evaluate(() => MMMCadence.ordered(D.tasks, { now: new Date() }).find((r) => r.task.id === 244).state);
check('the VA records that the Long is public and Short #244 becomes ready; a bad id or date is refused', pub.ok && pub.publicConfirmed && r244 === 'actionable' && (await page.evaluate(() => [_srvRecordLongPublic(243, 'nonsense').error, _srvRecordLongPublic(243, new Date().toISOString(), 'bad').error, _srvRecordLongPublic(244, new Date().toISOString()).error].join()) ) === 'bad_date,bad_video_id,one_long_task_required', { pub, r244 });
check('no page errors', va.errors.length === 0, va.errors);
await browser.close(); await env.stop?.();
const f = R.filter((x) => !x).length; console.log(`\n${R.length - f} passed, ${f} failed`); process.exit(f ? 1 : 0);
