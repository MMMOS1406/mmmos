// Human operator capability (CEO order 2026-12-06, Part A): a person using MMMOS (the VA role, the same screens the AI VA uses) can reach the production lifecycle, preview approved Longs that are not
// public, choose a Short's start and end by hand, prepare a Short while its Long is only scheduled, open both Mix builders without an assigned Mix task, see the eligible songs, pick and order them, and
// never create a duplicate task. Real page, real server, isolated database and storage; YouTube is a stand-in. Nothing is uploaded.
//   PUPPETEER_CORE=<dir> CHROME_PATH=<chrome> node tests/srv/e2e_human_operator.mjs     (needs ffmpeg)
import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { startEnv } = await import(repo + '/tests/briefs/env.mjs'); const { launch, open, signIn, sleep } = await import(repo + '/tests/briefs/browser.mjs');
let browser = null; setTimeout(async () => { console.log('FAIL  time limit'); try { await browser?.close(); } catch (_) {} process.exit(3); }, 290000).unref();
const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || !d ? '' : '  — ' + JSON.stringify(d).slice(0, 700)}`); };
const CHS = 'UC0nzWQX6AaUqlF5FozNpWPg', CHF = 'UCCUa5BLzGh2eRBoqqWBCK_g', SB = 'https://isolated.supabase.test';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'human-op-')); const longFile = path.join(dir, 'long.webm');
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=black:s=160x90:r=5', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=130', '-shortest', '-c:v', 'libvpx', '-b:v', '20k', '-c:a', 'libopus', longFile], { timeout: 60000 });
const env = await startEnv(); const J = (b, status = 200, headers = {}) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', ...headers } });
const PUBLIC = new Set(); const base = globalThis.fetch; const iso = (s) => `PT${Math.floor(s / 60)}M${s % 60}S`;
globalThis.fetch = async (u, o = {}) => {
  const s = String(u && u.url ? u.url : u);
  if (s.includes('/rest/v1/youtube_connections')) { const ch = /channel_id=eq\.([A-Za-z0-9_-]+)/.exec(s); return J([{ channel_id: ch ? ch[1] : CHS, refresh_token: 'stand-in', access_token: 'x', scope: 'https://www.googleapis.com/auth/youtube.force-ssl' }]); }
  if (s.startsWith('https://oauth2.googleapis.com/token')) return J({ access_token: 'stand-in', expires_in: 3600 });
  if (s.includes('/youtube/v3/channels?part=contentDetails')) return J({ items: [{ id: CHF, contentDetails: { relatedPlaylists: { uploads: 'UUfarsi' } } }] });
  if (s.includes('/youtube/v3/playlistItems') && /playlistId=UUfarsi/.test(s)) return J({ items: [...PUBLIC].filter((i) => i.startsWith('FA')).map((i) => ({ contentDetails: { videoId: i } })) });
  if (s.includes('/youtube/v3/videos?')) { const ids = decodeURIComponent((/[?&]id=([^&]+)/.exec(s) || [])[1] || '').split(','); return J({ items: ids.filter(Boolean).map((id) => ({ id, snippet: { channelId: id.startsWith('FA') ? CHF : CHS, title: 't ' + id }, status: { privacyStatus: PUBLIC.has(id) ? 'public' : 'private', publishAt: PUBLIC.has(id) ? undefined : '2026-12-18T12:00:00Z' }, contentDetails: { duration: iso(200) } })) }); }
  if (s.startsWith('https://api.anthropic.com/')) return J({ content: [] });
  return base(u, o);
};
await env.db.query("insert into youtube_channels(channel_id,title,mmm_engine) values($1,'SRV Studio','SRV English'),($2,'Silk Road Voices','SRV Farsi')", [CHS, CHF]);
await env.setSetting('srv_studio_v2_enabled', 'true');
await env.setSetting('srv_studio_v2_production', { enabled: true, format: 'long', formats: ['long', 'short'], dailyCap: 5, channelId: CHS });
await env.setSetting('srv_studio_v2_mix', { enabled: true, channelId: CHS });
await env.setSetting('srv_farsi_mix', { enabled: true, channelId: CHF });
env.store.set('srv-assets/pkg_st243/long_1.webm', { body: fs.readFileSync(longFile), type: 'video/webm' }); env.store.set('srv-assets/pkg_fa245/long_1.webm', { body: fs.readFileSync(longFile), type: 'video/webm' });
const now = Date.now(), today = new Date().toISOString().slice(0, 10), url = (p) => SB + '/storage/v1/object/public/srv-assets/' + p;
const T = (id, engine, format, o = {}) => ({ id, engine, srvUid: (engine === 'SRV Farsi' ? 'srvf_' : 'srve_') + (now - 100000 + id) + '_' + id, status: 'assigned', contentType: format === 'long' ? 'Long' : 'Short', contentFormat: format, cadenceFormat: format, isLong: format === 'long', mood: engine === 'SRV Farsi' ? '' : 'Female — Emotional', createdAt: now - 100000 + id, isoDate: today, name: engine + ' ' + format + ' #' + id, autoCreated: true, reviewStatus: 'not_required', ...o });
const tasks = [
  T(243, 'SRV English', 'long', { status: 'done', updatedAt: new Date(now - 86400000).toISOString(), queueCycle: '2026-W50' }), T(244, 'SRV English', 'short', { cadenceShortOfTask: 243, queueCycle: '2026-W50', srvPromo: true, srvShortRequestedFrom: 243 }),
  T(245, 'SRV Farsi', 'long', { status: 'done', updatedAt: new Date(now - 86400000).toISOString(), queueCycle: '2026-W50' }), T(246, 'SRV Farsi', 'short', { cadenceShortOfTask: 245, queueCycle: '2026-W50' }),
];
const ins = async (p) => env.db.query('insert into packages(package_id,task_id,engine,title,content_type,full_package,generated_at) values($1,$2,$3,$4,$5,$6,$7)', [p.id, String(p.taskId || ''), p.engine, p.title, 'Long', JSON.stringify(p), p.generatedAt]);
// the approved Longs of tasks 243 and 245: uploaded, scheduled, NOT public
const stLong = { id: 'pkg_st243', engine: 'SRV English', taskId: 243, srvTaskUid: tasks[0].srvUid, title: "Don't Make It Easy", contentFormat: 'long', contentType: 'Long', generatedAt: new Date(now - 90000).toISOString(), _srvLongVideoUrl: url('pkg_st243/long_1.webm'), _srvAudioUrl: url('pkg_st243/long_1.webm'), srvRender: { width: 1920, height: 1080, durationSec: 130, audioDurationSec: 130 }, srvProduction: { youtubeVideoId: 'STscheduled' }, _srvYtLongId: 'STscheduled' };
const faLong = { id: 'pkg_fa245', engine: 'SRV Farsi', taskId: 245, srvTaskUid: tasks[2].srvUid, title: 'نگو فقط دوستیم', titleFinglish: 'Nagoo Faghat Doostim', artist: 'Female', contentType: 'Long', contentFormat: 'long', generatedAt: new Date(now - 90000).toISOString(), _srvLongVideoUrl: url('pkg_fa245/long_1.webm'), _srvLongDurationSec: 130, _srvYtLongId: 'FAscheduled', youtubeVideoId: 'FAscheduled', srvPublish: { videoId: 'FAscheduled', kind: 'long' } };
await ins(stLong); await ins(faLong);
// three published (public) songs of each business, for the Mix catalogs
for (let i = 1; i <= 3; i++) {
  const sid = 'ST' + String(i).padStart(9, 'p'), fid = 'FA' + String(i).padStart(9, 'p'); PUBLIC.add(sid); PUBLIC.add(fid);
  env.store.set(`srv-assets/pkg_stp${i}/long_1.webm`, { body: fs.readFileSync(longFile), type: 'video/webm' }); env.store.set(`srv-assets/pkg_fap${i}/long_1.webm`, { body: fs.readFileSync(longFile), type: 'video/webm' });
  await ins({ id: 'pkg_stp' + i, engine: 'SRV English', taskId: 700 + i, srvTaskUid: 'srve_x' + i, title: 'Studio Song ' + i, contentFormat: 'long', contentType: 'Long', generatedAt: new Date(now - 1e7 - i * 1e5).toISOString(), _srvLongVideoUrl: url(`pkg_stp${i}/long_1.webm`), srvRender: { width: 1920, height: 1080, durationSec: 200, audioDurationSec: 200 }, srvProduction: { youtubeVideoId: sid } });
  await ins({ id: 'pkg_fap' + i, engine: 'SRV Farsi', taskId: 800 + i, srvTaskUid: 'srvf_x' + i, title: 'آهنگ ' + ['اول', 'دوم', 'سوم'][i - 1], titleFinglish: 'Ahang ' + ['Avval', 'Dovvom', 'Sevvom'][i - 1], artist: 'Female', contentType: 'Long', contentFormat: 'long', generatedAt: new Date(now - 1e7 - i * 1e5).toISOString(), _srvLongVideoUrl: url(`pkg_fap${i}/long_1.webm`), _srvLongDurationSec: 200, _srvYtLongId: fid, youtubeVideoId: fid });
}
await env.setSetting('mmm_finance_v118', { tasks, engineState: {} });
browser = await launch(); const va = await open(browser, env, { width: 1280, height: 900 }); const page = va.page;
await signIn(page, 'operator');
await page.evaluate(() => { window.__alerts = []; window.alert = (m) => window.__alerts.push(String(m)); window.confirm = () => true; });
await page.waitForFunction(() => window.SRVF && window.MMMCadence && (D.tasks || []).some((t) => t.id === 244) && (D.packages || []).some((p) => p.id === 'pkg_fa245'), { timeout: 40000 });
// keep the seeded situation only (the server also adds next week's tasks when the VA signs in)
await page.evaluate((keep) => { D.tasks = D.tasks.filter((t) => keep.includes(t.id)); renderTab('tasks'); }, tasks.map((t) => t.id)); await sleep(1200);
const rows = await page.evaluate(() => [].map.call(document.querySelectorAll('[data-music-queue] [data-queue-task]'), (r) => ({ id: r.getAttribute('data-queue-task'), st: r.getAttribute('data-queue-state'), btn: (r.querySelector('button') || {}).innerText })));
check('both deferred Shorts (#244 Studio, #246 Silk Road) are in the queue as DEFERRED and each has a View button: a person can open them', ['244', '246'].every((id) => rows.some((r) => r.id === id && r.st === 'deferred' && r.btn === 'View')), rows);

/* ── SRV Studio ── */
await page.evaluate(() => openExec('244')); await sleep(2500);
for (let i = 0; i < 20; i++) { if (await page.evaluate(() => !!document.getElementById('srv2promo_long_244'))) break; await sleep(700); }
const st1 = await page.evaluate(() => ({ select: !!document.getElementById('srv2promo_long_244'), opts: [...(document.getElementById('srv2promo_long_244') || { options: [] }).options].map((o) => o.text), audio: (document.getElementById('srv2promo_audio_244') || {}).src || '', start: !!document.getElementById('srv2promo_start_244'), dur: !!document.getElementById('srv2promo_dur_244'), text: document.getElementById('mainContent').innerText.slice(0, 400) }));
check('Studio: the deferred Short opens at Generate and offers its own Long, which is uploaded and scheduled, not public, so a person can prepare it early', st1.select && st1.opts.length === 1 && /Don't Make It Easy/.test(st1.opts[0]) && st1.start && st1.dur, st1);
check('Studio: the approved Long can be previewed (an audio source is attached to the section chooser)', /long_1\.webm/.test(st1.audio), st1.audio);
await page.evaluate(() => { _srvEnglishV2PromoSet('244', 'startSec', '41.7'); _srvEnglishV2PromoSet('244', 'durationSec', '28.3'); }); await sleep(500);
const st2 = await page.evaluate(() => ({ sel: _srvEnglishV2PromoSel['244'], range: (document.getElementById('srv2promo_range_244') || {}).innerText }));
check('Studio: the person chooses the start and the length by hand, to a tenth of a second (41.7 s for 28.3 s → 0:42 – 1:10)', st2.sel && st2.sel.startSec === 41.7 && st2.sel.durationSec === 28.3 && /0:42 – 1:10/.test(st2.range), st2);
const st3 = await page.evaluate(() => ({ create: typeof _srvEnglishV2CreatePromo === 'function' || typeof _srvEnglishV2PromoCreate === 'function' || typeof _srvEnglishV2PromoBuild === 'function', btn: [...document.querySelectorAll('#mainContent button')].map((b) => b.innerText.trim()).filter((t) => /Short|Review|Build|Create|Cut/i.test(t)).slice(0, 6) }));
check('Studio: a button continues to Review and Build from the chosen section', st3.btn.length > 0, st3);
// Mix builder with no Studio Mix task in the queue
const noMixTask = await page.evaluate(() => !(D.tasks || []).some((t) => t.engine === 'SRV English' && MMMCadence.formatOf(t) === 'mix'));
await page.evaluate(() => { renderTab('tasks'); }); await sleep(800);
const mixBtn = await page.evaluate(() => { const all = [...document.querySelectorAll('button')].map((b) => b.getAttribute('onclick') || ''); return all.some((o) => /_srvEnglishV2MixOpen/.test(o)); });
await page.evaluate(() => _srvEnglishV2MixOpen());
await page.waitForSelector('#srv2-mix-overlay #mx-month', { timeout: 25000 }).catch(() => {}); await sleep(2500);
const mx = await page.evaluate(() => ({ month: (document.getElementById('mx-month') || {}).value, rows: [...document.querySelectorAll('#srv2-mix-overlay table.mx-t')[0] ? document.querySelectorAll('#srv2-mix-overlay table.mx-t')[0].querySelectorAll('tr[data-state]') : []].map((r) => ({ st: r.getAttribute('data-state'), t: r.innerText.replace(/\s+/g, ' ').slice(0, 90), pick: !!r.querySelector('[data-pick]') })) }));
check('Studio: with NO Mix task assigned, the Mix builder still opens (month field present)', noMixTask && !!mx.month, { noMixTask, mx });
check('Studio: every song is listed; the three public songs are READY and can be picked; the scheduled Long is shown as private/unpublished and cannot be picked', mx.rows.filter((r) => r.st === 'ready' && r.pick).length === 3 && mx.rows.some((r) => r.st === 'private' && !r.pick && /Don't Make It Easy/.test(r.t)), mx.rows);
await page.evaluate(() => { for (const id of ['pkg_stp3', 'pkg_stp1']) { const c = document.querySelector(`#srv2-mix-overlay [data-pick="${id}"]`); if (c) { c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); } } }); await sleep(1500);
const ord1 = await page.evaluate(() => [...document.querySelectorAll('#srv2-mix-overlay [data-up]')].length ? [...document.querySelectorAll('#srv2-mix-overlay table.mx-t')[1].querySelectorAll('tr')].slice(1).map((r) => r.children[2].innerText) : []);
await page.evaluate(() => { const d = document.querySelector('#srv2-mix-overlay [data-down="0"]'); if (d) d.click(); }); await sleep(1000);
const ord2 = await page.evaluate(() => [...document.querySelectorAll('#srv2-mix-overlay table.mx-t')[1].querySelectorAll('tr')].slice(1).map((r) => r.children[2].innerText));
const buildBtn = await page.evaluate(() => { const b = document.getElementById('mx-build'); return b ? { present: true, disabled: b.disabled } : { present: false }; });
check('Studio: the person picks songs (any two), arranges them (↑↓ changes the order) and the Build button is enabled', ord1.length === 2 && ord2.length === 2 && ord1[0] !== ord2[0] && ord1[0] === ord2[1] && buildBtn.present && !buildBtn.disabled, { ord1, ord2, buildBtn });
await page.evaluate(() => { window.__auds = []; const A = window.Audio; window.Audio = function () { const a = new A(); window.__auds.push(a); return a; }; });
await page.evaluate(() => { const b = document.querySelector('#srv2-mix-overlay [data-play="pkg_stp2"]'); if (b) b.click(); }); await sleep(2500);
const songPrev = await page.evaluate(() => ({ btns: document.querySelectorAll('#srv2-mix-overlay [data-play]').length, played: (window.__auds || []).map((a) => ({ src: a.src.slice(-30), paused: a.paused, t: +a.currentTime.toFixed(2) })) }));
check('Studio: a person can LISTEN to an eligible song in the Mix builder before picking it (play control on every ready song; the song really plays)', songPrev.btns === 3 && songPrev.played.length === 1 && /pkg_stp2/.test(songPrev.played[0].src) && !songPrev.played[0].paused && songPrev.played[0].t > 0.3, songPrev);
await page.evaluate(() => { const c = document.getElementById('mx-close'); if (c) c.click(); }); await sleep(500);

