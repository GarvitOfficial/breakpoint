/**
 * Breakpoint — application shell.
 *
 * One state object, one simulation, five views. Controls recompute the run and
 * every panel redraws from the same result, so the numbers on screen can never
 * disagree with each other.
 */

import { DRUGS, HOST, SIM, MECHANISMS, GENOTYPES, SOURCES, genotypeCost, genotypeMic } from './model/params.js';
import { simulate, runValidation, micDistribution, VALIDATION } from './model/engine.js';
import {
  drawPopulation, drawPk, drawComposition, drawHistogram, drawMechanisms, fmtNum
} from './ui/chart.js';
import { createDish } from './ui/dish.js';
import { createWave } from './ui/wave.js';
import { simulatePlate, plateRun, plateSummary } from './model/spatial.js';
import { createDish3D } from './ui/dish3d.js';
import { createDish2D } from './ui/dish2d.js';
import { createDish3DStair } from './ui/dish3dStair.js';
import { createCell3D } from './ui/cell3d.js';
import { createColony3D } from './ui/colony3d.js';
import { createDive } from './dive.js';

const CLASS_COLORS = ['#2f7e72', '#d9a441', '#c25a25', '#a8321f'];
const CLASS_LABELS = ['Wild type', 'One mechanism', 'Two mechanisms', 'Three mechanisms'];
const CLASS_OF = (mask) => ((mask & 1) ? 1 : 0) + ((mask & 2) ? 1 : 0) + ((mask & 4) ? 1 : 0);

const PRESETS = [
  {
    /* the film's course: the cold pack with the four late doses taken, twelve of fifteen.
       One click lands on the resistance branch, which the flat default never reaches. */
    id: 'gaps',
    label: 'The gaps you left',
    note: 'Five days, three a day, and the last four doses skipped: twelve of fifteen taken. The troughs do the selecting.',
    cfg: { drugKey: 'amoxicillin', doseMg: 500, intervalH: 8, durationD: 5, adherence: 1, comboKey: 'none', inoculum: 1e7, plasmidSeed: 0, seed: 4242,
      pattern: [1,1,1,1,1,1,1,0,1,0,1,1,1,1,0] }
  },
  {
    id: 'standard',
    label: 'Standard course',
    note: 'Amoxicillin 500 mg three times a day for five days, every dose taken.',
    cfg: { drugKey: 'amoxicillin', doseMg: 500, intervalH: 8, durationD: 5, adherence: 1, comboKey: 'none', inoculum: 1e7, plasmidSeed: 0, seed: 4242 }
  },
  {
    id: 'missed',
    label: 'Missed doses',
    note: 'The same prescription, half the doses forgotten.',
    cfg: { drugKey: 'ciprofloxacin', doseMg: 500, intervalH: 12, durationD: 7, adherence: 0.5, comboKey: 'none', inoculum: 1e7, plasmidSeed: 0, seed: 1 }
  },
  {
    id: 'halfdose',
    label: 'Every other day',
    note: '250 mg every other day: enough to hold the wild type down, not enough to clear it.',
    cfg: { drugKey: 'ciprofloxacin', doseMg: 250, intervalH: 48, durationD: 7, adherence: 1, comboKey: 'none', inoculum: 1e7, plasmidSeed: 0, seed: 4242 }
  },
  {
    id: 'early',
    label: 'Stopped early',
    note: 'A full dose, but the course ends after two days.',
    cfg: { drugKey: 'ciprofloxacin', doseMg: 500, intervalH: 12, durationD: 2, adherence: 1, comboKey: 'none', inoculum: 1e7, plasmidSeed: 0, seed: 4242 }
  },
  {
    id: 'combo',
    label: 'Two drugs',
    note: '50 mg once daily, which fails alone, paired with gentamicin.',
    cfg: { drugKey: 'ciprofloxacin', doseMg: 50, intervalH: 24, durationD: 7, adherence: 1, comboKey: 'gentamicin', inoculum: 1e7, plasmidSeed: 0, seed: 4242 }
  },
  {
    id: 'plasmid',
    label: 'Beta-lactam',
    note: 'Amoxicillin against an E. coli that already carries a resistance plasmid: one cell in a million on day zero.',
    cfg: { drugKey: 'amoxicillin', doseMg: 500, intervalH: 8, durationD: 7, adherence: 1, comboKey: 'none', inoculum: 1e7, plasmidSeed: 1e-6, seed: 4242 }
  }
];

const state = {
  drugKey: 'amoxicillin',
  doseMg: 500,
  intervalH: 8,
  durationD: 5,
  adherence: 1,
  dosePattern: null,
  comboKey: 'none',
  inoculum: 1e7,
  plasmidSeed: 0,
  seed: 4242,
  preset: 'standard'
};

let result = null;
let playhead = 1;
let playing = false;
let rafId = null;
let hoverIndex = null;
let dish = null;
let wave = null;
let dish3d = null;
let heroPlate = null;
let heroDish3d = null;
let spatial = null;
let spatialTimer = null;
let spatialToken = 0;
let diveDish = null;
let diveSim = null;
let dive = null;
let lastDishIndex = -1;
let landscape = null;
let landscapeBusy = false;
let hoveredCell = null;

const $ = (id) => document.getElementById(id);

/* ───────────────────────────── boot ───────────────────────────── */

function boot() {
  const steps = [...document.querySelectorAll('#bootSteps li')];
  const bar = $('bootBar');
  const marks = [120, 420, 760, 1050];
  marks.forEach((ms, i) => {
    setTimeout(() => {
      steps.forEach((s, j) => {
        s.classList.toggle('is-active', j === i);
        s.classList.toggle('is-done', j < i);
      });
      bar.style.width = `${((i + 1) / steps.length) * 100}%`;
    }, ms);
  });
  setTimeout(() => {
    steps.forEach((s) => { s.classList.remove('is-active'); s.classList.add('is-done'); });
    $('boot').classList.add('is-done');
    setTimeout(() => { $('boot').style.display = 'none'; }, 600);
  }, 1250);
}

/* ───────────────────────────── controls ───────────────────────────── */

function buildPresets() {
  const wrap = $('presets');
  wrap.innerHTML = '';
  for (const p of PRESETS) {
    const b = document.createElement('button');
    b.className = 'preset';
    /* the note used to be a title attribute, which a phone never shows */
    b.innerHTML = `<span class="preset-name">${p.label}</span><span class="preset-note">${p.note}</span>`;
    b.dataset.preset = p.id;
    b.title = p.note;
    b.addEventListener('click', () => applyPreset(p));
    wrap.appendChild(b);
  }
  syncPresetActive();
}

function syncPresetActive() {
  document.querySelectorAll('.preset').forEach((el) => {
    el.classList.toggle('is-active', el.dataset.preset === state.preset);
  });
}

function applyPreset(p) {
  const pattern = p.cfg.pattern || null;
  const cfg = Object.assign({}, p.cfg);
  delete cfg.pattern;
  Object.assign(state, cfg);
  /* a preset is a clean schedule: the pressed set belongs to the pack, not to it, unless
     the preset names the exact course it wants the reader to see */
  state.dosePattern = pattern ? pattern.slice() : null;
  state.preset = p.id;
  syncPresetActive();
  syncControls();
  if (dive) dive.setRegimen(state.durationD, state.adherence);
  computeAndRender(true);
}

function buildDrugSeg() {
  const seg = $('drugSeg');
  seg.innerHTML = '';
  seg.classList.add('segmented-vert');
  for (const key of Object.keys(DRUGS)) {
    const drug = DRUGS[key];
    const b = document.createElement('button');
    b.innerHTML = `<span>${drug.name}</span><span class="drug-class">${drug.className.split(' ')[0]}</span>`;
    b.dataset.drug = key;
    b.setAttribute('role', 'radio');
    b.addEventListener('click', () => {
      if (state.drugKey === key) return;
      state.drugKey = key;
      const d = DRUGS[key];
      state.doseMg = d.doseMg;
      state.intervalH = d.intervalH;
      if (state.comboKey === key) state.comboKey = 'none';
      state.preset = null;
      syncPresetActive();
      syncControls();
      computeAndRender(true);
    });
    seg.appendChild(b);
  }
}

function buildIntervalSeg() {
  const seg = $('intervalSeg');
  seg.innerHTML = '';
  const drug = DRUGS[state.drugKey];
  for (const h of drug.intervalOptions) {
    const b = document.createElement('button');
    b.textContent = `${h} h`;
    b.dataset.interval = String(h);
    b.setAttribute('role', 'radio');
    b.addEventListener('click', () => {
      state.intervalH = h;
      state.preset = null;
      syncPresetActive();
      syncControls();
      computeAndRender(true);
    });
    seg.appendChild(b);
  }
}

function buildComboSeg() {
  const seg = $('comboSeg');
  seg.innerHTML = '';
  const options = Object.keys(DRUGS).filter((k) => k !== state.drugKey);
  for (const key of options) {
    const b = document.createElement('button');
    b.textContent = DRUGS[key].name;
    b.dataset.combo = key;
    b.setAttribute('role', 'radio');
    b.addEventListener('click', () => {
      state.comboKey = key;
      state.preset = null;
      syncPresetActive();
      syncControls();
      computeAndRender(true);
    });
    seg.appendChild(b);
  }
  const none = document.createElement('button');
  none.textContent = 'None';
  none.dataset.combo = 'none';
  none.setAttribute('role', 'radio');
  none.addEventListener('click', () => {
    state.comboKey = 'none';
    state.preset = null;
    syncPresetActive();
    syncControls();
    computeAndRender(true);
  });
  seg.appendChild(none);
}

function syncControls() {
  if (typeof syncHeroControls === 'function') syncHeroControls();
  const drug = DRUGS[state.drugKey];
  document.querySelectorAll('#drugSeg button').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.drug === state.drugKey);
    b.setAttribute('aria-checked', String(b.dataset.drug === state.drugKey));
  });
  buildIntervalSeg();
  document.querySelectorAll('#intervalSeg button').forEach((b) => {
    const on = Number(b.dataset.interval) === state.intervalH;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-checked', String(on));
  });
  buildComboSeg();
  document.querySelectorAll('#comboSeg button').forEach((b) => {
    const on = b.dataset.combo === state.comboKey;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-checked', String(on));
  });
  $('comboToggle').checked = state.comboKey !== 'none';
  $('comboSeg').hidden = state.comboKey === 'none';

  const dose = $('dose');
  dose.max = Math.max(...drug.doseOptions) * 2.4;
  dose.value = state.doseMg;
  $('doseOut').textContent = `${state.doseMg} mg`;
  $('duration').value = state.durationD;
  $('durationOut').textContent = `${state.durationD} day${state.durationD > 1 ? 's' : ''}`;
  $('adherence').value = Math.round(state.adherence * 100);
  $('adherenceOut').textContent = `${Math.round(state.adherence * 100)}%`;
  $('inoculum').value = String(state.inoculum);
  $('drugNote').textContent = `${drug.className}. ${drug.mechanismOfAction}`;
}


