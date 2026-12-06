// Growth lifecycle (CEO order 2026-12-06): Finding → Recommendation → CEO Decision → Departmental Instruction → Execution → Verification → Performance Measurement → Learning.
// PURE: no network, database or clock (callers pass `nowMs`). One business at a time: a business's document only ever holds that business's items, references, instructions and knowledge.
// It builds on lib/growthImprovements.mjs (the persistent item record). Nothing here changes production: a decision creates an INSTRUCTION record (a VA Task Center task for that business, or an
// engineering work item); nothing is "dispatched" to Claude Code (no supported mechanism exists, and the record says so).
import { sanitizeImprovements, startImprovement, startCheck, cleanLc, TRANSITIONS } from './growthImprovements.mjs';
import { evaluateImprovement, METRICS } from './growthPlan.mjs';

const DAY = 86400000;
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const dkey = (ms) => new Date(ms).toISOString().slice(0, 10);
const str = (x, n) => (typeof x === 'string' ? x.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n) : '');
const VID11 = /^[A-Za-z0-9_-]{11}$/;
export const PREFIX = Object.freeze({ silk_road_voices: 'SRF', srv_studio: 'SRE' });
export const DEPT_LABEL = Object.freeze({ va: 'VA Department', engineering: 'Engineering Department', ceo: 'CEO' });
export const ENGINEERING_NOTE = 'Recorded as an engineering work item. Nothing is dispatched automatically: Claude Code works on it only when the CEO Adviser relays it.';
export const MATURE_DAYS = 14;        // a release is measured only after it has been public this long
export const DEFER_DEFAULT_DAYS = 14, DEFER_MAX_DAYS = 90;
const ENG_CATS = new Set(['capture_metadata', 'collect_stale', 'collect_failed', 'quality_failed', 'format_unreliable', 'distribution']);
const CEO_CATS = new Set(['economics']);

// ── references and routing ──
export function nextRef(business, doc) {
  const p = PREFIX[business]; if (!p) throw new Error('unknown business');
  const used = doc.items.map((i) => (i.lc && i.lc.ref ? Number(String(i.lc.ref).slice(-4)) : 0)).filter(isNum);
  return p + '-D' + String(Math.max(0, ...used) + 1).padStart(4, '0');
}
export function deptOf(proposal) {
  if (proposal && ['va', 'engineering', 'ceo'].includes(proposal.dept)) return proposal.dept;
  const cat = String((proposal && proposal.category) || '');
  if (ENG_CATS.has(cat)) return 'engineering'; if (CEO_CATS.has(cat)) return 'ceo';
  return 'va';
}
const FORMATS_OF = (p) => (p && p.plan && p.plan.formats) || (/long/i.test(String((p && p.action) || '') + ' ' + String((p && p.problem) || '')) ? ['long'] : []);

