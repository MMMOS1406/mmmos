// SRV Studio standard — real page, real server, real renderer, isolated database and storage. No production, no network, test data only.
//   PUPPETEER_CORE=<dir> node tests/srv/e2e_studio_standard.mjs [--out dir]      (hard limit 170 s)
// Journey: the VA reviews a generated package, edits it, reloads, signs in again, picks a thumbnail image, approves and builds a real video;
// then the CEO sends an instruction from the homepage block to the VA Task Center and the VA reads it.
import fs from 'node:fs'; import path from 'node:path';
import { startEnv } from '../briefs/env.mjs'; import { launch, open, signIn, sleep } from '../briefs/browser.mjs';
import { finalizeSrvStudioV2Package } from '../../lib/srvStudioV2Music.mjs';
let browser = null;
setTimeout(async () => { console.log('FAIL  time limit of 170 s exceeded'); try { await browser?.close(); } catch (_) {} process.exit(3); }, 170000).unref();
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const OUT = arg('--out'); if (OUT) fs.mkdirSync(OUT, { recursive: true });
const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || !d ? '' : '  — ' + String(d).slice(0, 400)}`); };

const env = await startEnv();
const now = Date.now();
const task = { id: 300, engine: 'SRV English', status: 'assigned', contentType: 'Long', contentFormat: 'long', isLong: true, mood: 'Female — Emotional', createdAt: now - 60000, name: 'SRV English — Female — Emotional · Long' };
const uid = 'srve_' + task.createdAt + '_300';
await env.setSetting('srv_studio_v2_enabled', 'true');
await env.setSetting('srv_studio_v2_production', { enabled: true, format: 'long', dailyCap: 5, channelId: 'UC0nzWQX6AaUqlF5FozNpWPg' });
await env.setSetting('mmm_finance_v118', { tasks: [task], engineState: { 'SRV English': 'running' } });
const lyrics = '[Intro]\n\n[Verse 1]\nYou said my name too softly\nI kept it all the same\nWe never talk about it\nWe only dim the flame\n[Pre-Chorus]\nIf I ask you, will you stay\nOr only stay tonight\n[Chorus]\nStay in the silence\nStay in the silence with me\n[Verse 2]\nI learned the way you leave me\nA little at a time\nYou tell me not to worry\nI tell you I am fine\n[Pre-Chorus]\nIf I ask you, will you stay\nOr only stay tonight\n[Chorus]\nStay in the silence\nStay in the silence with me\n[Bridge]\nI will not ask forever\nI only ask for now\n[Final Chorus]\nStay in the silence\nStay in the silence with me\n[Outro]';
const { pkg } = finalizeSrvStudioV2Package({ title: 'Stay in the Silence', hook: 'Stay in the silence', lyrics, shortLyrics: 'Stay in the silence', bpm: 123 }, { isLong: true, mode: 'Female — Emotional' });
const P = 'pkg_900100';
Object.assign(pkg, { srvAvatar: { id: 'srv2-fm-05', assignedAt: new Date(now - 30000).toISOString(), by: 'rotation' }, id: P, taskId: 300, engine: 'SRV English', srvTaskUid: uid, generatedAt: new Date(now - 30000).toISOString(), contentType: 'Long' });
await env.insert('packages', { package_id: P, task_id: '300', engine: 'SRV English', title: pkg.title, full_package: JSON.stringify(pkg), generated_at: pkg.generatedAt });
const stored = async () => JSON.parse((await env.db.query('select full_package f from packages where package_id=$1', [P])).rows[0].f);

browser = await launch();
const field = (k) => 'srv2f_' + P + '_' + k;
const openTask = async (page) => {
  await page.waitForFunction(() => typeof _srvStudioV2On === 'function' && _srvStudioV2On() && (D.packages || []).some((p) => p.id === 'pkg_900100'), { timeout: 30000 });
  await page.evaluate(() => { renderTab('tasks'); openExec('300'); });
};
let va = await open(browser, env, { width: 1280, height: 900 });
await signIn(va.page, 'operator'); await va.page.waitForFunction(() => typeof _srvStudioV2On === 'function' && _srvStudioV2On(), { timeout: 30000 });
await openTask(va.page);
await va.page.evaluate(() => _srvEnglishV2SetStage('300', 'review')); await openTask(va.page);
await va.page.waitForSelector('#' + field('title'), { timeout: 20000 });
const val = (page, k) => page.evaluate((id) => (document.getElementById(id) || {}).value, field(k));
check('Review shows song name, hook, lyrics, Suno prompt and description as editable fields', (await Promise.all(['title', 'hook', 'lyrics', 'sunoPrompt', 'captionYT'].map((k) => val(va.page, k)))).every((v) => typeof v === 'string' && v.length > 0));
check('the description is the permanent standard text (no lyrics, no per-song essay)', (await val(va.page, 'captionYT')).startsWith('Welcome to SRV Studio — music for the moments') && !(await val(va.page, 'captionYT')).includes('You said my name'));
await va.page.waitForFunction((id) => /Title: Stay in the Silence — Emotional Deep House \| Night Drive\n/.test((document.getElementById(id) || {}).textContent || ''), { timeout: 15000 }, 'srv2prev_' + P).then(() => check('"What will publish" shows the formatted title automatically', true), async () => check('"What will publish" shows the formatted title automatically', false, await va.page.evaluate((id) => document.getElementById(id).textContent.slice(0, 200), 'srv2prev_' + P)));

// the VA rewrites a weak package
const setVal = (page, k, v) => page.evaluate((id, x) => { const e = document.getElementById(id); e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); }, field(k), v);
await setVal(va.page, 'title', 'Let the Silence Stay');
await setVal(va.page, 'lyrics', lyrics.replace(/Stay in the silence with me/g, 'Let the silence stay with me').replace(/Stay in the silence/g, 'Let the silence stay'));
await setVal(va.page, 'sunoPrompt', pkg.sunoPrompt + ', soft felt piano');
const saved = await va.page.evaluate((p) => _srvEnglishV2SaveAll(p, { awaitCaption: true }), P);
await sleep(1500);
let row = await stored();
check('the edits are saved and read back', saved === true && row.title === 'Let the Silence Stay' && /soft felt piano/.test(row.sunoPrompt) && /Let the silence stay/.test(row.lyrics));
check('nothing stale is left: hook, thumbnail text and hashtags follow the new version', /let the silence stay/i.test(row.hook) && !/stay in the silence/i.test(row.hook) && row.thumbnailText === 'Let the Silence Stay' && row.hashtags === '#deephouse #nightdrive #emotional #srvstudio', JSON.stringify([row.hook, row.thumbnailText, row.hashtags]));

await va.context.close(); va = await open(browser, env, { width: 1280, height: 900 });
await signIn(va.page, 'operator'); await openTask(va.page);
await va.page.waitForSelector('#' + field('title'), { timeout: 20000 });
check('after a fresh sign-in the revised package is shown', (await val(va.page, 'title')) === 'Let the Silence Stay' && /soft felt piano/.test(await val(va.page, 'sunoPrompt')) && /let the silence stay/i.test(await val(va.page, 'hook')), JSON.stringify([await val(va.page, 'title'), await val(va.page, 'hook'), await va.page.evaluate(() => [_srvEnglishV2GetStage('300'), document.querySelectorAll('[id^=srv2f_]').length])]));

// separate thumbnail image
const picked = await va.page.evaluate((p) => { const s = document.getElementById('srv2thumbsel_' + p); if (!s || s.options.length < 3) return null; const cur = (D.packages.find((x) => x.id === p).srvAvatar || {}).id; const o = [...s.options].find((x) => x.value && x.value !== cur); return o.value; }, P);
await va.page.evaluate((p, a) => _srvEnglishV2ChooseThumb('300', p, a), P, picked); await sleep(1200);
row = await stored();
check('a different thumbnail image can be chosen and is saved', !!picked && row.srvThumbAvatar && row.srvThumbAvatar.id === picked && row.srvAvatar.id !== picked, JSON.stringify([picked, row.srvThumbAvatar, row.srvAvatar]));

// approve and build a real (short) video with the real renderer
await va.page.evaluate((p) => _srvEnglishV2ApprovePackage('300', p), P); await sleep(2500);
check('Approve moves the package to Build', (await va.page.evaluate(() => _srvEnglishV2GetStage('300'))) === 'build', await va.page.evaluate((p) => (document.getElementById('srv2approve_st_' + p) || {}).textContent, P));
await va.page.evaluate((p) => {
  const sr = 44100, secs = 12, n = sr * secs, b = new DataView(new ArrayBuffer(44 + n * 2));
  const w = (o, s) => { for (let i = 0; i < s.length; i++) b.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, sr, true); b.setUint32(28, sr * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.sin(2 * Math.PI * 220 * i / sr) * 6000 * (1 + Math.sin(2 * Math.PI * 2 * i / sr)) / 2, true);
  _srvAudioData[p] = { file: new File([b.buffer], 'song.wav', { type: 'audio/wav' }) };
  _srvEnglishV2Build(p, '300');
}, P);
let stage = 'build';
for (let i = 0; i < 80 && stage !== 'approve'; i++) { await sleep(1000); stage = await va.page.evaluate(() => _srvEnglishV2GetStage('300')); }
row = await stored();
check('the video is built and the package records the current presentation', stage === 'approve' && row.srvRender && row.srvRender.standard === 'studio-clean-1', await va.page.evaluate((p) => (document.getElementById('srv-lc-build-status-' + p) || {}).textContent, P));
check('the thumbnail uses the chosen image and carries no wordmark or text', row.srvRender && row.srvRender.thumb.avatarId === picked && row.srvRender.thumb.wordmark === false && row.srvRender.thumb.titleText === null, JSON.stringify(row.srvRender && row.srvRender.thumb));
const take = (url, name) => { const key = decodeURIComponent(String(url).split('/storage/v1/object/public/')[1] || '').split('?')[0]; const o = env.store.get(key); if (o && OUT) fs.writeFileSync(path.join(OUT, name), o.body); return !!o; };
check('the video and thumbnail are in storage', row.srvRender && take(row._srvLongVideoUrl, 'studio-long.' + (row.srvRender.container || 'mp4')) && take(row._srvThumbUrl, 'studio-thumb.jpg'));
await va.page.waitForFunction((p) => /Title \(\d+\/100\): Let the Silence Stay — Emotional Deep House \| Night Drive/.test((document.getElementById('srv2meta_' + p) || {}).textContent || ''), { timeout: 15000 }, P).then(() => check('the pre-publish summary shows exactly the standard title and description', true), async () => check('the pre-publish summary shows exactly the standard title and description', false, await va.page.evaluate((p) => (document.getElementById('srv2meta_' + p) || {}).textContent, P)));

// CEO homepage block → VA Task Center → VA
const ceo = await open(browser, env, { width: 1280, height: 900 });
await signIn(ceo.page, 'ceo');
await ceo.page.evaluate(() => {
  const view = { working: ['Mixes hold viewers longest'], not_working: ['Long songs are rarely finished'], changes: [{ verb: 'Test', text: 'an earlier vocal entry' }], formats: { long: { views: 237, watch_hours: 5.2, avd_sec: 92 }, short: { views: 3995, watch_hours: 7.6, avd_sec: 18 }, mix: null }, freshness: { data_through: '2026-11-28' } };
  const box = document.createElement('div'); box.id = 'imp'; document.body.appendChild(box);
  const paint = () => { box.innerHTML = MMMImprove.block('srv_studio', view); }; MMMImprove.setRepaint(paint); paint(); window.__paint = paint;
});
await sleep(1500);
const boxText = () => ceo.page.evaluate(() => document.getElementById('imp').innerText);
check('homepage block: Shorts, Long songs and Mixes are shown separately, missing figures are called missing', /Shorts \(discovery\)/.test(await boxText()) && /5\.2 watch hours/.test(await boxText()) && /no Mix figures/.test(await boxText()));
check('each business has its own homepage block; Silk Road text never names SRV Studio (CEO order 2026-11-30)', await ceo.page.evaluate(() => { const f = MMMImprove.block('silk_road_voices', {}); return /data-va-improve="silk_road_voices"/.test(f) && !/SRV Studio/.test(f); }));
await ceo.page.evaluate(() => document.querySelector('#imp [data-va="prepare"]').click()); await sleep(300);
const draft = await ceo.page.evaluate(() => document.querySelector('#imp [data-va-f="draft"]').value);
check('the proposed instruction separates analytics from benchmark research and claims no cause', /channel analytics/.test(draft) && /Benchmark findings \(research, not our channel data\)/.test(draft) && /does not show that music, lyrics, thumbnails or visuals caused/.test(draft));
await ceo.page.evaluate(() => document.querySelector('#imp [data-va="send"]').click()); await sleep(800);
check('placeholder lines block sending', /placeholder/.test(await boxText()));
const text = draft.replace('- (add any, or delete this part)', '- The benchmark starts singing within 0:09-0:16.');
await ceo.page.evaluate((t) => { const e = document.querySelector('#imp [data-va-f="draft"]'); e.value = t; e.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#imp [data-va="send"]').click(); }, text);
await ceo.page.waitForFunction(() => /Approved and sent/.test(document.getElementById('imp').innerText), { timeout: 20000 }).then(() => check('the CEO approves and sends it', true), async () => check('the CEO approves and sends it', false, await boxText()));
const vaToken = await env.login('operator');
const got = (await env.api('creative_brief_active', { token: vaToken, role: 'operator', query: '&business=srv_studio' })).j.briefs;
check('the VA reads exactly the approved text, version 1, status Pending', got.length === 1 && got[0].instructions.general === text.trim() && got[0].version === 1 && got[0].status.state === 'pending', JSON.stringify(got).slice(0, 300));
await env.api('creative_brief_report', { method: 'POST', token: vaToken, role: 'operator', body: { business: 'srv_studio', brief_id: got[0].brief_id, version: 1, state: 'in_progress' } });
await ceo.page.evaluate((id) => { D.packages = (D.packages || []).concat([{ id: 'pkg_r', engine: 'SRV English', title: 'x', srvPublish: { title: 'Let the Silence Stay — Emotional Deep House | Night Drive', videoId: 'abcdefghijk', vaTasks: [{ briefId: id, version: 1 }] } }]); return MMMImprove.reload(); }, got[0].brief_id); await sleep(800); await ceo.page.evaluate(() => window.__paint());
check('the outcome returns to the CEO: status and the video produced under the instruction', /In Progress/.test(await boxText()) && /Let the Silence Stay — Emotional Deep House/.test(await boxText()) && /abcdefghijk/.test(await boxText()), await boxText());

check('no page errors', va.errors.length === 0 && ceo.errors.length === 0, va.errors.concat(ceo.errors).join(' | '));
check('nothing left the isolated environment (model, YouTube and other hosts refused)', !env.log.some((x) => /refused outbound.*(youtube|googleapis|anthropic)/.test(x)), env.log.filter((x) => /refused/.test(x)).join('; '));
await browser.close(); await env.stop();
const bad = R.filter((x) => !x).length; console.log(`\n${R.length} checks, ${bad} failed`); process.exit(bad ? 1 : 0);
