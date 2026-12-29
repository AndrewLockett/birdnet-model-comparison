// The page: reads the controls, asks core.js for the numbers, and draws them. No calculations here.
import * as core from './core.js?v=10';

// The example's files and description live here and nowhere else.
const EXAMPLE = {
  file24: 'data/example-2.4.csv.gz',
  file30: 'data/example-3.0.csv.gz',
  about: '60 hours of recordings over six spring days (14 to 19 April 2026) in an English broadleaved woodland, with scores of 0.10 or more.',
  cutoffNote: 'In our example, v3.0 starts dropping detections at high cutoffs, because its scores rarely go as high as v2.4\'s.',
  speciesNote: 'In the example, at the starting cutoffs of 0.75, Robin and Blue Tit see a large increase in detections, whilst others such as Great Spotted Woodpecker and Green Woodpecker see a smaller one.',
};

const $ = (id) => document.getElementById(id);
// Makes an element. Text is always added as text, never as HTML, because names come from the user's files.
function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...children);
  return e;
}
const count = (n) => n.toLocaleString('en');
const plural = (n, one, many = one + 's') => `${count(n)} ${n === 1 ? one : many}`;
const score = (x) => x.toFixed(2);
// Never round to "100%" when something was lost, or to "0%" when something was kept.
function percent(x) {
  if (x === null) return '–';
  const r = Math.round(x * 100);
  return r === 100 && x < 1 ? 'over 99%' : r === 0 && x > 0 ? 'under 1%' : `${r}%`;
}
const ratio = (x) => (x > 0 && x < 0.05 ? 'under 0.1' : x === 0 ? '0' : x < 9.95 ? x.toFixed(1) : count(Math.round(x)));
const times = (x) => (x === null ? '–' : `${ratio(x)}×`);

let names, examplePair, pair, isExample, sweepTimer, lastSweep = [];
let latest = 0;          // counts loads, so a slow one that has been overtaken is ignored
let selected = null;      // the species open in the detail section
let compared = false;    // true once the two files now in the boxes have been compared
const nameOf = (sp) => names.in30.get(sp);

