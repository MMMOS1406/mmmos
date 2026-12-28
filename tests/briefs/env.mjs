// Isolated integration environment — NOTHING here can reach production.
// REAL: api/ops.js (every action, session and role check, data proxy, projection), the page in public/, PostgreSQL (PGlite) including the real
// state-merge SQL function. ADAPTER: a small PostgREST-compatible layer over that database and an in-memory object store. Every other host is refused.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto'; import { createRequire } from 'node:module'; import { fileURLToPath, pathToFileURL } from 'node:url';
export const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(path.join(repo, 'x.js'));
export const PINS = Object.freeze({ ceo: 'iso-ceo-pin-7781', va: 'iso-va-pin-5519', family: 'iso-fam-pin-3307' });   // throwaway test PINs for this environment only
const H = (s) => createHash('sha256').update(s).digest('hex');
const SB = 'https://isolated.supabase.test';
const SCHEMA = `
create table app_settings(key text primary key, value text, updated_at timestamptz default now());
create table ceo_auth_config(key text primary key, value text, updated_at timestamptz default now());
create table packages(id bigserial primary key, package_id text unique, task_id text, engine text, title text, mood text, content_type text, platform text, status text, youtube_video_id text, full_package text, lyrics text, suno_prompt text, notes text, generated_at timestamptz default now(), created_at timestamptz default now(), tiktok_video_id text, instagram_reel_id text, cross_platform_status text, upload_sync_status text, engagement_score numeric);
create table youtube_channels(id bigserial primary key, channel_id text, title text, mmm_engine text, subscribers int, total_views bigint, total_videos int, updated_at timestamptz default now());
create table youtube_videos(id bigserial primary key, video_id text, channel_id text, title text, published_at timestamptz, view_count bigint, like_count bigint, comment_count bigint, ctr numeric, impressions bigint);
create table youtube_videos_analytics(id bigserial primary key, video_id text, channel_id text, title text, views int, view_count int, retention_pct numeric, avg_view_duration_sec int, watch_time_min numeric, subs_gained int, published_at timestamptz, synced_at timestamptz, analytics_synced_at timestamptz);
`;
export async function startEnv({ port = 0, publicDir = path.join(repo, 'public') } = {}) {
  const { PGlite } = await import(require.resolve('@electric-sql/pglite'));
  const db = new PGlite();
  await db.exec(SCHEMA);
  await db.exec("do $$ begin create role anon; exception when others then null; end $$; do $$ begin create role authenticated; exception when others then null; end $$;");
  const mig = fs.readFileSync(path.join(repo, 'migrations/platform_business_state_isolation.sql'), 'utf8');
  const fn = mig.slice(mig.indexOf('create or replace function public.mmm_state_save'), mig.indexOf('grant execute on function public.mmm_state_save'));
  const helpers = mig.slice(0, mig.indexOf('create or replace function public.mmm_state_save'));
  for (const stmt of [helpers, fn]) { try { await db.exec(stmt); } catch (e) { for (const s of stmt.split(/\n(?=create )/i)) { try { await db.exec(s); } catch (_) {} } } }
  const have = await db.query("select 1 from pg_proc where proname='mmm_state_save'"); if (!have.rows.length) throw new Error('the real mmm_state_save function could not be created');
  for (const [k, v] of [['ceo_session_secret_production', 'iso-session-secret-' + H('x').slice(0, 16)], ['ceo_pin_hash_production', H(PINS.ceo)], ['operator_pin_hash_production', H(PINS.va)], ['family_pin_hash_production', H(PINS.family)]]) await db.query('insert into ceo_auth_config(key,value) values($1,$2)', [k, v]);
  const cols = {}; for (const t of ['app_settings', 'ceo_auth_config', 'packages', 'youtube_channels', 'youtube_videos', 'youtube_videos_analytics']) cols[t] = (await db.query('select column_name from information_schema.columns where table_name=$1', [t])).rows.map((r) => r.column_name);
  const store = new Map(); const log = [];

  // ── PostgREST-compatible adapter ──
  const split = (s) => { const out = []; let d = 0, cur = '', q = false; for (const ch of s) { if (ch === '"') q = !q; if (!q && ch === '(') d++; if (!q && ch === ')') d--; if (ch === ',' && !d && !q) { out.push(cur); cur = ''; } else cur += ch; } if (cur) out.push(cur); return out; };
  const cond = (t, col, expr, args) => {
    if (!cols[t].includes(col)) return 'false';
    const not = expr.startsWith('not.'); if (not) expr = expr.slice(4);
    const c = '"' + col + '"::text'; let sql;
    if (expr.startsWith('eq.')) { args.push(expr.slice(3)); sql = c + ' = $' + args.length; }
    else if (expr.startsWith('neq.')) { args.push(expr.slice(4)); sql = c + ' <> $' + args.length; }
    else if (expr === 'is.null') sql = '"' + col + '" is null';
    else if (expr.startsWith('in.(')) { const vals = split(expr.slice(4, -1)).map((x) => x.replace(/^"|"$/g, '')); sql = vals.length ? c + ' in (' + vals.map((v) => { args.push(v); return '$' + args.length; }).join(',') + ')' : 'false'; }
    else sql = 'false';
    return not ? 'not (' + sql + ')' : sql;
  };
  const group = (t, joiner, body, args) => '(' + split(body.replace(/^\(|\)$/g, '')).map((p) => { const m = /^(and|or)(\(.*\))$/.exec(p); if (m) return group(t, m[1], m[2], args); const i = p.indexOf('.'); return cond(t, p.slice(0, i), p.slice(i + 1), args); }).join(' ' + joiner + ' ') + ')';
  const where = (t, params, args) => { const w = []; for (const [k, v] of params) { if (['select', 'order', 'limit', 'offset', 'on_conflict', 'apikey'].includes(k)) continue; w.push(k === 'or' || k === 'and' ? group(t, k, v, args) : cond(t, k, v, args)); } return w.length ? ' where ' + w.join(' and ') : ''; };
  const resp = (status, body, headers = {}) => new Response(body === undefined ? null : (typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body)), { status, headers: { 'content-type': 'application/json', ...headers } });
  async function rest(u, opts) {
    const method = (opts.method || 'GET').toUpperCase(); const url = new URL(u); const p = url.pathname; const hdr = Object.fromEntries(Object.entries(opts.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    if (p.startsWith('/storage/v1/object/')) {
      const key = p.replace('/storage/v1/object/', '').replace(/^public\//, '');
      if (method === 'GET' || method === 'HEAD') { const o = store.get(key); return o ? new Response(o.body, { status: 200, headers: { 'content-type': o.type } }) : resp(404, { error: 'not_found' }); }
      store.set(key, { body: Buffer.from(opts.body instanceof Uint8Array || Buffer.isBuffer(opts.body) ? opts.body : (opts.body?.arrayBuffer ? new Uint8Array(await opts.body.arrayBuffer()) : String(opts.body || ''))), type: hdr['content-type'] || 'application/octet-stream' }); log.push('storage ' + method + ' ' + key); return resp(200, { Key: key });
    }
    if (p === '/rest/v1/rpc/mmm_state_save') { const b = JSON.parse(opts.body); const r = await db.query('select public.mmm_state_save($1,$2::jsonb,$3::jsonb) v', [b.p_key, JSON.stringify(b.p_base), JSON.stringify(b.p_new)]); log.push('rpc mmm_state_save'); return resp(200, r.rows[0].v); }
    const t = p.replace('/rest/v1/', ''); if (!cols[t]) return resp(method === 'GET' ? 200 : 201, []);
    const params = [...url.searchParams]; const prefer = hdr.prefer || ''; const args = [];
    if (method === 'GET' || method === 'HEAD') {
      const sel = url.searchParams.get('select'); const list = sel && sel !== '*' && /^[a-z_,]+$/.test(sel) ? sel.split(',').filter((c) => cols[t].includes(c)) : null;
      let sql = 'select ' + (list && list.length ? list.map((c) => '"' + c + '"').join(',') : '*') + ' from ' + t + where(t, params, args);
      const ord = url.searchParams.get('order'); if (ord) sql += ' order by ' + ord.split(',').map((o) => { const [c, d] = o.split('.'); return cols[t].includes(c) ? '"' + c + '" ' + (d === 'desc' ? 'desc' : 'asc') : '1'; }).join(',');
      const lim = Number(url.searchParams.get('limit')); if (lim) sql += ' limit ' + lim; const off = Number(url.searchParams.get('offset')); if (off) sql += ' offset ' + off;
      const r = await db.query(sql, args); return resp(200, r.rows, { 'content-range': '0-' + Math.max(0, r.rows.length - 1) + '/' + r.rows.length });
    }
    const body = opts.body ? JSON.parse(opts.body) : {};
    const val = (v) => (v !== null && typeof v === 'object' ? JSON.stringify(v) : v);
    if (method === 'POST') {
      const out = [];
      for (const row of Array.isArray(body) ? body : [body]) {
        const ks = Object.keys(row).filter((k) => cols[t].includes(k)); const a = ks.map((k) => val(row[k]));
        let sql = 'insert into ' + t + '(' + ks.map((k) => '"' + k + '"').join(',') + ') values(' + ks.map((_, i) => '$' + (i + 1)).join(',') + ')';
        const conflict = url.searchParams.get('on_conflict') || (prefer.includes('merge-duplicates') ? (t === 'packages' ? 'package_id' : 'key') : null);
        if (conflict && prefer.includes('merge-duplicates')) sql += ' on conflict ("' + conflict + '") do update set ' + ks.map((k) => '"' + k + '"=excluded."' + k + '"').join(',');
        try { const r = await db.query(sql + ' returning *', a); out.push(...r.rows); } catch (e) { if (/duplicate key/.test(e.message)) return resp(409, { message: 'duplicate' }); throw e; }
      }
      return resp(201, prefer.includes('return=representation') ? out : '');
    }
    if (method === 'PATCH') { const ks = Object.keys(body).filter((k) => cols[t].includes(k)); const sets = ks.map((k) => { args.push(val(body[k])); return '"' + k + '"=$' + args.length; }); const r = await db.query('update ' + t + ' set ' + sets.join(',') + where(t, params, args) + ' returning *', args); return resp(200, prefer.includes('return=representation') ? r.rows : ''); }
    if (method === 'DELETE') { const r = await db.query('delete from ' + t + where(t, params, args) + ' returning *', args); return resp(200, r.rows); }
    return resp(405, {});
  }
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, opts = {}) => {
    const s = String(u && u.url ? u.url : u);
    if (s.startsWith(SB)) { try { return await rest(s, opts); } catch (e) { log.push('adapter error ' + e.message); return resp(500, { message: e.message }); } }
    if (s.startsWith('http://127.0.0.1:')) return realFetch(u, opts);
    log.push('refused outbound ' + s.slice(0, 80)); return resp(599, { error: 'network disabled in the isolated environment' });
  };
  process.env.SUPABASE_URL = SB; process.env.SUPABASE_SERVICE_KEY = 'iso-service-key'; process.env.ANTHROPIC_API_KEY = ''; process.env.CRON_SECRET = 'iso-cron';
  const realHandler = (await import(pathToFileURL(path.join(repo, 'api', 'ops.js')).href + '?t=' + Date.now())).default;
  // MMM_TEST_VA_AS_AGENT=1: every VA sign-in of the running test becomes the music agent's (VA-MUSIC), so an existing music production test also proves the agent can do that work.
  let realVa = '';
  const handler = process.env.MMM_TEST_VA_AS_AGENT !== '1' ? realHandler : async (req, r) => {
    if (!req.query || req.query.action !== 'operator_login') return realHandler(req, r);
    const VB = await import(pathToFileURL(path.join(repo, 'lib/vaBrowser.mjs')).href), json = r.json; let out; r.json = function (o) { out = o; return this; }; await realHandler(req, r); r.json = json; if (!out || !out.ok) return r.json(out); realVa = out.operator_session_token;
    const m = Object.fromEntries((await db.query('select key,value from ceo_auth_config')).rows.map((x) => [x.key, x.value])), at = new Date().toISOString(), old = VB.parseRow(m[VB.GRANT_KEY]);
    const g = old || { id: 'a'.repeat(24), as: 'VA-MUSIC', hash: 'x', jwk: {}, pv: VB.pinMark(m.operator_pin_hash_production), approved_at: at, last_used_at: at };
    if (!old) for (const [k, v] of [[VB.SWITCH_KEY, 'on'], [VB.GRANT_KEY, JSON.stringify(g)]]) await db.query('insert into ceo_auth_config(key,value) values($1,$2) on conflict(key) do update set value=excluded.value', [k, v]);
    return r.json({ ...out, operator_session_token: VB.signPass({ g, now: Date.now(), key: VB.passKey(m.ceo_session_secret_production) }) });
  };

  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.json': 'application/json', '.svg': 'image/svg+xml' };
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x'); const chunks = []; for await (const c of req) chunks.push(c); const raw = Buffer.concat(chunks);
      const side = { '/api/generate': 'generate.js', '/api/queue/status': 'queue.js', '/api/queue/add': 'queue.js', '/api/queue/process': 'queue.js', '/api/youtube/detect': 'youtube/detect.js', '/api/packages/sync': 'youtube/detect.js', '/api/youtube/status': 'youtube/status.js', '/api/reports/weekly': 'reports/weekly.js', '/api/tiktok/status': 'tiktok/sync.js', '/api/tiktok/sync': 'tiktok/sync.js', '/api/youtube/auth': 'youtube/callback.js', '/api/youtube/callback': 'youtube/callback.js', '/api/tiktok/auth': 'tiktok/callback.js', '/api/tiktok/callback': 'tiktok/callback.js', '/api/instagram/auth': 'instagram/callback.js', '/api/instagram/callback': 'instagram/callback.js' }[url.pathname];
      if (url.pathname === '/api/ops' || side) {
        let body = {}; try { body = raw.length ? JSON.parse(raw.toString('utf8')) : {}; } catch (_) { body = {}; }
        const headers = { ...req.headers, origin: req.headers.origin || 'http://127.0.0.1' };
        const r = { statusCode: 200, headersSent: false, setHeader(k, v) { res.setHeader(k, v); }, getHeader(k) { return res.getHeader(k); }, removeHeader(k) { res.removeHeader(k); }, status(c) { this.statusCode = c; return this; }, json(o) { res.writeHead(this.statusCode, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); return this; }, send(t) { res.writeHead(this.statusCode); res.end(typeof t === 'object' && !Buffer.isBuffer(t) ? JSON.stringify(t) : t); return this; }, end(t) { res.writeHead(this.statusCode); res.end(t); return this; }, write(t) { res.write(t); }, redirect(c, u) { res.writeHead(c, { location: u }); res.end(); return this; } };
        if (process.env.MMM_TEST_VA_AS_AGENT === '1' && url.pathname === '/api/generate') headers['x-mmm-operator-session'] = realVa;   // paid song writing is refused to the agent: here the VA writes the song and the agent does all the work after it
        return await (side ? (await import(pathToFileURL(path.join(repo, 'api', side)).href)).default : handler)({ method: req.method, query: Object.fromEntries(url.searchParams), headers, body, socket: req.socket, url: req.url }, r);
      }
      if (url.pathname.startsWith('/__sb/')) {
        if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
        const x = await rest(SB + url.pathname.slice('/__sb'.length) + url.search, { method: req.method, headers: req.headers, body: raw.length ? raw : undefined });
        res.writeHead(x.status, { 'content-type': x.headers.get('content-type') || 'application/octet-stream', 'access-control-allow-origin': '*' }); return res.end(Buffer.from(await x.arrayBuffer()));
      }
      let f = path.join(publicDir, decodeURIComponent(url.pathname)); if (url.pathname === '/') f = path.join(publicDir, 'index.html');
      if (!f.startsWith(publicDir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
      let data = fs.readFileSync(f);
      // the page's storage/database host is replaced by THIS server, so no request can even be addressed to production
      if (/\.(html|js|mjs)$/.test(f)) data = Buffer.from(data.toString('utf8').replace(/https:\/\/[a-z0-9]+\.supabase\.co/g, 'http://127.0.0.1:' + server.address().port + '/__sb'));
      res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(data);
    } catch (e) { log.push('server error ' + (e && e.stack ? e.stack.slice(0, 300) : e)); try { res.writeHead(500); res.end('error'); } catch (_) {} }
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + server.address().port;

  return {
    origin, db, log, store, SB,
    async setSetting(key, value) { await db.query('insert into app_settings(key,value) values($1,$2) on conflict(key) do update set value=excluded.value', [key, typeof value === 'string' ? value : JSON.stringify(value)]); },
    async getSetting(key) { const r = await db.query('select value from app_settings where key=$1', [key]); return r.rows[0] ? r.rows[0].value : null; },
    async insert(table, row) { const ks = Object.keys(row); await db.query('insert into ' + table + '(' + ks.join(',') + ') values(' + ks.map((_, i) => '$' + (i + 1)).join(',') + ')', ks.map((k) => (row[k] !== null && typeof row[k] === 'object' ? JSON.stringify(row[k]) : row[k]))); },
    async api(action, { method = 'GET', token, role = 'ceo', body, query = '' } = {}) {
      const headers = {}; if (token) headers['X-MMM-' + (role === 'ceo' ? 'CEO' : role === 'operator' ? 'Operator' : 'Family') + '-Session'] = token; if (body) headers['content-type'] = 'application/json';
      const r = await realFetch(origin + '/api/ops?action=' + action + query, { method, headers, body: body ? JSON.stringify(body) : undefined }); let j = null; try { j = await r.json(); } catch (_) {} return { status: r.status, j };
    },
    async login(role) { const action = role === 'ceo' ? 'ceo_login' : role === 'operator' ? 'operator_login' : 'family_login'; const r = await this.api(action, { method: 'POST', body: { pin: role === 'operator' ? PINS.va : PINS[role] } }); const t = r.j && (r.j.ceo_session_token || r.j.operator_session_token || r.j.family_session_token || r.j.token); if (!t) throw new Error('login failed for ' + role + ': ' + JSON.stringify(r.j)); return t; },
    async stop() { globalThis.fetch = realFetch; server.close(); await db.close(); },
  };
}
