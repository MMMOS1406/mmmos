// Every refused call leaves one server log line; the line never holds a pass or any text from the caller. Synthetic values only.
process.env.SUPABASE_URL = 'http://127.0.0.1:9'; process.env.SUPABASE_SERVICE_KEY = 'synthetic';
const lines = []; console.warn = (...a) => lines.push(a.join(' ')); globalThis.fetch = async () => new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
const { default: ops } = await import('../../api/ops.js'); const { requireRole } = await import('../../lib/roleSession.mjs');
let pass = 0, fail = 0; const ok = (n, c, x) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + JSON.stringify(x))); };
const mk = () => ({ code: 200, h: {}, setHeader(k, v) { this.h[k] = v; }, removeHeader() {}, getHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, end() { return this; }, send() { return this; } });
const call = async (action, headers = {}, body = {}) => { lines.length = 0; const res = mk(); await ops({ method: 'POST', query: { action }, headers, body }, res); return { code: res.code, access: lines.filter((l) => l.startsWith('[access]')) }; };
const SECRET = 'SYNTHETIC-PASS.should-not-appear';
for (const [a, h, want] of [['update_task', {}, 'none'], ['cdp_rollback', { 'x-mmm-operator-session': SECRET }, 'operator'], ['auth_set_ceo_pin', { 'x-mmm-family-session': SECRET }, 'family'], ['youtube_upload_video', {}, 'none']]) {
  const r = await call(a, h); ok(`${a}: refused with one line that names the action and the kind of pass`, r.code === 401 && r.access.length === 1 && r.access[0] === `[access] refused ${a} 401 pass=${want}`, r); }
const f = await call('update_task', { 'x-mmm-ceo-session': SECRET }, { note: 'CALLER TEXT', ceo_session_token: SECRET }); ok('no pass and no caller text in the line', f.access.length === 1 && !/SYNTHETIC|CALLER/.test(f.access[0]), f);
const u = await call('made_up_action\nforged line'); ok('an unknown action is refused and its text is not logged', u.code === 404 && !lines.some((l) => /forged/.test(l)), { u, lines });
const g = await call('ceo_check_session'); ok('an allowed call writes no refusal line', g.access.length === 0, g);
lines.length = 0; const res = mk(); await requireRole({ method: 'GET', query: {}, headers: {} }, res, ['ceo'], { fetchImpl: fetch, supabaseUrl: 'http://127.0.0.1:9', serviceKey: 'synthetic' }); ok('the standalone addresses write the line too', res.code === 401 && lines.length === 1 && /a standalone address 401 pass=none/.test(lines[0]), lines);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
