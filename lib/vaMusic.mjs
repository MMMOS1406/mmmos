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
  db_proxy creative_brief_active creative_brief_report growth_report srv_avatar_library_get srv_avatar_update srv_avatar_upload srv_english_pexels_bg srv_english_regen_caption
  srv_english_render_status srv_farsi_mix srv_farsi_playlists srv_music_cadence srv_studio_v2_mix srv_studio_v2_playlist_sync srv_studio_v2_production_upload srv_studio_v2_va_upload`));
// The business is named in the request: every place the action reads it from must name one of the two music businesses, and at least one must.
const NAMED = { youtube_upload_video: ['engine', 'channelHandle'], set_yt_thumbnail: ['engine'], youtube_video_status: ['channel_title', 'channel_handle'], generate_package: ['engineId'], srv_build_package: ['pkg_engine'], save_memory_item: ['engine_id'],
  '/api/generate': ['engine'], '/api/youtube/detect': ['engine'] };
const PACKAGE = { srv_build_package: 'package_id', '/api/youtube/detect': 'packageId' };   // these also name a stored package: it must not belong to another business
// Lists that hold every business: rows of any other business are removed from the answer.
const FILTERED = new Set(['optimization_state', 'strategy_state', 'get_generation_memory', 'youtube_check_scope', '/api/youtube/status', '/api/tiktok/sync']);
const GET_ONLY = new Set(['/api/youtube/status', '/api/tiktok/sync']), POST_ONLY = new Set(['/api/youtube/detect']);
export const ALLOWED = Object.freeze([...PLAIN, ...Object.keys(NAMED), ...FILTERED]);

/** May the music agent do this? `name` = the /api/ops action, or the address of a standalone API file. */
export function decide(name, { method = 'POST', body = {}, query = {}, url = '' } = {}) {
  const no = (reason) => ({ allow: false, reason });
  if (name === 'ceo_login' || name === 'family_login') return no('agent_browser');   // the agent's browser can never hold the CEO's or Family's sign-in
  if (PLAIN.has(name)) return { allow: true };
  if ((GET_ONLY.has(name) && method !== 'GET') || (POST_ONLY.has(name) && method !== 'POST')) return no('action_not_allowed');
  if (name === '/api/youtube/detect' && String(url).includes('packages')) return no('action_not_allowed');   // the same file also links every business's packages
  if (FILTERED.has(name)) return { allow: true, filter: true };
  if (!has(NAMED, name)) return no('action_not_allowed');
  const named = []; for (const f of NAMED[name]) for (const src of [body, query]) if (src && src[f] !== undefined && src[f] !== null && src[f] !== '') named.push(src[f]);
  if (!named.length || !named.every(isOwn)) return no('business_not_allowed');
  const pkg = PACKAGE[name] && body && body[PACKAGE[name]]; return pkg === undefined || pkg === null ? { allow: true } : typeof pkg === 'string' && SAFE_ID.test(pkg) ? { allow: true, packageIds: [pkg] } : no('business_not_allowed');
}
const SAFE_ID = /^[A-Za-z0-9_.-]{1,80}$/;

const MARK = ['engine', 'engine_id', 'engineId', 'mmm_engine', 'business', 'channel_id', 'channelId', 'linked_channel'];
const foreign = (o) => !!o && typeof o === 'object' && MARK.some((k) => o[k] !== undefined && o[k] !== null && o[k] !== '' && !isOwn(o[k]));
/** Removes every listed row that names another business, at any depth. */
export function keepOwn(x) { if (Array.isArray(x)) return x.filter((v) => !foreign(v)).map(keepOwn); if (x && typeof x === 'object') { const o = {}; for (const k of Object.keys(x)) if (!foreign(x[k])) o[k] = keepOwn(x[k]); return o; } return x; }

/** Extra limits on the data proxy. Reads of the business tables are already cut down to the two music businesses there; this adds the switches of other businesses and package writes. */
export function decideData({ method, path, body }) {
  const no = (reason) => ({ allow: false, reason }), p = String(path), table = p.split('?')[0];
  if (table === 'app_settings') { let keys = null; try { keys = keysFromQuery(new URLSearchParams(p.slice(p.indexOf('?') + 1))); } catch (_) { /* refused below */ } return keys && keys.length && keys.every((k) => k === STATE_KEY || k === 'mmm_packages_backup' || /^srv_(studio|farsi)_/.test(k)) ? { allow: true } : no('business_not_allowed'); }
  if (table !== 'packages' || method !== 'POST') return { allow: true };
  const rows = Array.isArray(body) ? body : [body];   // a draft without a business is accepted only when its task belongs to the two music businesses (checked with the stored tasks)
  if (!rows.every((r) => r && SAFE_ID.test(String(r.package_id)) && (r.engine == null || r.engine === '' || ENGINES.includes(r.engine)))) return no('business_not_allowed');
  return { allow: true, packageIds: rows.map((r) => String(r.package_id)), untagged: rows.filter((r) => !r.engine).map((r) => String(r.task_id ?? '')) };
}
/** `stored` = the rows that already have these numbers. None of them may belong to another business; a stored draft without a business must belong to a music task. */
export const packagesOk = (stored, untagged, taskIds) => Array.isArray(stored) && stored.every((r) => (r.engine ? ENGINES.includes(r.engine) : (taskIds || []).includes(String(r.task_id)))) && (untagged || []).every((t) => (taskIds || []).includes(t));
