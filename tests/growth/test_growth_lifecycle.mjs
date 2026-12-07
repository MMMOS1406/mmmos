// Growth lifecycle (CEO order 2026-12-06): Finding → Recommendation → CEO Decision → Departmental Instruction → Execution → Verification → Measurement → Learning.   node tests/growth/test_growth_lifecycle.mjs
import { emptyImprovements, sanitizeImprovements, startCheck, updateImprovement } from '../../lib/growthImprovements.mjs';
import * as L from '../../lib/growthLifecycle.mjs';
import { buildBusinessView } from '../../lib/growthDecisionCenter.mjs';
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 400))); } };
const DAY = 86400000, NOW = Date.parse('2026-12-06T20:00:00Z'), B = 'silk_road_voices', S = 'srv_studio';
const prop = (business, o = {}) => ({ key: `retention:${business}`, business, category: 'retention', priority: 1, problem: 'Viewers leave Long songs early', evidence: ['Half of viewers have left a Long song by 25% of its runtime.'], evidence_status: 'observed, cause not established', confidence: 'Medium', action: 'Change only the first 10 seconds of one upcoming Long.', why: 'Hypothesis: the opening may be the cause.', owner: 'Production', requires_approval: true, baseline: { metric: 'long_median_at25', value: 0.3, n: 5, label: 'Watch ratio at 25%' }, target: { metric: 'long_median_at25', value: 0.5, label: 'Watch ratio at 25%', rule: 'median at 25% of at least 0.5' }, review_days: 28, review_by: '2026-01-03', success: 'The median watch ratio at 25% reaches 0.5 on at least 3 Longs.', ...o });
let doc = emptyImprovements(B);
// 1 engineering proposals only from real problems
ok('a healthy collection produces no engineering proposal', L.engineeringProposals({ business: B, data: { data_through: '2026-12-04', last_ok_at: '2026-12-06T00:50:00Z', last_attempt: { ok: true }, quality: { ok: true, checks: [] }, format_check: { checked: 80, disagree: 5 } }, coverage: { total: 59, unclassified: 4 }, nowMs: NOW }).length === 0);
const bad = L.engineeringProposals({ business: B, data: { data_through: '2026-11-25', last_ok_at: '2026-11-26T00:00:00Z', last_attempt: { ok: false, at: '2026-12-06T00:50:00Z', error: 'quota' }, quality: { ok: false, checks: [{ ok: false, label: 'Per-video views add up', detail: 'off by 3%' }] }, format_check: { checked: 40, disagree: 8 } }, coverage: { total: 50, unclassified: 25 }, nowMs: NOW });
ok('stale data, a failed collection, a failing accuracy check, unreliable formats and unlinked videos each produce a real engineering proposal for THIS business', ['collect_stale', 'collect_failed', 'quality_failed', 'format_unreliable'].every((c) => bad.some((p) => p.category === c && p.dept === 'engineering' && p.key === `${c}:${B}`)) && bad.length === 5, bad.map((p) => p.category));
ok('department routing: data and format work → Engineering, ad settings → CEO, creative and publishing → VA', L.deptOf({ category: 'capture_metadata' }) === 'engineering' && L.deptOf({ category: 'economics' }) === 'ceo' && L.deptOf({ category: 'retention' }) === 'va' && L.deptOf({ category: 'publishing' }) === 'va');
// 2 which proposals become decisions
const exp1 = prop(B, { key: `thumbnail_test:${B}`, category: 'thumbnail_test', priority: 1, plan: { experiment: 'thumbnail_test', label: 'Thumbnail test', formats: ['long'] } }), exp2 = prop(B, { key: `title_test:${B}`, category: 'title_test', priority: 2, plan: { experiment: 'title_test', label: 'Title test' } });
let dd = L.decisionsFrom({ business: B, proposals: [exp1, exp2, prop(B)], doc, nowMs: NOW });
ok('only ONE experiment is offered at a time; a non-experiment decision may sit beside it', dd.proposals.filter((p) => p.plan).length === 1 && dd.proposals.length === 2, dd.proposals.map((p) => p.key));
ok('a proposal for the OTHER business is never offered', L.decisionsFrom({ business: B, proposals: [prop(S)], doc, nowMs: NOW }).proposals.length === 0);
// 3 open + decide
let r = L.openDecision(doc, exp1, { nowMs: NOW }); doc = r.doc; const it1 = r.item;
ok('opening a decision creates a proposed item with approval pending, a unique business reference and its department', it1.status === 'proposed' && it1.approval.status === 'pending' && it1.lc.ref === 'SRF-D0001' && it1.lc.dept === 'va' && it1.lc.decision.state === 'pending' && it1.requires_approval, it1.lc);
r = L.openDecision(doc, prop(B), { nowMs: NOW }); doc = r.doc; const it2 = r.item;
ok('the next reference is the next number; the other business has its own sequence', it2.lc.ref === 'SRF-D0002' && L.openDecision(emptyImprovements(S), prop(S), { nowMs: NOW }).item.lc.ref === 'SRE-D0001');
ok('the same proposal cannot be opened twice (duplicate prevention)', L.openDecision(doc, exp1, { nowMs: NOW }).error === 'already_active');
r = L.decideItem(doc, it1.id, { decision: 'approve', note: 'go', nowMs: NOW }); doc = r.doc;
let a1 = doc.items.find((x) => x.id === it1.id);
ok('approve: status approved, approval and lifecycle decision recorded with who and when', a1.status === 'approved' && a1.approval.status === 'approved' && a1.lc.decision.state === 'approved' && a1.lc.decision.by === 'ceo' && a1.approval.note === 'go');
ok('a decided item cannot be decided again', L.decideItem(doc, it1.id, { decision: 'reject', nowMs: NOW }).error === 'already_decided');
{ const o = L.openDecision(emptyImprovements(B), prop(B, { review_by: '2026-12-07' }), { nowMs: NOW }); const a = L.decideItem(o.doc, o.item.id, { decision: 'approve', nowMs: NOW }).doc.items[0];
  const eng = L.openDecision(emptyImprovements(B), prop(B, { key: `collect_stale:${B}`, category: 'collect_stale', dept: 'engineering', review_by: '2026-12-07' }), { nowMs: NOW }); const e = L.decideItem(eng.doc, eng.item.id, { decision: 'approve', nowMs: NOW }).doc.items[0];
  ok('the review date follows the real cadence: a content change is reviewed no sooner than 3 weekly Longs plus 14 days of maturity after approval; an engineering item after 7 days', a.review_by === new Date(NOW + 35 * DAY).toISOString().slice(0, 10) && e.review_by === new Date(NOW + 7 * DAY).toISOString().slice(0, 10), [a.review_by, e.review_by]);
  const later = L.openDecision(emptyImprovements(B), prop(B, { review_by: '2027-03-01' }), { nowMs: NOW }); ok('a later date carried by the proposal is never shortened', L.decideItem(later.doc, later.item.id, { decision: 'approve', nowMs: NOW }).doc.items[0].review_by === '2027-03-01'); }
