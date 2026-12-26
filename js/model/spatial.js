/**
 * The plate.
 *
 * A MEGA-plate style experiment: one rectangular plate with a static staircase of
 * antibiotic concentration along its length, seeded with a susceptible population
 * at the low end. Nothing here is animated by a dosing schedule; the gradient is
 * fixed and the bacteria have to solve it.
 *
 * It uses the same genotypes, MIC multipliers, fitness costs, mutation rate and
 * conjugation rate as the in-host engine. The difference is the space: growth is
 * local, drug concentration depends on where a cell is, and cells can spread into
 * a neighbouring cell when they get dense. That is what turns selection into a
 * front you can watch climb.
 *
 * This is a separate model from the validated in-host engine, and its limits are
 * stated in the interface.
 */

import { DRUGS, HOST, MECHANISMS, genotypeMic, genotypeCost } from './params.js';
import { makeRandom } from './pk.js';

export const ZONES = [0, 1, 4, 16, 64, 256]; // drug concentration in multiples of the wild-type MIC
const COLS = 42;
const ROWS = 20;
const CELLS = COLS * ROWS;
const GENO = 8;
const DT = 0.25;          // hours per step
const SNAPSHOT_H = 6;     // hours between stored frames
const HORIZON_H = 12 * 24;
const SPREAD_PER_H = 0.09;

/* The plate is 1153 time steps of an 840-cell grid, about 165 ms of arithmetic, and it
   used to be one uninterruptible task 80 ms after the page went interactive: exactly the
   moment a reader starts scrolling. plateRun is the same loop as a resumable generator, so
   the page can take it in ~14 ms slices and paint between them; simulatePlate drains it in
   one go for every caller that wants the finished plate. Same arithmetic, same order of
   operations, same numbers. */
const PLATE_SLICE_STEPS = 96;

