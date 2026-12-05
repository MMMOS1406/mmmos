// The music production queue, filled on the server for a signed-in VA or CEO (CEO orders 2026-12-05). Isolated environment only:
// real API handler, real sessions, real PostgreSQL state-merge function. No production, no network, test data only.
//   node tests/srv/test_srv_music_cadence.mjs
import { startEnv } from '../briefs/env.mjs';
import * as M from '../../lib/srvMusicCadence.mjs';
setTimeout(() => { console.log('FAIL  time limit of 90 s exceeded'); process.exit(3); }, 90000).unref();
const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || d === '' ? '' : '  — ' + JSON.stringify(d).slice(0, 600)}`); };
const C = globalThis.MMMCadence;
const E = 'SRV English', F = 'SRV Farsi';

const NOW = Date.parse('2026-12-05T17:00:00Z'); // Saturday, ISO week 49
const task = (id, engine, f, extra = {}) => ({ id, engine, srvUid: 'u' + id, status: 'done', contentType: f, contentFormat: f, isLong: f === 'long', isoDate: '2026-11-30', name: engine + ' ' + f, ...extra });
const pkg = (id, engine, t, vid, gen, extra = {}) => ({ id, engine, taskId: t, srvTaskUid: 'u' + t, title: 'Song ' + id, generatedAt: gen, _srvYtLongId: vid, _srvLongVideoUrl: 'https://x/long.mp4', artist: 'Female', ...extra });
const base = () => ({ tasks: [
  task(224, F, 'long', { isoDate: '2026-11-23', autoCreated: true, reviewStatus: 'pending' }), task(230, E, 'long', { isoDate: '2026-11-23', autoCreated: true, reviewStatus: 'pending' }),
  task(237, E, 'long'), task(239, F, 'long'), task(234, E, 'long', { name: 'SRV English Long [TEST]' }),
  task(240, F, 'short', { status: 'assigned', cadencePeriod: '2026-W49', cadenceShortSource: 'p224', autoCreated: true, reviewStatus: 'pending' }),
  task(241, E, 'short', { status: 'assigned', cadencePeriod: '2026-W49', cadenceShortSource: 'p230', srvPromo: true, srvShortRequestedFrom: 230, autoCreated: true, reviewStatus: 'pending' }),
  task(242, F, 'mix', { status: 'assigned', cadencePeriod: '2026-12', isMix: true, autoCreated: true, reviewStatus: 'pending' }),
  { id: 900, engine: 'NextWave', status: 'assigned', name: 'other business', autoCreated: true, reviewStatus: 'pending' },
], cadenceAutoCreatedSlots: { 'SRV Farsi|mix|2026-12': 1 } });
const packages = [
  pkg('p224', F, 224, 'aaaaaaaaaaa', '2026-12-04T17:00:00Z'),
  pkg('p230', E, 230, 'bbbbbbbbbbb', '2026-12-04T16:00:00Z', { isTest: true, srvPublish: { test: false, videoId: 'bbbbbbbbbbb' } }), // Studio marks real releases isTest
  pkg('p237', E, 237, 'ccccccccccc', '2026-11-30T01:30:00Z'),
  pkg('p239', F, 239, 'ddddddddddd', '2026-12-01T17:00:00Z'),
  pkg('p234', E, 234, 'eeeeeeeeeee', '2026-12-02T00:00:00Z', { isTest: true, srvPublish: { test: true } }),
  pkg('p210', F, 210, 'fffffffffff', '2026-11-10T10:00:00Z'),
  pkg('p233', F, 233, 'ggggggggggg', '2026-12-03T10:00:00Z', { isTest: true, artist: 'Duet' }),
];
const plan = (o = {}) => M.planMusicTasks({ state: o.state || base(), packages: o.packages || packages, studioShortsOn: o.shorts !== false, studioMixOn: true, farsiMixOn: true, nowMs: o.now || NOW });

let p = plan();
const short = (e) => p.create.filter((t) => t.engine === e && t.contentFormat === 'short');
check('it adds next week in sequence, the two missing backlog Shorts and the missing Studio December Mix — nothing else', p.create.map((t) => t.engine + ' ' + t.contentFormat + ' ' + t.queueCycle).join() === 'SRV English long 2026-W50,SRV English short 2026-W50,SRV Farsi long 2026-W50,SRV Farsi short 2026-W50,SRV English short 2026-W49,SRV English mix 2026-W49,SRV Farsi short 2026-W49', p.create.map((t) => [t.engine, t.contentFormat, t.queueCycle]));
check('new numbers are above every task of every business, and unique', p.create.every((t) => t.id > 900) && new Set(p.create.map((t) => t.id)).size === p.create.length);
check('backlog Shorts come from the finished Longs that have none (237 and 239), tied to those tasks; test, duet and old uploads never', short(E).some((t) => t.cadenceShortSource === 'p237' && t.cadenceShortOfTask === 237 && t.srvShortRequestedFrom === 237) && short(F).some((t) => t.cadenceShortSource === 'p239' && t.cadenceShortOfTask === 239) && p.create.every((t) => !['p234', 'p233', 'p210', 'p224', 'p230'].includes(t.cadenceShortSource)));
check('next week: each Short is tied to its own Long task', ['SRV English', 'SRV Farsi'].every((e) => { const L = p.create.find((t) => t.engine === e && t.contentFormat === 'long'); return short(e).some((s) => s.cadenceShortOfTask === L.id && s.queueCycle === L.queueCycle); }));
check('female and one genre only: no male, duet, happy or romantic wording in any new task', p.create.every((t) => !/\bmale —|duet|happy|romantic/i.test(t.name + ' ' + t.mood) && (t.engine === F || t.mood === 'Female — Emotional')));
check('new tasks never ask for a review; the old pending marks are cleared for music tasks only', p.create.every((t) => t.reviewStatus === undefined) && p.reconcile.map((x) => x.id).sort().join() === '224,230,240,241,242', p.reconcile);
const done = { ...base(), tasks: M.stateChange(base(), p).next.tasks, cadenceAutoCreatedSlots: M.stateChange(base(), p).next.cadenceAutoCreatedSlots };
check('asking again adds and changes nothing', !M.hasWork(plan({ state: done })), plan({ state: done }));
check('the queue is the backlog first, then Studio Long, Short, Silk Road Long, Short', C.queue(done.tasks).map((t) => t.engine.slice(4, 5) + t.contentFormat[0]).join(' ') === 'Es Es Fs Fs Em Fm El Es Fl Fs', C.queue(done.tasks).map((t) => [t.id, t.engine, t.contentFormat]));
const monday = plan({ state: done, now: Date.parse('2026-12-07T15:00:00Z') });
check('the following week adds the next cycle only, in order', monday.create.map((t) => t.contentFormat + t.cadencePeriod).join() === 'long2026-W51,short2026-W51,long2026-W51,short2026-W51', monday.create);
const w51 = { ...done, tasks: M.stateChange(done, monday).next.tasks, cadenceAutoCreatedSlots: M.stateChange(done, monday).next.cadenceAutoCreatedSlots };
check('an unfinished queue does not grow further', plan({ state: w51, now: Date.parse('2026-12-14T15:00:00Z') }).create.every((t) => t.contentFormat !== 'long'), plan({ state: w51, now: Date.parse('2026-12-14T15:00:00Z') }).create);
const cancelled = { ...done, tasks: done.tasks.map((t) => (t.id > 900 ? { ...t, status: 'done', cancelledAt: 1 } : t)) };
check('a cancelled task is not created again', plan({ state: cancelled }).create.length === 0, plan({ state: cancelled }).create);
check('a Long that already has its Short package gets no second Short task', !plan({ packages: packages.concat([{ id: 's1', engine: F, srvShortOf: { longPkgId: 'p239' }, _srvYtShortId: 'hhhhhhhhhhh', contentFormat: 'short' }]) }).create.some((t) => t.cadenceShortSource === 'p239'));
check('Studio Shorts off: no Studio Short; a paused business gets nothing', !plan({ shorts: false }).create.some((t) => t.engine === E && t.contentFormat === 'short') && !plan({ state: { ...base(), engineState: { 'SRV Farsi': 'paused' } } }).create.some((t) => t.engine === F));
check('late Sunday evening in New York still counts as the old week', M.companyDay(Date.parse('2026-12-07T03:00:00Z')).getDate() === 6);
const stale = { ...base(), srvLifecycleStages: { 901: 'approve', u1: 'x' } }; const ch = M.stateChange(stale, plan({ state: stale }));
check('a stale stage entry under a newly used number is cleared, and only the growing keys are sent', !('901' in ch.next.srvLifecycleStages) && ch.next.srvLifecycleStages.u1 === 'x' && Object.keys(ch.next).sort().join() === 'cadenceAutoCreatedSlots,srvLifecycleStages,tasks', Object.keys(ch.next));

// ── through the real server ──
const env = await startEnv();
const STATE = { ...base(), debts: [{ n: 'private-marker' }], income: [{ n: 'private-income' }], engineState: {} };
await env.setSetting('mmm_finance_v118', STATE);
await env.setSetting('srv_studio_v2_production', { enabled: true, format: 'long', formats: ['long', 'short'], dailyCap: 5, channelId: 'UC0nzWQX6AaUqlF5FozNpWPg' });
await env.setSetting('srv_studio_v2_mix', { enabled: true });
await env.setSetting('srv_farsi_mix', { enabled: true });
const recent = new Date(Date.now() - 86400000).toISOString();
for (const x of packages.slice(0, 4)) await env.insert('packages', { package_id: x.id, engine: x.engine, full_package: JSON.stringify({ ...x, generatedAt: recent }) });
const va = await env.login('operator'), ceo = await env.login('ceo'), fam = await env.login('family');
const call = (token, role, body = {}) => env.api('srv_music_cadence', { method: 'POST', token, role, body });
const read = async () => JSON.parse(await env.getSetting('mmm_finance_v118'));
const before = await env.getSetting('mmm_finance_v118');
const codes = [(await call(null, 'ceo')).status, (await call(fam, 'family')).status, (await env.api('srv_music_cadence', { token: va, role: 'operator' })).status];
check('anonymous and Family are refused (401), a GET is refused (405)', codes.join() === '401,401,405', codes);
let r = await call(va, 'operator', { dry_run: true });
check('VA dry run plans without writing', r.status === 200 && r.j.planned.length >= 4 && r.j.created.length === 0 && r.j.to_review === 5 && (await env.getSetting('mmm_finance_v118')) === before, r.j);
r = await call(va, 'operator');
const after = await read();
const added = after.tasks.filter((t) => t.id > 900);
check('VA call adds the tasks to the shared state, including both Mixes switched on', r.status === 200 && r.j.created.length === added.length && added.some((t) => t.engine === E && t.contentFormat === 'mix' && t.srvMixTask) && added.some((t) => t.cadenceShortSource === 'p237') && added.some((t) => t.cadenceShortSource === 'p239'), { s: r.status, j: r.j });
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v); // the database reorders keys
const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
const expectOld = (t) => (t.engine !== 'NextWave' && t.reviewStatus === 'pending' ? { ...t, reviewStatus: 'not_required' } : t);
check('every existing task is kept; only the old review mark changes, and only on music tasks', STATE.tasks.every((t) => same(after.tasks.find((x) => x.id === t.id && x.engine === t.engine), expectOld(t))) && after.tasks.length === STATE.tasks.length + added.length, { before: STATE.tasks, after: after.tasks.slice(0, STATE.tasks.length) });
check('the rest of the state, including finance data, is untouched', same(after.debts, STATE.debts) && same(after.income, STATE.income) && same(after.engineState, STATE.engineState));
check('the answer holds only the two music businesses: no finance data, no other task', !/private-marker|private-income|NextWave|other business/.test(JSON.stringify(r.j)));
r = await call(va, 'operator'); check('a second call adds nothing', r.status === 200 && r.j.created.length === 0 && (await read()).tasks.length === after.tasks.length, r.j);
r = await call(ceo, 'ceo'); check('the CEO session is accepted too and finds nothing missing', r.status === 200 && r.j.created.length === 0, r.j);
await env.setSetting('mmm_finance_v118', '{broken');
r = await call(va, 'operator'); check('an unreadable state creates nothing (fails closed)', r.status >= 500 && (await env.getSetting('mmm_finance_v118')) === '{broken', r.status);
await env.stop();
console.log(`\n${R.filter(Boolean).length} passed, ${R.filter((x) => !x).length} failed`); process.exit(R.every(Boolean) ? 0 : 1);
