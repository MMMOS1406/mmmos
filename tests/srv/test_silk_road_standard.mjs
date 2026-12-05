// Silk Road Voices standard, songwriter and the shared release cadence (CEO order 2026-11-30). No network. Run: node tests/srv/test_silk_road_standard.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import * as S from '../../lib/srvFarsiStandard.mjs';
import * as W from '../../lib/srvFarsiSongwriter.mjs';

let pass = 0, fail = 0;
const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 400))); };
const root = new URL('../../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');

const chorus = 'بمون کنارم امشب\nنرو از این دل من\nبمون کنارم امشب\nتویی تمام من';
const verse = (a) => `${a}\nصدات هنوز تو خونمه\nچشمات منو می‌بره باز\nدل من با تو آرومه`;
const lyrics = `[Intro]\n[Verse 1]\n${verse('تو که میای شبم روشنه')}\n[Chorus]\n${chorus}\n[Verse 2]\n${verse('بارون می‌زنه رو پنجره')}\n[Chorus]\n${chorus}\n[Final Chorus]\n${chorus}\n[Outro]`;
const good = { title: 'بمون کنارم', titleFinglish: 'Bemoon Kenaram', hook: 'بمون کنارم امشب', lyrics, srvIntro: 'A song about asking someone to stay.',
  sunoPrompt: 'Persian Deep House at 120 BPM, soft expressive female vocal in Persian, warm piano, santur replies, deep controlled bass, 3:10 to 3:50.' };

