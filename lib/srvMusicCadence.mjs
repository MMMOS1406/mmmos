// The production queue of the two music businesses, filled on the server for a signed-in VA or CEO (CEO orders 2026-12-05).
// Why on the server: the VA only ever receives its own two businesses' tasks, so it cannot choose a task number that is free
// across the company. The server, which sees the whole list, adds ONLY the missing music production tasks (Long, Short, Mix)
// and clears the old "pending review" mark from automatically created music tasks. No other business, no other field.
// PURE planning: no network, no database. The sequence rules are the shared ones in public/cadence.js.
import '../public/cadence.js';

const C = () => globalThis.MMMCadence;
export const MUSIC_ENGINES = Object.freeze(['SRV English', 'SRV Farsi']);
export const SHORT_BACKLOG_FROM = '2026-11-30T00:00:00Z'; // finished Longs from here on each get a Short; older releases are history
export const SHORT_SOURCE_MAX_AGE_DAYS = 35;             // never a Short from the back catalogue
const VID = /^[A-Za-z0-9_-]{11}$/;
const PAUSED = ['paused', 'maintenance', 'test'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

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
  const task = taskOfPackage(p, tasks);
  if (isTestTask(task) || C().isCancelled(task)) return false;
  if (engine === 'SRV Farsi') return !p.isTest && !p._inTestMode && !/^(male|duet)$/i.test(String(p.artist || ''));
  return !p._inTestMode && !!p._srvLongVideoUrl;
}

const shortPackages = (engine, packages) => packages.filter((p) => p && p.engine === engine && p.srvShortOf && p.srvShortOf.longPkgId && (youtubeId(p) || (p.srvPublish && p.srvPublish.videoId)));

// Finished Longs that may need a Short, oldest first.
export function publishedLongs(engine, packages, tasks, nowMs) {
  const done = new Set(shortPackages(engine, packages).map((p) => String(p.srvShortOf.longPkgId)));
  return packages.filter((p) => isProductionLong(engine, p, tasks))
    .filter((p) => { const at = Date.parse(p.generatedAt || ''); return Number.isFinite(at) && at >= Date.parse(SHORT_BACKLOG_FROM) && nowMs - at <= SHORT_SOURCE_MAX_AGE_DAYS * 86400000; })
    .sort((a, b) => String(a.generatedAt).localeCompare(String(b.generatedAt)))
    .map((p) => { const t = taskOfPackage(p, tasks); return { pkgId: String(p.id), taskId: t ? t.id : null, day: companyDay(Date.parse(p.generatedAt)), hasShort: done.has(String(p.id)) }; });
}

function shortMade(engine, packages, tasks) {
  const out = {};
  for (const s of shortPackages(engine, packages)) {
    const long = packages.find((p) => p && p.engine === engine && String(p.id) === String(s.srvShortOf.longPkgId));
    const t = long ? taskOfPackage(long, tasks) : null;
    if (t) out[String(t.id)] = true;
  }
  return out;
}

function newTask(spec, id, day, nowMs, longId) {
  const farsi = spec.engine === 'SRV Farsi';
  const f = spec.format;
  const month = f === 'mix' ? MONTHS[+spec.period.slice(5, 7) - 1] + ' ' + spec.period.slice(0, 4) : '';
  const label = f === 'long' ? 'Long' : f === 'mix' ? 'Mix · ' + month : (longId != null ? 'Short of #' + longId : 'Short');
  const t = {
    id, engine: spec.engine, name: (farsi ? 'SRV Farsi — ' : 'SRV English — Female — Emotional · ') + label + ' (auto)', mood: farsi ? '' : 'Female — Emotional', platform: 'YouTube',
    channel: '', contentType: f === 'long' ? 'Long' : f === 'mix' ? 'Mix' : 'Short', contentFormat: f, cadenceFormat: f, cadencePeriod: spec.period, queueCycle: spec.queueCycle, isLong: f === 'long', status: 'assigned', subStage: null,
    day: WEEKDAYS[day.getDay()], isoDate: C().isoDay(day), autoAssigned: true, autoCreated: true,
    assignmentReason: '[queue] ' + label + ' · ' + spec.period, createdAt: nowMs,
  };
  if (f === 'mix') { if (farsi) t.isMix = true; else t.srvMixTask = true; }
  if (f === 'short') {
    if (spec.source) t.cadenceShortSource = spec.source.pkgId;
    if (longId != null) t.cadenceShortOfTask = longId;
    if (!farsi) { t.srvPromo = true; t.srvShortRequestedFrom = longId != null ? longId : spec.source.pkgId; }
  }
  return t;
}

