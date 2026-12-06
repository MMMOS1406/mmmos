// Stale uploaded Mix records (CEO order 2026-12-06 §8): MMMOS asks YouTube about every recorded Mix upload, and a Mix whose video was deleted is released
// only on a CEO session, after YouTube confirms it is gone, with the record and upload line copied to the removal archive first. Nothing else changes.
//   node tests/srv/test_mix_reconcile.mjs
import * as MS from '../../lib/srvStudioV2MixServer.mjs';
const out = []; let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) pass++; else fail++; out.push((c ? 'PASS ' : 'FAIL ') + n + (c || x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 500))); };
const CH = 'UC0nzWQX6AaUqlF5FozNpWPg', NOW = Date.parse('2026-12-06T15:00:00Z');
const rec = (id, month, vid, status = 'uploaded') => ({ mixId: id, monthKey: month, status, title: 'T ' + id, upload: { youtubeVideoId: vid, verified: true }, audit: [] });
function world({ by = 'ceo', videos = {} } = {}) {
  const table = {
    srv_studio_v2_mix: JSON.stringify({ enabled: true, channelId: CH, playlistId: null }),
    srv_studio_v2_mixes: JSON.stringify({ rev: 34, mixes: { m_old: rec('m_old', '2026-12', 'AAAAAAAAAAA'), m_nov: rec('m_nov', '2026-11', 'BBBBBBBBBBB'), m_dec2: rec('m_dec2', '2027-01', 'CCCCCCCCCCC', 'public'), m_draft: { mixId: 'm_draft', monthKey: '2027-02', status: 'draft' } } }),
    srv_studio_v2_mix_ledger: JSON.stringify({ rev: 10, entries: [{ id: 'e1', mixKey: 'm_old', monthKey: '2026-12', status: 'uploaded', youtubeVideoId: 'AAAAAAAAAAA' }, { id: 'e2', mixKey: 'm_nov', monthKey: '2026-11', status: 'uploaded', youtubeVideoId: 'BBBBBBBBBBB' }, { id: 'e3', mixKey: 'm_dec2', monthKey: '2027-01', status: 'uploaded', youtubeVideoId: 'CCCCCCCCCCC' }] }),
    srv_studio_v2_mix_removed: JSON.stringify({ rev: 1, removed: { 'mix_old@ZZZZZZZZZZZ': { record: { x: 1 } } }, repairs: [] }),
  };
  const yt = { getVideosStatus: async (ids) => { const o = {}; ids.forEach((i) => { if (videos[i] !== undefined && videos[i] !== null) o[i] = { channelId: videos[i].ch || CH, privacyStatus: videos[i].privacy || 'private', publishAt: videos[i].publishAt || null }; }); return o; } };
  const deps = { now: () => NOW, by, flagOn: async () => true, getSetting: async (k) => (table[k] != null ? { text: table[k] } : null), casSetting: async (k, o, n) => { if ((table[k] != null ? table[k] : null) !== o) return false; table[k] = n; return true; }, listSrvPackages: async () => [], lookupChannel: async () => ({ channel_id: CH }), ytFor: async () => yt };
  return { deps, table, snap: () => JSON.parse(JSON.stringify(table)) };
}
const run = (w, body) => MS.srv2RunMixOp(w.deps, body);

