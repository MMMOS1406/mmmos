// Silk Road Voices Short (CEO order 2026-11-30): its own task, cut from a published Long, no new song; Build -> private upload -> Done.
// Isolated: real page, real server, real database engine; the published Long is a synthetic file and YouTube a stand-in.
// Run: node tests/srv/e2e_silk_road_short.mjs   (needs ffmpeg; set PUPPETEER_CORE)
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { startEnv } = await import(repo + '/tests/briefs/env.mjs');
const { launch, open, signIn, sleep } = await import(repo + '/tests/briefs/browser.mjs');
let browser = null;
setTimeout(async () => { console.log('FAIL  time limit'); try { await browser?.close(); } catch (_) {} process.exit(3); }, 170000).unref();
const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || !d ? '' : '  — ' + String(d).slice(0, 600)}`); };

const CH = 'UCCUa5BLzGh2eRBoqqWBCK_g', SB = 'https://isolated.supabase.test';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'srvf-short-'));
const longFile = path.join(dir, 'long.webm');
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=black:s=160x90:r=5', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=130', '-shortest', '-c:v', 'libvpx', '-b:v', '20k', '-c:a', 'libopus', longFile], { timeout: 60000 });

const env = await startEnv();
const J = (b, status = 200, headers = {}) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', ...headers } });
const YT = { meta: null, items: [], uploads: 0, model: 0 };
const base = globalThis.fetch;
globalThis.fetch = async (u, o = {}) => {
  const s = String(u && u.url ? u.url : u);
  if (s.startsWith('https://api.anthropic.com/')) { YT.model++; return J({ content: [] }); }
  if (s.includes('/rest/v1/youtube_connections')) return J([{ channel_id: CH, refresh_token: 'stand-in', access_token: 'x', scope: 'https://www.googleapis.com/auth/youtube.force-ssl' }]);
  if (s.startsWith('https://oauth2.googleapis.com/token')) return J({ access_token: 'stand-in', expires_in: 3600 });
  if (s.startsWith('https://www.googleapis.com/upload/youtube/v3/videos')) { YT.meta = JSON.parse(o.body); return J({}, 200, { location: 'https://upload.stand-in.test/s' }); }
  if (s.startsWith('https://upload.stand-in.test/')) { YT.uploads++; return J({ id: 'silkShortV1', status: { privacyStatus: 'private' }, snippet: { channelId: CH } }); }
  if (s.includes('/thumbnails/set')) return J({ items: [] });
  if (s.includes('/youtube/v3/playlistItems')) { if ((o.method || 'GET') === 'POST') { YT.items.push(JSON.parse(o.body).snippet.playlistId); return J({ id: 'item1' }); } return J({ items: [] }); }
  if (s.includes('/youtube/v3/playlists?')) return J({ items: [] });
  if (s.includes('/youtube/v3/videos?')) return J({ items: [{ id: 'silkShortV1', snippet: { channelId: CH, title: YT.meta.snippet.title, description: YT.meta.snippet.description, tags: YT.meta.snippet.tags, categoryId: '10' }, status: { privacyStatus: 'private', selfDeclaredMadeForKids: false, containsSyntheticMedia: true } }] });
  return base(u, o);
};

const now = Date.now(), today = new Date().toISOString().slice(0, 10);
env.store.set('srv-assets/pkg_long1/long_1.webm', { body: fs.readFileSync(longFile), type: 'video/webm' });
await env.db.query("insert into youtube_channels(channel_id,title,mmm_engine) values($1,'Silk Road Voices','SRV Farsi')", [CH]);
const longPkg = { id: 'pkg_long1', engine: 'SRV Farsi', taskId: 290, srvTaskUid: 'srvf_' + (now - 100000) + '_290', title: 'بمون کنارم', titleFinglish: 'Bemoon Kenaram', lyrics: '[Verse 1]\nبمون کنارم امشب', artist: 'Female', vocal: 'female', contentType: 'Long', contentFormat: 'long', generatedAt: new Date(now - 90000).toISOString(),
  _srvLongVideoUrl: SB + '/storage/v1/object/public/srv-assets/pkg_long1/long_1.webm', _srvLongDurationSec: 130, _srvYtLongId: 'LongVideo01', youtubeVideoId: 'LongVideo01', srvPublish: { videoId: 'LongVideo01', kind: 'long' }, srvRender: { standard: 'silk-road-2' } };
await env.db.query('insert into packages(package_id,task_id,engine,title,content_type,full_package,generated_at) values($1,$2,$3,$4,$5,$6,$7)', ['pkg_long1', '290', 'SRV Farsi', longPkg.title, 'Long', JSON.stringify(longPkg), longPkg.generatedAt]);
const longTask = { id: 290, engine: 'SRV Farsi', status: 'done', contentType: 'Long', contentFormat: 'long', isLong: true, mood: '', createdAt: now - 100000, isoDate: today, name: 'SRV Farsi — Long (auto)', srvUid: longPkg.srvTaskUid };
await env.setSetting('mmm_finance_v118', { tasks: [longTask, { id: 301, engine: 'SRV Farsi', status: 'assigned', contentType: 'Short', contentFormat: 'short', isLong: false, mood: '', createdAt: now - 500, isoDate: today, name: 'SRV Farsi — Short (auto)', cadenceFormat: 'short' }], engineState: {} });

browser = await launch();
const va = await open(browser, env, { width: 1280, height: 900 });
const page = va.page;
await signIn(page, 'operator');
await page.evaluate(() => { window.__alerts = []; window.alert = (m) => window.__alerts.push(String(m)); window.confirm = () => true; });
await page.waitForFunction(() => window.SRVF && window.MMMCadence && (D.tasks || []).some((t) => t.id === 301) && (D.packages || []).some((p) => p.id === 'pkg_long1'), { timeout: 30000 });
await page.evaluate(() => { renderTab('tasks'); openExec('301'); });
for (let i = 0; i < 20; i++) { await sleep(700); if (await page.evaluate(() => !!document.getElementById('srvf-short-long-301'))) break; }
check('Short offers the published Long as its source; no Generate button, no MP3', await page.evaluate(() => !!document.getElementById('srvf-short-long-301') && !document.getElementById('srvf-gen-301') && !document.querySelector('input[type=file][id^="srv-farsi-mp3"]')));
await sleep(2500);
await page.evaluate(() => { _srvFarsiShortSet('301', 'startSec', 40); });
await sleep(600);
await page.evaluate(() => _srvFarsiCreateShortFromLong('301'));
for (let i = 0; i < 15; i++) { await sleep(700); if ((await page.evaluate(() => _srvFarsiGetStage('301'))) === 'review') break; }
const P = await page.evaluate(() => (_srvFarsiPkgForTask(_srvFarsiTaskById('301')) || {}).id || '');
check('the Short is its own package on its own task, copied from the Long', !!P && P !== 'pkg_long1' && (await page.evaluate((p) => { const x = _srvfPkgById(p); return x.srvShortOf.longPkgId === 'pkg_long1' && x.title === 'بمون کنارم' && x.artist === 'Female'; }, P)), await page.evaluate(() => (document.getElementById('srvf-short-st-301') || {}).textContent));
await sleep(800);
await page.evaluate(() => _srvFarsiApprovePackage('301')); await sleep(1500);
check('Review -> Build without a listening step (the audio is the published Long\'s)', (await page.evaluate(() => _srvFarsiGetStage('301'))) === 'build' && (await page.evaluate((p) => !document.getElementById('srv-farsi-build-btn-' + p).disabled, P)));
await page.evaluate((p) => { _srvFarsiBuildTrigger(p, '301'); }, P);
for (let i = 0; i < 80; i++) { await sleep(1000); if ((await page.evaluate(() => _srvFarsiGetStage('301'))) === 'approve') break; }
check('Build cuts the section and renders the vertical Short', (await page.evaluate(() => _srvFarsiGetStage('301'))) === 'approve', await page.evaluate((p) => (document.getElementById('srv-farsi-build-status-' + p) || {}).textContent, P));
await page.evaluate(async (p) => { const x = _srvfPkgById(p); const fix = (u) => u && u.replace(location.origin + '/__sb', 'https://isolated.supabase.test'); x._srvShortVideoUrl = fix(x._srvShortVideoUrl); const blob = await (await fetch(x._srvThumbDataUrl)).blob(); x._srvThumbUrl = fix(await _srvUploadToStorage(p, new File([blob], 'thumb.jpg', { type: 'image/jpeg' }), 'thumb')); delete x._srvThumbDataUrl; await savePackageToSupabase(x); await _srvFarsiApproveAndPublish(p, '301'); }, P);
for (let i = 0; i < 40; i++) { await sleep(1000); if ((await page.evaluate(() => _srvFarsiGetStage('301'))) === 'done') break; }
const m = YT.meta || { snippet: {}, status: {} };
check('private upload with the teaser title, link to the Long, Shorts playlist', YT.uploads === 1 && m.snippet.title === 'بمون کنارم | تیزر آهنگ جدید | Silk Road Voices #Shorts' && m.snippet.description.includes('https://youtu.be/LongVideo01') && m.status.privacyStatus === 'private' && !m.status.publishAt && YT.items.join() === 'PL64rNOGmVdtIM7hfzvb6U9yNPZncyf7Bh', JSON.stringify([YT.uploads, m.snippet.title, YT.items, await page.evaluate((p) => (document.getElementById('srv-farsi-publish-status-' + p) || {}).textContent, P)]));
const row = JSON.parse((await env.db.query('select full_package f from packages where package_id=$1', [P])).rows[0].f);
const longRow = JSON.parse((await env.db.query("select full_package f from packages where package_id='pkg_long1'")).rows[0].f);
check('recorded on the Short; the Long and its task are unchanged; no song was written', row.srvPublish.videoId === 'silkShortV1' && row.srvPublish.kind === 'short' && row.srvPublish.verification.ok === true && longRow._srvYtLongId === 'LongVideo01' && JSON.stringify(longRow.srvPublish) === JSON.stringify(longPkg.srvPublish) && YT.model === 0 && (await page.evaluate(() => D.tasks.find((t) => t.id === 290).contentFormat)) === 'long', JSON.stringify([row.srvPublish, YT.model]));
check('no page errors; nothing left the isolated environment', va.errors.length === 0 && !env.log.some((x) => /refused outbound.*(youtube|googleapis|anthropic)/.test(x)), va.errors.join(' | '));
await browser.close(); await env.stop(); fs.rmSync(dir, { recursive: true, force: true });
const bad = R.filter((x) => !x).length; console.log(`\n${R.length} checks, ${bad} failed`); process.exit(bad ? 1 : 0);