// ── engineering proposals: real problems in the data collection or classification, from the stored collection document (never invented) ──
export function engineeringProposals({ business, data, coverage, nowMs }) {
  const out = []; if (!PREFIX[business] || !isObj(data)) return out;
  const mk = (category, o) => ({ key: `${category}:${business}`, business, category, dept: 'engineering', priority: o.priority || 1, evidence_status: 'supported', confidence: o.confidence || 'High', requires_approval: true, advisory: true, owner: 'Engineering', review_days: 7, review_by: dkey(nowMs + 7 * DAY), baseline: null, target: null, measure: null, inconclusive: 'The review date has passed and the check below still cannot be confirmed.', failure: 'The review date has passed and the problem is still present.', ...o });
  const through = data.data_through, lastOk = data.last_ok_at, att = data.last_attempt || {};
  const age = through ? Math.floor((nowMs - Date.parse(through + 'T00:00:00Z')) / DAY) : null;
  if (age !== null && age > 5) out.push(mk('collect_stale', { problem: 'Analytics data is out of date', evidence: [`The newest collected day is ${through} (${age} days ago); the last successful collection was ${lastOk ? String(lastOk).slice(0, 10) : 'never'}.`], action: 'Find why the daily collection stopped adding days and restore it; then confirm the newest day is within 3 days of today.', why: 'Every recommendation and every measurement uses this data; stale data would make results look better or worse than they are.', success: 'The newest collected day is within 3 days of today for 7 consecutive days.' }));
  if (att && att.ok === false) out.push(mk('collect_failed', { problem: 'The latest analytics collection failed', evidence: [`The last attempt (${String(att.at || '').slice(0, 16).replace('T', ' ')} UTC) failed: ${str(att.error, 160) || 'no reason recorded'}.`], action: 'Read the failure, fix its cause and re-run one collection; confirm every step reports OK.', why: 'A failed collection keeps old data and records nothing new.', success: 'Seven consecutive daily collections complete without a failed step.' }));
  const q = data.quality && Array.isArray(data.quality.checks) ? data.quality.checks.filter((c) => c && c.ok === false) : [];
  if (data.quality && data.quality.ok === false && q.length) out.push(mk('quality_failed', { problem: 'A data accuracy check is failing', evidence: q.slice(0, 3).map((c) => `${str(c.label, 140)}${c.detail ? ' — ' + str(c.detail, 120) : ''}`), action: 'Investigate the failing accuracy check(s) and correct the collection or the calculation.', why: 'The check compares stored figures with YouTube\'s own totals; a failure means a figure may be wrong.', success: 'All accuracy checks pass on seven consecutive collections.' }));
  const fc = data.format_check;
  if (isObj(fc) && isNum(fc.checked) && fc.checked >= 20 && fc.disagree / fc.checked >= 0.1) out.push(mk('format_unreliable', { problem: 'Video format (Long, Short, Mix) cannot be trusted for some videos', evidence: [`${fc.disagree} of ${fc.checked} checked videos disagree between the runtime estimate and the stored duration.`], action: 'Classify every video from production records and the real duration, and re-check the disagreements.', why: 'Long songs, Shorts and Mixes must be judged separately; a wrong format puts a video in the wrong comparison.', success: 'Fewer than 2% of checked videos disagree.', confidence: 'Medium' }));
  if (coverage && isNum(coverage.total) && coverage.total >= 10 && coverage.unclassified / coverage.total > 0.3) out.push(mk('format_unreliable', { problem: 'Many videos have no recorded production format', evidence: [`${coverage.unclassified} of ${coverage.total} videos are not linked to a production record, so their format is only estimated.`], action: 'Link the remaining videos to their production records (or record their format by hand) so each is compared in the right format.', why: 'Format-specific comparisons are only reliable for videos whose format is recorded.', success: 'At least 90% of videos have a recorded format.', confidence: 'Medium', priority: 3 }));
  return out;
}

// ── which proposals become CEO decisions ──
// A proposal is offered only when it can start (not already tracked, not suppressed by an earlier rejection or failed attempt) and only ONE experiment at a time per business (a clean, readable result).
export function decisionsFrom({ business, proposals, doc, nowMs, max = 3 }) {
  const active = doc.items.find((it) => it.plan && !['completed', 'abandoned', 'rejected', 'deferred'].includes(it.status));
  const out = []; let experiment = null, blocked = null;
  for (const p of (proposals || []).slice().sort((a, b) => (a.priority || 9) - (b.priority || 9))) {
    if (!isObj(p) || !String(p.key).endsWith(':' + business)) continue;
    const chk = startCheck(doc, p, nowMs); if (!chk.ok) continue;
    const last = doc.items.filter((i) => i.key === p.key).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
    if (last && last.status === 'deferred' && last.lc && last.lc.decision.until && Date.parse(last.lc.decision.until + 'T00:00:00Z') > nowMs) continue;   // deferred: not asked again before its date
    if (p.plan) { if (active) { blocked = { ref: active.lc && active.lc.ref, text: active.problem }; continue; } if (experiment) continue; experiment = p; }
    out.push(p); if (out.length >= max) break;
  }
  return { proposals: out, overlap: blocked };
}

