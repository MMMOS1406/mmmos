// STAGE 4 — VA role hardening: server-side projection + write sanitising, against (1) the pure module, (2) the REAL api/ops.js db_proxy handler with a fake
// database, (3) the REAL 3-way-merge SQL (PGlite) with synthetic records. No network, no production. Run: node tests/security/test_va_role_hardening.mjs
import path from 'node:path'; import { pathToFileURL, fileURLToPath } from 'node:url'; import { createHmac, createHash } from 'node:crypto'; import { readFileSync } from 'node:fs';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'); process.chdir(repo);
const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`); };
const { projectState, filterSettingsRows, sanitizeStateSave, OPERATOR_STATE_KEYS, OPERATOR_PACKAGES_FILTER } = await import(pathToFileURL(path.join(repo, 'lib/stateProjection.mjs')).href);
const { decide, STATE_KEY } = await import(pathToFileURL(path.join(repo, 'lib/dataProxy.mjs')).href);
const clone = (o) => JSON.parse(JSON.stringify(o));
const SENSITIVE = { income: [{ n: 'salary', amt: 111111 }], expenses: [{ n: 'rent', amt: 222222 }], debts: [{ n: 'loan', amt: 333333 }], portfolio: [{ sym: 'XYZ', qty: 4444 }], goals: [{ g: 'house' }], finGoals: { emergencyFundCurrent: 5555 },
  plaidItems: [{ item_id: 'plaid-item-x' }], plaidCash: 66666, plaidLiabilities: [{ l: 1 }], investmentEngine: { monthly: { '2026-11': { v: 77777 } } }, availableCash: 88888, ceoCCDecisions: { d1: 'approve' }, commandLog: [{ cmd: 'ceo-secret-cmd' }], toolCatalog: { t: 1 }, cdpOverrides: { o: 1 }, channels: [{ revenue: 99999 }], futureKey: { x: 'future-secret' } };
const STATE = { ...SENSITIVE,
  tasks: [{ id: 1, engine: 'SRV Farsi', name: 'F1' }, { id: 2, engine: 'SRV English', name: 'E2', experiment: { arm: 'A' } }, { id: 3, engine: 'AI Studio', name: 'AI3' }, { id: 4, engine: 'NextWave', name: 'NW4' }, { id: 5, engine: 'Investment Engine', name: 'Update Investment Engine' }, { id: 6, name: 'untagged' }],
  engineState: { 'SRV Farsi': 'running', 'SRV English': 'running', NextWave: 'test', 'AI Studio': 'paused' }, enginePaused: { 'AI Studio': true }, srvLifecycleStages: { 2: 'review' }, srvFarsiLifecycleStages: { 1: 'generate' }, srvFarsiTaskSeq: 4, srvEnglishTaskSeq: 2, nextWaveTaskSeq: 9, aiStudioTaskSeq: 3, _publishSlots: { '2026-12-04': 'pkg1' } };
const canon = (o) => (Array.isArray(o) ? o.map(canon) : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, canon(o[k])])) : o);   // jsonb re-orders object keys
const flat = (o) => JSON.stringify(canon(o));
/* ---------- 1. projection (pure) ---------- */
const P = projectState('operator', STATE);
check('operator projection keeps ONLY the allow-listed SRV production keys', Object.keys(P).every((k) => OPERATOR_STATE_KEYS.includes(k)) && Object.keys(P).length >= 5);
check('NO Finance / Plaid / Investment / goals / debts / CEO / future keys survive', Object.keys(SENSITIVE).every((k) => !(k in P)) && !/111111|222222|333333|4444|5555|66666|77777|88888|99999|plaid-item|ceo-secret|future-secret/.test(flat(P)));
check('tasks of other engines (AI Studio, NextWave, Investment Engine) and untagged tasks are removed; SRV tasks keep every field (experiment tag intact)', P.tasks.length === 2 && P.tasks.every((t) => ['SRV Farsi', 'SRV English'].includes(t.engine)) && P.tasks.find((t) => t.id === 2).experiment.arm === 'A');
check('engineState / enginePaused reduced to the two SRV engines', Object.keys(P.engineState).sort().join() === 'SRV English,SRV Farsi' && Object.keys(P.enginePaused).length === 0);
check('CEO and Family receive the state UNCHANGED (Family functionality preserved)', projectState('ceo', STATE) === STATE && projectState('family', STATE) === STATE);
check('a non-object state becomes an empty projection for the operator (fails closed)', flat(projectState('operator', null)) === '{}' && flat(projectState('operator', 'x')) === '{}' && flat(projectState('operator', [1])) === '{}');
const rows = [{ key: STATE_KEY, value: JSON.stringify(STATE) }, { key: 'srv_studio_v2_production', value: '{"enabled":true}' }, { key: 'mmm_packages_backup', value: JSON.stringify([{ engine: 'SRV Farsi', t: 1 }, { engine: 'NextWave', t: 2 }, { t: 3 }]) }];
const fr = filterSettingsRows('operator', rows, { stateKey: STATE_KEY, packagesBackupKey: 'mmm_packages_backup' });
check('response rows: state projected (still a JSON string), packages backup filtered by engine, other settings untouched', typeof fr[0].value === 'string' && flat(JSON.parse(fr[0].value)) === flat(P) && fr[1] === rows[1] && JSON.parse(fr[2].value).length === 2);
check('corrupt state value fails closed (empty object), never the raw row', filterSettingsRows('operator', [{ key: STATE_KEY, value: '{not json' }], { stateKey: STATE_KEY, packagesBackupKey: 'x' })[0].value === '{}');
const S = sanitizeStateSave('operator', { p_key: STATE_KEY, p_base: STATE, p_new: { ...STATE, plaidCash: 0, income: [], tasks: [...STATE.tasks, { id: 9, engine: 'NextWave', name: 'forged' }] } });
check('save sanitiser: hidden keys cannot be named, other-engine tasks cannot be injected', !('plaidCash' in S.p_new) && !('income' in S.p_new) && !S.p_new.tasks.some((t) => t.id === 9) && S.p_key === STATE_KEY);
check('CEO save body is returned unchanged', sanitizeStateSave('ceo', { p_new: STATE }).p_new === STATE);
/* ---------- 2. policy ---------- */
const d = (role, method, p, body) => decide({ role, method, path: p, body: body === undefined ? undefined : JSON.stringify(body), bodyBytes: body === undefined ? 0 : JSON.stringify(body).length });
check('operator whole-row state write (legacy path) is now DENIED; the merge RPC stays allowed; CEO legacy write unchanged', !d('operator', 'POST', 'app_settings', { key: STATE_KEY, value: '{}' }).allow && d('operator', 'POST', 'app_settings', { key: STATE_KEY, value: '{}' }).reason === 'operator_state_requires_merge' && d('operator', 'POST', 'rpc/mmm_state_save', { p_key: STATE_KEY }).allow && d('ceo', 'POST', 'app_settings', { key: STATE_KEY, value: '{}' }).allow);
check('operator still cannot read CEO-only tables or write other settings keys', !d('operator', 'GET', 'brain_decisions?select=*').allow && !d('operator', 'POST', 'app_settings', { key: 'srv_farsi_creative_v2', value: 'off' }).allow && !d('operator', 'GET', 'plaid_items?select=*').allow);
/* ---------- 3. the real handler ---------- */
const SECRET = 'test-session-secret', H = (s) => createHash('sha256').update(s).digest('hex'); const FAM = 'test-family-pin-3', VA = 'test-va-pin-22';
const cfg = new Map([['ceo_session_secret_production', SECRET], ['ceo_pin_hash_production', H('test-ceo-pin-1')], ['operator_pin_hash_production', H(VA)], ['family_pin_hash_production', H(FAM)]]);
const upstream = []; const json = (o, status = 200, h = {}) => ({ ok: status < 400, status, headers: { get: (k) => h[k.toLowerCase()] ?? (k.toLowerCase() === 'content-type' ? 'application/json' : null) }, json: async () => o, text: async () => JSON.stringify(o) });
let dbRows = null;
globalThis.fetch = async (url, opts = {}) => { const u = String(url);
  if (u.includes('/rest/v1/ceo_auth_config')) { if ((opts.method || 'GET') === 'GET') { const m = /key=in\.\(([^)]*)\)/.exec(u), e = /key=eq\.([^&]+)/.exec(u); const ks = m ? m[1].split(',') : e ? [decodeURIComponent(e[1])] : []; return json(ks.filter((k) => cfg.has(k)).map((k) => ({ key: k, value: cfg.get(k) }))); } return json([]); }
  upstream.push({ url: u.replace('https://supabase.test', ''), method: opts.method || 'GET', body: opts.body, accept: (opts.headers || {}).Accept }); let rows = dbRows || [{ ok: 1 }]; if (/[?&]select=value(&|$)/.test(u)) rows = rows.map((x) => ({ value: x.value }));   /* PostgREST honours select=: the production page asks for the value column ONLY, so rows carry NO key */ return json(rows, 200, { 'content-range': '0-0/1' }); };
process.env.SUPABASE_URL = 'https://supabase.test'; process.env.SUPABASE_SERVICE_KEY = 'svc-test-key';
const mod = await import(pathToFileURL(path.join(repo, 'api', 'ops.js')).href + '?t=' + Math.random());
const mkRes = () => ({ code: 200, body: null, text: null, headers: {}, setHeader(k, v) { this.headers[k] = v; }, removeHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, send(t) { this.text = t; return this; }, end(t) { this.text = t; return this; } });
const sign = (o, secret) => { const p = Buffer.from(JSON.stringify({ ...o, exp: Date.now() + 36e5 })).toString('base64url'); return p + '.' + createHmac('sha256', secret).update(p).digest('base64url'); };
const ceoTok = sign({ sub: 'ceo' }, SECRET), opTok = sign({ sub: 'operator', pv: H(VA).slice(0, 12) }, createHmac('sha256', SECRET).update('mmmos-operator-session-v1').digest('base64url')), famTok = sign({ sub: 'family', pv: H(FAM).slice(0, 12) }, createHmac('sha256', SECRET).update('mmmos-family-session-v1').digest('base64url'));
const proxy = async (tokens, body) => { upstream.length = 0; const res = mkRes(); await mod.default({ method: 'POST', query: { action: 'db_proxy' }, headers: { origin: 'https://mmm-static.vercel.app' }, body: { ...tokens, ...body } }, res); return res; };
dbRows = [{ value: JSON.stringify(STATE), key: STATE_KEY }];
let r = await proxy({ operator_session_token: opTok }, { method: 'GET', path: 'app_settings?key=eq.' + STATE_KEY + '&select=value' });
const opText = r.text; const opState = JSON.parse(JSON.parse(opText)[0].value);
check('VA state read through the real handler: 200, and the response BODY contains none of the hidden data', r.code === 200 && flat(opState) === flat(P) && !/111111|222222|333333|66666|77777|88888|99999|plaid-item|ceo-secret|future-secret|NW4|AI3|Update Investment Engine/.test(opText));
r = await proxy({ ceo_session_token: ceoTok }, { method: 'GET', path: 'app_settings?key=eq.' + STATE_KEY + '&select=value' });
check('CEO read returns the full state (all hidden keys present)', r.code === 200 && JSON.parse(JSON.parse(r.text)[0].value).plaidCash === 66666);
r = await proxy({ family_session_token: famTok }, { method: 'GET', path: 'app_settings?key=eq.' + STATE_KEY + '&select=value' });
check('Family read is unchanged (Family functionality preserved)', r.code === 200 && JSON.parse(JSON.parse(r.text)[0].value).income[0].amt === 111111);
r = await proxy({ operator_session_token: opTok }, { method: 'POST', path: 'rpc/mmm_state_save', body: JSON.stringify({ p_key: STATE_KEY, p_base: STATE, p_new: { ...STATE, plaidCash: 0, tasks: STATE.tasks.map((t) => (t.id === 1 ? { ...t, status: 'done' } : t)) } }) });
const sent = JSON.parse(upstream[0].body);
check('VA save is replayed with the hidden keys STRIPPED from both p_base and p_new; its own task edit is kept', r.code === 200 && !('plaidCash' in sent.p_new) && !('plaidCash' in sent.p_base) && sent.p_new.tasks.find((t) => t.id === 1).status === 'done' && !/111111|66666|NW4/.test(upstream[0].body));
r = await proxy({ operator_session_token: opTok }, { method: 'POST', path: 'app_settings', body: JSON.stringify({ key: STATE_KEY, value: '{}' }) });
check('VA whole-row state write -> 403 and NOTHING reaches the database', r.code === 403 && upstream.length === 0);
r = await proxy({ operator_session_token: opTok }, { method: 'GET', path: 'packages?select=package_id,engine&limit=10' });
const pkgUrl = () => (upstream.find((x) => x.url.includes('/rest/v1/packages')) || {}).url || '';
check('VA package reads carry the engine filter (other businesses excluded); CEO reads do not', pkgUrl().includes('or=(engine.in.') && (await proxy({ ceo_session_token: ceoTok }, { method: 'GET', path: 'packages?select=package_id' }), !pkgUrl().includes('or=(engine')));
r = await proxy({ operator_session_token: opTok }, { method: 'GET', path: 'plaid_items?select=*' }); check('VA direct read of Plaid items -> 403, nothing upstream', r.code === 403 && upstream.length === 0);
r = await proxy({ operator_session_token: opTok }, { method: 'GET', path: 'app_settings?key=eq.plaid_items&select=value' }); check('VA read of an unlisted settings key -> 403', r.code === 403 && upstream.length === 0);
r = await proxy({}, { method: 'GET', path: 'app_settings?key=eq.' + STATE_KEY + '&select=value' }); check('anonymous state read through the proxy -> 401', r.code === 401 && upstream.length === 0);
/* ---------- 4. the REAL merge SQL: hidden data survives a VA save; VA edits apply ---------- */
let pg = null; try { pg = await import('@electric-sql/pglite'); } catch (_) {}
if (pg) {
  const db = new pg.PGlite(); await db.exec(`create role anon; create role authenticated; create table public.app_settings (key text primary key, value text, updated_at timestamptz default now());`);
  await db.exec(readFileSync(path.join(repo, 'migrations/p0_shared_state_write_guard.sql'), 'utf8')); await db.exec(readFileSync(path.join(repo, 'migrations/platform_business_state_isolation.sql'), 'utf8'));
  await db.query(`insert into app_settings(key,value) values ($1,$2)`, [STATE_KEY, JSON.stringify(STATE)]);
  const base = projectState('operator', STATE); const edited = clone(base); edited.tasks.find((t) => t.id === 1).status = 'done'; edited.tasks.push({ id: 7, engine: 'SRV Farsi', name: 'new farsi task' }); edited.srvFarsiTaskSeq = 5;
  const payload = sanitizeStateSave('operator', { p_key: STATE_KEY, p_base: base, p_new: { ...edited, plaidCash: 0, income: [], tasks: [...edited.tasks, { id: 9, engine: 'NextWave', name: 'forged' }], ceoCCDecisions: {} } });
  await db.query(`select public.mmm_state_save($1, $2::jsonb, $3::jsonb)`, [STATE_KEY, JSON.stringify(payload.p_base), JSON.stringify(payload.p_new)]);
  const after = JSON.parse((await db.query(`select value from app_settings where key=$1`, [STATE_KEY])).rows[0].value);
  check('REAL merge: every Finance/Plaid/Investment/CEO key is byte-identical after the VA save', Object.keys(SENSITIVE).every((k) => flat(after[k]) === flat(SENSITIVE[k])));
  check('REAL merge: other businesses\' tasks and engine states are untouched, the forged NextWave task was NOT added', after.tasks.filter((t) => ['AI Studio', 'NextWave', 'Investment Engine'].includes(t.engine)).length === 3 && !after.tasks.some((t) => t.id === 9) && after.engineState.NextWave === 'test' && after.nextWaveTaskSeq === 9);
  check('REAL merge: the VA\'s own edits applied (task status, new Farsi task, sequence counter)', after.tasks.find((t) => t.id === 1 && t.engine === 'SRV Farsi').status === 'done' && after.tasks.some((t) => t.id === 7) && after.srvFarsiTaskSeq === 5);
  check('REAL merge: experiment tag on the SRV English task is preserved', after.tasks.find((t) => t.id === 2).experiment.arm === 'A');
  // a malicious VA that bypasses the browser and posts finance changes straight to the proxy body is neutralised by the sanitiser, then merged
  const evil = sanitizeStateSave('operator', { p_key: STATE_KEY, p_base: base, p_new: { ...base, debts: [], portfolio: [], plaidItems: [], investmentEngine: {} } });
  await db.query(`select public.mmm_state_save($1, $2::jsonb, $3::jsonb)`, [STATE_KEY, JSON.stringify(evil.p_base), JSON.stringify(evil.p_new)]);
  const after2 = JSON.parse((await db.query(`select value from app_settings where key=$1`, [STATE_KEY])).rows[0].value);
  check('REAL merge: a crafted VA request to wipe debts/portfolio/Plaid/Investment changes nothing', flat(after2.debts) === flat(SENSITIVE.debts) && flat(after2.portfolio) === flat(SENSITIVE.portfolio) && flat(after2.plaidItems) === flat(SENSITIVE.plaidItems) && flat(after2.investmentEngine) === flat(SENSITIVE.investmentEngine));
  check('CONTROL (why the sanitiser matters): the same crafted request WITHOUT it would have wiped them', await (async () => { const d2 = new pg.PGlite(); await d2.exec(`create role anon; create role authenticated; create table public.app_settings (key text primary key, value text, updated_at timestamptz default now());`); await d2.exec(readFileSync(path.join(repo, 'migrations/p0_shared_state_write_guard.sql'), 'utf8')); await d2.exec(readFileSync(path.join(repo, 'migrations/platform_business_state_isolation.sql'), 'utf8')); await d2.query(`insert into app_settings(key,value) values ($1,$2)`, [STATE_KEY, JSON.stringify(STATE)]); try { await d2.query(`select public.mmm_state_save($1, $2::jsonb, $3::jsonb)`, [STATE_KEY, JSON.stringify(base), JSON.stringify({ ...base, debts: [], portfolio: [] })]); } catch (e) { return /MMM_STATE/.test(String(e.message)); } const a = JSON.parse((await d2.query(`select value from app_settings where key=$1`, [STATE_KEY])).rows[0].value); return flat(a.debts) !== flat(SENSITIVE.debts) || flat(a.portfolio) !== flat(SENSITIVE.portfolio); })());
} else console.log('SKIP  real-merge section (PGlite not installed)');
/* ---------- 4. regression: rows WITHOUT a key column (what the production page really requests: select=value) ---------- */
dbRows = [{ value: JSON.stringify(STATE), key: STATE_KEY }];
r = await proxy({ operator_session_token: opTok }, { method: 'GET', path: 'app_settings?key=eq.' + STATE_KEY + '&select=value' });
check('REGRESSION select=value (no key column in the rows): the VA response is still projected', r.code === 200 && !/111111|222222|333333|66666|77777|88888|99999|plaid-item|ceo-secret|future-secret|NW4|AI3/.test(r.text) && JSON.parse(JSON.parse(r.text)[0].value).tasks.every((t) => ['SRV Farsi', 'SRV English'].includes(t.engine)));
r = await proxy({ operator_session_token: opTok }, { method: 'GET', path: 'app_settings?select=value&key=in.(' + STATE_KEY + ',other_key)' });
check('REGRESSION key=in.(...)&select=value for the VA: refused by policy, nothing returned', r.code === 403 && !/111111|66666|plaid-item|NW4|AI3/.test(r.text || JSON.stringify(r.body)));
r = await proxy({ operator_session_token: opTok }, { method: 'GET', path: 'app_settings?select=value' });
check('REGRESSION select=value with no key filter for the VA: refused by policy, nothing returned', r.code === 403 && !/111111|66666|plaid-item|NW4|AI3/.test(r.text || JSON.stringify(r.body)));
const unl = filterSettingsRows('operator', [{ value: JSON.stringify(STATE) }], { stateKey: STATE_KEY, packagesBackupKey: 'mmm_packages_backup' });
check('UNIT defence in depth: an UNLABELED row with the shape of the shared state is projected even with no requested key', !/111111|66666|plaid-item|NW4|AI3/.test(JSON.stringify(unl)) && JSON.parse(unl[0].value).tasks.every((t) => ['SRV Farsi', 'SRV English'].includes(t.engine)));
dbRows = [{ value: JSON.stringify({ srv_farsi_flag: 'on' }), key: 'srv_farsi_retain_original_audio' }];
r = await proxy({ operator_session_token: opTok }, { method: 'GET', path: 'app_settings?key=eq.srv_farsi_retain_original_audio&select=value' });
check('REGRESSION a non-state row (small settings value) is returned unchanged to the VA', r.code === 200 && JSON.parse(JSON.parse(r.text)[0].value).srv_farsi_flag === 'on');
r = await proxy({ ceo_session_token: ceoTok }, { method: 'GET', path: 'app_settings?key=eq.' + STATE_KEY + '&select=value' }); dbRows = [{ value: JSON.stringify(STATE), key: STATE_KEY }];
r = await proxy({ ceo_session_token: ceoTok }, { method: 'GET', path: 'app_settings?key=eq.' + STATE_KEY + '&select=value' });
check('REGRESSION CEO read with select=value still returns the FULL state', r.code === 200 && JSON.parse(JSON.parse(r.text)[0].value).plaidCash === 66666);

/* ---------- 5. scope hardening: response shapes, selects, untagged drafts, other tables, RPC response ---------- */
const lastUp = () => upstream[upstream.length - 1] || {};
dbRows = [{ value: JSON.stringify(STATE), key: STATE_KEY }];
r = await proxy({ operator_session_token: opTok }, { method: 'GET', path: 'app_settings?key=eq.' + STATE_KEY + '&select=v:value' });
check('SCOPE alias select (select=v:value) for the VA -> 403, nothing upstream', r.code === 403 && upstream.length === 0);
r = await proxy({ operator_session_token: opTok }, { method: 'GET', path: 'app_settings?key=eq.' + STATE_KEY + '&select=value->tasks' });
check('SCOPE JSON-path select for the VA -> 403', r.code === 403 && upstream.length === 0);
r = await proxy({ operator_session_token: opTok }, { method: 'GET', path: 'app_settings?key=eq.' + STATE_KEY + '&select=value&select=key' });
check('SCOPE repeated select for the VA -> 403', r.code === 403 && upstream.length === 0);
r = await proxy({ operator_session_token: opTok }, { method: 'GET', path: 'app_settings?key=eq.' + STATE_KEY + '&select=key,value' });
check('SCOPE plain select=key,value still works for the VA', r.code === 200);
r = await proxy({ operator_session_token: opTok }, { method: 'GET', path: 'app_settings?key=eq.' + STATE_KEY + '&select=value', headers: { Accept: 'application/vnd.pgrst.object+json' } });
check('SCOPE client Accept (single-object form) is NOT forwarded for the VA (always the JSON array)', r.code === 200 && !/vnd.pgrst/.test(JSON.stringify(upstream.map((x) => x.accept || ''))) );
r = await proxy({ ceo_session_token: ceoTok }, { method: 'GET', path: 'app_settings?key=eq.' + STATE_KEY + '&select=value', headers: { Accept: 'application/vnd.pgrst.object+json' } });
check('SCOPE CEO keeps the client Accept (unchanged behaviour)', r.code === 200 && upstream.some((x) => /vnd.pgrst/.test(x.accept || '')));
// single-object response shape is projected anyway (defence in depth, pure)
const single = filterSettingsRows('operator', { value: JSON.stringify(STATE) }, { stateKey: STATE_KEY, packagesBackupKey: 'mmm_packages_backup' });
check('SCOPE a single-OBJECT response (not an array) is projected too', !/111111|66666|plaid-item|NW4|AI3/.test(JSON.stringify(single)));
// untagged drafts: only when linked to an SRV task
dbRows = [{ value: JSON.stringify(STATE), key: STATE_KEY }];
r = await proxy({ operator_session_token: opTok }, { method: 'GET', path: 'packages?select=package_id&limit=10' });
const pu = decodeURIComponent(pkgUrl());
const srvIds = STATE.tasks.filter((t) => ['SRV Farsi', 'SRV English'].includes(t.engine)).map((t) => String(t.id));
check('SCOPE VA packages: untagged drafts only when tied to an SRV task (task id list, not "all untagged")', /and\(engine\.is\.null,task_id\.in\.\(/.test(pu) && srvIds.every((id) => pu.includes(id)) && STATE.tasks.filter((t) => !['SRV Farsi', 'SRV English'].includes(t.engine)).every((t) => !new RegExp('task_id\\.in\\.\\([^)]*\\b' + String(t.id) + '\\b').test(pu)));
dbRows = [{ ok: 1 }];   // the state lookup fails to yield tasks -> fail closed: tagged SRV packages only
const realNow = Date.now; Date.now = () => realNow() + 60000;   // let the 20 s task-list cache expire so the failed lookup is actually exercised
r = await proxy({ operator_session_token: opTok }, { method: 'GET', path: 'packages?select=package_id&limit=10' });
check('SCOPE VA packages fail closed (no task list): tagged SRV packages only, no untagged', /or=\(engine\.in\.\("SRV Farsi","SRV English"\)\)/.test(decodeURIComponent(pkgUrl())) && !/is\.null/.test(decodeURIComponent(pkgUrl())));
Date.now = realNow;
dbRows = [{ value: JSON.stringify(STATE), key: STATE_KEY }];
for (const [tbl, needle] of [['youtube_channels', 'mmm_engine=in.'], ['youtube_videos', 'channel_id=in.(UC0nzWQX6AaUqlF5FozNpWPg,UCCUa5BLzGh2eRBoqqWBCK_g)'], ['youtube_videos_analytics', 'channel_id=in.(UC0nzWQX6AaUqlF5FozNpWPg,UCCUa5BLzGh2eRBoqqWBCK_g)'], ['channel_strategy', 'engine=in.'], ['optimization_rules', 'engine=in.']]) {
  r = await proxy({ operator_session_token: opTok }, { method: 'GET', path: tbl + '?select=*&limit=5' });
  check('SCOPE VA read of ' + tbl + ' carries the SRV business filter', r.code === 200 && decodeURIComponent(lastUp().url).includes(needle));
  r = await proxy({ ceo_session_token: ceoTok }, { method: 'GET', path: tbl + '?select=*&limit=5' });
  check('SCOPE CEO read of ' + tbl + ' is unfiltered', r.code === 200 && !/in\.\(/.test(decodeURIComponent(lastUp().url)));
}
r = await proxy({ operator_session_token: opTok }, { method: 'GET', path: 'app_settings?key=eq.mmm_cdp_overrides&select=value' });
check('SCOPE VA can no longer read the CEO decision overrides key -> 403', r.code === 403 && upstream.length === 0);
r = await proxy({ ceo_session_token: ceoTok }, { method: 'GET', path: 'app_settings?key=eq.mmm_cdp_overrides&select=value' });
check('SCOPE CEO still can', r.code === 200);
// the save RPC returns the merged state: the VA must get the projection of it
dbRows = STATE;   // upstream replies with the FULL merged state object
r = await proxy({ operator_session_token: opTok }, { method: 'POST', path: 'rpc/mmm_state_save', body: JSON.stringify({ p_key: STATE_KEY, p_base: STATE, p_new: STATE }) });
check('SCOPE VA save: the RPC RESPONSE (the merged state) is projected - no Finance / Plaid / other-business data comes back', r.code === 200 && !/111111|66666|plaid-item|NW4|AI3|ceo-secret|future-secret/.test(r.text || JSON.stringify(r.body)) && JSON.parse(r.text).tasks.every((t) => ['SRV Farsi', 'SRV English'].includes(t.engine)));
r = await proxy({ ceo_session_token: ceoTok }, { method: 'POST', path: 'rpc/mmm_state_save', body: JSON.stringify({ p_key: STATE_KEY, p_base: STATE, p_new: STATE }) });
check('SCOPE CEO save response is the full merged state (unchanged)', r.code === 200 && JSON.parse(r.text).plaidCash === 66666);
dbRows = null;

const bad = R.filter((x) => !x).length; console.log(`\n${R.length} checks, ${bad} failed`); process.exit(bad ? 1 : 0);
