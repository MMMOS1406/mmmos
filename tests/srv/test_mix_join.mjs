// Mix joins (CEO order 2026-12-06 §8): the overlap between two songs lasts only as long as the outgoing song's own measured fade; a song that stops gets a short join; timeline, chapters and the
// audio builder agree on every join; SRV Studio's Mix audio is bit-for-bit what it was.   node tests/srv/test_mix_join.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath, pathToFileURL } from 'node:url';
import * as F from '../../lib/srvFarsiMix.mjs'; import * as FP from '../../public/srv-farsi-mix/lib/srvFarsiMix.mjs'; import * as A from '../../lib/srvStudioV2MixAudio.mjs'; import * as AP from '../../public/srv-studio-v2/lib/srvStudioV2MixAudio.mjs';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 400))); } };
const fs0 = 8000;
const tone = (sec, fadeSec = 0, amp = 0.5) => { const n = Math.round(sec * fs0), a = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / fs0; let g = amp; if (fadeSec) { const left = sec - t; if (left < fadeSec) g *= left / fadeSec; } a[i] = g * Math.sin(2 * Math.PI * 220 * t) * (0.8 + 0.2 * Math.sin(2 * Math.PI * 0.7 * t)); } return [a, a]; };
const fade = (sec, f) => F.srvfTailFadeSec(tone(sec, f), fs0, sec);
ok('a song that stops with no fade measures 0 and gets the minimum join (1.5 s)', fade(60, 0) === 0 && F.srvfJoinFromFade(0) === 1.5);
const f5 = fade(60, 5), f2 = fade(60, 2.2), f9 = fade(60, 9);
ok('a 5 s fade is measured as about 3-5 s (the part already 6 dB down), a 2 s fade as about 1-2 s', f5 >= 2.5 && f5 <= 5.1 && f2 >= 0.9 && f2 <= 2.3, { f5, f2 });
ok('a long fade (9 s) is capped: the join never exceeds the Mix crossfade (6 s)', F.srvfJoinFromFade(f9) === 6 && F.srvfJoinFromFade(20) === 6, { f9 });
ok('join mapping: 0 → 1.5; 2.4 → 2; 4.9 → 6 (fade reaches 80% of the crossfade); short fade never below 1.5', F.srvfJoinFromFade(0) === 1.5 && F.srvfJoinFromFade(2.4) === 2 && F.srvfJoinFromFade(4.9) === 6 && F.srvfJoinFromFade(0.5) === 1.5);
// timeline
const mk = (n, joins) => Array.from({ length: n }, (_, i) => ({ pkgId: 'p' + i, title: 'T' + i, finglish: 'Song ' + i, youtubeVideoId: 'v' + String(i).padStart(10, '0'), artist: 'female', durationSec: 100 + i * 7, joinSec: joins ? joins[i - 1] : undefined }));
const tlOld = F.srvfMixTimeline(mk(4)), tlNew = F.srvfMixTimeline(mk(4, [1.5, 6, 3]));
ok('without measured joins the timeline is exactly the old one (6 s)', tlOld.items.every((x, i) => i === 0 ? x.joinSec === 0 : x.joinSec === 6) && tlOld.totalSec === 100 + 107 + 114 + 121 - 18, tlOld.items.map((x) => x.joinSec));
{ let at = 0; const joins = [0, 1.5, 6, 3], durs = [100, 107, 114, 121]; const starts = []; durs.forEach((d, i) => { const st = i === 0 ? 0 : at - joins[i]; starts.push(+st.toFixed(3)); at = st + d; }); ok('start times equal the running end minus each join', tlNew.items.map((x) => x.startSec).join() === starts.join() && tlNew.totalSec === +at.toFixed(3), { got: tlNew.items.map((x) => x.startSec), starts }); ok('chapters are the whole second of each switch moment and the first is 0:00', tlNew.items.every((x, i) => x.chapterSec === (i === 0 ? 0 : Math.floor(x.switchAtSec))) && tlNew.items[0].timestamp === '0:00'); }
ok('the two copies of the Silk Road library behave the same', JSON.stringify(FP.srvfMixTimeline(mk(4, [1.5, 6, 3]))) === JSON.stringify(tlNew) && FP.srvfJoinFromFade(3.3) === F.srvfJoinFromFade(3.3));
// audio builder agrees with the timeline: total length, the overlap is exactly the join, each outgoing song fades only across its join
const SRC = [tone(100.5, 0), tone(107.5, 0), tone(114.5, 0), tone(121.5, 0)]; const edges = SRC.map((c) => ({ inSec: 0, outSec: c[0].length / fs0 - 0.5 })); const gains = [1, 1, 1, 1];
// real edges equal the planned used length (100,107,114,121)
const used = [100, 107, 114, 121]; const edges2 = used.map((u) => ({ inSec: 0, outSec: u }));
const render = (tl) => { const segs = A.srv2MixSegments(tl); const outArr = new Float32Array(Math.round(tl.totalSec * fs0)); segs.forEach((seg, k) => { const src = []; for (const i of seg.needs) src[i] = SRC[i]; const pcm = A.srv2MixSegmentPcm(k, tl, src, edges2, gains, fs0); outArr.set(pcm[0], Math.round(seg.fromSec * fs0)); }); return outArr; };
const pcmNew = render(tlNew);
ok('the audio builder produces exactly the timeline length for measured joins', pcmNew.length === Math.round(tlNew.totalSec * fs0));
const rmsAt = (a, s, e) => { let x = 0; for (let i = Math.round(s * fs0); i < Math.round(e * fs0); i++) x += a[i] * a[i]; return Math.sqrt(x / Math.max(1, Math.round((e - s) * fs0))); };
const j1 = tlNew.items[1]; const before = rmsAt(pcmNew, j1.startSec - 2, j1.startSec), within = rmsAt(pcmNew, j1.startSec, j1.startSec + 1.5), after = rmsAt(pcmNew, j1.startSec + 1.5, j1.startSec + 3.5);
ok('a 1.5 s join: full level before it, the next song at full level right after it (no long overlap, no dip)', before > 0.25 && after > 0.25 && within > 0.2, { before, within, after });
const early = rmsAt(pcmNew, j1.startSec - 10, j1.startSec - 3); ok('the outgoing song is NOT faded before its join begins (no early fade)', early > 0.25, early);
// the old default must still produce exactly the old audio (SRV Studio unchanged): compare with the version in git
const old = path.join(repo, 'lib', '_old_audio_' + process.pid + '.mjs');
fs.writeFileSync(old, execFileSync('git', ['show', 'origin/main:lib/srvStudioV2MixAudio.mjs'], { cwd: repo, encoding: 'utf8' }));
const AO = await import(pathToFileURL(old).href); fs.unlinkSync(old);
const renderWith = (mod, tl) => { const segs = mod.srv2MixSegments(tl); return segs.map((seg, k) => { const src = []; for (const i of seg.needs) src[i] = SRC[i]; return mod.srv2MixSegmentPcm(k, tl, src, edges2, gains, fs0); }); };
const a = renderWith(AO, tlOld), b = renderWith(A, tlOld); let same = a.length === b.length; for (let k = 0; same && k < a.length; k++) for (let c = 0; c < 2; c++) if (a[k][c].length !== b[k][c].length || a[k][c].some((v, i) => v !== b[k][c][i])) same = false;
ok('with no measured joins (SRV Studio, and any Silk Road Mix measured before) the audio is sample-for-sample the old output', same);
const sPub = renderWith(AP, tlOld); let same2 = true; for (let k = 0; same2 && k < b.length; k++) for (let c = 0; c < 2; c++) if (b[k][c].some((v, i) => v !== sPub[k][c][i])) same2 = false;
ok('the browser copy of the audio library equals the server copy', same2 && fs.readFileSync(repo + '/lib/srvStudioV2MixAudio.mjs', 'utf8') === fs.readFileSync(repo + '/public/srv-studio-v2/lib/srvStudioV2MixAudio.mjs', 'utf8'));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