r = L.decideItem(doc, it2.id, { decision: 'reject', note: 'not now', nowMs: NOW }); doc = r.doc; const rej = doc.items.find((x) => x.id === it2.id);
ok('reject: status rejected, kept as permanent history with the reason', rej.status === 'rejected' && rej.lc.decision.state === 'rejected' && rej.approval.status === 'declined' && rej.history.some((h) => h.event === 'decision_reject'));
ok('a rejected proposal is NOT offered again without new evidence (the same suppression rule as a failed attempt) and is offered after 90 days', L.decisionsFrom({ business: B, proposals: [prop(B)], doc, nowMs: NOW + 30 * DAY }).proposals.length === 0 && !startCheck(doc, prop(B), NOW + 30 * DAY).ok && startCheck(doc, prop(B), NOW + 100 * DAY).ok && L.decisionsFrom({ business: B, proposals: [prop(B)], doc, nowMs: NOW + 100 * DAY }).proposals.length === 1);
ok('...or when its measure has moved by 25% or more', startCheck(doc, prop(B, { baseline: { metric: 'long_median_at25', value: 0.45 } }), NOW + DAY).ok === true);
{ const ex = prop(B, { key: `thumbnail_test:${B}`, category: 'thumbnail_test', plan: { experiment: 'thumbnail_test', label: 'Thumbnail test' } }); let d = L.openDecision(emptyImprovements(B), ex, { nowMs: NOW }); const id = d.item.id;
  d = L.decideItem(d.doc, id, { decision: 'approve', nowMs: NOW }).doc; d = updateImprovement(d, id, { status: 'in_progress' }, { by: 'ceo', nowMs: NOW }).doc; d = updateImprovement(d, id, { status: 'abandoned' }, { by: 'ceo', nowMs: NOW }).doc;
  ok('a STOPPED experiment is not restarted or re-offered on its own (no restart of existing experiments)', !startCheck(d, ex, NOW + 30 * DAY).ok && startCheck(d, ex, NOW + 30 * DAY).reason === 'previously_stopped' && L.decisionsFrom({ business: B, proposals: [ex], doc: d, nowMs: NOW + 30 * DAY }).proposals.length === 0);
  ok('...but a stopped experiment may be proposed again after 90 days, or when its measure has moved by 25%, as a fresh CEO decision', startCheck(d, ex, NOW + 100 * DAY).ok && startCheck(d, { ...ex, baseline: { metric: 'long_median_at25', value: 0.45 } }, NOW + DAY).ok); }