// ---------- Loading ----------
async function getText(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Could not load ${url}.`);
  const body = url.endsWith('.gz') ? r.body.pipeThrough(new DecompressionStream('gzip')) : r.body;   // the example files are compressed
  return new Response(body).text();
}

async function useExample() {
  const job = ++latest;
  try {
    if (!examplePair) {
      const [n, a, b] = await Promise.all(['data/names-2.4-to-3.0.csv', EXAMPLE.file24, EXAMPLE.file30].map(getText));
      names = core.readNames(n);
      examplePair = core.pair(core.readRun(a, '2.4', names), core.readRun(b, '3.0', names));
    }
    if (job !== latest) return;
    $('file-24').value = $('file-30').value = $('load-status').textContent = $('swap-warning').textContent = '';
    compared = false;
    openLoad(false);
    show(examplePair, true);
  } catch (e) { $('status').textContent = e.message; }
}

// Warns if a file name has the other model's version in it and not its own.
function swapWarning() {
  const has = (name, version) => new RegExp(`(^|\\D)${version.replace('.', '\\.')}(\\D|$)`).test(name);
  return [['file-24', '2.4', '3.0'], ['file-30', '3.0', '2.4']].flatMap(([id, mine, other]) => {
    const name = $(id).files[0]?.name;
    return name && has(name, other) && !has(name, mine) ? [`${name} is in the v${mine} box, but its name says v${other}.`] : [];
  }).join(' ');
}

async function useFiles(changed) {
  const job = ++latest;
  if (compared) {                                       // a new pair: never compare a new file with one from the old pair
    $(changed === 'file-24' ? 'file-30' : 'file-24').value = '';
    compared = false;
    $('results').hidden = true;
    $('checks').replaceChildren();
    $('status').textContent = 'Results will appear here once you have chosen both files.';
  }
  $('swap-warning').textContent = swapWarning();
  const f24 = $('file-24').files[0], f30 = $('file-30').files[0], status = $('load-status');
  if (!f24 || !f30) { status.textContent = f24 || f30 ? 'Now choose the other file.' : ''; return; }
  status.textContent = 'Reading your files…';
  await new Promise((r) => setTimeout(r, 30));          // let the message appear before the slow part
  const read = async (file, version) => {
    const text = await file.text();
    try { return core.readRun(text, version, names); } catch (e) { throw new Error(`v${version} file (${file.name}): ${e.message}`); }
  };
  try {
    const p = core.pair(await read(f24, '2.4'), await read(f30, '3.0'));
    if (job !== latest) return;
    compared = true;
    status.textContent = `Comparing ${f24.name} (v2.4) with ${f30.name} (v3.0).`;
    show(p, false);
  } catch (e) {
    if (job !== latest) return;
    status.textContent = e.message + ($('results').hidden ? '' : ' The results below are still for the example.');
  }
}

function openLoad(open) {
  $('load').hidden = !open;
  $('open-load').setAttribute('aria-expanded', open);
}

function show(p, example) {
  pair = p; isExample = example;
  for (const [id, run] of [['cut-24', p.a], ['cut-30', p.b]]) $(id).min = Math.max(run.minConf, 0.01);   // cannot go below what the run recorded
  $('use-example').setAttribute('aria-pressed', example);  // the filled button is the data being shown
  $('open-load').setAttribute('aria-pressed', !example);
  $('source').replaceChildren(el('strong', {}, example ? 'Showing the example: ' : 'Showing your data: '),
    example ? `${EXAMPLE.about} ${plural(p.a.unmatched.size, 'class', 'classes')} from v2.4 and ${count(p.b.unmatched.size)} from v3.0 are left out, because the other model has no match or they are sounds such as engines.` : `${plural(p.files.size, 'recording')}.`);
  $('species-note').textContent = example ? EXAMPLE.speciesNote : '';
  $('status').textContent = '';
  $('results').hidden = false;
  const s = settings();                                 // start with the detail open for the species at the top of the chart
  selected = core.compare(pair, s).species.find((r) => r.group === 'compare' && r.n30 >= s.min)?.sp ?? null;
  $('ear-scope').value = 'all';
  if (example) $('checks').replaceChildren(); else showChecks();
  update();
}

function showChecks() {
  const { a, b, files, onlyIn } = pair, box = $('checks'), items = [];
  const list = (title, lines) => el('details', {}, el('summary', {}, title), el('ul', {}, ...lines.map((l) => el('li', {}, l))));
  const warn = (text) => el('p', { class: 'warn' }, text);

  items.push(el('h3', {}, 'Checks on your files'));
  items.push(el('p', {}, `${plural(files.size, 'recording')}. v2.4 has ${plural(a.dets.length, 'detection')} and v3.0 has ${count(b.dets.length)}, before any cutoff.`));
  if (a.filtered || b.filtered) items.push(warn('It looks as if a location or species filter was used. Each model has its own location model, so different species may have been hidden from each. Run both again with the filter off.'));
  for (const run of [a, b]) if (!run.minConf) items.push(warn(`The v${run.version} file does not say what minimum confidence was used. Do not set its cutoff below that minimum.`));
  if (a.minConf !== b.minConf) items.push(warn(`The two runs used different minimum confidences: ${a.minConf} for v2.4 and ${b.minConf} for v3.0.`));
  for (const [mine, other] of [['2.4', '3.0'], ['3.0', '2.4']]) if (onlyIn[mine].length) {
    items.push(warn(`${plural(onlyIn[mine].length, 'recording')} only in the v${mine} file. Analyzer writes nothing for a recording with no detections, so these count as "none found" by v${other}. Please check that both runs covered the same recordings.`));
    items.push(list('Show these recordings', onlyIn[mine]));
  }
  for (const run of [a, b]) if (run.unmatched.size) {
    items.push(list(`${plural(run.unmatched.size, 'class', 'classes')} in the v${run.version} file left out, because the other model has no match or they are sounds such as engines`,
      [...run.unmatched].sort((x, y) => y[1] - x[1]).map(([sp, n]) => `${sp}: ${plural(n, 'detection')}`)));
  }
  if (!onlyIn['2.4'].length && !onlyIn['3.0'].length) items.push(el('p', {}, 'Every recording is in both files.'));
  box.replaceChildren(...items);
}

// ---------- Results ----------
function settings() {
  const min = Math.round(+$('min').value);
  return { cut24: +$('cut-24').value, cut30: +$('cut-30').value, unit: document.querySelector('[name=unit]:checked').value, min: min >= 1 ? min : 1 };
}

function update() {
  const s = settings(), result = core.compare(pair, s), minutes = s.unit === 'minute';
  $('cut-24-out').textContent = score(s.cut24);
  $('cut-30-out').textContent = score(s.cut30);
  for (const e of document.querySelectorAll('.unit')) e.textContent = minutes ? 'minutes' : 'detections';
  $('low-note').textContent = Math.min(s.cut24, s.cut30) < 0.5 ? 'At low cutoffs, expect some species that do not occur in your area.' : '';
  showHeadline(result, s, minutes);
  showSpecies(result, minutes, s.min);
  listed = new Set(result.species.filter((r) => r.group !== 'rare').map((r) => r.sp));
  showDetail(s, minutes);
  // The cutoff charts are slow for large files, so wait until the controls have stopped moving.
  $('sweep').setAttribute('aria-busy', 'true');
  clearTimeout(sweepTimer);
  sweepTimer = setTimeout(() => showSweep(s), 400);
}

function showHeadline(result, s, minutes) {
  const t = result.total, n = result.species.filter((r) => r.group === 'compare').length;
  const cutoffs = s.cut24 === s.cut30 ? `At a ${score(s.cut24)} cutoff` : `With the v3.0 cutoff at ${score(s.cut30)} and the v2.4 cutoff at ${score(s.cut24)}`;
  $('totals').hidden = !n;
  if (!n) {
    $('headline').textContent = `${cutoffs}, v2.4 did not detect any species often enough to compare.`;
    $('top-two').textContent = 'Lower the cutoff for v2.4, or the minimum.';
    return;
  }
  $('headline').textContent = minutes
    ? `${cutoffs}, v3.0 kept ${percent(t.keptShare)} of the minutes in which v2.4 detected a species, and had ${times(t.change)} as many minutes in total.`
    : `${cutoffs}, v3.0 kept ${percent(t.keptShare)} of v2.4's detections and made ${times(t.change)} as many detections in total.`;
  const top = core.topTwo(result);
  $('top-two').textContent = top && top.share > 0.5 ? `${top.species.map(nameOf).join(' and ')} make up ${percent(top.share)} of v2.4's ${minutes ? 'minutes' : 'detections'} here. For the other ${top.rest === 1 ? 'species' : `${top.rest} species together`}, v3.0 kept ${percent(top.restKept)}.` : '';
  $('totals').replaceChildren(...[['kept', 'Kept'], ['gained', 'Gained'], ['lost', 'Lost']].map(([k, label]) =>
    el('div', {}, el('dt', {}, el('span', { class: `key ${k}` }), label), el('dd', {}, count(t[k])))),
    el('div', {}, el('dt', {}, 'Species compared'), el('dd', {}, count(n))));
}

