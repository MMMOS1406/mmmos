// AUTH01 (not released): the music agent's own identity, VA-MUSIC. A remembered browser (lib/vaBrowser.mjs) signs in as this identity, never as the shared VA role.
// Silk Road Voices and SRV Studio only. PURE: no I/O, no secrets. DENY BY DEFAULT: an action that is not named here is refused, whatever the VA role may do elsewhere.
// It narrows the VA role and never adds to it: every other check still runs after this one. A VA signed in with the PIN and the CEO are not affected.
import { keysFromQuery, STATE_KEY } from './dataProxy.mjs';
export const ID = 'VA-MUSIC', TITLE = 'Music agent';
export const ENGINES = Object.freeze(['SRV Farsi', 'SRV English']);
const CHANNEL_TITLES = Object.freeze(['Silk Road Voices', 'SRV Studio']), CHANNEL_IDS = Object.freeze(['UCCUa5BLzGh2eRBoqqWBCK_g', 'UC0nzWQX6AaUqlF5FozNpWPg']);
const OWN_NAMES = new Set([...ENGINES, ...CHANNEL_TITLES, ...CHANNEL_IDS, 'srv_farsi', 'srv_english', 'silk_road_voices', 'srv_studio']);
export const isOwn = (x) => typeof x === 'string' && OWN_NAMES.has(x);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k), words = (s) => s.trim().split(/\s+/);

const PLAIN = new Set(words(`
  va_browser_session va_browser_request operator_check_session operator_login ceo_check_session family_check_session
  db_proxy creative_brief_active creative_brief_report growth_report srv_avatar_library_get srv_avatar_update srv_avatar_upload srv_english_pexels_bg
  srv_english_render_status srv_farsi_mix srv_farsi_playlists srv_music_cadence srv_studio_v2_mix srv_studio_v2_playlist_sync srv_studio_v2_production_upload srv_studio_v2_va_upload`));
// The business is named in the request: every place the action reads it from must name one of the two music businesses, and at least one must.
const NAMED = { youtube_upload_video: ['engine', 'channelHandle'], set_yt_thumbnail: ['engine'], youtube_video_status: ['channel_title', 'channel_handle'], save_memory_item: ['engine_id'], '/api/youtube/detect': ['engine'] };
// Paid AI (Claude). No budget for the music agent has been approved, so every one of these is refused to it. Opening them needs an approved cap that the server enforces.
export const PAID_AI = Object.freeze(['generate_package', 'srv_build_package', 'srv_english_regen_caption', '/api/generate']);
export const SAY = Object.freeze({ paid_ai_not_approved: 'Writing with paid AI is not approved for the music agent. Ask the CEO, or sign in as VA in another browser.' });
// These also name a stored package, or a file in a package's storage folder: it must be the agent's own.
const PACKAGE = { '/api/youtube/detect': { id: 'packageId' }, srv_studio_v2_playlist_sync: { id: 'pkgId' }, srv_studio_v2_production_upload: { id: 'pkgId', url: 'videoUrl' }, srv_studio_v2_va_upload: { id: 'pkgId', url: 'videoUrl' },
  youtube_upload_video: { url: 'videoUrl' }, set_yt_thumbnail: { url: 'thumbUrl' }, srv_farsi_mix: { url: 'sourceUrl', folder: 'srv-farsi-sources' } };
const CHANNEL_OF = { 'SRV Farsi': 'Silk Road Voices', 'SRV English': 'SRV Studio' };
// Lists that hold every business: rows of any other business are removed from the answer.
const FILTERED = new Set(['optimization_state', 'strategy_state', 'get_generation_memory', 'youtube_check_scope', '/api/youtube/status', '/api/tiktok/sync']);
const GET_ONLY = new Set(['/api/youtube/status', '/api/tiktok/sync']), POST_ONLY = new Set(['/api/youtube/detect']);
export const ALLOWED = Object.freeze([...PLAIN, ...Object.keys(NAMED), ...FILTERED]);

