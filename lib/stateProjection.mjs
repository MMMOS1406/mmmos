// STAGE 4 — VA role hardening: server-side projection of the shared company state for the operator (VA) role. PURE: no I/O, no secrets.
// The shared state row (app_settings.mmm_finance_v118) holds Finance, Plaid, Investment, goals, debts, income, expenses, other engines' tasks and
// CEO-only decision data next to the SRV production state. The VA needs ONLY the SRV production part. This module is applied by the data proxy
// (api/ops.js db_proxy) on the READ response and on the WRITE body for role 'operator'; the browser never receives, and can never write, the rest.
// Allow-list by design: any top-level key that is not named here is invisible to (and unwritable by) the VA, including keys added in the future.
export const OPERATOR_ENGINES = Object.freeze(['SRV Farsi', 'SRV English']);
export const OPERATOR_STATE_KEYS = Object.freeze([
  'tasks',                                                                                   // filtered to the two SRV engines (see below)
  'engineState', 'enginePaused',                                                             // per-engine run/test/paused state (filtered to the two SRV engines)
  'srvLifecycleStages', 'srvFarsiLifecycleStages',                                           // lifecycle stage per task id
  'srvFarsiRotationIdx', 'srvFarsiArtistIdx', 'srvFarsiMoodIdx', 'srvFarsiAvatarIdx', 'srvFarsiTaskSeq', 'srvFarsiShortDayIdx',
  'srvEnglishRotationIdx', 'srvEnglishTaskSeq', 'srvEnglishLastScheduledMs', 'srvEnglishAvatarIdx',
  'cadenceAutoCreatedSlots', '_publishSlots', 'lastLookUsed',                                // cadence / publish-queue / avatar rotation memory the VA screens use
]);
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const engineOf = (e) => (e && typeof e.engine === 'string' ? e.engine : '');
const byEngine = (obj) => { if (!isObj(obj)) return {}; const o = {}; for (const k of Object.keys(obj)) if (OPERATOR_ENGINES.includes(k)) o[k] = obj[k]; return o; };
/** Project a state object for a role. Roles other than 'operator' get the object back unchanged (CEO sees all; Family keeps its read-only overview). */
export function projectState(role, state) {
  if (role !== 'operator') return state;
  if (!isObj(state)) return {};
  const out = {};
  for (const k of OPERATOR_STATE_KEYS) {
    if (!(k in state)) continue;
    const v = state[k];
    if (k === 'tasks') out.tasks = Array.isArray(v) ? v.filter((t) => t && typeof t === 'object' && OPERATOR_ENGINES.includes(engineOf(t))) : [];
    else if (k === 'engineState' || k === 'enginePaused') out[k] = byEngine(v);
    else out[k] = v;
  }
  return out;
}
/** True when an app_settings value (JSON string or object) has the shape of the shared company state. */
function looksLikeState(val) {
  let v = val; if (typeof v === 'string') { if (v.length < 2 || v[0] !== '{') return false; try { v = JSON.parse(v); } catch { return false; } }
  return isObj(v) && Array.isArray(v.tasks) && ('debts' in v || 'income' in v || 'plaidItems' in v || 'availableCash' in v || 'portfolio' in v);
}
/** Response filter: the value column of app_settings rows is a JSON string (or an object). Rows other than the shared state / packages backup are untouched. */
export function filterSettingsRows(role, rows, { stateKey, packagesBackupKey, requestedKey }) {
  if (role !== 'operator') return rows;
  if (!Array.isArray(rows) && !isObj(rows)) return rows;
  const one = (r) => {
    if (!r || typeof r !== 'object') return r;
    // the page asks for select=value only, so a row may carry NO key column: the key is then the one named in the request filter, and an unlabeled row that LOOKS like the shared state is projected too
    const k = r.key !== undefined ? r.key : (requestedKey || (looksLikeState(r.value) ? stateKey : undefined));
    if (k === stateKey) { const wasStr = typeof r.value === 'string'; let v; try { v = wasStr ? JSON.parse(r.value) : r.value; } catch { return { ...r, value: wasStr ? '{}' : {} }; } const p = projectState(role, v); return { ...r, value: wasStr ? JSON.stringify(p) : p }; }
    if (k === packagesBackupKey) { const wasStr = typeof r.value === 'string'; let v; try { v = wasStr ? JSON.parse(r.value) : r.value; } catch { return { ...r, value: wasStr ? '[]' : [] }; } const p = Array.isArray(v) ? v.filter((x) => x && typeof x === 'object' && (!engineOf(x) || OPERATOR_ENGINES.includes(engineOf(x)))) : v; return { ...r, value: wasStr ? JSON.stringify(p) : p }; }
    return r;
  };
  return Array.isArray(rows) ? rows.map(one) : one(rows);   // a single-object response (PostgREST object mode) is projected too
}
/** Write-body sanitiser for rpc/mmm_state_save as the operator: p_base and p_new are projected, so a VA can neither change nor even name the hidden parts. */
export function sanitizeStateSave(role, body) {
  if (role !== 'operator') return body;
  const b = isObj(body) ? body : {};
  return { ...b, p_base: b.p_base == null ? b.p_base : projectState(role, b.p_base), p_new: b.p_new == null ? b.p_new : projectState(role, b.p_new) };
}
const ENG_LIST = OPERATOR_ENGINES.map((e) => '"' + e + '"').join(',');
/** PostgREST filter appended to operator reads of the packages table when the SRV task list is unavailable (fail closed): tagged SRV packages only. */
export const OPERATOR_PACKAGES_FILTER = 'or=(engine.in.(' + ENG_LIST + '))';
/** The two SRV YouTube channels (public channel ids). Videos and analytics of any other channel are not returned to the VA. */
export const OPERATOR_CHANNEL_IDS = Object.freeze(['UC0nzWQX6AaUqlF5FozNpWPg', 'UCCUa5BLzGh2eRBoqqWBCK_g']);
const safeId = (x) => /^[A-Za-z0-9_-]{1,40}$/.test(String(x));
/** Ids of the SRV tasks in a state object (used to decide which UNTAGGED package drafts belong to SRV production). */
export function operatorTaskIds(state) {
  if (!isObj(state) || !Array.isArray(state.tasks)) return [];
  return state.tasks.filter((t) => t && typeof t === 'object' && OPERATOR_ENGINES.includes(engineOf(t))).map((t) => String(t.id)).filter(safeId).slice(0, 500);
}
/** PostgREST filter (query-string suffix, ANDed with whatever the client asked for) appended to every operator read of a business table.
 *  packages: tagged SRV packages, plus untagged drafts ONLY when they belong to an SRV task (an untagged draft of another business is never returned). */
export function operatorReadFilter(table, { taskIds } = {}) {
  switch (table) {
    case 'packages': {
      const ids = (taskIds || []).map(String).filter(safeId);
      const linked = ids.length ? ',and(engine.is.null,task_id.in.(' + ids.join(',') + ')),and(engine.eq.,task_id.in.(' + ids.join(',') + '))' : '';
      return 'or=(engine.in.(' + ENG_LIST + ')' + linked + ')';
    }
    case 'youtube_channels': return 'mmm_engine=in.(' + ENG_LIST + ')';
    case 'youtube_videos': case 'youtube_videos_analytics': return 'channel_id=in.(' + OPERATOR_CHANNEL_IDS.join(',') + ')';
    case 'channel_strategy': case 'optimization_rules': return 'engine=in.(' + ENG_LIST + ')';
    default: return '';
  }
}
