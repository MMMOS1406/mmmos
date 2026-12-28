// AUTH01 v4: the music agent touches only its own packages, tasks, files and videos. The stored task decides, never the business name typed on a row.
// Real handlers, real merge SQL, isolated database, made-up records. After every refusal the WHOLE database is compared with what it was.   node tests/auth/test_va_music_ownership.mjs
import { webcrypto as wc } from 'node:crypto';
import { startEnv } from '../briefs/env.mjs'; import * as VM from '../../lib/vaMusic.mjs';
const log = console.log; for (const k of ['log', 'warn', 'error']) console[k] = () => {};
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; log((c ? 'PASS ' : 'FAIL ') + n + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 600))); };
const env = await startEnv(), KEY = 'mmm_finance_v118', FARSI = 'UCCUa5BLzGh2eRBoqqWBCK_g', STUDIO = 'UC0nzWQX6AaUqlF5FozNpWPg';
const req = async (url, body, headers = {}) => { const r = await fetch(env.origin + url, { method: 'POST', headers: { 'content-type': 'application/json', origin: env.origin, ...headers }, body: JSON.stringify(body) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (_) {} return { s: r.status, j, t }; };
const CEO = await env.login('ceo'), VA = await env.login('operator'); await req('/api/ops?action=va_browser_admin', { op: 'on', ceo_session_token: CEO });
const k = await wc.subtle.exportKey('jwk', (await wc.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])).publicKey);
const T = (await req('/api/ops?action=va_browser_request', { device_key: { kty: k.kty, crv: k.crv, x: k.x, y: k.y }, operator_session_token: VA })).j.operator_session_token;
const act = (a, b, tok = T) => req('/api/ops?action=' + a, { ...b, operator_session_token: tok });
const db = (method, path, body, tok) => act('db_proxy', { method, path, body: JSON.stringify(body), headers: { Prefer: 'return=minimal,resolution=merge-duplicates' } }, tok);
const put = (r, tok) => db('POST', 'packages?on_conflict=package_id', r, tok), save = (b, n, tok) => db('POST', 'rpc/mmm_state_save', { p_key: KEY, p_base: b, p_new: n }, tok);
const all = async () => JSON.stringify([(await env.db.query('select * from packages order by package_id')).rows, (await env.db.query('select key,value from app_settings order by key')).rows, (await env.db.query('select * from youtube_videos order by id')).rows]);
const row = async (id) => (await env.db.query('select * from packages where package_id=$1', [id])).rows[0], state = async () => JSON.parse(await env.getSetting(KEY));
const full = (o) => JSON.stringify(o), E = 'SRV English', F = 'SRV Farsi';
const TASKS = [{ id: 252, engine: E, title: 'studio' }, { id: 260, engine: F, title: 'farsi' }, { id: 300, engine: 'NextWave', title: 'theirs' }, { id: 301, engine: 'NextWave', title: 'theirs 2' }, { id: 400, engine: 'NextWave', title: 'shared number' }, { id: 400, engine: E, title: 'shared number, ours' }];
const reset = async () => { await env.db.exec('delete from packages'); await env.setSetting(KEY, { tasks: TASKS, income: [{ amount: 1 }], lastLookUsed: { 'nextwave|Finance': 'a' }, cadenceAutoCreatedSlots: { 'NextWave|long|1': 1 }, _publishSlots: { s1: 'nw', s2: 'own' } });
  for (const [id, task, eng, inner] of [['nw', '300', 'NextWave'], ['own', '252', E, { id: 'own', taskId: 252, engine: E }], ['odd', '300', E], ['un', '300', ''], ['un400', '400', ''], ['draft', '252', ''], ['gone', '77', E], ['alone', null, E], ['gone-un', '77', ''], ['mixed', '252', E, { id: 'mixed', engine: 'NextWave' }], ['t400', '400', E]]) await env.insert('packages', { package_id: id, task_id: task, engine: eng, title: 'was', full_package: inner ? full(inner) : null }); };
const no = async (n, f, err) => { await reset(); const a = await all(), r = await f(), b = await all(); ok('refused, nothing written: ' + n, r.s === 403 && a === b && (!err || r.j.error === err), [r.s, r.t, a === b]); };
const yes = async (n, f, check) => { await reset(); const r = await f(); ok('works: ' + n, r.s < 300 && await check(r), [r.s, r.t]); };