/** May the music agent do this? `name` = the /api/ops action, or the address of a standalone API file. */
export function decide(name, { method = 'POST', body = {}, query = {}, url = '' } = {}) {
  const no = (reason) => ({ allow: false, reason });
  if (name === 'ceo_login' || name === 'family_login') return no('agent_browser');   // the agent's browser can never hold the CEO's or Family's sign-in
  if (PAID_AI.includes(name)) return no('paid_ai_not_approved');
  if (PLAIN.has(name)) return withPackages(name, body);
  if ((GET_ONLY.has(name) && method !== 'GET') || (POST_ONLY.has(name) && method !== 'POST')) return no('action_not_allowed');
  if (name === '/api/youtube/detect' && String(url).includes('packages')) return no('action_not_allowed');   // the same file also links every business's packages
  if (FILTERED.has(name)) return { allow: true, filter: true };
  if (!has(NAMED, name)) return no('action_not_allowed');
  const named = []; for (const f of NAMED[name]) for (const src of [body, query]) if (src && src[f] !== undefined && src[f] !== null && src[f] !== '') named.push(src[f]);
  if (!named.length || !named.every(isOwn)) return no('business_not_allowed');
  // One upload, one business: the engine is named, and a channel named beside it is that engine's own. (A Silk Road Voices upload is always private; naming only the channel would have skipped that rule.)
  if (name === 'youtube_upload_video' && !(body && ENGINES.includes(body.engine) && (!body.channelHandle || body.channelHandle === CHANNEL_OF[body.engine]))) return no('business_not_allowed');
  if (name === '/api/youtube/detect' && body && body.fullPackageJson && !innerOk(body.fullPackageJson, { id: body.packageId, engine: body.engine })) return no('business_not_allowed');
  return withPackages(name, body);
}
const SAFE_ID = /^[A-Za-z0-9_.-]{1,80}$/;
/** Adds the packages a request names. `packageIds` must not be another business's; `mustExist` (files) must be stored packages of its own. */
function withPackages(name, body) {
  const w = PACKAGE[name], b = body || {}, out = { allow: true }, bad = { allow: false, reason: 'business_not_allowed' }; if (!w) return out;
  const id = w.id && b[w.id], url = b[w.url];
  if (id !== undefined && id !== null && id !== '') { if (typeof id !== 'string' || !SAFE_ID.test(id)) return bad; out.packageIds = [id]; }
  if (w.url && url !== undefined && url !== null && url !== '') {
    let u; try { u = new URL(url); } catch (_) { return bad; }   // read as the server will fetch it: "own/../other" is "other"
    const m = typeof url === 'string' && !u.search && !u.hash && /^\/storage\/v1\/object\/public\/srv-assets\/([^/]+)\/.+$/.exec(u.pathname); if (!m || !SAFE_ID.test(m[1])) return bad;
    if (m[1] !== w.folder) { out.packageIds = [...(out.packageIds || []), m[1]]; out.mustExist = [m[1]]; }
  }
  return out;
}

const MARK = ['engine', 'engine_id', 'engineId', 'mmm_engine', 'business', 'channel_id', 'channelId', 'linked_channel'];
const foreign = (o) => !!o && typeof o === 'object' && MARK.some((k) => o[k] !== undefined && o[k] !== null && o[k] !== '' && !isOwn(o[k]));
/** Removes every listed row that names another business, at any depth. */
export function keepOwn(x) { if (Array.isArray(x)) return x.filter((v) => !foreign(v)).map(keepOwn); if (x && typeof x === 'object') { const o = {}; for (const k of Object.keys(x)) if (!foreign(x[k])) o[k] = keepOwn(x[k]); return o; } return x; }

