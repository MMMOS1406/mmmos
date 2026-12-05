// SRV Studio V2 — order SRV-STUDIO-V2-023: VA upload allowance (server-enforced, separate ledger) and the one-time,
// admin-authorized title correction. Runs the REAL lib/srvStudioV2Pilot.mjs with in-memory settings; nothing leaves
// this machine. Run: node tests/srv/test_srv_studio_v2_023.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as P from '../../lib/srvStudioV2Pilot.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let pass = 0, fail = 0; const out = [];
const ok = (n, c, x) => { c ? pass++ : fail++; out.push((c ? 'PASS ' : 'FAIL ') + n + (x !== undefined && !c ? '  ' + JSON.stringify(x).slice(0, 300) : '')); };
const SB = 'https://tldcwvtwjypmwynsklsd.supabase.co';
const CH = 'UC0nzWQX6AaUqlF5FozNpWPg';
const NOW = Date.UTC(2026, 9, 16, 15, 0, 0);
const iso = (ms) => new Date(ms).toISOString();
const PILOT_LEDGER = JSON.stringify({ rev: 2, entries: [{ id: 'pl_1', taskUid: 'srve_1791661404055_133', kind: 'short', status: 'uploaded', youtubeVideoId: 'vX_L0Z9kN-k', channelId: CH, privacyStatus: 'private' }] });
const PILOT_CFG = JSON.stringify({ enabled: true, tasks: { long: 'srve_1791661440767_137', short: 'srve_1791661404055_133' }, maxUploads: 2, expires: iso(NOW + 6 * 86400000), channelId: CH });
const VA_CFG = JSON.stringify({ enabled: true, maxUploads: 2, perKind: { long: 1, short: 1 }, expires: iso(NOW + 6 * 86400000), channelId: CH });

function world(settings = {}, o = {}) {
  const table = { [P.SRV2_PILOT_KEY]: PILOT_CFG, [P.SRV2_PILOT_LEDGER_KEY]: PILOT_LEDGER, ...settings };
  const writes = []; const uploads = []; let n = 0;
  const deps = {
    now: () => NOW, flagOn: async () => o.flag !== false, engineState: async () => o.engine || 'test',
    getSetting: async (k) => (k in table ? { text: table[k] } : null),
    casSetting: async (k, oldT, newT) => { writes.push(k); if ((k in table ? table[k] : null) !== oldT) return false; table[k] = newT; return true; },
    lookupChannel: async () => ({ channel_id: o.channel || CH }),
    upload: async (b) => { uploads.push(b); return { status: 200, json: { ok: true, youtubeVideoId: 'yt' + (++n), channelId: CH, privacyStatus: 'private' } }; },
    newId: () => 'va_' + (++n), by: o.by || 'operator',
  };
  return { table, writes, uploads, deps };
}
const req = (uid, kind, o = {}) => ({ taskUid: uid, kind, pkgId: 'pkg_' + uid.slice(-3), videoUrl: `${SB}/storage/v1/object/public/srv-assets/pkg_${uid.slice(-3)}/v.mp4`, title: 'Song ' + uid.slice(-3) + ' - Emotional Deep House | Night Drive SRV Studio', description: 'x\nMusic, vocals and visuals in this video are AI-generated and edited by SRV Studio.', tags: ['SRV Studio'], ...o });
const L = (w) => JSON.parse(w.table[P.SRV2_VA_LEDGER_KEY] || '{"entries":[]}').entries;