// verify_uploaded
{
  const w = world({ videos: { AAAAAAAAAAA: null, BBBBBBBBBBB: { privacy: 'private', publishAt: '2026-12-10T23:00:00Z' }, CCCCCCCCCCC: { privacy: 'public' } } });
  const before = w.snap(); const r = (await run(w, { op: 'verify_uploaded' })).json;
  const by = Object.fromEntries((r.mixes || []).map((m) => [m.mixId, m]));
  ok('verify_uploaded: a deleted video is reported removed', by.m_old && by.m_old.state === 'removed', r);
  ok('verify_uploaded: a private video with a release date is scheduled, with its date', by.m_nov && by.m_nov.state === 'scheduled' && by.m_nov.publishAt === '2026-12-10T23:00:00Z', by.m_nov);
  ok('verify_uploaded: a public video is public; a draft is not listed', by.m_dec2 && by.m_dec2.state === 'public' && !by.m_draft && r.mixes.length === 3, r.mixes && r.mixes.length);
  ok('verify_uploaded changes nothing', JSON.stringify(before) === JSON.stringify(w.snap()));
}
// reconcile_removed refusals
{
  const w = world({ by: 'operator', videos: { AAAAAAAAAAA: null } }); const before = w.snap();
  const r = await run(w, { op: 'reconcile_removed', mixId: 'm_old' });
  ok('the VA session cannot release a record (CEO session only)', r.status === 403 && r.json.error === 'ceo_session_required' && JSON.stringify(before) === JSON.stringify(w.snap()), r.json);
}
{
  const w = world({ videos: { AAAAAAAAAAA: { privacy: 'private' } } }); const before = w.snap();
  const r = await run(w, { op: 'reconcile_removed', mixId: 'm_old' });
  ok('a video that is still on YouTube is never released', r.status === 409 && r.json.error === 'video_still_on_youtube' && JSON.stringify(before) === JSON.stringify(w.snap()), r.json);
}
{
  const w = world({ videos: { AAAAAAAAAAA: { privacy: 'public', ch: 'UCsomeoneelse000000000' } } }); const before = w.snap();
  const r = await run(w, { op: 'reconcile_removed', mixId: 'm_old' });
  ok('a video on another channel is not treated as removed', r.status === 409 && JSON.stringify(before) === JSON.stringify(w.snap()), r.json);
}
{
  const w = world({ videos: {} }); const before = w.snap();
  const r1 = await run(w, { op: 'reconcile_removed', mixId: 'm_draft' }), r2 = await run(w, { op: 'reconcile_removed', mixId: 'nope' });
  ok('a draft or an unknown Mix cannot be released', r1.json.error === 'mix_not_uploaded' && r2.json.error === 'mix_not_uploaded' && JSON.stringify(before) === JSON.stringify(w.snap()));
}
// the correction
{
  const w = world({ videos: { BBBBBBBBBBB: { privacy: 'private' }, CCCCCCCCCCC: { privacy: 'public' } } }); const before = w.snap();
  const r = await run(w, { op: 'reconcile_removed', mixId: 'm_old' });
  const A = w.snap(), mixes = JSON.parse(A.srv_studio_v2_mixes), led = JSON.parse(A.srv_studio_v2_mix_ledger), rem = JSON.parse(A.srv_studio_v2_mix_removed);
  const key = 'm_old@AAAAAAAAAAA';
  ok('a removed video: the record is archived verbatim, the upload line failed, the month released', r.json.ok === true && JSON.stringify(rem.removed[key].record) === JSON.stringify(JSON.parse(before.srv_studio_v2_mixes).mixes.m_old) && rem.removed[key].originalLedgerEntry.status === 'uploaded' && !mixes.mixes.m_old && led.entries[0].status === 'failed' && led.entries[0].previousStatus === 'uploaded' && led.entries[0].videoAvailable === false, r.json);
  ok('the earlier archive entry, other months and the draft are untouched', JSON.stringify(rem.removed['mix_old@ZZZZZZZZZZZ']) === JSON.stringify(JSON.parse(before.srv_studio_v2_mix_removed).removed['mix_old@ZZZZZZZZZZZ']) && JSON.stringify(mixes.mixes.m_nov) === JSON.stringify(JSON.parse(before.srv_studio_v2_mixes).mixes.m_nov) && mixes.mixes.m_dec2 && mixes.mixes.m_draft && led.entries[1].status === 'uploaded' && led.entries[2].status === 'uploaded');
  ok('revisions advance by one and the month has no live upload any more', mixes.rev === 35 && led.rev === 11 && rem.rev === 2 && !led.entries.some((e) => e.monthKey === '2026-12' && ['pending', 'uploaded'].includes(e.status)));
  const again = await run(w, { op: 'reconcile_removed', mixId: 'm_old' });
  ok('asking again changes nothing', again.json.error === 'mix_not_uploaded' && JSON.stringify(A) === JSON.stringify(w.snap()));
}
// a crash between the steps is completed by asking again
{
  const w = world({ videos: {} });
  const real = w.deps.casSetting; let n = 0;
  w.deps.casSetting = async (k, o, nv) => { if (k === 'srv_studio_v2_mixes') { n++; throw new Error('simulated crash'); } return real(k, o, nv); };
  let threw = false; try { await run(w, { op: 'reconcile_removed', mixId: 'm_old' }); } catch (_) { threw = true; }
  const mid = w.snap(); w.deps.casSetting = real;
  const r = await run(w, { op: 'reconcile_removed', mixId: 'm_old' });
  const A = w.snap(), rem = JSON.parse(A.srv_studio_v2_mix_removed);
  ok('after an interruption the archive is not duplicated and a second request finishes the release', threw && !!JSON.parse(mid.srv_studio_v2_mixes).mixes.m_old && r.json.ok === true && !JSON.parse(A.srv_studio_v2_mixes).mixes.m_old && Object.keys(rem.removed).length === 2 && rem.rev === 2, { threw, r: r.json });
}
console.log(out.join('\n')); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
