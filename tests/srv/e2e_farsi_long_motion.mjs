// Silk Road Long motion (2026-12-04). Task 224's video looked like a still picture: no zoom, and white snow on a white ground
// could not be seen. The Long must now (1) push in slowly and smoothly about the face, (2) keep the title still, (3) show snow
// on a pale ground, (4) keep the thumbnail unzoomed, (5) leave the Short card unchanged.
// Real page, real MediaRecorder in headless Chrome; no network, no database, nothing uploaded.
// Run: PUPPETEER_CORE=<dir with node_modules/puppeteer-core> node tests/srv/e2e_farsi_long_motion.mjs
// Optional: ARTWORK=<image file> SAVE=<dir> renders that artwork too and keeps the video and frames for viewing.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { startStub } = await import(repo + '/tests/preservation/stub-server.mjs');
const { makeFixture } = await import(repo + '/tests/preservation/fixtures.mjs');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const puppeteer = (await import(path.join(process.env.PUPPETEER_CORE || repo, 'node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js'))).default;
// the GPU is on, as on the producing computer; without it headless Chrome draws about 10 frames a second for old and new code alike
const launch = () => puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'], protocolTimeout: 300000 });

const R = []; const check = (n, ok, d = '') => { R.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok || !d ? '' : '  — ' + String(d).slice(0, 600)}`); };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'farsi-motion-'));
const SECS = 20;
const wavFile = path.join(tmp, 't.wav'); execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `sine=frequency=330:duration=${SECS}`, '-ar', '44100', '-ac', '2', wavFile]);
const wav = fs.readFileSync(wavFile).toString('base64');
const stub = await startStub({ publicDir: path.join(repo, 'public'), fixture: makeFixture() });
const browser = await launch(); const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 900 });
setTimeout(async () => { console.log('FAIL  time limit'); try { await browser.close(); } catch (_) {} process.exit(3); }, 170000).unref();
await page.goto(stub.origin + '/', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => typeof _srvRenderVideo === 'function' && typeof _srvFarsiLongZoom === 'function', { timeout: 30000 });

// pure rules first
const z = await page.evaluate(() => ({ z0: _srvFarsiLongZoom(0), z9: _srvFarsiLongZoom(9), z18: _srvFarsiLongZoom(18), z36: _srvFarsiLongZoom(36), rate: Math.max(...Array.from({ length: 720 }, (_, i) => Math.abs(_srvFarsiLongZoom(i / 10 + 1) - _srvFarsiLongZoom(i / 10)))), min: Math.min(...Array.from({ length: 4000 }, (_, i) => _srvFarsiLongZoom(i / 10))), pale: [_srvFarsiPaleMix(90), _srvFarsiPaleMix(140), _srvFarsiPaleMix(170), _srvFarsiPaleMix(250)] }));
check('zoom starts at the approved framing, reaches 1.07 at 18 s and returns by 36 s', z.z0 === 1 && Math.abs(z.z18 - 1.07) < 1e-6 && Math.abs(z.z36 - 1) < 1e-6 && Math.abs(z.z9 - 1.035) < 1e-6, JSON.stringify(z));
check('zoom is slow (never more than about 0.62 % in a second) and never below the cover framing', z.rate < 0.0062 && z.min >= 1, JSON.stringify(z));
check('the grey flake appears only on pale ground, fading in', z.pale[0] === 0 && z.pale[1] === 0 && z.pale[2] > 0.4 && z.pale[2] < 0.6 && z.pale[3] === 1, JSON.stringify(z.pale));

// synthetic pale artwork: flat near-white ground, a dark square "face" at the aim point with sharp edges to measure
const render = (opts) => page.evaluate(async (wavB64, o) => {
  const bin = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
  let url;
  if (o.image) url = URL.createObjectURL(new Blob([bin(o.image)], { type: 'image/jpeg' }));
  else {
    const c = document.createElement('canvas'); c.width = 1672; c.height = 941; const x = c.getContext('2d'); x.fillStyle = o.ground; x.fillRect(0, 0, 1672, 941);
    x.fillStyle = '#5a342c'; x.fillRect(Math.round(1672 * 0.28) - 220, Math.round(941 * 0.40) - 220, 440, 440);
    url = URL.createObjectURL(await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.95)));
  }
  const r = await _srvRenderVideo({ photoUrls: [url], audioFile: new File([bin(wavB64)], 'm.wav', { type: 'audio/wav' }), type: o.type || 'long', skipChorusSync: true, title: o.title || 'برمی‌گردی یا نه', titleFinglish: o.latin || 'Barmigardi Ya Na', channel: 'SRV Farsi', lyrics: '', statusCb() {}, avatarUrl: url, avatarFocusX: o.fx || 0.28, avatarFocusY: o.fy || 0.40, avatarFaceW: o.fw || 0.2, seed: 7 });
  const buf = new Uint8Array(await r.blob.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
  return { b64: btoa(s), thumb: r.thumbDataUrl };
}, wav, opts);

const W = 480, H = 270;
const decode = (file) => { const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `fps=30,scale=${W}:${H}`, '-pix_fmt', 'gray', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 30 }); const n = Math.floor(raw.length / (W * H)); return Array.from({ length: n }, (_, i) => raw.subarray(i * W * H, (i + 1) * W * H)); };
const frameCount = (file) => Number(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', file]).toString().trim());
// width of the dark square along its middle row, with sub-pixel edges
const squareWidth = (g) => { const y = Math.round(H * 0.40); let cov = 0; for (let x = 0; x < W * 0.55; x++) cov += Math.max(0, Math.min(1, (200 - g[y * W + x]) / 130)); return cov; };
const median = (a) => { const b = a.slice().sort((p, q) => p - q); return b[b.length >> 1]; };

const pale = await render({ ground: '#f6f2ec' });
const f = path.join(tmp, 'pale.webm'); fs.writeFileSync(f, Buffer.from(pale.b64, 'base64'));
const F = decode(f);
const at = (t) => F[Math.min(F.length - 1, Math.round(t * 30))];
const widths = [2, 4, 6, 8, 10, 12, 14, 16, 17.5].map((t) => median([-2, -1, 0, 1, 2].map((d) => squareWidth(F[Math.min(F.length - 1, Math.round(t * 30) + d)]))));
check('the picture visibly pushes in: about 6-7 % larger by 18 s', widths[widths.length - 1] / widths[0] > 1.055 && widths[widths.length - 1] / widths[0] < 1.08, JSON.stringify(widths));
check('the push-in is smooth: it only grows through the first half cycle', widths.every((w, i) => !i || w >= widths[i - 1] - 0.15), JSON.stringify(widths));
const nf = frameCount(f);
check('frame rate holds (at least 25 frames per second recorded)', nf / SECS >= 25, `${nf} frames in ${SECS}s`);
// title side: dark lettering pixels keep the same bounding box while the picture moves
const box = (g) => { let x0 = W, x1 = 0, y0 = H, y1 = 0; for (let y = Math.round(H * 0.2); y < H * 0.8; y++) for (let x = Math.round(W * 0.52); x < W; x++) if (g[y * W + x] < 70) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x0, x1, y0, y1]; };
const b1 = box(at(5)), b2 = box(at(17));
check('the title does not move or grow', b1[1] > b1[0] && b1.every((v, i) => Math.abs(v - b2[i]) <= 1), JSON.stringify([b1, b2]));
// snow on the pale ground: pixels clearly darker than the ground away from the square and the title
const ground = at(10)[Math.round(H * 0.08) * W + Math.round(W * 0.5)];
const flakes = (g) => { let n = 0; for (let y = 0; y < H * 0.16; y++) for (let x = 0; x < W; x++) if (g[y * W + x] < ground - 14) n++; for (let y = Math.round(H * 0.84); y < H; y++) for (let x = Math.round(W * 0.15); x < W * 0.85; x++) if (g[y * W + x] < ground - 14) n++; return n; };
const counts = [3, 7, 11, 15, 19].map((t) => flakes(at(t)));
check('snow can be seen on a pale ground in every sampled frame', counts.every((n) => n >= 25), JSON.stringify({ ground, counts }));
check('snow stays restrained: flakes cover under 3 % of the open ground', counts.every((n) => n < 0.03 * W * H * 0.27), JSON.stringify(counts));
const change = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 8) n++; return 100 * n / a.length; };
const half = [4, 8, 12, 16].map((t) => change(at(t), at(t + 0.5)));
check('half-second change is clearly above the old still picture (task 224 measured 0.02-0.04 % of pixels)', half.every((p) => p > 0.2), JSON.stringify(half));
// the thumbnail is the unzoomed cover
const thumbW = await page.evaluate(async (u) => { const i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = 480; c.height = 270; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 480, 270); const d = x.getImageData(0, Math.round(270 * 0.40), Math.round(480 * 0.55), 1).data; let cov = 0; for (let k = 0; k < d.length; k += 4) cov += Math.max(0, Math.min(1, (200 - (0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2])) / 130)); return cov; }, pale.thumb);
check('the thumbnail keeps the unzoomed framing', Math.abs(widths[0] / thumbW - 1.0021) < 0.012, JSON.stringify({ thumbW, at2s: widths[0] }));

const mbps = (fs.statSync(f).size * 8) / SECS / 1e6;
check('the Long stays within its size allowance (about 4 Mb/s, near 105 MB for 3:30)', mbps < 5, mbps.toFixed(2) + ' Mb/s');
const src = fs.readFileSync(path.join(repo, 'public/index.html'), 'utf8');
check('this release has its own build marker and renderer version', /const SRV_FARSI_UI_BUILD='srvf-2026-12-04-a'/.test(src) && /const SRV_FARSI_RENDERER_VERSION='srvf-render-2026-12-04-silkroad3'/.test(src));
check('the Short card keeps its own flake count and size (no Long shading)', /\*\(isShort\?1:SRV_FARSI_LONG_SNOW\.countMul\)/.test(src) && /\(isShort\?1:LS\.sizeMul\)/.test(src) && /const map=isShort\?null:_farsiGroundMap\(\);/.test(src));

// the sound starting late must not cut the end of the song: play() resolves at once, the sound begins 1.5 s later
await page.evaluate(() => { const o = HTMLMediaElement.prototype.play; window.__play = o; HTMLMediaElement.prototype.play = function () { setTimeout(() => o.call(this), 1500); return Promise.resolve(); }; });
const lateR = await render({ ground: '#b9c4d6' });
await page.evaluate(() => { HTMLMediaElement.prototype.play = window.__play; });
const lf = path.join(tmp, 'late.webm'); fs.writeFileSync(lf, Buffer.from(lateR.b64, 'base64'));
const pcmSecs = (file) => execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], { maxBuffer: 1 << 28 }).length / 16000;
const lv = Number(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', lf]).toString().trim().split('\n').pop().replace(/,/g, ''));
check('sound that starts 1.5 s late is still recorded whole, and the picture runs to its end', pcmSecs(lf) >= SECS - 0.4 && lv >= SECS + 1, JSON.stringify({ audioSecs: pcmSecs(lf), pictureEndsAt: lv, song: SECS }));

if (process.env.ARTWORK && process.env.SAVE) {
  fs.mkdirSync(process.env.SAVE, { recursive: true });
  const real = await render({ image: fs.readFileSync(process.env.ARTWORK).toString('base64'), fx: 0.22, fy: 0.36, fw: 0.17 });
  const out = path.join(process.env.SAVE, 'motion-sample.webm'); fs.writeFileSync(out, Buffer.from(real.b64, 'base64'));
  fs.writeFileSync(path.join(process.env.SAVE, 'motion-sample-thumb.jpg'), Buffer.from(real.thumb.split(',')[1], 'base64'));
  for (const t of [1, 9, 17]) execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(t), '-i', out, '-frames:v', '1', path.join(process.env.SAVE, `motion-sample-${t}s.png`)]);
  const G = decode(out); const ch = [4, 8, 12, 16].map((t) => change(G[t * 30], G[Math.min(G.length - 1, t * 30 + 15)]));
  console.log('INFO  real artwork half-second changed pixels %:', JSON.stringify(ch.map((v) => +v.toFixed(2))), 'saved to', process.env.SAVE);
}

await browser.close(); stub.close && stub.close(); fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${R.filter(Boolean).length} passed, ${R.filter((x) => !x).length} failed`); process.exit(R.every(Boolean) ? 0 : 1);