// 1. the four reported cases
await no('1. new package tagged SRV English, task of another business', () => put({ package_id: 'n', engine: E, task_id: '300' }));
await no('1b. new package tagged SRV English, a task nobody has', () => put({ package_id: 'n', engine: E, task_id: '999' }));
await no('2. new package tagged SRV English, no task', () => put({ package_id: 'n', engine: E }));
await no('2b. the same with an empty task', () => put({ package_id: 'n', engine: E, task_id: '' }));
await no('3. a music package moved to a foreign task', () => put({ package_id: 'own', engine: E, task_id: '300' }));
await no('4. a stored SRV English package whose stored task is foreign', () => put({ package_id: 'odd', engine: E, task_id: '300', title: 'x' }));
await no('4b. the same, moved to a music task in the same save', () => put({ package_id: 'odd', engine: E, task_id: '252' }));
await no('4c. the same, without naming the task', () => put({ package_id: 'odd', engine: E, title: 'x' }));
// 2. other ways to the same thing
await no('a NextWave package', () => put({ package_id: 'nw', engine: E, task_id: '252' }));
await no('an untagged draft of a foreign task', () => put({ package_id: 'un', engine: E, task_id: '300' }));
await no('an untagged draft on a number both businesses use', () => put({ package_id: 'un400', engine: E, task_id: '400' }));
await no('a new untagged draft on that number', () => put({ package_id: 'n', engine: '', task_id: '400' }));
await no('an untagged draft whose task is gone', () => put({ package_id: 'gone-un', engine: E, task_id: '77' }));
await no('a package of the other music business’s task', () => put({ package_id: 'n', engine: F, task_id: '252' }));
await no('its own package moved to no task', () => put({ package_id: 'own', engine: E, task_id: null }));
await no('an older package without a task, retagged', () => put({ package_id: 'alone', engine: F }));
await no('one bad row among good ones: none is written', () => put([{ package_id: 'n', engine: E, task_id: '252' }, { package_id: 'n2', engine: E, task_id: '300' }]));
for (const [n, inner] of [['another package’s number', { id: 'nw' }], ['another business', { id: 'own', engine: 'NextWave' }], ['another business as engineName', { id: 'own', engineName: 'NextWave' }], ['another task', { id: 'own', taskId: 300 }], ['the other music business', { id: 'own', engine: F }]]) await no('its own row carrying ' + n + ' inside', () => put({ package_id: 'own', engine: E, task_id: '252', full_package: full(inner) }));
await no('a row whose inside is unreadable', () => put({ package_id: 'own', engine: E, task_id: '252', full_package: '{' }));
await no('a stored row whose inside is another business’s', () => put({ package_id: 'mixed', engine: E, task_id: '252' }));
await no('another business’s channel on its own row', () => put({ package_id: 'own', engine: E, task_id: '252', linked_channel: 'UC41nsMBfVJCqj4vJRLktZTQ' }));
await no('a column the page never writes', () => put({ package_id: 'own', engine: E, task_id: '252', id: 1 }));
{ await reset(); await env.setSetting(KEY, '{broken'); const a = await all(), r = await put({ package_id: 'own', engine: E, task_id: '252' }); ok('refused, nothing written: the task list cannot be read', r.s === 403 && a === await all()); }
// 3. ordinary work
const is = (id, o) => async () => { const r = await row(id); return !!r && Object.entries(o).every(([c, v]) => r[c] === v); };
await yes('a new package for its own task', () => put({ package_id: 'n', engine: E, task_id: '252', full_package: full({ id: 'n', taskId: 252, engine: E }) }), is('n', { task_id: '252', engine: E }));
await yes('its own package updated', () => put({ package_id: 'own', engine: E, task_id: '252', title: 'new', full_package: full({ id: 'own', taskId: '252', engine: E, engineName: E }) }), is('own', { title: 'new' }));
await yes('Silk Road Voices too', () => put({ package_id: 'n', engine: F, task_id: '260' }), is('n', { engine: F }));
await yes('a draft without a business for its own task, then named', async () => { await put({ package_id: 'n', engine: '', task_id: '252' }); return put({ package_id: 'n', engine: E, task_id: '252' }); }, is('n', { engine: E }));
await yes('its own package on a number NextWave uses too', () => put({ package_id: 't400', engine: E, task_id: '400', title: 'new' }), is('t400', { title: 'new' }));
await yes('a task made a moment ago, then its package', async () => { const s = await save({ tasks: [TASKS[0]] }, { tasks: [TASKS[0], { id: 402, engine: E }] }); if (s.s !== 200) return s; return put({ package_id: 'n', engine: E, task_id: '402' }); }, is('n', { task_id: '402' }));
// 4. older records: the narrow exception, and what it does not cover
await yes('older package whose task was deleted, kept where it is', () => put({ package_id: 'gone', engine: E, task_id: '77', title: 'new' }), is('gone', { title: 'new', task_id: '77' }));
await yes('older package that never had a task, kept where it is', () => put({ package_id: 'alone', engine: E, task_id: null, title: 'new' }), is('alone', { title: 'new', task_id: null }));
await yes('older package moved from a deleted task to one of its own', () => put({ package_id: 'gone', engine: E, task_id: '252' }), is('gone', { task_id: '252' }));
await yes('the refused older package (case 4) can still be saved with the VA PIN', () => put({ package_id: 'odd', engine: E, task_id: '300', title: 'new' }, VA), is('odd', { title: 'new' }));
// 5. the shared task list
const mine = [TASKS[0], TASKS[1], TASKS[5]], tasksOf = async () => (await state()).tasks.length;
await no('a task without a number (it would replace the whole list)', () => save({ tasks: mine }, { tasks: [...mine, { engine: E, title: 'x' }] }), 'task_number_required');
await no('a task whose number is null', () => save({ tasks: mine }, { tasks: [...mine, { id: null, engine: E }] }), 'task_number_required');
await no('a base list without numbers', () => save({ tasks: [{ engine: E }] }, { tasks: mine }), 'task_number_required');
await no('a new task on a NextWave number (which would make its packages look ours)', () => save({ tasks: mine }, { tasks: [...mine, { id: 300, engine: E }] }), 'task_number_in_use');
await no('its own task turned into the other music business’s', () => save({ tasks: mine }, { tasks: [{ ...TASKS[0], engine: F }, ...mine.slice(1)] }), 'task_number_in_use');
await no('the queue memory replaced by text', () => save({ _publishSlots: {} }, { _publishSlots: 'x' }), 'bad_state');
{ await reset(); await env.setSetting(KEY, { ...(await state()), tasks: [...TASKS, { engine: 'NextWave', title: 'old, no number' }] }); const a = await all(), r = await save({ tasks: mine }, { tasks: [{ ...TASKS[0], status: 'x' }, ...mine.slice(1)] }); ok('refused, nothing written: the stored list already has a task without a number', r.s === 403 && r.j.error === 'task_list_needs_ceo' && a === await all(), r.t); }
await yes('its own task changed and a new one added; every other task stays', () => save({ tasks: mine }, { tasks: [{ ...TASKS[0], status: 'done' }, ...mine.slice(1), { id: 402, engine: E }] }), async () => { const s = await state(); return s.tasks.length === 7 && s.tasks.find((t) => t.id === 252).status === 'done' && s.tasks.filter((t) => t.engine === 'NextWave').length === 3; });
await yes('it saves; another business’s publish slot, queue memory and avatar memory stay', () => save({ _publishSlots: { s1: 'nw', s2: 'own' }, lastLookUsed: {}, cadenceAutoCreatedSlots: { 'NextWave|long|1': 1 } }, { _publishSlots: { s1: 'own', s3: 'own', s4: 'nw' }, lastLookUsed: { 'nextwave|Finance': 'z' }, cadenceAutoCreatedSlots: { 'SRV English|long|2': 2 } }),
  async () => { const s = await state(); return full(s._publishSlots) === '{"s1":"nw","s3":"own"}' && full(s.lastLookUsed) === '{"nextwave|Finance":"a"}' && full(Object.keys(s.cadenceAutoCreatedSlots).sort()) === '["NextWave|long|1","SRV English|long|2"]' && s.tasks.length === 6 && s.income[0].amount === 1; });
{ await reset(); const r = await act('db_proxy', { method: 'GET', path: 'packages?select=package_id' }); const ids = r.j.map((x) => x.package_id); ok('it never sees an untagged draft of a number NextWave uses too', !ids.includes('un400') && !ids.includes('un') && !ids.includes('nw') && ids.includes('draft') && ids.includes('own'), ids); }

