// Production recommendation (CEO order 2026-12-07): what each business's card recommends, why the old selection recommended a Mix and a new Long,
// the duplicate-Mix reconciliation and the Long-public dependency. PURE rules, SYNTHETIC records shaped like the live ones.   node tests/srv/test_production_recommend.mjs
import '../../public/cadence.js'; import { duplicateMixTasks, planMusicTasks, stateChange, hasWork } from '../../lib/srvMusicCadence.mjs';
const C = globalThis.MMMCadence; let pass = 0, fail = 0; const ok = (n, c, d) => { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (d !== undefined ? '  ' + JSON.stringify(d).slice(0, 300) : '')); } };
const NOW = new Date(2026, 11, 7, 12), nowMs = NOW.getTime(), ctx = { now: NOW }, DONE_AT = new Date(nowMs - 86400000).toISOString();
const T = (id, engine, f, o = {}) => ({ id, engine, contentType: f[0].toUpperCase() + f.slice(1), contentFormat: f, cadenceFormat: f, isLong: f === 'long', status: 'assigned', autoCreated: true, name: engine + ' ' + f + ' #' + id, createdAt: nowMs - 86400000, ...o });
const F = 'SRV Farsi', E = 'SRV English';
// the live shape of 2026-12-07: scheduled (not public) Longs with their Shorts waiting, a ready new Long, and the December Mix both done and duplicated
const live = () => [
  T(242, F, 'mix', { status: 'done', cadencePeriod: '2026-12', isMix: true, updatedAt: DONE_AT }), T(250, F, 'mix', { cadencePeriod: '2026-12', isMix: true, assignmentReason: '[requested] from task 246' }),
  T(245, F, 'long', { status: 'done', cadencePeriod: '2026-W50', queueCycle: '2026-W50', updatedAt: DONE_AT }), T(246, F, 'short', { cadencePeriod: '2026-W50', queueCycle: '2026-W50', cadenceShortOfTask: 245 }),
  T(253, F, 'long', { cadencePeriod: '2026-W51', queueCycle: '2026-W51' }), T(254, F, 'short', { cadencePeriod: '2026-W51', queueCycle: '2026-W51', cadenceShortOfTask: 253 }),
  T(248, E, 'mix', { status: 'done', cadencePeriod: '2026-12', queueCycle: '2026-W49', srvMixTask: true, updatedAt: DONE_AT }),
  T(243, E, 'long', { status: 'done', cadencePeriod: '2026-W50', queueCycle: '2026-W50', updatedAt: DONE_AT }), T(244, E, 'short', { cadencePeriod: '2026-W50', queueCycle: '2026-W50', cadenceShortOfTask: 243 }),
  T(251, E, 'long', { cadencePeriod: '2026-W51', queueCycle: '2026-W51' }), T(252, E, 'short', { cadencePeriod: '2026-W51', queueCycle: '2026-W51', cadenceShortOfTask: 251 }),
];
// 1 the cause: the old selection offered ready work first
const tasks = live();
ok('CAUSE: the previous rule (first READY task) offered the December Mix #250 for Silk Road Voices and the new Long #251 for SRV Studio', C.nextActionable(tasks, F, ctx).id === 250 && C.nextActionable(tasks, E, ctx).id === 251);
ok('...because the Shorts of the scheduled (not public) Longs are correctly waiting', C.standing(tasks.find((t) => t.id === 246), tasks, ctx).state === 'deferred' && /not public yet|may not be public/.test(C.standing(tasks.find((t) => t.id === 244), tasks, ctx).why));
// 2 the Mix duplicate
const dup = duplicateMixTasks(tasks);
ok('the second December Mix task (#250) is a duplicate of the finished Mix #242; nothing of SRV Studio is touched', dup.length === 1 && dup[0].engine === F && dup[0].id === 250 && dup[0].of === 242 && dup[0].month === '2026-12', dup);
const plan = planMusicTasks({ state: { tasks }, packages: [], studioShortsOn: true, studioMixOn: true, farsiMixOn: true, nowMs });
const change = stateChange({ tasks }, plan), after = change.next.tasks;
const t250 = after.find((t) => t.id === 250 && t.engine === F);
ok('the duplicate is CANCELLED with the reason and a pointer, not deleted; every other task is unchanged', hasWork(plan) && t250 && t250.status === 'cancelled' && !!t250.cancelledAt && t250.mixDuplicateOf === 242 && /already covered by task #242/.test(t250.cancelReason) && after.length === tasks.length + plan.create.length && tasks.filter((t) => t.id !== 250).every((t) => JSON.stringify(after.find((x) => x.id === t.id && x.engine === t.engine)) === JSON.stringify(t) || t.reviewStatus), after.length);
ok('a cancelled duplicate does not count as the month\'s Mix and is not created again', !plan.create.some((s) => s.format === 'mix'));
// 3 the recommendation
const fixed = after;
const rF = C.recommended(fixed, F, ctx), rE = C.recommended(fixed, E, ctx);
ok('Silk Road Voices recommends the Short of Long #245, waiting for that Long to become public', rF.task.id === 246 && rF.state === 'deferred' && rF.on === 245, rF);
ok('SRV Studio recommends the Short of Long #243, waiting', rE.task.id === 244 && rE.state === 'deferred' && rE.on === 243, rE);
ok('the other valid work is still there to choose (new Longs, Shorts of them) but is not the recommendation', fixed.filter((t) => t.engine === F && C.isOpen(t)).map((t) => t.id).join() === '246,253,254' && !C.isCancelled(fixed.find((t) => t.id === 253)));
// 4 the Long becomes public
const pub = (L, extra) => fixed.map((t) => (t.id === L ? { ...t, ...extra } : t));
const confirmed = pub(245, { publicConfirmed: true });
ok('a Long confirmed public makes its Short eligible, and it stays the recommendation', C.standing(confirmed.find((t) => t.id === 246), confirmed, ctx).state === 'actionable' && C.recommended(confirmed, F, ctx).task.id === 246 && C.recommended(confirmed, F, ctx).state === 'actionable');
const sched = pub(245, { publicAt: new Date(nowMs + 3 * 86400000).toISOString() });
const sw = C.recommended(sched, F, ctx);
ok('a Long scheduled for later leaves the Short waiting and records when', sw.state === 'deferred' && sw.next === new Date(nowMs + 3 * 86400000).toISOString());
const past = pub(245, { publicAt: new Date(nowMs - 3600000).toISOString() });
ok('a scheduled time that has passed makes the Short eligible', C.recommended(past, F, ctx).state === 'actionable');
const unfinished = fixed.map((t) => (t.id === 245 ? { ...t, status: 'in_progress' } : t));
ok('a Short whose Long is not even finished waits for the Long, and the Long is the recommendation', C.recommended(unfinished, F, ctx).task.id === 245);
const oldLong = pub(245, { updatedAt: new Date(nowMs - 20 * 86400000).toISOString() });
ok('with no public date recorded, a Long finished more than 14 days ago is taken as public (existing rule, unchanged)', C.recommended(oldLong, F, ctx).state === 'actionable');
// 5 the monthly Mix stays separate from the weekly Long→Short sequence
const withNextMix = fixed.concat([T(300, F, 'mix', { cadencePeriod: '2027-01', queueCycle: '2027-W04' })]);
ok('the monthly Mix does not replace the weekly Short while the week is unfinished', C.recommended(withNextMix, F, ctx).task.id === 246 && duplicateMixTasks(withNextMix).length === 0);
// 6 duplicate rules
ok('two OPEN Mix tasks for one month: the older is kept, the newer is the duplicate', (() => { const d = duplicateMixTasks([T(1, F, 'mix', { cadencePeriod: '2027-02' }), T(2, F, 'mix', { cadencePeriod: '2027-02' })]); return d.length === 1 && d[0].id === 2 && d[0].of === 1; })());
ok('test tasks, cancelled tasks and the other business never count as duplicates', duplicateMixTasks([T(1, F, 'mix', { cadencePeriod: '2027-02', status: 'done' }), T(2, F, 'mix', { cadencePeriod: '2027-02', isTest: true }), T(3, F, 'mix', { cadencePeriod: '2027-02', status: 'cancelled' }), T(4, E, 'mix', { cadencePeriod: '2027-02' })]).length === 0);
ok('different months are different obligations', duplicateMixTasks([T(1, F, 'mix', { cadencePeriod: '2027-01', status: 'done' }), T(2, F, 'mix', { cadencePeriod: '2027-02' })]).length === 0);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
