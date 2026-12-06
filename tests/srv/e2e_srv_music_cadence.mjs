// The production queue in a real browser: the VA signs in and the queue is complete; the CEO's Tasks page has no manual planning
// controls (CEO orders 2026-12-05). Real page, real server, real database function (isolated environment). No production.
//   PUPPETEER_CORE=<dir> CHROME_PATH=<chrome> node tests/srv/e2e_srv_music_cadence.mjs
import { startEnv } from '../briefs/env.mjs'; import { launch, open as openPage, signIn, sleep } from '../briefs/browser.mjs';
let browser = null;
setTimeout(async () => { console.log('FAIL  time limit of 170 s exceeded'); try { await browser?.close(); } catch (_) {} process.exit(3); }, 170000).unref();
const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || d === '' ? '' : '  — ' + JSON.stringify(d).slice(0, 700)}`); };
const env = await startEnv();
const recent = new Date(Date.now() - 86400000).toISOString();
const prevWeek = new Date(Date.now() - 86400000 * 0).toISOString().slice(0, 10); // the finished Longs fill the current week
const old = (id, engine) => ({ id, engine, srvUid: 'u' + id, status: 'done', contentType: 'Long', contentFormat: 'long', isLong: true, isoDate: prevWeek, createdAt: 1790000000000 + id, name: engine + ' Long', autoCreated: true, reviewStatus: 'pending' });
await env.setSetting('srv_studio_v2_enabled', 'true');
await env.setSetting('srv_studio_v2_production', { enabled: true, format: 'long', formats: ['long', 'short'], dailyCap: 5, channelId: 'UC0nzWQX6AaUqlF5FozNpWPg' });
await env.setSetting('srv_studio_v2_mix', { enabled: true, channelId: 'UC0nzWQX6AaUqlF5FozNpWPg' });
await env.setSetting('srv_farsi_mix', { enabled: true, channelId: 'UCCUa5BLzGh2eRBoqqWBCK_g' });
await env.setSetting('mmm_finance_v118', { tasks: [old(224, 'SRV Farsi'), old(230, 'SRV English'), { id: 800, engine: 'NextWave', status: 'assigned', name: 'other business' }], debts: [{ n: 'private-marker' }], engineState: {} });
for (const [id, engine, task, vid] of [['pkg_224', 'SRV Farsi', 224, 'aaaaaaaaaaa'], ['pkg_230', 'SRV English', 230, 'bbbbbbbbbbb']]) {
  await env.insert('packages', { package_id: id, engine, task_id: String(task), full_package: JSON.stringify({ id, engine, taskId: task, srvTaskUid: 'u' + task, title: 'Song ' + task, generatedAt: recent, _srvYtLongId: vid, youtubeVideoId: vid, _srvLongVideoUrl: 'https://isolated.supabase.test/x.mp4', artist: 'Female', isTest: engine === 'SRV English', contentFormat: 'long', _srvLongDurationSec: 202 }) });
}
const read = async () => JSON.parse(await env.getSetting('mmm_finance_v118'));
browser = await launch();
const va = await openPage(browser, env, { width: 1280, height: 900 });
await signIn(va.page, 'operator');
await va.page.waitForFunction(() => (D.tasks || []).filter((t) => t.queueCycle).length >= 6, { timeout: 40000 }).catch(() => {});
await sleep(1500);
let s = await read();
const added = s.tasks.filter((t) => t.queueCycle);
check('after the VA signs in MMMOS holds the backlog Shorts, this month\'s two Mixes and the coming weekly cycles', ['SRV Farsi', 'SRV English'].every((e) => added.some((t) => t.engine === e && t.contentFormat === 'long') && added.some((t) => t.engine === e && t.cadenceShortSource) && added.some((t) => t.engine === e && t.contentFormat === 'mix')), added.map((t) => [t.id, t.engine, t.contentFormat, t.queueCycle]));
const rows = await va.page.evaluate(() => [].map.call(document.querySelectorAll('[data-music-queue] [data-queue-task]'), (r) => ({ id: r.getAttribute('data-queue-task'), t: r.innerText.replace(/\s+/g, ' ') })));
const expected = await va.page.evaluate(() => MMMCadence.ordered(D.tasks, { now: new Date() }).map((r) => String(r.task.id)));
check('the VA sees one production queue: ready work first, tasks waiting for their Long last, with the Open button', rows.length === expected.length && rows.map((r) => r.id).join() === expected.join() && /SRV Studio · Short of #230/.test(rows[0].t), { rows: rows.slice(0, 4), expected });
check('each business panel opens the first item of that queue', await va.page.evaluate(() => ['SRV English', 'SRV Farsi'].every((e) => document.getElementById('appScreen').innerText.includes(MMMCadence.nextActionable(D.tasks, e, { now: new Date() }).name))));
check('the VA copy still holds no other business and no finance data', await va.page.evaluate(() => (D.tasks || []).every((t) => t.engine === 'SRV Farsi' || t.engine === 'SRV English') && !JSON.stringify(D).includes('private-marker')));
await va.page.evaluate(async () => { await saveAppState(); }); await sleep(1500);
s = await read();
check('a later ordinary save keeps one copy of each task, the cleared review marks and everything else', new Set(s.tasks.map((t) => t.id)).size === s.tasks.length && s.tasks.filter((t) => t.queueCycle).length === added.length && s.tasks.filter((t) => t.engine !== 'NextWave' && t.reviewStatus === 'pending').length === 0 && s.tasks.some((t) => t.id === 800) && s.debts[0].n === 'private-marker', s.tasks.map((t) => [t.id, t.engine, t.reviewStatus]));
const shortOf230 = s.tasks.find((t) => t.engine === 'SRV English' && t.contentFormat === 'short' && t.cadenceShortOfTask === 230);
const open = async (id) => { await va.page.evaluate((i) => { renderTab('tasks'); openExec(String(i)); }, id); await sleep(5000); return await va.page.evaluate(() => document.getElementById('appScreen').innerText); };
let panel = await open(shortOf230.id);
check('a backlog Short offers exactly its own Long as the source', /Song 230/.test(panel) && !/Song 224/.test(panel) && !/not switched on/i.test(panel), panel.slice(0, 700));
check('the Short asks for the complete chorus or hook, up to 3 minutes', /complete chorus or principal hook/i.test(panel) && /15–180/.test(panel), panel.slice(0, 900));
const durs = await va.page.evaluate((i) => { const el = document.getElementById('srv2promo_dur_' + i); return el ? { min: el.min, max: el.max, step: el.step } : null; }, String(shortOf230.id));
check('the section can be set to a tenth of a second', durs && durs.min === '15' && durs.max === '180' && durs.step === '0.1', durs);
const paired = s.tasks.find((t) => t.engine === 'SRV Farsi' && t.contentFormat === 'short' && !t.cadenceShortSource && t.queueCycle);
panel = await open(paired.id);
check('a Short of next week says which Long it belongs to and offers no other source', new RegExp('belongs to Long #' + paired.cadenceShortOfTask).test(panel) && !/Song 224/.test(panel), panel.slice(0, 700));
const studioMix = s.tasks.find((t) => t.engine === 'SRV English' && t.contentFormat === 'mix');
panel = await open(studioMix.id);
check('the Studio December Mix task opens the Monthly Mix Builder and states the standard', /Monthly Mix Builder/i.test(panel) && /25–30 minutes/.test(panel) && /listens and accepts/.test(panel), panel.slice(0, 900));
await open(shortOf230.id); await va.page.evaluate(async () => { await saveAppState(); }); await sleep(1500);
s = await read();
check('opening Studio tasks never retires or closes the Mix or Short tasks', s.tasks.filter((t) => t.queueCycle && !t.cancelledAt && !t.srvRetired && t.status !== 'done').length === added.length, s.tasks.filter((t) => t.queueCycle).map((t) => [t.id, t.contentFormat, t.status, !!t.cancelledAt]));
const ceo = await openPage(browser, env, { width: 1280, height: 900 });
await signIn(ceo.page, 'ceo'); await sleep(2500); await ceo.page.evaluate(() => renderTab('tasks')); await sleep(2500);
const page = await ceo.page.evaluate(() => ({ text: document.getElementById('mainContent').innerText, buttons: [].map.call(document.querySelectorAll('#mainContent button'), (b) => b.innerText).join(' | '), maintenance: !!document.querySelector('[data-maintenance]') && !document.querySelector('[data-maintenance]').open }));
check('the CEO Tasks page shows the queue and no manual planning: no auto-assign, fill week, reset, review or discard, no calendar', /PRODUCTION QUEUE/.test(page.text) && !/AUTO-ASSIGN|Fill the week|Reset cadence|Mark all reviewed|Discard all|NEXT 14 DAYS|PUBLISH @|pending review/i.test(page.text + page.buttons), page.text.slice(0, 900));
check('protected maintenance is present but closed', page.maintenance, page);
s = await read();
check('opening MMMOS as CEO adds nothing twice', s.tasks.filter((t) => t.queueCycle).length === added.length && new Set(s.tasks.map((t) => t.id)).size === s.tasks.length, s.tasks.length);
check('no page errors', va.errors.length === 0 && ceo.errors.length === 0, va.errors.concat(ceo.errors));
await browser.close(); await env.stop();
console.log(`\n${R.filter(Boolean).length} passed, ${R.filter((x) => !x).length} failed`); process.exit(R.every(Boolean) ? 0 : 1);