/* ─────────────────────── hero controls ───────────────────────
   The first screen is the only screen most readers see, so the four things that define a
   course live there too: change one and the pack, its readout and the panels follow,
   without scrolling to the lab. */
function syncHeroControls() {
  const drug = DRUGS[state.drugKey];
  const drugSel = $('hcDrug');
  if (!drugSel) return;
  drugSel.value = state.drugKey;
  /* the hero has to print the regimen that is actually set, including values the lab sliders
     can reach but the hero's short lists do not offer: a dose of 40 mg used to be shown as
     the first option, 250 mg, which told the reader the wrong course */
  const withCurrent = (list, value) => (list.includes(value) ? list : list.concat([value]).sort((a, b) => a - b));
  const doseSel = $('hcDose');
  doseSel.innerHTML = withCurrent(drug.doseOptions, state.doseMg).map((d) => `<option value="${d}">${d} mg</option>`).join('');
  doseSel.value = String(state.doseMg);
  const intSel = $('hcInterval');
  intSel.innerHTML = withCurrent(drug.intervalOptions, state.intervalH).map((h) => `<option value="${h}">${h} h</option>`).join('');
  intSel.value = String(state.intervalH);
  const daySel = $('hcDays');
  daySel.innerHTML = withCurrent([2, 3, 5, 7, 10, 14], state.durationD).map((d) => `<option value="${d}">${d}</option>`).join('');
  daySel.value = String(state.durationD);
}

function wireHeroControls() {
  const on = (id, fn) => { const el = $(id); if (el) el.addEventListener('change', fn); };
  on('hcDrug', (e) => {
    const key = e.target.value;
    const d = DRUGS[key];
    state.drugKey = key;
    state.doseMg = d.doseOptions[Math.min(1, d.doseOptions.length - 1)];
    state.intervalH = d.intervalOptions[Math.min(1, d.intervalOptions.length - 1)];
    state.dosePattern = null;
    state.preset = null;
    syncPresetActive();
    syncControls();
    if (dive) dive.setRegimen(state.durationD, state.adherence);
    computeAndRender(true);
    syncHeroControls();
  });
  on('hcDose', (e) => { state.doseMg = Number(e.target.value); state.dosePattern = null; state.preset = null; syncPresetActive(); syncControls(); computeAndRender(true); });
  on('hcInterval', (e) => { state.intervalH = Number(e.target.value); state.dosePattern = null; state.preset = null; syncPresetActive(); syncControls(); if (dive) dive.setRegimen(state.durationD, state.adherence); computeAndRender(true); });
  on('hcDays', (e) => { state.durationD = Number(e.target.value); state.dosePattern = null; state.preset = null; syncPresetActive(); syncControls(); if (dive) dive.setRegimen(state.durationD, state.adherence); computeAndRender(true); });
}

/* ───────────────────────────── compute ───────────────────────────── */

function computeAndRender(full = true) {
  result = simulate({
    drugKey: state.drugKey,
    doseMg: state.doseMg,
    intervalH: state.intervalH,
    durationD: state.durationD,
    adherence: state.adherence,
    dosePattern: state.dosePattern,
    comboKey: state.comboKey,
    inoculum: state.inoculum,
    plasmidSeed: state.plasmidSeed,
    seed: state.seed,
    horizonDays: SIM.horizonDays
  });
  playhead = 1;
  /* the hero selects are the same state as the lab controls, so they are re-synced on every
     compute: a dose or duration changed in the lab used to leave the hero printing the old
     regimen, and only hero-to-lab propagated */
  if (typeof syncHeroControls === 'function') syncHeroControls();
  /* the foil shows the doses this run actually gave */
  if (dive && result.schedule) dive.setTaken(result.schedule, Math.ceil(state.durationD * 24 / state.intervalH));
  scheduleSpatial();
  if (wave) {
    wave.setResult(result);
    updateWaveNote();
  }
  if (full) {
    renderAll(1);
    renderVerdict();
    scheduleLandscape();
  }
}

/* ───────────────────────────── rendering ───────────────────────────── */

function sampleIndex(p) {
  const n = result.series.timeH.length;
  return Math.max(0, Math.min(n - 1, Math.round(p * (n - 1))));
}

function classShares(idx) {
  const g = result.series.genotypes;
  const shares = [0, 0, 0, 0];
  for (const gen of GENOTYPES) shares[CLASS_OF(gen.mask)] += g[gen.index][idx] || 0;
  const sum = shares.reduce((a, b) => a + b, 0) || 1;
  return shares.map((v) => v / sum);
}

function mechShares(idx) {
  const g = result.series.genotypes;
  const out = [0, 0, 0];
  for (const gen of GENOTYPES) {
    if (gen.hasM1) out[0] += g[gen.index][idx] || 0;
    if (gen.hasM2) out[1] += g[gen.index][idx] || 0;
    if (gen.hasPl) out[2] += g[gen.index][idx] || 0;
  }
  return out;
}

/* The class layers and the mechanism series are the same for every frame of a run:
   building them per frame was 240,000 element writes at 60 fps. Cache them against
   the series object, which is replaced whenever a new run is solved. */
let derivedCache = null;
let legendsFor = null;
function derivedSeries(s) {
  if (derivedCache && derivedCache.src === s) return derivedCache;
  const layers = [0, 1, 2, 3].map((k) => ({
    color: CLASS_COLORS[k],
    values: GENOTYPES.filter((g) => CLASS_OF(g.mask) === k).reduce(
      (acc, g) => acc.map((v, i) => v + (s.genotypes[g.index][i] || 0)), new Array(s.timeH.length).fill(0)
    )
  })).filter((l) => l.values.some((v) => v > 0));
  const mechSeries = [0, 1, 2].map((k) => ({
    color: ['#1d6fa5', '#c2761a', '#6a4fa3'][k],
    values: GENOTYPES.reduce(
      (acc, g) => acc.map((v, i) => v + (g.mask & [1, 2, 4][k] ? (s.genotypes[g.index][i] || 0) : 0)),
      new Array(s.timeH.length).fill(0)
    )
  }));
  derivedCache = { src: s, layers, mechSeries };
  return derivedCache;
}

/* light = the frame between two others during playback: only the two views a viewer
   can actually see change frame to frame. The rest are redrawn every fourth frame. */
function renderAll(p, light = false) {
  if (!result) return;
  const s = result.series;
  const idx = sampleIndex(p);

  drawPopulation($('chartPop'), {
    times: s.timeH,
    total: s.total,
    active: s.active,
    threshold: SIM.clearanceThreshold,
    progress: p,
    hoverIndex,
    drugWindow: [0, state.durationD * 24]
  });

  if (!light) drawPk($('chartPk'), {
    times: s.timeH,
    conc: s.conc,
    comboConc: result.comboDrug ? s.comboConc : null,
    comboName: result.comboDrug ? result.comboDrug.name : null,
    mic: result.drug.mic0,
    mpc: result.metrics.mpc,
    doseTimes: result.schedule,
    courseEndH: state.durationD * 24,
    progress: p
  });

  if (!light) {
    const { layers, mechSeries } = derivedSeries(s);
    drawComposition($('chartComp'), { times: s.timeH, layers, progress: p });
    const dormEl = $('compDorm');
    if (dormEl) {
      const total = s.total[idx] || 0;
      const dorm = s.dormant[idx] || 0;
      const share = total > 0 ? (dorm / total) * 100 : 0;
      dormEl.textContent = `dormant ${share < 0.1 ? '<0.1' : share.toFixed(1)}%`;
    }
    const bins = micDistribution(result, idx);
    drawHistogram($('chartMic'), { bins, highlightFold: result.series.micShift[idx] });
    drawMechanisms($('chartMech'), { times: s.timeH, series: mechSeries, progress: p });
  }

  // dish
  const shares = classShares(idx);
  const pressure = Math.min(1, s.conc[idx] / Math.max(result.drug.mic0 * 4, 1e-9));
  if (dish) dish.setDistribution(shares, pressure);

  // chips
  const day = s.timeH[idx] / 24;
  $('chipDay').textContent = `day ${day.toFixed(1)}`;
  $('chipOutcome').textContent = `${fmtNum(s.total[idx])} CFU/mL`;
  $('chipOutcome').className = 'chip ' + (s.total[idx] < 1e2 ? 'chip-good' : s.total[idx] > 1e7 ? 'chip-bad' : 'chip-warn');

  // legends: rebuilt only when a new run is solved, not 60 times a second
  if (legendsFor !== result) {
  legendsFor = result;
  $('legendPop').innerHTML = `
    <span><i style="background:#0f1419"></i>total viable</span>
    <span><i style="background:#2f7e72"></i>actively growing</span>
    <span><i style="background:rgba(47,126,114,.22)"></i>dormant reservoir</span>`;
  $('legendPk').innerHTML = `
    <span><i style="background:#1d6fa5"></i>${result.drug.name} (free)</span>
    ${result.comboDrug ? `<span><i style="background:#7a4fa3"></i>${result.comboDrug.name}</span>` : ''}
    <span><i style="background:#2f7e72"></i>MIC ${result.drug.mic0} mg/L</span>
    <span><i style="background:#a8321f"></i>MPC ${result.metrics.mpc.toFixed(2)} mg/L</span>`;
  $('legendComp').innerHTML = CLASS_LABELS.map(
    (l, i) => `<span><i class="sq" style="background:${CLASS_COLORS[i]}"></i>${l}</span>`
  ).join('');
  $('legendMech').innerHTML = [
    ['#1d6fa5', 'target-site'],
    ['#c2761a', 'reduced uptake'],
    ['#6a4fa3', 'plasmid']
  ].map(([c, l]) => `<span><i style="background:${c}"></i>${l}</span>`).join('');
  }
}

/* ── 3D dish ─────────────────────────────────────────────────────────── */

function spatialConfig(extra = {}) {
  return {
    drugKey: state.drugKey,
    seed: state.seed,
    ...extra
  };
}

