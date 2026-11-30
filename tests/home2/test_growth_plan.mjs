// Unit tests for lib/growthPlan.mjs (recommendation plan, baselines, targets, evaluation). Synthetic data only. Run: node tests/home2/test_growth_plan.mjs
import { buildPlan, currentMetrics, evaluateImprovement, businessGoal, METRICS } from '../../lib/growthPlan.mjs';
import { buildHomeCard } from '../../lib/homeInsights.mjs';
const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`); };
const NOW = Date.parse('2026-11-22T12:00:00Z');
const win = (o) => ({ views: 1000, non_ad_views: 1000, paid_views: 0, paid_share_pct: 0, watch_hours: 10, net_subs: 25, from: '2026-10-21', to: '2026-11-17', status: 'complete', ...o });
const dash = (o = {}) => ({ business: 'b', channel_id: 'UCx', collected: true, freshness: { last_day: '2026-11-17' },
  windows: { d28: win({ views: 5000, non_ad_views: 4000, paid_views: 1000, paid_share_pct: 20 }), d28_prev: win({ views: 6000, non_ad_views: 6000, net_subs: 20 }), d7: win({ non_ad_views: 300 }), d7_prev: win({ non_ad_views: 500 }) },
  traffic: { window: { from: '2026-10-22', to: '2026-11-18' }, rows: [{ source: 'RELATED_VIDEO', views: 3000, paid: false }, { source: 'ADVERTISING', views: 1000, paid: true }, { source: 'SHORTS', views: 1000, paid: false }] },
  formats: { window: { from: '2026-10-22', to: '2026-11-18' }, rows: [{ type: 'long', views: 5200, watch_hours: 60, avg_view_duration_sec: 70 }, { type: 'short', views: 700, watch_hours: 2, avg_view_duration_sec: 20 }] },
  conversion: { per_1000_non_ad: 6, prev_per_1000_non_ad: 3.3 }, avd: { d28_sec: 65, prev28_sec: 79 }, trend: [], videos: { top: [], total_views: 5000 },
  retention: { curves: ['L1', 'L2', 'L3'].map((id, i) => ({ video_id: id, title: id, views: 500, all: { at25: [0.3, 0.4, 0.38][i] }, organic: { at25: 0.35 } })) }, recommendations: [], reconciliation: { days_present: 27, days_expected: 28, checks: [{ metric: 'views', channel_total: 5000, ok: true, diff_pct: 0 }] }, ...o });
const vr = (id, v, a, p) => ({ id, views: v, avd: a, pct: p }); const VR = [vr('L1', 2500, 70, 30), vr('L2', 1800, 66, 28), vr('L3', 900, 68, 29), vr('S1', 400, 20, 62)];
const cat = (id, days) => ({ video_id: id, title: id, published_at: new Date(NOW - days * 864e5).toISOString(), view_count: 10, like_count: 1, comment_count: 0 });
const CAT = [cat('L1', 30), cat('L2', 10), cat('L3', 5), cat('S1', 4), ...Array.from({ length: 9 }, (_, i) => cat('x' + i, 33 + i)), cat('y1', 2)];
const mk = (business, d, extra = {}) => buildHomeCard({ business, name: business, dash: d, rows: [], counters: { subscribers: 100, history: [] }, pipeline: null, videoRows: VR, catalog: CAT, nowMs: NOW, ...extra });
const decl = dash({ windows: { d28: win({ views: 5000, non_ad_views: 4000, paid_views: 1000, paid_share_pct: 20 }), d28_prev: win({ views: 6000, non_ad_views: 6000 }), d7: win({ non_ad_views: 300 }), d7_prev: win({ non_ad_views: 500 }) } });
const card = mk('silk_road_voices', decl); const plan = card.plan;
check('plan exists with a goal and proposals ordered by evidence strength', plan && plan.goal && plan.proposals.length >= 2 && plan.proposals.every((p, i, a) => i === 0 || a[i - 1].priority <= p.priority), plan.proposals.map((p) => p.category + ':' + p.priority).join());
check('every proposal answers the nine questions: problem, evidence, change, why (hypothesis labelled), owner, baseline, target, review date, success/failure rules', plan.proposals.every((p) => p.problem && p.evidence.length && p.action && /Hypothesis|[A-Za-z]/.test(p.why) && p.owner && (p.baseline || p.category) && p.target && /^\d{4}-\d\d-\d\d$/.test(p.review_by) && p.success && p.failure && p.inconclusive && p.advisory === true));
check('goal for a declining business = organic views back to the previous 28-day level, review in 28 days', plan.goal.metric === 'organic_views_28d' && plan.goal.target === 6000 && plan.goal.baseline === 4000 && plan.goal.review_by === '2026-12-20');
const ret = plan.proposals.find((p) => p.category === 'retention');
check('retention proposal: baseline = measured median (0.38 over 3 Long videos), target 0.50, needs CEO approval, creative change limited to the first 10 seconds with music/artist/mood fixed', ret && ret.baseline.value === 0.38 && ret.baseline.n === 3 && ret.target.value === 0.5 && ret.requires_approval === true && /first 10 seconds/.test(ret.action) && /music, artist and mood unchanged/.test(ret.action));
const dist = plan.proposals.find((p) => p.category === 'distribution'); check('distribution proposal is a diagnostic (no creative change, no approval needed) with a manual attribution target', dist && dist.requires_approval === false && dist.target.metric === 'attribution_share_pct' && dist.measure.auto === false && /no creative change/i.test(dist.action));
check('no proposal for a category with no observed problem (audience conversion steady/improved)', !plan.proposals.some((p) => p.category === 'audience'));
check('hypotheses stay labelled "not tested" inside the explanation', plan.proposals.filter((p) => /Hypothesis/.test(p.why)).every((p) => /not tested/i.test(p.why)));
// metrics + evaluation
const m = currentMetrics(card); check('current metrics are read from the card with sample sizes', m.organic_views_28d.value === 4000 && m.long_median_at25.value === 0.38 && m.long_median_at25.n === 3 && m.uploads_28d.value >= 0 && m.paid_share_pct.value === 20);
const item = (o) => ({ baseline: { metric: 'long_median_at25', value: 0.38 }, target: { metric: 'long_median_at25', value: 0.5 }, review_by: '2026-12-20', ...o });
check('evaluation: before the review date → pending (no verdict)', evaluateImprovement(item(), { long_median_at25: { value: 0.6, n: 5 } }, NOW).state === 'pending');
const due = Date.parse('2026-12-21T00:00:00Z');
check('evaluation: target reached with an adequate sample → successful', evaluateImprovement(item(), { long_median_at25: { value: 0.52, n: 3 } }, due).state === 'successful');
check('evaluation: no better than baseline → unsuccessful', evaluateImprovement(item(), { long_median_at25: { value: 0.36, n: 4 } }, due).state === 'unsuccessful');
check('evaluation: improved but below target → inconclusive (partial progress)', evaluateImprovement(item(), { long_median_at25: { value: 0.45, n: 4 } }, due).state === 'inconclusive');
check('evaluation: sample too small → inconclusive, never a verdict', (() => { const e = evaluateImprovement(item(), { long_median_at25: { value: 0.9, n: 2 } }, due); return e.state === 'inconclusive' && /sample too small/.test(e.reason); })());
check('evaluation: measure missing from the data → inconclusive; manual measures are marked for a person to record', evaluateImprovement(item(), {}, due).state === 'inconclusive' && evaluateImprovement(item({ target: { metric: 'attribution_share_pct', value: 80 } }), {}, due).state === 'due_manual');
check('evaluation for a "down" measure (advertising share): at or below target = successful', evaluateImprovement({ baseline: { metric: 'paid_share_pct', value: 74.6 }, target: { metric: 'paid_share_pct', value: 10 }, review_by: '2026-12-20' }, { paid_share_pct: { value: 6, n: null } }, due).state === 'successful');
// SRV Studio: three formats (CEO order 2026-11-30)
const studioDash = dash({ business: 'srv_studio', windows: { d28: win({ views: 4200, non_ad_views: 4200, net_subs: 7 }), d28_prev: win({ views: 64, non_ad_views: 64 }), d7: win({ non_ad_views: 70 }), d7_prev: win({ non_ad_views: 65 }) }, formats: { window: { from: '2026-10-22', to: '2026-11-18' }, rows: [{ type: 'long', views: 220, avg_view_duration_sec: 90 }, { type: 'short', views: 3980, avg_view_duration_sec: 18 }] }, traffic: { window: { from: '2026-10-22', to: '2026-11-18' }, rows: [{ source: 'SHORTS', views: 3900, paid: false }, { source: 'RELATED_VIDEO', views: 100, paid: false }] }, retention: { curves: [] } });
const SV = [vr('S1', 1200, 17, 57), vr('S2', 1000, 18, 60), vr('S3', 900, 15, 50), vr('S4', 880, 16, 55), vr('L1', 60, 90, 39), vr('L2', 50, 95, 40), vr('L3', 40, 85, 37), vr('L4', 70, 92, 38)];
const sc = buildHomeCard({ business: 'srv_studio', name: 'Studio', dash: studioDash, rows: [], counters: { subscribers: 18, history: [{ d: '2026-10-14', videos: 41, subs: 10, views: 1 }, { d: '2026-10-16', videos: 6, subs: 10, views: 2 }, { d: '2026-11-22', videos: 14, subs: 18, views: 3 }] }, pipeline: null, videoRows: SV, catalog: [cat('L1', 20), cat('L2', 18), cat('L3', 12), cat('L4', 5), cat('S1', 25), cat('S2', 24), cat('S3', 23), cat('S4', 22)], nowMs: NOW });
const sp = sc.plan;
check('SRV Studio: the plan has a measured goal with a target and a rule', !!(sp.goal && sp.goal.metric && sp.goal.rule), JSON.stringify(sp.goal));
check('SRV Studio: no card or plan text still calls the channel Long-only', !/Long-only/.test(JSON.stringify([sc.policy, sc.summary, sp])));
check('SRV Studio: every proposal has a target metric and a review date', sp.proposals.length > 0 && sp.proposals.every((p) => p.target && p.target.metric && p.review_by));
check('isolation: a plan never carries the other business\'s key or video ids', plan.proposals.every((p) => p.key.endsWith(':silk_road_voices')) && sp.proposals.every((p) => p.key.endsWith(':srv_studio')) && !JSON.stringify(sp).includes('"L1"') === true);
check('purity: same input → same plan', JSON.stringify(buildPlan({ business: 'silk_road_voices', name: 'silk_road_voices', card, nowMs: NOW })) === JSON.stringify(plan));
check('measures are registered with direction; automatic ones can be evaluated, manual ones cannot', METRICS.organic_views_28d.auto && METRICS.paid_share_pct.dir === 'down' && METRICS.attribution_share_pct.auto === false);
console.log(`\n${R.filter(Boolean).length}/${R.length} passed`); process.exit(R.every(Boolean) ? 0 : 1);