// ── VA allowance ──
{
  const w = world();
  const r = await P.srv2RunVaUpload(w.deps, req('srve_1791661404055_201', 'short'), { supabaseUrl: SB });
  ok('VA: OFF until the CEO authorizes it (no allowance row → refused, nothing uploaded)', r.status === 403 && r.json.error === 'va_allowance_not_configured' && r.json.va === true && w.uploads.length === 0);
}
{
  const w = world({ [P.SRV2_VA_KEY]: VA_CFG });
  const a = await P.srv2RunVaUpload(w.deps, req('srve_1791661404055_202', 'long'), { supabaseUrl: SB });
  const b = await P.srv2RunVaUpload(w.deps, req('srve_1791661404055_203', 'short'), { supabaseUrl: SB });
  const c = await P.srv2RunVaUpload(w.deps, req('srve_1791661404055_204', 'short'), { supabaseUrl: SB });
  ok('VA: one Long + one Short upload private, unscheduled, clean title, SRV English engine', a.status === 200 && b.status === 200 && a.json.va === true && w.uploads.length === 2 && w.uploads.every((u) => u.privacyStatus === 'private' && u.publishAt === null && u.engine === 'SRV English' && !/\[TEST\]/.test(u.title)));
  ok('VA: a third upload is refused — the two-upload ceiling is enforced on the server', c.status === 409 && ['va_allowance_limit_reached', 'va_allowance_format_used'].includes(c.json.error) && w.uploads.length === 2);
  ok('VA: its own ledger records both uploads with who uploaded them', L(w).length === 2 && L(w).every((e) => e.status === 'uploaded' && e.by === 'operator'));
  ok('VA: the CEO pilot ledger and configuration are never written', w.table[P.SRV2_PILOT_LEDGER_KEY] === PILOT_LEDGER && w.table[P.SRV2_PILOT_KEY] === PILOT_CFG && !w.writes.includes(P.SRV2_PILOT_LEDGER_KEY));
}
{
  const w = world({ [P.SRV2_VA_KEY]: VA_CFG });
  await P.srv2RunVaUpload(w.deps, req('srve_1791661404055_205', 'short'), { supabaseUrl: SB });
  const again = await P.srv2RunVaUpload(w.deps, req('srve_1791661404055_206', 'short'), { supabaseUrl: SB });
  const same = await P.srv2RunVaUpload(w.deps, req('srve_1791661404055_205', 'long'), { supabaseUrl: SB });
  ok('VA: at most one per format; the same task never twice', again.json.error === 'va_allowance_format_used' && same.json.error === 'task_already_uploaded_or_in_progress' && w.uploads.length === 1);
}
{
  const base = { [P.SRV2_VA_KEY]: VA_CFG };
  const eng = await P.srv2RunVaUpload(world(base, { engine: 'running' }).deps, req('srve_1791661404055_207', 'short'), { supabaseUrl: SB });
  const ch = await P.srv2RunVaUpload(world(base, { channel: 'UC_other' }).deps, req('srve_1791661404055_207', 'short'), { supabaseUrl: SB });
  const fl = await P.srv2RunVaUpload(world(base, { flag: false }).deps, req('srve_1791661404055_207', 'short'), { supabaseUrl: SB });
  const tt = await P.srv2RunVaUpload(world(base).deps, req('srve_1791661404055_207', 'short', { title: '[TEST] x' }), { supabaseUrl: SB });
  const src = await P.srv2RunVaUpload(world(base).deps, req('srve_1791661404055_207', 'short', { videoUrl: 'https://evil.example/v.mp4' }), { supabaseUrl: SB });
  ok('VA: refused unless engine TEST, SRV Studio channel, V2 on, clean title and a video from the package', eng.json.error === 'engine_not_in_test' && ch.json.error === 'wrong_channel' && fl.json.error === 'srv_studio_v2_off' && tt.json.error === 'bad_title' && src.json.error === 'video_not_from_this_package');
}
{
  const bad = (o) => P.srv2ParseVaConfig(JSON.stringify({ enabled: true, maxUploads: 2, perKind: { long: 1, short: 1 }, expires: iso(NOW + 86400000), channelId: CH, ...o }), NOW).error;
  ok('VA config: ceiling ≤ 2, per-format quota ≤ ceiling, SRV Studio channel, expiry within 14 days', bad({ maxUploads: 3 }) === 'va_allowance_max_invalid' && bad({ perKind: { long: 3, short: 0 } }) === 'va_allowance_per_kind_invalid' && bad({ perKind: { long: 0, short: 0 } }) === 'va_allowance_per_kind_invalid' && !bad({ perKind: { long: 2, short: 0 } }) && bad({ channelId: 'UC_x' }) === 'va_allowance_channel_invalid' && bad({ expires: iso(NOW + 20 * 86400000) }) === 'va_allowance_expiry_too_far' && bad({ enabled: false }) === 'va_allowance_disabled' && !bad({}));
}
{
  // The pilot is unchanged by the shared runner: still its own key/ledger/tag, one Long slot left.
  const w = world();
  const r = await P.srv2RunPilotUpload(w.deps, req('srve_1791661440767_137', 'long'), { supabaseUrl: SB });
  ok('Pilot unchanged: Long #137 uses the remaining pilot slot, recorded in the pilot ledger only', r.status === 200 && r.json.pilot === true && JSON.parse(w.table[P.SRV2_PILOT_LEDGER_KEY]).entries.length === 2 && !(P.SRV2_VA_LEDGER_KEY in w.table));
  const r2 = await P.srv2RunPilotUpload(w.deps, req('srve_1791661404055_133', 'short'), { supabaseUrl: SB });
  ok('Pilot unchanged: the already-uploaded Short #133 is refused (ledger not reset)', r2.json.error === 'task_already_uploaded_or_in_progress');
}