// 6. uploads, thumbnails, video status: YouTube and Google sign-in are stand-ins that record every call
const inner = globalThis.fetch; let calls = []; const J = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', ...h } });
const VID = { OWNSTUDIO01: STUDIO, OWNFARSI_01: FARSI, NEXTWAVE_01: 'UC41nsMBfVJCqj4vJRLktZTQ' };
await env.db.query("insert into youtube_channels(channel_id,title,mmm_engine) values($1,'SRV Studio',$2),($3,'Silk Road Voices',$4),('UC41nsMBfVJCqj4vJRLktZTQ','NextWave Systems','NextWave')", [STUDIO, E, FARSI, F]);
process.env.YOUTUBE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID = 'made-up'; process.env.YOUTUBE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET = 'made-up';
globalThis.fetch = async (u, o = {}) => { const s = String(u && u.url ? u.url : u);
  const c = /youtube_connections\?channel_id=eq\.([^&]+)/.exec(s); if (c) return J([{ channel_id: decodeURIComponent(c[1]), refresh_token: 'made-up' }]);
  if (/rest\/v1\/youtube_videos\?channel_id=.*title=ilike/.test(s)) return J([{ video_id: 'OWNSTUDIO01', title: 'song', published_at: '2026-12-01T00:00:00Z' }]);   // the database stand-in has no ilike
  if (/oauth2\.googleapis\.com/.test(s)) return J({ access_token: 'made-up', expires_in: 3600 });
  if (/youtube\/v3\/videos\?part=/.test(s)) { const id = /[?&]id=([^&]+)/.exec(s)[1]; return J({ items: VID[id] ? [{ id, snippet: { channelId: VID[id], title: 'TITLE ' + id }, status: { privacyStatus: 'private' } }] : [] }); }
  if (/upload\/youtube/.test(s)) { calls.push([s, o.body && typeof o.body === 'string' ? o.body : '']); return /uploadType=resumable/.test(s) ? J({}, 200, { location: 'https://www.googleapis.com/upload/youtube/session' }) : J({ id: 'OWNSTUDIO01', snippet: { channelId: STUDIO }, status: { privacyStatus: 'private' } }); }
  return inner(u, o); };