// ── decide ──
const clone = (x) => JSON.parse(JSON.stringify(x));
const hist = (it, by, event, detail, nowMs) => { it.history = [...(it.history || []), { at: new Date(nowMs).toISOString(), by, event, detail: str(detail, 300) }].slice(-60); };
function commit(doc, mutate) {
  const next = clone(doc); const r = mutate(next); if (r && r.error) return r;
  const clean = sanitizeImprovements(next, doc.business); return clean ? { doc: clean, item: r && r.id ? clean.items.find((x) => x.id === r.id) : null } : { error: 'invalid_document' };
}
// Create the item for a proposal (status proposed, approval pending, department and reference assigned) — the first step of every decision.
export function openDecision(doc, proposal, { nowMs, by = 'ceo' } = {}) {
  const dept = deptOf(proposal), ref = nextRef(doc.business, doc);
  const lc = { ref, dept, decision: { state: 'pending', by: '', at: '', note: '', until: null }, instruction: null, execution: { state: 'not_started', at: '', by: '', note: '', changes: '', video_ids: [] }, verification: { state: 'pending', at: '', by: '', note: '' }, measurement: null, learning: null, affected_formats: FORMATS_OF(proposal), source: str(proposal.source || (dept === 'engineering' ? 'data_health' : 'analytics'), 30) };
  return startImprovement(doc, proposal, { by, nowMs, forceApproval: true, lc });
}
export function decideItem(doc, id, { decision, note = '', until = null, by = 'ceo', nowMs }) {
  if (!['approve', 'reject', 'defer'].includes(decision)) return { error: 'invalid_decision' };
  return commit(doc, (d) => {
    const it = d.items.find((x) => x.id === id); if (!it) return { error: 'not_found' };
    if (!['proposed', 'deferred'].includes(it.status)) return { error: 'already_decided', detail: `this item is ${it.status.replace('_', ' ')}` };
    const lc = it.lc || cleanLc({}); it.lc = lc; const at = new Date(nowMs).toISOString();
    if (decision === 'approve') { it.status = 'approved'; it.approval = { status: 'approved', by, at, note: str(note, 600) }; lc.decision = { state: 'approved', by, at, note: str(note, 600), until: null }; }
    if (decision === 'approve') {   // the review date follows the real publishing cadence: affected releases need to be published (about one Long a week per business) and then mature, counted from the APPROVAL, never earlier than the date the proposal carried
      const floorDays = lc.dept === 'engineering' ? 7 : lc.dept === 'ceo' ? 28 : 3 * 7 + MATURE_DAYS;
      const floor = new Date(nowMs + floorDays * DAY).toISOString().slice(0, 10); if (!it.review_by || it.review_by < floor) { it.review_by = floor; }
      hist(it, by, 'review_date', it.review_by, nowMs);
    }
    else if (decision === 'reject') { it.status = 'rejected'; it.approval = { status: 'declined', by, at, note: str(note, 600) }; lc.decision = { state: 'rejected', by, at, note: str(note, 600), until: null }; }
    else {
      const days = Math.min(DEFER_MAX_DAYS, Math.max(1, Number.isFinite(Date.parse(String(until) + 'T00:00:00Z')) ? Math.ceil((Date.parse(until + 'T00:00:00Z') - nowMs) / DAY) : DEFER_DEFAULT_DAYS));
      it.status = 'deferred'; lc.decision = { state: 'deferred', by, at, note: str(note, 600), until: dkey(nowMs + days * DAY) };
    }
    hist(it, by, 'decision_' + decision, note, nowMs); d.rev = (d.rev || 0) + 1; d.updated_at = new Date(nowMs).toISOString(); return { id };
  });
}
// A deferred item whose date has passed returns to "proposed" (asked again once, never silently dropped).
export function reviveDeferred(doc, nowMs) {
  let changed = false; const next = clone(doc);
  for (const it of next.items) if (it.status === 'deferred' && it.lc && it.lc.decision.until && Date.parse(it.lc.decision.until + 'T00:00:00Z') <= nowMs) { it.status = 'proposed'; it.lc.decision = { state: 'pending', by: '', at: '', note: '', until: null }; hist(it, 'system', 'defer_ended', 'deferral date reached: offered again', nowMs); changed = true; }
  if (!changed) return { doc, changed: false }; next.rev = (next.rev || 0) + 1; next.updated_at = new Date(nowMs).toISOString(); return { doc: sanitizeImprovements(next, doc.business), changed: true };
}