// ── 026: Long-only VA allowance on the existing ledger (one Long already uploaded) ──
{
  const LONG_ONLY = JSON.stringify({ enabled: true, maxUploads: 2, perKind: { long: 2, short: 0 }, expires: iso(NOW + 6 * 86400000), channelId: CH });
  const prior = JSON.stringify({ rev: 2, entries: [{ id: 'va_1', taskUid: 'srve_1791661404055_136', kind: 'long', status: 'uploaded', youtubeVideoId: '9-GE-FEAUNM', channelId: CH, by: 'operator' }] });
  const w = world({ [P.SRV2_VA_KEY]: LONG_ONLY, [P.SRV2_VA_LEDGER_KEY]: prior });
  const sh = await P.srv2RunVaUpload(w.deps, req('srve_1792170000000_150', 'short'), { supabaseUrl: SB });
  const l1 = await P.srv2RunVaUpload(w.deps, req('srve_1792170000000_151', 'long'), { supabaseUrl: SB });
  const l2 = await P.srv2RunVaUpload(w.deps, req('srve_1792170000000_152', 'long'), { supabaseUrl: SB });
  const entries = L(w);
  ok('026 VA allowance: a Short is refused (format not allowed) and nothing is uploaded for it', sh.json.error === 'va_allowance_format_not_allowed' && !w.uploads.some((u) => u.title.includes('_150') || /150/.test(u.title)));
  ok('026 VA allowance: exactly ONE new Long is allowed on top of the existing upload; a further Long is refused', l1.status === 200 && l2.json.error === 'va_allowance_limit_reached' && w.uploads.length === 1);
  ok('026 the existing ledger entry (#136, 9-GE-FEAUNM) is kept — counters are not reset', entries.length === 2 && entries[0].youtubeVideoId === '9-GE-FEAUNM' && entries[1].kind === 'long' && entries[1].status === 'uploaded');
}