function table(className, caption, heads, rows) {
  // The roles keep this a table for screen readers when the phone layout changes how it is displayed.
  return el('table', { class: className, role: 'table' }, ...(caption ? [el('caption', {}, caption)] : []),
    el('thead', { role: 'rowgroup' }, el('tr', { role: 'row' }, ...heads.map((h) => el('th', { scope: 'col', role: 'columnheader' }, h)))),
    el('tbody', { role: 'rowgroup' }, ...rows));
}

function pick(sp) {
  const b = el('button', { type: 'button', class: 'pick', 'aria-controls': 'detail', 'aria-expanded': sp === selected }, nameOf(sp));
  b.dataset.sp = sp;
  return b;
}

// Lost, kept and gained as one bar
function stack(r) {
  const bar = el('div', { class: 'bar', 'aria-hidden': 'true' });
  for (const k of ['lost', 'kept', 'gained']) if (r[k]) { const part = el('span', { class: k }); part.style.flex = `${r[k]} 0 0`; bar.append(part); }
  return bar;
}

// One model's count as a thin bar, scaled to the largest count in the chart
function countBar(label, n, most) {
  const bar = el('span', { class: 'thin', 'aria-hidden': 'true' }), track = el('span', { class: 'track', 'aria-hidden': 'true' }, bar);
  bar.style.width = `${n / most * 100}%`;
  return el('div', { class: 'count' }, el('span', { class: 'model' }, `${label} `), track, el('span', {}, count(n)));
}