// ── business configuration and metadata ──
ok('one female voice, Persian Deep House, benchmark tempo 118-122', S.SRVF_ARTIST === 'Female' && S.SRVF_GENRE === 'Persian Deep House' && S.SRVF_TARGETS.bpm.min === 118 && S.SRVF_TARGETS.bpm.max === 122);
ok('song name: emoji and suffixes are removed, Persian half-spaces kept', S.srvfSongName('🌹 دلم می‌خواد 🌹 | Silk Road') === 'دلم می‌خواد');
const m = S.srvfPublishMeta('long', good);
ok('Long title: "Silk Road Voices - {Latin} | Persian Deep House | {Persian}"', m.title === 'Silk Road Voices - Bemoon Kenaram | Persian Deep House | بمون کنارم', m.title);
ok('Long description: both-script line, paragraph, subscribe link, lyrics without tags, disclosure, 4 hashtags', m.description.startsWith('Bemoon Kenaram | بمون کنارم - Persian Deep House\n\nA song about asking someone to stay.') && m.description.includes('youtube.com/channel/UCCUa5BLzGh2eRBoqqWBCK_g') && m.description.includes('متن آهنگ | Lyrics\n\nتو که میای') && !/\[(Verse|Chorus|Intro)/i.test(m.description) && m.description.includes(S.SRVF_AI_DISCLOSURE) && m.description.endsWith('#BemoonKenaram #بمون_کنارم #SilkRoadVoices #PersianDeepHouse') && m.description.length <= 5000);
ok('tags fit YouTube\'s limit, in both scripts, none invented about other artists', m.tags.includes('بمون کنارم') && m.tags.includes('Persian Deep House') && m.tags.reduce((n, t) => n + t.length + (t.includes(' ') ? 2 : 0) + 1, 0) <= 500, m.tags);
ok('upload settings: Music, not for kids, AI content declared, private', m.categoryId === '10' && m.madeForKids === false && m.containsSyntheticMedia === true && m.privacyStatus === 'private');
ok('a changed title leaves nothing of the old one anywhere in the metadata', !JSON.stringify(S.srvfPublishMeta('long', { ...good, title: 'تو رو می‌خوام', titleFinglish: 'To Ro Mikham' })).includes('Bemoon'));
const sm = S.srvfPublishMeta('short', good, { longVideoId: 'AbCdEfGhIj1' });
ok('Short: teaser title with #Shorts, link to its Long, no lyrics', sm.title === 'بمون کنارم | تیزر آهنگ جدید | Silk Road Voices #Shorts' && sm.description.includes('https://youtu.be/AbCdEfGhIj1') && !sm.description.includes('متن آهنگ'), sm.title);
ok('a test upload is marked [TEST]', S.srvfPublishMeta('long', good, { test: true }).title.startsWith('[TEST] '));
ok('a hand-edited description keeps the disclosure and hashtags', (() => { const d = S.srvfPublishMeta('long', { ...good, srvDescriptionEdit: 'My own words' }).description; return d.startsWith('My own words') && d.includes(S.SRVF_AI_DISCLOSURE) && d.includes('#SilkRoadVoices'); })());
ok('a very long lyric sheet still fits 5000 characters with disclosure and hashtags', (() => { const d = S.srvfPublishMeta('long', { ...good, lyrics: '[Verse 1]\n' + Array(900).fill('دل من با تو آرومه').join('\n') }).description; return d.length <= 5000 && d.includes('#PersianDeepHouse') && d.includes('AI-generated'); })());

// ── text checks ──
ok('a good package passes the text checks', S.srvfCheckPackage(good).ok, S.srvfCheckPackage(good).errors);
const bad = (patch, rx) => { const r = S.srvfCheckPackage({ ...good, ...patch }); return !r.ok && r.errors.some((e) => rx.test(e)); };
ok('emoji around the title is refused', bad({ title: '💔 بمون کنارم 💔' }, /emoji/));
ok('male or duet in the style prompt is refused; "female" is not mistaken for "male"', bad({ sunoPrompt: good.sunoPrompt + ' male duet' }, /male voice or a duet/) && S.srvfCheckPackage(good).ok);
ok('tempo outside the benchmark range, or missing, is refused', bad({ sunoPrompt: good.sunoPrompt.replace('120 BPM', '128 BPM') }, /118-122/) && bad({ sunoPrompt: good.sunoPrompt.replace('at 120 BPM', '') }, /BPM/));
ok('a style prompt that asks to imitate is refused', bad({ sunoPrompt: good.sunoPrompt + ' in the style of someone' }, /imitate/));
ok('missing chorus repetition, duet tags, Latin lines and a hook outside the chorus are refused', bad({ lyrics: lyrics.replace(/\[Chorus\]\n[^[]*/, '').replace(/\[Chorus\]\n[^[]*/, '') }, /chorus/) && bad({ lyrics: lyrics.replace('[Verse 2]', '[Verse 2 - Duet]') }, /duet|rap/) && bad({ lyrics: lyrics.replace('[Outro]', '[Outro]\nbaby stay') }, /Persian script/) && bad({ hook: 'چیزی دیگر' }, /hook/));
ok('a used title or hook is refused from the song memory', S.srvfCheckPackage(good, { memory: { title: ['🌹 بمون کنارم 🌹'], hook: [] } }).errors.some((e) => /already been used/.test(e)) && S.srvfCheckPackage(good, { memory: { title: [], hook: ['بمون کنارم امشب'] } }).errors.some((e) => /hook line has already/.test(e)));
ok('formal language and long lines are warnings, never a silent pass or a block', (() => { const r = S.srvfCheckPackage({ ...good, lyrics: lyrics.replace('صدات هنوز تو خونمه', 'من می دانم که می خواهم و نمی توانم') }); return r.ok && r.warnings.some((w) => /formal/.test(w)); })());
ok('ordinary objects are not banned (a window, a photo, rain pass)', S.srvfCheckPackage({ ...good, lyrics: lyrics.replace('دل من با تو آرومه', 'عکست کنار پنجره') }).ok);

// ── songwriter ──
const reply = { title: '🌹 بمون کنارم', titleFinglish: 'Bemoon Kenaram', hook: 'بمون کنارم امشب', lyrics, sunoPrompt: good.sunoPrompt, intro: 'x', concept: 'c', artist: 'Male', mood: 'Happy' };
const fin = W.srvfFinalize(reply, { memory: { title: [], hook: [] } });
ok('the business configuration is authoritative: female, no mood, whatever the reply says', fin.ok && fin.pkg.artist === 'Female' && fin.pkg.mood === '' && fin.pkg.vocal === 'female' && fin.pkg.title === 'بمون کنارم', fin.errors);
const J = (b, s = 200) => ({ ok: s < 300, status: s, json: async () => b });
const calls = [];
const fetchOk = async (u, o) => { calls.push(String(u)); if (String(u).includes('generation_memory')) return J([{ value: 'x' }]); return J({ content: [{ text: JSON.stringify(reply) }] }); };
const r1 = await W.srvfHandle({ contentFormat: 'long' }, { fetchImpl: fetchOk, apiKey: 'k', supabaseUrl: 'https://s', supabaseKey: 'k' });
ok('one request writes one checked package from one model call', r1.status === 200 && r1.json.success && calls.filter((c) => c.includes('anthropic')).length === 1, r1.json);
calls.length = 0;
const r2 = await W.srvfHandle({ contentFormat: 'short' }, { fetchImpl: fetchOk, apiKey: 'k' });
ok('a Short never writes a new song (no model call)', r2.status === 400 && r2.json.code === 'srv_farsi_short_from_long' && calls.length === 0);
const r3 = await W.srvfHandle({}, { fetchImpl: async (u) => (String(u).includes('generation_memory') ? J({}, 500) : J({})), apiKey: 'k', supabaseUrl: 'https://s', supabaseKey: 'k' });
ok('if the song memory cannot be read, nothing is written (originality cannot be checked)', r3.status === 503);
const r4 = await W.srvfHandle({}, { fetchImpl: async () => J({ content: [{ text: 'not json' }] }), apiKey: 'k' });
ok('an unusable reply is rejected with reasons for the next attempt, never saved', r4.json.success === false && r4.json.code === 'srv_farsi_checks_failed' && r4.json.failed.length > 0);
ok('the writer is told: spoken Persian, female, 118-122 BPM; nothing forbids ordinary objects; no old mood or Dari rules', /محاوره/.test(W.SRVF_SYSTEM) && /118 and 122 BPM/.test(W.SRVF_SYSTEM) && !/Dari|Duet|Romantic|Happy/.test(W.SRVF_SYSTEM) && !/never.*(window|object|photo)/i.test(W.SRVF_SYSTEM));

// ── publishing checks ──
const sent = S.srvfPublishMeta('long', good);
const video = { snippet: { channelId: S.SRVF_CHANNEL_ID, title: sent.title, description: sent.description, tags: sent.tags, categoryId: '10' }, status: { privacyStatus: 'private', selfDeclaredMadeForKids: false, containsSyntheticMedia: true } };
ok('read-back: identical settings confirm; any difference, a schedule or a public video is reported', S.srvfCompareUpload(video, sent).ok && S.srvfCompareUpload({ ...video, status: { ...video.status, publishAt: '2027-01-01' } }, sent).failed.includes('privacy') && S.srvfCompareUpload({ ...video, snippet: { ...video.snippet, title: 'x' } }, sent).failed.includes('title') && S.srvfCompareUpload(null, sent).checked === false);
ok('playlists: Shorts go to the Shorts playlist; the Long playlist only when configured', S.srvfPlaylistTargets(['short'], {})[0].id === 'PL64rNOGmVdtIM7hfzvb6U9yNPZncyf7Bh' && S.srvfPlaylistTargets(['long'], {})[0].id === null && S.srvfPlaylistTargets(['long'], { longPlaylistId: 'PLabcdefghij12' })[0].id === 'PLabcdefghij12' && S.srvfPlaylistTargets(['romantic'], {}).length === 0);

// ── production queue (both businesses; CEO orders 2026-11-30 and 2026-12-05) ──
const ctx = {}; vm.createContext(ctx); vm.runInContext(read('public/cadence.js'), ctx);
const C = ctx.MMMCadence, now = new Date(2026, 11, 9, 12); // Wednesday 9 Dec 2026, week 50
const on = { paused: false, shortsOn: true, mixOn: true };
const run = (over = {}) => C.plan({ now, tasks: [], slots: {}, channels: { 'SRV English': on, 'SRV Farsi': on }, published: {}, shortMade: {}, ...over });
const of = (r, e, f) => r.create.filter((x) => x.engine === e && (!f || x.format === f));
const first = run();
ok('a week is worked in this order: Studio Long, its Short, Silk Road Long, its Short', first.create.filter((x) => x.period === '2026-W50').map((x) => x.engine + ' ' + x.format).join() === 'SRV English long,SRV English short,SRV Farsi long,SRV Farsi short', first.create);
ok('the next week is available as well, so production can run ahead', of(first, 'SRV Farsi', 'long').map((x) => x.period).join() === '2026-W50,2026-W51');
ok('each Short is tied to its own Long from the start (no waiting for publication)', of(first, 'SRV English', 'short').every((s) => first.create[s.pairIndex].format === 'long' && first.create[s.pairIndex].period === s.period));
const t = (over) => ({ engine: 'SRV Farsi', status: 'assigned', contentFormat: 'long', isoDate: '2026-12-07', ...over });
ok('an unfinished queue does not grow: two open Longs stop a third', of(run({ tasks: [t({ id: 1, isoDate: '2026-11-23' }), t({ id: 2, isoDate: '2026-11-30' })] }), 'SRV Farsi', 'long').length === 0);
ok('a finished or cancelled Long keeps its week filled; a used slot is not re-created', of(run({ tasks: [t({ id: 1, status: 'done' })] }), 'SRV Farsi', 'long').map((x) => x.period).join() === '2026-W51' && of(run({ tasks: [t({ id: 1, status: 'done', cancelledAt: 1 })] }), 'SRV Farsi', 'long').map((x) => x.period).join() === '2026-W51' && of(run({ slots: { 'SRV Farsi|long|2026-W50': 1 } }), 'SRV Farsi', 'long').map((x) => x.period).join() === '2026-W51');
ok('test tasks neither fill nor block a week', of(run({ tasks: [t({ id: 1, isTest: true }), t({ id: 2, name: 'x [TEST]' })] }), 'SRV Farsi', 'long').length === 2);
const mixes = (r) => r.create.filter((x) => x.format === 'mix').map((x) => x.engine + ' ' + x.period + ' ' + x.queueCycle).join();
ok('both December Mixes are assigned at once, in the backlog cycle', mixes(first) === 'SRV English 2026-12 2026-W49,SRV Farsi 2026-12 2026-W49', mixes(first));
const done = (m) => [{ engine: 'SRV English', id: 50, status: 'done', isMix: true, cadencePeriod: m }, t({ id: 51, status: 'done', contentFormat: 'mix', cadencePeriod: m })];
ok('January\'s Mix waits for the fourth week of January', mixes(run({ now: new Date(2027, 0, 5, 12), tasks: done('2026-12') })) === '');
ok('it is assigned after four weekly cycles, once per business', mixes(run({ now: new Date(2027, 0, 19, 12), tasks: done('2026-12') })) === 'SRV English 2027-01 2027-W04,SRV Farsi 2027-01 2027-W04', mixes(run({ now: new Date(2027, 0, 19, 12), tasks: done('2026-12') })));
ok('a month that ended without its Mix is caught up once', /SRV English 2027-01/.test(mixes(run({ now: new Date(2027, 1, 2, 12), tasks: done('2026-12') }))));
ok('never a second Mix in a month, and none before the Mix is switched on', mixes(run({ now: new Date(2027, 0, 19, 12), tasks: done('2026-12').concat(done('2027-01')) })) === '' && run({ channels: { 'SRV English': { ...on, mixOn: false }, 'SRV Farsi': { ...on, mixOn: false } } }).create.every((x) => x.format !== 'mix'));
ok('SRV Studio before its Shorts are switched on gets no Short task', of(run({ channels: { 'SRV English': { ...on, shortsOn: false }, 'SRV Farsi': on } }), 'SRV English', 'short').length === 0);
ok('a paused business gets nothing', of(run({ channels: { 'SRV English': on, 'SRV Farsi': { paused: true } } }), 'SRV Farsi').length === 0);
const pub = { 'SRV Farsi': [{ pkgId: 'pA', taskId: 224, day: new Date(2026, 11, 4, 12) }, { pkgId: 'pB', taskId: 239, day: new Date(2026, 11, 1, 12), hasShort: true }] };
ok('a finished Long without a Short gets exactly one; one that has a Short or a Short task gets none', of(run({ published: pub }), 'SRV Farsi', 'short').filter((x) => x.source).map((x) => x.source.pkgId).join() === 'pA' && of(run({ published: pub, tasks: [t({ id: 7, contentFormat: 'short', cadenceShortSource: 'pA', status: 'done' })] }), 'SRV Farsi', 'short').filter((x) => x.source).length === 0);
const q = C.queue([t({ id: 5, contentFormat: 'mix', isMix: true, cadencePeriod: '2026-12' }), t({ id: 4, cadencePeriod: '2026-W50' }), t({ id: 3, contentFormat: 'short', cadencePeriod: '2026-W49' }), { id: 6, engine: 'SRV English', status: 'assigned', contentFormat: 'long', cadencePeriod: '2026-W50' }, t({ id: 9, status: 'done' }), t({ id: 8, isTest: true }), { id: 10, engine: 'NextWave', status: 'assigned' }]);
ok('queue order: backlog Short, December Mix, then Studio before Silk Road in the new week; closed, test and other business never appear', q.map((x) => x.id).join() === '3,5,6,4' && C.nextTask(q, 'SRV Farsi').id === 3, q.map((x) => x.id));
ok('a Short whose Long was cancelled leaves the queue', C.queue([t({ id: 1, status: 'done', cancelledAt: 1 }), t({ id: 2, contentFormat: 'short', cadenceShortOfTask: 1 })]).length === 0);

// ── the old system is gone ──
const page = read('public/index.html'), ops = read('api/ops.js'), gen = read('api/generate.js');
ok('no old Persian generator or gate remains in the page or server', !/SRV_FARSI_PROMPT|srvfCv2|srvFarsiCreativeV2:true|srv_farsi_creative_v2|farsi_regen_caption|FARSI_ARTIST_CYCLE|FARSI_MOOD_CYCLE|_srvFarsiCreativeV2/.test(page + ops + gen) && !fs.existsSync(new URL('lib/srvFarsiCreativeV2.mjs', root)));
const cfg = page.slice(page.indexOf('{id:"srv_farsi"'), page.indexOf('{id:"srv_english"'));
ok('the configuration offers one female artist only: no male, duet or mood choices', /modes:\["Female"\]/.test(cfg) && !/\bmale:\[|\bduet:\[|Duet|\bMale —|Romantic|Happy/.test(cfg));
ok('Silk Road Voices uploads are forced private and never scheduled on the server', /if \(engine === 'SRV Farsi'\) \{ metadata\.status\.privacyStatus = 'private'; delete metadata\.status\.publishAt;/.test(ops));
ok('the Silk Road code imports nothing from SRV Studio', !/srvStudio|srv-studio|SRV_STUDIO/.test(read('lib/srvFarsiStandard.mjs') + read('lib/srvFarsiSongwriter.mjs')));
ok('the page copy of the standard is byte-identical', read('lib/srvFarsiStandard.mjs') === read('public/srv-farsi/lib/srvFarsiStandard.mjs'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