function scheduleSpatial(extra = {}, jumpToH = null) {
  const loading = $('dishLoading');
  if (loading) loading.hidden = false;
  clearTimeout(spatialTimer);
  spatialTimer = setTimeout(() => {
    /* the plate is ~165 ms of arithmetic and it used to run in one task 80 ms after the
       page went interactive, which is where the reader's first scroll lands: one 167 ms
       frame in the middle of their first pass through the dive. The run is now taken in
       ~14 ms slices in idle time; the numbers and the drawing are unchanged, the plate
       simply arrives about a tenth of a second later. */
    const token = ++spatialToken;
    const run = plateRun(spatialConfig(extra));
    const finish = (sim) => {
      spatial = sim;
      if (dish3d) dish3d.setSim(spatial);
      if (heroPlate) heroPlate.setSim(spatial);
      if (jumpToH != null && dish3d) dish3d.setFrame(Math.round(jumpToH / 6));
      lastDishIndex = -1;
      if (loading) loading.hidden = true;
      updateDishNote(extra.seedEvent || null);
    };
    const drive = () => {
      if (token !== spatialToken) return; /* a newer schedule owns the plate now */
      /* exactly one slice per task: the setup, then twelve ~14 ms slices. Idle time is not
         used here: the page animates from the moment it loads, so an idle callback waits for
         a gap that never comes and the plate arrives half a second late. Twelve short tasks
         back to back land it about 100 ms after the old single task did, and no frame pays
         for more than one of them. */
      const step = run.next();
      if (step.done) { finish(step.value); return; }
      setTimeout(() => drive(), 0);
    };
    drive();
  }, 80);
}

function onDishFrame(info) {
  if (!spatial) return;
  if (info.index === lastDishIndex) return;
  lastDishIndex = info.index;
  const f = spatial.frames[info.index];
  let total = 0;
  let res = 0;
  let front = 0;
  for (let c = 0; c < spatial.CELLS; c++) {
    const d = f.density[c];
    total += d;
    res += d * f.resistant[c];
  }
  /* the front is the highest band the population ADVANCED into. The plate is seeded at
     1.19e4 cells a site, so every seeded column passed the flat 1e4 test from t=0 and the
     front could never read below the seeded band: gentamicin reported "climbed to 1x MIC"
     when nothing had left the step it started on. Each column's frame-0 density is the
     baseline, and a column counts once it is ten times that. */
  const base = spatial.frames[0];
  let seedBand = 0;
  for (let x = 0; x < spatial.COLS; x++) {
    let baseDensity = 0;
    for (let y = 0; y < spatial.ROWS; y++) baseDensity += base.density[y * spatial.COLS + x];
    if (baseDensity > 1e4) seedBand = Math.max(seedBand, spatial.zoneOf[x]);
  }
  let advanced = false;
  front = seedBand;
  for (let x = 0; x < spatial.COLS; x++) {
    let colDensity = 0;
    let baseDensity = 0;
    for (let y = 0; y < spatial.ROWS; y++) {
      colDensity += f.density[y * spatial.COLS + x];
      baseDensity += base.density[y * spatial.COLS + x];
    }
    if (colDensity > Math.max(1e4, baseDensity * 10) && spatial.zoneOf[x] > seedBand) {
      advanced = true;
      front = Math.max(front, spatial.zoneOf[x]);
    }
  }
  const day = $('dishDay');
  const resEl = $('dishRes');
  const micEl = $('dishMic');
  /* the row is the plate model's own run, so it says so before it has one: a plate that
     has not advanced is not a plate that reached 0% resistance, and printing 0% beside the
     lab's 34.9% verdict made two runs read as one contradiction */
  const started = info.day > 0.05;
  if (day) day.textContent = started ? info.day.toFixed(1) : 'not run yet';
  if (resEl) resEl.textContent = started ? `${Math.round(total > 0 ? (res / total) * 100 : 0)}%` : '';
  if (micEl) micEl.textContent = started ? (advanced ? `${spatial.ZONES[front]}× MIC` : 'no advance') : '';
}

/* what is living in one site of the plate: the numbers the colour and the height stand for */
function showCellReadout(col, row) {
  const card = $('cellCard');
  if (!card || !spatial) return;
  const idx = Math.max(0, Math.min(spatial.frames.length - 1, (dish3d && dish3d.frameIndex) || 0));
  const f = spatial.frames[idx];
  if (!f) return;
  const cell = row * spatial.COLS + col;
  const dens = f.density[cell] || 0;
  const mask = f.dominant[cell] || 0;
  const cls = CLASS_OF(mask);
  const zoneIndex = spatial.radial ? spatial.cellZone[cell] : spatial.zoneOf[col];
  const zone = spatial.ZONES[zoneIndex] ?? spatial.ZONES[0];
  const fold = f.meanFold ? f.meanFold[cell] : 1;
  const dorm = f.dormant ? f.dormant[cell] : 0;
  const res = f.resistant ? f.resistant[cell] : 0;

  $('cellCardTitle').textContent = dens > 0
    ? `site ${col}, ${row} · ${zone}× MIC`
    : `site ${col}, ${row} · ${zone}× MIC · empty`;
  const rows = dens > 0 ? [
    ['genotype', CLASS_LABELS[cls]],
    ['MIC', `${fold.toFixed(1)}× wild type`],
    ['cells', dens >= 1e5 ? `${(dens / 1e6).toFixed(2)}×10⁶` : dens >= 1e3 ? `${(dens / 1e3).toFixed(1)}×10³` : dens.toFixed(0)],
    ['resistant share', `${Math.round(res * 100)}%`],
    ['dormant', `${Math.round(dorm * 100)}%`],
    ['state', dorm > 0.5 ? 'dormant: not dividing' : 'growing']
  ] : [['state', 'no growth here yet']];
  $('cellCardBody').innerHTML = rows
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
    .join('');
  card.hidden = false;
  card.dataset.col = String(col);
  card.dataset.row = String(row);
}

function updateDishNote(seedEvent) {
  const note = $('dishNote');
  if (!note || !spatial) return;
  const s = plateSummary(spatial);
  if (seedEvent) {
    /* zoneOf is indexed by column on the staircase plate; the radial plate carries a
       per-cell zone. Indexing it by row*COLS+col read past the end and printed undefined. */
    const cell = (seedEvent.row ?? 10) * spatial.COLS + (seedEvent.col ?? 8);
    const zoneIndex = spatial.radial ? spatial.cellZone[cell] : spatial.zoneOf[seedEvent.col ?? 8];
    const zone = spatial.ZONES[zoneIndex] ?? spatial.ZONES[0];
    note.textContent = zone >= 64
      ? `You seeded a fully resistant colony at ${zone}× the wild-type MIC. Nothing in the population can go further than this, so it stalls: resistance has a ceiling, and that ceiling is why high-dose regimens work.`
      : `You seeded a fully resistant colony at ${zone}× the wild-type MIC. With the drug this weak there, it does not stall; it spreads back down the plate and takes the lawn with it.`;
  } else {
    note.textContent = `This population climbed to ${s.frontLabel} before it stopped. The steps above that are the ones no single mutation in this model can reach.`;
  }
}

function updateWaveNote() {
  const note = $('waveNote');
  if (!note || !result) return;
  const m = result.metrics;
  const shift = result.series.micShift[result.series.micShift.length - 1];
  const preset = PRESETS.find((p) => p.id === state.preset);
  const label = preset ? preset.label.toLowerCase() : 'this course';
  /* name the run, and say what its shape means: under a course that clears, the ridge
     is supposed to stay put, and a reader who is told that reads a flat surface as the
     result rather than as a broken chart */
  if (m.peakResistantFraction > 0.1) {
    note.textContent = `Showing ${label}: the ridge walks from 1× to ${shift.toFixed(0)}× the wild-type MIC and stays there, and ${(m.finalResistantFraction * 100).toFixed(0)}% of the population ends resistant.`;
  } else if (result.endState.key === 'cleared') {
    note.textContent = `Showing ${label}: the ridge is meant to stay put here. Mean MIC holds at ${shift.toFixed(1)}× and the whole surface decays to nothing by day ${(m.daysToClearance ?? 0).toFixed(1)}. Change the course and it moves.`;
  } else {
    note.textContent = `Showing ${label}: the ridge drifts to ${shift.toFixed(1)}× and the population holds at ${m.finalTotal.toExponential(1)} CFU/mL.`;
  }
}

function heroShares() {
  // The hero dish runs a slow, decorative loop through the selection story so the
  // first thing on the page is alive before anyone touches a control.
  const t = (performance.now() / 1000) % 18;
  const ramp = Math.min(1, Math.max(0, (t - 6) / 8));
  const wt = Math.max(0, 1 - ramp * 1.15);
  const low = Math.min(0.55, ramp * 0.7) * (1 - ramp * 0.4);
  const high = Math.max(0, ramp * 0.55 - 0.05);
  const max = Math.max(0, ramp * 0.35 - 0.15);
  const sum = wt + low + high + max || 1;
  return [wt / sum, low / sum, high / sum, max / sum];
}

/* A cold load has no result to report: it shows the course, not what the course did.
   The verdict and the tiles only appear once the reader has pressed Run. */
let cold = true;