// ── instructions ──
const FORMAT_WORD = { long: 'Long songs', short: 'Shorts', mix: 'Mixes' };
export function vaBriefContent(item, business) {
  const lc = item.lc, ref = lc.ref; const fm = (lc.affected_formats || []).map((f) => FORMAT_WORD[f]).filter(Boolean).join(', ') || 'the next releases of this business (formats as named in the change)';
  const target = item.target ? `${item.target.label || item.target.metric}: ${item.baseline && item.baseline.value !== null && item.baseline.value !== undefined ? 'now ' + item.baseline.value + ', ' : ''}target ${item.target.value !== null && item.target.value !== undefined ? item.target.value : '—'}${item.target.rule ? ' (' + item.target.rule + ')' : ''}` : 'no automatic measure: the result is recorded from the affected videos when they have enough data';
  const text = [
    `REFERENCE: ${ref} (${business === 'srv_studio' ? 'SRV Studio' : 'Silk Road Voices'} only; CEO-approved ${String(item.approval.at || '').slice(0, 10)}).`,
    `WHY (business problem): ${item.problem}`,
    `WHAT TO DO: ${item.action}`,
    `STAYS UNCHANGED: every approved quality gate, the human final-master approval, the Suno allowance, publishing schedules already set, and everything this change does not name.`,
    `AFFECTED CONTENT: ${fm}. Only content produced from now on; accepted videos are not rebuilt, regenerated, re-uploaded or rescheduled.`,
    `ACCEPTANCE CRITERIA: (1) the change above is applied to every affected release in scope; (2) nothing outside the change differs from the normal production standard; (3) the real YouTube video id of every affected release is recorded; (4) what exactly was changed is stated.`,
    `MEASUREMENT PLAN: ${target}. Review on ${item.review_by || 'the date shown in MMMOS'}. Success: ${item.success || '—'}`,
    `HOW TO REPORT: set this instruction In Progress when you start. When complete, set Completed with a note that contains a line "VIDEOS: <11-character id>, <id>" (the affected releases) and a line "CHANGED: <what you changed>". Blocked needs the reason. Do not mark it Completed before the videos exist on YouTube.`,
  ].join('\n');
  return { title: `[${ref}] ${str(item.problem, 100)}`, why: str(item.why || item.problem, 1500), working: [], not_working: (item.evidence || []).slice(0, 3).map((t) => ({ kind: 'measured', text: str(t, 380) })), needs: [], va_plan: [str(item.action, 380)].filter(Boolean), instructions: { general: text.slice(0, 3900) }, production_task_id: '' };
}
export function engineeringRecord(item, business, nowMs) {
  const ref = item.lc.ref; return { kind: 'engineering_item', id: 'ENG-' + ref, ref, version: 1, at: new Date(nowMs).toISOString(), state: 'queued', note: ENGINEERING_NOTE };
}
export function ceoRecord(item, nowMs) { const ref = item.lc.ref; return { kind: 'ceo_record', id: 'CEO-' + ref, ref, version: 1, at: new Date(nowMs).toISOString(), state: 'recorded', note: 'A CEO-owned decision: the approval itself is the action; nothing is routed to a department.' }; }
export function attachInstruction(doc, id, instruction, nowMs) {
  return commit(doc, (d) => {
    const it = d.items.find((x) => x.id === id); if (!it || !it.lc) return { error: 'not_found' }; if (it.lc.instruction) return { error: 'instruction_exists', detail: it.lc.instruction.id };
    if (it.status !== 'approved') return { error: 'not_approved' };
    it.lc.instruction = { kind: instruction.kind, id: str(instruction.id, 40), ref: it.lc.ref, version: isNum(instruction.version) ? instruction.version : 1, at: instruction.at || new Date(nowMs).toISOString(), state: str(instruction.state, 40) || 'created', note: str(instruction.note, 300) };
    if (instruction.kind === 'ceo_record') { it.status = 'in_progress'; }
    hist(it, 'system', 'instruction_created', `${instruction.kind} ${instruction.id}`, nowMs); d.rev = (d.rev || 0) + 1; d.updated_at = new Date(nowMs).toISOString(); return { id };
  });
}