const pr3 = prop(B, { key: `audience:${B}`, category: 'audience', problem: 'Few viewers subscribe' }); r = L.openDecision(doc, pr3, { nowMs: NOW }); doc = r.doc;
r = L.decideItem(doc, r.item.id, { decision: 'defer', note: 'after the holiday', until: '2026-12-20', nowMs: NOW }); doc = r.doc; const df = doc.items.find((x) => x.key === `audience:${B}`);
ok('defer: status deferred with a return date; it is not asked again before that date', df.status === 'deferred' && df.lc.decision.until === '2026-12-20' && L.decisionsFrom({ business: B, proposals: [pr3], doc, nowMs: NOW + 2 * DAY }).proposals.length === 0);
ok('a deferral is capped at 90 days and defaults to 14', L.decideItem(L.openDecision(emptyImprovements(B), pr3, { nowMs: NOW }).doc, L.openDecision(emptyImprovements(B), pr3, { nowMs: NOW }).item.id, { decision: 'defer', until: '2030-01-01', nowMs: NOW }).item.lc.decision.until === new Date(NOW + 90 * DAY).toISOString().slice(0, 10));
const rv = L.reviveDeferred(doc, Date.parse('2026-12-21T00:00:00Z'));
ok('after its date a deferred item comes back as proposed, once, with the history kept', rv.changed && rv.doc.items.find((x) => x.key === `audience:${B}`).status === 'proposed' && rv.doc.items.find((x) => x.key === `audience:${B}`).history.some((h) => h.event === 'defer_ended') && !L.reviveDeferred(rv.doc, Date.parse('2026-12-22T00:00:00Z')).changed);
// 4 routing
const brief = L.vaBriefContent(a1, B); const text = brief.instructions.general;
ok('the VA instruction carries the unique reference, acceptance criteria, affected content, measurement plan and how to report', /^\[SRF-D0001\]/.test(brief.title) && /REFERENCE: SRF-D0001/.test(text) && /ACCEPTANCE CRITERIA/.test(text) && /AFFECTED CONTENT: Long songs/.test(text) && /MEASUREMENT PLAN/.test(text) && /VIDEOS: <11-character id>/.test(text) && /CHANGED:/.test(text) && /Silk Road Voices only/.test(text) && !/SRV Studio/.test(text), text.slice(0, 300));
ok('an engineering decision creates an engineering work item that SAYS it is not dispatched', (() => { const e = L.engineeringRecord({ lc: { ref: 'SRF-D0009' } }, B, NOW); return e.kind === 'engineering_item' && e.id === 'ENG-SRF-D0009' && /Nothing is dispatched automatically/.test(e.note) && /Claude Code works on it only when the CEO Adviser relays it/.test(e.note); })());
r = L.attachInstruction(doc, it1.id, { kind: 'va_brief', id: 'brf_test0001', version: 1 }, NOW); doc = r.doc; a1 = doc.items.find((x) => x.id === it1.id);
ok('the instruction is attached once, to an approved item, and a second attachment is refused (no duplicate instruction)', a1.lc.instruction.id === 'brf_test0001' && L.attachInstruction(doc, it1.id, { kind: 'va_brief', id: 'brf_test0002' }, NOW).error === 'instruction_exists' && L.attachInstruction(doc, it2.id, { kind: 'va_brief', id: 'brf_x' }, NOW).error === 'not_approved');
// 5 execution (the VA's reports on its Task Center instruction)
const bd = (reports, withdrawn = false) => ({ briefs: [{ id: 'brf_test0001', withdrawn, reports }] });
let s1 = L.syncFromBriefs(doc, bd([{ version: 1, state: 'in_progress', at: '2026-12-07T10:00:00Z', note: '' }]), NOW);
ok('the VA starting its instruction moves the item to in progress', s1.changed && s1.doc.items.find((x) => x.id === it1.id).status === 'in_progress' && s1.doc.items.find((x) => x.id === it1.id).lc.execution.state === 'in_progress');
ok('syncing the same report again changes nothing', !L.syncFromBriefs(s1.doc, bd([{ version: 1, state: 'in_progress', at: '2026-12-07T10:00:00Z', note: '' }]), NOW).changed);
const s2 = L.syncFromBriefs(s1.doc, bd([{ version: 1, state: 'in_progress', at: '2026-12-07T10:00:00Z', note: '' }, { version: 1, state: 'blocked', at: '2026-12-08T10:00:00Z', note: 'Suno allowance exhausted' }]), NOW);
ok('a blocked report is shown with its reason and does not complete anything', s2.doc.items.find((x) => x.id === it1.id).lc.execution.state === 'blocked' && s2.doc.items.find((x) => x.id === it1.id).status === 'in_progress');
const done = [{ version: 1, state: 'completed', at: '2026-12-20T10:00:00Z', note: 'VIDEOS: AAAAAAAAAAA, BBBBBBBBBBB, AAAAAAAAAAA\nCHANGED: shorter opening visual on both' }];
const s3 = L.syncFromBriefs(s2.doc, bd([...(bd([]).briefs[0].reports), ...done]), NOW); const x3 = s3.doc.items.find((x) => x.id === it1.id);
ok('a completed report records the affected video ids (de-duplicated), what changed and moves the item to measuring with verification pending', x3.status === 'measuring' && x3.lc.execution.state === 'completed' && x3.lc.execution.video_ids.join() === 'AAAAAAAAAAA,BBBBBBBBBBB' && /shorter opening/.test(x3.lc.execution.changes) && x3.lc.verification.state === 'pending', x3.lc.execution);
ok('a cancelled instruction abandons the item and says so', L.syncFromBriefs(s1.doc, bd([], true), NOW).doc.items.find((x) => x.id === it1.id).status === 'abandoned');
// 6 verification
const v1 = L.verifyExecutions(s3.doc, ['AAAAAAAAAAA', 'BBBBBBBBBBB', 'CCCCCCCCCCC'], NOW).doc.items.find((x) => x.id === it1.id);
ok('verification: every named video must be on THIS business\'s channel', v1.lc.verification.state === 'verified');
ok('a video id that is not on the channel (e.g. the other business\'s video) fails verification', L.verifyExecutions(s3.doc, ['AAAAAAAAAAA'], NOW).doc.items.find((x) => x.id === it1.id).lc.verification.state === 'failed');
ok('an unreadable catalog is never judged', !L.verifyExecutions(s3.doc, [], NOW).changed);
{ const failedDoc = L.verifyExecutions(s3.doc, ['AAAAAAAAAAA'], NOW).doc; const again = L.verifyExecutions(failedDoc, ['AAAAAAAAAAA'], NOW + 1000);
  ok('an unchanged failed verification is not re-recorded (no history churn)', !again.changed);
  const fixed = L.verifyExecutions(failedDoc, ['AAAAAAAAAAA', 'BBBBBBBBBBB', 'CCCCCCCCCCC'], NOW + DAY).doc.items.find((x) => x.id === it1.id);
  ok('a failed verification is re-checked and passes once the catalog has the video (the catalog can lag the upload)', fixed.lc.verification.state === 'verified'); }
