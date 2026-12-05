// Weekly production tasks for the two music businesses, created on the server for a signed-in VA or CEO (CEO order 2026-12-05).
// Why on the server: the VA only ever receives its own two businesses' tasks, so it cannot choose a task number that is free
// across the company, and until now the weekly tasks appeared only after an administrator had opened the app. Here the server,
// which sees the whole list, adds ONLY the missing music Long and Short tasks: no Mix, no other business, no other field.
// PURE planning: no network, no database. The rules for the Long are the shared ones in public/cadence.js.
import '../public/cadence.js';

const C = () => globalThis.MMMCadence;
export const MUSIC_ENGINES = Object.freeze(['SRV Farsi', 'SRV English']);
export const SHORT_SOURCE_MAX_AGE_DAYS = 21; // a Short is made from the current Long, never from the back catalogue
const VID = /^[A-Za-z0-9_-]{11}$/;
const PAUSED = ['paused', 'maintenance', 'test'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// The company day is New York's. A noon date carries that calendar day through the shared week/month helpers on any server clock.
export function companyDay(nowMs) {
  const p = {};
  new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(nowMs)).forEach((x) => { p[x.type] = x.value; });
  return new Date(+p.year, +p.month - 1, +p.day, 12);
}

export const youtubeId = (p) => (p && ((p.srvProduction && p.srvProduction.youtubeVideoId) || (p.srvVa && p.srvVa.youtubeVideoId) || p._srvYtLongId || p._srvYtShortId || p.youtubeVideoId || p.youtube_video_id)) || null;
const isTestTask = (t) => !!t && (t.isTest === true || /\[manual-test\]/.test(String(t.assignmentReason || '')) || /\[TEST\]/.test(String(t.name || '')));
const taskOfPackage = (p, tasks) => tasks.find((t) => t && t.engine === p.engine && p.srvTaskUid && t.srvUid === p.srvTaskUid)
  || (p.srvTaskUid ? null : tasks.find((t) => t && t.engine === p.engine && p.taskId != null && String(t.id) === String(p.taskId))) || null;

// A finished production Long that is on YouTube. SRV Studio marks its packages "isTest" even for real releases, so for that
// business the record of the upload and the task decide; Silk Road Voices keeps its own package flag.
export function isProductionLong(engine, p, tasks) {
  if (!p || p.engine !== engine || (p.srvShortOf && p.srvShortOf.longPkgId) || p.farsiMix || p.srvMix) return false;
  if (/short|mix/i.test(String(p.contentFormat || ''))) return false;
  if (String(p.srvTaskUid || '').startsWith('set-aside:')) return false;
  if (!VID.test(String(youtubeId(p) || ''))) return false;
  if (p.srvPublish && p.srvPublish.test === true) return false;
  if (/^\s*\[TEST\]/i.test(String((p.srvPublish && p.srvPublish.title) || p.title || ''))) return false;
  if (isTestTask(taskOfPackage(p, tasks))) return false;
  if (engine === 'SRV Farsi') return !p.isTest && !p._inTestMode && !/^(male|duet)$/i.test(String(p.artist || ''));
  return !p._inTestMode && !!p._srvLongVideoUrl;
}

export function newestLong(engine, packages, tasks, nowMs) {
  const longs = packages.filter((p) => isProductionLong(engine, p, tasks)).sort((a, b) => String(a.generatedAt || '').localeCompare(String(b.generatedAt || '')));
  const p = longs[longs.length - 1];
  if (!p) return null;
  const at = Date.parse(p.generatedAt || '');
  return Number.isFinite(at) && nowMs - at <= SHORT_SOURCE_MAX_AGE_DAYS * 86400000 ? p : null;
}

function shortAlready(engine, long, packages, tasks) {
  const id = String(long.id);
  if (packages.some((p) => p && p.engine === engine && p.srvShortOf && String(p.srvShortOf.longPkgId) === id && (youtubeId(p) || (p.srvPublish && p.srvPublish.videoId)))) return 'long_already_has_a_short';
  const longTask = taskOfPackage(long, tasks);
  if (tasks.some((t) => t && t.engine === engine && (String(t.cadenceShortSource || '') === id || (longTask && t.srvPromo === true && String(t.srvShortRequestedFrom) === String(longTask.id))))) return 'short_task_exists';
  return null;
}

