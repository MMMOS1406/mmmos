// CEO-008 Phase 0 — preservation harness: stub backend.
//
// Serves the REAL public/ app and answers every Supabase REST call and every /api/* call from
// synthetic fixtures held in memory. Nothing here can reach production:
//   * index.html is served with SUPABASE_URL rewritten to this server (/__sb);
//   * every response carries a CSP of connect-src 'self', so a real browser cannot fetch/XHR
//     anywhere else even if some code path hard-coded another host;
//   * every non-GET request, and every API action classified as a write, is recorded in a log.
//
// Used by run.mjs (automated checks) and preview.mjs (a human-navigable, write-safe preview).
import http from 'node:http';
import { projectState as _spProject, sanitizeStateSave as _spSanitize } from '../../lib/stateProjection.mjs';
import { planMusicTasks, hasWork, stateChange } from '../../lib/srvMusicCadence.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { makeFixture } from './fixtures.mjs';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.txt': 'text/plain', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
};

const READISH = /(^|_)(list|get|status|check|probe|state|matrix|health|config|poll|load|summary|metrics|detail|debug|verify|login|report|queue_status|rankings|recommendations|dashboard|foundation|learning|performance|memory|notifications|catalog)(_|$)/;
const WRITEISH = /(^|_)(create|update|save|delete|set|add|approve|reject|revise|revision|request|start|generate|publish|upload|register|authorize|execute|rollback|seed|clean|sync|mark|apply|toggle|recompute|contain|finish|chunk|render|export|link|exchange|pull|remove|revoke|pair|pairing|reset|submit|record|run|regen|build|compose|slice|concat|prepare|enable|disable|retry|resolve|log|review|curate|materialize|ingest|brand|pause|resume|reconcile)(_|$)/;

export function classifyAction(action) {
  if (!action) return 'unknown';
  if (WRITEISH.test(action) && !/^(list|get)_/.test(action) && !/_(list|get|status)$/.test(action)) return 'write';
  if (READISH.test(action)) return 'read';
  return 'unclassified';
}

