// SRV Farsi video render guard (2026-12-01). Task 239 stored a 110-byte video (an empty recording) while the page said "Rendered".
// The renderer must now (1) produce a real video, (2) stop within seconds and say why when the recording stays empty, never hand an
// empty file on, (3) refuse a stored file that differs from the file sent, (4) leave every other business's render untouched.
// Real page, real MediaRecorder in headless Chrome; no network, no database, nothing uploaded.
// Run: PUPPETEER_CORE=<dir with node_modules/puppeteer-core> node tests/srv/e2e_farsi_render_guard.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { startStub } = await import(repo + '/tests/preservation/stub-server.mjs');
const { makeFixture } = await import(repo + '/tests/preservation/fixtures.mjs');
const { launch } = await import(repo + '/tests/preservation/driver.mjs');

const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || !d ? '' : '  — ' + String(d).slice(0, 500)}`); };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'farsi-render-')); const wav = (s) => { const f = path.join(tmp, `t${s}.wav`); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `sine=frequency=330:duration=${s}`, '-ar', '44100', '-ac', '2', f]); return fs.readFileSync(f).toString('base64'); };
const w7 = wav(7), w14 = wav(14);
// a plausible 1672x941 portrait-sized JPEG, made in the page itself
const stub = await startStub({ publicDir: path.join(repo, 'public'), fixture: makeFixture() });
const browser = await launch(); const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 900 });
setTimeout(async () => { console.log('FAIL  time limit'); try { await browser.close(); } catch (_) {} process.exit(3); }, 170000).unref();
await page.goto(stub.origin + '/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => typeof _srvRenderVideo === 'function' && window.SRVF && typeof _srvFarsiVerifyStored === 'function', { timeout: 30000 });

// scenario runner inside the page: `fake` replaces MediaRecorder / AudioContext for that one call
const run = (audioB64, channel, fake) => page.evaluate(async (audioB64, channel, fake) => {
  const bin = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
  const c = document.createElement('canvas'); c.width = 1672; c.height = 941; const x = c.getContext('2d'); x.fillStyle = '#d9a8a0'; x.fillRect(0, 0, 1672, 941); x.fillStyle = '#7a4a46'; x.beginPath(); x.ellipse(1180, 380, 190, 250, 0, 0, 7); x.fill();
  const url = URL.createObjectURL(await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9)));
  const MR = window.MediaRecorder, AC = window.AudioContext; window.__starts = [];
  if (fake === 'dead' || fake === 'header') {
    window.MediaRecorder = class extends EventTarget {
      constructor() { super(); this.ondataavailable = null; this.onstop = null; this.onerror = null; }
      static isTypeSupported() { return true; }
      start(ts) { window.__starts.push(ts); if (fake === 'header') setTimeout(() => this.ondataavailable && this.ondataavailable({ data: new Blob([new Uint8Array(110)]) }), 50); }
      stop() { setTimeout(() => this.onstop && this.onstop(), 10); }
    };
  } else if (fake === 'spy') {
    window.MediaRecorder = class extends MR { start(ts) { window.__starts.push(ts); return super.start(ts); } };
    window.MediaRecorder.isTypeSupported = MR.isTypeSupported.bind(MR);
  }
  if (fake === 'suspended') window.AudioContext = class extends AC { async resume() {} get state() { return 'suspended'; } };
  const t0 = performance.now(); let out;
  try {
    const r = await _srvRenderVideo({ photoUrls: [url], audioFile: new File([bin(audioB64)], 'm.wav', { type: 'audio/wav' }), type: 'long', skipChorusSync: true, title: 'حالمو بپرس', titleFinglish: 'Haalamo Bepors', channel, lyrics: '', statusCb() {}, avatarUrl: url, avatarFocusX: 0.72, avatarFocusY: 0.4, avatarFaceW: 0.2, seed: 7 });
    const buf = new Uint8Array(await r.blob.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length && fake === 'keep'; i += 8192) s += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
    out = { ok: true, bytes: r.blob.size, secs: Math.round((performance.now() - t0) / 100) / 10, thumb: !!r.thumbDataUrl, starts: window.__starts, b64: fake === 'keep' ? btoa(s) : '' };
  } catch (e) { out = { ok: false, error: String(e && e.message || e), secs: Math.round((performance.now() - t0) / 100) / 10 }; }
  window.MediaRecorder = MR; window.AudioContext = AC; return out;
}, audioB64, channel, fake);

// 1. a normal Silk Road Long render is a real video: video + audio streams, 1920x1080, full length, thumbnail captured
let r = await run(w7, 'SRV Farsi', 'keep');
check('normal render: a real video of plausible size with a thumbnail', r.ok && r.bytes > 100000 && r.thumb, r);
if (r.ok) {
  const f = path.join(tmp, 'out.webm'); fs.writeFileSync(f, Buffer.from(r.b64, 'base64'));
  const info = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', f]).toString()).streams;
  const v = info.find((s) => s.codec_type === 'video'), a = info.find((s) => s.codec_type === 'audio');
  const dur = Number(execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-vn', '-f', 'null', '-']).toString() || 0) || Number(execFileSync('sh', ['-c', `ffmpeg -i '${f}' -vn -f null - 2>&1 | grep -o 'time=[0-9:.]*' | tail -1 | sed 's/time=//' | awk -F: '{print $1*3600+$2*60+$3}'`]).toString().trim() || 0);
  check('normal render: 1920x1080 video stream and an audio stream, about 7 seconds long', v && a && v.width === 1920 && v.height === 1080 && dur > 5.5 && dur < 8.5, JSON.stringify({ v: v && [v.width, v.height], a: !!a, dur }));
}
// 2. the recording never produces anything: stops at about 10 s with a reason, nothing handed on
r = await run(w14, 'SRV Farsi', 'dead');
check('a recorder that delivers nothing stops the build in about 10 s with the reason and "Nothing was uploaded"', !r.ok && r.secs > 8 && r.secs < 13.5 && /No video is being recorded/.test(r.error) && /Nothing was uploaded/.test(r.error) && /recorded 0 bytes/.test(r.error), r);
// 3. a header-only recording (task 239's 110 bytes) is refused at the end
r = await run(w7, 'SRV Farsi', 'header');
check('a header-only video is refused with its size, never returned', !r.ok && /came out empty or incomplete \(110 bytes/.test(r.error) && /Nothing was uploaded/.test(r.error), r);
// 4. a dead audio engine is reported before anything is recorded
r = await run(w7, 'SRV Farsi', 'suspended');
check('an audio engine that does not start is reported at once', !r.ok && /did not start its audio engine/.test(r.error) && r.secs < 3, r);
// 5. recorder timeslice only for Silk Road; other businesses keep the old call and the old rules
r = await run(w7, 'SRV Farsi', 'spy');
check('Silk Road Voices records with a one-second slice', r.ok && r.starts[0] === 1000, r);
r = await run(w7, 'SRV English', 'spy');
check('SRV English (other business) is unchanged: plain recorder start', r.ok && r.starts[0] == null, JSON.stringify(r));
r = await run(w7, 'SRV English', 'header');
check('SRV English is not subject to the Silk Road size rule', r.ok && r.bytes === 110, r);
// 6. stored file must equal the sent file
const verify = (headLen, sent, reject) => page.evaluate(async (headLen, sent, reject) => {
  const f = window.fetch; window.fetch = async () => { if (reject) throw new Error('offline'); return new Response(null, { status: 200, headers: { 'content-length': String(headLen) } }); };
  try { await _srvFarsiVerifyStored('https://example.test/x.webm', sent); return 'ok'; } catch (e) { return String(e.message); } finally { window.fetch = f; }
}, headLen, sent, reject);
check('storage holds only 110 of 5,000,000 bytes: the build is not accepted', /110 bytes but 5000000 were sent/.test(await verify(110, 5000000, false)));
check('storage holds exactly the file sent: accepted', (await verify(5000000, 5000000, false)) === 'ok');
check('storage cannot be asked (offline): the build is not blocked', (await verify(0, 5000000, true)) === 'ok');
check('storage answers without a size (0): not treated as a mismatch', (await verify(0, 5000000, false)) === 'ok');
// 7. a tab that was open before this release must reload first
check('this release has its own build marker so older tabs refuse to render', /const SRV_FARSI_UI_BUILD='srvf-2026-12-01-a'/.test(fs.readFileSync(path.join(repo, 'public/index.html'), 'utf8')));

await browser.close(); stub.close && stub.close(); fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${R.filter(Boolean).length} passed, ${R.filter((x) => !x).length} failed`); process.exit(R.every(Boolean) ? 0 : 1);
