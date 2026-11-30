// VA Task Center — real browser, real page, real server (isolated environment). No production, no network, test data only.
//   PUPPETEER_CORE=<dir> node tests/briefs/e2e_va_task_center.mjs [--shots dir] [--task file.json]     (hard limit 150 s)
import fs from 'node:fs'; import path from 'node:path';
import { startEnv } from './env.mjs'; import { launch, open, signIn, sleep } from './browser.mjs';
let browser = null;
setTimeout(async () => { console.log('FAIL  time limit of 150 s exceeded'); try { await browser?.close(); } catch (_) {} process.exit(3); }, 150000).unref();
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const SHOTS = arg('--shots'); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const TASK = arg('--task') ? JSON.parse(fs.readFileSync(arg('--task'), 'utf8')) : { title: 'Benchmark task <img src=x onerror=window.__xss=1>', instructions: 'Study the benchmark first.\nStop at the polished MP3.' };
const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || !d ? '' : '  — ' + String(d).slice(0, 300)}`); };
const shot = async (page, name) => { if (!SHOTS) return; await page.evaluate(() => document.querySelector('[data-tc-center], [data-tc-card]')?.scrollIntoView()); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };

const env = await startEnv();
await env.setSetting('srv_studio_v2_enabled', 'true');
const EXP = { id: 'imp_test00000001', key: 'thumbnail_test:srv_studio', exp: 'thumbnail_test', variable: 'thumbnail', arm: 'A', slot: 1, of: 6, label: 'Normal thumbnail text', instruction: 'THUMBNAIL TEST — arm A. Change nothing else.' };
const now = Date.now();
const task = (id, extra) => ({ id, engine: 'SRV English', status: 'assigned', contentType: 'Long', contentFormat: 'long', isLong: true, mood: 'Emotional', createdAt: now - 600000 + id, ...extra });
await env.setSetting('mmm_finance_v118', { tasks: [task(230, { name: 'SRV English — Long (running test)', experiment: EXP }), task(240, { name: 'SRV English — [TEST] validation Long', isTest: true })], engineState: {} });
browser = await launch();
const center = (page) => page.evaluate(() => (document.querySelector('[data-tc-center]') || {}).innerText || '');
const ready = (page) => page.waitForSelector('[data-tc-center][data-tc-state="ready"]', { timeout: 20000 });
const press = async (page, action, extra = '') => { await page.waitForSelector(`[data-tc-center] [data-tc="${action}"]${extra}`, { timeout: 15000 }); await page.click(`[data-tc-center] [data-tc="${action}"]${extra}`); await sleep(900); };
const above = (page) => page.evaluate(() => { const c = document.querySelector('[data-tc-center]'); const op = [...document.querySelectorAll('div')].find((d) => d.childElementCount === 0 && d.textContent.includes('OPERATOR MODE')); return !!(c && op && (c.compareDocumentPosition(op) & Node.DOCUMENT_POSITION_FOLLOWING) && c.getBoundingClientRect().top < op.getBoundingClientRect().top); });

/* ── CEO writes the task ── */
const ceo = await open(browser, env, { width: 1280, height: 900 });
await signIn(ceo.page, 'ceo'); await ceo.page.evaluate(() => renderTab('tasks')); await ready(ceo.page);
check('Admin: the VA Task Center is shown above Operator Mode', await above(ceo.page));
check('both business views exist, SRV Farsi and SRV Studio', /SRV Farsi/.test(await center(ceo.page)) && /SRV Studio/.test(await center(ceo.page)));
await press(ceo.page, 'biz', '[data-biz="srv_studio"]'); await ready(ceo.page); await press(ceo.page, 'new');
await ceo.page.type('[data-tc-f="title"]', TASK.title);
await ceo.page.evaluate((t) => { const e = document.querySelector('[data-tc-f="instructions"]'); e.value = t; e.dispatchEvent(new Event('input', { bubbles: true })); }, TASK.instructions);
check('the running-test production task cannot be selected', await ceo.page.evaluate(() => document.querySelector('[data-tc-f="production_task_id"] option[value="230"]').disabled));
await ceo.page.evaluate(() => renderTab('tasks')); await ready(ceo.page);
check('a half-written task survives the screen being redrawn', await ceo.page.evaluate((t) => document.querySelector('[data-tc-f="title"]')?.value === t, TASK.title));
await press(ceo.page, 'save');
await ceo.page.waitForFunction(() => /Draft — not visible to the VA/.test(document.querySelector('[data-tc-center]').innerText), { timeout: 15000 });
check('Save keeps a draft', true); await shot(ceo.page, '1-admin-draft');

/* ── the VA does not see drafts ── */
let va = await open(browser, env, { width: 390, height: 844 });
await signIn(va.page, 'operator'); await ready(va.page); await press(va.page, 'biz', '[data-biz="srv_studio"]'); await ready(va.page);
check('VA does not see the draft', /No approved tasks/.test(await center(va.page)));
await press(ceo.page, 'approve');
await ceo.page.waitForFunction(() => /visible to the VA/.test(document.querySelector('[data-tc-center]').innerText), { timeout: 15000 });
check('CEO approves it', true); await shot(ceo.page, '2-admin-approved');

/* ── after a fresh login, on a phone ── */
await va.context.close(); va = await open(browser, env, { width: 390, height: 844 });
await signIn(va.page, 'operator'); await ready(va.page); await press(va.page, 'biz', '[data-biz="srv_studio"]'); await ready(va.page);
let t = await center(va.page);
check('fresh VA login: the approved task is there, Pending, above Operator Mode', t.includes(TASK.title) && /Pending/i.test(t) && await above(va.page), t.slice(0, 200));
check('VA has no create, edit, approve or cancel controls', await va.page.evaluate(() => !document.querySelector('[data-tc-center] [data-tc="new"], [data-tc-center] [data-tc="edit"], [data-tc-center] [data-tc="approve"], [data-tc-center] [data-tc="cancel"]')));
await va.page.evaluate(() => { document.querySelector('[data-tc-center] details').open = true; });
check('the full instructions are readable', (await center(va.page)).includes(TASK.instructions.split('\n')[0]));
check('task text is escaped (nothing injected runs)', !(await va.page.evaluate(() => window.__xss || document.querySelector('[data-tc-center] img'))));
check('phone width: no horizontal scrolling', await va.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
await shot(va.page, '3-va-phone-task');
await va.page.reload({ waitUntil: 'domcontentloaded' }); await sleep(2500);
if (!(await va.page.evaluate(() => !!document.querySelector('#appScreen.show')))) await signIn(va.page, 'operator');
await va.page.waitForSelector('[data-tc-center][data-tc-state="ready"]', { timeout: 20000 });
check('after a page reload the task is still there (SRV Studio view remembered)', (await center(va.page)).includes(TASK.title));
await press(va.page, 'status', '[data-state="in_progress"]'); await va.page.waitForFunction(() => /Status saved/.test(document.querySelector('[data-tc-center]').innerText), { timeout: 15000 });
check('VA sets In Progress', /IN PROGRESS/i.test(await center(va.page)));
await press(va.page, 'status', '[data-state="blocked"]'); await sleep(1200);
check('Blocked without a note is refused in the screen', /Not saved/.test(await center(va.page)));
await va.page.type('[data-tc-note]', 'waiting for the CEO to approve the MP3'); await press(va.page, 'status', '[data-state="blocked"]');
await va.page.waitForFunction(() => /Status saved/.test(document.querySelector('[data-tc-center]').innerText), { timeout: 15000 });
await ceo.page.evaluate(() => renderTab('tasks')); await sleep(300); await press(ceo.page, 'biz', '[data-biz="silk_road_voices"]'); await ready(ceo.page);
check('the Studio task is not shown in the SRV Farsi view', !(await center(ceo.page)).includes(TASK.title));
await press(ceo.page, 'biz', '[data-biz="srv_studio"]');
await ceo.page.waitForFunction(() => { const t = document.querySelector('[data-tc-center]').innerText; return /blocked/i.test(t) && t.includes('waiting for the CEO to approve the MP3'); }, { timeout: 10000 }).then(() => check('CEO sees the VA status and note', true), async () => check('CEO sees the VA status and note', false, (await center(ceo.page)).replace(/\n/g, ' | ')));

/* ── production task cards ── */
await va.page.setViewport({ width: 1280, height: 900 });
await va.page.evaluate(() => openExec('240')); await va.page.waitForSelector('[data-tc-card="240"][data-tc-state="ready"]', { timeout: 20000 });
check('the production task card shows the approved instructions', /CEO-APPROVED VA TASKS/.test(await va.page.evaluate(() => document.querySelector('[data-tc-card="240"]').innerText)));
await shot(va.page, '4-va-production-card');
await va.page.evaluate(() => { closeExec(); openExec('230'); }); await va.page.waitForSelector('[data-tc-card="230"][data-tc-state="ready"]', { timeout: 20000 });
const c230 = await va.page.evaluate(() => ({ card: document.querySelector('[data-tc-card="230"]').innerText, body: document.body.innerText }));
check('the running-test card keeps its test instruction and applies no VA task', /follow the test instruction only/.test(c230.card) && !c230.card.includes('Study') && /THUMBNAIL TEST — arm A/.test(c230.body), c230.card);

/* ── cancel ── */
await press(ceo.page, 'cancel'); await ceo.page.waitForFunction(() => /Cancelled/.test(document.querySelector('[data-tc-center]').innerText), { timeout: 15000 });
await va.context.close(); va = await open(browser, env); await signIn(va.page, 'operator'); await ready(va.page); await press(va.page, 'biz', '[data-biz="srv_studio"]'); await ready(va.page);
check('after cancellation the VA no longer sees the task', /No approved tasks/.test(await center(va.page)));
check('Operator Mode still renders underneath', /OPERATOR MODE/.test(await va.page.evaluate(() => document.body.innerText)));
check('no page errors on either side', ceo.errors.length === 0 && va.errors.length === 0, ceo.errors.concat(va.errors).join(' | '));
check('nothing left the isolated environment', !env.log.some((x) => x.startsWith('refused outbound')));
await browser.close(); await env.stop();
const bad = R.filter((x) => !x).length; console.log(`\n${R.length} checks, ${bad} failed`); process.exit(bad ? 1 : 0);
