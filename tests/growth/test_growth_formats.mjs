// Video format authority: production records decide Long / Short / Mix; a Mix is never counted as a Long; each business reads only its own records.   node tests/growth/test_growth_formats.mjs
import { mixIdsOf, buildFormatMap, formatCoverage } from '../../lib/growthFormats.mjs';
import { classifyVideos } from '../../lib/diagnosis.mjs';
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) { pass++; console.log('PASS ' + n); } else { fail++; console.log('FAIL ' + n + (x === undefined ? '' : '  ' + JSON.stringify(x).slice(0, 300))); } };
const id = (n) => 'v' + String(n).padStart(10, '0');
const studio = { mixes: { mixes: { m1: { upload: { youtubeVideoId: id(1) } }, m2: { status: 'draft' } } }, ledger: { entries: [{ youtubeVideoId: id(2), status: 'failed' }, { youtubeVideoId: id(1), status: 'uploaded' }] }, removed: { removed: { k: { removal: { youtubeVideoId: id(3) } } } } };
const farsi = { ledger: { entries: [{ kind: 'catalog' }, { youtubeVideoId: id(7), status: 'uploaded' }, { youtubeVideoId: id(8), status: 'failed' }, { youtubeVideoId: 'bad' }] } };
const sm = mixIdsOf('srv_studio', studio), fm = mixIdsOf('silk_road_voices', farsi);
ok('Studio Mix ids come from its Mix records, its ledger (including a failed or removed upload: it was still a Mix) and the removal archive', sm.has(id(1)) && sm.has(id(2)) && sm.has(id(3)) && sm.size === 3, [...sm]);
ok('Silk Road Mix ids come from its own ledger, live uploads only; catalog lines and malformed ids are ignored', fm.has(id(7)) && !fm.has(id(8)) && fm.size === 1, [...fm]);
ok('each business reads only its own record types: the Studio Mix records and archive never feed Silk Road, and the Silk Road ledger never feeds Studio', mixIdsOf('silk_road_voices', { mixes: studio.mixes, removed: studio.removed }).size === 0 && mixIdsOf('srv_studio', { farsiLedger: farsi.ledger }).size === 0);
const content = { videos: { [id(1)]: { f: { format: 'long' } }, [id(4)]: { f: { format: 'long' } }, [id(5)]: { f: { format: 'short' } }, [id(6)]: { f: { format: 'weird' } } } };
const map = buildFormatMap({ contentDoc: content, mixIds: sm });
ok('the Mix record wins over a package that says Long; Long and Short come from the linked package; an unknown value is ignored', map.get(id(1)) === 'mix' && map.get(id(4)) === 'long' && map.get(id(5)) === 'short' && !map.has(id(6)));
ok('coverage counts what is authoritative and what is unclassified', JSON.stringify(formatCoverage([id(1), id(4), id(5), id(9)], map)) === JSON.stringify({ total: 4, long: 1, short: 1, mix: 1, unclassified: 1 }));
// the diagnosis: a Mix is its own type and is excluded from every Long comparison
const rows = [{ id: id(1), views: 300, avd: 600, pct: 40 }, { id: id(4), views: 200, avd: 90, pct: 50 }, { id: id(5), views: 100, avd: 20, pct: 80 }];
const cls = classifyVideos(rows, { rows: [{ type: 'long', views: 500 }, { type: 'short', views: 100 }] }, map);
const t = Object.fromEntries(cls.rows.map((r) => [r.id, r.type + ':' + r.source]));
ok('classifyVideos: the Mix is type "mix" from production, the Long is "long", the Short is "short"', t[id(1)] === 'mix:production' && t[id(4)] === 'long:production' && t[id(5)] === 'short:production', t);
ok('the Mix is not in the Long set (so no Long retention or per-upload figure includes it)', cls.rows.filter((r) => r.type === 'long').length === 1);
ok('without production records the runtime estimate is used and labelled estimated', classifyVideos(rows, null, null).rows.every((r) => r.source === 'estimated'));
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