export function* plateRun(cfg = {}) {
  const drug = DRUGS[cfg.drugKey] || DRUGS.ciprofloxacin;
  const seed = cfg.seed ?? 4242;
  const random = makeRandom(seed);
  const seedEvent = cfg.seedEvent || null; // { col, row, tH, mask, amount }

  const mic = new Float64Array(GENO);
  const gmax = new Float64Array(GENO);
  const fold = new Float64Array(GENO);
  for (let g = 0; g < GENO; g++) {
    mic[g] = genotypeMic(drug, g);
    gmax[g] = HOST.growthRatePerH * (1 - genotypeCost(g));
    fold[g] = mic[g] / drug.mic0;
  }
  const ec50 = new Float64Array(GENO);
  for (let g = 0; g < GENO; g++) ec50[g] = mic[g] * drug.ec50Ratio;

  // static concentration: a staircase along the plate, or a radial gradient for
  // the round dish in the scale ladder.
  const radial = cfg.mode === 'radial';
  const zoneOf = new Uint8Array(COLS);
  const concOf = new Float32Array(COLS);
  const cellZone = new Uint8Array(CELLS);
  const cellConc = new Float32Array(CELLS);
  const inside = new Uint8Array(CELLS);
  const RADIAL_STEPS = [0, 0.5, 1, 2, 4, 8, 16, 32];

  if (radial) {
    const cx = (COLS - 1) / 2;
    const cy = (ROWS - 1) / 2;
    const R = Math.min(cx, cy);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const c = y * COLS + x;
        const dx = (x - cx) / R;
        const dy = (y - cy) / R;
        const r = Math.sqrt(dx * dx + dy * dy);
        inside[c] = r <= 1 ? 1 : 0;
        // 32x at the centre, falling geometrically to zero at the rim
        const level = Math.max(0, Math.min(RADIAL_STEPS.length - 1,
          Math.round((1 - r) * (RADIAL_STEPS.length - 1))));
        cellZone[c] = level;
        cellConc[c] = RADIAL_STEPS[level] * drug.mic0;
      }
    }
  } else {
    for (let x = 0; x < COLS; x++) {
      const z = Math.min(ZONES.length - 1, Math.floor((x / COLS) * ZONES.length));
      zoneOf[x] = z;
      concOf[x] = ZONES[z] * drug.mic0;
    }
  }

  const concAt = (c, x) => (radial ? cellConc[c] : concOf[x]);
  const zoneAt = (c, x) => (radial ? cellZone[c] : zoneOf[x]);

  const K_CELL = HOST.carryingCapacity / CELLS;
  const inocPerCell = HOST.inoculum / CELLS;

  const Ns = new Float64Array(CELLS * GENO);
  /* dormant cells are tracked per genotype, not per site: a resistant persister that
     wakes as a susceptible cell would silently undo resistance in the plate */
  const Ds = new Float64Array(CELLS * GENO);

  // seed the low-drug end only
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const c = y * COLS + x;
      if (radial) {
        if (!inside[c]) continue;
        if (cellConc[c] > drug.mic0 * 2) continue; // start where the drug is low
      } else if (zoneOf[x] > 1) continue;
      /* the plate is chromosomal only. A seeded plasmid donor made every drug finish the
         plate in the same place (64x, 64x, 16x at roughly 80% resistant), which contradicted
         the page's own claim that the course decides the outcome. Conjugation stays explained
         on the Mechanism page and can still be run in the lab from the plasmid preset. */
      const plateSeed = cfg.platePlasmidSeed ?? 0;
      Ns[c * GENO] = inocPerCell * (1 - plateSeed);
      Ns[c * GENO + 4] = inocPerCell * plateSeed;
    }
  }

  const steps = Math.round(HORIZON_H / DT);
  const snapshotEvery = Math.max(1, Math.round(SNAPSHOT_H / DT));
  const frames = [];
  const times = [];
  const dN = new Float64Array(CELLS * GENO);
  let seeded = false;

  /* the setup above is its own ~30 ms; give it back to the page before the first slice */
  yield;

  for (let step = 0; step <= steps; step++) {
    if (step > 0 && step % PLATE_SLICE_STEPS === 0) yield;
    const t = step * DT;

    if (seedEvent && !seeded && t >= (seedEvent.tH ?? 0)) {
      seeded = true;
      const c = (seedEvent.row ?? Math.floor(ROWS / 2)) * COLS + (seedEvent.col ?? 8);
      Ns[c * GENO + (seedEvent.mask ?? 7)] += seedEvent.amount ?? 2e5;
    }

    if (step % snapshotEvery === 0) {
      times.push(t);
      frames.push(radial
        ? snapshotRadial(Ns, Ds, cellConc, cellZone, inside, mic, drug.mic0)
        : snapshot(Ns, Ds, concOf, zoneOf, mic, drug.mic0));
    }
    if (step === steps) break;

    dN.fill(0);

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const c = y * COLS + x;
        const base = c * GENO;
        let total = 0;
        for (let g = 0; g < GENO; g++) total += Ns[base + g] + Ds[base + g];
        if (radial && !inside[c]) continue;
        const crowding = Math.max(0, 1 - total / K_CELL);
        const conc = concAt(c, x);
        const cHill = Math.pow(Math.max(conc, 0), drug.hill);

        for (let g = 0; g < GENO; g++) {
          const n = Ns[base + g];
          if (n <= 0) continue;
          const growth = gmax[g] * crowding * n;
          const kill = (drug.kmax * cHill) / (Math.pow(ec50[g], drug.hill) + cHill);
          dN[base + g] += (growth - kill * n) * DT;

          for (let b = 1; b <= 2; b++) {
            if (g & b) continue;
            const flow = growth * MECHANISMS[b - 1].mutationRate;
            dN[base + g] -= flow * DT;
            dN[base + (g | b)] += flow * DT;
          }
          if (g & 4) {
            const loss = growth * HOST.plasmidLossPerDivision;
            dN[base + g] -= loss * DT;
            dN[base + (g & ~4)] += loss * DT;
          }
          const switchFlow = HOST.persisterFraction * growth;
          dN[base + g] -= switchFlow * DT;
          Ds[base + g] += switchFlow * DT;
        }

        // conjugation to the four neighbours
        let donors = 0;
        for (let g = 0; g < GENO; g++) if (g & 4) donors += Ns[base + g];
        const neighbours = [
          x > 0 ? c - 1 : -1,
          x < COLS - 1 ? c + 1 : -1,
          y > 0 ? c - COLS : -1,
          y < ROWS - 1 ? c + COLS : -1
        ];
        if (donors > 0) {
          for (const nb of neighbours) {
            if (nb < 0) continue;
            const nbase = nb * GENO;
            for (let g = 0; g < GENO; g++) {
              if (g & 4) continue;
              /* donors and recipients are densities per mL, and conjugationRate is in
                 mL per cell per hour, so the product is already a density rate: no site
                 volume is needed here. At realistic densities this term is small, and it
                 only runs at all when a plasmid-bearing genotype is seeded. */
              const flow = HOST.conjugationRate * donors * Ns[nbase + g] * DT;
              if (flow <= 0) continue;
              dN[nbase + g] -= flow;
              dN[nbase + (g | 4)] += flow;
            }
          }
        }

        // spread into neighbours when the cell is crowded: this is the front
        const occupancy = total / K_CELL;
        if (occupancy > 0.35) {
          for (const nb of neighbours) {
            if (nb < 0) continue;
            const nbase = nb * GENO;
            for (let g = 0; g < GENO; g++) {
              const flow = Ns[base + g] * SPREAD_PER_H * occupancy * DT * 0.25;
              if (flow <= 0) continue;
              dN[base + g] -= flow;
              dN[nbase + g] += flow;
            }
          }
        }

        for (let g = 0; g < GENO; g++) {
          if (Ds[base + g] <= 0) continue;
          const wake = Ds[base + g] * HOST.resuscitationPerH * DT;
          Ds[base + g] -= wake;
          dN[base + g] += wake;
        }
      }
    }

    for (let k = 0; k < CELLS * GENO; k++) Ns[k] = Math.max(0, Ns[k] + dN[k]);
  }

  return { COLS, ROWS, CELLS, ZONES, zoneOf, concOf, cellZone, cellConc, inside, radial, times, frames, drug, mic, fold, cfg };
}

