// STAGE 4 — the VA in a REAL browser with the server-side projection on: the operator screens still work, the page never holds Finance/Plaid/Investment data,
// a VA save keeps the hidden state intact, CEO and Family still receive everything. Stub backend only (synthetic records).
//   PUPPETEER_CORE=<dir> CHROME_PATH=... node tests/security/e2e_va_projection.mjs [publicDir=public]
import fs from 'node:fs';
import { startStub } from '../preservation/stub-server.mjs'; import { makeFixture } from '../preservation/fixtures.mjs';
import { launch, openPage, login, settle, sleep } from '../preservation/driver.mjs';
const pub = fs.realpathSync(process.argv[2] || 'public');
const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`); };
const SK = 'mmm_finance_v118';
const fixture = makeFixture(); fixture.projection = true;
const base = JSON.parse(fixture.settings[SK]);
const state = { ...base, income: [{ n: 'salary-X', amt: 123456 }], debts: [{ n: 'loan-X', amt: 234567 }], portfolio: [{ sym: 'ZZZ', qty: 345678 }], plaidCash: 456789, plaidItems: [{ item_id: 'plaid-item-X' }], availableCash: 567890,
  investmentEngine: { monthly: { '2026-11': { v: 678901 } } }, ceoCCDecisions: { d1: 'approve' },
  tasks: [{ id: 501, engine: 'SRV Farsi', name: 'SRV Farsi — Long · Female — Happy (auto)', contentType: 'Long Script', contentFormat: 'long', status: 'assigned', autoCreated: true, reviewStatus: 'acknowledged', isoDate: '2026-12-04', createdAt: 1790000000000 },
          { id: 502, engine: 'SRV English', name: 'SRV English — Female — Emotional · Long (auto-created)', contentType: 'Long', contentFormat: 'long', isLong: true, status: 'assigned', autoCreated: true, reviewStatus: 'acknowledged', isoDate: '2026-12-05', createdAt: 1790000000001, experiment: { id: 'imp1', arm: 'A', instruction: 'THUMBNAIL TEST — arm A' } },
          { id: 503, engine: 'Investment Engine', name: 'Update Investment Engine — 2026-10', status: 'open' }, { id: 504, engine: 'NextWave', name: 'NextWave — Long · Finance (auto)', status: 'assigned', contentType: 'Long Script' }, { id: 505, engine: 'AI Studio', name: 'AI Studio — Long', status: 'assigned', contentType: 'Long Script' }],
  engineState: { 'NextWave': 'test', 'AI Studio': 'paused' } };
fixture.settings[SK] = JSON.stringify(state);
const stub = await startStub({ publicDir: pub, fixture, quiet: true }); const browser = await launch();
const HIDDEN = /123456|234567|345678|456789|567890|678901|plaid-item-X|salary-X|loan-X|Update Investment Engine|NextWave —|AI Studio —/;
try {
  /* ---- VA ---- */
  const { page, pageErrors } = await openPage(browser, stub.origin); await login(page, stub.origin, 'va'); await settle(page, stub.origin, 1200);
  const probe = await page.evaluate(() => ({ user: currentUser && currentUser.id, keys: Object.keys(D).filter((k) => ['income', 'debts', 'portfolio', 'plaidItems', 'availableCash', 'investmentEngine', 'ceoCCDecisions'].includes(k)).map((k) => [k, JSON.stringify(D[k])]), tasks: (D.tasks || []).map((t) => t.engine + '#' + t.id), body: document.body.innerText.slice(0, 6000), all: JSON.stringify(D).slice(0, 400000) }));
  check('VA signed in (operator) and the app rendered its operator screen', probe.user === 'va' && /OPERATOR MODE|SRV FARSI|SRV ENGLISH/i.test(probe.body));
  check('the VA page holds ONLY the two SRV engines\' tasks (Investment, NextWave, AI Studio tasks are not in memory)', probe.tasks.every((x) => /^SRV (Farsi|English)#/.test(x)) && probe.tasks.includes('SRV English#502') && probe.tasks.includes('SRV Farsi#501'), probe.tasks.join());   // the production queue adds further music tasks
  check('NONE of the Finance / Plaid / Investment / goals / CEO values reach the VA page (D and visible text)', !HIDDEN.test(probe.all) && !HIDDEN.test(probe.body));
  check('SRV task data incl. the experiment tag is intact for the VA', await page.evaluate(() => { const t = D.tasks.find((x) => x.id === 502); return !!(t && t.experiment && t.experiment.arm === 'A'); }));
  // a real VA edit through the app's own save path
  await page.evaluate(async () => { const t = D.tasks.find((x) => x.id === 501); t.status = 'in_progress'; t.vaNote = 'edited-by-va'; await saveAppState(); });
  await sleep(900);
  const stored = JSON.parse(stub.store.settings[SK]);
  check('after the VA save the stored state keeps EVERY hidden key and every other business\'s task byte-identical', JSON.stringify(stored.income) === JSON.stringify(state.income) && JSON.stringify(stored.debts) === JSON.stringify(state.debts) && JSON.stringify(stored.portfolio) === JSON.stringify(state.portfolio) && stored.plaidCash === 456789 && JSON.stringify(stored.plaidItems) === JSON.stringify(state.plaidItems) && stored.availableCash === 567890 && JSON.stringify(stored.investmentEngine) === JSON.stringify(state.investmentEngine) && stored.tasks.filter((t) => [503, 504, 505].includes(t.id)).length === 3 && stored.engineState.NextWave === 'test');
  check('…and the VA\'s own edit was stored', stored.tasks.find((t) => t.id === 501).vaNote === 'edited-by-va' && stored.tasks.find((t) => t.id === 501).status === 'in_progress');
  check('no uncaught page errors in the VA session', pageErrors.length === 0, pageErrors.slice(0, 2).join(' | '));
  // STAGE 4: same-origin API calls carry the role's session in HEADERS (never the URL)
  const seen = []; page.on('request', (rq) => { if (/\/api\/ops\?action=get_notifications/.test(rq.url())) seen.push({ url: rq.url(), h: rq.headers() }); });
  await page.evaluate(() => fetch('/api/ops?action=get_notifications').catch(() => 0)); await sleep(400);
  check('VA call to a gated action carries X-MMM-Operator-Session in the header and no token in the URL', seen.length >= 1 && !!seen[0].h['x-mmm-operator-session'] && !/token|session=/i.test(seen[0].url) && !seen[0].h['x-mmm-ceo-session']);
  await page.close();
  /* ---- CEO ---- */
  stub.store.settings[SK] = JSON.stringify(state);
  const c = await openPage(browser, stub.origin); await login(c.page, stub.origin, 'admin'); await settle(c.page, stub.origin, 1200);
  const cp = await c.page.evaluate(() => ({ cash: D.availableCash, tasks: (D.tasks || []).length, debts: JSON.stringify(D.debts) }));
  check("CEO still receives the full state (finance values and all tasks)", cp.cash === 567890 && cp.tasks >= 5 && /loan-X/.test(cp.debts), JSON.stringify(cp));
  const cseen = []; c.page.on('request', (rq) => { if (/\/api\/ops\?action=cdp_list/.test(rq.url())) cseen.push(rq.headers()); });
  await c.page.evaluate(() => fetch('/api/ops?action=cdp_list&limit=1').catch(() => 0)); await sleep(400);
  check('CEO call carries X-MMM-CEO-Session and no VA/Family header', cseen.length >= 1 && !!cseen[0]['x-mmm-ceo-session'] && !cseen[0]['x-mmm-operator-session'] && !cseen[0]['x-mmm-family-session']);
  await c.page.close();
  /* ---- Family ---- */
  const f = await openPage(browser, stub.origin); await login(f.page, stub.origin, 'family'); await settle(f.page, stub.origin, 1200);
  const fp = await f.page.evaluate(() => ({ user: currentUser && currentUser.id, cash: D.availableCash, tasks: (D.tasks || []).length }));
  check('Family still receives the full state it saw before (Family functionality preserved)', fp.user === 'family' && fp.cash === 567890);
  await f.page.close();
} finally { await browser.close(); await stub.close(); }
const bad = R.filter((x) => !x).length; console.log(`\n${R.length} checks, ${bad} failed`); process.exit(bad ? 1 : 0);