// Opt-in (fixture.restFilter): the PostgREST subset the simplified Home uses — eq.X, not.is.null, order=col.asc|desc, limit.
function pgFilter(rows, params) {
  let out = rows.slice();
  for (const [k, v] of params) {
    if (['select', 'order', 'limit', 'offset', 'apikey'].includes(k)) continue;
    if (v.startsWith('eq.')) out = out.filter((r) => String(r[k]) === decodeURIComponent(v.slice(3)));
    else if (v === 'not.is.null') out = out.filter((r) => r[k] != null);
    else if (/^(lt|lte|gt|gte)\./.test(v)) { const op = v.slice(0, v.indexOf('.')), x = decodeURIComponent(v.slice(op.length + 1)); out = out.filter((r) => { const a = String(r[k] == null ? '' : r[k]); return op === 'lt' ? a < x : op === 'lte' ? a <= x : op === 'gt' ? a > x : a >= x; }); }
    else if (v.startsWith('like.')) { const rx = new RegExp(decodeURIComponent(v.slice(5)).split('*').map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*')); out = out.filter((r) => rx.test(String(r[k] == null ? '' : r[k]))); }
  }
  const o = params.get('order');
  if (o) { const [col, dir] = o.split('.'); out.sort((a, b) => (a[col] > b[col] ? 1 : a[col] < b[col] ? -1 : 0) * (dir === 'desc' ? -1 : 1)); }
  const off = Math.max(0, Number(params.get('offset')) || 0), l = Number(params.get('limit'));   // offset: the app's package pager (pagedPackages) reads page by page
  if (off > 0 || l > 0) out = out.slice(off, l > 0 ? off + l : undefined);
  return out;
}

export function startStub({ publicDir, port = 0, fixture = makeFixture(), quiet = true } = {}) {
  const store = { settings: { ...fixture.settings }, tables: JSON.parse(JSON.stringify(fixture.tables)) };
  const log = [];
  const unknown = new Set();
  const proxied = [];
  const statics = [];                       // every static file served (so tests can prove what the page did and did not request)
  let origin = '';

  const send = (res, code, body, headers = {}) => {
    const h = {
      'Content-Security-Policy': "connect-src 'self'; frame-src *; img-src * data: blob:; media-src * data: blob:;",
      'Cache-Control': 'no-store', ...headers,
    };
    if (typeof body === 'object' && !Buffer.isBuffer(body)) { h['Content-Type'] = 'application/json'; body = JSON.stringify(body); }
    res.writeHead(code, h); res.end(body);
  };

  function record(req, extra) {
    const u = new URL(req.url, 'http://x');
    log.push({ method: req.method, path: u.pathname, action: u.searchParams.get('action') || '', via: req.__via || '', ...extra });
  }

  async function readBody(req) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString('utf8');
    let json = null; try { json = raw ? JSON.parse(raw) : null; } catch { /* not json */ }
    return { raw, json };
  }

  async function handleSupabase(req, res, u, pre) {   // pre: {json} when the call arrives through the db_proxy action (CEO-017B)
    const rest = u.pathname.replace(/^\/__sb/, '');
    if (fixture.lockdown) { const lk = fixture.lockdown.sb(req, res, u, pre, { send }); if (lk) return lk; }   // CEO-017F: opt-in lockdown simulation (tests/preservation/lockdown-layer.mjs)
    if (req.method === 'GET' || req.method === 'HEAD') {
      const m = rest.match(/^\/rest\/v1\/([a-z0-9_]+)/);
      if (!m) { record(req, { kind: 'sb-read', note: 'non-rest' }); return send(res, 200, []); }
      const table = m[1];
      record(req, { kind: 'sb-read', table });
      if (table === 'app_settings') {
        const k = (u.searchParams.get('key') || '').replace(/^eq\./, '');
        if (k && k in store.settings) return send(res, 200, [{ key: k, value: store.settings[k] }]);
        return send(res, 200, []);
      }
      return send(res, 200, fixture.restFilter ? pgFilter(store.tables[table] || [], u.searchParams) : (store.tables[table] || []));   // restFilter: opt-in PostgREST subset (eq / not.is.null / order / limit) for real-data replays
    }
    const { json } = pre || await readBody(req);
    const rpc = rest.match(/^\/rest\/v1\/rpc\/([a-z0-9_]+)/);
    if (rpc) {
      record(req, { kind: 'sb-write', rpc: rpc[1], key: json && json.p_key });
      if (rpc[1] === 'mmm_state_save' && json && json.p_key) store.settings[json.p_key] = JSON.stringify(json.p_new);
      return send(res, 200, null);
    }
    const t = rest.match(/^\/rest\/v1\/([a-z0-9_]+)/);
    record(req, { kind: 'sb-write', table: t && t[1] });
    // opt-in (Farsi Mix tests): keep upserted rows so a page reload sees them, as the real database would
    if (fixture.persistTableWrites && t && t[1] === 'packages' && json) { const rows = Array.isArray(json) ? json : [json]; const tab = store.tables.packages || (store.tables.packages = []); for (const r of rows) { const i = tab.findIndex((x) => x.package_id === r.package_id); if (i >= 0) tab[i] = { ...tab[i], ...r }; else tab.push(r); } }
    return send(res, 201, []);
  }

  async function handleApi(req, res, u) {
    const { json } = req.method === 'GET' ? { json: null } : await readBody(req);
    const action = u.searchParams.get('action') || (json && json.action) || '';
    const cls = classifyAction(action);
    const isWrite = req.method !== 'GET' ? cls !== 'read' : cls === 'write';
    record(req, { kind: 'api', cls, write: isWrite });
    if (u.pathname === '/api/ops') {
      if (action === 'db_proxy') {   // CEO-017B — replay the proxied REST call against the same fixture store; remember it came through the proxy
        proxied.push({ method: json.method, path: String(json.path).split('?')[0], roles: ['ceo_session_token', 'operator_session_token', 'family_session_token'].filter((k) => json[k]) });
        if (fixture.lockdown) { const d = fixture.lockdown.proxy(json); if (d) return send(res, d.status, d.body); }   // CEO-017F: the real proxy policy decides
        if (fixture.projection && json.operator_session_token && !json.ceo_session_token) {   // STAGE 4 (opt-in): the real server-side projection for the VA, applied to the fixture store
          const SK = 'mmm_finance_v118'; const pth = String(json.path);
          if ((json.method || 'GET') === 'GET' && /^app_settings\?/.test(pth) && pth.includes('key=eq.' + SK) && SK in store.settings) { record({ method: 'GET', url: '/rest/v1/app_settings' }, { kind: 'sb-read', table: 'app_settings' }); return send(res, 200, [{ key: SK, value: JSON.stringify(_spProject('operator', JSON.parse(store.settings[SK]))) }]); }
          if ((json.method || 'GET') === 'POST' && /^rpc\/mmm_state_save/.test(pth)) {   // sanitise, then merge like the SQL does for the keys the VA may touch: hidden keys and other engines' tasks stay as stored
            let b = {}; try { b = JSON.parse(json.body || '{}'); } catch { b = {}; } const san = _spSanitize('operator', b); const cur = JSON.parse(store.settings[SK] || '{}'); const OPE = ['SRV Farsi', 'SRV English'];
            const merged = { ...cur, ...san.p_new, tasks: [...(Array.isArray(cur.tasks) ? cur.tasks : []).filter((t) => !OPE.includes(t && t.engine)), ...((san.p_new && san.p_new.tasks) || [])], engineState: { ...(cur.engineState || {}), ...((san.p_new && san.p_new.engineState) || {}) } };
            store.settings[SK] = JSON.stringify(merged); record({ method: 'POST', url: '/rest/v1/rpc/mmm_state_save' }, { kind: 'sb-write', rpc: 'mmm_state_save', key: SK }); return send(res, 200, null);
          }
        }
        const u2 = new URL('/__sb/rest/v1/' + json.path, 'http://x');
        let pj = null; try { pj = json.body ? JSON.parse(json.body) : null; } catch { pj = null; }
        return await handleSupabase({ method: json.method || 'GET', headers: {}, url: u2.pathname + u2.search, __via: 'proxy' }, res, u2, { json: pj });
      }
      if (action === 'ceo_login') return send(res, 200, { ok: true, ceo_session_token: 'stub.session', expires_at: new Date(Date.now() + 3600e3).toISOString() });
      if (action === 'family_login') return json && json.pin === 'stub-pin' ? send(res, 200, { ok: true, family_session_token: 'stub.family', expires_at: new Date(Date.now() + 3600e3).toISOString() }) : send(res, 401, { ok: false, error: 'invalid_credentials' });
      if (action === 'ceo_check_session') return send(res, 200, { ok: true });
      if (action === 'srv_music_cadence' && fixture.api[action] === undefined) {   // the production queue: the real planner against the fixture store
        const SK = 'mmm_finance_v118'; const state = JSON.parse(store.settings[SK] || '{"tasks":[]}');
        const packages = (store.tables.packages || []).map((r) => { try { return JSON.parse(r.full_package); } catch { return null; } }).filter(Boolean);
        const plan = planMusicTasks({ state, packages, studioShortsOn: true, studioMixOn: true, farsiMixOn: true, nowMs: Date.now() });
        if (hasWork(plan)) store.settings[SK] = JSON.stringify({ ...state, ...stateChange(state, plan).next });
        return send(res, 200, { ok: true, created: plan.create, planned: plan.create, reviewed: plan.reconcile, slots: plan.slots, skipped: plan.skipped });
      }
      // SRV-STUDIO-V2-017 — VA sign-in, modelled on production: no VA PIN set → operator_not_configured (the
      // browser keeps its legacy PIN); with fixture.operatorPin set → server-verified session or invalid_credentials.
      if (action === 'operator_login') {
        // CEO-017A step B: the browser has no PIN of its own any more; the synthetic test PIN 'stub-pin' signs the VA in.
        if (!fixture.operatorPin && !(json && json.pin === 'stub-pin')) return send(res, 200, { ok: false, error: 'operator_not_configured' });
        return json && (json.pin === fixture.operatorPin || json.pin === 'stub-pin')
          ? send(res, 200, { ok: true, operator_session_token: 'stub.operator', expires_at: new Date(Date.now() + 3600e3).toISOString() })
          : send(res, 401, { ok: false, error: 'invalid_credentials' });
      }
      const canned = fixture.api[action];
      if (canned !== undefined) { const v = typeof canned === 'function' ? await canned(json, store) : canned; if (v && typeof v === 'object' && v.__status) { const { __status, ...rest } = v; return send(res, __status, rest); } return send(res, 200, v); }   // a function may be async and may set __status (Farsi Mix upload tests)
      unknown.add(action || '(none)');
      return send(res, 200, { ok: true });
    }
    if (/^\/api\/(youtube|tiktok|instagram)\/(status|sync)/.test(u.pathname)) return send(res, 200, { ok: true, connected: false, connections: [] });
    if (u.pathname === '/api/reports/weekly') return send(res, 200, fixture.api.__weekly || { ok: true, report: null });
    if (u.pathname.startsWith('/api/queue')) return send(res, 200, { ok: true, queue: [], pending: 0 });
    unknown.add(u.pathname);
    return send(res, 200, { ok: true });
  }

  const server = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://x');
      if (u.pathname === '/__stub/log') return send(res, 200, { log, unknown: [...unknown], statics, proxied, lockdown: fixture.lockdown ? fixture.lockdown.report() : null });
      if (u.pathname === '/__stub/reset') { proxied.length = 0; log.length = 0; unknown.clear(); statics.length = 0; store.settings = { ...fixture.settings }; return send(res, 200, { ok: true }); }
      if (u.pathname === '/__stub/state') return send(res, 200, { value: store.settings[u.searchParams.get('key') || 'mmm_finance_v118'] || null });
      if (u.pathname.startsWith('/__sb/')) return await handleSupabase(req, res, u);
      if (u.pathname.startsWith('/api/')) return await handleApi(req, res, u);
      let p = decodeURIComponent(u.pathname);
      if (p === '/') p = '/index.html';
      let file = path.join(publicDir, p);
      if (fixture.mediaDir && p.startsWith('/media/')) { file = path.join(fixture.mediaDir, p.slice(7)); if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) { record(req, { kind: 'static-404' }); return send(res, 404, 'not found', { 'Content-Type': 'text/plain' }); } statics.push(p); return send(res, 200, fs.readFileSync(file), { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' }); }   // opt-in: synthetic test songs for the Farsi Mix full-duration render
      if (!file.startsWith(publicDir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { record(req, { kind: 'static-404' }); return send(res, 404, 'not found', { 'Content-Type': 'text/plain' }); }
      statics.push(p);
      let body = fs.readFileSync(file);
      if (p === '/index.html') {
        body = Buffer.from(body.toString('utf8').replace("const SUPABASE_URL='https://tldcwvtwjypmwynsklsd.supabase.co'", `const SUPABASE_URL='${origin}/__sb'`), 'utf8');
      }
      return send(res, 200, body, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    } catch (e) {
      if (!quiet) console.error(e);
      send(res, 500, { ok: false, error: String(e && e.message) });
    }
  });

  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => {
      const p = server.address().port; origin = `http://127.0.0.1:${p}`;
      resolve({ origin, port: p, log, unknown, store, close: () => new Promise((r) => server.close(r)) });
    });
  });
}