// ── 028: normal SRV Studio production uploads ──
{
  const PROD = JSON.stringify({ enabled: true, format: 'long', dailyCap: 2, channelId: CH });
  const VA_LEDGER = JSON.stringify({ rev: 4, entries: [{ id: 'va_1', taskUid: 'srve_1791661404055_136', kind: 'long', pkgId: 'pkg_1792160628322', status: 'uploaded', youtubeVideoId: '9-GE-FEAUNM', channelId: CH }, { id: 'va_2', taskUid: 'srve_1791670106885_138', kind: 'long', pkgId: 'pkg_138', status: 'uploaded', youtubeVideoId: 'UvD7hUQH4aM', channelId: CH }] });
  const tasks = {
    srve_1792200000000_201: { id: 201, engine: 'SRV English', isLong: true, contentType: 'Long', status: 'assigned' },
    srve_1792200000000_202: { id: 202, engine: 'SRV English', isLong: true, contentType: 'Long', status: 'generating' },
    srve_1792200000000_203: { id: 203, engine: 'SRV English', isLong: true, contentType: 'Long', status: 'assigned' },
    srve_1792200000000_204: { id: 204, engine: 'SRV English', isLong: false, contentType: 'Short Video', status: 'assigned' },
    srve_1792200000000_205: { id: 205, engine: 'SRV English', isLong: true, status: 'done', srvRetired: { reason: 'x' }, cancelledAt: 1 },
    srve_1792200000000_206: { id: 206, engine: 'SRV English', isLong: true, contentType: 'Long', status: 'done' },
    srve_1791661404055_136: { id: 136, engine: 'SRV English', isLong: true, contentType: 'Long', status: 'assigned' },
  };
  const pw = (o = {}) => { const w = world({ [P.SRV2_PROD_KEY]: o.cfg === undefined ? PROD : o.cfg, [P.SRV2_VA_LEDGER_KEY]: VA_LEDGER }, o); Object.assign(w.deps, { engineState: async () => o.engine || 'test', taskByUid: async (u) => tasks[u] || null, getPackage: async (id) => ({ engine: 'SRV English', srvTaskUid: o.pkgTask || ('srve_1792200000000_' + id.slice(-3)) }) }); return w; };
  const rq = (n, kind = 'long', o = {}) => req('srve_1792200000000_' + n, kind, { pkgId: 'pkg_' + n, videoUrl: `${SB}/storage/v1/object/public/srv-assets/pkg_${n}/v.mp4`, ...o });
  const off = await P.srv2RunProductionUpload(pw({ cfg: null }).deps, rq(201), { supabaseUrl: SB });
  ok('028 production: OFF until switched on (no config row → refused, nothing uploaded)', off.json.error === 'production_not_configured' && off.json.production === true);
  const w = pw();
  const a = await P.srv2RunProductionUpload(w.deps, rq(201), { supabaseUrl: SB });
  ok('028 production: a new SRV Studio Long uploads PRIVATE, unscheduled, clean title, SRV English engine, recorded with who uploaded it', a.status === 200 && a.json.production === true && w.uploads.length === 1 && w.uploads[0].privacyStatus === 'private' && w.uploads[0].publishAt === null && !/\[TEST\]/.test(w.uploads[0].title) && w.uploads[0].engine === 'SRV English' && JSON.parse(w.table[P.SRV2_PROD_LEDGER_KEY]).entries[0].by === 'operator');
  const dup = await P.srv2RunProductionUpload(w.deps, rq(201), { supabaseUrl: SB });
  ok('028 duplicate prevention: the same task never uploads twice', dup.json.error === 'task_already_uploaded_or_in_progress' && w.uploads.length === 1);
  const prev = await P.srv2RunProductionUpload(w.deps, req('srve_1791661404055_136', 'long', { pkgId: 'pkg_1792160628322', videoUrl: `${SB}/storage/v1/object/public/srv-assets/pkg_1792160628322/v.mp4` }), { supabaseUrl: SB });
  ok('028 duplicate prevention spans the earlier ledgers: a task already uploaded under the VA allowance is refused', prev.json.error === 'task_already_uploaded_or_in_progress');
  const b = await P.srv2RunProductionUpload(w.deps, rq(202), { supabaseUrl: SB });
  const cap = await P.srv2RunProductionUpload(w.deps, rq(203), { supabaseUrl: SB });
  ok('028 daily cap: the configured number per day (here 2), then refused until tomorrow', b.status === 200 && cap.json.error === 'production_daily_cap_reached' && w.uploads.length === 2);
  const g = pw();
  const sh = await P.srv2RunProductionUpload(g.deps, rq(204, 'short'), { supabaseUrl: SB });
  const shLong = await P.srv2RunProductionUpload(g.deps, rq(204, 'long'), { supabaseUrl: SB });
  const ret = await P.srv2RunProductionUpload(g.deps, rq(205), { supabaseUrl: SB });
  const closed = await P.srv2RunProductionUpload(g.deps, rq(206), { supabaseUrl: SB });
  const unknown = await P.srv2RunProductionUpload(g.deps, rq(299), { supabaseUrl: SB });
  ok('028 Long only: a Short (or a Short task posted as long) is refused', sh.json.error === 'production_long_only' && shLong.json.error === 'production_long_only');
  ok('028 cancelled/retired, closed and unknown tasks are refused', ret.json.error === 'task_retired_or_cancelled' && closed.json.error === 'task_closed' && unknown.json.error === 'task_not_found' && g.uploads.length === 0);
  const other = await P.srv2RunProductionUpload(pw({ pkgTask: 'srve_1792200000000_999' }).deps, rq(201), { supabaseUrl: SB });
  const paused = await P.srv2RunProductionUpload(pw({ engine: 'paused' }).deps, rq(201), { supabaseUrl: SB });
  const running = await P.srv2RunProductionUpload(pw({ engine: 'running' }).deps, rq(201), { supabaseUrl: SB });
  const wrongCh = await P.srv2RunProductionUpload(pw({ channel: 'UC_other' }).deps, rq(201), { supabaseUrl: SB });
  const tt = await P.srv2RunProductionUpload(pw().deps, rq(201, 'long', { title: '[TEST] x' }), { supabaseUrl: SB });
  const nodisc = await P.srv2RunProductionUpload(pw().deps, rq(201, 'long', { description: 'no disclosure' }), { supabaseUrl: SB });
  ok('028 a package that belongs to another task, a paused engine, another channel, a [TEST] title or a missing AI disclosure are refused; running engine is allowed', other.json.error === 'package_not_of_this_task' && paused.json.error === 'engine_not_producing' && running.status === 200 && wrongCh.json.error === 'wrong_channel' && tt.json.error === 'bad_title' && nodisc.json.error === 'missing_ai_disclosure');
  ok('028 the pilot and VA ledgers are never written by production uploads', w.table[P.SRV2_VA_LEDGER_KEY] === VA_LEDGER && w.table[P.SRV2_PILOT_LEDGER_KEY] === PILOT_LEDGER && !w.writes.includes(P.SRV2_VA_LEDGER_KEY) && !w.writes.includes(P.SRV2_PILOT_LEDGER_KEY));
  const badCfg = (o) => P.srv2ParseProductionConfig(JSON.stringify({ enabled: true, format: 'long', dailyCap: 5, channelId: CH, ...o })).error;
  ok('028 config: Long only, daily cap 1–10, SRV Studio channel', badCfg({ format: 'short' }) === 'production_format_invalid' && badCfg({ dailyCap: 0 }) === 'production_daily_cap_invalid' && badCfg({ dailyCap: 50 }) === 'production_daily_cap_invalid' && badCfg({ channelId: 'UC_x' }) === 'production_channel_invalid' && !badCfg({}));
}
{
  const OPS = fs.readFileSync(path.join(repo, 'api/ops.js'), 'utf8');
  const i = OPS.indexOf('async function srvStudioV2ProductionUpload('); const pr = OPS.slice(i, OPS.indexOf('\n}\n', i));
  ok('028 server: production upload requires a VA or CEO session (never unsigned) and is behind the publishing gate', /const who = await _publisherFromRequest\(req\);\n\s*if \(!who \|\| \(who\.role !== 'operator' && who\.role !== 'ceo'\)\) return res\.status\(401\)/.test(pr) && /'srv_studio_v2_production_upload', \/\/ SRV-STUDIO-V2-028/.test(OPS) && /action === 'srv_studio_v2_production_upload'\)\s+return await srvStudioV2ProductionUpload/.test(OPS));
}

