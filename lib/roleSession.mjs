// Which signed-in role is calling? For the standalone API files (api/generate.js, api/queue.js, api/youtube/*, api/reports/weekly.js, api/tiktok/sync.js) that cannot import the
// helpers inside api/ops.js. Same rules as `_sessionRole` there; tests/gate proves that both accept and refuse the same passes. Fails closed: any problem = no role.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { parseSessionToken, verifyCeoToken } from './ceoSession.mjs';
import { pinFingerprint } from './pinHash.mjs';
import { traceRefusals } from './actionAccess.mjs';
import { passStillGood, agentOf, SWITCH_KEY, GRANT_KEY } from './vaBrowser.mjs';   // remembered VA browser (off by default)
import { ID, decide, keepOwn, packagesOk } from './vaMusic.mjs';   // the music agent's own limits

const derive = (secret, label) => createHmac('sha256', String(secret)).update(label).digest('base64url');
function verify(token, secret, sub, fingerprint, now) {
  const p = parseSessionToken(token); if (!p || !fingerprint) return false;
  const a = Buffer.from(p.sig), b = Buffer.from(createHmac('sha256', secret).update(p.payload).digest('base64url')); if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try { const o = JSON.parse(Buffer.from(p.payload, 'base64url').toString('utf8')); return !!o && o.sub === sub && !!o.exp && now <= o.exp && o.pv === fingerprint; } catch { return false; }
}
export async function sessionRole(req, { fetchImpl, supabaseUrl, serviceKey, now = Date.now() }) {
  const src = (req && (req.method === 'POST' ? req.body : req.query)) || {}, h = (req && req.headers) || {};
  const tok = (r) => (typeof src === 'object' && src[r + '_session_token']) || h['x-mmm-' + r + '-session'];
  const t = { ceo: tok('ceo'), operator: tok('operator'), family: tok('family') };
  if (!Object.values(t).some((x) => parseSessionToken(x))) return null;   // no pass: answer without touching the database
  try {
    const r = await fetchImpl(`${supabaseUrl}/rest/v1/ceo_auth_config?key=in.(ceo_session_secret_production,ceo_pin_hash_production,operator_pin_hash_production,family_pin_hash_production,${SWITCH_KEY},${GRANT_KEY})&select=key,value`, { headers: { apikey: serviceKey, Authorization: 'Bearer ' + serviceKey } });
    if (!r.ok) return null; const m = {}; for (const row of (await r.json()) || []) m[row.key] = row.value;
    const secret = m.ceo_session_secret_production; if (!secret || !m.ceo_pin_hash_production) return null;
    const agent = agentOf(req); if (agent === 'mixed') return null; if (agent) req._agent = agent;   // the music agent's browser: requireRole applies its own limits
    if (verifyCeoToken(t.ceo, secret, now)) return 'ceo';
    if (verify(t.operator, derive(secret, 'mmmos-operator-session-v1'), 'operator', pinFingerprint(m.operator_pin_hash_production), now) || passStillGood(t.operator, secret, m, now)) return 'operator';
    if (verify(t.family, derive(secret, 'mmmos-family-session-v1'), 'family', pinFingerprint(m.family_pin_hash_production), now)) return 'family';
  } catch (_) { /* fails closed */ }
  return null;
}
/** true = go on. false = the 401 has been sent. */
export async function requireRole(req, res, roles, cfg) {
  if (roles.includes(await sessionRole(req, cfg))) return req._agent ? agentMay(req, res, cfg) : true;
  traceRefusals(req, res, 'a standalone address'); res.status(401).json({ ok: false, error: 'session_required', message: 'Sign in to MMMOS again, then retry.' }); return false;
}
/** The music agent (VA-MUSIC): cfg.name is the address of this file. A file that gives no name is closed to it. */
async function agentMay(req, res, { name, fetchImpl, supabaseUrl, serviceKey }) {
  let d = decide(name, { method: req.method, body: req.body, query: req.query, url: req.url });
  if (d.allow && d.packageIds) { try { const r = await fetchImpl(`${supabaseUrl}/rest/v1/packages?package_id=in.(${d.packageIds.join(',')})&select=package_id,engine,task_id`, { headers: { apikey: serviceKey, Authorization: 'Bearer ' + serviceKey } }); if (!r.ok || !packagesOk(await r.json(), [], [])) d = { allow: false, reason: 'business_not_allowed' }; } catch (_) { d = { allow: false, reason: 'not_checked' }; } }
  console.log(`[agent] ${ID} ${d.allow ? 'allowed' : 'refused ' + d.reason} ${name || 'a standalone address'}`);
  if (!d.allow) { res.status(403).json({ ok: false, error: d.reason }); return false; }
  if (d.filter) { const json = res.json; res.json = function (o) { return json.call(this, keepOwn(o)); }; }
  return true;
}