/* ── Silk Road Voices ── */
await page.evaluate(() => openExec('246')); await sleep(2500);
for (let i = 0; i < 25; i++) { if (await page.evaluate(() => !!document.getElementById('srvf-short-long-246'))) break; await sleep(700); }
const fa1 = await page.evaluate(() => ({ select: !!document.getElementById('srvf-short-long-246'), opts: [...(document.getElementById('srvf-short-long-246') || { options: [] }).options].map((o) => o.text), audio: (document.getElementById('srvf-short-audio-246') || {}).src || '', start: !!document.getElementById('srvf-short-start-246'), dur: !!document.getElementById('srvf-short-dur-246'), gen: !!document.getElementById('srvf-gen-246') }));
check('Silk Road: the deferred Short opens and offers its own Long (uploaded, scheduled, not public); no Generate, no new song', fa1.select && fa1.opts.length >= 1 && /دوستیم|Doostim/.test(fa1.opts.join(' ')) && !fa1.gen && fa1.start && fa1.dur, fa1);
check('Silk Road: the approved Long can be previewed (audio source attached)', /long_1\.webm/.test(fa1.audio), fa1.audio);
await sleep(2500);
await page.evaluate(() => { _srvFarsiShortSet('246', 'startSec', 41.7); _srvFarsiShortSet('246', 'durationSec', 28.3); }); await sleep(600);
const fa2 = await page.evaluate(() => ({ sel: _srvFarsiShortSel['246'], range: (document.getElementById('srvf-short-range-246') || {}).innerText, mode: (document.getElementById('srvf-short-mode-246') || {}).textContent }));
check('Silk Road: the person chooses start and length by hand to a tenth of a second (MANUAL mode)', fa2.sel && Math.abs(fa2.sel.startSec - 41.7) < 0.01 && Math.abs((fa2.sel.durationSec || fa2.sel.dur) - 28.3) < 0.01 && /MANUAL/i.test(fa2.mode || ''), fa2);
await page.evaluate(() => _srvFarsiCreateShortFromLong('246'));
for (let i = 0; i < 15; i++) { await sleep(700); if ((await page.evaluate(() => _srvFarsiGetStage('246'))) === 'review') break; }
const fa3 = await page.evaluate(() => { const p = _srvFarsiPkgForTask(_srvFarsiTaskById('246')) || {}; return { stage: _srvFarsiGetStage('246'), longOf: p.srvShortOf && p.srvShortOf.longPkgId, sec: p.srvShortOf && p.srvShortOf.startSec }; });
check('Silk Road: the Short is prepared (moves to Review) from the scheduled Long with the chosen section', fa3.stage === 'review' && fa3.longOf === 'pkg_fa245' && Math.abs(fa3.sec - 41.7) < 0.2, fa3);
// Mix without an assigned Mix task: the format bar creates one, once
const before = await page.evaluate(() => D.tasks.length);
await page.evaluate(() => openExec('245')); await sleep(1500);
const bar = await page.evaluate(() => [...document.querySelectorAll('[data-srvf-format]')].map((b) => b.getAttribute('data-srvf-format')));
await page.evaluate(() => _srvFarsiOpenFormat('245', 'mix')); await sleep(2500);
const mixTask = await page.evaluate(() => (D.tasks || []).filter((t) => t.engine === 'SRV Farsi' && MMMCadence.formatOf(t) === 'mix' && MMMCadence.isOpen(t)).map((t) => ({ id: t.id, auto: t.autoCreated, why: t.assignmentReason })));
await page.evaluate(() => _srvFarsiOpenFormat('245', 'long')); await sleep(800); await page.evaluate(() => openExec('245')); await sleep(800);
await page.evaluate(() => _srvFarsiOpenFormat('245', 'mix')); await sleep(1500);
const mixTask2 = await page.evaluate(() => (D.tasks || []).filter((t) => t.engine === 'SRV Farsi' && MMMCadence.formatOf(t) === 'mix' && MMMCadence.isOpen(t)).length);
check('Silk Road: with no Mix task assigned, a person can open the Mix from any task (format bar offers Long, Short, Mix) and exactly ONE [requested] Mix task is made; asking again opens the same one', bar.includes('mix') && mixTask.length === 1 && mixTask[0].auto === false && /requested/.test(mixTask[0].why) && mixTask2 === 1, { bar, mixTask, mixTask2, before });
await page.evaluate((id) => openExec(String(id)), mixTask[0] && mixTask[0].id);
for (let i = 0; i < 30; i++) { await sleep(800); if (await page.evaluate(() => !!document.querySelector('[data-mix-host], .fmx'))) break; }
await sleep(3500);
const fm = await page.evaluate(() => { const r = document.querySelector('.fmx'); return { host: !!r, text: r ? r.innerText.replace(/\s+/g, ' ').slice(0, 500) : document.getElementById('mainContent').innerText.slice(0, 300), songs: r ? r.querySelectorAll('.song').length : 0, checks: r ? r.querySelectorAll('.song input[type=checkbox], .song [data-pick]').length : 0, play: r ? [...r.querySelectorAll('button')].filter((b) => /▶|play|preview|listen/i.test(b.innerText + b.getAttribute('title'))).length : 0, audio: r ? r.querySelectorAll('audio').length : 0 }; });
check('Silk Road: the Mix builder shows the published female songs of the business so a person can choose them', fm.host && fm.songs >= 3, fm);
await page.evaluate(() => { window.__auds.length = 0; });  // the Audio recorder installed for the Studio check is still in place
const fmPlay = await page.evaluate(() => [...document.querySelectorAll('.fmx [data-play]')].length);
await page.evaluate(() => { const b = document.querySelector('.fmx [data-play]'); if (b) b.click(); }); await sleep(2500);
const fp = await page.evaluate(() => ({ played: (window.__auds || []).map((a) => ({ src: a.src.slice(-30), paused: a.paused, t: +a.currentTime.toFixed(2) })) }));
check('Silk Road: a person can LISTEN to an eligible song in the Mix builder before adding it (play control on every ready song; the song really plays)', fmPlay === 3 && fp.played.length === 1 && /long_1\.webm/.test(fp.played[0].src) && !fp.played[0].paused && fp.played[0].t > 0.3, { fmPlay, fp });
// no duplicates anywhere
const dup = await page.evaluate(() => { const c = {}; (D.tasks || []).forEach((t) => { const k = t.engine + '#' + t.id; c[k] = (c[k] || 0) + 1; }); const p = {}; (D.packages || []).forEach((x) => { p[x.id] = (p[x.id] || 0) + 1; }); return { tasks: Object.entries(c).filter(([, n]) => n > 1), pkgs: Object.entries(p).filter(([, n]) => n > 1), shorts: (D.tasks || []).filter((t) => MMMCadence.formatOf(t) === 'short').length }; });
check('manual work created no duplicate task or package, and no second Short task for either Long', dup.tasks.length === 0 && dup.pkgs.length === 0 && dup.shorts === 2, dup);
const uploads = await page.evaluate(() => (D.packages || []).filter((p) => p.srvVa && p.srvVa.uploadedAt).length); check('nothing was uploaded', uploads === 0);
check('no page errors', va.errors.length === 0, va.errors);
await browser.close(); await env.stop?.();
const f = R.filter((x) => !x).length; console.log(`\n${R.length - f} passed, ${f} failed`); process.exit(f ? 1 : 0);
