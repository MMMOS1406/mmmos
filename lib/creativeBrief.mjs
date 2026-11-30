// VA TASK CENTER — CEO-approved instruction tasks (PURE: no network, database or clock — callers pass `nowMs`).
// A VA task is DATA written for one business: free-form instructions (plus optional structured areas), optionally assigned to specific
// production tasks. The CEO creates, edits, approves and cancels; the VA only ever receives APPROVED versions and reports a status.
// It is not a performance experiment: it can never be assigned to, or apply to, a production task that carries an experiment tag.
// Nothing here changes a production task: the assignment lives only in this document.

export const BRIEF_BUSINESSES = Object.freeze({ srv_studio: 'SRV English', silk_road_voices: 'SRV Farsi' });
export const briefsKey = (business) => 'creative_briefs_' + business;
export const AREAS = Object.freeze([
  ['general', 'Instructions'], ['research', 'Study first'], ['lyrics', 'Songwriting and lyrics'], ['music', 'Music and Suno prompt'], ['garageband', 'GarageBand and MP3 approval'],
  ['image', 'Artist image and avatar'], ['visual', 'Visualization'], ['publishing', 'Title, description, thumbnail'], ['quality', 'Final quality gate'],
]);
const AREA_KEYS = AREAS.map((a) => a[0]);
export const FINDING_KINDS = Object.freeze(['measured', 'ceo_observed', 'benchmark']);
export const STATUSES = Object.freeze(['pending', 'in_progress', 'completed', 'blocked']);
export const VA_STATES = Object.freeze(['in_progress', 'completed', 'blocked']);   // the VA reports execution; 'pending' (and re-opening) is the CEO's
export const LIMITS = Object.freeze({ briefs: 40, versions: 20, reports: 100, tasks: 12, findings: 12, plan: 14, text: 400, area: 4000, why: 1500, note: 600, docBytes: 250000 });

const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
// eslint-disable-next-line no-control-regex
const str = (x, n) => (typeof x === 'string' ? x.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n) : '');
const iso = (ms) => new Date(ms).toISOString();
const arr = (x) => (Array.isArray(x) ? x : []);
const ID_RE = /^brf_[a-z0-9]{6,24}$/;

export const emptyDoc = (business) => ({ v: 1, business, rev: 0, updated_at: null, briefs: [] });

export function cleanContent(c) {
  if (!isObj(c)) return null;
  const findings = (list) => arr(list).slice(0, LIMITS.findings).map((f) => (isObj(f) && FINDING_KINDS.includes(f.kind) && str(f.text, LIMITS.text) ? { kind: f.kind, text: str(f.text, LIMITS.text) } : null)).filter(Boolean);
  const source = typeof c.instructions === 'string' ? { general: c.instructions } : c.instructions;   // free-form text is the 'general' area
  const instructions = {}; for (const k of AREA_KEYS) { const t = str(source && source[k], LIMITS.area); if (t) instructions[k] = t; }
  const out = {
    title: str(c.title, 140), why: str(c.why, LIMITS.why),
    working: findings(c.working), not_working: findings(c.not_working), needs: findings(c.needs),
    va_plan: arr(c.va_plan).slice(0, LIMITS.plan).map((x) => str(x, LIMITS.text)).filter(Boolean),
    instructions, production_task_id: /^[A-Za-z0-9_-]{1,40}$/.test(String(c.production_task_id ?? '')) ? String(c.production_task_id) : '',   // optional
  };
  return out.title && Object.keys(instructions).length ? out : null;
}