// 7 measurement and learning
const withVer = L.verifyExecutions(s3.doc, ['AAAAAAAAAAA', 'BBBBBBBBBBB'], NOW).doc; const m0 = withVer.items.find((x) => x.id === it1.id);
const T20 = Date.parse('2027-01-05T00:00:00Z');
ok('measuring: affected videos younger than 14 days → awaiting sufficient data (never a result)', L.measureItem(m0, { long_median_at25: { value: 0.6, n: 5 } }, { nowMs: Date.parse('2026-12-24T00:00:00Z'), publishedAt: { AAAAAAAAAAA: '2026-12-20T00:00:00Z', BBBBBBBBBBB: '2026-12-20T00:00:00Z' } }).class === 'awaiting_data');
ok('...an unknown publication date is also awaiting data', L.measureItem(m0, { long_median_at25: { value: 0.6, n: 5 } }, { nowMs: T20, publishedAt: {} }).class === 'awaiting_data');
const pubd = { AAAAAAAAAAA: '2026-12-20T00:00:00Z', BBBBBBBBBBB: '2026-12-21T00:00:00Z' };
ok('...before the review date → awaiting data', L.measureItem({ ...m0, review_by: '2027-02-01' }, { long_median_at25: { value: 0.6, n: 5 } }, { nowMs: T20, publishedAt: pubd }).class === 'awaiting_data');
ok('...a sample that is too small → awaiting data', L.measureItem({ ...m0, review_by: '2027-01-01' }, { long_median_at25: { value: 0.6, n: 1 } }, { nowMs: T20, publishedAt: pubd }).class === 'awaiting_data');
const succ = L.measureItem({ ...m0, review_by: '2027-01-01' }, { long_median_at25: { value: 0.6, n: 5 } }, { nowMs: T20, publishedAt: pubd }), fail1 = L.measureItem({ ...m0, review_by: '2027-01-01' }, { long_median_at25: { value: 0.28, n: 5 } }, { nowMs: T20, publishedAt: pubd }), inc = L.measureItem({ ...m0, review_by: '2027-01-01' }, { long_median_at25: { value: 0.4, n: 5 } }, { nowMs: T20, publishedAt: pubd });
ok('the three conclusive classes: reached the target → successful; no better than the baseline → unsuccessful; better but short of the target → inconclusive', succ.class === 'successful' && fail1.class === 'unsuccessful' && inc.class === 'inconclusive', [succ, fail1, inc]);
const toMeasure = (m) => L.applyMeasurement(withVer, it1.id, m, T20);
const aw = toMeasure({ class: 'awaiting_data', detail: 'too young', n: 0 });
ok('awaiting data keeps the item measuring and records no result', aw.item.status === 'measuring' && !aw.item.result && aw.item.lc.measurement.class === 'awaiting_data');
const okR = toMeasure(succ);
ok('successful: completed with the result, a permanent learning and a business knowledge entry ("works")', okR.item.status === 'completed' && okR.item.result.outcome === 'successful' && okR.item.lc.learning.permanent === true && okR.doc.knowledge.some((k) => k.kind === 'works' && k.ref === 'SRF-D0001'));
const bad2 = toMeasure(fail1);
ok('unsuccessful: completed, recorded as "do not repeat blindly", an "avoid" knowledge entry, and the same proposal is suppressed afterwards', bad2.item.result.outcome === 'unsuccessful' && /Do not repeat blindly/.test(bad2.item.lc.learning.text) && !bad2.item.lc.learning.permanent && bad2.doc.knowledge.some((k) => k.kind === 'avoid') && !startCheck(bad2.doc, exp1, T20 + DAY).ok);
const inc2 = toMeasure(inc);
ok('inconclusive: recorded as inconclusive, NEVER promoted to knowledge', inc2.item.result.outcome === 'inconclusive' && !inc2.item.lc.learning.permanent && inc2.doc.knowledge.length === 0 && /Not treated as success/.test(inc2.item.lc.learning.text));
// 8 the homepage view
const card = { state: 'ok', reason: null, view: { state: 'ok', assessment: 'ok', status: { code: 'declining', word: 'Declining' }, freshness: { stale: false }, working: ['Nothing proven yet: too early to name what works.'], not_working: ['Early signal: wide thumbnails get 1.5× fewer views a day'], changes: [{ text: 'Test one thumbnail design alone', kind: 'experiment' }] }, split: { verifiable: true, paid_share_pct: 74 } };
const V = buildBusinessView({ business: B, card, doc, proposals: [exp1, prop(B, { key: `publishing:${B}`, category: 'publishing', problem: 'Upload pace changed' })], nowMs: NOW });
ok('the view has the seven parts in business language', V.name === 'Silk Road Voices' && V.health.level === 'attention' && /Fewer people/.test(V.health.why) && /paid advertising/.test(V.health.why) && Array.isArray(V.working) && Array.isArray(V.not_working) && Array.isArray(V.change) && Array.isArray(V.decisions) && Array.isArray(V.executing) && Array.isArray(V.results) && 'none_needed' in V);
ok('"nothing proven yet" placeholders are not shown as findings; an early signal is labelled as one', V.working.length === 0 && V.not_working[0].kind === 'early_signal');
{ const c2 = { ...card, view: { ...card.view, changes: [{ id: 'thumbnail_test', text: 'Test thumbnail text', kind: 'experiment' }, { id: 'title_test', text: 'Test title order', kind: 'experiment' }, { id: 'capture_metadata', text: 'Record the missing fields', kind: 'correction' }] } };
  const tt = prop(B, { key: `title_test:${B}`, category: 'title_test', plan: { experiment: 'title_test', label: 'Title test' } });
  const V2 = buildBusinessView({ business: B, card: c2, doc: emptyImprovements(B), proposals: [tt], nowMs: NOW });
  ok('"what needs to change" lists a test only if it is on the decision list (a stopped or suppressed test is not presented as needed); corrections stay', V2.change.length === 2 && V2.change.some((x) => /title order/.test(x.text)) && V2.change.some((x) => /missing fields/.test(x.text)) && !V2.change.some((x) => /thumbnail/.test(x.text)), V2.change); }