// ── One-time title correction ──
const TITLE = 'The part you left behind - Emotional Deep House | Night Drive SRV Studio';
function rworld(job, o = {}) {
  const w = world({ [P.SRV2_RETITLE_KEY]: job === undefined ? JSON.stringify({ videoId: 'vX_L0Z9kN-k', title: TITLE, expires: iso(NOW + 86400000) }) : job }, o);
  const calls = { get: 0, put: [] };
  const video = { snippet: { channelId: o.vchannel || CH, title: 'The part you left behind | Night Drive Deep House | SRV Studio #Shorts', description: 'desc', tags: ['SRV Studio'], categoryId: '10' }, status: { privacyStatus: o.privacy || 'private' } };
  Object.assign(w.deps, {
    accessToken: async () => 'tok',
    ytGetVideo: async () => { calls.get++; return o.missing ? null : video; },
    ytPutSnippet: async (t, id, snippet) => { calls.put.push({ id, snippet }); return { snippet: { ...snippet } }; },
  });
  return { ...w, calls };
}
{
  const w = rworld();
  const r = await P.srv2RunRetitleJob(w.deps);
  const put = w.calls.put[0];
  ok('Retitle: the exact CEO title is applied to vX_L0Z9kN-k (metadata only)', r.status === 200 && r.json.title === TITLE && put.id === 'vX_L0Z9kN-k' && put.snippet.title === TITLE);
  ok('Retitle: description, tags and category are sent back unchanged; privacy is never sent', put.snippet.description === 'desc' && JSON.stringify(put.snippet.tags) === '["SRV Studio"]' && put.snippet.categoryId === '10' && !('status' in put) && !('privacyStatus' in put.snippet));
  ok('Retitle: nothing uploaded, no allowance or pilot slot consumed, ledgers untouched', w.uploads.length === 0 && w.table[P.SRV2_PILOT_LEDGER_KEY] === PILOT_LEDGER && !(P.SRV2_VA_LEDGER_KEY in w.table));
  const job = JSON.parse(w.table[P.SRV2_RETITLE_KEY]);
  ok('Retitle: the job records done, the previous and the new title', job.status === 'done' && job.previousTitle === 'The part you left behind | Night Drive Deep House | SRV Studio #Shorts' && job.newTitle === TITLE);
  const again = await P.srv2RunRetitleJob(w.deps);
  ok('Retitle: a job runs at most once', again.json.error === 'retitle_job_already_done' && w.calls.put.length === 1);
}
{
  const none = await P.srv2RunRetitleJob(rworld(null).deps);
  const notLedger = await P.srv2RunRetitleJob(rworld(JSON.stringify({ videoId: 'AAAAAAAAAAA', title: TITLE, expires: iso(NOW + 86400000) })).deps);
  const testTitle = await P.srv2RunRetitleJob(rworld(JSON.stringify({ videoId: 'vX_L0Z9kN-k', title: '[TEST] x', expires: iso(NOW + 86400000) })).deps);
  const expired = await P.srv2RunRetitleJob(rworld(JSON.stringify({ videoId: 'vX_L0Z9kN-k', title: TITLE, expires: iso(NOW - 1000) })).deps);
  ok('Retitle: refused without an admin job, for a video not in an upload ledger, a [TEST] title or an expired job', none.json.error === 'no_retitle_job' && notLedger.json.error === 'video_not_in_upload_ledger' && testTitle.json.error === 'retitle_bad_title' && expired.json.error === 'retitle_job_expired_or_invalid');
  const pub = rworld(undefined, { privacy: 'public' }); const rp = await P.srv2RunRetitleJob(pub.deps);
  const oth = rworld(undefined, { vchannel: 'UC_other' }); const ro = await P.srv2RunRetitleJob(oth.deps);
  ok('Retitle: refuses (and records failed) when the video is not private or not on SRV Studio — no write to YouTube', rp.json.error === 'video_not_private' && ro.json.error === 'video_on_other_channel' && pub.calls.put.length === 0 && oth.calls.put.length === 0 && JSON.parse(pub.table[P.SRV2_RETITLE_KEY]).status === 'failed');
}

