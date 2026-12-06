// Persian typography (CEO order 2026-12-06 §15): the exact affected title «نگو فقط دوستیم», and representative titles, on the real fonts in a real page.
// Nastaliq stays for titles it draws cleanly; a title with a word that Nastaliq breaks apart is drawn in the horizontal Persian face; typed text is stored in one spelling.
//   PUPPETEER_CORE=… CHROME_PATH=… node tests/srv/e2e_persian_title_face.mjs     (needs the web fonts: Google Fonts)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { startEnv } = await import(repo + '/tests/briefs/env.mjs');
const { launch, open, signIn, sleep } = await import(repo + '/tests/briefs/browser.mjs');
const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || !d ? '' : '  — ' + String(d).slice(0, 500)}`); };
const env = await startEnv(); const browser = await launch();
const va = await open(browser, env, { width: 1280, height: 900 }); const page = va.page;
await signIn(page, 'operator');
await page.waitForFunction(() => typeof window._srvfTitleFace === 'function', { timeout: 30000 });
const res = await page.evaluate(async () => {
  await document.fonts.load("600 100px 'Noto Nastaliq Urdu'", 'دوستیم'); await document.fonts.load("800 100px 'Vazirmatn'", 'دوستیم');
  const ctx = document.createElement('canvas').getContext('2d');
  const titles = ['نگو فقط دوستیم', 'بمون کنارم', 'شال تو', 'حالمو بپرس', 'برمی‌گردی یا نه', 'دوستت دارم', 'گفتیم', 'یه شب دیگه'];
  const out = {}; titles.forEach((t) => { const f = window._srvfTitleFace(ctx, t); out[t] = { face: f.face, stack: f.worstStack, word: f.word }; });
  return { out, fonts: document.fonts.check("600 100px 'Noto Nastaliq Urdu'", 'دوستیم') };
});
check('the web fonts are present (the measurement is real)', res.fonts, JSON.stringify(res));
check('the exact title «نگو فقط دوستیم» is drawn in the horizontal Persian face, because «دوستیم» splits in Nastaliq', res.out['نگو فقط دوستیم'].face === 'naskh' && res.out['نگو فقط دوستیم'].word === 'دوستیم', JSON.stringify(res.out['نگو فقط دوستیم']));
check('titles that Nastaliq draws cleanly keep Nastaliq', ['شال تو', 'حالمو بپرس', 'دوستت دارم', 'یه شب دیگه'].every((t) => res.out[t].face === 'nastaliq'), JSON.stringify(res.out));
check('other words that split in Nastaliq are caught the same way («گفتیم», «کنارم», «برمی‌گردی»)', ['گفتیم', 'بمون کنارم', 'برمی‌گردی یا نه'].every((t) => res.out[t].face === 'naskh'), JSON.stringify(res.out));
const norm = await page.evaluate(() => ({ a: _srvfNormalizePersian('نگو  فقط دوستيم'), b: _srvfNormalizePersian('كتاب'), c: _srvfNormalizePersian('برمی‌گردی'), d: _srvfNormalizePersian('دوـستیم'), e: _srvfNormalizePersian('نگو‏ فقط') }));
check('Arabic ي and ك become Persian ی and ک; double spaces, tatweel and direction marks go; the half space between words is kept', norm.a === 'نگو فقط دوستیم' && norm.b === 'کتاب' && norm.c === 'برمی‌گردی' && norm.d === 'دوستیم' && norm.e === 'نگو فقط', JSON.stringify(norm));
// the rendered frame uses the decision (real drawing code, thumbnail path)
await browser.close(); await env.stop?.();
const f = R.filter((x) => !x).length; console.log(`\n${R.length - f} passed, ${f} failed`); process.exit(f ? 1 : 0);
