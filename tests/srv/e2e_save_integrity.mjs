// Save integrity (CEO order 2026-12-06 §14): a package save is reported as saved only when the server really holds it.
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
const dbTitle = async (p) => { const r = await env.db.query("select title, full_package from packages where package_id=$1", [p]); return r.rows[0] ? { title: r.rows[0].title, ft: JSON.parse(r.rows[0].full_package).title } : null; };
const status = (p) => page.evaluate((id) => (document.getElementById('srvf-rev-st-' + id) || {}).textContent || '', p);
const edit = (p, t) => page.evaluate((id, title) => { document.getElementById('srvf_' + id + '_title').value = title; }, p, t);
const save = () => page.evaluate(() => _srvFarsiSaveReview('300'));
// 1 normal
await edit(P, 'نام اول'); const r1 = await save(); await sleep(500);
const d1 = await dbTitle(P);
check('a normal save is reported saved only after the server is read back, and the database holds the new title', r1 === true && /✓ Saved and verified/.test(await status(P)) && d1 && d1.ft === 'نام اول', JSON.stringify({ r1, st: await status(P), d1 }));
// 2 expired session
await page.evaluate(() => { window.__tok = sessionStorage.getItem('mmm_operator_session'); const o = JSON.parse(window.__tok); o.token = o.token.slice(0, -4) + 'xxxx'; sessionStorage.setItem('mmm_operator_session', JSON.stringify(o)); });
await edit(P, 'نام دوم'); const r2 = await save(); await sleep(500);
const d2 = await dbTitle(P), st2 = await status(P);
check('expired session: NOT reported saved, and the database still holds the old title', r2 === false && !/✓ Saved/.test(st2) && /session ended/.test(st2) && /NOT SAVED/.test(st2) && d2.ft === 'نام اول', JSON.stringify({ r2, st2, d2 }));
check('expired session: the edit stays in the field and in the kept draft for a retry', await page.evaluate((p) => document.getElementById('srvf_' + p + '_title').value === 'نام دوم' && JSON.parse(localStorage.getItem('mmm_unsaved_pkg_' + p) || '{}').values.title === 'نام دوم', P));
// 3 network failure
await page.evaluate(() => sessionStorage.setItem('mmm_operator_session', window.__tok));
await page.setOfflineMode(true);
await edit(P, 'نام سوم'); const r3 = await save(); await sleep(500);
await page.setOfflineMode(false);
const d3 = await dbTitle(P), st3 = await status(P);
check('network failure: NOT reported saved, says the connection is down, database unchanged', r3 === false && !/✓ Saved/.test(st3) && /no connection/.test(st3) && d3.ft === 'نام اول', JSON.stringify({ r3, st3, d3 }));
const stash = await page.evaluate((p) => JSON.parse(localStorage.getItem('mmm_unsaved_pkg_' + p) || 'null'), P);
check('the failed edit is kept on this device as a draft', stash && stash.values.title === 'نام سوم', JSON.stringify(stash));
await page.evaluate(() => openExec('300')); await sleep(900);
check('reopening the Review offers the kept edits', await page.evaluate(() => !!document.querySelector('[data-srvf-stash]')));
await page.evaluate((p) => _srvfRestoreStash('300', p), P);
check('Put them back fills the fields again', await page.evaluate((p) => document.getElementById('srvf_' + p + '_title').value === 'نام سوم', P));
// 4 recovery
const r4 = await save(); await sleep(600);
const d4 = await dbTitle(P);
check('after the session or network is back, the same edit saves and the database holds it', r4 === true && /✓ Saved/.test(await status(P)) && d4.ft === 'نام سوم', JSON.stringify({ r4, d4 }));
const cnt = (await env.db.query("select count(*)::int c from packages where package_id=$1", [P])).rows[0].c;
check('no duplicate package was created', cnt === 1);
check('a verified save clears the kept draft', await page.evaluate((p) => localStorage.getItem('mmm_unsaved_pkg_' + p) === null, P));
// a newer copy saved elsewhere is never overwritten
await env.db.query("update packages set full_package = (full_package::jsonb || jsonb_build_object('title', 'نسخه دیگر', 'srvEditedAt', '2999-01-01T00:00:00.000Z'))::text where package_id=$1", [P]);
await edit(P, 'نام کهنه'); const r5 = await save(); await sleep(500);
const d5 = await dbTitle(P);
check('a newer copy saved from another place is NOT overwritten, and the page says so', r5 === false && d5.ft === 'نسخه دیگر' && /changed somewhere else/.test(await status(P)), JSON.stringify({ r5, d5, st: await status(P) }));
// a server that answers OK but does not keep the text is not trusted
await env.db.query("update packages set full_package = (full_package::jsonb || jsonb_build_object('srvEditedAt', ''))::text where package_id=$1", [P]);
await page.evaluate((p) => { _srvPkgBase[p] = ''; const f = window.fetch; window.__f0 = f; window.fetch = async function (u, i) { if (i && i.method === 'POST' && /packages\?on_conflict/.test(String(u && u.url || u)) ) return new Response('', { status: 201 }); return f.apply(this, arguments); }; }, P);
await edit(P, 'نام نهایی'); const r6 = await save(); await sleep(500);
await page.evaluate(() => { window.fetch = window.__f0; });
check('a server that says OK but does not hold the text is reported NOT CONFIRMED', r6 === false && /NOT CONFIRMED/.test(await status(P)), JSON.stringify({ r6, st: await status(P) }));
await browser.close(); await env.stop?.();
const f = R.filter((x) => !x).length; console.log(`\n${R.length - f} passed, ${f} failed`); process.exit(f ? 1 : 0);