// ── Server wiring (api/ops.js) ──
{
  const OPS = fs.readFileSync(path.join(repo, 'api/ops.js'), 'utf8');
  const fnSrc = (name) => { const i = OPS.indexOf('async function ' + name + '('); return OPS.slice(i, OPS.indexOf('\n}\n', i)); };
  const va = fnSrc('srvStudioV2VaUpload');
  ok('Server: VA upload requires a VA (operator) or CEO session — never an unsigned call, even in log-only mode', /const who = await _publisherFromRequest\(req\);\n\s*if \(!who \|\| \(who\.role !== 'operator' && who\.role !== 'ceo'\)\) return res\.status\(401\)/.test(va));
  ok('Server: VA upload is also behind the publishing gate (CORS + logging) and uses exact SRV Studio routing', /'srv_studio_v2_va_upload', \/\/ SRV-STUDIO-V2-023/.test(OPS) && /_getYoutubeConnectionByTitle\('SRV Studio', \{ exact: true \}\)/.test(va));
  const rt = fnSrc('srvStudioV2RetitleJob');
  ok('Server: retitle uses videos.update part=snippet only (no upload endpoint, no status part)', /videos\?part=snippet'/.test(rt) && !/upload\/youtube|part=status'|privacyStatus:/.test(rt));
  ok('Server: both actions dispatched; CEO-only actions untouched', /action === 'srv_studio_v2_va_upload'\)\s+return await srvStudioV2VaUpload/.test(OPS) && /action === 'srv_studio_v2_retitle_job'\)\s+return await srvStudioV2RetitleJob/.test(OPS) && /if \(!\(await requireCeoSession\(req\)\)\) return res\.status\(401\)\.json\(\{ ok: false, pilot: true, error: 'ceo_session_required' \}\)/.test(OPS));
}

