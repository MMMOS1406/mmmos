// Business Decision Center — the CEO homepage model for ONE business (CEO order 2026-12-06 §4). PURE: no network, database or clock (the caller passes `nowMs`).
// Input: that business's analytics card (lib/homeInsights buildHomeCard + view + plan), its improvement/lifecycle document and the candidate proposals. Output: plain business language in seven parts —
// health · what is working · what is not working · what needs to change · decisions needing approval · improvements being executed · results of completed improvements.
// The homepage carries NO detailed numbers, graphs, format statistics or technical measurements: those stay in the Analytics department. Evidence inside a decision may quote a figure it rests on.
// Nothing is generated to fill the page: with no meaningful decision it says so.
import { decisionsFrom, DEPT_LABEL, CLASS_LABEL, deptOf } from './growthLifecycle.mjs';
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const NAMES = { silk_road_voices: 'Silk Road Voices', srv_studio: 'SRV Studio' };
const short = (t, n) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const dShort = (iso) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(iso || '')); return m ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[2] - 1] + ' ' + (+m[3]) : null; };
const PLACEHOLDER = /^(Nothing proven yet|Nothing confirmed as failing yet)/;
const EVIDENCE_LABEL = { supported: 'Verified by the data', 'observed, cause not established': 'Probable: observed in the data, cause not proven', 'insufficient evidence': 'Hypothesis: the data cannot yet show whether it will help', 'confirmed gap': 'Verified gap' };

function health(card, eng, nowMs) {
  if (!card || card.state !== 'ok' || !card.view || card.view.state !== 'ok') return { level: 'early', headline: 'Not enough information yet', why: card && card.reason ? String(card.reason) : 'No analytics are available for this business yet.' };
  const v = card.view, code = v.status && v.status.code; const sp = card.split || {};
  const base = { growing: ['good', 'Growing', 'More people are finding and watching the content than in the previous period.'], stable: ['steady', 'Steady', 'Viewing is about the same as in the previous period.'], declining: ['attention', 'Needs attention', 'Fewer people are finding and watching the content than before.'], early: ['early', 'Too early to judge', 'There is not yet enough comparable data to say whether the business is growing.'] }[code] || ['early', 'Too early to judge', 'There is not yet enough comparable data.'];
  let why = base[2];
  if (sp.verifiable && isNum(sp.paid_share_pct) && sp.paid_share_pct >= 50) why += ' Most recent viewing came from paid advertising, not from organic discovery.';
  if (v.freshness && v.freshness.stale) why += ' The data is behind, so this reading may lag.';
  if ((eng || []).some((e) => ['collect_stale', 'collect_failed', 'quality_failed'].includes(e.category))) why += ' There is a data-collection problem (see decisions below): treat this reading with caution.';
  return { level: base[0], headline: base[1], why };
}
const line = (text, kind) => ({ text: String(text), kind });
const tagged = (arr) => (arr || []).filter((t) => !PLACEHOLDER.test(t)).map((t) => (/^Early signal/.test(t) ? line(t.replace(/^Early signal:\s*/, ''), 'early_signal') : line(t, 'verified')));

