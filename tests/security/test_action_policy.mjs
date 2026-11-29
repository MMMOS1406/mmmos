// STAGE 4 — the read-action session policy through the REAL api/ops.js router (fake database, no network). Every action in lib/actionPolicy.mjs must refuse anonymous
// and wrong-role callers with 401 BEFORE touching data, and answer a correct-role caller (token in the body OR in the X-MMM-*-Session header).
//   node tests/security/test_action_policy.mjs
import path from 'node:path'; import { pathToFileURL, fileURLToPath } from 'node:url'; import { createHmac, createHash } from 'node:crypto';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'); process.chdir(repo);
const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`); };
const { ACTION_ROLE_POLICY, roleAllowed } = await import(pathToFileURL(path.join(repo, 'lib/actionPolicy.mjs')).href);
const SECRET = 's', H = (x) => createHash('sha256').update(x).digest('hex'), VA = 'va-pin-a', FAM = 'fam-pin-b';
const cfg = new Map([['ceo_session_secret_production', SECRET], ['ceo_pin_hash_production', H('ceo-pin')], ['operator_pin_hash_production', H(VA)], ['family_pin_hash_production', H(FAM)]]);
let dbCalls = 0; const SENS = 'SENS-9';
const json = (o, status = 200) => ({ ok: status < 400, status, headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'application/json' : null) }, json: async () => o, text: async () => JSON.stringify(o) });
globalThis.fetch = async (url) => { const u = String(url); if (u.includes('/rest/v1/ceo_auth_config')) { const m = /key=in\.\(([^)]*)\)/.exec(u), e = /key=eq\.([^&]+)/.exec(u); const ks = m ? m[1].split(',') : e ? [decodeURIComponent(e[1])] : []; return json(ks.filter((k) => cfg.has(k)).map((k) => ({ key: k, value: cfg.get(k) }))); } if (u.includes('supabase.test')) { dbCalls++; return json([{ id: 1, v: SENS }]); } return json({}, 500); };
process.env.SUPABASE_URL = 'https://supabase.test'; process.env.SUPABASE_SERVICE_KEY = 'svc-service-key-long-enough-0123456789-abcdefghij'; process.env.CRON_SECRET = 'c';
const mod = await import(pathToFileURL(path.join(repo, 'api/ops.js')).href + '?t=' + Math.random());
const mkRes = () => ({ code: 200, body: null, text: null, headers: {}, setHeader() {}, removeHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, send(t) { this.text = t; return this; }, end(t) { this.text = t; return this; }, write() {}, getHeader() {} });
const sign = (o, secret) => { const p = Buffer.from(JSON.stringify({ ...o, exp: Date.now() + 36e5 })).toString('base64url'); return p + '.' + createHmac('sha256', secret).update(p).digest('base64url'); };
const T = { ceo: sign({ sub: 'ceo' }, SECRET), operator: sign({ sub: 'operator', pv: H(VA).slice(0, 12) }, createHmac('sha256', SECRET).update('mmmos-operator-session-v1').digest('base64url')), family: sign({ sub: 'family', pv: H(FAM).slice(0, 12) }, createHmac('sha256', SECRET).update('mmmos-family-session-v1').digest('base64url')) };
const call = async (action, role, via) => { const res = mkRes(); const headers = { origin: 'https://mmm-static.vercel.app' }; const body = { action }; const query = { action };
  if (role) { if (via === 'header') headers[{ ceo: 'x-mmm-ceo-session', operator: 'x-mmm-operator-session', family: 'x-mmm-family-session' }[role]] = T[role]; else if (via === 'query') query[role + '_session_token'] = T[role]; else body[role + '_session_token'] = T[role]; }
  dbCalls = 0; try { await mod.default({ method: via === 'query' ? 'GET' : 'POST', query, headers, body, socket: {} }, res); } catch (e) { return { code: 'ERR', dbCalls }; } return { code: res.code, dbCalls, leak: (JSON.stringify(res.body || '') + String(res.text || '')).includes(SENS) }; };
const names = Object.keys(ACTION_ROLE_POLICY);
let anonBad = [], wrongBad = [], rightBad = [], hdrBad = [];
for (const a of names) {
  const an = await call(a, null); if (an.code !== 401 || an.dbCalls > 0 || an.leak) anonBad.push(a + ':' + an.code);
  for (const role of ['ceo', 'operator', 'family']) { const allowed = ACTION_ROLE_POLICY[a].includes(role); const r = await call(a, role); if (!allowed && r.code !== 401) wrongBad.push(a + '/' + role + ':' + r.code); if (allowed && r.code === 401) rightBad.push(a + '/' + role + ':' + r.code); }
  const h = ACTION_ROLE_POLICY[a][0]; const rh = await call(a, h, 'header'); if (rh.code === 401) hdrBad.push(a + '/' + h);
}
check(`${names.length} gated actions: anonymous callers get 401 and NOTHING reaches the database`, anonBad.length === 0, anonBad.join(' '));
check('wrong-role callers (e.g. VA on CEO-only, Family on VA-only) get 401', wrongBad.length === 0, wrongBad.join(' '));
check('correct-role callers are NOT refused by the gate (body token)', rightBad.length === 0, rightBad.join(' '));
check('the session may arrive in the X-MMM-*-Session HEADER (token never in the URL)', hdrBad.length === 0, hdrBad.join(' '));
const q = await call('get_notifications', 'operator', 'query'); check('query-string token still accepted for older open tabs', q.code !== 401);
const forged = await (async () => { const res = mkRes(); await mod.default({ method: 'POST', query: { action: 'finance_snapshot_list' }, headers: { 'x-mmm-ceo-session': T.ceo.slice(0, -3) + 'AAA' }, body: {}, socket: {} }, res); return res.code; })(); check('a forged CEO token in the header is refused', forged === 401);
const famAsCeo = await (async () => { const res = mkRes(); await mod.default({ method: 'POST', query: { action: 'finance_snapshot_list' }, headers: { 'x-mmm-ceo-session': T.family }, body: {}, socket: {} }, res); return res.code; })(); check('a Family token presented as a CEO token is refused', famAsCeo === 401);
check('roleAllowed(): unknown actions are not governed by this table; known ones follow it', roleAllowed('some_other_action', null) === true && roleAllowed('finance_snapshot_list', 'operator') === false && roleAllowed('finance_snapshot_list', 'ceo') === true);
check('finance / CEO-decision / engineering / roadmap actions are CEO-only (never VA or Family)', ['finance_snapshot_list', 'cdp_list', 'decision_engine', 'engineering_brain_load', 'roadmap_load'].every((a) => ACTION_ROLE_POLICY[a].join() === 'ceo'));
// the server's own hops (strategy recompute) must still work now that the actions they read are gated: the derived internal signature is accepted, a wrong one is not
const { cronSignature } = await import(pathToFileURL(path.join(repo, 'lib/cronAuth.mjs')).href);
const internal = async (action, sig) => { const res = mkRes(); await mod.default({ method: 'GET', query: { action }, headers: { 'x-mmm-cron': sig }, body: {}, socket: {} }, res); return res.code; };
check('internal signed hop is accepted for gated reads (daily strategy recompute keeps working); wrong signature refused', (await internal('decision_engine', cronSignature('internal_read', 'svc-service-key-long-enough-0123456789-abcdefghij'))) !== 401 && (await internal('decision_engine', cronSignature('internal_read', 'WRONG'))) === 401 && (await internal('finance_snapshot_list', 'x'.repeat(64))) === 401);
const bad = R.filter((x) => !x).length; console.log(`\n${R.length} checks, ${bad} failed`); process.exit(bad ? 1 : 0);
