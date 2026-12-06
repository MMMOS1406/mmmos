// Production Queue standing (CEO order 2026-12-06 §13): actionable / deferred / blocked, the dependency, the next eligible date, and the truth about what is ready.
//   node tests/srv/test_queue_standing.mjs
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ctx = {}; vm.createContext(ctx); vm.runInContext(fs.readFileSync(repo + '/public/cadence.js', 'utf8'), ctx); const C = ctx.MMMCadence;
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 400))); } };
const NOW = new Date('2026-12-06T20:00:00Z'), E = 'SRV English', F = 'SRV Farsi';
const T = (id, engine, format, o = {}) => ({ id, engine, status: 'assigned', contentFormat: format, cadenceFormat: format, isLong: format === 'long', queueCycle: '2026-W50', ...o });
// the real situation of 2026-12-06 (task shapes as stored: epoch-millisecond strings, no public date recorded)
const tasks = [
  T(243, E, 'long', { status: 'done', updatedAt: '1796492464970' }), T(244, E, 'short', { cadenceShortOfTask: 243 }),
  T(245, F, 'long', { status: 'done', updatedAt: '2026-12-06T17:31:31.282Z' }), T(246, F, 'short', { cadenceShortOfTask: 245 }),
  T(248, E, 'mix', { srvMixTask: true, queueCycle: '2026-W49' }),
  T(250, E, 'long', { queueCycle: '2026-W51' }), T(251, E, 'short', { cadenceShortOfTask: 250, queueCycle: '2026-W51' }),
];
let rows = C.ordered(tasks, { now: NOW }); const by = Object.fromEntries(rows.map((r) => [r.task.id, r]));
ok('a Short whose Long is finished but not recorded as public (finished 1 day ago) is DEFERRED, with the dependency named', by[244].state === 'deferred' && by[244].on === 243 && /may not be public yet/.test(by[244].why), by[244]);
ok('a Short of a Long that is still being produced is deferred on that Long', by[251].state === 'deferred' && /not finished yet/.test(by[251].why), by[251]);
ok('Longs and the Mix are ready; ready work is listed before every deferred task', rows.slice(0, 2).every((r) => r.state === 'actionable') && rows.filter((r) => r.state === 'deferred').every((r) => rows.indexOf(r) >= rows.filter((x) => x.state === 'actionable').length), rows.map((r) => r.task.id + ':' + r.state));
ok('the next ready task of each business ignores the deferred Shorts', C.nextActionable(tasks, E, { now: NOW }).id === 248 && C.nextActionable(tasks, F, { now: NOW }) === null, [C.nextActionable(tasks, E, { now: NOW }), C.nextActionable(tasks, F, { now: NOW })]);
ok('Silk Road Voices has nothing ready and shows its next waiting task and why (idle, not "work")', C.nextDeferred(tasks, F, { now: NOW }).task.id === 246);
// a recorded public date
const rec = tasks.map((t) => t.id === 245 ? { ...t, publicAt: '2026-12-15T12:00:00Z' } : t);
const r2 = C.ordered(rec, { now: NOW }).find((r) => r.task.id === 246);
ok('a recorded public date makes the Short wait until then and shows the next eligible date', r2.state === 'deferred' && r2.next === '2026-12-15T12:00:00.000Z' && /not public yet/.test(r2.why), r2);
const r3 = C.ordered(rec, { now: new Date('2026-12-15T12:00:01Z') }).find((r) => r.task.id === 246);
ok('after that moment the Short is ready by itself', r3.state === 'actionable', r3);
const conf = C.ordered(tasks.map((t) => t.id === 243 ? { ...t, publicConfirmed: true } : t), { now: NOW }).find((r) => r.task.id === 244);
ok('"public confirmed" by the VA makes it ready at once', conf.state === 'actionable');
const old = C.ordered(tasks.map((t) => t.id === 243 ? { ...t, updatedAt: '2026-11-01T00:00:00Z' } : t), { now: NOW }).find((r) => r.task.id === 244);
ok('a Long finished more than 14 days ago with no date recorded is taken as public (its Short is ready)', old.state === 'actionable', old);
const blk = C.ordered([T(300, E, 'long', { blockedReason: 'waiting for the CEO decision' })], { now: NOW })[0];
ok('a recorded reason makes a task BLOCKED, shown with the reason', blk.state === 'blocked' && /CEO decision/.test(blk.why));
ok('completed, cancelled and test tasks never appear in the queue', C.ordered([T(1, E, 'long', { status: 'done' }), T(2, E, 'long', { cancelledAt: 1 }), T(3, E, 'long', { isTest: true })], { now: NOW }).length === 0);
ok('with nothing outstanding there are no rows (the page then says "No outstanding tasks")', C.ordered([], { now: NOW }).length === 0);
// source Shorts (a Long that has no MMMOS task) are ready
ok('a backlog Short whose source is a published video (no Long task) is ready', C.ordered([T(9, E, 'short', { srvShortRequestedFrom: 'pkg_1' })], { now: NOW })[0].state === 'actionable');
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
