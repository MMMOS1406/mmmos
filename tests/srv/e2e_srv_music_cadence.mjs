// The VA signs in and the week's music tasks are there, without anyone else opening the app (CEO order 2026-12-05).
// Real browser, real page, real server, real database function (isolated environment). No production, no network.
//   PUPPETEER_CORE=<dir> CHROME_PATH=<chrome> node tests/srv/e2e_srv_music_cadence.mjs
import { startEnv } from '../briefs/env.mjs'; import { launch, open, signIn, sleep } from '../briefs/browser.mjs';
let browser = null;
setTimeout(async () => { console.log('FAIL  time limit of 150 s exceeded'); try { await browser?.close(); } catch (_) {} process.exit(3); }, 150000).unref();
const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || d === '' ? '' : '  — ' + JSON.stringify(d).slice(0, 500)}`); };
const env = await startEnv();
const recent = new Date(Date.now() - 86400000).toISOString();
const old = (id, engine) => ({ id, engine, srvUid: 'u' + id, status: 'done', contentType: 'Long', contentFormat: 'long', isLong: true, isoDate: '2026-11-02', createdAt: 1790000000000 + id, name: engine + ' Long' });
await env.setSetting('srv_studio_v2_enabled', 'true');
await env.setSetting('srv_studio_v2_production', { enabled: true, format: 'long', formats: ['long', 'short'], dailyCap: 5, channelId: 'UC0nzWQX6AaUqlF5FozNpWPg' });
await env.setSetting('mmm_finance_v118', { tasks: [old(224, 'SRV Farsi'), old(230, 'SRV English'), { id: 800, engine: 'NextWave', status: 'assigned', name: 'other business' }], debts: [{ n: 'private-marker' }], engineState: {} });
for (const [id, engine, task, vid] of [['pkg_224', 'SRV Farsi', 224, 'aaaaaaaaaaa'], ['pkg_230', 'SRV English', 230, 'bbbbbbbbbbb']]) {
  await env.insert('packages', { package_id: id, engine, task_id: String(task), full_package: JSON.stringify({ id, engine, taskId: task, srvTaskUid: 'u' + task, title: 'Song ' + task, generatedAt: recent, _srvYtLongId: vid, youtubeVideoId: vid, _srvLongVideoUrl: 'https://isolated.supabase.test/x.mp4', artist: 'Female', isTest: engine === 'SRV English', contentFormat: 'long', _srvLongDurationSec: 202 }) });
}
const read = async () => JSON.parse(await env.getSetting('mmm_finance_v118'));
browser = await launch();
const va = await open(browser, env, { width: 1280, height: 900 });
await signIn(va.page, 'operator');
await va.page.waitForFunction(() => (D.tasks || []).filter((t) => t.autoCreated && t.cadencePeriod).length >= 4, { timeout: 30000 }).catch(() => {});
const mine = await va.page.evaluate(() => (D.tasks || []).filter((t) => t.cadencePeriod).map((t) => ({ id: t.id, engine: t.engine, f: t.contentFormat, src: t.cadenceShortSource || null })));
check('after the VA signs in, the week has a Long and a Short in both music businesses', mine.length === 4 && ['SRV Farsi', 'SRV English'].every((e) => ['long', 'short'].every((f) => mine.some((t) => t.engine === e && t.f === f))), mine);
await sleep(1500);
const text = await va.page.evaluate(() => document.getElementById('appScreen').innerText);
check('they are on the operator screen without a reload', /SILK ROAD VOICES/i.test(text) && !/Nothing due now/i.test(text.split(/SILK ROAD VOICES/i)[1].slice(0, 200)), text.slice(0, 600));
check('the VA copy still holds no other business and no finance data', await va.page.evaluate(() => (D.tasks || []).every((t) => t.engine === 'SRV Farsi' || t.engine === 'SRV English') && !JSON.stringify(D).includes('private-marker')));
await va.page.evaluate(async () => { await saveAppState(); }); await sleep(1500);
let s = await read();
check('a later ordinary save by the VA keeps one copy of each task and leaves everything else in place', s.tasks.filter((t) => t.cadencePeriod).length === 4 && s.tasks.some((t) => t.engine === 'NextWave') && s.debts[0].n === 'private-marker', s.tasks.map((t) => [t.id, t.engine]));
check('the new numbers do not repeat any task number in the company', new Set(s.tasks.map((t) => t.id)).size === s.tasks.length, s.tasks.map((t) => t.id));
const va2 = await open(browser, env, { width: 390, height: 844 }); await signIn(va2.page, 'operator'); await sleep(3000);
s = await read();
check('a second session adds nothing', s.tasks.filter((t) => t.cadencePeriod).length === 4, s.tasks.length);
check('the Studio Short task is a separate promotional Short of the newest Long, and the Studio Long is untouched', s.tasks.some((t) => t.engine === 'SRV English' && t.srvPromo === true && t.srvShortRequestedFrom === 230 && t.cadenceShortSource === 'pkg_230') && s.tasks.find((t) => t.id === 230).status === 'done');
const opened = async (engine) => { const id = s.tasks.find((t) => t.engine === engine && t.contentFormat === 'short' && t.cadencePeriod).id; await va.page.evaluate((i) => { renderTab('tasks'); openExec(String(i)); }, id); await sleep(5000); return await va.page.evaluate(() => document.getElementById('appScreen').innerText); };
let panel = await opened('SRV English');
check('the Studio Short task offers its Long as the source', /Song 230/.test(panel) && !/not switched on/i.test(panel), panel.slice(0, 700));
panel = await opened('SRV Farsi');
check('the Silk Road Short task offers its Long as the source', /Song 224/.test(panel), panel.slice(0, 700));
check('no page errors', va.errors.length === 0 && va2.errors.length === 0, va.errors.concat(va2.errors));
await browser.close(); await env.stop();
console.log(`\n${R.filter(Boolean).length} passed, ${R.filter((x) => !x).length} failed`); process.exit(R.every(Boolean) ? 0 : 1);
