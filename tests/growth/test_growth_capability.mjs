// Data capability matrix: collected / pending verification / unavailable. SYNTHETIC documents.   node tests/growth/test_growth_capability.mjs
import { capabilityMatrix } from '../../lib/growthCapability.mjs';
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 300))); } };
const doc = { data_through: '2026-12-03', format_check: { checked: 80, disagree: 5 }, retention: { a: {}, b: {} }, videos: { rows: [{ id: 'x', paid_views: 0 }] },
  periods: [{ totals: { views: 1, engaged_views: 1, minutes: 1, avg_view_pct: 20, subs_gained: 1, subs_lost: 0 }, subscribed: [{}], traffic: [{}], geography: [{}], demographics: [{}], engagement: { likes: 1 } }] };
const full = capabilityMatrix({ business: 'srv_studio', data: doc, reach: { days: { '2026-11-01': [] } }, catalogCount: 20 }), st = (k, m = full) => m.items.find((i) => i.key === k).state;
ok('with complete stored data every collected metric is "collected"', ['views', 'engaged_views', 'organic_paid', 'watch_time', 'retention', 'subscribers', 'traffic', 'geography', 'demographics', 'engagement', 'impressions_ctr', 'publishing', 'format'].every((k) => st(k) === 'collected'));
ok('metrics the API documents but no live probe confirmed are "pending verification", never collected', ['search_terms', 'suggested_detail', 'playlists', 'returning_viewers'].every((k) => st(k) === 'pending'));
ok('metrics the platform does not offer are "unavailable" with a reason (never estimated)', ['shorts_swiped', 'end_screens', 'revenue', 'ad_spend', 'competitor_private', 'audio_listening'].every((k) => st(k) === 'unavailable' && full.items.find((i) => i.key === k).note.length > 20));
const empty = capabilityMatrix({ business: 'silk_road_voices', data: null, reach: null, catalogCount: 0 });
ok('with no stored data nothing is claimed as collected', empty.counts.collected === 0 && st('views', empty) === 'pending');
const noReach = capabilityMatrix({ business: 'srv_studio', data: doc, reach: { days: {} }, catalogCount: 5 });
ok('impressions/CTR is "collected" only when reach days exist', st('impressions_ctr', noReach) === 'pending' && st('impressions_ctr') === 'collected');
ok('counts add up to the number of metrics', full.counts.collected + full.counts.pending + full.counts.unavailable === full.items.length);
const old = { ...doc, periods: [{ to: '2026-11-18', totals: doc.periods[0].totals }, { ...doc.periods[0], to: '2026-12-05' }] };
ok('the NEWEST stored period decides what is collected, whatever the storage order (older periods lacked some sections)', st('engagement', capabilityMatrix({ business: 'srv_studio', data: old, reachDays: 3, catalogCount: 1 })) === 'collected' && st('engagement', capabilityMatrix({ business: 'srv_studio', data: { ...doc, periods: old.periods.slice().reverse() }, catalogCount: 1 })) === 'collected');
ok('reach days given as a count mark impressions/CTR as collected; zero or unknown does not', st('impressions_ctr', capabilityMatrix({ business: 'srv_studio', data: doc, reachDays: 38 })) === 'collected' && st('impressions_ctr', capabilityMatrix({ business: 'srv_studio', data: doc, reachDays: 0 })) === 'pending');
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