function renderVerdict() {
  if (!result) return;
  const m = result.metrics;
  const metricsEl = $('metrics');
  const bo = $('benchOutcome');
  if (cold) {
    $('verdictTitle').textContent = 'Nothing has been run yet.';
    $('verdictText').textContent = 'The pack on the left is a five-day course with seven doses already gone. Press a blister to change it, or press Run to grow the population and see what this course does.';
    if (metricsEl) metricsEl.hidden = true;
    if (bo) { bo.textContent = 'not run yet'; bo.className = 'bench-outcome'; }
    const sr0 = $('srStatus');
    if (sr0) sr0.textContent = '';
    const rc0 = $('plateReceipt');
    if (rc0) rc0.hidden = true;
    return;
  }
  if (metricsEl) metricsEl.hidden = false;
  const n = narrative(result);
  /* the receipt for the click: a judge who presses Run lands on the plate, and until now
     that frame carried no number at all even though the run had happened. One quiet line,
     read from the same result the tiles use, and the full panel stays in the lab. */
  const rc = $('plateReceipt');
  if (rc) {
    /* a verdict, not a fourth paragraph: the clause in bold serif, the two numbers in a
       small tabular row under a hairline. The height is reserved by CSS so the plate
       cannot jump when Run writes it. */
    rc.innerHTML = `<strong>${n.title}</strong>`
      + `<span class="receipt-nums"><span>Resistance at day 14 <b>${(m.finalResistantFraction * 100).toFixed(1)}%</b></span>`
      /* two facts, not one number with two per cent signs: the separator is what stops
         "34.9%" and "%T>MIC" printing as "34.9% %T>MIC" */
      + `<span class="receipt-sep" aria-hidden="true">·</span>`
      + `<span>%T>MIC <b>${Math.round(m.fractionAboveMic * 100)}%</b></span></span>`;
    rc.hidden = false;
  }
  $('verdictTitle').textContent = n.title;
  $('verdictText').textContent = n.text;
  const sr = $('srStatus');
  if (sr) sr.textContent = `Run finished. ${n.title} ${n.text}`;
  if (bo) {
    bo.textContent = n.title;
    bo.className = 'bench-outcome ' + (result.endState.key === 'cleared' ? 'is-good' : 'is-bad');
  }

  /* each drug class is scored against its own pharmacokinetic index: AUC/MIC for the
     fluoroquinolone, %T>MIC for the beta-lactam, Cmax/MIC for the aminoglycoside. The
     other two are shown so the comparison is visible, but they are not pass/fail. */
  const idx = result.drug.key === 'amoxicillin' ? 'tmic' : result.drug.key === 'gentamicin' ? 'cmax' : 'auc';
  const tiles = [
    { k: 'Peak load', v: `${fmtNum(m.peakTotal)}`, s: 'CFU/mL', g: 'The highest the infection got. Above about 10⁷ the infection is at full strength.' },
    { k: 'Resistance at day 14', v: `${(m.finalResistantFraction * 100).toFixed(1)}%`, s: 'of actively growing cells', tone: m.finalResistantFraction > 0.1 ? 'bad' : m.finalResistantFraction > 0.01 ? 'warn' : 'good', g: m.finalResistantFraction > 0.1 ? 'A tenth or more of what survived is resistant. That is the population the next course has to beat.' : m.finalResistantFraction > 0.01 ? 'A small resistant minority came through. Small is how it starts.' : 'Almost everything that survived is still susceptible. The drug kept its advantage.' },
    { k: 'First mutant detected', v: m.resistanceFirstSeenH === null ? 'never' : `day ${(m.resistanceFirstSeenH / 24).toFixed(1)}`, s: '≥0.01% of cells', g: 'When a resistant variant first reached a detectable share. Early is worse: it has more time to be selected.' },
    { k: 'free AUC₂₄/MIC', v: Math.round(m.aucOverMic).toLocaleString(), s: idx === 'auc' ? 'target ≥ 88 · free drug, wild-type MIC' : 'not the index for this class', tone: idx === 'auc' ? (m.aucOverMic >= 88 ? 'good' : 'warn') : undefined, g: idx === 'auc' ? (m.aucOverMic >= 88 ? `Free daily exposure against the wild-type MIC. The published target of 125 is total drug, so the free-drug equivalent is about 88; you are at ${Math.round(m.aucOverMic)}.` : `Free daily exposure against the wild-type MIC. The published target of 125 is total drug, so the free-drug equivalent is about 88; you are at ${Math.round(m.aucOverMic)}, short of it.`) : `AUC/MIC is the fluoroquinolone index. For ${result.drug.name.toLowerCase()} the index that predicts outcome is ${idx === 'tmic' ? '%T>MIC' : 'Cmax/MIC'}, scored below.` },
    { k: '%T>MIC', v: `${Math.round(m.fractionAboveMic * 100)}%`, s: idx === 'tmic' ? 'target 50–70% of the course' : 'not the index for this class', tone: idx === 'tmic' ? (m.fractionAboveMic >= 0.5 ? 'good' : 'warn') : undefined, g: idx === 'tmic' ? (m.fractionAboveMic >= 0.5 ? 'How much of the course the free drug stayed above the MIC. Half to seven tenths is the usual target.' : 'The free drug was above the MIC for less than half the course, so the bacteria had time to grow back between doses.') : 'Time above MIC is the beta-lactam index. It is shown for comparison, not scored for this drug.' },
    { k: 'Cmax/MIC', v: (m.cmax / m.mic0).toFixed(0), s: idx === 'cmax' ? 'target ≥ 10' : 'not the index for this class', tone: idx === 'cmax' ? (m.cmax / m.mic0 >= 10 ? 'good' : 'warn') : undefined, g: idx === 'cmax' ? 'The peak against the MIC. Ten or more means the peak alone does most of the killing.' : 'Cmax/MIC is the aminoglycoside index. It is shown for comparison, not scored for this drug.' },
    { k: 'Cmax/MPC', v: (m.cmax / m.mpc).toFixed(1), s: '≥1 keeps above the window', tone: m.cmax / m.mpc >= 1 ? 'good' : 'warn', g: m.cmax / m.mpc >= 1 ? 'The peak is above the mutant prevention concentration, so first-step mutants cannot amplify.' : 'The peak stays below the mutant prevention concentration: the dose sits inside the window where resistance is rewarded.' },
    { k: 'Doses taken', v: `${m.doses}`, s: `of ${Math.ceil((state.durationD * 24) / state.intervalH)} scheduled`, g: 'Counted from the blisters you pressed, not from the prescription.' }
  ];

  /* The tile counts the 8x marker, so the line under it has to say which cells those are.
     It used to say "no wild-type cells remain" and name the folds 4x and 8x in the string:
     wild type is rarely zero, and the folds are the drug's own multipliers, which differ
     per drug (ciprofloxacin 8/4/8, gentamicin 2/2/16), so both are read from the genotype
     series and genotypeMic here rather than written down. */
  const foot = $('metricsFoot');
  if (foot) {
    const gi = result.series.genotypes;
    const last = gi[0] ? gi[0].length - 1 : -1;
    if (last >= 0) {
      const foldOf = (mask) => genotypeMic(result.drug, mask) / result.drug.mic0;
      const nameOf = (mask) => {
        const parts = [];
        if (mask & 1) parts.push('target-site');
        if (mask & 2) parts.push('reduced accumulation');
        if (mask & 4) parts.push('plasmid gene');
        return parts.length ? parts.join(' plus ') : 'wild type';
      };
      const pct = (v) => { const p = v * 100; return p >= 1 ? p.toFixed(1) : p.toFixed(2); };
      const wt = gi[0][last] || 0;
      const top = GENOTYPES.filter((g) => g.mask && (gi[g.index][last] || 0) > 0)
        .map((g) => ({ mask: g.mask, v: gi[g.index][last] || 0 }))
        .sort((a, b) => b.v - a.v)
        .slice(0, 2)
        .map((t) => `${nameOf(t.mask)} at ${pct(t.v)}% (${Math.round(foldOf(t.mask))}x MIC)`);
      const head = wt > 0
        ? `Wild type is ${pct(wt)}% of the actively growing population`
        : 'No wild-type cells remain';
      const tail = top.length === 2
        ? `; the two largest genotypes are ${top[0]} and ${top[1]}.`
        : top.length === 1 ? `; the largest genotype is ${top[0]}.` : '.';
      foot.textContent = `${head}${tail}`;
      foot.hidden = false;
    }
  }
  $('metrics').innerHTML = tiles.map((t) => `
    <div class="${t.tone ? 'is-' + t.tone + '-tile' : ''}">
      <dt>${t.k}</dt>
      <dd class="${t.tone ? 'is-' + t.tone : ''}">${t.v}<small>${t.s}</small></dd>
      ${t.g ? `<dd class="metric-gloss">${t.g}</dd>` : ''}
    </div>`).join('');
}

function narrative(r) {
  const m = r.metrics;
  const drug = r.drug.name;
  const day14 = (SIM.horizonDays).toFixed(0);
  const endIdx = r.series.timeH.length - 1;
  const dominant = dominantClass(r, endIdx);
  const resPct = (m.finalResistantFraction * 100).toFixed(1);
  const peakPct = (m.peakResistantFraction * 100).toFixed(1);

  if (r.endState.key === 'cleared') {
    const clean = m.peakResistantFraction < 0.01;
    return {
      title: `Cleared on day ${m.daysToClearance.toFixed(1)}.`,
      text: clean
        ? `That is the actively growing population crossing the culture-negative threshold, not the whole population: the chart plots total cells, which lag behind it. ${drug} held the free concentration above the MIC long enough that the growing population never recovered between doses, and no resistant variant established. Peak resistant fraction across the whole run: ${peakPct}%.`
        : `${drug} cleared the infection, but not before selection had a turn: resistant cells peaked at ${peakPct}% of the population and were only outgrown once the drug removed their advantage. A narrower margin and this run ends differently.`
    };
  }
  if (r.endState.key === 'relapse') {
    return {
      title: `Cleared, then relapsed on day ${(m.relapseH / 24).toFixed(1)}.`,
      text: `The growing population went culture-negative around day ${m.daysToClearance.toFixed(1)} and then rose again after the drug cleared. In this model that is the dormant reservoir waking up, not evidence about how long a course should be: the model has no immune memory and no tissue sanctuaries, so it cannot settle that question.`
    };
  }
  if (m.finalResistantFraction > 0.5) {
    return {
      title: 'Resistance won.',
      text: `By day ${day14}, ${resPct}% of actively growing cells carried the model's resistance marker, an eightfold or greater rise in MIC (a stated definition, not a clinical breakpoint), mostly ${dominant}. The dose was enough to hold the wild type down and not enough to stop the mutants, which is exactly the mutant selection window: the drug did the selecting, not the curing.`
    };
  }
  if (m.finalResistantFraction > 0.05) {
    /* the branch is about the load, not the fraction: a population at carrying capacity
       did not hold, whatever share of it is resistant */
    const held = m.finalTotal < 1e8;
    return {
      /* this branch only runs below half: anything above half returns "Resistance won."
         earlier, so the old title here claimed a majority the branch can never have. Only
         the title changes; every number in this branch is untouched. */
      title: held
        ? 'The infection held, and resistance grew inside it.'
        : 'The population came back resistant, and the course did not clear it.',
      text: held
        ? `${resPct}% of the population ended resistant, concentrated in ${dominant}. The course suppressed the load without clearing the reservoir, which is how a treatable infection becomes a recurring one.`
        : `${resPct}% of the population ended resistant, concentrated in ${dominant}, and the load finished at ${fmtNum(m.finalTotal)} CFU/mL: the course did not hold the infection, it selected a population that can live with the drug.`
    };
  }
  if (m.finalTotal < 1e5) {
    return {
      title: 'Suppressed but not cleared.',
      text: `The population ended at ${fmtNum(m.finalTotal)} CFU/mL: below the level that causes symptoms, above the level that counts as cured. Resistance stayed low (${resPct}%), so the problem here is exposure, not selection.`
    };
  }
  return {
    title: 'The drug never got ahead of the growth.',
    text: `The population ended at ${fmtNum(m.finalTotal)} CFU/mL with ${resPct}% resistance. At this exposure the kill rate never exceeded the growth rate for long enough to matter, so the course bought time without changing the outcome.`
  };
}

