// Weekly music tasks created on the server for a signed-in VA (CEO order 2026-12-05). Isolated environment only: real API handler,
// real sessions, real PostgreSQL state-merge function. No production, no network, test data only.
//   node tests/srv/test_srv_music_cadence.mjs
import { startEnv } from '../briefs/env.mjs';
import * as M from '../../lib/srvMusicCadence.mjs';
setTimeout(() => { console.log('FAIL  time limit of 90 s exceeded'); process.exit(3); }, 90000).unref();
const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || d === '' ? '' : '  — ' + JSON.stringify(d).slice(0, 500)}`); };

const NOW = Date.parse('2026-12-07T15:00:00Z'); // Monday, ISO week 50
const longTask = (id, engine, extra = {}) => ({ id, engine, srvUid: 'u' + id, status: 'done', contentType: 'Long', contentFormat: 'long', isLong: true, isoDate: '2026-11-23', name: engine + ' Long', ...extra });
const pkg = (id, engine, task, vid, gen, extra = {}) => ({ id, engine, taskId: task, srvTaskUid: 'u' + task, title: 'Song ' + id, generatedAt: gen, _srvYtLongId: vid, _srvLongVideoUrl: 'https://x/long.mp4', artist: 'Female', ...extra });
const base = () => ({ tasks: [longTask(224, 'SRV Farsi'), longTask(230, 'SRV English'), longTask(237, 'SRV English', { isTest: true, name: 'SRV English Long [TEST]' }), { id: 900, engine: 'NextWave', status: 'assigned', name: 'other business' }] });
const packages = [
  pkg('p224', 'SRV Farsi', 224, 'aaaaaaaaaaa', '2026-12-04T10:00:00Z'),
  pkg('p230', 'SRV English', 230, 'bbbbbbbbbbb', '2026-12-04T16:00:00Z', { isTest: true, srvPublish: { test: false, videoId: 'bbbbbbbbbbb' } }), // Studio marks real releases isTest
  pkg('p237', 'SRV English', 237, 'ccccccccccc', '2026-12-06T00:00:00Z', { isTest: true, srvPublish: { test: true } }),
  pkg('p210', 'SRV Farsi', 210, 'ddddddddddd', '2026-11-10T10:00:00Z'),
  pkg('p233', 'SRV Farsi', 233, 'eeeeeeeeeee', '2026-12-05T10:00:00Z', { isTest: true, artist: 'Duet' }),
];
const plan = (o = {}) => M.planMusicTasks({ state: o.state || base(), packages: o.packages || packages, studioShortsOn: o.shorts !== false, nowMs: o.now || NOW });

let p = plan(); const by = (e, f) => p.create.find((t) => t.engine === e && t.contentFormat === f);
check('a new week asks for one Long and one Short in each music business', p.create.length === 4 && by('SRV Farsi', 'long') && by('SRV Farsi', 'short') && by('SRV English', 'long') && by('SRV English', 'short'), p);
check('nothing else is ever planned: no Mix, no other business', p.create.every((t) => M.MUSIC_ENGINES.includes(t.engine) && ['long', 'short'].includes(t.contentFormat) && !t.isMix && !t.srvMixTask));
check('new numbers are above every task of every business, and unique', p.create.every((t) => t.id > 900) && new Set(p.create.map((t) => t.id)).size === p.create.length, p.create.map((t) => t.id));
check('Silk Road Short comes from the newest production Long (a duet test upload is ignored)', by('SRV Farsi', 'short').cadenceShortSource === 'p224');
check('Studio Short comes from the real release although its package says isTest; the test upload is ignored', by('SRV English', 'short').cadenceShortSource === 'p230' && by('SRV English', 'short').srvShortRequestedFrom === 230 && by('SRV English', 'short').srvPromo === true, by('SRV English', 'short'));
check('Long tasks carry the company week', by('SRV Farsi', 'long').cadencePeriod === '2026-W50' && by('SRV Farsi', 'long').isoDate === '2026-12-07');
check('late Sunday evening in New York still counts as the old week', M.companyDay(Date.parse('2026-12-07T03:00:00Z')).getDate() === 6);
check('Studio Shorts off: no Studio Short', !plan({ shorts: false }).create.some((t) => t.engine === 'SRV English' && t.contentFormat === 'short'));
check('a paused business gets nothing', !plan({ state: { ...base(), engineState: { 'SRV Farsi': 'paused' } } }).create.some((t) => t.engine === 'SRV Farsi'));
const done = base(); done.tasks = done.tasks.concat(p.create); done.cadenceAutoCreatedSlots = p.slots;
check('asking again adds nothing', plan({ state: done }).create.length === 0, plan({ state: done }));
const cancelled = { ...done, tasks: done.tasks.map((t) => (t.id > 900 ? { ...t, status: 'done', cancelledAt: 1 } : t)) };
check('a cancelled task is not created again', plan({ state: cancelled }).create.length === 0, plan({ state: cancelled }));
check('a Long that already has its Short gets no second one', !plan({ packages: packages.concat([{ id: 's1', engine: 'SRV Farsi', srvShortOf: { longPkgId: 'p224' }, _srvYtShortId: 'fffffffffff', contentFormat: 'short' }]) }).create.some((t) => t.engine === 'SRV Farsi' && t.contentFormat === 'short'));
check('no back catalogue: an old newest Long produces no Short', !plan({ now: Date.parse('2027-01-20T15:00:00Z') }).create.some((t) => t.contentFormat === 'short'));
const stale = { ...base(), srvLifecycleStages: { 901: 'approve', u1: 'x' } }; const sp = plan({ state: stale }); const ch = M.stateChange(stale, sp);
check('a stale stage entry under a newly used number is cleared, and only the growing keys are sent', ch.next.srvLifecycleStages && !('901' in ch.next.srvLifecycleStages) && ch.next.srvLifecycleStages.u1 === 'x' && Object.keys(ch.next).sort().join() === 'cadenceAutoCreatedSlots,srvLifecycleStages,tasks', Object.keys(ch.next));

// ── through the real server ──
const env = await startEnv();
const STATE = { ...base(), debts: [{ n: 'private-marker' }], income: [{ n: 'private-income' }], engineState: {} };
const recent = new Date(Date.now() - 86400000).toISOString();
await env.setSetting('mmm_finance_v118', STATE);
await env.setSetting('srv_studio_v2_production', { enabled: true, format: 'long', formats: ['long', 'short'], dailyCap: 5, channelId: 'UC0nzWQX6AaUqlF5FozNpWPg' });
for (const x of packages.slice(0, 2)) await env.insert('packages', { package_id: x.id, engine: x.engine, full_package: JSON.stringify({ ...x, generatedAt: recent }) });
const va = await env.login('operator'), ceo = await env.login('ceo'), fam = await env.login('family');
const call = (token, role, body = {}) => env.api('srv_music_cadence', { method: 'POST', token, role, body });
const read = async () => JSON.parse(await env.getSetting('mmm_finance_v118'));
const before = await env.getSetting('mmm_finance_v118');
const codes = [(await call(null, 'ceo')).status, (await call(fam, 'family')).status, (await env.api('srv_music_cadence', { token: va, role: 'operator' })).status];
check('anonymous and Family are refused (401), a GET is refused (405)', codes.join() === '401,401,405', codes);
let r = await call(va, 'operator', { dry_run: true });
check('VA dry run plans without writing', r.status === 200 && r.j.planned.length >= 2 && r.j.created.length === 0 && (await env.getSetting('mmm_finance_v118')) === before, r.j);
r = await call(va, 'operator');
const after = await read();
const added = after.tasks.filter((t) => t.id > 900);
check('VA call adds the tasks to the shared state', r.status === 200 && r.j.created.length === added.length && added.length >= 2 && added.some((t) => t.cadenceShortSource === 'p230') && added.some((t) => t.cadenceShortSource === 'p224'), { s: r.status, j: r.j });
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v); // the database reorders keys
const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
check('every other part of the state is untouched, including other businesses and finance', same(after.debts, STATE.debts) && same(after.income, STATE.income) && same(after.engineState, STATE.engineState) && STATE.tasks.every((t) => same(after.tasks.find((x) => x.id === t.id && x.engine === t.engine), t)) && after.tasks.length === STATE.tasks.length + added.length, { before: STATE, after });
check('the answer holds only the two music businesses: no finance data, no other task', !/private-marker|private-income|NextWave|other business/.test(JSON.stringify(r.j)));
r = await call(va, 'operator'); check('a second call adds nothing', r.status === 200 && r.j.created.length === 0 && (await read()).tasks.length === after.tasks.length, r.j);
r = await call(ceo, 'ceo'); check('the CEO session is accepted too and finds nothing missing', r.status === 200 && r.j.created.length === 0, r.j);
await env.setSetting('mmm_finance_v118', '{broken');
r = await call(va, 'operator'); check('an unreadable state creates nothing (fails closed)', r.status >= 500 && (await env.getSetting('mmm_finance_v118')) === '{broken', r.status);
await env.stop();
console.log(`\n${R.filter(Boolean).length} passed, ${R.filter((x) => !x).length} failed`); process.exit(R.every(Boolean) ? 0 : 1);
