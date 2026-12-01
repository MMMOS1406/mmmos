// Silk Road Voices, whole Long path (CEO order 2026-11-30): Generate -> Review -> listening approval -> Build -> Approve -> private upload -> Done.
// Isolated: real page, real server actions, real database engine; the AI writer and YouTube are stand-ins. Nothing is spent or uploaded.
// Run: node tests/srv/e2e_silk_road.mjs   (set PUPPETEER_CORE to the folder that holds puppeteer-core)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { startEnv } = await import(repo + '/tests/briefs/env.mjs');
const { launch, open, signIn, sleep } = await import(repo + '/tests/briefs/browser.mjs');
let browser = null;
setTimeout(async () => { console.log('FAIL  time limit'); try { await browser?.close(); } catch (_) {} process.exit(3); }, 170000).unref();
const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || !d ? '' : '  — ' + String(d).slice(0, 600)}`); };

const CH = 'UCCUa5BLzGh2eRBoqqWBCK_g';
const VERSES = ['تو که میای شبم روشنه\nصدات هنوز تو خونمه\nچشمات منو می‌بره باز\nدل من با تو آرومه', 'بارون می‌زنه رو پنجره\nیادت از دلم نمی‌ره\nهر چی دورتر می‌شی از من\nدستم دستتو می‌گیره'];
const CHORUS = 'بمون کنارم امشب\nنرو از این دل من\nبمون کنارم امشب\nتویی تمام من';
const lyrics = `[Intro]\n[Verse 1]\n${VERSES[0]}\n[Chorus]\n${CHORUS}\n[Verse 2]\n${VERSES[1]}\n[Chorus]\n${CHORUS}\n[Bridge]\nیه شب دیگه فقط\nتا صبح حرف بزنیم\n[Final Chorus]\n${CHORUS}\n[Outro]`;
const reply = { title: 'بمون کنارم', titleFinglish: 'Bemoon Kenaram', hook: 'بمون کنارم امشب', lyrics, intro: 'A song about asking someone to stay one more night. A soft female voice over warm piano and rolling bass.', concept: 'asking someone to stay',
  sunoPrompt: 'Persian Deep House at 120 BPM with a soft expressive female vocal in Persian, clear natural pronunciation, close and warm, singing from within fifteen seconds; warm piano, santur answering the voice, deep rolling controlled bass, soft four-beat pulse, airy pads, wide stereo, memorable chorus, short instrumental break, natural ending, 3:10 to 3:50.' };

const env = await startEnv();
const J = (b, status = 200, headers = {}) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', ...headers } });
const YT = { meta: null, items: [], thumb: 0, uploads: 0 };
let system = '', modelCalls = 0;
const base = globalThis.fetch;
globalThis.fetch = async (u, o = {}) => {
  const s = String(u && u.url ? u.url : u);
  if (s.startsWith('https://api.anthropic.com/')) { modelCalls++; system = JSON.parse(o.body).system || ''; return J({ content: [{ type: 'text', text: JSON.stringify(reply) }] }); }
  if (s.includes('/rest/v1/generation_memory') && (o.method || 'GET') === 'GET') return J([]);
  if (s.includes('/rest/v1/youtube_connections')) return J([{ channel_id: CH, refresh_token: 'stand-in', access_token: 'x', scope: 'https://www.googleapis.com/auth/youtube.force-ssl' }]);
  if (s.startsWith('https://oauth2.googleapis.com/token')) return J({ access_token: 'stand-in', expires_in: 3600, scope: 'https://www.googleapis.com/auth/youtube.force-ssl' });
  if (s.startsWith('https://www.googleapis.com/upload/youtube/v3/videos')) { YT.meta = JSON.parse(o.body); return J({}, 200, { location: 'https://upload.stand-in.test/s' }); }
  if (s.startsWith('https://upload.stand-in.test/')) { YT.uploads++; return J({ id: 'silkRoadVd1', status: { uploadStatus: 'uploaded', privacyStatus: YT.meta.status.privacyStatus }, snippet: { channelId: CH, title: YT.meta.snippet.title } }); }
  if (s.includes('/thumbnails/set')) { YT.thumb++; return J({ items: [] }); }
  if (s.includes('/youtube/v3/playlistItems')) { if ((o.method || 'GET') === 'POST') { YT.items.push(JSON.parse(o.body).snippet.playlistId); return J({ id: 'item1' }); } return J({ items: [] }); }
  if (s.includes('/youtube/v3/playlists?')) return J({ items: [{ id: 'PLsilkRoadLong001', snippet: { title: 'Silk Road Voices | Persian Deep House' }, status: { privacyStatus: 'public' }, contentDetails: { itemCount: 0 } }] });
  if (s.includes('/youtube/v3/videos?')) return J({ items: [{ id: 'silkRoadVd1', snippet: { channelId: CH, title: YT.meta.snippet.title, description: YT.meta.snippet.description, tags: YT.meta.snippet.tags, categoryId: YT.meta.snippet.categoryId }, status: { privacyStatus: YT.meta.status.privacyStatus, selfDeclaredMadeForKids: YT.meta.status.selfDeclaredMadeForKids, containsSyntheticMedia: YT.meta.status.containsSyntheticMedia } }] });
  return base(u, o);
};
process.env.ANTHROPIC_API_KEY = 'isolated-test';
process.env.SUPABASE_URL = process.env.SUPABASE_URL || 'https://isolated.supabase.test';
const gen = (await import(repo + '/api/generate.js')).default;

const now = Date.now(), today = new Date().toISOString().slice(0, 10);
await env.db.query("insert into youtube_channels(channel_id,title,mmm_engine) values($1,'Silk Road Voices','SRV Farsi')", [CH]);
await env.setSetting('srv_farsi_publishing', { longPlaylistId: 'PLsilkRoadLong001' });
const studioTask = { id: 230, engine: 'SRV English', status: 'assigned', contentType: 'Long', contentFormat: 'long', isLong: true, mood: 'Female — Emotional', createdAt: now - 5000, isoDate: today, name: 'SRV English — Female — Emotional · Long (auto-created)' };
await env.setSetting('mmm_finance_v118', { tasks: [studioTask, { id: 300, engine: 'SRV Farsi', status: 'assigned', contentType: 'Long', contentFormat: 'long', isLong: true, mood: '', createdAt: now - 1000, isoDate: today, name: 'SRV Farsi — Long (auto)', cadenceFormat: 'long' }], engineState: {} });

browser = await launch();
const va = await open(browser, env, { width: 1280, height: 900 });
const page = va.page;
await page.exposeFunction('__generate', (body) => new Promise((resolve) => { const res = { code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(j) { resolve({ status: this.code, json: j }); }, end() { resolve({ status: this.code, json: {} }); } }; gen({ method: 'POST', body: JSON.parse(body), headers: {}, query: {} }, res).catch((e) => resolve({ status: 500, json: { error: e.message } })); }));
await signIn(page, 'operator');
await page.evaluate(() => { const f = window.fetch; window.fetch = async function (u, i) { if (String(u && u.url || u) === '/api/generate') { const r = await window.__generate(i.body); return new Response(JSON.stringify(r.json), { status: r.status, headers: { 'content-type': 'application/json' } }); } return f.apply(this, arguments); }; window.__alerts = []; window.alert = (m) => window.__alerts.push(String(m)); window.confirm = () => true; });
await page.waitForFunction(() => window.SRVF && window.MMMCadence && (D.tasks || []).some((t) => t.id === 300), { timeout: 30000 });
await page.evaluate(() => { renderTab('tasks'); openExec('300'); });
await sleep(1500);
const g = await page.evaluate(() => ({ text: document.body.innerText, formats: [...document.querySelectorAll('[data-srvf-format]')].map((b) => b.innerText.trim()), gen: !!document.getElementById('srvf-gen-300') }));
check('Generate: Long and Short formats, one female artist, no mood or male/duet choice', g.gen && g.formats.slice(0, 2).join() === 'Long,Short' && /Female artist · Persian Deep House · Persian/.test(g.text) && !/Duet|Mood:|Romantic|Happy/.test(g.text), JSON.stringify(g.formats));
await page.evaluate(() => vaFarsiGeneratePackage('300'));
for (let i = 0; i < 20; i++) { await sleep(700); if ((await page.evaluate(() => _srvFarsiGetStage('300'))) === 'review') break; }
check('Generate writes the song with the new songwriter and moves to Review', modelCalls === 1 && /Persian Deep House/.test(system) && /محاوره/.test(system) && !/duet|male singer|Romantic, Emotional/i.test(system.replace(/female/gi, '')) && (await page.evaluate(() => _srvFarsiGetStage('300'))) === 'review', JSON.stringify(await page.evaluate(() => (document.getElementById('srvf-gen-st-300') || {}).textContent)));
await sleep(1200);
const P = await page.evaluate(() => _srvFarsiPkgForTask(_srvFarsiTaskById('300')).id);
const rv = await page.evaluate((p) => ({ fields: ['title', 'titleFinglish', 'hook', 'lyrics', 'sunoPrompt', 'excludeStyles', 'srvIntro', 'description'].every((k) => !!document.getElementById('srvf_' + p + '_' + k)), yt: (document.querySelector('[data-srvf-yt-title]') || {}).innerText, checks: (document.querySelector('[data-srvf-checks]') || {}).innerText }), P);
check('Review: every field editable, permanent title and passing text checks', rv.fields && rv.yt === 'Silk Road Voices - Bemoon Kenaram | Persian Deep House | بمون کنارم' && /TEXT CHECKS PASSED/.test(rv.checks), JSON.stringify(rv));
await page.evaluate((p) => { document.getElementById('srvf_' + p + '_title').value = '🌹 بمون کنارم 🌹'; return _srvFarsiApprovePackage('300'); }, P);
await sleep(1200);
check('a title with emoji is refused: the task stays in Review', (await page.evaluate(() => _srvFarsiGetStage('300'))) === 'review' && /may not carry emoji/.test(await page.evaluate(() => document.body.innerText)));
await page.evaluate((p) => { document.getElementById('srvf_' + p + '_title').value = 'بمون کنارم'; return _srvFarsiApprovePackage('300'); }, P);
await sleep(1500);
check('Save and go to Build', (await page.evaluate(() => _srvFarsiGetStage('300'))) === 'build');
check('Build is locked until a person has approved the MP3', await page.evaluate((p) => document.getElementById('srv-farsi-build-btn-' + p).disabled, P));
await page.evaluate((p) => {
  const sr = 44100, secs = 9, n = sr * secs, b = new DataView(new ArrayBuffer(44 + n * 2));
  const w = (o, t) => { for (let i = 0; i < t.length; i++) b.setUint8(o + i, t.charCodeAt(i)); };
  w(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, sr, true); b.setUint32(28, sr * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.sin(2 * Math.PI * 220 * i / sr) * 6000, true);
  const file = new File([b.buffer], 'song-master.wav', { type: 'audio/wav' });
  _srvAudioData[p] = { file, name: file.name, sizeMB: '0.8' };
  openExec('300');
}, P);
await sleep(800);
await page.evaluate((p) => _srvFarsiBuildTrigger(p, '300'), P); await sleep(1500);
check('building without an approval is refused', (await page.evaluate(() => _srvFarsiGetStage('300'))) === 'build' && !(await page.evaluate((p) => !!_srvfPkgById(p)._srvLongVideoUrl, P)));
await page.evaluate((p) => { document.getElementById('srvf-listen-by-' + p).value = 'CEO'; document.getElementById('srvf-listen-words-' + p).value = 'Approved: the voice and chorus are good.'; return _srvFarsiRecordListening(p, '300', 'approved'); }, P);
await sleep(1200);
check('the listening approval is recorded for exactly that file', await page.evaluate((p) => { const x = _srvfPkgById(p); return x.srvListening.by === 'CEO' && x.srvListening.file.name === 'song-master.wav' && !document.getElementById('srv-farsi-build-btn-' + p).disabled; }, P));
await page.evaluate((p) => { _srvFarsiBuildTrigger(p, '300'); }, P);
for (let i = 0; i < 60; i++) { await sleep(1000); if ((await page.evaluate(() => _srvFarsiGetStage('300'))) === 'approve') break; }
check('Build renders the video and moves to Approve', (await page.evaluate(() => _srvFarsiGetStage('300'))) === 'approve', await page.evaluate((p) => (document.getElementById('srv-farsi-build-status-' + p) || {}).textContent, P));
await sleep(1000);
const thumb = await page.evaluate((p) => _srvfPkgById(p)._srvThumbDataUrl || '', P);
if (process.env.PROOF_DIR && thumb) fs.writeFileSync(path.join(process.env.PROOF_DIR, 'silk-road-thumbnail.jpg'), Buffer.from(thumb.split(',')[1], 'base64'));
const ap = await page.evaluate(() => (document.querySelector('[data-srvf-publish-facts]') || {}).textContent || '');
check('Approve shows title, playlist, category, audience, AI use, private, planned day', /Silk Road Voices \| Persian Deep House/.test(ap) && /Music/.test(ap) && /Not made for kids/.test(ap) && /synthetic content: yes/.test(ap) && /Private/.test(ap) && /Friday/.test(ap), ap || 'no panel');
// the isolated page stores files under its own address; the server accepts only the project storage address, as in production
await page.evaluate(async (p) => { const x = _srvfPkgById(p); const fix = (u) => u && u.replace(location.origin + '/__sb', 'https://isolated.supabase.test'); x._srvLongVideoUrl = fix(x._srvLongVideoUrl); const blob = await (await fetch(x._srvThumbDataUrl)).blob(); x._srvThumbUrl = fix(await _srvUploadToStorage(p, new File([blob], 'thumb.jpg', { type: 'image/jpeg' }), 'thumb')); delete x._srvThumbDataUrl; await savePackageToSupabase(x); await _srvFarsiApproveAndPublish(p, '300'); }, P);
for (let i = 0; i < 40; i++) { await sleep(1000); if ((await page.evaluate(() => _srvFarsiGetStage('300'))) === 'done') break; }
const row = (await env.db.query('select full_package f, youtube_video_id y from packages where package_id=$1', [P])).rows[0];
const done = JSON.parse(row.f);
const m = YT.meta || { snippet: {}, status: {} };
check('one private upload: standard title, Persian, category Music, AI disclosure, no schedule', YT.uploads === 1 && m.snippet.title === 'Silk Road Voices - Bemoon Kenaram | Persian Deep House | بمون کنارم' && m.snippet.defaultLanguage === 'fa' && m.snippet.categoryId === '10' && m.status.privacyStatus === 'private' && !m.status.publishAt && m.status.containsSyntheticMedia === true && m.status.selfDeclaredMadeForKids === false, JSON.stringify([YT.uploads, m, await page.evaluate((p) => (document.getElementById('srv-farsi-publish-status-' + p) || {}).textContent, P)]));
check('description: paragraph, subscribe link, full lyrics without section tags, disclosure, 4 hashtags', /Bemoon Kenaram \| بمون کنارم - Persian Deep House/.test(m.snippet.description) && m.snippet.description.includes('متن آهنگ | Lyrics') && m.snippet.description.includes('تویی تمام من') && !/\[Verse/.test(m.snippet.description) && /AI-generated/.test(m.snippet.description) && (m.snippet.description.match(/#\S+/g) || []).length === 4, m.snippet.description);
check('thumbnail set; added once to the Long playlist; settings read back and confirmed', YT.thumb === 1 && YT.items.join() === 'PLsilkRoadLong001' && done.srvPublish.verification.ok === true, JSON.stringify([YT.thumb, YT.items, done.srvPublish && done.srvPublish.verification]));
check('production record: video id (also in the record column), metadata, listening approval, planned release', done.srvPublish.videoId === 'silkRoadVd1' && row.y === 'silkRoadVd1' && done.srvListening.by === 'CEO' && !!done.srvPublish.plannedRelease && done.srvRender.standard === 'silk-road-2', JSON.stringify([row.y, done.srvPublish && done.srvPublish.videoId]));
check('task is Done; the SRV Studio task is untouched', (await page.evaluate(() => _srvFarsiGetStage('300'))) === 'done' && JSON.stringify((await page.evaluate(() => D.tasks.find((t) => t.id === 230))).name) === JSON.stringify(studioTask.name));
check('no page errors (operator)', va.errors.length === 0, va.errors.join(' | '));

// ── CEO: weekly planner and the homepage instruction ──
const ceo = await open(browser, env, { width: 1280, height: 900 });
await signIn(ceo.page, 'ceo');
await ceo.page.waitForFunction(() => window.SRVF && window.MMMCadence && (D.tasks || []).length && (D.packages || []).length, { timeout: 30000 });
const plan = await ceo.page.evaluate(() => {
  window.alert = () => {};
  const before = D.tasks.length;
  const x = _srvfPkgById(D.packages.find((p) => p.engine === 'SRV Farsi' && p.srvPublish).id); x._srvLongDurationSec = 200; // a full-length published Long
  const first = autoCreateCadenceTasksForCurrentWeek();
  const second = autoCreateCadenceTasksForCurrentWeek();
  const farsi = D.tasks.filter((t) => t.engine === 'SRV Farsi' && t.status !== 'done');
  return { before, created: first.tasks.map((t) => t.engine + ':' + t.contentFormat), again: second.created, farsi: farsi.map((t) => t.contentFormat), reasons: first.reasons };
});
check('planner: after this week\'s Long, only the missing Short is created for Silk Road Voices; nothing twice; Studio keeps its open Long', plan.created.join() === 'SRV Farsi:short' && plan.again === 0 && plan.reasons['SRV Farsi long'] === 'slot_already_filled' && plan.reasons['SRV English long'] === 'one_already_open' && plan.reasons['SRV English short'] === 'shorts_not_switched_on', JSON.stringify(plan));
const imp = await ceo.page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = window.MMMImprove.block('silk_road_voices', {}) + window.MMMImprove.block('srv_studio', {}); return [...d.querySelectorAll('[data-va="prepare"]')].map((b) => b.getAttribute('data-va-biz')); });
check('homepage offers a separate VA instruction for each business', imp.join() === 'silk_road_voices,srv_studio', JSON.stringify(imp));
check('no page errors (CEO); nothing left the isolated environment', ceo.errors.length === 0 && !env.log.some((x) => /refused outbound.*(youtube|googleapis|anthropic)/.test(x)), ceo.errors.join(' | '));
if (process.env.SHOW_LOG) console.log(env.log.filter((x) => /denied|refused/.test(x)).slice(0, 10).join('\n'));
await browser.close(); await env.stop();
const bad = R.filter((x) => !x).length; console.log(`\n${R.length} checks, ${bad} failed`); process.exit(bad ? 1 : 0);