const at = (f) => env.SB + '/storage/v1/object/public/srv-assets/' + f; for (const id of ['own', 'nw', 'odd']) { env.store.set(`srv-assets/${id}/v.mp4`, { body: Buffer.alloc(64), type: 'video/mp4' }); env.store.set(`srv-assets/${id}/t.jpg`, { body: Buffer.alloc(64), type: 'image/jpeg' }); }
const up = (b, tok) => act('youtube_upload_video', { title: 'x', description: 'AI-generated', ...b }, tok), quiet = async (n, f, err) => { calls = []; await no(n, f, err); ok('  and nothing reached YouTube', !calls.length, calls); };
for (const [n, f] of [['NextWave’s', 'nw/v.mp4'], ['a mismatched package’s', 'odd/v.mp4'], ['nobody’s', 'nobody/v.mp4'], ['its own folder, then back into NextWave’s', 'own/../nw/v.mp4'], ['the same, encoded', 'own/%2e%2e/nw/v.mp4'], ['NextWave’s, with its own in the query', 'nw/v.mp4?x=/storage/v1/object/public/srv-assets/own/v.mp4']]) await quiet('uploading a file: ' + n, () => up({ engine: E, videoUrl: at(f) }), 'business_not_allowed');
await quiet('an upload that names one business and the other’s channel', () => up({ engine: E, channelHandle: 'Silk Road Voices', videoUrl: at('own/v.mp4'), publishAt: '2027-01-01T00:00:00Z' }), 'business_not_allowed');
await quiet('an upload that names only a channel', () => up({ channelHandle: 'Silk Road Voices', videoUrl: at('own/v.mp4') }), 'business_not_allowed');
{ calls = []; await reset(); const r = await up({ engine: E, videoUrl: at('own/v.mp4'), privacyStatus: 'public' }); ok('works: uploading its own file, always private', r.s === 200 && calls.length > 0 && /"privacyStatus":"private"/.test(calls[0][1]), [r.s, r.t, calls]); }
const thumb = (videoId, f = 'own/t.jpg', engine = 'SRV Studio') => act('set_yt_thumbnail', { engine, videoId, thumbUrl: at(f) });
await quiet('a thumbnail on a NextWave video', () => thumb('NEXTWAVE_01'), 'video_not_on_this_channel');
await quiet('a thumbnail on the other music channel’s video', () => thumb('OWNFARSI_01'), 'video_not_on_this_channel');
await quiet('a thumbnail on a video nobody knows', () => thumb('UNKNOWN__01'), 'video_not_on_this_channel');
await quiet('a NextWave picture as the thumbnail', () => thumb('OWNSTUDIO01', 'nw/t.jpg'), 'business_not_allowed');
{ calls = []; await reset(); const r = await thumb('OWNSTUDIO01'); ok('works: a thumbnail on its own video', r.s === 200 && calls.length === 1, [r.s, r.t]); }
await quiet('the status of a NextWave video', () => act('youtube_video_status', { video_id: 'NEXTWAVE_01', channel_title: 'SRV Studio' }), 'video_not_on_this_channel');
{ const r = await act('youtube_video_status', { video_id: 'OWNSTUDIO01', channel_title: 'SRV Studio' }); ok('works: the status of its own video', r.s === 200 && r.j.privacyStatus === 'private', r.t); const p = await act('youtube_video_status', { video_id: 'NEXTWAVE_01', channel_title: 'SRV Studio' }, VA); ok('the PIN sign-in is not changed by any of this', p.s === 200, p.t); }
// 7. the other routes that take a package number
const detect = (b) => req('/api/youtube/detect', { engine: E, title: 'song', ...b }, { 'x-mmm-operator-session': T }); const pub = (a, id, f = id) => act(a, { taskUid: 'srve_1700000000000_252', kind: 'long', pkgId: id, videoUrl: at(f + '/v.mp4'), title: 'x', description: 'AI-generated' });
for (const id of ['nw', 'odd', 'un']) await no('linking a video to package ' + id, () => detect({ packageId: id }), 'business_not_allowed');
await no('linking, while replacing the inside of its row by another package', () => detect({ packageId: 'own', fullPackageJson: full({ id: 'nw', engine: 'NextWave' }) }), 'business_not_allowed');
for (const a of ['srv_studio_v2_production_upload', 'srv_studio_v2_va_upload']) { await quiet(a + ' of a NextWave package', () => pub(a, 'nw'), 'business_not_allowed'); await quiet(a + ' of its own package with a NextWave file', () => pub(a, 'own', 'nw'), 'business_not_allowed'); await reset(); const r = await pub(a, 'own'); ok(`${a} of its own package goes on to the existing publishing checks`, r.j.error !== 'business_not_allowed' && r.s !== 401, r.t); }
await no('the playlist check of a NextWave package', () => act('srv_studio_v2_playlist_sync', { pkgId: 'nw' }), 'business_not_allowed');
await no('attaching a NextWave file to a Mix song', () => act('srv_farsi_mix', { op: 'source_attach', youtubeVideoId: 'OWNFARSI_01', sourceUrl: at('nw/v.mp4') }), 'business_not_allowed');
{ await reset(); const r = await act('srv_farsi_mix', { op: 'source_attach', youtubeVideoId: 'OWNFARSI_01', sourceUrl: at('srv-farsi-sources/OWNFARSI_01/1_a.mp3') }); ok('attaching its own uploaded song goes on to the Mix’s own checks', r.j.error !== 'business_not_allowed', r.t); }
{ await reset(); const r = await detect({ packageId: 'own', fullPackageJson: full({ id: 'own', engine: E }) }); ok('works: linking its own package to its own video', r.s === 200 && r.j.linked === true && (await row('own')).youtube_video_id === 'OWNSTUDIO01', r.t); }
globalThis.fetch = inner;
ok('no paid AI route is on its list', VM.PAID_AI.every((a) => !VM.ALLOWED.includes(a)));
log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
