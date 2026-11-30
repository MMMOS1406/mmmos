// Shared browser helpers for the isolated environment (real page, real server). Only the isolated server is reachable; storage host requests are served by it.
import { loadPuppeteer, CHROME, sleep } from '../preservation/driver.mjs';
import { PINS } from './env.mjs';
export { sleep };
export async function launch() { return loadPuppeteer().launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 900000, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] }); }   // no hostname resolves: production is unreachable even by accident
export async function open(browser, env, { width = 1280, height = 900 } = {}) {
  const context = await browser.createBrowserContext(); const page = await context.newPage(); const errors = []; const blocked = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 300)));
  page.on('dialog', async (d) => { await d.accept(); });
  await page.setViewport({ width, height });
  await page.setRequestInterception(true);
  page.on('request', async (r) => {
    const u = r.url();
    if (u.startsWith(env.origin) || u.startsWith('data:') || u.startsWith('blob:') || u === 'about:blank') return r.continue();
    // object URLs minted by the server for the isolated store (https://isolated.supabase.test/...) are served from it
    if (u.startsWith('https://isolated.supabase.test/')) return r.continue({ url: env.origin + '/__sb/' + u.slice('https://isolated.supabase.test/'.length) });
    blocked.push(u.slice(0, 100)); return r.abort('blockedbyclient');
  });
  await page.goto(env.origin + '/', { waitUntil: 'domcontentloaded' });
  return { page, context, errors, blocked };
}
export async function signIn(page, role) {
  await page.waitForFunction(() => typeof USERS !== 'undefined' && typeof selectUser === 'function');
  const id = await page.evaluate((r) => (USERS.find((u) => (r === 'ceo' ? u.ceoAuth : r === 'operator' ? /operator|va/i.test(u.role) || u.id === 'va' : /family/i.test(u.role))) || {}).id, role);
  await page.evaluate((i) => selectUser(i), id);
  await page.evaluate((p) => { document.getElementById('pinInput').value = p; }, role === 'ceo' ? PINS.ceo : role === 'operator' ? PINS.va : PINS.family);
  await page.evaluate(() => tryLogin());
  await page.waitForFunction(() => document.getElementById('appScreen').classList.contains('show') && typeof currentUser !== 'undefined' && currentUser, { timeout: 20000 });
  await sleep(2500);
}
export const text = (page, sel) => page.evaluate((s) => (document.querySelector(s) || {}).innerText || '', sel);
export async function clickText(page, scope, label) {
  const ok = await page.evaluate((s, l) => { const root = document.querySelector(s) || document.body; const b = [...root.querySelectorAll('button')].find((x) => x.offsetParent !== null && x.innerText.trim().startsWith(l)); if (!b) return false; b.click(); return true; }, scope, label);
  if (!ok) throw new Error('button not found: ' + label);
  await sleep(900);
}
