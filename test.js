// Run with: node test.js   Every line must say ok.
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as C from './core.js';
let bad = 0; const read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const is = (what, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : `got ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); };
const names = C.readNames(read('data/names-2.4-to-3.0.csv')), a = C.readRun(read('data/april-2.4.csv'), '2.4', names), b = C.readRun(read('data/april-3.0.csv'), '3.0', names), p = C.pair(a, b);
const t = (o) => { const { n24, n30, kept, lost, gained } = C.compare(p, o).total; return { n24, n30, kept, lost, gained }; };

is('totals at 0.75, windows', t({}), { n24: 1221, n30: 5283, kept: 1158, lost: 63, gained: 4125 });
is('totals at 0.50, windows', t({ cut24: 0.5, cut30: 0.5 }), { n24: 2385, n30: 13073, kept: 2277, lost: 108, gained: 10796 });
is('totals at 0.75, minutes', t({ unit: 'minute' }), { n24: 460, n30: 1149, kept: 449, lost: 11, gained: 700 });
const r = C.compare(p), of = (g) => r.species.filter((s) => s.group === g).map((s) => names.in30.get(s.sp));
is('species to compare, by change', of('compare'), ['European Robin', 'Great Tit', 'Eurasian Blue Tit', 'Eurasian Treecreeper', 'Coal Tit', 'Goldcrest', 'Eurasian Wren', 'Great Spotted Woodpecker', 'European Green Woodpecker']);
is('too few in 2.4', of('few24').sort(), ['Common Blackbird', 'Common Chiffchaff', 'Eurasian Jay']);
is('too few in both', of('rare').length, 29);
is('change in total detections', r.total.change.toFixed(1), '4.3');
const robin = r.species.find((s) => s.sp === 'Erithacus rubecula'); is('Robin', [robin.n24, robin.n30, robin.kept, robin.lost, robin.gained], [155, 1925, 144, 11, 1781]);
const det = C.detail(p, 'Erithacus rubecula'), sum = (rows, k) => rows.reduce((t, x) => t + x[k], 0), keys = ['n24', 'n30', 'kept', 'lost', 'gained'];
is('Robin detail: windows by type match the species row', [det.count.kept, det.count.lost, det.count.gained], [144, 11, 1781]);
is('Robin detail: recordings add up to the species row', [det.recordings.length, ...keys.map((k) => sum(det.recordings, k))], [10, 155, 1925, 144, 11, 1781]);
const wrenMin = C.compare(p, { unit: 'minute' }).species.find((s) => s.sp === 'Nannus troglodytes');
is('Wren detail in minutes: recordings add up to the species row', keys.map((k) => sum(C.detail(p, 'Nannus troglodytes', { unit: 'minute' }).recordings, k)), keys.map((k) => wrenMin[k]));
const five = (seed) => C.sample(det.windows, 'gained', 5, seed), starts = (seed) => five(seed).map((w) => w.file + w.start);
is('quick list: five gained windows, the same for the same seed', [five(1).length, five(1).every((w) => w.s30 >= 0.75 && !(w.s24 >= 0.75)), String(starts(1)) === String(starts(1)), String(starts(1)) === String(starts(2))], [5, true, true, false]);
const mean = (ws) => ws.reduce((t, w) => t + w.start, 0) / ws.length, gainedAll = det.windows.filter((w) => w.type === 'gained'), many = Array.from({ length: 400 }, (_, i) => five(i + 1)).flat();
is('quick list: picks evenly across recordings, not mostly from their start or end', Math.abs(mean(many) / mean(gainedAll) - 1) < 0.05, true);
const top = C.topTwo(r); is('two commonest species: names, % of 2.4 detections, other species, % kept for those', [...top.species, Math.round(top.share * 100), top.rest, Math.round(top.restKept * 100)], ['Nannus troglodytes', 'Erithacus rubecula', 85, 7, 83]);
is('% kept across cutoffs 0.50, 0.75, 0.85, 0.90', C.sweep(p, {}).filter((s) => [0.5, 0.75, 0.85, 0.9].includes(s.cut)).map((s) => Math.round(s.keptShare * 100)), [97, 95, 73, 18]);
is('export row counts', [C.exportCsv(p, 'gained').rows, C.exportCsv(p, 'lost').rows], [4271, 84]);
is('export for one species', C.exportCsv(p, 'gained', { only: new Set(['Erithacus rubecula']) }).rows, 1781);
const listed = new Set(r.species.filter((s) => s.group !== 'rare').map((s) => s.sp));
is('export for the species listed on the page', [C.exportCsv(p, 'gained', { only: listed }).rows, C.exportCsv(p, 'lost', { only: listed }).rows], [4238, 64]);
is('species 3.0 never found, at 0.50', C.compare(p, { cut24: 0.5, cut30: 0.5 }).species.filter((s) => s.group === 'compare' && !s.n30).map((s) => names.in30.get(s.sp)).sort(), ["Lady Amherst's Pheasant"]);

const unzip = (f) => gunzipSync(fs.readFileSync(new URL(f, import.meta.url))).toString('utf8');
const w = C.pair(C.readRun(unzip('data/labelled-2.4.csv.gz'), '2.4', names), C.readRun(unzip('data/labelled-3.0.csv.gz'), '3.0', names)), lab = C.labels(w).total;
is('WABAD: lost, kept and gained, and how many match an expert label', [lab.lost, lab.kept, lab.gained].map((x) => [x.n, x.match]), [[168, 131], [1167, 1108], [4166, 3743]]);
const seen = new Set(C.compare(w).species.filter((x) => x.group === 'compare').map((x) => x.sp)), few = C.labels(w, { only: seen }).total;
is('WABAD, species in the overview only: the same lost, kept and gained as the overview', [few.lost, few.kept, few.gained].map((x) => x.n), ['lost', 'kept', 'gained'].map((k) => C.compare(w).total[k]));
is('WABAD, species in the overview only: how many match', [few.lost, few.kept, few.gained].map((x) => x.match), [112, 1036, 3027]);
is('files without labels give no label results', C.labels(p), null);

const H = 'Start (s),End (s),Scientific name,Common name,Confidence,File,overlap,min_conf\n', run = (rows, v) => C.readRun(H + rows, v, names), fails = (f) => { try { f(); return false; } catch { return true; } };
const q = C.pair(run('0,3,Corvus monedula,Eurasian Jackdaw,0.9,x.wav,0,0.1\n0,3,Acanthis cabaret,Lesser Redpoll,0.9,x.wav,0,0.1', '2.4'), run('0,3,Coloeus monedula,Western Jackdaw,0.9,C:\\rec\\x.wav,0,0.1', '3.0'));
is('a window one model did not report has no score, not zero', C.detail(C.pair(run('0,3,Parus major,Great Tit,0.9,x.wav,0,0.1', '2.4'), run('3,6,Parus major,Great Tit,0.3,x.wav,0,0.1', '3.0')), 'Parus major').windows.map((w) => [w.s24, w.s30, w.type]), [[0.9, null, 'lost'], [null, 0.3, 'below']]);
is('renamed species still match, unmatched classes are left out', C.compare(q, { min: 1 }).total.kept + '/' + C.compare(q, { min: 1 }).total.n24, '1/1');
is('sounds such as Engine are left out, but Dog stays', [names.from24.has('Engine'), names.from24.has('Siren'), names.from24.has('Power tools'), names.from24.has('Dog')], [false, false, false, true]);
is('unmatched classes are listed', [...q.a.unmatched.keys()], ['Acanthis cabaret']);
is('overlapping run is refused', fails(() => run('0,3,Parus major,Great Tit,0.9,x.wav,1.5,0.1', '3.0')), true);
is('5-second run is refused', fails(() => run('0,5,Parus major,Great Tit,0.9,x.wav,0,0.1', '3.0')), true);
const row = (site, f, conf = 0.9) => `0,3,Parus major,Great Tit,${conf},${site}/${f}.wav,0,0.1`;
const s3 = C.pair(run([row('Site 1', 'x'), row('Site 2', 'x')].join('\n'), '2.4'), run([row('Site 1', 'x'), row('Site 2', 'x'), row('Site 2', 'y')].join('\n'), '3.0'));
is('same file name at two sites is kept apart, and a recording 2.4 found nothing in still counts', C.compare(s3, { min: 1 }).total.kept + ' kept, ' + C.compare(s3, { min: 1 }).total.gained + ' gained', '2 kept, 1 gained');
is('recordings in only one run are listed', s3.onlyIn, { '2.4': [], '3.0': ['Site 2/y.wav'] });
const example = (v) => C.readRun(unzip(`data/example-${v}.csv.gz`), v, names), e = C.pair(example('2.4'), example('3.0'));
is('page example at 0.75: v2.4, v3.0, kept, lost, gained, species, recordings', [...['n24', 'n30', 'kept', 'lost', 'gained'].map((k) => C.compare(e).total[k]), C.compare(e).species.filter((s) => s.group === 'compare').length, e.files.size], [9415, 34046, 8959, 456, 25087, 19, 61]);

const cuts = [0.1, 0.5, 0.75, 0.83, 0.95], pick = (rows) => rows.map((x) => [x.kept, x.lost, x.gained]);
for (const unit of ['window', 'minute']) is(`Robin with v2.4 fixed at 0.75, v3.0 moving (${unit}): same as comparing at each cutoff`,
  pick(C.speciesSweep(e, 'Erithacus rubecula', { cut24: 0.75, unit }).filter((x) => cuts.includes(x.cut))), pick(cuts.map((cut30) => C.compare(e, { cut24: 0.75, cut30, unit }).species.find((x) => x.sp === 'Erithacus rubecula'))));
is('Robin lost and gained at v3.0 cutoffs of 0.50, 0.75 and 0.85', C.speciesSweep(e, 'Erithacus rubecula').filter((x) => [0.5, 0.75, 0.85].includes(x.cut)).map((x) => [x.lost, x.gained]), [[4, 22899], [74, 8241], [465, 1600]]);

console.log(bad ? `\n${bad} FAILED` : '\nAll checks passed'); process.exit(bad ? 1 : 0);