// ── execution: the VA's reports on its Task Center instruction become the item's execution record ──
export function parseCompletion(note) {
  const n = String(note || ''); const vm = /VIDEOS?:\s*([^\n]+)/i.exec(n); const ids = vm ? (vm[1].match(/[A-Za-z0-9_-]{11}/g) || []).filter((v, i, a) => a.indexOf(v) === i && VID11.test(v)).slice(0, 20) : [];
  const cm = /CHANGED?:\s*([^\n]+)/i.exec(n); return { video_ids: ids, changes: cm ? str(cm[1], 400) : '' };
}
export function syncFromBriefs(doc, briefsDoc, nowMs) {
  const briefs = isObj(briefsDoc) && Array.isArray(briefsDoc.briefs) ? briefsDoc.briefs : []; let changed = false; const next = clone(doc);
  for (const it of next.items) {
    const ins = it.lc && it.lc.instruction; if (!ins || ins.kind !== 'va_brief' || ['completed', 'abandoned', 'rejected'].includes(it.status)) continue;
    const b = briefs.find((x) => x && x.id === ins.id); if (!b) continue;
    if (b.withdrawn) { if (ins.state !== 'cancelled') { ins.state = 'cancelled'; it.status = 'abandoned'; it.next_action = 'The instruction was cancelled in the VA Task Center.'; hist(it, 'system', 'instruction_cancelled', ins.id, nowMs); changed = true; } continue; }
    const reports = (Array.isArray(b.reports) ? b.reports : []).filter((r) => r && r.version === ins.version); const last = reports[reports.length - 1]; if (!last) continue;
    const ex = it.lc.execution; const state = last.state === 'completed' ? 'completed' : last.state === 'blocked' ? 'blocked' : last.state === 'in_progress' ? 'in_progress' : null; if (!state || (ex.state === state && ex.at === last.at)) continue;
    ex.state = state; ex.at = String(last.at || ''); ex.by = 'va'; ex.note = str(last.note, 400); ins.state = state;
    if (state === 'in_progress' && it.status === 'approved') { it.status = 'in_progress'; hist(it, 'va', 'execution_started', ins.id, nowMs); }
    if (state === 'blocked') hist(it, 'va', 'execution_blocked', last.note, nowMs);
    if (state === 'completed') {
      const c = parseCompletion(last.note); ex.video_ids = c.video_ids; ex.changes = c.changes;
      if (it.status === 'approved') it.status = 'in_progress';
      if (it.status === 'in_progress') it.status = 'measuring';
      it.lc.verification = { state: 'pending', at: '', by: '', note: c.video_ids.length ? 'waiting for the video ids to be checked against the channel' : 'the completion report names no video id: the VA must add "VIDEOS: <ids>"' };
      hist(it, 'va', 'execution_completed', `${c.video_ids.length} video(s)`, nowMs);
    }
    changed = true;
  }
  if (!changed) return { doc, changed: false }; next.rev = (next.rev || 0) + 1; next.updated_at = new Date(nowMs).toISOString(); return { doc: sanitizeImprovements(next, doc.business), changed: true };
}
// Verification: every video id the VA names must be a video of THIS business's own channel catalog (never another business's).
export function verifyExecutions(doc, catalogIds, nowMs) {
  const own = new Set(catalogIds || []); let changed = false; const next = clone(doc);
  for (const it of next.items) {
    const lc = it.lc; if (!lc || lc.execution.state !== 'completed' || !['measuring', 'in_progress'].includes(it.status)) continue;
    const prev = lc.verification; if (!(prev.state === 'pending' || (prev.state === 'failed' && prev.by === 'system'))) continue;   // a system failure is re-checked: the catalog may simply not have the new video yet
    const ids = lc.execution.video_ids; const at = new Date(nowMs).toISOString();
    let nv;
    if (!ids.length) nv = { state: 'failed', at, by: 'system', note: 'no video id was reported' };
    else {
      const missing = ids.filter((v) => !own.has(v));
      if (missing.length && own.size === 0) continue;   // the catalog could not be read: do not judge
      nv = missing.length ? { state: 'failed', at, by: 'system', note: `not found on this business's channel: ${missing.join(', ')}` } : { state: 'verified', at, by: 'system', note: `${ids.length} video(s) found on this business's channel` };
    }
    if (prev.state === nv.state && prev.note === nv.note) continue;   // nothing new: no churn in the history
    lc.verification = nv; hist(it, 'system', 'verification_' + nv.state, nv.note, nowMs); changed = true;
  }
  if (!changed) return { doc, changed: false }; next.rev = (next.rev || 0) + 1; next.updated_at = new Date(nowMs).toISOString(); return { doc: sanitizeImprovements(next, doc.business), changed: true };
}