/** Extra limits on the data proxy. Reads of the business tables are already cut down to the two music businesses there; this adds the switches of other businesses and package writes. */
export function decideData({ method, path, body }) {
  const no = (reason) => ({ allow: false, reason }), p = String(path), table = p.split('?')[0];
  if (table === 'app_settings') { let keys = null; try { keys = keysFromQuery(new URLSearchParams(p.slice(p.indexOf('?') + 1))); } catch (_) { /* refused below */ } return keys && keys.length && keys.every((k) => k === STATE_KEY || k === 'mmm_packages_backup' || /^srv_(studio|farsi)_/.test(k)) ? { allow: true } : no('business_not_allowed'); }
  if (table !== 'packages' || method !== 'POST') return { allow: true };
  const rows = Array.isArray(body) ? body : [body];
  if (!rows.every((r) => r && SAFE_ID.test(String(r.package_id)) && Object.keys(r).every((k) => COLUMNS.has(k)) && (none(r.engine) || ENGINES.includes(r.engine)) && (none(r.linked_channel) || CHANNEL_IDS.includes(r.linked_channel)))) return no('business_not_allowed');
  return { allow: true, packageIds: rows.map((r) => String(r.package_id)), rows };
}
// The columns the page writes (savePackageToSupabase). Nothing else can be set.
const COLUMNS = new Set(words(`package_id task_id engine mood platform content_type title lyrics suno_prompt thumbnail_prompt caption_youtube caption_tiktok caption_instagram hashtags workflow_notes performance_status
  youtube_video_id published_at linked_channel full_package generated_at`));
const none = (v) => v === undefined || v === null || v === '', num = (v) => (none(v) ? null : String(v)), plain = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const taskNo = (t) => (plain(t) && !none(t.id) && ['string', 'number'].includes(typeof t.id) && /^[A-Za-z0-9_-]{1,40}$/.test(String(t.id)) ? String(t.id) : null), engineOf = (t) => (typeof t.engine === 'string' ? t.engine : '');

/** Who owns each task number: number → the set of businesses that have a task with it. A number can be used by two businesses. */
function owners(state) { if (!plain(state) || !Array.isArray(state.tasks)) return null; const m = new Map(); for (const t of state.tasks) { const n = taskNo(t); if (n === null) continue; if (!m.has(n)) m.set(n, new Set()); m.get(n).add(engineOf(t)); } return m; }
const others = (set) => !!set && [...set].some((e) => !ENGINES.includes(e));
/** Task numbers that only the two music businesses use: an untagged draft is the agent's only through one of these. */
export function clearTaskIds(state) { const m = owners(state); return m ? [...m].filter(([, set]) => !others(set)).map(([n]) => n) : null; }

/** The package stored inside the row (full_package) is what the page loads, so it must say the same as the row: same number, same task, same business. */
function innerOk(full, { id, task, engine }) {
  if (none(full)) return true; let o = full; if (typeof o === 'string') { try { o = JSON.parse(o); } catch (_) { return false; } } if (!plain(o)) return false;
  if (!none(o.id) && String(o.id) !== String(id)) return false; if (task !== undefined && !none(o.taskId) && num(o.taskId) !== task) return false;
  if (foreign(o) || (!none(o.engineName) && !isOwn(o.engineName))) return false; return !(engine && ENGINES.includes(o.engine) && o.engine !== engine);
}
/** May the agent touch the stored package `was`, and (when `next` is given) replace it with that row? `own` = owners(state). The stored task decides; a business name typed on the row never does. */
export function packageOk(was, next, own) {
  let task = null, engine = '';
  if (was) {
    task = num(was.task_id); engine = was.engine || ''; const set = task === null ? null : own.get(task);
    if (engine ? !ENGINES.includes(engine) || (set && !set.has(engine)) : !set || others(set)) return false;   // another business's, or a stored tag that its own task contradicts, or an untagged draft that is not clearly music
    if (!innerOk(was.full_package, { id: was.package_id, engine })) return false;
  }
  if (!next) return true;
  const to = next.task_id === undefined ? task : num(next.task_id), tag = none(next.engine) ? (next.engine === undefined ? engine : '') : next.engine, set = to === null ? null : own.get(to);
  if (set) { if (tag ? !set.has(tag) : others(set)) return false; }
  else if (!(was && engine && tag === engine && to === task)) return false;   // no task, or a task that is gone: only an older package of its own, kept exactly where it was
  return innerOk(next.full_package, { id: next.package_id, task: to, engine: tag });
}
const readState = async (get) => { const r = await get(`app_settings?key=eq.${STATE_KEY}&select=value`); const v = Array.isArray(r) && r[0] && r[0].value; const s = typeof v === 'string' ? JSON.parse(v) : v; return plain(s) ? s : null; };
const readPackages = (get, ids) => get(`packages?package_id=in.(${[...new Set(ids)].join(',')})&select=package_id,engine,task_id,full_package`);
/** Checks the packages of one request against what is stored right now. `get(path)` reads the database. Anything unreadable = refused. */
export async function packagesAllowed(get, { packageIds, mustExist = [], rows }) {
  try {
    const [stored, own] = [await readPackages(get, packageIds), owners(await readState(get))]; if (!Array.isArray(stored) || !own) return false;
    const by = new Map(stored.map((r) => [String(r.package_id), r])); if (!mustExist.every((id) => by.has(id))) return false;
    return packageIds.every((id, i) => packageOk(by.get(id), rows ? rows[i] : null, own));
  } catch (_) { return false; }
}

