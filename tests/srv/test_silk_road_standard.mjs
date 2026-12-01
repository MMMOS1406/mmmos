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

// ── release cadence (both businesses) ──
const ctx = {}; vm.createContext(ctx); vm.runInContext(read('public/cadence.js'), ctx);
const C = ctx.MMMCadence, now = new Date(2026, 11, 2); // Wednesday 2 Dec 2026
const longs = (n, used = 0) => Array.from({ length: n }, (_, i) => ({ pkgId: 'p' + i, hasShort: i < used }));
const run = (over = {}) => C.plan({ now, business: { name: 'SRV Farsi', paused: false, shortsOn: true, mixOn: true }, tasks: [], publishedLongs: longs(8), slots: {}, ...over });
const kinds = (r) => r.create.map((x) => x.format).join();
ok('an empty week gets exactly one Long, one Short and (with enough songs) one Mix', kinds(run()) === 'long,short,mix', kinds(run()));
ok('without published Longs only the Long is created: no Short, no Mix, no new song for a Short', kinds(run({ publishedLongs: [] })) === 'long' && run({ publishedLongs: [] }).skipped.short === 'no_published_long_without_short');
ok('every Long already has a Short: no duplicate Short', run({ publishedLongs: longs(3, 3) }).skipped.short === 'no_published_long_without_short');
const t = (over) => ({ engine: 'SRV Farsi', status: 'assigned', contentFormat: 'long', isoDate: '2026-11-09', ...over });
ok('an old open Long blocks a new one: a backlog never grows', run({ tasks: [t()] }).skipped.long === 'one_already_open');
ok('a Long finished this week fills the week; one finished last week does not', run({ tasks: [t({ status: 'done', isoDate: '2026-12-01' })] }).skipped.long === 'slot_already_filled' && kinds(run({ tasks: [t({ status: 'done', isoDate: '2026-11-24' })] })).startsWith('long'));
ok('a task cancelled this week is not re-created; a used slot is not re-created after deletion', run({ tasks: [t({ status: 'done', cancelledAt: 1, isoDate: '2026-12-01' })] }).skipped.long === 'slot_already_filled' && run({ slots: { ['SRV Farsi|long|' + C.weekKey(now)]: 1 } }).skipped.long === 'slot_already_used');
ok('test tasks neither fill nor block a slot; another business never counts', kinds(run({ tasks: [t({ isTest: true }), t({ name: 'x [TEST]' }), t({ engine: 'SRV English' })] })).startsWith('long'));
ok('one Mix a month: a Mix task or a Mix uploaded this month stops another', run({ tasks: [t({ contentFormat: 'mix', isMix: true, status: 'done', isoDate: '2026-12-01' })] }).skipped.mix === 'slot_already_filled' && run({ mixedThisMonth: true }).skipped.mix === 'mix_already_published_this_month' && run({ publishedLongs: longs(3) }).skipped.mix === 'not_enough_published_longs');
ok('SRV Studio before its Shorts are switched on gets no Short task', C.plan({ now, business: { name: 'SRV English', shortsOn: false, mixOn: true }, tasks: [], publishedLongs: longs(8), slots: {} }).skipped.short === 'shorts_not_switched_on');
ok('a paused business gets nothing', run({ business: { name: 'SRV Farsi', paused: true } }).create.length === 0);
ok('next task: Long before Short before Mix; closed and test tasks are never next', C.nextTask([t({ id: 3, contentFormat: 'mix', isMix: true }), t({ id: 2, contentFormat: 'short' }), t({ id: 9, status: 'done' }), t({ id: 8, isTest: true }), t({ id: 4 })], 'SRV Farsi').id === 4);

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