function dominantClass(r, idx) {
  /* over the resistant cells, not the whole population. The sentence this feeds is about
     the share that ended resistant, and the most abundant genotype in the population is
     usually a susceptible single mutant (efflux at 4x), which is not what those cells are.
     A genotype counts here when its MIC is eightfold or more, the model's own marker. */
  const g = r.series.genotypes;
  let best = 0;
  let bestMask = 0;
  for (const gen of GENOTYPES) {
    if ((r.fold[gen.index] || 1) < 8) continue;
    const v = g[gen.index][idx] || 0;
    if (v > best) { best = v; bestMask = gen.mask; }
  }
  /* a run with no resistant cells in it cannot name a resistant genotype: fall back to the
     population's own largest so the sentence still says something true */
  if (!bestMask) {
    for (const gen of GENOTYPES) {
      const v = g[gen.index][idx] || 0;
      if (v > best) { best = v; bestMask = gen.mask; }
    }
  }
  const parts = [];
  if (bestMask & 1) parts.push('a target-site mutation');
  if (bestMask & 2) parts.push('reduced accumulation');
  if (bestMask & 4) parts.push('a plasmid-borne gene');
  return parts.length ? parts.join(' plus ') : 'the wild type';
}


/* ── the guided first run ─────────────────────────────────────────────────
   Four steps, one click: the course, what the drug does, the cell that survives,
   and why the next course fails. It applies the presets that tell that story, so
   the reader is not asked to set anything up before anything happens. */

const TOUR = [
  {
    at: '#top',
    preset: null,
    text: 'Fifteen doses over five days, and eight of them already gone: this pack is a course that was not finished. Press a blister and the course changes; every panel on the page follows.'
  },
  {
    at: '#top',
    preset: 'early',
    text: 'Now the same drug, but the course stops after two days. Six of the fifteen doses were taken. Watch the drug panel: nothing is left in the body by day three.'
  },
  {
    at: '#dishSection',
    preset: null,
    text: 'The population was not gone. On the plate, a mutant appears at 4x the wild-type MIC and climbs one step at a time, because the drug that would have killed it stopped arriving.'
  },
  {
    at: '#verdict',
    preset: null,
    text: 'This is what the next course meets: a population that already carries the mutations. Same drug, same dose, less effect. That is resistance, and it was selected here, not inherited.'
  }
];

let tourStep = -1;

let tourSaved = null;