function showSpecies(result, minutes, min) {
  const byName = (x, y) => nameOf(x.sp).localeCompare(nameOf(y.sp)), sort = $('sort').value;
  const enough = result.species.filter((r) => r.group === 'compare'), main = enough.filter((r) => r.n30 >= min), few30 = enough.filter((r) => r.n30 < min), few = result.species.filter((r) => r.group === 'few24');
  if (['gained', 'n24', 'n30'].includes(sort)) main.sort((x, y) => y[sort] - x[sort]);
  if (sort === 'name') main.sort(byName);                // core.js already sorts by change

  const most = Math.max(1, ...main.flatMap((r) => [r.n24, r.n30]));

  $('species').replaceChildren(main.length ? table('main', '', ['Species', 'Lost, kept and gained', 'Count by model', 'Lost', 'Kept', 'Gained', '% kept', 'Change'], main.map((r) => {
    const name = el('th', { scope: 'row', role: 'rowheader' }, pick(r.sp));
    const cell = (label, text) => el('td', { role: 'cell', 'data-label': label }, text);
    return el('tr', { role: 'row' }, name, el('td', { role: 'cell', class: 'bar-cell' }, stack(r)), el('td', { role: 'cell', class: 'count-cell' }, countBar('v2.4', r.n24, most), countBar('v3.0', r.n30, most)), cell('Lost', count(r.lost)), cell('Kept', count(r.kept)),
      cell('Gained', count(r.gained)), cell('% kept', percent(r.keptShare)), cell('Change', times(r.change)));
  })) : '');

  few.sort((x, y) => y.n30 - x.n30);
  few30.sort((x, y) => y.n24 - x.n24);
  const unit = minutes ? 'minutes' : 'detections';
  const counts = (title, rows, note) => (rows.length ? [table('', title, ['Species', `v2.4 ${unit}`, `v3.0 ${unit}`],
    rows.map((r) => el('tr', { role: 'row' }, el('th', { scope: 'row', role: 'rowheader' }, pick(r.sp)), el('td', { role: 'cell' }, count(r.n24)), el('td', { role: 'cell' }, count(r.n30))))), el('p', { class: 'small' }, note)] : []);
  $('few').replaceChildren(...counts('Few or none in v2.4', few, 'These are not included in the overview above, because % kept needs enough v2.4 detections.'),
    ...counts('Few or none in v3.0', few30, 'These are still included in the overview above, because v2.4 detected them often enough.'));
  const rare = result.species.filter((r) => r.group === 'rare').length;
  $('rare').textContent = rare ? `${plural(rare, 'more species was', 'more species were')} below the minimum in both models.` : '';
}

// ---------- Cutoff charts ----------
function showSweep(s) {
  lastSweep = core.sweep(pair, s).map((p) => ({ ...p, s }));
  $('cutoff-note').textContent = [isExample ? EXAMPLE.cutoffNote : '', s.cut24 === s.cut30 ? '' : 'Your two cutoffs are different, so the overall result above is not a point on these lines.'].join(' ').trim();
  $('sweep-table').replaceChildren(table('', '', ['Cutoff on both', 'v2.4 total', 'Kept', 'Lost', 'Gained', '% kept', 'Change'],
    lastSweep.map((p) => el('tr', { role: 'row' }, el('th', { scope: 'row', role: 'rowheader' }, score(p.cut)),
      ...[count(p.n24), count(p.kept), count(p.lost), count(p.gained), percent(p.keptShare), times(p.change)].map((v) => el('td', { role: 'cell' }, v))))));
  drawCharts();
  $('sweep').setAttribute('aria-busy', 'false');
}

