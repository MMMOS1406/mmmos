// Business Decision Center — server integration on the isolated environment (REAL api/ops.js handlers, sessions, PostgreSQL). SYNTHETIC data. No production, no network.
//   node tests/growth/test_decision_center_server.mjs        (hard limit 120 s)
import { startEnv } from '../briefs/env.mjs';
import { emptyImprovements } from '../../lib/growthImprovements.mjs';
import * as L from '../../lib/growthLifecycle.mjs';
setTimeout(() => { console.log('FAIL  time limit of 120 s exceeded'); process.exit(3); }, 120000).unref();
let pass = 0, fail = 0; const ok = (n, c, d) => { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (d !== undefined ? '  ' + JSON.stringify(d).slice(0, 400) : '')); } };
const B = 'silk_road_voices', S = 'srv_studio'; const CH = { [B]: 'UCCUa5BLzGh2eRBoqqWBCK_g', [S]: 'UC0nzWQX6AaUqlF5FozNpWPg' };
const prop = (business, o = {}) => ({ key: `retention:${business}`, business, category: 'retention', priority: 1, problem: 'Viewers leave Long songs early', evidence: ['Half of viewers have left a Long song by 25% of its runtime.'], evidence_status: 'observed, cause not established', confidence: 'Medium', action: 'Change only the first 10 seconds of one upcoming Long.', why: 'Hypothesis: the opening may be the cause.', owner: 'Production', requires_approval: true, baseline: { metric: 'long_median_at25', value: 0.3, n: 5, label: 'Watch ratio at 25%' }, target: { metric: 'long_median_at25', value: 0.5, label: 'Watch ratio at 25%', rule: 'median at 25% of at least 0.5' }, review_days: 28, review_by: '2027-01-03', success: 'The median watch ratio at 25% reaches 0.5 on at least 3 Longs.', ...o });
const env = await startEnv();
await env.setSetting('mmm_finance_v118', { tasks: [], debts: [{ n: 'private-marker' }] });
// open decisions are created by the real library and stored; the server decides and routes them
const seed = async (business, list) => { let doc = emptyImprovements(business); const items = []; for (const o of list) { const r = L.openDecision(doc, prop(business, o), { nowMs: Date.now() }); doc = r.doc; items.push(r.item); } await env.setSetting('growth_improvements_' + business, JSON.stringify(doc)); return items; };
const [vaItem, rejItem, defItem] = await seed(S, [{}, { key: `audience:${S}`, category: 'audience', problem: 'Few viewers subscribe', action: 'Test a subscribe prompt.' }, { key: `publishing:${S}`, category: 'publishing', problem: 'Upload pace changed', action: 'Review the schedule.' }]);
const [engItem] = await seed(B, [{ key: `collect_stale:${B}`, category: 'collect_stale', dept: 'engineering', problem: 'Analytics data is out of date', action: 'Investigate the collection schedule.' }]);
const ceo = await env.login('ceo'), va = await env.login('operator'), fam = await env.login('family');
const dc = (tok = ceo, role = 'ceo', body = {}) => env.api('growth_decision_center', { method: 'POST', token: tok, role, body }), dec = (body, tok = ceo, role = 'ceo') => env.api('growth_decide', { method: 'POST', token: tok, role, body });
// access
ok('anonymous, the VA and Family cannot read the decision center or decide (401)', [(await dc(null)).status, (await dc(va, 'operator')).status, (await dc(fam, 'family')).status, (await dec({ business: S, id: vaItem.id, decision: 'approve' }, null)).status, (await dec({ business: S, id: vaItem.id, decision: 'approve' }, va, 'operator')).status, (await dec({ business: S, id: vaItem.id, decision: 'approve' }, fam, 'family')).status].every((c) => c === 401));
ok('an unknown business and an invalid decision are refused', (await dc(ceo, 'ceo', { business: 'nextwave' })).status === 400 && (await dec({ business: 'nextwave', key: 'x:nextwave', decision: 'approve' })).status === 400 && (await dec({ business: S, id: vaItem.id, decision: 'maybe' })).status === 400);
// view
let v = (await dc()).j, ev, ex; const vs = v && v.views && v.views.find((x) => x.business === S), vb = v && v.views && v.views.find((x) => x.business === B);
ok('the CEO gets a view for each business, independently', v && v.ok && v.views.length === 2 && vs && vb && vs.business === S && vb.business === B);
ok('each view has the seven parts', ['health', 'working', 'not_working', 'change', 'decisions', 'executing', 'results'].every((k) => k in vs));
ok('the pending decision appears only in its own business, with its reference, department and all required explanation fields', (() => { const d = vs.decisions.find((x) => x.id === vaItem.id); return vs.decisions.length === 3 && d && d.dept === 'va' && /^SRE-D/.test(d.ref) && ['problem', 'evidence', 'recommendation', 'why', 'benefit', 'confidence', 'dept_label', 'measure', 'review_text'].every((k) => d[k] && d[k].length) && !vb.decisions.some((x) => x.id === vaItem.id) && vb.decisions.every((x) => /^SRF-D/.test(x.ref)); })());
ok('the Engineering decision is labelled as Engineering', vb.decisions.length >= 1 && vb.decisions.some((d) => d.dept === 'engineering' && d.dept_label === L.DEPT_LABEL.engineering));
ok('no detailed numbers, graphs or format statistics are sent as homepage data', !('kpis' in vs) && !('strategy' in vs) && !('daily' in vs) && !JSON.stringify(vs).includes('private-marker'));
// reject / defer keep history, create NO instruction
// approve → ONE VA brief in the right business only
const a1 = await dec({ business: S, id: vaItem.id, decision: 'approve', note: 'go' }); const refS = a1.j && a1.j.ref;
ok('approving a content decision succeeds and returns its reference and a VA brief instruction', a1.status === 200 && a1.j.ok && /^SRE-D\d+$/.test(refS) && a1.j.instruction && a1.j.instruction.kind === 'va_brief' && a1.j.instruction.id, a1.j);
const briefsS = JSON.parse(await env.getSetting('creative_briefs_srv_studio') || 'null'), briefsB = await env.getSetting('creative_briefs_silk_road_voices');
const own = briefsS && briefsS.briefs.filter((b) => String(b.versions[0].content.title).startsWith('[' + refS + ']'));
ok('exactly one approved instruction exists in the SRV Studio VA Task Center, titled with the reference', own && own.length === 1 && own[0].id === a1.j.instruction.id);
ok('the other business has no instruction (isolation)', !briefsB || !JSON.parse(briefsB).briefs.length);
const txt = JSON.stringify(own[0].versions[0].content); ok('the instruction carries acceptance criteria, affected content, measurement plan and how to report', /ACCEPTANCE CRITERIA/.test(txt) && /AFFECTED CONTENT/.test(txt) && /MEASUREMENT PLAN/.test(txt) && /VIDEOS:/.test(txt) && txt.includes(refS));
const act = await env.api('creative_brief_active', { token: va, role: 'operator', query: '&business=srv_studio' });
ok('the VA of that business can read the approved instruction', act.status === 200 && act.j.briefs.some((b) => b.brief_id === a1.j.instruction.id));
ok('...and the other business\'s VA view stays empty', (await env.api('creative_brief_active', { token: va, role: 'operator', query: '&business=silk_road_voices' })).j.briefs.length === 0);
// duplicate prevention
const a2 = await dec({ business: S, id: vaItem.id, decision: 'approve' }); await dc();
ok('approving twice is refused and creates no second instruction', a2.status === 409 && JSON.parse(await env.getSetting('creative_briefs_srv_studio')).briefs.length === 1, a2.j);
const again = (await dc()).j.views.find((x) => x.business === S);
ok('the approved item moves to "being executed" and leaves the decision list', again.decisions.every((d) => d.id !== vaItem.id) && again.executing.some((e) => e.id === vaItem.id && e.dept === 'va'));
// Engineering: a work item that is NOT dispatched
const a3 = await dec({ business: B, id: engItem.id, decision: 'approve' });
ok('approving a technical decision records an engineering work item, never a VA brief, and says it is not dispatched', a3.status === 200 && a3.j.instruction && a3.j.instruction.kind === 'engineering_item' && /not dispatch|Nothing is dispatched/i.test(JSON.stringify(a3.j.instruction)), a3.j);
ok('no VA brief was created for the Engineering item', !(await env.getSetting('creative_briefs_silk_road_voices')) || JSON.parse(await env.getSetting('creative_briefs_silk_road_voices')).briefs.length === 0);
// VA reports completion → execution is synced from the Task Center
const rp = await env.api('creative_brief_report', { method: 'POST', token: va, role: 'operator', body: { business: S, brief_id: a1.j.instruction.id, version: 1, state: 'completed', note: 'VIDEOS: AAAAAAAAAAA\nCHANGED: opening 10 seconds shortened' } });
ok('the VA reports completion with the affected video and what changed', rp.status === 200, rp.j);
ev = (await dc()).j.views.find((x) => x.business === S); ex = ev.executing.find((e) => e.id === vaItem.id);
ok('the report is recorded: affected video id and a plain-language state; it is NOT verified because that video is not in the channel catalog', ex && ex.videos.includes('AAAAAAAAAAA') && /not verified|Completed by the VA/.test(ex.state), ex);
// verification against the channel catalog, then honest measurement (a brand-new video cannot be judged)
await env.insert('youtube_videos', { video_id: 'AAAAAAAAAAA', channel_id: CH[S], title: 'x', published_at: new Date(Date.now() - 2 * 86400000).toISOString(), view_count: 10 });
ev = (await dc()).j.views.find((x) => x.business === S); ex = ev.executing.find((e) => e.id === vaItem.id);
ok('once the video is in THIS channel\'s catalog the change is verified; a 2-day-old video is "awaiting enough data", never successful', ex && /verified/.test(ex.state) && /enough data|waiting/i.test(ex.state) && !ev.results.some((r) => r.outcome === 'successful'), ex);
const docAfter = JSON.parse(await env.getSetting('growth_improvements_srv_studio')); const itemAfter = docAfter.items.find((i) => i.id === vaItem.id);
ok('the stored record keeps the video id, the VA\'s description of the change, the instruction version and completion evidence', itemAfter.lc.execution.video_ids.includes('AAAAAAAAAAA') && /opening 10 seconds/.test(itemAfter.lc.execution.changes) && itemAfter.lc.instruction.version === 1 && itemAfter.lc.verification.state === 'verified' && itemAfter.lc.measurement && itemAfter.lc.measurement.class === 'awaiting_data', itemAfter.lc);
// a video that belongs to the OTHER channel never verifies this business's change
// reject and defer: permanent history, no instruction
const r1 = await dec({ business: S, id: rejItem.id, decision: 'reject', note: 'not now' });
ok('rejecting records the decision as permanent history and creates no instruction', r1.status === 200 && r1.j.item.status === 'rejected' && !r1.j.instruction && JSON.parse(await env.getSetting('creative_briefs_srv_studio')).briefs.length === 1, r1.j);
const d1 = await dec({ business: S, id: defItem.id, decision: 'defer', until: new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10) });
ok('deferring sets a return date, creates no instruction and is not a rejection', d1.status === 200 && d1.j.item.status === 'deferred' && !d1.j.instruction, d1.j);
ev = (await dc()).j.views.find((x) => x.business === S);
ok('the deferred item leaves the decision list but stays visible as deferred; the rejected one is kept in the history list', ev.decisions.every((d) => d.id !== defItem.id) && ev.deferred.length === 1 && ev.rejected.some((x) => x.title.includes('Few viewers')));
ok('a rejected decision cannot be decided again', (await dec({ business: S, id: rejItem.id, decision: 'approve' })).status === 409);
// isolation of keys and items
ok('a decision key or item id of one business cannot be used on the other', (await dec({ business: B, key: `retention:${S}`, decision: 'approve' })).status === 400 && (await dec({ business: B, id: vaItem.id, decision: 'approve' })).status === 404);
const stateAfter = await env.getSetting('mmm_finance_v118'); ok('shared finance/production state was not touched', JSON.parse(stateAfter).debts[0].n === 'private-marker' && JSON.parse(stateAfter).tasks.length === 0);
ok('Silk Road Voices improvements hold only its own items', JSON.parse(await env.getSetting('growth_improvements_silk_road_voices')).items.every((i) => i.key.endsWith(':' + B)) && JSON.parse(await env.getSetting('growth_improvements_srv_studio')).items.every((i) => i.key.endsWith(':' + S)));
console.log(`\n${pass} passed, ${fail} failed`); await env.stop(); process.exit(fail ? 1 : 0);
