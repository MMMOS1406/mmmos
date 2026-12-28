// AUTH01 option E: the real api/ops.js with synthetic PINs and keys, isolated database, no network.   node tests/auth/test_va_browser.mjs
import { webcrypto as wc, createHash } from 'node:crypto'; import fs from 'node:fs';
import { startEnv, PINS } from '../briefs/env.mjs'; import * as VB from '../../lib/vaBrowser.mjs';
const log = console.log; const lines = []; for (const k of ['log', 'warn', 'error']) console[k] = (...a) => lines.push(a.map(String).join(' '));
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; log((c ? 'PASS ' : 'FAIL ') + n + (c || x === undefined ? '' : '  ' + JSON.stringify(x))); };
const env = await startEnv(); const realNow = Date.now; const DAY = 86400e3, HOUR = 3600e3;
const b64 = (u) => Buffer.from(u).toString('base64url');
const newKey = async () => { const k = await wc.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']); const j = await wc.subtle.exportKey('jwk', k.publicKey); return { priv: k.privateKey, pub: { kty: j.kty, crv: j.crv, x: j.x, y: j.y } }; };
const proof = async (k, at = Date.now()) => ({ at, sig: b64(new Uint8Array(await wc.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k.priv, new TextEncoder().encode('mmmos-va-browser:' + at)))) });
const call = async (action, body = {}, { cookie, headers = {}, method = 'POST', origin = env.origin } = {}) => { const r = await fetch(env.origin + '/api/ops?action=' + action, { method, headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}), ...(cookie ? { cookie } : {}), ...headers }, body: method === 'GET' ? undefined : JSON.stringify(body) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (_) {} return { s: r.status, j, t, set: r.headers.get('set-cookie') }; };
const cfg = async (k) => { const r = await env.db.query('select value from ceo_auth_config where key=$1', [k]); return r.rows[0] ? r.rows[0].value : null; };
const put = (k, v) => env.db.query('insert into ceo_auth_config(key,value) values($1,$2) on conflict(key) do update set value=excluded.value', [k, v]);
const editGrant = async (f) => { const g = JSON.parse(await cfg(VB.GRANT_KEY)); f(g); await put(VB.GRANT_KEY, JSON.stringify(g)); };
const iso = (t) => new Date(t).toISOString();
let CEO = await env.login('ceo'), VA = await env.login('operator'); const FAM = await env.login('family');
const admin = (op, x = {}) => call('va_browser_admin', { op, ceo_session_token: CEO, ...x });
const ask = async (k, tok = VA) => { const r = await call('va_browser_request', { device_key: k.pub, operator_session_token: tok }); return { ...r, cookie: r.set ? r.set.split(';')[0] : null }; };
const enter = async (cookie, k, x) => call('va_browser_session', await proof(k), { cookie, ...x });
const usable = async (tok) => (await call('operator_check_session', { operator_session_token: tok })).j.ok === true;
const A = await newKey(), B = await newKey();

// 1. off by default
ok('off by default: status says off, nothing stored', (await admin('status')).j.on === false && (await cfg(VB.SWITCH_KEY)) === null);
ok('off: a request is refused and sets no cookie', await (async () => { const r = await ask(A); return r.s === 409 && !r.set && (await cfg(VB.REQUEST_KEY)) === null; })());
ok('off: the answer of the existing session check is unchanged', JSON.stringify((await call('operator_check_session', { operator_session_token: VA })).j) === '{"ok":true}');
ok('off: the PIN still signs the VA in', !!(await env.login('operator')));

// 2. only the CEO manages it
for (const [n, h] of [['nobody', {}], ['the VA', { 'x-mmm-operator-session': VA }], ['Family', { 'x-mmm-family-session': FAM }], ['a forged CEO pass', { 'x-mmm-ceo-session': 'eyJzdWIiOiJjZW8ifQ.AAAA' }]]) { let bad = 0; for (const op of ['status', 'on', 'approve', 'decline', 'remove', 'off']) if ((await call('va_browser_admin', { op }, { headers: h })).s !== 401) bad++; ok('management is refused for ' + n, bad === 0); }
ok('management from another website is refused', (await call('va_browser_admin', { op: 'on', ceo_session_token: CEO }, { origin: 'https://evil.example' })).s === 403 && (await cfg(VB.SWITCH_KEY)) === null);
await admin('on');