function drawCharts() {
  if (!lastSweep.length) { $('chart-kept').replaceChildren(); $('chart-change').replaceChildren(); return; }
  drawLine($('chart-kept'), '% kept', 'keptShare', 1, percent);
  const top = Math.max(...lastSweep.map((p) => p.change ?? 0)), step = [0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 250, 1000].find((x) => x * 4 >= top) ?? top / 4;
  drawLine($('chart-change'), 'Change in total detections', 'change', step * 4, times, (y) => `${+y.toFixed(2)}×`);
}

function svg(tag, attrs, text) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  return e;
}

function drawLine(host, label, key, yMax, format, tick = format) {
  const W = host.clientWidth, H = 260, L = 48, R = 16, T = 36, B = 44, pts = lastSweep, x0 = pts[0].cut, x1 = pts.at(-1).cut, { cut24, cut30 } = pts[0].s;
  if (!W) return;
  const X = (c) => L + (x1 > x0 ? (c - x0) / (x1 - x0) : 0.5) * (W - L - R), Y = (v) => H - B - v / yMax * (H - T - B);
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, height: H, tabindex: 0, role: 'img', 'aria-label': `Line chart: ${label} at each cutoff from ${score(x0)} to ${score(x1)}. Use the left and right arrow keys to read values. All values are in the table below.` });
  for (let i = 0; i <= 4; i++) {
    const v = yMax * i / 4;
    root.append(svg('line', { class: i ? 'grid' : 'axis', x1: L, x2: W - R, y1: Y(v), y2: Y(v) }), svg('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end' }, tick(v)));
  }
  for (const p of pts) if (Math.round(p.cut * 100) % (W < 420 ? 20 : 10) === 0) root.append(svg('text', { x: X(p.cut), y: H - B + 18, 'text-anchor': 'middle' }, score(p.cut)));
  root.append(svg('text', { x: (L + W - R) / 2, y: H - 6, 'text-anchor': 'middle' }, 'Cutoff on both models'));

  // Current cutoffs: one line if they are the same, otherwise one each with labels on separate rows
  const marks = cut24 === cut30 ? [[cut24, `your cutoffs ${score(cut24)}`]] : [[cut24, `v2.4: ${score(cut24)}`], [cut30, `v3.0: ${score(cut30)}`]];
  marks.forEach(([c, text], i) => {
    if (c < x0 || c > x1) return;
    const left = X(c) > W / 2;
    root.append(svg('line', { class: 'mark', x1: X(c), x2: X(c), y1: T - 18 + i * 14, y2: H - B }), svg('text', { x: X(c) + (left ? -5 : 5), y: T - 20 + i * 14, 'text-anchor': left ? 'end' : 'start' }, text));
  });

  let d = '', pen = 'M';                                 // a gap in the line where v2.4 has no detections
  for (const p of pts) { if (p[key] === null) { pen = 'M'; continue; } d += `${pen}${X(p.cut)} ${Y(p[key])}`; pen = 'L'; }
  root.append(svg('path', { class: 'line', d }));

  // Reading a value with the mouse, a finger or the arrow keys
  const cross = svg('line', { class: 'cross', y1: T, y2: H - B }), dot = svg('circle', { class: 'dot', r: 5 }), tip = el('div', { class: 'tip', 'aria-live': 'polite' });
  let at = pts.findIndex((p) => p.cut >= cut24 - 1e-9); if (at < 0) at = 0;
  const point = (i) => {
    at = Math.max(0, Math.min(pts.length - 1, i)); const p = pts[at], x = X(p.cut);
    cross.setAttribute('x1', x); cross.setAttribute('x2', x); root.append(cross);
    if (p[key] !== null) { dot.setAttribute('cx', x); dot.setAttribute('cy', Y(p[key])); root.append(dot); } else dot.remove();
    tip.textContent = `${format(p[key])} at ${score(p.cut)}`; tip.hidden = false;
    tip.style.left = `${Math.min(Math.max(0, x - tip.offsetWidth / 2), W - tip.offsetWidth)}px`;
  };
  const clear = () => { cross.remove(); dot.remove(); tip.hidden = true; };
  root.addEventListener('pointermove', (e) => { const x = e.clientX - root.getBoundingClientRect().left; point(pts.reduce((best, p, i) => (Math.abs(X(p.cut) - x) < Math.abs(X(pts[best].cut) - x) ? i : best), 0)); });
  root.addEventListener('pointerleave', clear);
  root.addEventListener('focus', () => point(at));
  root.addEventListener('blur', clear);
  root.addEventListener('keydown', (e) => { const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (by) { e.preventDefault(); point(at + by); } });
  tip.hidden = true;
  host.replaceChildren(root, tip);
}

