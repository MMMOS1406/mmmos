// Test helper: calls a connection handler the way a CEO-started connection does (synthetic secret). The one-time number is removed from the consent address again, so older
// "same as before" comparisons still compare everything else.
import { newStart, readStart, COOKIE } from '../../lib/connectStart.mjs';
export const SECRET = 'stand-in-session-secret';
export const cookieFor = (service, query = {}, secret = SECRET, now = Date.now()) => newStart({ service, query, secret, now }).setCookie.split(';')[0];
export const numberOf = (cookie, service, secret = SECRET) => readStart({ header: cookie, service, secret, now: Date.now() }).n;
export function asCeo(handler, service) {
  return async (req, res) => {
    const q = req.query || {}, back = q.code !== undefined || q.error !== undefined, cookie = cookieFor(service, back ? {} : q), n = numberOf(cookie, service);
    const inner = globalThis.fetch; globalThis.fetch = async (u, o) => (/ceo_auth_config/.test(String(u)) ? { ok: true, status: 200, json: async () => [{ key: 'ceo_session_secret_production', value: SECRET }] } : inner(u, o));
    const redirect = res.redirect; res.redirect = function (c, u) { return redirect.call(this, c, String(u).replace('.' + n, '')); };
    try { return await handler({ ...req, headers: { ...req.headers, cookie }, query: back ? { ...q, state: q.state + '.' + n } : q }, res); } finally { globalThis.fetch = inner; }
  };
}
export { COOKIE };
