// STAGE 4 — API authorization audit: calls EVERY api/ops.js action with (a) no session, (b) a VA (operator) session, (c) a Family session, against a fake database + stubbed network.
// Purpose: prove which actions a VA / anonymous caller can reach, and that Finance/Plaid/Investment/CEO-only actions refuse them. No production, synthetic data only.
//   node tests/security/audit_actions.mjs [--write-report path]
import path from 'node:path'; import fs from 'node:fs'; import { pathToFileURL, fileURLToPath } from 'node:url'; import { createHmac, createHash } from 'node:crypto';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'); process.chdir(repo);
const actions = [...fs.readFileSync('api/ops.js', 'utf8').matchAll(/action === '([a-zA-Z0-9_]+)'/g)].map((m) => m[1]).filter((v, i, a) => a.indexOf(v) === i).sort();
const SECRET = 'audit-secret', H = (s) => createHash('sha256').update(s).digest('hex'), VA = 'audit-va-pin-1', FAM = 'audit-fam-pin-2';
const cfg = new Map([['ceo_session_secret_production', SECRET], ['ceo_pin_hash_production', H('audit-ceo-pin')], ['operator_pin_hash_production', H(VA)], ['family_pin_hash_production', H(FAM)]]);
const SENS = 'SENSITIVE-MARKER-4242';
const json = (o, status = 200) => ({ ok: status < 400, status, headers: { get: (k) => (k.toLowerCase() === 'content-type' ? 'application/json' : null) }, json: async () => o, text: async () => JSON.stringify(o) });
globalThis.fetch = async (url, opts = {}) => { const u = String(url);
  if (u.includes('/rest/v1/ceo_auth_config')) { const m = /key=in\.\(([^)]*)\)/.exec(u), e = /key=eq\.([^&]+)/.exec(u); const ks = m ? m[1].split(',') : e ? [decodeURIComponent(e[1])] : []; return json(ks.filter((k) => cfg.has(k)).map((k) => ({ key: k, value: cfg.get(k) }))); }
  if (u.includes('supabase.test')) return json([{ key: 'x', value: SENS, id: 1, secret: SENS }]);
  return json({ error: 'network stubbed' }, 500); };      // every external service (Plaid, YouTube, Anthropic, GitHub…) is unreachable
process.env.SUPABASE_URL = 'https://supabase.test'; process.env.SUPABASE_SERVICE_KEY = 'svc-test-key'; process.env.ANTHROPIC_API_KEY = 'x'; process.env.CRON_SECRET = 'cron-x';
const mod = await import(pathToFileURL(path.resolve('api/ops.js')).href + '?t=' + Math.random());
const mkRes = () => ({ code: 200, body: null, text: null, headers: {}, setHeader() {}, removeHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, send(t) { this.text = t; return this; }, end(t) { this.text = t; return this; }, write() {}, getHeader() {} });
const sign = (o, secret) => { const p = Buffer.from(JSON.stringify({ ...o, exp: Date.now() + 36e5 })).toString('base64url'); return p + '.' + createHmac('sha256', secret).update(p).digest('base64url'); };
const tokens = { none: {}, operator: { operator_session_token: sign({ sub: 'operator', pv: H(VA).slice(0, 12) }, createHmac('sha256', SECRET).update('mmmos-operator-session-v1').digest('base64url')) }, family: { family_session_token: sign({ sub: 'family', pv: H(FAM).slice(0, 12) }, createHmac('sha256', SECRET).update('mmmos-family-session-v1').digest('base64url')) } };
const call = async (action, who) => { const res = mkRes(); const t = tokens[who]; const hdr = { origin: 'https://mmm-static.vercel.app' };
  try { await Promise.race([mod.default({ method: 'POST', query: { action }, headers: hdr, body: { action, ...t }, socket: {} }, res), new Promise((_, rj) => setTimeout(() => rj(new Error('timeout')), 4000))]); } catch (e) { return { code: 'ERR', leaks: false }; }
  const txt = JSON.stringify(res.body || '') + String(res.text || ''); return { code: res.code, leaks: txt.includes(SENS) }; };
const FIN = /plaid|financ|invest|portfolio|debt|income|expense|bank|goal|family_|ceo_|auth_set|learning|brain|decision|approval|engineering|runner|worker|growth|weekly|cdp/i;
const rows = []; for (const a of actions) { const r = { action: a }; for (const w of ['none', 'operator', 'family']) r[w] = await call(a, w); rows.push(r); }
const open = (x) => x.code === 200 || (typeof x.code === 'number' && x.code >= 200 && x.code < 300);
const out = { total: actions.length, anonymousOpen: rows.filter((r) => open(r.none)).map((r) => r.action), anonymousLeak: rows.filter((r) => r.none.leaks).map((r) => r.action),
  operatorOpen: rows.filter((r) => open(r.operator)).map((r) => r.action), operatorLeak: rows.filter((r) => r.operator.leaks).map((r) => r.action), familyOpen: rows.filter((r) => open(r.family)).map((r) => r.action), familyLeak: rows.filter((r) => r.family.leaks).map((r) => r.action) };
out.operatorOpenSensitiveNamed = out.operatorOpen.filter((a) => FIN.test(a)); out.anonymousOpenSensitiveNamed = out.anonymousOpen.filter((a) => FIN.test(a));
const wr = process.argv.indexOf('--write-report'); if (wr > 0) fs.writeFileSync(process.argv[wr + 1], JSON.stringify({ ...out, rows }, null, 1));
console.log(JSON.stringify(out, null, 1));