// ---------- Species detail ----------
let listed = new Set();                                 // species in the main chart and the "too few" list
let shown;                                              // what the detail section is showing, kept for redrawing

function showDetail(s, minutes) {
  $('detail').hidden = !selected;
  if (!selected) { shown = null; showEar(); return; }
  shown = { ...core.detail(pair, selected, s), s };
  const c = shown.count, folder = commonFolder(shown.recordings.map((r) => r.file));
  $('detail-title').textContent = nameOf(selected);
  $('detail-counts').textContent = `At least one model reported this species in ${plural(shown.windows.length, 'window')} of 3 seconds, at any score. With your cutoffs, those are:`;
  for (const k of ['lost', 'kept', 'gained', 'below']) $(`n-${k}`).textContent = count(c[k]);
  $('rec-title').textContent = `${minutes ? 'Minutes with a detection' : 'Detections'} by recording`;
  const longest = Math.max(1, ...shown.recordings.map((r) => r.lost + r.kept + r.gained));
  $('recordings').replaceChildren(table('', '', ['Recording', 'Result', 'v2.4', 'v3.0'], shown.recordings.map((r) => {
    const bar = stack(r); bar.style.width = `${(r.lost + r.kept + r.gained) / longest * 100}%`;
    return el('tr', { role: 'row' }, el('th', { scope: 'row', role: 'rowheader' }, r.file.slice(folder)), el('td', { role: 'cell', class: 'bar-cell' }, bar), el('td', { role: 'cell' }, count(r.n24)), el('td', { role: 'cell' }, count(r.n30)));
  })));
  drawScatter();
  showEar();
}

// Length of the folder path that every recording shares, so it can be left off the names
function commonFolder(files) {
  let start = files[0].slice(0, files[0].length - files[0].split(/[\\/]/).pop().length);
  while (start && !files.every((f) => f.startsWith(start))) start = start.slice(0, -1).replace(/[^\\/]*$/, '');
  return start.length;
}