// state: the whole shared state. packages: parsed music packages. Returns what to add and which review marks to clear; it changes nothing.
export function planMusicTasks({ state, packages, studioShortsOn, studioMixOn, farsiMixOn, nowMs }) {
  const all = Array.isArray(state && state.tasks) ? state.tasks : [];
  const day = companyDay(nowMs);
  const channels = {}, published = {}, made = {};
  for (const engine of MUSIC_ENGINES) {
    const st = (state.engineState || {})[engine];
    const paused = PAUSED.includes(st) || !!(state.enginePaused || {})[engine];
    channels[engine] = engine === 'SRV English'
      ? { paused, shortsOn: !!studioShortsOn, mixOn: !!studioMixOn }
      : { paused, shortsOn: true, mixOn: !!farsiMixOn };
    published[engine] = publishedLongs(engine, packages, all, nowMs);
    made[engine] = shortMade(engine, packages, all);
  }
  const r = C().plan({ now: day, tasks: all, slots: (state && state.cadenceAutoCreatedSlots) || {}, channels, published, shortMade: made });
  let next = all.reduce((m, t) => Math.max(m, Number(t && t.id) || 0), 0);
  const ids = r.create.map(() => ++next);
  const out = { create: [], slots: {}, reconcile: [], skipped: r.skipped };
  r.create.forEach((spec, i) => {
    const longId = spec.format !== 'short' ? null : spec.pairIndex != null ? ids[spec.pairIndex] : spec.pairTaskId != null ? spec.pairTaskId : spec.source.taskId;
    out.create.push(newTask(spec, ids[i], day, nowMs, longId));
    out.slots[spec.slotKey || spec.engine + '|short|of:' + longId] = nowMs;
  });
  out.reconcile = all.filter((t) => t && MUSIC_ENGINES.includes(t.engine) && t.autoCreated === true && t.reviewStatus === 'pending').map((t) => ({ engine: t.engine, id: t.id }));
  out.duplicates = duplicateMixTasks(all);
  return out;
}

// One Mix per business per month. An OPEN Mix task for a month whose Mix is already finished (or that has an older open Mix task) is a duplicate, e.g. made by the old
// format switch inside another task. It is never produced: it is cancelled with the reason and a pointer to the task that satisfies the month (nothing is deleted).
export function duplicateMixTasks(all) {
  const C0 = C(), out = [];
  for (const engine of MUSIC_ENGINES) {
    const mixes = (all || []).filter((t) => t && t.engine === engine && !isTestTask(t) && !C0.isCancelled(t) && C0.formatOf(t) === 'mix');
    const byMonth = {};
    for (const t of mixes) (byMonth[C0.periodOf(t, 'mix')] = byMonth[C0.periodOf(t, 'mix')] || []).push(t);
    for (const month of Object.keys(byMonth)) {
      const group = byMonth[month].slice().sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
      const done = group.find((t) => !C0.isOpen(t)), keep = done || group[0];
      for (const t of group) if (t !== keep && C0.isOpen(t)) out.push({ engine, id: t.id, of: keep.id, month });
    }
  }
  return out;
}
export const hasWork = (plan) => plan.create.length > 0 || plan.reconcile.length > 0 || (plan.duplicates || []).length > 0;

// The smallest possible change to the shared state: the new tasks and their slot memory, the cleared review marks, and any
// stale stage entry under a newly used number.
export function stateChange(state, plan) {
  const base = { tasks: Array.isArray(state.tasks) ? state.tasks : [], cadenceAutoCreatedSlots: state.cadenceAutoCreatedSlots || {} };
  const marked = new Set(plan.reconcile.map((x) => x.engine + '|' + x.id));
  const dup = new Map((plan.duplicates || []).map((d) => [d.engine + '|' + d.id, d]));
  const at = new Date().toISOString();
  const tasks = base.tasks.map((t) => {
    if (!t) return t;
    const d = dup.get(t.engine + '|' + t.id);
    if (d) return { ...t, status: 'cancelled', cancelledAt: at, cancelReason: 'Duplicate: the ' + d.month + ' Mix is already covered by task #' + d.of, mixDuplicateOf: d.of };
    return marked.has(t.engine + '|' + t.id) ? { ...t, reviewStatus: 'not_required' } : t;
  });
  const next = { tasks: tasks.concat(plan.create), cadenceAutoCreatedSlots: { ...base.cadenceAutoCreatedSlots, ...plan.slots } };
  for (const map of ['srvLifecycleStages', 'srvFarsiLifecycleStages']) {
    const m = state[map];
    if (!m || !plan.create.some((t) => String(t.id) in m)) continue;
    const copy = { ...m }; for (const t of plan.create) delete copy[String(t.id)];
    base[map] = m; next[map] = copy;
  }
  return { base, next };
}
