// A YouTube, TikTok or Instagram account can be connected only when a signed-in CEO started it, in this same browser, in the last 15 minutes.
//  1. The page asks /api/ops?action=connect_start (CEO only). The server answers with the address to open and sets a protected, signed, short-lived cookie.
//  2. /api/<service>/auth opens the consent page only with that cookie, for exactly the account that was asked for, and adds the cookie's one-time number to `state`.
//  3. /api/<service>/callback goes on only if the returned `state` carries the same number, then the cookie is cleared.
// Nothing is stored and there is no new setting: the cookie is signed with a key derived from the CEO session secret.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { parseSessionToken } from './ceoSession.mjs';

export const COOKIE = '__Host-mmm-connect', START_MS = 15 * 60e3;
const FIELDS = { youtube: ['channel_target', 'scope_set'], tiktok: ['engine', 'target_open_id'], instagram: ['engine'] };   // what each consent page may be told; the first request fixes it
export const isService = (s) => typeof s === 'string' && Object.prototype.hasOwnProperty.call(FIELDS, s);
const pick = (service, q) => FIELDS[service].map((f) => (typeof (q || {})[f] === 'string' ? q[f].slice(0, 200) : ''));
const key = (secret) => createHmac('sha256', String(secret)).update('mmmos-connect-start-v1').digest('base64url');
const sign = (payload, secret) => createHmac('sha256', key(secret)).update(payload).digest('base64url');
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const cookie = (v, age) => `${COOKIE}=${v}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Lax`;   // Lax: it must come back when Google or TikTok returns to MMMOS

/** For the CEO-only action: the cookie to set and the address to open. */
export function newStart({ service, query, secret, now }) {
  const payload = Buffer.from(JSON.stringify({ s: service, q: pick(service, query), n: randomBytes(24).toString('base64url'), exp: now + START_MS })).toString('base64url');
  const p = new URLSearchParams(); pick(service, query).forEach((v, i) => { if (v) p.set(FIELDS[service][i], v); });
  return { setCookie: cookie(payload + '.' + sign(payload, secret), START_MS / 1000), url: `/api/${service}/auth` + (p.size ? '?' + p : '') };
}
export function readStart({ header, service, secret, now }) {
  const hits = String(header || '').split(';').map((x) => x.trim()).filter((x) => x.startsWith(COOKIE + '=')); if (hits.length !== 1 || !secret) return null;
  const t = parseSessionToken(hits[0].slice(COOKIE.length + 1)); if (!t || !same(t.sig, sign(t.payload, secret))) return null;
  try { const o = JSON.parse(Buffer.from(t.payload, 'base64url').toString('utf8')); return o && o.s === service && Array.isArray(o.q) && typeof o.n === 'string' && Number.isFinite(o.exp) && now < o.exp ? o : null; } catch { return null; }
}
async function load(req, service) {   // no cookie: answered without touching the database. Any problem = refused.
  const header = req && req.headers && req.headers.cookie; if (!String(header || '').includes(COOKIE + '=')) return null;
  const base = process.env.SUPABASE_URL || 'https://tldcwvtwjypmwynsklsd.supabase.co', k = process.env.SUPABASE_SERVICE_KEY;
  try {
    const r = await fetch(`${base}/rest/v1/ceo_auth_config?key=in.(ceo_session_secret_production)&select=key,value`, { headers: { apikey: k, Authorization: 'Bearer ' + k } }); if (!r.ok) return null;
    const row = ((await r.json()) || []).find((x) => x.key === 'ceo_session_secret_production'); return readStart({ header, service, secret: row && row.value, now: Date.now() });
  } catch { return null; }
}
/** /auth: returns a function that adds the one-time number to `state`, or null after answering the refusal. */
export async function beginConnect(req, res, service) {
  const o = await load(req, service); res.setHeader('Cache-Control', 'no-store');
  const odd = FIELDS[service].some((f) => (req.query || {})[f] !== undefined && typeof req.query[f] !== 'string');
  if (!o || odd || JSON.stringify(o.q) !== JSON.stringify(pick(service, req.query))) { res.status(401).json({ ok: false, error: 'ceo_start_required', message: 'Start this in MMMOS, signed in as CEO: System → Integrations → Connect.' }); return null; }
  return (state) => state + '.' + o.n;
}
/** /callback: returns the original `state`, or null after answering the refusal. The code from Google, TikTok or Instagram is not used before this passes. */
export async function finishConnect(req, res, service, errorName) {
  const o = await load(req, service); const s = String((req.query || {}).state || ''), i = s.lastIndexOf('.');
  if (o && i > 0 && same(s.slice(i + 1), o.n)) { res.setHeader('Set-Cookie', cookie('', 0)); return s.slice(0, i); }
  res.redirect(302, `${process.env.APP_URL || `https://${req.headers.host}`}/?${errorName}=start_again_from_integrations`); return null;
}
export function sameOrigin(headers) {
  const h = headers || {}; const s = h['sec-fetch-site']; if (s !== undefined && s !== 'same-origin') return false;
  try { return !!h.host && new URL(h.origin).host === h.host; } catch { return false; }
}