export function simulatePlate(cfg = {}) {
  const run = plateRun(cfg);
  let step = run.next();
  while (!step.done) step = run.next();
  return step.value;
}

function snapshot(Ns, Ds, concOf, zoneOf, mic, mic0) {
  const density = new Float32Array(CELLS);
  const resistant = new Float32Array(CELLS);
  const dominant = new Uint8Array(CELLS);
  const meanFold = new Float32Array(CELLS);
  const dormant = new Float32Array(CELLS);

  for (let c = 0; c < CELLS; c++) {
    const base = c * 8;
    let total = 0;
    let res = 0;
    let weighted = 0;
    let best = 0;
    let bestVal = -1;
    for (let g = 0; g < 8; g++) {
      const v = Ns[base + g];
      total += v;
      if (v > bestVal) { bestVal = v; best = g; }
      const fold = mic[g] / mic0;
      if (fold >= 8) res += v;
      weighted += v * fold;
    }
    let dTot = 0;
    for (let g = 0; g < 8; g++) dTot += Ds[base + g];
    density[c] = total + dTot;
    resistant[c] = total > 0 ? res / total : 0;
    dominant[c] = best;
    meanFold[c] = total > 0 ? weighted / total : 1;
    dormant[c] = (total + dTot) > 0 ? dTot / (total + dTot) : 0;
  }
  return { density, resistant, dominant, meanFold, dormant, conc: concOf, zone: zoneOf };
}

function snapshotRadial(Ns, Ds, cellConc, cellZone, inside, mic, mic0) {
  const density = new Float32Array(CELLS);
  const resistant = new Float32Array(CELLS);
  const dominant = new Uint8Array(CELLS);
  const meanFold = new Float32Array(CELLS);
  for (let c = 0; c < CELLS; c++) {
    if (!inside[c]) continue;
    const base = c * 8;
    let total = 0;
    let res = 0;
    let weighted = 0;
    let best = 0;
    let bestVal = -1;
    for (let g = 0; g < 8; g++) {
      const v = Ns[base + g];
      total += v;
      if (v > bestVal) { bestVal = v; best = g; }
      const fold = mic[g] / mic0;
      if (fold >= 8) res += v;
      weighted += v * fold;
    }
    let dTot = 0;
    for (let g = 0; g < 8; g++) dTot += Ds[base + g];
    density[c] = total + dTot;
    resistant[c] = total > 0 ? res / total : 0;
    dominant[c] = best;
    meanFold[c] = total > 0 ? weighted / total : 1;
  }
  return { density, resistant, dominant, meanFold, conc: cellConc, zone: cellZone, dormant: new Float32Array(CELLS) };
}

/** Which terrace the population has reached, and how far it can go. */
export function plateSummary(sim) {
  const last = sim.frames[sim.frames.length - 1];
  /* measured against the seeded plate, not against a flat threshold: the seeded columns
     pass 1e4 from the first frame, so a flat test can only ever report the seed band */
  const first = sim.frames[0];
  let seedBand = 0;
  for (let x = 0; x < sim.COLS; x++) {
    let baseDensity = 0;
    for (let y = 0; y < sim.ROWS; y++) baseDensity += first.density[y * sim.COLS + x];
    if (baseDensity > 1e4) seedBand = Math.max(seedBand, sim.zoneOf[x]);
  }
  let front = seedBand;
  let advanced = false;
  for (let x = 0; x < sim.COLS; x++) {
    let colDensity = 0;
    let baseDensity = 0;
    for (let y = 0; y < sim.ROWS; y++) {
      colDensity += last.density[y * sim.COLS + x];
      baseDensity += first.density[y * sim.COLS + x];
    }
    if (colDensity > Math.max(1e4, baseDensity * 10) && sim.zoneOf[x] > seedBand) {
      advanced = true;
      front = Math.max(front, sim.zoneOf[x]);
    }
  }
  let total = 0;
  let res = 0;
  let maxFold = 1;
  for (let c = 0; c < sim.CELLS; c++) {
    total += last.density[c];
    res += last.density[c] * last.resistant[c];
    if (last.density[c] > 1e3) maxFold = Math.max(maxFold, last.meanFold[c]);
  }
  return {
    frontZone: front,
    advanced,
    frontLabel: advanced ? `${ZONES[front]}× MIC` : 'no advance past the seeded step',
    total,
    resistantFraction: total > 0 ? res / total : 0,
    maxFold
  };
}