// ── 029: promotional Shorts through normal production (Long + Short share the song title) ──
{
  const LS = JSON.stringify({ enabled: true, formats: ['long', 'short'], dailyCap: 5, channelId: CH });
  const LONG_ONLY = JSON.stringify({ enabled: true, format: 'long', dailyCap: 5, channelId: CH });
  const U = (n) => 'srve_1792300000000_' + n;
  const TITLE = 'Headlights In The Rain';
  const tasks = {
    [U(401)]: { id: 401, engine: 'SRV English', isLong: true, contentType: 'Long', contentFormat: 'long', status: 'done' },
    [U(402)]: { id: 402, engine: 'SRV English', isLong: false, contentType: 'Short', contentFormat: 'short', srvPromo: true, status: 'assigned' },
    [U(403)]: { id: 403, engine: 'SRV English', isLong: false, contentType: 'Short', contentFormat: 'short', srvPromo: true, status: 'assigned' },
    [U(404)]: { id: 404, engine: 'SRV English', isLong: false, contentType: 'Short Video', status: 'assigned' },
    [U(405)]: { id: 405, engine: 'SRV English', isLong: true, contentType: 'Long', contentFormat: 'long', status: 'assigned' },
  };
  const vid = (n) => `${SB}/storage/v1/object/public/srv-assets/pkg_${n}/v.mp4`;
  const basePk = {
    pkg_401: { id: 'pkg_401', engine: 'SRV English', srvTaskUid: U(401), title: TITLE, _srvYtLongId: 'ytLong40100', _srvLongVideoUrl: vid(401), _srvAudioUrl: `${SB}/storage/v1/object/public/srv-assets/pkg_401/a.mp3` },
    pkg_farsi: { id: 'pkg_farsi', engine: 'SRV Farsi', srvTaskUid: 'x', title: TITLE, _srvLongVideoUrl: vid(999) },
    pkg_405: { id: 'pkg_405', engine: 'SRV English', srvTaskUid: U(405), title: TITLE, _srvLongVideoUrl: vid(405) },
  };
  const shortPkg = (n, o = {}) => ({ id: 'pkg_' + n, engine: 'SRV English', srvTaskUid: U(n), title: TITLE, _srvShortVideoUrl: vid(n), srvShortOf: { longPkgId: 'pkg_401', startSec: 60, durationSec: 30 }, srvRender: { width: 1080, height: 1920, durationSec: 30 }, ...o });
  const pw = (cfg, pk) => { const w = world({ [P.SRV2_PROD_KEY]: cfg }); Object.assign(w.deps, { engineState: async () => 'test', taskByUid: async (u) => tasks[u] || null, getPackage: async (id) => (pk[id] ? JSON.parse(JSON.stringify(pk[id])) : null) }); return w; };
  const rq = (n, kind) => req(U(n), kind, { pkgId: 'pkg_' + n, videoUrl: vid(n), title: TITLE + ' - Emotional Deep House | Night Drive SRV Studio' });
  const PL = (o) => ({ ...basePk, ...o });
  // today's production setting (Long only): a Short is refused before anything happens
  const w0 = pw(LONG_ONLY, PL({ pkg_402: shortPkg(402) }));
  const r0 = await P.srv2RunProductionUpload(w0.deps, rq(402, 'short'), { supabaseUrl: SB });
  ok('029 Long-only setting (as deployed today): a Short is refused, nothing uploaded', r0.json.error === 'production_long_only' && w0.uploads.length === 0);
  ok('029 config: {"formats":["long","short"]} parses; Short-only, unknown or duplicate formats are refused; the 028 form still means Long only',
    JSON.stringify(P.srv2ParseProductionConfig(LS).config.formats) === '["long","short"]' && JSON.stringify(P.srv2ParseProductionConfig(LONG_ONLY).config.formats) === '["long"]'
    && ['["short"]', '["long","clip"]', '["long","long"]', '[]'].every((f) => P.srv2ParseProductionConfig(`{"enabled":true,"formats":${f},"dailyCap":5,"channelId":"${CH}"}`).error === 'production_format_invalid'));
  // Shorts authorized: a valid promotional Short uploads PRIVATE with the Long's exact title
  const w = pw(LS, PL({ pkg_402: shortPkg(402), pkg_403: shortPkg(403) }));
  const a = await P.srv2RunProductionUpload(w.deps, rq(402, 'short'), { supabaseUrl: SB });
  const ent = JSON.parse(w.table[P.SRV2_PROD_LEDGER_KEY]).entries;
  ok('029 a promotional Short uploads through normal production: PRIVATE, unscheduled, AI disclosure, the Long\'s exact song title', a.status === 200 && w.uploads.length === 1 && w.uploads[0].privacyStatus === 'private' && w.uploads[0].publishAt === null && w.uploads[0].containsSyntheticMedia === true && w.uploads[0].title.startsWith(TITLE + ' - '));
  ok('029 the ledger records the Short by its own task uid + package id (kind short)', ent.length === 1 && ent[0].taskUid === U(402) && ent[0].pkgId === 'pkg_402' && ent[0].kind === 'short' && ent[0].status === 'uploaded');
  const b = await P.srv2RunProductionUpload(w.deps, rq(403, 'short'), { supabaseUrl: SB });
  ok('029 a second Short of the same Long, same title, also uploads — titles are never an identity key', b.status === 200 && w.uploads.length === 2 && w.uploads[1].title === w.uploads[0].title);
  const dup = await P.srv2RunProductionUpload(w.deps, rq(402, 'short'), { supabaseUrl: SB });
  ok('029 duplicate-upload protection: the same Short task never uploads twice', dup.json.error === 'task_already_uploaded_or_in_progress' && w.uploads.length === 2);
  const asLong = await P.srv2RunProductionUpload(w.deps, rq(403, 'long'), { supabaseUrl: SB });
  const longAsShort = await P.srv2RunProductionUpload(pw(LS, PL({})).deps, rq(405, 'short'), { supabaseUrl: SB });
  ok('029 Long and Short can never consume each other\'s identity: a Short task cannot upload as Long, a Long task cannot upload as Short', asLong.json.error === 'production_long_only' && longAsShort.json.error === 'short_task_not_promotional');
  const lw = pw(LS, PL({ pkg_402: shortPkg(402) }));
  await P.srv2RunProductionUpload(lw.deps, rq(402, 'short'), { supabaseUrl: SB });
  const lng = await P.srv2RunProductionUpload(lw.deps, rq(405, 'long'), { supabaseUrl: SB });
  ok('029 a Long with the same title as an uploaded Short still uploads (its own task + package)', lng.status === 200 && lw.uploads.length === 2);
  // refusals — each case uploads nothing
  const cases = [
    ['an ordinary (non-promotional) Short task', 404, null, 'short_task_not_promotional'],
    ['a Short without a source Long', 402, shortPkg(402, { srvShortOf: null }), 'short_without_source_long'],
    ['a Short whose Long belongs to another business', 402, shortPkg(402, { srvShortOf: { longPkgId: 'pkg_farsi', startSec: 0, durationSec: 30 } }), 'short_source_long_not_srv_studio'],
    ['a Short whose "Long" is itself', 402, shortPkg(402, { srvShortOf: { longPkgId: 'pkg_402', startSec: 0, durationSec: 30 } }), 'short_source_long_invalid'],
    ['a Short whose title is not the Long\'s', 402, shortPkg(402, { title: 'Something Else' }), 'short_title_differs_from_long'],
    ['a 14-second section', 402, shortPkg(402, { srvShortOf: { longPkgId: 'pkg_401', startSec: 0, durationSec: 14 }, srvRender: { width: 1080, height: 1920, durationSec: 14 } }), 'short_duration_out_of_range'],
    ['a section longer than 3 minutes', 402, shortPkg(402, { srvShortOf: { longPkgId: 'pkg_401', startSec: 0, durationSec: 181 }, srvRender: { width: 1080, height: 1920, durationSec: 181 } }), 'short_duration_out_of_range'],
    ['a render that came out 20 s', 402, shortPkg(402, { srvRender: { width: 1080, height: 1920, durationSec: 20 } }), 'short_render_duration_out_of_range'],
    ['a horizontal render', 402, shortPkg(402, { srvRender: { width: 1920, height: 1080, durationSec: 30 } }), 'short_not_vertical'],
    ['a video URL that is not the Short\'s recorded render', 402, shortPkg(402, { _srvShortVideoUrl: `${SB}/storage/v1/object/public/srv-assets/pkg_402/other.mp4` }), 'video_not_from_this_package'],
  ];
  for (const [why, n, pk, code] of cases) {
    const cw = pw(LS, PL(pk ? { ['pkg_' + n]: pk } : {}));
    const r = await P.srv2RunProductionUpload(cw.deps, rq(n, 'short'), { supabaseUrl: SB });
    ok('029 refused: ' + why + ' (' + code + ')', r.json.error === code && cw.uploads.length === 0, r.json);
  }
}

console.log(out.join('\n')); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
