// SRV Studio standard (CEO order 2026-11-30): formats, publishing verification, test-upload isolation, image rotation. Pure; no network.
//   node tests/srv/test_studio_standard.mjs
import * as S from '../../lib/srvStudioStandard.mjs';
import * as P from '../../lib/srvStudioV2Pilot.mjs';
import * as AV from '../../lib/srvAvatarLibrary.mjs';
import * as MIX from '../../lib/srvStudioV2Mix.mjs';
import * as MU from '../../lib/srvStudioV2Music.mjs';
let pass = 0, fail = 0; const ok = (n, c, d = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c || !d ? '' : '  — ' + JSON.stringify(d).slice(0, 300)}`); };

ok('Long title template', S.srvStudioTitle('long', 'Keep Me Burning') === 'Keep Me Burning — Emotional Deep House | Night Drive');
ok('Short and Mix title templates are separate', S.srvStudioTitle('short', 'Keep Me Burning') === 'Keep Me Burning — Night Drive Deep House #Shorts' && S.srvStudioTitle('mix', 'December 2026 Mix') === 'December 2026 Mix — Emotional Deep House Mix | Night Drive');
ok('no title carries the old "SRV Studio" suffix; a long song name is kept whole', !/SRV Studio/.test(S.srvStudioTitle('long', 'x')) && S.srvStudioTitle('long', 'A'.repeat(70)).startsWith('A'.repeat(70)) && S.srvStudioTitle('long', 'A'.repeat(70)).length <= 100);
for (const f of ['long', 'short', 'mix']) {
  const d = S.srvStudioDescription(f);
  ok(`${f} description: AI disclosure, standard hashtags, no angle brackets, ≤ 5000`, /AI-generated/.test(d) && d.endsWith(S.srvStudioHashtags(f).join(' ')) && !/[<>]/.test(d) && d.length <= 5000);
  ok(`${f} description: no invented platform links`, !/spotify|apple music|soundcloud|https?:/i.test(d));
}
ok('Long hashtags are exactly the approved four', S.srvStudioHashtags('long').join(' ') === '#deephouse #nightdrive #emotional #srvstudio');
const empty = S.srvStudioFinalDescription('long', '   ');
ok('clearing a description returns the standard', empty === S.srvStudioDescription('long'));

// generator
const raw = { title: 'Hold the Line', hook: 'hold the line with me', lyrics: '[Verse 1]\na\n[Chorus]\nhold the line with me', shortLyrics: 'hold the line', bpm: 119, styleNotes: 'warm analog pads, phone ringing, vinyl crackle', captionYouTube: 'A long essay about the song', hashtags: '#SoftRock #Love' };
const { pkg } = MU.finalizeSrvStudioV2Package(raw, { isLong: true, mode: 'Female — Emotional' });
ok('generator: standard description and hashtags replace whatever the model wrote (no SoftRock, no essay)', pkg.captionYT === S.srvStudioDescription('long') && pkg.hashtags === S.srvStudioHashtags('long').join(' ') && !/SoftRock|essay/.test(JSON.stringify([pkg.captionYT, pkg.hashtags])));
ok('generator: Suno prompt 122-125 BPM, 3:30-4:30, early vocal, ≤ 1000 characters, no phone or vinyl notes', /\b12[2-5] BPM\b/.test(pkg.sunoPrompt) && /3:30-4:30/.test(pkg.sunoPrompt) && /10-16 seconds/.test(pkg.sunoPrompt) && pkg.sunoPrompt.length <= 1000 && !/phone|vinyl|crackle/i.test(pkg.sunoPrompt), pkg.sunoPrompt);
ok('generator: the package is stamped with the standard', pkg.srvDescriptionStd === S.SRV_STUDIO_STANDARD);

// mix
const tl = { totalSec: 620, items: [{ timestamp: '0:00', title: 'A', youtubeVideoId: 'abcdefghijk', index: 0 }] };
ok('mix: title and description follow the standard', MIX.srv2MixTitle('2026-12', tl) === 'December 2026 Mix — Emotional Deep House Mix | Night Drive' && MIX.srv2MixDescription('2026-12', tl).includes('#deephousemix') && MIX.srv2MixDescription('2026-12', tl).includes(S.SRV_STUDIO_AI_DISCLOSURE));
ok('mix: page copy of the library is byte-identical', (await import('node:fs')).readFileSync(new URL('../../lib/srvStudioV2Mix.mjs', import.meta.url), 'utf8') === (await import('node:fs')).readFileSync(new URL('../../public/srv-studio-v2/lib/srvStudioV2Mix.mjs', import.meta.url), 'utf8'));

// what YouTube reports against what was sent
const exp = { channelId: 'C', title: 'T', description: 'D\nline', tags: ['a', 'b'], categoryId: '10', privacyStatus: 'private', madeForKids: false, containsSyntheticMedia: true };
const video = { snippet: { channelId: 'C', title: 'T', description: 'D\nline', tags: ['b', 'a'], categoryId: '10' }, status: { privacyStatus: 'private', selfDeclaredMadeForKids: false, containsSyntheticMedia: true } };
ok('verification: matching video → ok', P.srv2CompareUpload(video, exp).ok === true);
const bad = P.srv2CompareUpload({ snippet: { ...video.snippet, title: 'X' }, status: { privacyStatus: 'public' } }, exp);
ok('verification: differences are named; a setting YouTube does not report is never counted as applied', bad.ok === false && bad.failed.includes('title') && bad.failed.includes('privacy') && bad.unreported.includes('audience') && bad.unreported.includes('syntheticMedia'), bad);
ok('verification: unreadable video → not checked', P.srv2CompareUpload(null, exp).checked === false);

// production upload: a test task never reaches a playlist or a release slot; a real one does, and is verified
async function run(taskExtra) {
  const settings = new Map([[P.SRV2_PROD_KEY, JSON.stringify({ enabled: true, format: 'long', dailyCap: 5, channelId: 'UC0nzWQX6AaUqlF5FozNpWPg' })]]);
  const calls = { playlist: 0, verify: null };
  const task = { id: 300, engine: 'SRV English', status: 'assigned', contentType: 'Long', isLong: true, createdAt: 1791000000000, name: 'SRV English — Long', ...taskExtra };
  const pkg = { id: 'pkg_900', engine: 'SRV English', srvTaskUid: 'srve_1791000000000_300' };
  const out = await P.srv2RunProductionUpload({
    now: () => Date.parse('2026-12-01T00:00:00Z'), flagOn: async () => true,
    getSetting: async (k) => (settings.has(k) ? { text: settings.get(k) } : null), casSetting: async (k, prev, next) => { settings.set(k, next); return true; },
    engineState: async () => 'running', taskByUid: async () => task, getPackage: async () => pkg, lookupChannel: async () => ({ channel_id: 'UC0nzWQX6AaUqlF5FozNpWPg' }),
    upload: async () => ({ status: 200, json: { ok: true, youtubeVideoId: 'abcdefghijk', channelId: 'UC0nzWQX6AaUqlF5FozNpWPg', privacyStatus: 'private' } }), newId: () => 'pr_1', by: 'operator',
    afterUpload: async () => { calls.playlist++; return { status: 'added' }; },
    verifyUpload: async ({ expected }) => { calls.verify = expected; return { checked: true, ok: true }; },
  }, { taskUid: 'srve_1791000000000_300', kind: 'long', pkgId: 'pkg_900', videoUrl: 'https://x.test/storage/v1/object/public/srv-assets/pkg_900/v.mp4', title: 'T — Emotional Deep House | Night Drive', description: S.srvStudioDescription('long'), tags: ['a'] }, { supabaseUrl: 'https://x.test' });
  return { out, calls, ledger: JSON.parse(settings.get(P.SRV2_PROD_LEDGER_KEY)) };
}
const real = await run({});
ok('production upload: playlist added once, no fixed release slot, settings read back from YouTube', real.out.status === 200 && real.calls.playlist === 1 && !real.out.json.plannedRelease && real.out.json.verification.ok === true && real.calls.verify.privacyStatus === 'private' && real.calls.verify.containsSyntheticMedia === true, real.out.json);
const test = await run({ name: 'SRV English — Long [TEST]', isTest: true });
ok('test upload: no playlist, no release slot, marked as a test in the ledger', test.out.status === 200 && test.calls.playlist === 0 && !test.out.json.plannedRelease && test.out.json.playlist.status === 'skipped' && test.ledger.entries[0].test === true, test.out.json);

// a Short (CEO order 2026-11-30: restore the original workflow): cut from a published, non-test Long; its own task; Shorts Collection and Sunday slot unchanged
{
  const base = { id: 'pkg_800', engine: 'SRV English', srvTaskUid: 'srve_1791000000000_200', title: 'Song', _srvLongVideoUrl: 'https://x.test/l.mp4', srvProduction: { youtubeVideoId: 'abcdefghijk' } };
  const shortRun = async (longPkg, longTask) => {
    const settings = new Map([[P.SRV2_PROD_KEY, JSON.stringify({ enabled: true, formats: ['long', 'short'], dailyCap: 5, channelId: 'UC0nzWQX6AaUqlF5FozNpWPg' })]]);
    const video = 'https://x.test/storage/v1/object/public/srv-assets/pkg_901/s.mp4';
    const shortPkg = { id: 'pkg_901', engine: 'SRV English', srvTaskUid: 'srve_1791000000001_301', title: 'Song', _srvShortVideoUrl: video, srvRender: { durationSec: 30, width: 1080, height: 1920 }, srvShortOf: { longPkgId: 'pkg_800', durationSec: 30, startSec: 60 } };
    const tasks = { srve_1791000000001_301: { id: 301, engine: 'SRV English', status: 'assigned', contentType: 'Short', contentFormat: 'short', isLong: false, srvPromo: true }, srve_1791000000000_200: longTask };
    let playlistKind = null;
    const out = await P.srv2RunProductionUpload({ now: () => Date.parse('2026-12-01T00:00:00Z'), flagOn: async () => true, getSetting: async (k) => (settings.has(k) ? { text: settings.get(k) } : null), casSetting: async (k, a, b) => { settings.set(k, b); return true; }, engineState: async () => 'running', taskByUid: async (u) => tasks[u] || null, getPackage: async (id) => (id === 'pkg_901' ? shortPkg : longPkg), lookupChannel: async () => ({ channel_id: 'UC0nzWQX6AaUqlF5FozNpWPg' }), upload: async () => ({ status: 200, json: { ok: true, youtubeVideoId: 'zzzzzzzzzzz', channelId: 'UC0nzWQX6AaUqlF5FozNpWPg', privacyStatus: 'private' } }), newId: () => 'pr_2', afterUpload: async ({ kind }) => { playlistKind = kind; return { status: 'added' }; } },
      { taskUid: 'srve_1791000000001_301', kind: 'short', pkgId: 'pkg_901', videoUrl: video, title: 'Song — Night Drive Deep House #Shorts', description: S.srvStudioDescription('short'), tags: [] }, { supabaseUrl: 'https://x.test' });
    return { out, playlistKind };
  };
  const good = await shortRun(base, { id: 200, engine: 'SRV English', status: 'done', isLong: true });
  ok('Short from a published Long: uploaded privately, Short playlist, no fixed release slot', good.out.status === 200 && good.playlistKind === 'short' && !good.out.json.plannedRelease, good.out.json);
  ok('Short from an unpublished Long is refused', (await shortRun({ ...base, srvProduction: undefined }, { id: 200, engine: 'SRV English' })).out.json.error === 'short_source_long_not_published');
  ok('Short from a test song is refused', (await shortRun(base, { id: 200, engine: 'SRV English', isTest: true })).out.json.error === 'short_source_long_is_test');
  const render = (await import('node:fs')).readFileSync(new URL('../../public/srv-studio-v2/srv2-render.mjs', import.meta.url), 'utf8');
  ok('a Short keeps its original cover (small wordmark, original crop); only Long and Mix are clean', render.includes("wordmark: !clean || kind === 'short', close: clean && kind === 'long'"));
}

// artist image rotation
const reg = AV.emptyRegistry('srv_english');
const item = AV.makeItem({ id: 'up_e_x', business: 'srv_english', value: { artist: 'female', label: 'n', focus: { fx: 0.5, fy: 0.4, fw: 0.2 }, type: 'jpeg', width: 1672, height: 941 }, sha256: 's', bytes: 1, paths: {}, urls: { src: 'a', thumb: 'b' }, by: 'operator', at: 'x' });
reg.items.push(item);
ok('a new SRV English upload is outside the automatic rotation', item.rotation === false);
ok('a new Silk Road Voices upload is also outside the automatic rotation (CEO order 2026-11-30)', AV.makeItem({ id: 'up_f_x', business: 'srv_farsi', value: { artist: 'female', label: '', focus: {}, type: 'jpeg', width: 1672, height: 941 }, sha256: 's', bytes: 1, paths: {}, urls: {}, by: 'ceo', at: 'x' }).rotation === false);
ok('only the CEO adds an image to the rotation', AV.applyUpdate(reg, { id: 'up_e_x', op: 'rotation_on' }, { by: 'operator', at: 'x', builtinsByArtist: {} }).error === 'ceo_only' && AV.applyUpdate(reg, { id: 'up_e_x', op: 'rotation_on' }, { by: 'ceo', at: 'x', builtinsByArtist: {} }).registry.items[0].rotation === true);
ok('rotation controls do not exist for SRV Farsi or built-in images', AV.applyUpdate(AV.emptyRegistry('srv_farsi'), { id: 'female_01', op: 'rotation_off' }, { by: 'ceo', at: 'x', builtinsByArtist: AV.BUILTIN_AVATARS.srv_farsi }).error === 'op_not_allowed' && AV.applyUpdate(AV.emptyRegistry('srv_english'), { id: 'srv2-fm-01', op: 'rotation_off' }, { by: 'ceo', at: 'x', builtinsByArtist: AV.BUILTIN_AVATARS.srv_english }).error === 'op_not_allowed');
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
