// AUTH01 option E PREVIEW (not released): ONE remembered browser for the VA. PURE: no I/O, no secrets.
// OFF unless ceo_auth_config.va_browser_access = 'on'. While off, the VA signs in with the PIN exactly as before.
//  * The browser holds a protected cookie the page cannot read, and a device key the page can use but not export. The server keeps only the cookie's hash and the public key.
//  * Both are needed to get a normal 12 h VA pass, so a copied cookie is refused elsewhere.
//  * The CEO approves from their own browser. One browser at a time; removal, a new VA PIN or the switch ends it, open passes included.
import { createHmac, createHash, createPublicKey, randomBytes, timingSafeEqual, verify } from 'node:crypto';
import { parseSessionToken, isAgentBrowser, AGENT_COOKIE } from './ceoSession.mjs';
import { ID } from './vaMusic.mjs';   // the one identity a remembered browser may have

export { isAgentBrowser };
export const SWITCH_KEY = 'va_browser_access', GRANT_KEY = 'va_browser_grant', REQUEST_KEY = 'va_browser_request';
export const COOKIE = AGENT_COOKIE, PASS_MS = 12 * 3600e3, IDLE_MS = 30 * 86400e3, MAX_MS = 180 * 86400e3, REQUEST_MS = 15 * 60e3, PROOF_MS = 5 * 60e3;
export const sha = (s) => createHash('sha256').update(String(s)).digest('hex');
export const pinMark = (pinHash) => (pinHash ? sha('va-browser-pin:' + pinHash).slice(0, 16) : null);   // changes with the VA PIN
export const passKey = (ceoSecret) => createHmac('sha256', String(ceoSecret)).update('mmmos-va-browser-v1').digest('base64url');   // its own key: a server without this feature refuses these passes
export const codeFor = (id) => sha('va-browser-code:' + id).slice(0, 6).toUpperCase();
export const cookieHeader = (id, secret) => `${COOKIE}=${id}.${secret}; Path=/; Max-Age=${MAX_MS / 1000}; Secure; HttpOnly; SameSite=Strict`;
export function fromCookie(header) {   // exactly one well-formed cookie, or nothing
  const hits = String(header || '').split(';').map((x) => x.trim()).filter((x) => x.startsWith(COOKIE + '=')); if (hits.length !== 1) return null;
  const m = /^([0-9a-f]{24})\.([A-Za-z0-9_-]{43})$/.exec(hits[0].slice(COOKIE.length + 1)); return m ? { id: m[1], secret: m[2] } : null;
}
export const parseRow = (v) => { try { const o = JSON.parse(v); return o && typeof o === 'object' && /^[0-9a-f]{24}$/.test(String(o.id)) ? o : null; } catch { return null; } };
/** A public P-256 key as the browser exports it; anything else is refused. Only x and y are kept. */
export function cleanKey(jwk) {
  if (!jwk || jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !/^[A-Za-z0-9_-]{43}$/.test(String(jwk.x)) || !/^[A-Za-z0-9_-]{43}$/.test(String(jwk.y))) return null;
  const k = { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y }; try { createPublicKey({ key: k, format: 'jwk' }); return k; } catch { return null; }
}
export function newRequest({ jwk, pv, now }) {
  const id = randomBytes(12).toString('hex'), secret = randomBytes(32).toString('base64url');
  return { secret, row: { id, hash: sha(secret), jwk, pv, requested_at: new Date(now).toISOString() } };
}
export function requestState(r, now) { const at = r ? Date.parse(r.requested_at) : NaN; if (!Number.isFinite(at)) return 'none'; return now - at > REQUEST_MS || at - now > 60e3 ? 'expired' : 'waiting'; }
export function grantState(g, now, pv) {
  if (!g || g.as !== ID) return 'none'; if (g.removed_at) return 'removed'; if (!pv || g.pv !== pv) return 'pin_changed';
  const made = Date.parse(g.approved_at), used = Date.parse(g.last_used_at);
  if (!Number.isFinite(made) || !Number.isFinite(used) || made > now + 60e3 || used > now + 60e3 || now >= made + MAX_MS || now >= used + IDLE_MS) return 'expired'; return 'active';
}
export function secretMatches(secret, hash) { const a = Buffer.from(sha(secret)), b = Buffer.from(String(hash || '')); return a.length === b.length && timingSafeEqual(a, b); }
export const proofText = (at) => 'mmmos-va-browser:' + at;
/** The browser signed the current time with its device key. */
export function proofOk({ at, sig, jwk, now }) {
  if (!Number.isInteger(at) || Math.abs(now - at) > PROOF_MS || typeof sig !== 'string' || !/^[A-Za-z0-9_-]{86}$/.test(sig)) return false;
  try { return verify('sha256', Buffer.from(proofText(at)), { key: createPublicKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url')); } catch { return false; }
}
export const passExpiry = (g, now) => Math.min(now + PASS_MS, Date.parse(g.approved_at) + MAX_MS);
export function signPass({ g, now, key }) { const p = Buffer.from(JSON.stringify({ sub: 'va-browser', gid: g.id, iat: now, exp: passExpiry(g, now) })).toString('base64url'); return p + '.' + createHmac('sha256', key).update(p).digest('base64url'); }
export function readPass(token, key, now) {   // → grant id, or null
  const t = parseSessionToken(token); if (!t || !key) return null;
  const a = Buffer.from(t.sig), b = Buffer.from(createHmac('sha256', key).update(t.payload).digest('base64url')); if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  let o; try { o = JSON.parse(Buffer.from(t.payload, 'base64url').toString('utf8')); } catch { return null; }
  return o && o.sub === 'va-browser' && typeof o.gid === 'string' && Number.isFinite(o.exp) && now < o.exp ? o.gid : null;
}
const claims = (token) => { const t = parseSessionToken(token); try { const o = t && JSON.parse(Buffer.from(t.payload, 'base64url').toString('utf8')); return !!o && (o.sub === 'va-browser' || o.as !== undefined); } catch { return false; } };
/** Is this the music agent? Yes when the request comes from the agent's browser (its cookie), or carries a remembered pass or a PIN pass made for that browser, wherever a caller may put it. Only used to LIMIT, so what the pass says about itself is enough; whether it is genuine is checked
 *  after this (passStillGood). 'mixed' = it also carries another sign-in, which is refused. */
export function agentOf(req) {
  const h = (req && req.headers) || {}, srcs = [req && req.body, req && req.query].filter((x) => x && typeof x === 'object'), all = (r) => [h['x-mmm-' + r + '-session'], ...srcs.map((s) => s[r + '_session_token'])].filter((x) => x !== undefined && x !== null && x !== '');
  const ops = all('operator'); if (!isAgentBrowser(req) && !ops.some(claims)) return null;
  return all('ceo').length || all('family').length || ops.some((t) => t !== ops[0]) ? 'mixed' : ID;
}
/** Is this 12 h pass still good? `rows` = the ceo_auth_config values read just now. Used by api/ops.js and lib/roleSession.mjs, so both give the same answer. */
export function passStillGood(token, ceoSecret, rows, now) {
  if (rows[SWITCH_KEY] !== 'on') return false; const gid = readPass(token, passKey(ceoSecret), now), g = gid && parseRow(rows[GRANT_KEY]);
  return !!g && g.id === gid && grantState(g, now, pinMark(rows.operator_pin_hash_production)) === 'active';
}
/** Only MMMOS's own page may use these actions (another site cannot make the browser do it). */
export function sameOrigin(headers) {
  const h = headers || {}; const s = h['sec-fetch-site']; if (s !== undefined && s !== 'same-origin') return false;
  try { return !!h.host && new URL(h.origin).host === h.host; } catch { return false; }
}