function showTour(i) {
  const bar = $('tour');
  if (!bar) return;
  /* opening the tour used to rewrite the foil and throw away the reader's presses. The whole
     regimen is snapshotted now, not just the pressed pattern: the tour's own presets change
     the drug, the duration and the adherence too, and restoring only the pattern left the
     reader with a two-day course at the end of it. */
  if (tourStep === -1 && dive) {
    tourSaved = {
      drugKey: state.drugKey, doseMg: state.doseMg, intervalH: state.intervalH,
      durationD: state.durationD, adherence: state.adherence, preset: state.preset,
      comboKey: state.comboKey, inoculum: state.inoculum,
      dosePattern: state.dosePattern ? state.dosePattern.slice() : null
    };
  }
  tourStep = Math.max(0, Math.min(TOUR.length - 1, i));
  const step = TOUR[tourStep];
  bar.hidden = false;
  $('tourCount').textContent = `${tourStep + 1} / ${TOUR.length}`;
  $('tourText').textContent = step.text;
  $('tourBack').disabled = tourStep === 0;
  $('tourNext').textContent = tourStep === TOUR.length - 1 ? 'Done' : 'Next';
  if (step.preset) {
    const p = PRESETS.find((x) => x.id === step.preset);
    if (p) applyPreset(p);
  }
  const target = document.querySelector(step.at);
  if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function endTour() {
  const bar = $('tour');
  if (bar) bar.hidden = true;
  tourStep = -1;
  if (tourSaved && dive) {
    Object.assign(state, tourSaved);
    state.dosePattern = tourSaved.dosePattern ? tourSaved.dosePattern.slice() : null;
    tourSaved = null;
    dive.setRegimen(state.durationD, state.adherence);
    syncPresetActive();
    syncControls();
    computeAndRender(true);
  }
}


/* ── the workbench frame ─────────────────────────────────────────
   One frame, one visualisation at a time. Switching a tab is a redraw, not a
   scroll, and the canvases are sized for the width they are actually shown at. */

let currentTab = 'pop';

function sizeCanvases() {
  const narrow = window.innerWidth < 960;
  const set = (id, h) => {
    const c = $(id);
    if (!c) return;
    c.dataset.cssh = String(h);
    c.style.height = h + 'px';
    c.setAttribute('height', h);
  };
  set('chartPop', narrow ? 200 : 300);
  set('chartPk', narrow ? 185 : 260);
  set('chartComp', narrow ? 140 : 180);
  set('chartMech', narrow ? 120 : 150);
  set('chartMic', narrow ? 185 : 240);
  set('dish', narrow ? 185 : 230);
  set('chartLandscape', narrow ? 240 : 300);
}

function setTab(name) {
  const tabs = Array.prototype.slice.call(document.querySelectorAll('.bench-tab'));
  const panels = Array.prototype.slice.call(document.querySelectorAll('.bench-stage .panel'));
  if (!tabs.length || !panels.length) return;
  tabs.forEach((t) => {
    const on = t.dataset.tab === name;
    t.classList.toggle('is-on', on);
    t.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  panels.forEach((pn) => { pn.hidden = pn.dataset.tab !== name; });
  currentTab = name;
  requestAnimationFrame(() => {
    if (result) renderAll(playhead);
    if (landscape) drawLandscape();
  });
  /* first open of the landscape tab: solve the map now, in the same small chunks */
  if (name === 'landscape' && landscapePending && !landscapeBusy) {
    const sig = landscapePending;
    landscapePending = '';
    clearTimeout(landscapeTimer);
    landscapeTimer = setTimeout(() => runLandscape(sig), 0);
  }
}

/* ───────────────────────────── playback ───────────────────────────── */

function play() {
  if (playing) return;
  cold = false;
  /* Run means "run what is in the foil". The pressed set is the schedule, so it is read
     here, at the moment of the press, and handed to the engine before anything animates. */
  if (dive) {
    const r = dive.regimen();
    if (r) {
      state.durationD = Math.max(1, Math.min(14, r.days));
      state.adherence = r.adherence;
      state.dosePattern = Array.isArray(r.taken) ? r.taken.slice() : null;
      state.preset = null;
      syncPresetActive();
      syncControls();
      computeAndRender(true);
    }
  }
  playing = true;
  const empty = $('stageEmpty');
  if (empty) empty.hidden = true;
  $('playBtn').textContent = 'Running…';
  const start = performance.now();
  const duration = 4600;
  let frameNo = 0;
  const tick = (now) => {
    const p = Math.min(1, (now - start) / duration);
    const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    playhead = eased;
    frameNo += 1;
    renderAll(eased, frameNo % 4 !== 0);
    if (p < 1) {
      rafId = requestAnimationFrame(tick);
    } else {
      playing = false;
      playhead = 1;
      $('playBtn').textContent = 'Run again';
      renderAll(1);
      renderVerdict();
      /* Nothing moves the viewport here. The outcome sits directly under the
         stage, and the bench bar carries it in one line, so pressing Run never
         yanks the reader away from the thing they just pressed. */
    }
  };
  rafId = requestAnimationFrame(tick);
}

/* ───────────────────────────── landscape ───────────────────────────── */

const LANDSCAPE_DOSES = [10, 25, 50, 100, 150, 250, 500, 750, 1000, 1500];
const LANDSCAPE_INTERVALS = [6, 8, 12, 24];

let landscapeTimer = null;
let landscapeSignature = '';
let landscapePending = '';

function scheduleLandscape() {
  /* the signature has to include everything the run depends on: a landscape built
     without the combination drug or the plasmid seed described a different regimen
     from the one on screen */
  /* the pattern is part of the identity of the map: without it the landscape described a
     fully taken course while the run modelled the foil */
  /* the map is a function of drug, course length, inoculum, seed, combination and plasmid
     seed only: it is solved at full adherence, so the foil is deliberately not part of it */
  const sig = [state.drugKey, state.durationD, state.inoculum, state.seed, state.comboKey, state.plasmidSeed].join('|');
  clearTimeout(landscapeTimer);
  if (sig === landscapeSignature && landscape && !landscapeBusy) {
    drawLandscape();
    updateLandscapeNote();
    return;
  }
  /* the map is forty full in-host runs, about half a second of main thread, and it is
     behind a tab most readers never open. It used to be solved at load, inside the one
     window where the reader is forming an impression of the page; it is solved when the
     tab is first opened instead, and the panel shows its own "mapping" line while it
     runs. Opening the tab again with the same inputs draws the map that is already there. */
  if (currentTab !== 'landscape') {
    landscapePending = sig;
    return;
  }
  landscapeTimer = setTimeout(() => runLandscape(sig), 320);
}

function runLandscape(sig) {
  if (landscapeBusy) return;
  landscapeBusy = true;
  landscapeSignature = sig;
  const note = $('landscapeNote');
  note.textContent = 'Mapping every dose and interval for this drug…';
  /* the map is the prescriber's question - which dose and interval clears this infection
     when the course is taken properly - so it is solved at full adherence, not on the
     foil. The run answers what this particular pack did; the subtitle says which is which. */
  landscape = { doses: LANDSCAPE_DOSES, intervals: LANDSCAPE_INTERVALS, cells: [], drugKey: state.drugKey, adherence: 1, inoculum: state.inoculum, comboKey: state.comboKey, plasmidSeed: state.plasmidSeed, dosePattern: null };

  const jobs = [];
  for (const intervalH of LANDSCAPE_INTERVALS) {
    for (const doseMg of LANDSCAPE_DOSES) {
      jobs.push({ doseMg, intervalH });
    }
  }
  let i = 0;
  /* the sweep is 36 full in-host runs and it used to take a 26 ms bite out of the main
     thread every 16 ms, which is a frame in every two: a reader who loaded the page and
     scrolled straight into the dive lost half their frames to a map they had not reached.
     It now runs only in idle time and in small bites, so it fills in behind the reader
     instead of in front of them. */
  const runChunk = (deadline) => {
    const idle = deadline && typeof deadline.timeRemaining === 'function' ? deadline.timeRemaining() - 2 : 6;
    const chunkStart = performance.now();
    while (i < jobs.length && performance.now() - chunkStart < Math.max(2, Math.min(6, idle))) {
      const job = jobs[i++];
      const r = simulate({
        drugKey: landscape.drugKey,
        doseMg: job.doseMg,
        intervalH: job.intervalH,
        durationD: state.durationD,
        adherence: landscape.adherence,
        comboKey: landscape.comboKey,
        plasmidSeed: landscape.plasmidSeed,
        inoculum: landscape.inoculum,
        seed: state.seed,
        horizonDays: SIM.horizonDays
      });
      landscape.cells.push({
        doseMg: job.doseMg,
        intervalH: job.intervalH,
        finalTotal: r.metrics.finalTotal,
        finalRes: r.metrics.finalResistantFraction,
        peakRes: r.metrics.peakResistantFraction,
        endState: r.endState,
        cmax: r.metrics.cmax
      });
    }
    drawLandscape();
    if (i < jobs.length) {
      if ('requestIdleCallback' in window) requestIdleCallback(runChunk, { timeout: 1200 });
      else setTimeout(() => runChunk(), 90);
    } else {
      landscapeBusy = false;
      updateLandscapeNote();
    }
  };
  if ('requestIdleCallback' in window) requestIdleCallback(runChunk, { timeout: 1200 });
  else setTimeout(() => runChunk(), 90);
}

function landscapeColor(cell) {
  if (!cell) return '#f0eee8';
  if (cell.endState.key === 'cleared') return '#2f7e72';
  if (cell.finalRes > 0.1) return '#a8321f';
  if (cell.endState.key === 'relapse') return '#8c4a2f';
  if (cell.finalTotal < 1e7) return '#d9a441';
  return '#cfcabd';
}

function drawLandscape() {
  const canvas = $('chartLandscape');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const w = rect.width || 700;
  const h = Number(canvas.dataset.cssh) || 300;
  canvas.style.height = h + 'px';
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const padL = 58;
  const padB = 34;
  const padT = 10;
  const padR = 10;
  /* on a phone ten dose columns are 21px each and the labels collide, so every other
     column is shown: five columns at about 42px, every one of them labelled */
  /* on a phone ten columns are 21px each, so every other one is shown - plus any column
     that carries a held or resistant outcome, which are the two states the legend
     promises and the only ones worth reading at this size */
  const phone = w < 480;
  const keep = new Set();
  if (phone) {
    LANDSCAPE_DOSES.forEach((dose, i) => {
      if (i % 2 === 0) keep.add(i);
      const col = landscape && landscape.cells ? landscape.cells.filter((x) => x.doseMg === dose) : [];
      if (col.some((x) => x.endState.key === 'relapse' || x.finalRes > 0.1 || (x.endState.key !== 'cleared' && x.finalTotal < 1e7))) keep.add(i);
    });
  }
  const dosesShown = phone ? LANDSCAPE_DOSES.filter((_, i) => keep.has(i)) : LANDSCAPE_DOSES;
  const cols = dosesShown.length;
  const rows = LANDSCAPE_INTERVALS.length;
  const cw = (w - padL - padR) / cols;
  const ch = (h - padT - padB) / rows;

  ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textBaseline = 'middle';

  for (let r = 0; r < rows; r++) {
    const interval = LANDSCAPE_INTERVALS[r];
    ctx.fillStyle = '#8b929b';
    ctx.textAlign = 'right';
    ctx.fillText(`${interval} h`, padL - 10, padT + ch * r + ch / 2);
    for (let c = 0; c < cols; c++) {
      const dose = dosesShown[c];
      const cell = landscape && landscape.cells.find((x) => x.doseMg === dose && x.intervalH === interval);
      const x = padL + c * cw;
      const y = padT + r * ch;
      ctx.fillStyle = landscapeColor(cell);
      roundRect(ctx, x + 1.5, y + 1.5, cw - 3, ch - 3, 4);
      ctx.fill();
      if (cell && cell.endState.key === 'cleared' && cell.peakRes > 0.05) {
        ctx.strokeStyle = 'rgba(255,255,255,.75)';
        ctx.lineWidth = 1;
        roundRect(ctx, x + 4, y + 4, cw - 8, ch - 8, 3);
        ctx.stroke();
      }
    }
  }

  // axes labels
  ctx.fillStyle = '#8b929b';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let c = 0; c < cols; c++) {
    if (!phone && c % 2 !== 0 && c !== cols - 1) continue;
    ctx.fillText(`${dosesShown[c]}`, padL + c * cw + cw / 2, padT + rows * ch + 8);
  }
  ctx.fillText('dose (mg)', padL + (w - padL - padR) / 2, padT + rows * ch + 20);

  // current regimen ring
  const cur = currentLandscapeCell();
  if (cur) {
    const c = dosesShown.indexOf(cur.doseMg);
    const r = LANDSCAPE_INTERVALS.indexOf(cur.intervalH);
    if (c >= 0 && r >= 0) {
      ctx.strokeStyle = '#0f1419';
      ctx.lineWidth = 2;
      roundRect(ctx, padL + c * cw + 0.5, padT + r * ch + 0.5, cw - 1, ch - 1, 5);
      ctx.stroke();
    }
  }
}

function nearestDose(dose) {
  return LANDSCAPE_DOSES.reduce((best, d) => (Math.abs(d - dose) < Math.abs(best - dose) ? d : best), LANDSCAPE_DOSES[0]);
}

function currentLandscapeCell() {
  const d = nearestDose(state.doseMg);
  const i = LANDSCAPE_INTERVALS.includes(state.intervalH)
    ? state.intervalH
    : LANDSCAPE_INTERVALS.reduce((b, x) => (Math.abs(x - state.intervalH) < Math.abs(b - state.intervalH) ? x : b), 12);
  return { doseMg: d, intervalH: i };
}

function updateLandscapeNote() {
  const cur = currentLandscapeCell();
  const cell = landscape?.cells.find((x) => x.doseMg === cur.doseMg && x.intervalH === cur.intervalH);
  const note = $('landscapeNote');
  if (!cell) { note.textContent = ''; return; }
  note.textContent = `At ${cur.doseMg} mg every ${cur.intervalH} h, taken properly (100% adherence): ${cell.endState.label.toLowerCase()}, with ${(cell.finalRes * 100).toFixed(1)}% resistance at day 14.`;
}

function landscapeLegend() {
  const items = [
    ['#2f7e72', 'cleared'],
    ['#d9a441', 'held, not cleared'],
    ['#a8321f', 'resistance emerged'],
    ['#cfcabd', 'no effect']
  ];
  $('landscapeLegend').innerHTML = items.map(([c, l]) => `<div><i style="background:${c}"></i>${l}</div>`).join('');
}

/* ───────────────────────────── static content ───────────────────────────── */

function renderValidation() {
  const rows = runValidation();
  const table = $('validationTable');
  table.innerHTML = `
    <div class="val-row head"><div>Check</div><div>What it tests</div><div>Observed in this build</div></div>
    ${rows.map((r) => `
      <div class="val-row">
        <div class="val-status ${r.passed ? 'pass' : 'fail'}">${r.passed ? 'PASS' : 'FAIL'}</div>
        <div>
          <div class="val-title">${r.title}</div>
          <div class="val-why">${r.why}</div>
        </div>
        <div class="val-observed">
          ${r.observed.endState.toLowerCase()} · final ${fmtNum(r.observed.finalTotal)} CFU/mL ·
          peak resistance ${(r.observed.peakResistant * 100).toFixed(2)}%
          ${r.observed.finalTotalComparison != null ? ` (${r.observed.comparisonNote}: ${fmtNum(r.observed.finalTotalComparison)} CFU/mL)` : ''}
        </div>
      </div>`).join('')}`;
}

function renderParams() {
  const rows = [];
  const push = (name, value, source, assumption = false) => rows.push({ name, value, source, assumption });

  for (const key of Object.keys(DRUGS)) {
    const d = DRUGS[key];
    rows.push({ group: d.name });
    push('Wild-type MIC', `${d.mic0} mg/L`, srcName(d.micSource));
    push('MIC range in E. coli', `${d.micRange[0]}–${d.micRange[1]} mg/L`, srcName(d.micSource));
    push('Half-life', `${d.halfLifeH} h`, srcName(d.pkSource));
    push('Apparent volume of distribution', `${d.vdL} L`, srcName(d.pkSource));
    push('Bioavailability', `${Math.round(d.bioavailability * 100)}%`, srcName(d.labelSource));
    push('Free fraction', `${Math.round(d.freeFraction * 100)}%`, srcName(d.pkSource || d.labelSource));
    push('Absorption rate', `${d.kaPerH} /h`, 'fitted to the reported Tmax');
    push('Max kill rate', `${d.kmax} /h`, 'assumption', true);
    push('Hill coefficient', `${d.hill}`, 'assumption', true);
    push('MPC / MIC', `${d.mpcRatio}×`, srcName(d.mpcSource));
    push('MIC multiplier: target mutation', `${d.multipliers.m1}×`, d.multiplierNote);
    push('MIC multiplier: reduced uptake', `${d.multipliers.m2}×`, d.multiplierNote);
    push('MIC multiplier: plasmid gene', `${d.multipliers.pl}×`, d.multiplierNote);
  }

  rows.push({ group: 'Host and population' });
  push('Growth rate in the infection', `${HOST.growthRatePerH} /h`, 'assumption', true);
  push('Carrying capacity', `${HOST.carryingCapacity.toExponential(0)} CFU/mL`, HOST.carryingCapacityNote);
  push('Starting population', `${HOST.inoculum.toExponential(0)} CFU/mL`, 'typical of a dense bladder or wound infection');
  push('Persister fraction', HOST.persisterFraction.toExponential(0), srcName('balaban2004'));
  push('Resuscitation rate', `${HOST.resuscitationPerH} /h`, HOST.resuscitationNote);
  push('Host clearance rate', `${HOST.immuneMaxPerH} /h at low density`, HOST.immuneNote, true);
  push('Host clearance half-saturation', `${HOST.immuneHalfSaturation.toExponential(0)} CFU/mL`, HOST.immuneNote, true);
  push('Immunity maturation time', `${HOST.immuneRampHours} h`, HOST.immuneNote, true);
  push('Conjugation rate', `${HOST.conjugationRate.toExponential(0)} mL/cell/h`, srcName('conjugation'));
  push('Plasmid loss per division', HOST.plasmidLossPerDivision.toExponential(0), HOST.plasmidLossNote);
  push('Plasmid-bearing cells at start', HOST.plasmidSeedFraction.toExponential(0), HOST.plasmidSeedNote);
  push('Mutation rate per division', MECHANISMS[0].mutationRate.toExponential(0), srcName('drake1998'));

  rows.push({ group: 'Fitness cost of resistance (no drug)' });
  for (const m of MECHANISMS) {
    push(m.label, `${(m.fitnessCost * 100).toFixed(0)}%`, srcName(m.costSource));
  }

  $('paramTable').innerHTML = rows.map((r) => {
    if (r.group) return `<div class="param-group">${r.group}</div>`;
    return `<div class="param-row">
      <div class="param-name">${r.name}</div>
      <div class="param-value">${r.value}</div>
      <div class="param-source ${r.assumption ? 'assumption' : ''}">${r.source}</div>
    </div>`;
  }).join('');
}

function srcName(id) {
  const s = SOURCES[id];
  if (!s) return id;
  return `${s.authors.split(',')[0]}${s.year ? ' ' + s.year : ''}`;
}

function renderSources() {
  const order = [
    'gbd2019', 'who2019', 'drake1991', 'drake1998', 'drlica2001', 'drlica2007', 'melnyk2015',
    'balaban2004', 'andersson2014', 'gullberg2011', 'ciproPk', 'ciproCl', 'ciproLabel',
    'amoxPk', 'gentPk', 'gentLabel', 'eucast', 'conjugation', 'inVitroCost'
  ];
  $('sourceList').innerHTML = order.map((id) => {
    const s = SOURCES[id];
    if (!s) return '';
    return `<li>
      <a class="src-title" href="${s.url}" target="_blank" rel="noopener">${s.title}</a>
      — ${s.authors}${s.journal ? ', ' + s.journal : ''}${s.year ? ' (' + s.year + ')' : ''}.
      <span class="src-note">${s.note}</span>
    </li>`;
  }).join('');
}

/* ───────────────────────────── sharing ───────────────────────────── */

function encodeState() {
  const p = new URLSearchParams();
  p.set('drug', state.drugKey);
  p.set('dose', String(state.doseMg));
  p.set('interval', String(state.intervalH));
  p.set('days', String(state.durationD));
  p.set('adherence', String(Math.round(state.adherence * 100)));
  p.set('combo', state.comboKey);
  p.set('inoculum', String(state.inoculum));
  p.set('seed', String(state.seed));
  return p.toString();
}

function readHash() {
  const raw = location.hash.replace(/^#/, '');
  if (!raw || !raw.includes('drug=')) return;
  const p = new URLSearchParams(raw);
  if (DRUGS[p.get('drug')]) state.drugKey = p.get('drug');
  state.doseMg = clampNum(Number(p.get('dose')), 0, 4000, state.doseMg);
  state.intervalH = clampNum(Number(p.get('interval')), 4, 48, state.intervalH);
  state.durationD = clampNum(Number(p.get('days')), 1, 14, state.durationD);
  state.adherence = clampNum(Number(p.get('adherence')), 0, 100, 100) / 100;
  const combo = p.get('combo');
  state.comboKey = combo && (combo === 'none' || DRUGS[combo]) ? combo : 'none';
  state.inoculum = clampNum(Number(p.get('inoculum')), 1e4, 1e9, 1e7);
  state.seed = clampNum(Number(p.get('seed')), 1, 1e9, 4242);
  state.preset = null;
}

function clampNum(v, lo, hi, fallback) {
  if (!Number.isFinite(v)) return fallback;
  return Math.min(hi, Math.max(lo, v));
}

async function shareRun() {
  const url = `${location.origin}${location.pathname}#${encodeState()}`;
  try {
    await navigator.clipboard.writeText(url);
    flash($('shareBtn'), 'Link copied');
  } catch {
    window.prompt('Copy this link', url);
  }
}

function flash(btn, text) {
  const old = btn.textContent;
  btn.textContent = text;
  setTimeout(() => { btn.textContent = old; }, 1600);
}

function downloadCsv() {
  if (!result) return;
  const s = result.series;
  const header = ['hours', 'day', 'total_cfu_per_ml', 'active_cfu_per_ml', 'dormant_cfu_per_ml',
    'free_drug_mg_per_l', 'resistant_fraction', 'mean_mic_fold', ...GENOTYPES.map((g) => `frac_${g.label.replace(/[^a-z]+/gi, '_')}`)];
  const lines = [header.join(',')];
  for (let i = 0; i < s.timeH.length; i++) {
    lines.push([
      s.timeH[i].toFixed(2),
      (s.timeH[i] / 24).toFixed(3),
      s.total[i].toExponential(6),
      s.active[i].toExponential(6),
      s.dormant[i].toExponential(6),
      s.conc[i].toFixed(5),
      s.resistant[i].toFixed(5),
      s.micShift[i].toFixed(4),
      ...GENOTYPES.map((g) => (s.genotypes[g.index][i] || 0).toFixed(6))
    ].join(','));
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `breakpoint-${state.drugKey}-${state.doseMg}mg-${state.intervalH}h.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
  flash($('csvBtn'), 'Saved');
}

/* ───────────────────────────── wiring ───────────────────────────── */

function wire() {
  $('dose').addEventListener('input', (e) => {
    state.doseMg = Number(e.target.value);
    state.preset = null;
    syncPresetActive();
    $('doseOut').textContent = `${state.doseMg} mg`;
    computeAndRender(true);
  });
  $('duration').addEventListener('input', (e) => {
    state.durationD = Number(e.target.value);
    state.preset = null;
    syncPresetActive();
    $('durationOut').textContent = `${state.durationD} day${state.durationD > 1 ? 's' : ''}`;
    computeAndRender(true);
  });
  $('adherence').addEventListener('input', (e) => {
    state.adherence = Number(e.target.value) / 100;
    /* the slider reseeds the course; the foil then shows the doses the model actually
       gave, so pressing Run afterwards runs the same set it is showing */
    state.dosePattern = null;
    state.dosePattern = null;
    state.preset = null;
    syncPresetActive();
    $('adherenceOut').textContent = `${e.target.value}%`;
    computeAndRender(true);
  });
  $('inoculum').addEventListener('change', (e) => {
    state.inoculum = Number(e.target.value);
    state.preset = null;
    syncPresetActive();
    computeAndRender(true);
  });
  $('comboToggle').addEventListener('change', (e) => {
    state.comboKey = e.target.checked
      ? Object.keys(DRUGS).find((k) => k !== state.drugKey)
      : 'none';
    $('comboSeg').hidden = !e.target.checked;
    state.preset = null;
    syncPresetActive();
    syncControls();
    computeAndRender(true);
  });
  const tourStart = $('tourStart');
  if (tourStart) tourStart.addEventListener('click', () => showTour(0));
  const tourNext = $('tourNext');
  if (tourNext) tourNext.addEventListener('click', () => {
    if (tourStep >= TOUR.length - 1) endTour();
    else showTour(tourStep + 1);
  });
  const tourBack = $('tourBack');
  if (tourBack) tourBack.addEventListener('click', () => showTour(tourStep - 1));
  const tourEnd = $('tourEnd');
  if (tourEnd) tourEnd.addEventListener('click', endTour);
  document.querySelectorAll('.bench-tab').forEach((t) => {
    t.addEventListener('click', () => setTab(t.dataset.tab));
  });
  /* the fixed Run bar belongs to the lab: on a phone it was floating over the hero
     before the lab was ever reached */
  const labSection = document.getElementById('lab');
  if (labSection && 'IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      for (const e of entries) document.body.classList.toggle('in-lab', e.isIntersecting);
    }, { rootMargin: '-15% 0px -20% 0px' }).observe(labSection);
  }
  wireHeroControls();
  syncHeroControls();
  sizeCanvases();
  /* sizing a canvas resets its backing store, so everything drawn before this point is
     gone: the first cold paint has to happen after the sizes are set, or the default tab
     loads as an empty plot until something else triggers a redraw */
  if (result) renderAll(playhead);
  $('playBtn').addEventListener('click', play);
  $('replayBtn').addEventListener('click', play);
  $('resetBtn').addEventListener('click', () => {
    const p = PRESETS.find((x) => x.id === 'standard');
    applyPreset(p);
  });
  $('shareBtn').addEventListener('click', shareRun);
  $('waveReset').addEventListener('click', () => wave && wave.resetView());
  /* the surface only shows a travelling ridge under a course that selects for one;
     this puts the reader on such a course in one click instead of asking them to find it */
  const waveMove = $('waveMove');
  if (waveMove) waveMove.addEventListener('click', () => {
    const p = PRESETS.find((x) => x.id === 'plasmid');
    if (p) applyPreset(p);
    updateWaveNote();
  });
  $('dishReplay').addEventListener('click', () => dish3d && dish3d.replay());
  $('dishHeight').addEventListener('click', () => {
    if (!dish3d) return;
    const next = dish3d.isFlat();
    dish3d.setFlat(!next);

    $('dishHeight').textContent = next ? 'Flat view' : 'Show height';
  });
  $('dishReset').addEventListener('click', () => {
    if (dish3d) dish3d.resetView();
  });
  const side = $('dishSide');
  if (side) side.addEventListener('click', () => {
    if (dish3d) dish3d.setView({ yaw: -1.28, pitch: 0.16, distance: 4.4 });
  });
  const waveSide = $('waveSide');
  if (waveSide) waveSide.addEventListener('click', () => {
    if (wave) wave.setView({ yaw: -0.06, pitch: 0.14, distance: 6.4, targetY: 0.4 });
  });
  const waveTop = $('waveTop');
  if (waveTop) waveTop.addEventListener('click', () => {
    if (wave) wave.setView({ yaw: -0.02, pitch: 1.12, distance: 6.0, targetY: 0.3 });
  });
  const cardClose = $('cellCardClose');
  if (cardClose) cardClose.addEventListener('click', () => { $('cellCard').hidden = true; });
  const cardSeed = $('cellCardSeed');
  if (cardSeed) cardSeed.addEventListener('click', () => {
    const card = $('cellCard');
    if (!card || card.hidden || !spatial) return;
    const col = Number(card.dataset.col);
    const row = Number(card.dataset.row);
    const tH = spatial.times[Math.max(0, Math.min(spatial.times.length - 1, (dish3d && dish3d.frameIndex) || 0))] || 0;
    scheduleSpatial({ seedEvent: { col, row, tH, amount: 2e5, mask: 7 } }, tH);
    card.hidden = true;
    setTimeout(() => { if (dish3d) dish3d.replay(); }, 260);
  });
  $('dishSeedRim').addEventListener('click', () => {
    if (!spatial) return;
    /* col 17 is the 4x band: the zone map is floor(col/42*6), so col 10 was zone 1 (1x) */
    scheduleSpatial({ seedEvent: { col: 17, row: 10, tH: 0, amount: 2e5, mask: 7 } }, 0);
  });
  $('dishSeedCentre').addEventListener('click', () => {
    if (!spatial) return;
    scheduleSpatial({ seedEvent: { col: 39, row: 10, tH: 0, amount: 2e5, mask: 7 } }, 0);
  });
  $('csvBtn').addEventListener('click', downloadCsv);

  // hover on the population chart
  const pop = $('chartPop');
  /* a phone never fires mousemove, so the same reader was dead on touch */
  const popMove = (e) => {
    const rect = pop.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const b = { l: 52, r: 16 };
    const frac = (x - b.l) / (rect.width - b.l - b.r);
    if (frac < 0 || frac > 1) { hoverIndex = null; }
    else hoverIndex = Math.round(frac * (result.series.timeH.length - 1));
    renderAll(playhead);
  };
  pop.addEventListener('mousemove', popMove);
  pop.addEventListener('pointermove', popMove);
  pop.addEventListener('pointerdown', popMove);
  pop.addEventListener('mouseleave', () => { hoverIndex = null; renderAll(playhead); });

  // landscape hover
  const lc = $('chartLandscape');
  const lcMove = (e) => {
    if (!landscape || landscapeBusy) return;
    const rect = lc.getBoundingClientRect();
    const padL = 58;
    const padR = 10;
    const padT = 10;
    const padB = 34;
    const cw = (rect.width - padL - padR) / LANDSCAPE_DOSES.length;
    const ch = (300 - padT - padB) / LANDSCAPE_INTERVALS.length;
    const c = Math.floor((e.clientX - rect.left - padL) / cw);
    const r = Math.floor((e.clientY - rect.top - padT) / ch);
    if (c < 0 || r < 0 || c >= LANDSCAPE_DOSES.length || r >= LANDSCAPE_INTERVALS.length) {
      hoveredCell = null;
      $('landscapeTip').hidden = true;
      $('landscapeApply').disabled = true;
      return;
    }
    const cell = landscape.cells.find((x) => x.doseMg === LANDSCAPE_DOSES[c] && x.intervalH === LANDSCAPE_INTERVALS[r]);
    hoveredCell = cell || null;
    if (cell) {
      const tip = $('landscapeTip');
      tip.hidden = false;
      tip.style.left = `${padL + c * cw + cw / 2}px`;
      tip.style.top = `${padT + r * ch}px`;
      tip.textContent = `${cell.doseMg} mg q${cell.intervalH}h · ${cell.endState.label.toLowerCase()} · ${(cell.finalRes * 100).toFixed(1)}% resistant`;
      $('landscapeApply').disabled = false;
      $('landscapeNote').textContent = `${cell.doseMg} mg every ${cell.intervalH} h: peak concentration ${cell.cmax.toFixed(2)} mg/L, ${cell.endState.label.toLowerCase()}, ${(cell.finalRes * 100).toFixed(1)}% resistant at day 14.`;
    }
  };
  lc.addEventListener('mousemove', lcMove);
  lc.addEventListener('pointermove', lcMove);
  lc.addEventListener('pointerdown', lcMove);
  lc.addEventListener('mouseleave', () => {
    $('landscapeTip').hidden = true;
    $('landscapeApply').disabled = true;
    hoveredCell = null;
    updateLandscapeNote();
  });
  $('landscapeApply').addEventListener('click', () => {
    if (!hoveredCell) return;
    state.doseMg = hoveredCell.doseMg;
    state.intervalH = hoveredCell.intervalH;
    state.preset = null;
    syncPresetActive();
    syncControls();
    computeAndRender(true);
    setTab('pop');
  });

  window.addEventListener('resize', () => {
    sizeCanvases();
    if (result) renderAll(playhead);
    if (landscape) drawLandscape();
  });
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/* ───────────────────────────── init ───────────────────────────── */

function init() {
  boot();
  readHash();
  buildPresets();
  buildDrugSeg();
  syncControls();
  dish = createDish($('dish'), { count: 1400 });
  /* dark ground: the surface is the anchor of its section, and a lit surface on a dark
     field is the one place on the page where the third dimension carries the eye */
  wave = createWave($('waveCanvas'), { dark: true });
  /* the plate keeps the camera it was framed with. What moves is the camera's vertical
     anchor: the drawn object is 0.1175 of the canvas width above the horizon and 0.2770
     below it, so the anchor that centres it in the band under the HUD is solved from the
     canvas and the HUD, at every width, instead of being a fraction tuned for one size. */
  dish3d = createDish3D($('dishCanvas'), { onFrame: onDishFrame });
  /* the plate is drawn 0.1175 of the canvas width above the horizon and 0.2770 below it at
     this camera, so one anchor puts it in the band that is left under the HUD, at any size */
  const dishAnchor = () => {
    const c = $('dishCanvas');
    if (!c || !dish3d || !dish3d.setVy) return;
    const w = c.offsetWidth, h = c.offsetHeight;
    if (!w || !h) return;
    const hud = document.querySelector('.dish3d-hud');
    const top = (hud ? hud.offsetHeight : 0) + 12;
    const bot = h - 14;
    const vy = ((top + 0.1175 * w) + (bot - 0.2770 * w)) / 2 / h;
    dish3d.setVy(Math.max(0.2, Math.min(0.9, vy)));
  };
  dishAnchor();
  addEventListener('resize', dishAnchor);

  /* the hero plate: the same object, small, already lit and turning, so the first second
     of the page is dimensional rather than typographic */
  if ($('heroPlate')) {
    heroPlate = createDish3D($('heroPlate'), {
      yaw: -0.62, pitch: 0.46, distance: 3.15, fov: 0.98, vy: 0.58, autoSpin: 0.45, fps: 30,
      /* at this size the axis labels and the scale bar are noise, not information */
      scaleBar: false, showZoneLabels: false,
      /* the object owns the frame: it floats on the dark ground instead of sitting in a
         cream box, lit from one side */
      bgTop: '#11171d', bgBot: '#070a0e', fogColor: [10, 14, 19], floorGrid: false, pool: false,
      /* the hero is 510 px wide on a dark ground: the fog pass costs about 1,800 quads of
         colour mixing a frame and the far edge it softens is a few pixels of a small
         object, so the hero draws without it */
      fog: false
    });
    /* fit the object's bounding box into the card with five percent of the frame as margin,
       rather than a radius guess that let the pale end run off the right edge mid-terrace.
       The box is the plate itself plus the tallest colony the renderer can draw on it. */
    const fitHero = () => {
      if (heroPlate && heroPlate.fitBox) {
        heroPlate.fitBox({ x0: -1.5, x1: 1.5, y0: -0.16, y1: 0.80, z0: -0.725, z1: 0.725 }, 0.05);
      }
    };
    fitHero();
    requestAnimationFrame(fitHero);
    setTimeout(fitHero, 300);
    window.addEventListener('resize', fitHero);
  }
  /* clicking the plate drops a fully resistant colony at that spot. The renderer had
     the handler and the setter; nothing ever subscribed, so the copy was a promise the
     page did not keep. */
  dish3d.onPick(({ col, row }) => showCellReadout(col, row));
  dish3d.onSeed(({ col, row, tH }) => {
    scheduleSpatial({ seedEvent: { col, row, tH, amount: 2e5, mask: 7 } }, 0);
    /* then let it grow: a colony that appears and never moves reads as a bug */
    setTimeout(() => { if (dish3d) dish3d.replay(); }, 260);
  });
  let cell3d = null;
  diveDish = createDish3DStair($('diveDish'), {
    dark: true, bgTop: '#0a0f14', bgBot: '#0a0f14', fogColor: [10, 15, 20], floorGrid: false, pool: false
  });
  if ($('colonyCanvas')) createColony3D($('colonyCanvas'), { dark: true });
  const fitPlates = () => {
    /* the plate is 3.0 by 1.45 world units, so its radius is about 1.67: fitting that to
       90% of the container keeps the whole staircase inside the frame at any size */
    if (diveDish && diveDish.fit) diveDish.fit(1.67, 1.18);
  };
  fitPlates();
  window.addEventListener('resize', fitPlates);
  if ($('cellCanvas')) cell3d = createCell3D($('cellCanvas'));
  diveSim = simulatePlate({ drugKey: state.drugKey, seed: state.seed });
  diveDish.setSim(diveSim);
  dive = createDive({
    dish: diveDish,
    /* the hero's second button loads the course that tells the story, by clicking the
       preset itself so there is one code path for "apply this course" */
    onGaps: () => {
      /* stand the cold-load guard down first: the preset click renders, and a render that
         still believes nothing has been run writes the placeholder instead of the verdict */
      cold = false;
      const b = document.querySelector('.preset[data-preset="gaps"]');
      if (b) b.click();
    },
    onRun: (r) => {
      /* the reader pressed Run: that is a run, so the cold-load guard stands down here.
         The initial compute at the bottom of this function does not come through onRun,
         so a cold load still reads "Nothing has been run yet." */
      cold = false;
      state.durationD = Math.max(1, Math.min(14, r.days));
      state.adherence = r.adherence;
      /* the pressed blisters are the schedule: which doses were left in the foil is what
         the run has to model, not a probability that happens to have the same average */
      state.dosePattern = Array.isArray(r.taken) ? r.taken : null;
      state.preset = null;
      syncPresetActive();
      syncControls();
      computeAndRender(true);
    }
  });

  /* the page opens on the foil as it ships: eight of fifteen taken, and that is the run
     it shows, so the object and the chart describe the same course from the first frame */
  if (dive) {
    const r0 = dive.regimen();
    if (r0 && Array.isArray(r0.taken)) state.dosePattern = r0.taken.slice();
  }
  /* the first scroll is the first thing a reader does, and it was landing on cold
     canvases: warm every heavy surface while the browser is idle */
  /* warming used to be one task on a 1200 ms idle timeout: the reader can reach the dive
     in under a second, so the whole of it landed in the same frame as their first scroll
     and produced a 190 ms long task. It is now four tasks, each of which the browser can
     paint around, and it starts after the first paint rather than waiting for idle. */
  const warmSteps = [
    () => renderAll(playhead),
    () => drawLandscape(),
    () => { if (wave) wave.setResult(result); },
    () => { if (diveDish && diveDish.setSim) diveDish.setSim(diveSim); }
  ];
  let warmIdx = 0;
  const warmNext = () => {
    if (warmIdx >= warmSteps.length) return;
    try { warmSteps[warmIdx++](); } catch (e) { /* warming is best effort */ }
    if (warmIdx < warmSteps.length) {
      if ('requestIdleCallback' in window) requestIdleCallback(warmNext, { timeout: 200 });
      else setTimeout(warmNext, 80);
    }
  };
  requestAnimationFrame(() => setTimeout(warmNext, 50));

  computeAndRender(true);
  /* open on the finished default course, not on an empty frame: the reader should see
     what the thing does before pressing anything, and Run replays it from day zero */
  if (result) renderAll(1);
  const empty0 = $('stageEmpty');
  if (empty0 && result) empty0.hidden = true;
  renderValidation();
  renderParams();
  renderSources();
  landscapeLegend();
  wire();


}

document.addEventListener('DOMContentLoaded', init);