export function sanitizeDoc(raw, business) {
  let v; try { v = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (_) { return null; }
  if (!isObj(v) || v.business !== business || !Array.isArray(v.briefs)) return null;
  const briefs = v.briefs.slice(0, LIMITS.briefs).filter((b) => isObj(b) && ID_RE.test(String(b.id))).map((b) => ({
    id: b.id, created_at: str(b.created_at, 40), withdrawn: b.withdrawn === true,
    approved_version: Number.isInteger(b.approved_version) ? b.approved_version : null,
    versions: arr(b.versions).slice(-LIMITS.versions).map((x) => (isObj(x) && Number.isInteger(x.n) && cleanContent(x.content) ? {
      n: x.n, created_at: str(x.created_at, 40), content: cleanContent(x.content),
      decision: isObj(x.decision) && ['approved', 'rejected'].includes(x.decision.status) ? { status: x.decision.status, at: str(x.decision.at, 40), note: str(x.decision.note, LIMITS.note) } : null,
    } : null)).filter(Boolean),
    tasks: arr(b.tasks).map((t) => String(t)).slice(0, LIMITS.tasks),
    reports: arr(b.reports).slice(-LIMITS.reports).filter((r) => isObj(r) && STATUSES.includes(r.state)).map((r) => ({ at: str(r.at, 40), by: str(r.by, 12), version: Number(r.version), state: r.state, note: str(r.note, LIMITS.note) })),
    history: arr(b.history).slice(-60).filter(isObj).map((h) => ({ at: str(h.at, 40), event: str(h.event, 40), detail: str(h.detail, 300) })),
  })).filter((b) => b.versions.length);
  return { v: 1, business, rev: Number(v.rev) >= 0 ? Math.floor(Number(v.rev)) : 0, updated_at: str(v.updated_at, 40) || null, briefs };
}

const sizeOk = (doc) => JSON.stringify(doc).length <= LIMITS.docBytes;
const bump = (doc, nowMs, briefs) => { const next = { ...doc, rev: doc.rev + 1, updated_at: iso(nowMs), briefs }; return sizeOk(next) ? { doc: next } : { error: 'document_too_large' }; };
const withBrief = (doc, id, fn, nowMs) => {
  const i = doc.briefs.findIndex((b) => b.id === id); if (i < 0) return { error: 'brief_not_found' };
  const b = JSON.parse(JSON.stringify(doc.briefs[i])); const r = fn(b); if (r && r.error) return r;
  const briefs = doc.briefs.slice(); briefs[i] = b; const out = bump(doc, nowMs, briefs); return out.error ? out : { ...out, brief: b };
};
const log = (b, nowMs, event, detail) => { b.history = [...b.history, { at: iso(nowMs), event, detail: str(detail || '', 300) }].slice(-60); };
export const pendingVersion = (b) => { const last = b.versions[b.versions.length - 1]; return last && !last.decision ? last : null; };
export const approvedVersion = (b) => (b.withdrawn || b.approved_version === null ? null : b.versions.find((x) => x.n === b.approved_version) || null);

// New brief, or a new (pending) version of an existing one. Never changes what is currently approved.
export function saveVersion(doc, { brief_id, content }, nowMs) {
  const c = cleanContent(content); if (!c) return { error: 'invalid_content', detail: 'a task needs a title and instructions' };
  if (!brief_id) {
    if (doc.briefs.length >= LIMITS.briefs) return { error: 'too_many_briefs' };
    const id = 'brf_' + (nowMs.toString(36) + doc.rev.toString(36)).slice(-14);
    const b = { id, created_at: iso(nowMs), withdrawn: false, approved_version: null, versions: [{ n: 1, created_at: iso(nowMs), content: c, decision: null }], tasks: [], reports: [], history: [] };
    log(b, nowMs, 'drafted', 'version 1 awaiting the CEO');
    const out = bump(doc, nowMs, [b, ...doc.briefs]); return out.error ? out : { ...out, brief: b };
  }
  return withBrief(doc, brief_id, (b) => {
    const n = b.versions[b.versions.length - 1].n + 1;
    // an unanswered pending version is replaced by the newer text; decided versions are history and stay
    const kept = b.versions.filter((x) => x.decision || x.n === b.approved_version);
    b.versions = [...kept, { n, created_at: iso(nowMs), content: c, decision: null }].slice(-LIMITS.versions);
    log(b, nowMs, 'revised', 'version ' + n + ' awaiting the CEO');
  }, nowMs);
}

// ── task rules ──
export const taskId = (t) => String((t && (t.id !== undefined ? t.id : t.taskId)) ?? '');
const isLong = (t) => t && (t.contentType === 'Long' || t.contentFormat === 'long' || t.isLong === true) && t.contentFormat !== 'mix' && !t.farsiMix;
const finished = (t) => ['done', 'cancelled', 'canceled'].includes(String(t.status || ''));
export function taskProblem(t, business) {
  if (!t) return 'task_not_found';
  if (t.engine !== BRIEF_BUSINESSES[business]) return 'task_of_another_business';
  if (!isLong(t)) return 'task_not_a_long';
  if (finished(t)) return 'task_already_finished';
  if (t.experiment) return 'experiment_task_protected';
  return null;
}
function checkTasks(doc, briefId, ids, tasks, business) {
  const list = [...new Set(arr(ids).map(String).filter(Boolean))];   // empty = applies to the business, not to one production task
  if (list.length > LIMITS.tasks) return { error: 'too_many_tasks' };
  for (const id of list) {
    const p = taskProblem(arr(tasks).find((t) => taskId(t) === id), business);
    if (p) return { error: p, detail: 'task ' + id };
  }
  return { list };
}

// CEO decision on a PENDING version. Approving names the tasks it applies to.
export function decide(doc, { brief_id, version, decision, note }, tasks, nowMs) {
  const b0 = doc.briefs.find((b) => b.id === brief_id); if (!b0) return { error: 'brief_not_found' };
  if (decision === 'withdraw') return withBrief(doc, brief_id, (b) => { b.withdrawn = true; log(b, nowMs, 'cancelled', note); }, nowMs);
  if (!['approve', 'reject'].includes(decision)) return { error: 'invalid_decision' };
  const p = pendingVersion(b0); if (!p || p.n !== Number(version)) return { error: 'version_not_pending', detail: 'reload and review the latest version' };
  let list = null;
  if (decision === 'approve') { const c = checkTasks(doc, brief_id, p.content.production_task_id ? [p.content.production_task_id] : [], tasks, doc.business); if (c.error) return c; list = c.list; }
  return withBrief(doc, brief_id, (b) => {
    const v = b.versions.find((x) => x.n === p.n);
    v.decision = { status: decision === 'approve' ? 'approved' : 'rejected', at: iso(nowMs), note: str(note, LIMITS.note) };
    if (decision === 'approve') { b.approved_version = v.n; b.withdrawn = false; b.tasks = list; }
    log(b, nowMs, v.decision.status, 'version ' + v.n + (list && list.length ? ' → production task ' + list.join(', ') : ''));
  }, nowMs);
}
export const statusOf = (b, v) => { const r = b.reports.filter((x) => x.version === v.n).slice(-1)[0]; return r ? { state: r.state, at: r.at, by: r.by, note: r.note } : { state: 'pending', at: null, by: null, note: '' }; };

// What the VA may see: ONLY approved versions that are not cancelled. No drafts, no pending revisions, no history.
// An assigned production task that an experiment owns is listed in `withheld` and is not part of `task_ids`.
export function activeView(doc, tasks) {
  const out = [];
  for (const b of doc.briefs) {
    const v = approvedVersion(b); if (!v) continue;
    const taskIds = [], withheld = [];
    for (const id of b.tasks) {
      const t = arr(tasks).find((x) => taskId(x) === id);
      if (!t || t.engine !== BRIEF_BUSINESSES[doc.business]) continue;
      (t.experiment ? withheld : taskIds).push(id);
    }
    out.push({ brief_id: b.id, business: doc.business, version: v.n, approved_at: v.decision ? v.decision.at : null, title: v.content.title, why: v.content.why, instructions: v.content.instructions, va_plan: v.content.va_plan,
      scope: b.tasks.length ? 'task' : 'business', task_ids: taskIds, withheld, status: statusOf(b, v) });
  }
  return out;
}
/** The approved instructions that apply to ONE production task: those assigned to it, plus the business-wide ones. Never for an experiment task. */
export function forProductionTask(view, task) {
  if (!task) return [];
  const id = taskId(task);
  if (task.experiment) return [];
  return view.filter((x) => (x.scope === 'task' ? x.task_ids.includes(id) : true));
}

// Execution status. The VA reports in progress / completed / blocked; the CEO may also set any status (including back to pending). Neither changes the task text.
export function addReport(doc, { brief_id, version, state, note }, role, nowMs) {
  const b0 = doc.briefs.find((b) => b.id === brief_id); if (!b0) return { error: 'brief_not_found' };
  const allowed = role === 'ceo' ? STATUSES : VA_STATES;
  if (!allowed.includes(state)) return { error: STATUSES.includes(state) ? 'ceo_decision_only' : 'invalid_state' };
  const v = approvedVersion(b0); if (!v || v.n !== Number(version)) return { error: 'version_not_active', detail: 'the approved version changed or the task was cancelled; read it again' };
  if (state === 'blocked' && !str(note, LIMITS.note)) return { error: 'note_required', detail: 'say what blocks the task' };
  return withBrief(doc, brief_id, (b) => { b.reports = [...b.reports, { at: iso(nowMs), by: role === 'ceo' ? 'ceo' : 'va', version: v.n, state, note: str(note, LIMITS.note) }].slice(-LIMITS.reports); }, nowMs);
}

// Production tasks the CEO can pick (optional), with the reason when one can not be picked.
export function taskOptions(doc, tasks) {
  return arr(tasks).filter((t) => t && t.engine === BRIEF_BUSINESSES[doc.business] && isLong(t) && !finished(t)).map((t) => {
    const id = taskId(t);
    return { id, name: str(t.name, 120), status: String(t.status || ''), test: t.isTest === true, blocked: taskProblem(t, doc.business) };
  });
}