// ── measurement and learning ──
// Classes: successful · unsuccessful · inconclusive · awaiting_data. Never "successful" without the data; before the review date, before the affected videos are mature, or with too small a sample = awaiting_data.
export function measureItem(item, metrics, { nowMs, publishedAt = {} } = {}) {
  const lc = item.lc; if (!lc) return null;
  if (lc.execution.state !== 'completed') return null;
  if (lc.verification.state === 'failed') return { class: 'awaiting_data', detail: 'verification failed: ' + lc.verification.note, n: null };
  const ids = lc.execution.video_ids; const ages = ids.map((v) => (publishedAt[v] ? Math.floor((nowMs - Date.parse(publishedAt[v])) / DAY) : null));
  const young = ids.filter((v, i) => ages[i] === null || ages[i] < MATURE_DAYS);
  if (!ids.length) return { class: 'awaiting_data', detail: 'no affected video is recorded yet', n: 0 };
  if (young.length) return { class: 'awaiting_data', detail: `${young.length} of ${ids.length} affected video(s) have been public less than ${MATURE_DAYS} days (or their publication date is not known)`, n: ids.length - young.length };
  const ev = evaluateImprovement(item, metrics || {}, nowMs);
  if (ev.state === 'pending') return { class: 'awaiting_data', detail: ev.reason, n: ids.length };
  if (ev.state === 'due_manual') return { class: 'awaiting_data', detail: ev.reason, n: ids.length };
  if (ev.state === 'unknown') return { class: 'awaiting_data', detail: ev.reason, n: ids.length };
  if (ev.state === 'inconclusive' && /sample too small|not available/.test(ev.reason)) return { class: 'awaiting_data', detail: ev.reason, n: ev.actual ? ev.actual.n : null };
  return { class: ev.state, detail: ev.reason, n: ev.actual ? ev.actual.n : null };
}
// Apply a measurement. A conclusive result completes the item: successful → permanent business knowledge; unsuccessful → recorded as "do not repeat blindly" (the proposal is suppressed until new evidence);
// inconclusive → recorded as inconclusive, never promoted to knowledge. awaiting_data keeps the item in "measuring".
export function applyMeasurement(doc, id, m, nowMs) {
  return commit(doc, (d) => {
    const it = d.items.find((x) => x.id === id); if (!it || !it.lc) return { error: 'not_found' }; if (!m || it.status !== 'measuring') return { error: 'not_measuring' };
    const at = new Date(nowMs).toISOString(); const prev = it.lc.measurement && it.lc.measurement.class;
    it.lc.measurement = { class: m.class, at, detail: str(m.detail, 400), n: isNum(m.n) ? m.n : null };
    if (m.class === 'awaiting_data') { if (prev !== 'awaiting_data') hist(it, 'system', 'measurement_awaiting_data', m.detail, nowMs); return { id }; }
    const outcome = m.class; it.result = { outcome, actual: { value: null, n: isNum(m.n) ? m.n : null, at }, evaluated_by: 'system', early: false, note: str(m.detail, 400), at };
    it.status = 'completed'; hist(it, 'system', 'result_' + outcome, m.detail, nowMs);
    const text = outcome === 'successful' ? `Worked: ${it.problem} — ${m.detail}` : outcome === 'unsuccessful' ? `Did not work: ${it.problem} — ${m.detail}. Do not repeat blindly.` : `Inconclusive: ${it.problem} — ${m.detail}. Not treated as success.`;
    it.lc.learning = { text: str(text, 600), permanent: outcome === 'successful', at }; it.lessons = it.lc.learning.text;
    if (outcome !== 'inconclusive') d.knowledge = [...(d.knowledge || []), { at, ref: it.lc.ref, kind: outcome === 'successful' ? 'works' : 'avoid', text: str(text, 400) }].slice(-60);
    d.rev = (d.rev || 0) + 1; d.updated_at = at; return { id };
  });
}
export const CLASS_LABEL = Object.freeze({ successful: 'Successful', unsuccessful: 'Unsuccessful', inconclusive: 'Inconclusive', awaiting_data: 'Awaiting sufficient data' });