function drawScatter() {
  const host = $('scatter'), size = Math.min(host.clientWidth, 460);
  if (!shown || !size) return;
  const L = 74, B = 74, T = 12, R = 12, STRIP = 26, GAP = 4, { windows, s } = shown, minX = pair.a.minConf, minY = pair.b.minConf;
  const X = (v) => L + (v - minX) / (1 - minX) * (size - L - R), Y = (v) => size - B - (v - minY) / (1 - minY) * (size - T - B);
  const root = svg('svg', { viewBox: `0 0 ${size} ${size}`, role: 'img', 'aria-label': `Scatter plot of v2.4 score against v3.0 score for ${nameOf(selected)}. The counts are in the text above.` });
  root.style.width = `${size}px`;
  root.append(svg('rect', { class: 'strip', x: L - GAP - STRIP, y: T, width: STRIP, height: size - T - B }), svg('rect', { class: 'strip', x: L, y: size - B + GAP, width: size - L - R, height: STRIP }));
  for (const v of [0.2, 0.4, 0.6, 0.8, 1]) {
    if (v >= minX) root.append(svg('line', { class: 'grid', x1: X(v), x2: X(v), y1: T, y2: size - B }), svg('text', { x: X(v), y: size - B + GAP + STRIP + 15, 'text-anchor': 'middle' }, v.toFixed(1)));
    if (v >= minY) root.append(svg('line', { class: 'grid', x1: L, x2: size - R, y1: Y(v), y2: Y(v) }), svg('text', { x: L - GAP - STRIP - 5, y: Y(v) + 4, 'text-anchor': 'end' }, v.toFixed(1)));
  }
  const cx = X(s.cut24), cy = Y(s.cut30), midY = (T + size - B) / 2;
  root.append(svg('line', { class: 'axis', x1: L, x2: size - R, y1: size - B, y2: size - B }), svg('line', { class: 'axis', x1: L, x2: L, y1: T, y2: size - B }),
    svg('text', { x: (L + size - R) / 2, y: size - 8, 'text-anchor': 'middle' }, 'v2.4 score'),
    svg('text', { x: 12, y: midY, 'text-anchor': 'middle', transform: `rotate(-90 12 ${midY})` }, 'v3.0 score'));

  // The dots go on a canvas, because a common species can have many thousands
  const canvas = el('canvas'), scale = devicePixelRatio || 1, ink = canvas.getContext('2d'), style = getComputedStyle(document.documentElement);
  canvas.width = canvas.height = size * scale; canvas.style.width = canvas.style.height = `${size}px`; ink.scale(scale, scale);
  const spread = (w) => ((w.start * 7 + w.file.length) % 19) / 18 * (STRIP - 8) + 4;     // spaces the dots across a strip; the position in it means nothing
  const dots = windows.map((w) => ({ w, x: w.s24 === null ? L - GAP - spread(w) : X(w.s24), y: w.s30 === null ? size - B + GAP + spread(w) : Y(w.s30) }));
  for (const type of ['below', 'kept', 'gained', 'lost']) {
    ink.fillStyle = style.getPropertyValue(type === 'below' ? '--axis' : `--${type}`);
    ink.globalAlpha = Math.max(type === 'below' ? 0.25 : 0.12, Math.min(0.6, 0.6 * Math.sqrt(500 / shown.count[type])));   // fainter when there are many, so dense areas stand out
    for (const d of dots) if (d.w.type === type) { ink.beginPath(); ink.arc(d.x, d.y, 2.5, 0, 7); ink.fill(); }
  }
  // The cutoff lines go on top of the dots, and run through the strips
  const over = svg('svg', { viewBox: `0 0 ${size} ${size}`, 'aria-hidden': 'true', class: 'over' });
  over.style.width = `${size}px`;
  over.append(svg('line', { class: 'mark', x1: cx, x2: cx, y1: T, y2: size - B + GAP + STRIP }), svg('line', { class: 'mark', x1: L - GAP - STRIP, x2: size - R, y1: cy, y2: cy }));

  const ring = svg('circle', { class: 'ring', r: 6 }), tip = el('div', { class: 'tip' }); tip.hidden = true;
  const said = (v, min) => (v === null ? (min ? `below ${score(min)}` : 'not reported') : score(v));
  root.addEventListener('pointermove', (e) => {
    const box = root.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top; let best = null, far = 20 ** 2;
    for (const d of dots) { const q = (d.x - x) ** 2 + (d.y - y) ** 2; if (q < far) { far = q; best = d; } }
    tip.hidden = !best; if (!best) { ring.remove(); return; }
    ring.setAttribute('cx', best.x); ring.setAttribute('cy', best.y); over.append(ring);
    const { w } = best, name = w.file.split(/[\\/]/).pop();
    tip.textContent = `v2.4 ${said(w.s24, minX)}, v3.0 ${said(w.s30, minY)}\n${name}, ${Math.floor(w.start / 60)} min ${w.start % 60} s`;
    tip.style.left = `${Math.min(Math.max(0, best.x - tip.offsetWidth / 2), Math.max(0, host.clientWidth - tip.offsetWidth))}px`;
    tip.style.top = `${best.y > 70 ? best.y - tip.offsetHeight - 12 : best.y + 12}px`;
  });
  root.addEventListener('pointerleave', () => { ring.remove(); tip.hidden = true; });
  host.replaceChildren(root, canvas, over, tip);
}