function newTask(engine, format, period, id, day, nowMs, source) {
  const farsi = engine === 'SRV Farsi';
  const label = format === 'long' ? 'Long' : 'Short';
  const t = {
    id, engine, name: (farsi ? 'SRV Farsi — ' : 'SRV English — Female — Emotional · ') + label + ' (auto)', mood: farsi ? '' : 'Female — Emotional', platform: 'YouTube',
    channel: '', contentType: label, contentFormat: format, cadenceFormat: format, cadencePeriod: period, isLong: format === 'long', status: 'assigned', subStage: null,
    day: WEEKDAYS[day.getDay()], isoDate: C().isoDay(day), autoAssigned: true, autoCreated: true, reviewStatus: 'pending',
    assignmentReason: '[cadence] ' + label + ' for ' + period + ' (weekly plan)', createdAt: nowMs,
  };
  if (format === 'short') {
    t.cadenceShortSource = String(source.pkg.id);
    if (!farsi) { t.srvPromo = true; t.srvShortRequestedFrom = source.task ? source.task.id : source.pkg.id; }
  }
  return t;
}

// state: the whole shared state. packages: parsed music packages. Returns what to add; it changes nothing.
export function planMusicTasks({ state, packages, studioShortsOn, nowMs }) {
  const all = Array.isArray(state && state.tasks) ? state.tasks : [];
  const slots = (state && state.cadenceAutoCreatedSlots) || {};
  const day = companyDay(nowMs);
  const week = C().weekKey(day);
  let next = all.reduce((m, t) => Math.max(m, Number(t && t.id) || 0), 0);
  const out = { create: [], slots: {}, skipped: {} };
  for (const engine of MUSIC_ENGINES) {
    const st = (state.engineState || {})[engine];
    const paused = PAUSED.includes(st) || !!(state.enginePaused || {})[engine];
    const skipped = (out.skipped[engine] = {});
    // Long: the shared weekly rules (one open task per format, one per week, a used week is not filled again)
    const long = C().plan({ now: day, business: { name: engine, paused, shortsOn: false, mixOn: false }, tasks: all, publishedLongs: [], slots });
    for (const spec of long.create.filter((s) => s.format === 'long')) { out.create.push(newTask(engine, 'long', spec.period, ++next, day, nowMs)); out.slots[spec.slotKey] = nowMs; }
    if (long.skipped.long) skipped.long = long.skipped.long;
    // Short: one for the current Long
    const why = (() => {
      if (paused) return 'business_paused';
      if (engine === 'SRV English' && !studioShortsOn) return 'shorts_not_switched_on';
      if (all.some((t) => t && t.engine === engine && C().formatOf(t) === 'short' && C().isOpen(t) && !isTestTask(t))) return 'one_already_open';
      const pkg = newestLong(engine, packages, all, nowMs);
      if (!pkg) return 'no_recent_published_long';
      const has = shortAlready(engine, pkg, packages, all);
      if (has) return has;
      const key = engine + '|short|src:' + pkg.id;
      if (slots[key]) return 'slot_already_used';
      out.create.push(newTask(engine, 'short', week, ++next, day, nowMs, { pkg, task: taskOfPackage(pkg, all) }));
      out.slots[key] = nowMs; out.slots[engine + '|short|' + week] = nowMs;
      return null;
    })();
    if (why) skipped.short = why;
  }
  return out;
}

// The smallest possible change to the shared state: the two keys that grow, plus any stale stage entry under a newly used number.
export function stateChange(state, plan) {
  const base = { tasks: Array.isArray(state.tasks) ? state.tasks : [], cadenceAutoCreatedSlots: state.cadenceAutoCreatedSlots || {} };
  const next = { tasks: base.tasks.concat(plan.create), cadenceAutoCreatedSlots: { ...base.cadenceAutoCreatedSlots, ...plan.slots } };
  for (const map of ['srvLifecycleStages', 'srvFarsiLifecycleStages']) {
    const m = state[map];
    if (!m || !plan.create.some((t) => String(t.id) in m)) continue;
    const copy = { ...m }; for (const t of plan.create) delete copy[String(t.id)];
    base[map] = m; next[map] = copy;
  }
  return { base, next };
}
