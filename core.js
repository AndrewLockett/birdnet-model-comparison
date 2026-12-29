// All calculations for the 2.4 v 3.0 comparison. No page code here, so test.js can check it on its own.
export const COMBINED = 'BirdNET_CombinedTable.csv';   // the file name Analyzer's Segments tab looks for
const WINDOW = 3;

export function cells(line) {
  if (!line.includes('"')) return line.split(',');
  const out = []; let cell = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { if (quoted && line[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted; }
    else if (ch === ',' && !quoted) { out.push(cell); cell = ''; } else cell += ch;
  }
  out.push(cell); return out;
}
const lines = (text) => text.replace(/^\ufeff/, '').split(/\r?\n/).filter(Boolean);

// Official name table: maps each 2.4 class to its 3.0 class. Classes with no match are left out of the
// comparison, and so are sounds such as Engine and Siren, which the table shows by having the same scientific and common name.
export function readNames(text) {
  const from24 = new Map(), in30 = new Map();
  for (const l of lines(text).slice(1)) { const [sci24, , sci30, com30] = cells(l); if (sci30 && sci30 !== com30) { from24.set(sci24, sci30); in30.set(sci30, com30); } }
  return { from24, in30 };
}

// One Analyzer combined CSV. version is '2.4' or '3.0'.
export function readRun(text, version, names) {
  const all = lines(text), header = all[0], h = cells(header).map((x) => x.trim().toLowerCase());
  const at = Object.fromEntries(['start (s)', 'end (s)', 'scientific name', 'confidence', 'file', 'overlap', 'min_conf', 'species_list', 'week', 'expert_label'].map((n) => [n, h.indexOf(n)]));
  const missing = ['start (s)', 'end (s)', 'scientific name', 'confidence', 'file'].filter((n) => at[n] < 0);
  if (missing.length) throw new Error(`This is not an Analyzer combined CSV. Missing: ${missing.join(', ')}.`);
  const dets = [], files = new Set(), unmatched = new Map(); let minConf = 0, partial = 0, filtered = false;
  for (const line of all.slice(1)) {
    const v = cells(line), start = +v[at['start (s)']], length = +v[at['end (s)']] - start;
    if (at.overlap >= 0 && +v[at.overlap] > 0) throw new Error('This run used overlapping windows. Rerun it with overlap 0.');
    if (length > WINDOW + 0.01 || start % WINDOW > 0.01) throw new Error('This run does not use 3-second windows.');
    if (at.min_conf >= 0) minConf = Math.max(minConf, +v[at.min_conf] || 0);
    if ((at.species_list >= 0 && v[at.species_list]) || (at.week >= 0 && +v[at.week] > 0)) filtered = true;
    const file = v[at.file]; files.add(file);
    if (length < WINDOW - 0.01) { partial++; continue; }                 // short window at the end of a recording
    const sci = v[at['scientific name']], sp = version === '2.4' ? names.from24.get(sci) : names.in30.has(sci) ? sci : undefined;
    if (!sp) { unmatched.set(sci, (unmatched.get(sci) || 0) + 1); continue; }
    dets.push({ file, start, sp, conf: +v[at.confidence], line, label: v[at.expert_label] === '1' });
  }
  return { version, header, dets, files, minConf, partial, filtered, unmatched, labelled: at.expert_label >= 0 };
}

const base = (p) => p.split(/[\\/]/).pop();
// Full paths if the two runs share them, otherwise file names.
// Analyzer writes nothing for a recording with no detections, so a recording found in only one run counts as "none found" in the
// other. onlyIn lists them, so the page can ask the user to check that both runs covered the same recordings.
export function pair(a, b) {
  const id = [...a.files].some((f) => b.files.has(f)) ? (f) => f : base;
  const A = new Set([...a.files].map(id)), B = new Set([...b.files].map(id));
  if (![...A].some((f) => B.has(f))) throw new Error('The two runs have no recordings in common.');
  for (const run of [a, b]) if (new Set([...run.files].map(id)).size !== run.files.size) throw new Error('Some recordings have the same file name. Analyse both runs from the same folder.');
  return { a, b, id, files: new Set([...A, ...B]), onlyIn: { '2.4': [...A].filter((f) => !B.has(f)), '3.0': [...B].filter((f) => !A.has(f)) } };
}

// species -> Map(place -> detection), where a place is one 3-second window or one minute of one recording
function places(p, run, cut, unit, only) {
  const out = new Map(), size = unit === 'minute' ? 60 : WINDOW;
  for (const d of run.dets) {
    if (d.conf < cut || (only && !only.has(d.sp))) continue;
    let m = out.get(d.sp); if (!m) out.set(d.sp, m = new Map()); m.set(p.id(d.file) + '|' + Math.floor(d.start / size), d);
  }
  return out;
}
const share = (x, y) => (y ? x / y : null);

// Totals cover the 'compare' species only, so one-off detections of unlikely species do not affect the headline.
// only: a Set of species to use instead, whatever their counts.
export function compare(p, { cut24 = 0.75, cut30 = 0.75, unit = 'window', min = 10, only = null } = {}) {
  const A = places(p, p.a, cut24, unit, only), B = places(p, p.b, cut30, unit, only), none = new Map(), species = [];
  for (const sp of new Set([...A.keys(), ...B.keys()])) {
    const a = A.get(sp) || none, b = B.get(sp) || none; let kept = 0; for (const k of a.keys()) if (b.has(k)) kept++;
    const r = { sp, n24: a.size, n30: b.size, kept, lost: a.size - kept, gained: b.size - kept };
    r.keptShare = share(kept, r.n24); r.change = share(r.n30, r.n24);
    r.group = r.n24 >= min ? 'compare' : r.n30 >= min ? 'few24' : 'rare'; species.push(r);
  }
  species.sort((x, y) => (y.change ?? 0) - (x.change ?? 0) || y.gained - x.gained);
  const total = { n24: 0, n30: 0, kept: 0, lost: 0, gained: 0 }; for (const r of species) if (only || r.group === 'compare') for (const k in total) total[k] += r[k];
  return { species, total: { ...total, keptShare: share(total.kept, total.n24), change: share(total.n30, total.n24) } };
}

// One species in detail.
// windows: every 3-second window either model reported at any score, with both scores. null means that model did not report it,
//   so its score was below the run's minimum confidence. It does not mean zero. type is kept, lost, gained or below (both cutoffs).
// recordings: counts at the cutoffs for every recording, in name order.
export function detail(p, sp, { cut24 = 0.75, cut30 = 0.75, unit = 'window' } = {}) {
  const at = new Map(), only = new Set([sp]);
  for (const [run, key] of [[p.a, 's24'], [p.b, 's30']]) for (const d of run.dets) {
    if (d.sp !== sp) continue;
    const file = p.id(d.file), k = file + '|' + Math.floor(d.start / WINDOW);
    let w = at.get(k); if (!w) at.set(k, w = { file, start: d.start, s24: null, s30: null }); w[key] = Math.max(w[key] ?? 0, d.conf);
  }
  const windows = [...at.values()], count = { kept: 0, lost: 0, gained: 0, below: 0 };
  for (const w of windows) {
    const x = w.s24 !== null && w.s24 >= cut24, y = w.s30 !== null && w.s30 >= cut30;
    w.type = x && y ? 'kept' : x ? 'lost' : y ? 'gained' : 'below'; count[w.type]++;
  }
  const none = new Map(), A = places(p, p.a, cut24, unit, only).get(sp) || none, B = places(p, p.b, cut30, unit, only).get(sp) || none;
  const rec = new Map([...p.files].sort().map((file) => [file, { file, n24: 0, n30: 0, kept: 0, lost: 0, gained: 0 }]));
  for (const [k, d] of A) { const r = rec.get(p.id(d.file)); r.n24++; r[B.has(k) ? 'kept' : 'lost']++; }
  for (const [k, d] of B) { const r = rec.get(p.id(d.file)); r.n30++; if (!A.has(k)) r.gained++; }
  return { windows, count, recordings: [...rec.values()] };
}

// One species: the v2.4 cutoff stays fixed and the v3.0 cutoff moves in steps of 0.01.
export function speciesSweep(p, sp, { cut24 = 0.75, unit = 'window' } = {}) {
  const only = new Set([sp]), size = unit === 'minute' ? 60 : WINDOW, A = places(p, p.a, cut24, unit, only).get(sp) || new Map(), best = new Map();
  for (const d of p.b.dets) if (d.sp === sp) { const k = p.id(d.file) + '|' + Math.floor(d.start / size); best.set(k, Math.max(best.get(k) ?? 0, d.conf)); }
  const at = Array.from({ length: 101 }, () => ({ kept: 0, gained: 0 }));      // places whose best v3.0 score is in each step
  for (const [k, conf] of best) at[Math.floor(conf * 100 + 1e-9)][A.has(k) ? 'kept' : 'gained']++;
  const out = [], first = Math.max(1, Math.ceil(p.b.minConf * 100 - 1e-9)); let kept = 0, gained = 0;
  for (let i = 100; i >= first; i--) { kept += at[i].kept; gained += at[i].gained; out.unshift({ cut: i / 100, n24: A.size, kept, lost: A.size - kept, gained, keptShare: share(kept, A.size), change: share(kept + gained, A.size) }); }
  return out;
}

// A few windows of one type at random, from detail().windows, for a quick look. The same seed gives the same order every time, so the
// list does not jump about while a cutoff moves.
export function sample(windows, type, n, seed = 1) {
  const order = (w) => { let h = seed * 2654435761 >>> 0; for (const ch of `${w.file}|${w.start}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; return (h ^ h >>> 13) >>> 0; };
  return windows.filter((w) => w.type === type).map((w) => [order(w), w]).sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1]);
}

// How much of the headline comes from the two species 2.4 detected most, and the % kept for the rest. null if fewer than three species.
export function topTwo(result) {
  const s = result.species.filter((r) => r.group === 'compare').sort((x, y) => y.n24 - x.n24); if (s.length < 3) return null;
  const sum = (rows, k) => rows.reduce((t, r) => t + r[k], 0), rest = s.slice(2);
  return { species: s.slice(0, 2).map((r) => r.sp), share: share(sum(s.slice(0, 2), 'n24'), result.total.n24), rest: rest.length, restKept: share(sum(rest, 'kept'), sum(rest, 'n24')) };
}

// The same cutoff on both models, for the "does the cutoff matter?" charts. The species stay the same along the line
// (those compared at the current settings), so only the cutoff changes.
export function sweep(p, opts, from = Math.max(p.a.minConf, p.b.minConf, 0.1)) {
  const only = new Set(compare(p, opts).species.filter((r) => r.group === 'compare').map((r) => r.sp)), out = [];
  for (let i = Math.ceil(from * 20 - 1e-9); i <= 19; i++) out.push({ cut: i / 20, ...compare(p, { ...opts, only, cut24: i / 20, cut30: i / 20 }).total });
  return out;
}

// For files with an expert_label column (see make_labelled.py): how many lost, kept and gained windows match an expert's label for
// the same species. Lists every species, whatever its count, and always 3-second windows. null if the files have no labels.
// only: a Set of species to count in the total, instead of all of them.
export function labels(p, { cut24 = 0.75, cut30 = 0.75, only = null } = {}) {
  if (!p.a.labelled || !p.b.labelled) return null;
  const A = places(p, p.a, cut24, 'window'), B = places(p, p.b, cut30, 'window'), none = new Map(), species = [];
  const empty = () => ({ lost: { n: 0, match: 0 }, kept: { n: 0, match: 0 }, gained: { n: 0, match: 0 } }), total = empty();
  for (const sp of new Set([...A.keys(), ...B.keys()])) {
    const a = A.get(sp) || none, b = B.get(sp) || none, r = { sp, ...empty() };
    const add = (type, d) => { for (const x of !only || only.has(sp) ? [r[type], total[type]] : [r[type]]) { x.n++; if (d.label) x.match++; } };
    for (const [k, d] of a) add(b.has(k) ? 'kept' : 'lost', d);
    for (const [k, d] of b) if (!a.has(k)) add('gained', d);
    species.push(r);
  }
  return { total, species };
}

// CSV for Analyzer's Segments tab: the user's own rows, unchanged. Always 3-second windows. which is 'gained' or 'lost'.
// only: a Set of species to include (the selected one, or those listed on the page).
export function exportCsv(p, which, { cut24 = 0.75, cut30 = 0.75, only = null } = {}) {
  const A = places(p, p.a, cut24, 'window', only), B = places(p, p.b, cut30, 'window', only);
  const [mine, other, run] = which === 'gained' ? [B, A, p.b] : [A, B, p.a], rows = [];
  for (const [sp, m] of mine) for (const [k, d] of m) if (!other.get(sp)?.has(k)) rows.push(d.line);
  return { rows: rows.length, text: [run.header, ...rows].join('\r\n') + '\r\n' };
}