// 3. asking and approving
ok('a request needs the VA signed in with the PIN', (await ask(A, '')).s === 401 && (await ask(A, FAM)).s === 401 && (await ask(A, CEO)).s === 401 && (await ask(A, 'x.y')).s === 401);
ok('a request without a proper device key is refused', (await call('va_browser_request', { operator_session_token: VA })).s === 400 && (await call('va_browser_request', { operator_session_token: VA, device_key: { ...A.pub, d: 'x', x: 'short' } })).s === 400);
const a1 = await ask(A); const secret = a1.cookie.split('.')[1];
ok('the cookie is protected: HttpOnly, Secure, SameSite=Strict, this site only, 180 days', /^__Host-mmm-va-browser=/.test(a1.set) && ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', 'Max-Age=15552000'].every((x) => a1.set.includes(x)) && !/domain=/i.test(a1.set), a1.set.replace(secret, '…'));
ok('the key is not in the answer, and the server stores only its hash', !a1.t.includes(secret) && !(await cfg(VB.REQUEST_KEY)).includes(secret) && (await cfg(VB.REQUEST_KEY)).includes(createHash('sha256').update(secret).digest('hex')));
ok('before approval the browser gets nothing', (await enter(a1.cookie, A)).s === 401);
ok('the CEO sees the same code the VA sees', (await admin('status')).j.waiting.code === a1.j.code && /^[0-9A-F]{6}$/.test(a1.j.code));
ok('approval with another code is refused', (await admin('approve', { code: '000000' })).s === 409 && (await admin('approve')).s === 409);
{ const r = JSON.parse(await cfg(VB.REQUEST_KEY)); await put(VB.REQUEST_KEY, JSON.stringify({ ...r, requested_at: iso(Date.now() - 16 * 60e3) })); ok('a request older than 15 minutes cannot be approved', (await admin('approve', { code: a1.j.code })).s === 409); await put(VB.REQUEST_KEY, JSON.stringify(r)); }
ok('the CEO approves', (await admin('approve', { code: a1.j.code })).j.browser.state === 'active');
ok('the same request cannot be approved twice', (await admin('approve', { code: a1.j.code })).s === 409);
let e1 = await enter(a1.cookie, A); const P1 = e1.j && e1.j.operator_session_token;
ok('the approved browser gets a VA pass without the PIN', e1.s === 200 && await usable(P1), e1.j);
ok('the pass lasts 12 hours', Math.abs(Date.parse(e1.j.expires_at) - Date.now() - 12 * HOUR) < 5000);

// 4. wrong, copied or stolen key
const bad = async (n, p) => ok('refused: ' + n, await (async () => { const r = await p; return r.s === 401 && r.t === '{"ok":false,"error":"browser_not_remembered"}'; })());
await bad('no cookie', enter(undefined, A)); await bad('wrong key in the cookie', enter(a1.cookie.slice(0, -4) + (a1.cookie.endsWith('AAAA') ? 'BBBB' : 'AAAA'), A)); await bad('two cookies', enter(a1.cookie + '; ' + a1.cookie, A));
await bad('unknown browser number', enter(a1.cookie.replace(/=[0-9a-f]{24}/, '=' + 'a'.repeat(24)), A));
await bad('the cookie copied to another browser (other device key)', enter(a1.cookie, B));
await bad('the cookie alone', call('va_browser_session', {}, { cookie: a1.cookie })); await bad('a device proof that is 6 minutes old', (async () => call('va_browser_session', await proof(A, Date.now() - 6 * 60e3), { cookie: a1.cookie }))());
await bad('a device proof with a changed time', (async () => call('va_browser_session', { ...(await proof(A)), at: Date.now() + 1000 }, { cookie: a1.cookie }))());
await bad('the key in the body instead of the cookie', (async () => call('va_browser_session', { ...(await proof(A)), cookie: a1.cookie, id: a1.cookie }))());
await bad('another website', enter(a1.cookie, A, { origin: 'https://evil.example' })); await bad('no origin', enter(a1.cookie, A, { origin: null })); await bad('a request marked cross-site', enter(a1.cookie, A, { headers: { 'sec-fetch-site': 'cross-site' } })); await bad('GET', call('va_browser_session', null, { cookie: a1.cookie, method: 'GET' }));
ok('refused: a changed pass', !(await usable(P1.slice(0, -4) + 'AAAA')) && !(await usable('AAAA' + P1.slice(4))));
ok('the cookie alone opens nothing else', (await call('db_proxy', { method: 'GET', path: 'packages?select=id' }, { cookie: a1.cookie })).s === 401 && (await call('operator_check_session', {}, { cookie: a1.cookie })).j.ok === false);
ok('a remembered browser cannot ask for its own renewal of approval (PIN needed)', (await ask(A, P1)).s === 401);

// 5. what the pass may do: exactly the VA role
const src = fs.readFileSync(new URL('../../api/ops.js', import.meta.url), 'utf8'); const actions = [...new Set([...src.matchAll(/if \(action === '([a-z0-9_]+)'/g)].map((m) => m[1]))];
{ const H = { operator: (t) => ({ headers: { 'x-mmm-operator-session': t } }) }; const { ACTION_ROLE_POLICY } = await import('../../lib/actionPolicy.mjs'); const ceoOnly = Object.keys(ACTION_ROLE_POLICY).filter((a) => !ACTION_ROLE_POLICY[a].includes('operator')); let open = []; for (const a of ceoOnly) if ((await call(a, { operator_session_token: P1 }, H.operator(P1))).s !== 403) open.push(a); ok(`${ceoOnly.length} actions the VA role may not use stay refused`, !open.length && ceoOnly.length > 5, open);
  const named = actions.filter((a) => /finance|plaid|portfolio|family_|auth_set|publish_auth|cdp_approve|pin/.test(a) && !/login|check_session|nextwave_finance|nwfp/.test(a)); const diff = []; for (const a of named) { const x = await call(a, { operator_session_token: P1 }, H.operator(P1)), y = await call(a, { operator_session_token: VA }, H.operator(VA)); if (x.s !== 403 || y.s !== 401) diff.push([a, x.s, y.s]); } ok(`${named.length} Finance, Family, PIN and approval actions are refused, as they are for a PIN sign-in`, !diff.length && named.length > 5, diff);
  const refused = []; for (const a of ['publish_auth_status', 'publish_auth_set_operator_pin', 'publish_auth_set_mode', 'auth_set_family_pin', 'auth_set_ceo_pin', 'cdp_approve']) { const r = await call(a, { operator_session_token: P1, ceo_session_token: P1, pin: '99887766' }, { headers: { 'x-mmm-ceo-session': P1, 'x-mmm-family-session': P1 } }); if (r.s !== 400) refused.push([a, r.s]); } ok('the pass is refused as a CEO pass for PINs, modes and approvals', !refused.length, refused);
  ok('the pass is not a CEO or Family pass', (await call('ceo_check_session', { ceo_session_token: P1 })).j.ok !== true && (await call('family_check_session', { family_session_token: P1 })).j.ok !== true);
  await env.setSetting('mmm_finance_v118', { tasks: [{ id: 1, engine: 'SRV Farsi' }], income: [{ id: 1, amount: 987654 }], portfolio: { total: 123456 }, debts: [{ id: 2, balance: 5550123 }] }); const st = await call('db_proxy', { method: 'GET', path: 'app_settings?key=eq.mmm_finance_v118&select=value', operator_session_token: P1 }), sv = await call('db_proxy', { method: 'GET', path: 'app_settings?key=eq.mmm_finance_v118&select=value', operator_session_token: VA }); ok('the shared data comes without any Finance figure, same as with the PIN', st.s === 200 && st.t === sv.t && !/987654|123456|5550123/.test(st.t));
  ok('the sign-in table cannot be read or written through the page', (await call('db_proxy', { method: 'GET', path: 'ceo_auth_config?select=key,value', operator_session_token: P1 })).s >= 400 && (await call('db_proxy', { method: 'GET', path: 'ceo_auth_config?select=key,value', ceo_session_token: CEO })).s >= 400); }

// 6. limits
Date.now = () => realNow() + 12 * HOUR + 1000; ok('after 12 hours the pass has ended', !(await usable(P1)));
const e2 = await enter(a1.cookie, A); ok('the browser renews it for another 12 hours without the PIN', e2.s === 200 && await usable(e2.j.operator_session_token)); Date.now = realNow;
await editGrant((g) => { g.last_used_at = iso(Date.now() - 29 * DAY); g.approved_at = iso(Date.now() - 60 * DAY); }); ok('used 29 days ago: still remembered', (await enter(a1.cookie, A)).s === 200);
await editGrant((g) => { g.last_used_at = iso(Date.now() - 30 * DAY); }); ok('not used for 30 days: ended', (await enter(a1.cookie, A)).s === 401 && (await admin('status')).j.browser.state === 'expired');
await editGrant((g) => { g.last_used_at = iso(Date.now()); g.approved_at = iso(Date.now() - 180 * DAY + 2 * HOUR); }); const e3 = await enter(a1.cookie, A); ok('2 hours before day 180: the pass is cut to 2 hours', e3.s === 200 && Math.abs(Date.parse(e3.j.expires_at) - Date.now() - 2 * HOUR) < 5000);
await editGrant((g) => { g.last_used_at = iso(Date.now()); g.approved_at = iso(Date.now() - 180 * DAY); }); ok('day 180: ended even if used every day, open passes too', (await enter(a1.cookie, A)).s === 401 && !(await usable(e3.j.operator_session_token)));
await editGrant((g) => { g.last_used_at = 'x'; g.approved_at = iso(Date.now()); }); ok('a damaged record is refused', (await enter(a1.cookie, A)).s === 401);
const again = async (k) => { const r = await ask(k); await admin('approve', { code: r.j.code }); const e = await enter(r.cookie, k); return { cookie: r.cookie, tok: e.j && e.j.operator_session_token }; };

// 7. ending it
let x = await again(A); ok('ready: approved again', await usable(x.tok)); const pinPass = await env.login('operator');
await admin('remove'); ok('removal ends the open pass at once', !(await usable(x.tok)) && (await call('db_proxy', { method: 'GET', path: 'packages?select=id', operator_session_token: x.tok })).s === 401); ok('removal stops renewal', (await enter(x.cookie, A)).s === 401); ok('removal erases the stored key data', !/hash|jwk/.test(await cfg(VB.GRANT_KEY))); ok('a PIN sign-in is not affected by removal', await usable(pinPass));
{ x = await again(A); const inner = globalThis.fetch; let hit = 0; globalThis.fetch = async (u, o) => { if (o && o.method === 'PATCH' && /va_browser_grant&value=eq/.test(String(u)) && !hit++) await admin('remove'); return inner(u, o); }; const r = await enter(x.cookie, A); globalThis.fetch = inner; ok('a removal at the same moment as a renewal wins', hit > 0 && r.s === 401 && (await admin('status')).j.browser.state === 'removed'); }
x = await again(A); const y = await again(B); ok('one browser at a time: a new approval ends the old browser', !(await usable(x.tok)) && (await enter(x.cookie, A)).s === 401 && await usable(y.tok));
{ const r = await Promise.all([1, 2, 3].map(() => enter(y.cookie, B))); ok('three tabs renewing together all succeed', r.every((q) => q.s === 200), r.map((q) => q.s)); }
{ const r = await ask(A); await admin('decline'); ok('the CEO can decline: nothing granted, the remembered browser stays', (await admin('status')).j.waiting === null && (await enter(r.cookie, A)).s === 401 && await usable(y.tok)); }
await admin('off'); ok('switch off: open pass and renewal end at once, the PIN works', !(await usable(y.tok)) && (await enter(y.cookie, B)).s === 401 && await usable(await env.login('operator')));
await admin('on'); ok('switch on again: the approved browser works again', (await enter(y.cookie, B)).s === 200);
{ // together with the closed actions: a remembered VA reaches the VA's newly closed actions and files, and only those
  const { ACTION_ACCESS } = await import('../../lib/actionAccess.mjs'); const tk = (await enter(y.cookie, B)).j.operator_session_token, H = { 'x-mmm-operator-session': tk }; const wrong = [];
  const { decide } = await import('../../lib/vaMusic.mjs');
  for (const [a, v] of ACTION_ACCESS) if (v.check === 'here') { const r = await call(a, { operator_session_token: tk }, { headers: H }); if ((r.s === 403 && !/srv_studio_v2_off/.test(r.t)) === decide(a, { body: {} }).allow || (r.s !== 403 && !v.roles.includes('operator'))) wrong.push([a, r.s, r.j && r.j.error]); }
  ok('all newly closed actions: refused to the remembered browser unless the music list names them', !wrong.length, wrong);
  const file = async (p, method, t) => (await fetch(env.origin + p, { method, headers: { 'content-type': 'application/json', 'x-mmm-operator-session': t }, body: method === 'GET' ? undefined : '{}' })).status; const F = [['/api/generate', 'POST'], ['/api/youtube/detect', 'GET'], ['/api/packages/sync', 'GET'], ['/api/youtube/status', 'GET']], C = [['/api/queue/status', 'GET'], ['/api/reports/weekly', 'GET']];
  const got = []; for (const [p, m] of F) got.push(await file(p, m, tk)); const no = []; for (const [p, m] of C) no.push(await file(p, m, tk)); ok('channel status answers the remembered browser; a song without a business, the all-business package sync, the queue and the weekly report do not', got.join() === '403,403,403,200' && no.every((c) => c === 401), { got, no });
  await admin('off'); const off = []; for (const [p, m] of F) off.push(await file(p, m, tk)); ok('switch off: those files refuse the open pass at once', off.every((c) => c === 401), off); await admin('on'); }
await call('publish_auth_set_operator_pin', { pin: 'iso-new-pin-8842', ceo_session_token: CEO }); ok('a new VA PIN ends the remembered browser and its open pass', !(await usable(y.tok)) && (await enter(y.cookie, B)).s === 401 && (await admin('status')).j.browser.state === 'pin_changed');

// 8. failure and rollback
{ const inner = globalThis.fetch; globalThis.fetch = async (u, o) => (/ceo_auth_config/.test(String(u)) && /supabase/.test(String(u)) ? new Response('{}', { status: 500 }) : inner(u, o)); ok('if the sign-in settings cannot be read, the answer is no', (await enter(y.cookie, B)).s === 401); globalThis.fetch = inner; }
if (process.argv[2]) {   // the released server code (its repo root is the argument), same database, same pass
  await admin('on'); const nv = await env.login('operator').catch(() => null); const z = await (async () => { await put('operator_pin_hash_production', createHash('sha256').update(PINS.va).digest('hex')); VA = await env.login('operator'); return again(A); })(); const live = await usable(z.tok);
  const old = (await import(new URL('file://' + process.argv[2] + '/api/ops.js').href)).default; const run = async (tok, action) => { let code = 200, j = null; const res = { setHeader() {}, removeHeader() {}, getHeader() {}, status(c) { code = c; return this; }, json(o) { j = o; return this; }, send() { return this; }, end() { return this; } }; await old({ method: 'POST', query: { action }, headers: { 'x-mmm-operator-session': tok, cookie: z.cookie }, body: { operator_session_token: tok, method: 'GET', path: 'packages?select=id' } }, res); return { code, j }; };
  ok('rollback: the released server refuses a remembered pass and still accepts a PIN sign-in', live && (await run(z.tok, 'operator_check_session')).j.ok === false && (await run(z.tok, 'db_proxy')).code === 401 && (await run(VA, 'operator_check_session')).j.ok === true);
}
ok('no PIN, key, cookie or pass was written to the server log', ![PINS.ceo, PINS.va, secret, P1, x.tok, y.tok, 'iso-new-pin-8842', y.cookie.split('.')[1]].some((v) => lines.some((l) => l.includes(v))));
log(`${pass} passed, ${fail} failed`); await env.stop(); process.exit(fail ? 1 : 0);