$('by-species').addEventListener('click', (e) => {
  const sp = e.target.closest('.pick')?.dataset.sp;
  if (!sp) return;
  selected = sp;
  for (const b of document.querySelectorAll('.pick')) b.setAttribute('aria-expanded', b.dataset.sp === sp);
  showDetail(settings(), settings().unit === 'minute');
  $('detail-title').focus({ preventScroll: true });
  $('detail').scrollIntoView();
});
$('close-detail').addEventListener('click', () => {
  const back = [...document.querySelectorAll('.pick')].find((b) => b.dataset.sp === selected);
  selected = null;
  showDetail();
  back?.setAttribute('aria-expanded', false);
  (back ?? $('species-title')).focus();
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', drawScatter);

// ---------- Check by ear ----------
let seed = 1;

function showEar() {
  const name = selected && nameOf(selected);
  $('ear-example').hidden = !isExample;
  $('get-gained').disabled = $('get-lost').disabled = $('ear-scope').disabled = isExample;
  $('ear-status').textContent = '';

  // Starts with all species, and keeps the person's choice of one
  const one = $('ear-scope').value === 'one' && selected;
  $('ear-scope').replaceChildren(el('option', { value: 'all' }, 'all species listed above'), ...(selected ? [el('option', { value: 'one' }, name)] : []));
  if (one) $('ear-scope').value = 'one';

  $('quick').hidden = !selected;
  $('quick-hint').textContent = selected ? '' : 'Select a species name above to list a few of its gained and lost detections here, with the time of each one.';
  if (selected) for (const type of ['gained', 'lost']) showQuick(type, name);
}

function showQuick(type, name) {
  const rows = core.sample(shown.windows, type, 5, seed), clock = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} (${t} s)`;
  const said = (v, run) => (v === null ? (run.minConf ? `below ${score(run.minConf)}` : 'not reported') : score(v)), folder = commonFolder([...pair.files]);
  $(`quick-${type}`).replaceChildren(rows.length
    ? table('', `${name}: ${rows.length} of ${count(shown.count[type])} ${type}`, ['Recording', 'Start time', 'v2.4', 'v3.0'], rows.map((w) => el('tr', { role: 'row' }, el('th', { scope: 'row', role: 'rowheader' }, w.file.slice(folder)),
      ...[clock(w.start), said(w.s24, pair.a), said(w.s30, pair.b)].map((v) => el('td', { role: 'cell' }, v)))))
    : el('p', {}, `No ${type} detections at these cutoffs.`));
}

function download(type) {
  const s = settings(), one = $('ear-scope').value === 'one', out = core.exportCsv(pair, type, { ...s, only: one ? new Set([selected]) : listed });
  if (!out.rows) { $('ear-status').textContent = `There are no ${type} detections to download at these cutoffs.`; return; }
  const link = el('a', { href: URL.createObjectURL(new Blob([out.text], { type: 'text/csv' })), download: core.COMBINED });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  $('ear-status').textContent = `Downloaded ${plural(out.rows, `${type} detection`)} for ${one ? nameOf(selected) : 'all species listed'}. Always 3-second windows.`;
}

$('quick-more').addEventListener('click', () => { seed++; for (const type of ['gained', 'lost']) showQuick(type, nameOf(selected)); });
for (const type of ['gained', 'lost']) $(`get-${type}`).addEventListener('click', () => download(type));

// ---------- Controls ----------
$('use-example').addEventListener('click', useExample);
$('open-load').addEventListener('click', () => openLoad($('load').hidden));
for (const id of ['file-24', 'file-30']) $(id).addEventListener('change', () => useFiles(id));
$('controls').addEventListener('input', update);
$('controls').addEventListener('submit', (e) => e.preventDefault());
$('sort').addEventListener('change', update);
// If the page is pinch-zoomed, "stay at the top" would mean the top of the unzoomed page, which can be out of sight.
for (const type of ['scroll', 'resize']) visualViewport.addEventListener(type, () => { $('controls').style.top = `${visualViewport.offsetTop}px`; });
addEventListener('resize', () => { drawCharts(); drawScatter(); });
useExample();