const dcs = V.decisions[0];
ok('every decision carries problem, evidence, recommendation, why, benefit, confidence, limitations, department, success measure, review date and Approve/Reject/Defer', dcs && ['title', 'problem', 'evidence', 'recommendation', 'why', 'benefit', 'confidence', 'limitations', 'dept_label', 'measure', 'review_text'].every((k) => dcs[k] !== undefined && dcs[k] !== '') && dcs.actions.join() === 'approve,reject,defer', dcs);
ok('items being executed are listed with department and state; completed results with the learning; rejected ones kept as history', V.executing.some((e) => e.ref === 'SRF-D0001' && /VA/.test(e.dept_label)) && V.rejected.some((x) => x.ref === 'SRF-D0002'));
const Vdone = buildBusinessView({ business: B, card, doc: okR.doc, proposals: [], nowMs: T20 });
ok('a completed result shows its class and permanent learning', Vdone.results[0].outcome === 'successful' && Vdone.results[0].permanent === true && Vdone.knowledge.length === 1);
ok('with nothing to decide it says so plainly (and why)', Vdone.none_needed && /No decision is needed/.test(Vdone.none_text) && buildBusinessView({ business: B, card: { state: 'unavailable', reason: 'Collection has not run.' }, doc: emptyImprovements(B), proposals: [], nowMs: NOW }).none_text.includes('not yet enough data'));
{ const d0 = emptyImprovements(B); const o = L.openDecision(d0, exp1, { nowMs: NOW }); const run = L.decideItem(o.doc, o.item.id, { decision: 'approve', nowMs: NOW }).doc;
  const next = L.decisionsFrom({ business: B, proposals: [exp2], doc: run, nowMs: NOW });
  ok('while a test is running a second experiment is not offered', next.proposals.length === 0 && next.overlap && next.overlap.ref === o.item.lc.ref, next);
  const vw = buildBusinessView({ business: B, card: null, doc: run, proposals: [exp2], nowMs: NOW });
  ok('...and the view says no decision is needed because a test is running', vw.none_needed && /test is running/.test(vw.none_text), vw.none_text); }
const run1 = (() => { const o = L.openDecision(emptyImprovements(B), exp1, { nowMs: NOW }); const d1 = L.decideItem(o.doc, o.item.id, { decision: 'approve', nowMs: NOW }); return d1.doc; })();
const Vrun = buildBusinessView({ business: B, card, doc: run1, proposals: [exp2], nowMs: NOW });
ok('...overlap guard', Vrun.decisions.length === 0 && Vrun.overlap && /a test is running/.test(Vrun.none_text) && Vrun.executing.length === 1);
ok('isolation: the view refuses another business\'s document, and nothing of another business leaks into references or text', (() => { try { buildBusinessView({ business: S, card, doc, proposals: [], nowMs: NOW }); return false; } catch (e) { return /isolation violation/.test(e.message); } })() && !JSON.stringify(V).includes('SRE-'));
ok('the sanitizer keeps the lifecycle record and drops anything malformed', sanitizeImprovements(JSON.stringify({ ...doc, items: [{ ...doc.items[0], lc: { ref: 'bad', dept: 'nonsense', decision: { state: 'x' }, execution: { video_ids: ['no', 'AAAAAAAAAAA'] } } }] }), B).items[0].lc.dept === 'va');
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