/** A save of the shared task list. The list is merged task by task only while every task has a number, and the queue memory in it is shared by all businesses, so both are checked here. Returns { body } or { error }. */
export async function stateSave(get, body) {
  const no = (error) => ({ error }), b = plain(body) ? body : {}, base = { ...b.p_base }, next = { ...b.p_new }; if (!plain(b.p_base) || !plain(b.p_new)) return no('bad_state');
  try {
    const cur = await readState(get); if (!cur) return no('not_checked');
    if (next.tasks !== undefined || base.tasks !== undefined) {
      const now = Array.isArray(cur.tasks) ? cur.tasks : []; if (now.some((t) => taskNo(t) === null)) return no('task_list_needs_ceo');
      for (const l of [base.tasks, next.tasks]) if (l !== undefined && (!Array.isArray(l) || l.some((t) => taskNo(t) === null))) return no('task_number_required');
      const own = owners(cur); for (const t of next.tasks || []) { const set = own.get(taskNo(t)); if (set && !set.has(engineOf(t))) return no('task_number_in_use'); }
    }
    for (const o of [base, next]) delete o.lastLookUsed;   // avatar rotation of the other businesses; music does not use it
    for (const k of ['cadenceAutoCreatedSlots', '_publishSlots']) if ((next[k] !== undefined && !plain(next[k])) || (base[k] !== undefined && !plain(base[k]))) return no('bad_state');
    const only = (k, keep) => { for (const o of [base, next]) if (o[k]) o[k] = Object.fromEntries(Object.entries(o[k]).filter(([n]) => keep(n))); };
    only('cadenceAutoCreatedSlots', (n) => ENGINES.some((e) => n.startsWith(e + '|')));
    const A = base._publishSlots || {}, B = next._publishSlots || {}, C = plain(cur._publishSlots) ? cur._publishSlots : {}; const changed = next._publishSlots === undefined ? [] : [...new Set([...Object.keys(A), ...Object.keys(B)])].filter((n) => A[n] !== B[n]);
    const drop = new Set(); if (changed.length) {   // a slot can be taken when free, and changed only when it holds a package of its own
      const ids = changed.flatMap((n) => [B[n], C[n]]).filter((v) => !none(v)); if (!ids.every((v) => typeof v === 'string')) return no('bad_state');
      const safe = ids.filter((v) => SAFE_ID.test(v)), stored = safe.length ? await readPackages(get, safe) : [], own = owners(cur); if (!Array.isArray(stored) || !own) return no('not_checked');
      const by = new Map(stored.map((r) => [String(r.package_id), r])); const mine = (v) => by.has(v) && packageOk(by.get(v), null, own);
      for (const n of changed) if ((!none(C[n]) && !mine(C[n])) || (!none(B[n]) && (!SAFE_ID.test(B[n]) || (by.has(B[n]) && !mine(B[n]))))) drop.add(n);
    }
    only('_publishSlots', (n) => !drop.has(n));
    return { body: { ...b, p_base: base, p_new: next } };
  } catch (_) { return no('not_checked'); }
}
