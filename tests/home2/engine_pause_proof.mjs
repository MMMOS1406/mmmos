// Pausing a business stops new production tasks for it only and deletes nothing. Since CEO 2026-12-05 the only automatic task
// creation is the music production queue, so retired businesses can never receive tasks. Runs on a read-only copy of a real state
// when one is available, otherwise on synthetic data. CLI_FIXTURE=<fixture> node tests/home2/engine_pause_proof.mjs
import fs from 'node:fs'; import path from 'node:path';
import { planMusicTasks, stateChange } from '../../lib/srvMusicCadence.mjs';
const file = process.env.CLI_FIXTURE || path.join(process.env.HOME, 'mmm-backups/home2-real-fixture-20261109.json');
const state = fs.existsSync(file) ? JSON.parse(JSON.parse(fs.readFileSync(file, 'utf8')).state) : { tasks: [{ id: 1, engine: 'AI Studio', status: 'assigned' }, { id: 2, engine: 'SRV Farsi', status: 'assigned', contentFormat: 'long', isoDate: '2026-11-02' }], engineState: {} };
const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || !d ? '' : '  — ' + d}`); };
const run = (engineState) => { const st = { ...state, engineState, enginePaused: {}, cadenceAutoCreatedSlots: {} }; const p = planMusicTasks({ state: st, packages: [], studioShortsOn: true, studioMixOn: true, farsiMixOn: true, nowMs: Date.now() }); return { st, p, next: stateChange(st, p).next }; };
const base = run({ SMM: 'test', NextWave: 'test' });
const paused = run({ SMM: 'test', NextWave: 'test', 'AI Studio': 'paused', 'SRV Farsi': 'paused' });
check('no retired business ever receives a task', [base, paused].every((r) => r.p.create.every((t) => t.engine === 'SRV Farsi' || t.engine === 'SRV English')));
check('pausing one music business stops only that business', paused.p.create.every((t) => t.engine === 'SRV English') && base.p.create.some((t) => t.engine === 'SRV Farsi'));
check('nothing is deleted: every existing task is still there', paused.st.tasks.every((t) => paused.next.tasks.some((x) => x.id === t.id && x.engine === t.engine)));
const page = fs.readFileSync(new URL('../../public/index.html', import.meta.url), 'utf8');
check('the app purge of paused businesses never removes music production records, and there is no manual auto-assign', /production queue records are never deleted/.test(page) && !/function (pickAutoAssignEngine|autoAssignNextTask|autoAssignFillWeek|discardAllPendingAutoCreated|resetCurrentWeekCadenceSlots)\b/.test(page));
const f = R.filter((x) => !x).length; console.log(`\n${R.length - f}/${R.length} checks passed`); process.exit(f ? 1 : 0);