function decisionOf(p, doc, business, nowMs) {
  const item = doc.items.find((i) => i.key === p.key && !['completed', 'abandoned', 'rejected'].includes(i.status));
  const dept = (item && item.lc && item.lc.dept) || deptOf(p);
  const status = EVIDENCE_LABEL[p.evidence_status] || (p.evidence_status ? String(p.evidence_status) : 'Hypothesis');
  const lim = [];
  if (p.evidence_status === 'insufficient evidence') lim.push('The data cannot yet show whether this will help; it is a test, not a proven fix.');
  else if (p.evidence_status === 'observed, cause not established') lim.push('The problem is visible in the data, but its cause is not proven.');
  if (p.needs) lim.push(String(p.needs));
  if (p.review_by && p.review_days) lim.push(`Results are read ${p.review_days} days from approval, and only if enough data exists.`);
  return {
    key: p.key, id: item ? item.id : null, ref: item && item.lc ? item.lc.ref : null, dept, dept_label: DEPT_LABEL[dept],
    title: short(p.short || p.action || p.problem, 120), problem: short(p.problem, 240),
    evidence: (p.evidence || []).slice(0, 3).map((e) => short(e, 260)), evidence_status: status,
    recommendation: short(p.action, 420), why: short(p.why, 380), benefit: short(p.success, 300),
    confidence: p.confidence || 'Low', limitations: lim.join(' '),
    measure: p.target ? short((p.target.label || p.target.metric) + (p.target.rule ? ' — ' + p.target.rule : ''), 240) : short(p.success, 240),
    review_by: p.review_by || null, review_text: p.review_by ? `We will review the result on ${dShort(p.review_by)}.` : 'The review date is set when the instruction is created.',
    is_test: !!p.plan, actions: ['approve', 'reject', 'defer'],
  };
}
function execState(it) {
  const lc = it.lc || {}, ex = lc.execution || {}, ins = lc.instruction, dept = lc.dept;
  if (it.status === 'approved' && !ins) return 'Approved — creating the instruction';
  if (dept === 'engineering') return it.status === 'measuring' ? 'Engineering reports it complete — checking the result' : 'Queued for Engineering (not dispatched automatically)';
  if (dept === 'ceo') return 'CEO-owned: the approval is the action';
  if (ex.state === 'blocked') return 'Blocked: ' + short(ex.note || 'reason not given', 120);
  if (it.status === 'measuring') { const v = lc.verification || {}; const m = lc.measurement; return (v.state === 'failed' ? 'Completed by the VA, but not verified: ' + short(v.note, 100) : 'Completed by the VA' + (v.state === 'verified' ? ' and verified' : '')) + ' — ' + (m ? CLASS_LABEL[m.class].toLowerCase() : 'waiting for enough data to measure'); }
  if (ex.state === 'in_progress' || it.status === 'in_progress') return 'The VA is working on it';
  return 'Instruction in the VA Task Center — not started yet';
}
export function buildBusinessView({ business, card, doc, proposals, nowMs }) {
  const name = NAMES[business]; if (!name) throw new Error('unknown business');
  if (doc && doc.business !== business) throw new Error('isolation violation: document of ' + doc.business + ' given to ' + business);
  const eng = (proposals || []).filter((p) => p.dept === 'engineering');
  const v = card && card.view && card.view.state === 'ok' ? card.view : null;
  const out = { business, name, state: card && card.state === 'ok' ? 'ok' : 'unavailable', health: health(card, eng, nowMs) };
  out.working = v ? tagged(v.working) : []; out.not_working = v ? tagged(v.not_working) : [];
  const dec = decisionsFrom({ business, proposals: proposals || [], doc, nowMs });
  const decisions = dec.proposals.map((p) => decisionOf(p, doc, business, nowMs));
  // items already created for a decision but not yet decided (a decision started and left open) stay on the list
  for (const it of doc.items.filter((i) => i.status === 'proposed' && i.lc && i.lc.decision && i.lc.decision.state === 'pending' && !decisions.some((d) => d.key === i.key))) decisions.push(decisionOf({ key: it.key, category: it.category, problem: it.problem, evidence: it.evidence, action: it.action, why: it.why, success: it.success, confidence: 'Medium', review_by: it.review_by, target: it.target, plan: it.plan, evidence_status: 'observed, cause not established' }, doc, business, nowMs));
  out.decisions = decisions.slice(0, 4);
  out.change = (v ? (v.changes || []).filter((c) => c.kind !== 'experiment' || decisions.some((d) => d.key === `${c.id}:${business}`) || doc.items.some((i) => i.key === `${c.id}:${business}` && ['approved', 'in_progress', 'measuring'].includes(i.status))).slice(0, 2).map((c) => ({ text: String(c.text), kind: c.kind === 'correction' ? 'fix' : 'test' })) : [])   // a test that is not on the decision list (stopped, suppressed or already running elsewhere) is not presented as a needed change.concat(eng.filter((e) => decisions.some((d) => d.key === e.key)).map((e) => ({ text: short(e.problem, 120), kind: 'fix' }))).slice(0, 3);
  out.deferred = doc.items.filter((i) => i.status === 'deferred').map((i) => ({ ref: i.lc && i.lc.ref, title: short(i.problem, 110), until: i.lc && i.lc.decision ? i.lc.decision.until : null }));
  out.executing = doc.items.filter((i) => ['approved', 'in_progress', 'measuring'].includes(i.status)).map((i) => ({ ref: i.lc && i.lc.ref, id: i.id, title: short(i.problem, 130), dept: i.lc && i.lc.dept, dept_label: DEPT_LABEL[(i.lc && i.lc.dept) || 'va'], state: execState(i), review_by: i.review_by || null, instruction: i.lc && i.lc.instruction ? { kind: i.lc.instruction.kind, id: i.lc.instruction.id } : null, videos: (i.lc && i.lc.execution.video_ids) || [] }));
  const done = doc.items.filter((i) => i.status === 'completed' && i.result).sort((a, b) => (a.result.at < b.result.at ? 1 : -1)).slice(0, 5);
  out.results = done.map((i) => ({ ref: i.lc && i.lc.ref, title: short(i.problem, 130), outcome: i.result.outcome, outcome_label: CLASS_LABEL[i.result.outcome], at: String(i.result.at || '').slice(0, 10), learning: short(i.lessons || (i.lc && i.lc.learning && i.lc.learning.text), 260), permanent: !!(i.lc && i.lc.learning && i.lc.learning.permanent) }));
  out.rejected = doc.items.filter((i) => i.status === 'rejected').slice(0, 5).map((i) => ({ ref: i.lc && i.lc.ref, title: short(i.problem, 110), at: i.lc && i.lc.decision ? String(i.lc.decision.at || '').slice(0, 10) : '' }));
  out.knowledge = (doc.knowledge || []).slice(-5).reverse();
  out.overlap = dec.overlap;
  out.none_needed = out.decisions.length === 0;
  out.none_text = !out.none_needed ? null : dec.overlap ? `No new decision is needed: a test is running (${dec.overlap.ref || 'in progress'}); the next decision comes after its result.` : (out.state !== 'ok' || !v || v.assessment !== 'ok') ? 'There is not yet enough data to recommend a change. No decision is needed from you.' : 'No decision is needed from you right now.';
  return out;
}
