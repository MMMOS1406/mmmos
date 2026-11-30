// VA Task Center — integration against the isolated environment (real API handler, real sessions, real PostgreSQL). No production, no network.
//   node tests/briefs/test_va_task_center.mjs          (hard limit 90 s)
import { startEnv } from './env.mjs';
setTimeout(() => { console.log('FAIL  time limit of 90 s exceeded'); process.exit(3); }, 90000).unref();
const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || !d ? '' : '  — ' + String(d).slice(0, 260)}`); };
const env = await startEnv();
const EXP = { id: 'imp_test00000001', exp: 'thumbnail_test', arm: 'A', slot: 1, of: 6, instruction: 'THUMBNAIL TEST — arm A.' };
const L = (id, engine = 'SRV English', extra = {}) => ({ id, engine, status: 'assigned', contentType: 'Long', isLong: true, name: engine + ' Long ' + id, ...extra });
const STATE = { tasks: [L(230, 'SRV English', { experiment: EXP }), L(240, 'SRV English', { isTest: true }), L(250, 'SRV English', { status: 'done' }), L(232, 'SRV Farsi', { experiment: EXP }), L(233, 'SRV Farsi')], debts: [{ n: 'private-marker' }] };
await env.setSetting('mmm_finance_v118', STATE);
const IMP = JSON.stringify({ v: 1, business: 'srv_studio', rev: 3, items: [{ id: EXP.id, status: 'in_progress' }] }); await env.setSetting('growth_improvements_srv_studio', IMP);
const stateText = await env.getSetting('mmm_finance_v118');
let ceo = await env.login('ceo'), va = await env.login('operator'); const fam = await env.login('family');
const S = '&business=srv_studio', F = '&business=silk_road_voices';
const list = async (q = S) => (await env.api('creative_brief_list', { token: ceo, query: q })).j;
const active = async (q = S) => (await env.api('creative_brief_active', { token: va, role: 'operator', query: q })).j.briefs;
const post = (action, body, token = ceo, role = 'ceo') => env.api(action, { method: 'POST', token, role, body: { business: 'srv_studio', ...body } });
const T = (title, instructions, task = '') => ({ title, instructions, production_task_id: task });
const save = async (content, brief_id, business = 'srv_studio') => post('creative_brief_save', { business, base_rev: (await list('&business=' + business)).rev, content, brief_id });
const decide = async (brief_id, decision, version, business = 'srv_studio') => post('creative_brief_decide', { business, base_rev: (await list('&business=' + business)).rev, brief_id, version, decision });

for (const [who, tok, role] of [['anonymous', null, 'ceo'], ['the VA', va, 'operator'], ['Family', fam, 'family']]) {
  const codes = [(await env.api('creative_brief_list', { token: tok, role, query: S })).status, (await post('creative_brief_save', { base_rev: 0, content: T('x', 'y') }, tok, role)).status, (await post('creative_brief_decide', { base_rev: 0, brief_id: 'brf_zzzzzzzz', version: 1, decision: 'approve' }, tok, role)).status];
  check(`${who} cannot list, create, edit, approve or cancel (401)`, codes.every((c) => c === 401), codes.join());
}
check('anonymous and Family cannot read approved tasks or report', (await env.api('creative_brief_active', { query: S })).status === 401 && (await env.api('creative_brief_active', { token: fam, role: 'family', query: S })).status === 401 && (await post('creative_brief_report', { brief_id: 'brf_zzzzzzzz', version: 1, state: 'completed' }, fam, 'family')).status === 401);
check('an unknown business is refused', (await env.api('creative_brief_list', { token: ceo, query: '&business=nextwave' })).status === 400);

let r = await save(T('Studio quality task', 'Line one.\nLine two with detail.')); check('CEO saves a Studio task as a draft', r.status === 200, JSON.stringify(r.j)); const id = r.j.brief.id;
check('a draft is invisible to the VA', (await active()).length === 0);
r = await decide(id, 'approve', 1); check('CEO approves it (no production task needed)', r.status === 200, JSON.stringify(r.j));
let a = await active();
check('the VA reads it: free-form text intact, scope = all Studio production, status Pending', a.length === 1 && a[0].instructions.general === 'Line one.\nLine two with detail.' && a[0].scope === 'business' && a[0].status.state === 'pending', JSON.stringify(a));
check('Silk Road Voices view does not contain the Studio task', (await active(F)).length === 0);
check('the VA view carries no state or finance data', !JSON.stringify(a).includes('private-marker'));
for (const [role, tok] of [['operator', va], ['family', fam]]) { const p = await env.api('db_proxy', { method: 'POST', token: tok, role, body: { method: 'GET', path: 'app_settings?key=eq.creative_briefs_srv_studio&select=value', [role === 'operator' ? 'operator_session_token' : 'family_session_token']: tok } }); check(`the stored document is not readable by ${role} through the data proxy`, p.status === 403, p.status); }

ceo = await env.login('ceo'); va = await env.login('operator');
check('after fresh logins the approved task is still there', (await active()).length === 1);

const rep = (state, note, version = 1, token = va, role = 'operator') => post('creative_brief_report', { brief_id: id, version, state, note }, token, role);
check('VA reports In Progress', (await rep('in_progress')).status === 200 && (await active())[0].status.state === 'in_progress');
check('Blocked needs a note', (await rep('blocked')).j.error === 'note_required' && (await rep('blocked', 'waiting for MP3 approval')).status === 200);
a = await active(); check('the note comes back with the status', a[0].status.state === 'blocked' && a[0].status.note === 'waiting for MP3 approval');
check('VA reports Completed', (await rep('completed')).status === 200 && (await active())[0].status.state === 'completed');
check('VA cannot set a task back to Pending (CEO only)', (await rep('pending')).status === 403);
check('VA cannot report an unknown status', (await rep('approved')).j.error === 'invalid_state');
check('CEO sets it back to Pending', (await rep('pending', '', 1, ceo, 'ceo')).status === 200 && (await active())[0].status.state === 'pending');

await rep('in_progress'); r = await save(T('Studio quality task', 'Changed instructions.'), id); check('CEO edits an approved task', r.status === 200);
a = await active(); check('until the edit is approved the VA still reads the approved text', a[0].version === 1 && a[0].instructions.general.startsWith('Line one'));
await decide(id, 'approve', 2); a = await active();
check('after approval the VA reads the new text and the status starts again at Pending', a[0].version === 2 && a[0].instructions.general === 'Changed instructions.' && a[0].status.state === 'pending');
check('a report against the old version is refused', (await rep('completed', '', 1)).j.error === 'version_not_active');

for (const [task, err, label] of [['230', 'experiment_task_protected', 'a running-test task'], ['233', 'task_of_another_business', 'a Silk Road Voices task'], ['250', 'task_already_finished', 'a finished task'], ['999', 'task_not_found', 'an unknown task']]) {
  const x = await save(T('Assigned', 'text', task)); check(`saving with ${label} is refused (${err})`, x.status === 409 && x.j.error === err, JSON.stringify(x.j));
}
r = await save(T('For one production task', 'Only for 240.', '240')); const id2 = r.j.brief.id; await decide(id2, 'approve', 1);
a = await active(); check('a task assigned to production task 240 carries that assignment', a.find((x) => x.brief_id === id2).scope === 'task' && a.find((x) => x.brief_id === id2).task_ids.join() === '240', JSON.stringify(a));
await env.setSetting('mmm_finance_v118', { ...STATE, tasks: STATE.tasks.map((t) => (t.id === 240 ? { ...t, experiment: EXP } : t)) });
a = await active(); check('if a test later claims that production task, the assignment is withheld', a.find((x) => x.brief_id === id2).task_ids.length === 0 && a.find((x) => x.brief_id === id2).withheld.join() === '240');
await env.setSetting('mmm_finance_v118', stateText);

r = await save(T('Farsi task', 'فارسی — keep Creative V2.'), undefined, 'silk_road_voices'); await decide(r.j.brief.id, 'approve', 1, 'silk_road_voices');
const fa = await active(F); check('a Silk Road Voices task appears only in the Farsi view, Persian text intact', fa.length === 1 && fa[0].instructions.general.startsWith('فارسی') && !(await active()).some((x) => x.title === 'Farsi task'), JSON.stringify(fa));

await decide(id, 'withdraw'); a = await active(); check('cancelling removes the task from the VA immediately', !a.some((x) => x.brief_id === id));
check('a cancelled task accepts no status', (await rep('completed', '', 2)).j.error === 'version_not_active');
check('title and instructions are required', (await save(T('', 'x'))).j.error === 'invalid_content' && (await save(T('x', ''))).j.error === 'invalid_content');
check('a stale edit is refused', (await post('creative_brief_save', { base_rev: 0, content: T('stale', 'x') })).status === 409);
check('production tasks, the shared state and the experiment record are unchanged', JSON.stringify(JSON.parse(await env.getSetting('mmm_finance_v118'))) === JSON.stringify(JSON.parse(stateText)) && (await env.getSetting('growth_improvements_srv_studio')) === IMP);
await env.setSetting('creative_briefs_srv_studio', '{broken'); check('a corrupt stored list fails closed (500), never "no tasks"', (await env.api('creative_brief_active', { token: va, role: 'operator', query: S })).status === 500);
check('no outside network call', !env.log.some((x) => x.startsWith('refused outbound')), env.log.join('; '));
await env.stop();
const bad = R.filter((x) => !x).length; console.log(`\n${R.length} checks, ${bad} failed`); process.exit(bad ? 1 : 0);
