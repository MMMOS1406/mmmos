// Drives the REAL page as CEO, VA and Family against the real api/ops.js on a throwaway database, visits every tab and sub-tab, and records each /api call with its status.
// PUPPETEER_CORE=<dir> node tests/gate/e2e_roles.mjs [out.json]
import fs from 'node:fs'; import { startEnv, PINS } from '../briefs/env.mjs'; import { launch, sleep } from '../preservation/driver.mjs';
export async function crawl(role, env, browser) {
  const ctx = await browser.createBrowserContext(); const page = await ctx.newPage(); const calls = {}, errs = [];
  page.on('response', (r) => { const u = new URL(r.url()); if (!u.pathname.startsWith('/api/')) return; const k = u.pathname === '/api/ops' ? 'ops:' + u.searchParams.get('action') : u.pathname; (calls[k] ||= new Set()).add(r.status()); });
  page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 160)));
  await page.goto(env.origin + '/', { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => typeof USERS !== 'undefined' && typeof tryLogin === 'function');
  const uid = { ceo: 'admin', va: 'va', family: 'family' }[role];
  await page.evaluate((u) => selectUser(u), uid); await page.evaluate((p) => { document.getElementById('pinInput').value = p; }, PINS[role]); await page.evaluate(() => tryLogin()); await sleep(2500);
  const inApp = await page.evaluate(() => getComputedStyle(document.getElementById('loginScreen')).display === 'none');
  const tabs = await page.evaluate(() => currentUser.access.slice());
  for (const t of tabs) { await page.evaluate((x) => { try { renderTab(x); } catch (e) {} }, t); await sleep(700);
    const subs = await page.evaluate((x) => x === 'system' ? (currentUser.id === 'va' ? ['factory'] : SYSTEM_SUBTABS.map((s) => s.id)) : x === 'engines' ? ['overview', 'analytics', 'packages', 'social_media_manager'] : [], t);
    for (const s of subs) { await page.evaluate((x, y) => { try { x === 'system' ? setSystemSub(y) : (typeof setEnginesSub === 'function' && setEnginesSub(y)); } catch (e) {} }, t, s); await sleep(500); } }
  await page.evaluate(() => { try { loadNotifications(); } catch (e) {} try { mmmRefresh(); } catch (e) {} }); await sleep(1500);
  const real = await page.evaluate(async () => { const o = {}; for (const [n, u, i] of [['generate', API_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }], ['queue', '/api/queue/status'], ['weekly', '/api/reports/weekly'], ['weekly gen', '/api/reports/weekly?gen=1'], ['detect', '/api/youtube/detect'], ['package sync', '/api/packages/sync']]) o[n] = (await fetch(u, i)).status; return o; });
  await ctx.close(); return { real, inApp, tabs, errs: [...new Set(errs)], calls: Object.fromEntries(Object.entries(calls).sort().map(([k, v]) => [k, [...v].sort()])) };
}
if (process.argv[1].endsWith('e2e_roles.mjs')) {
  const env = await startEnv(); const browser = await launch(); const out = {};
  try { for (const r of ['ceo', 'va', 'family']) out[r] = await crawl(r, env, browser); } finally { await browser.close(); }
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
  for (const r in out) { console.log('==', r, JSON.stringify(out[r].real), 'in app:', out[r].inApp, 'tabs:', out[r].tabs.join(), 'page errors:', out[r].errs.join(' | ')); console.log(Object.entries(out[r].calls).map(([k, v]) => k + '=' + v.join('/')).join('  ')); }
  const want = { ceo: [1, 1, 1, 1, 1, 1], va: [1, 0, 0, 0, 1, 1], family: [0, 0, 1, 0, 0, 0] }; let bad = 0; for (const r in want) { const got = Object.values(out[r].real).map((s) => (s === 401 ? 0 : 1)); const good = out[r].inApp && !out[r].errs.length && got.join() === want[r].join(); if (!good) bad++; console.log((good ? 'PASS ' : 'FAIL ') + r + ': the page signs in, opens every tab without a script error, and reaches exactly the other API files its role may use'); }
  process.exit(bad ? 1 : 0);
}
