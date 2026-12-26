/**
 * The in-host evolution engine.
 *
 * State: eight genotypes (every combination of the three resistance mechanisms)
 * each split into an active and a dormant (persister) pool. Growth is logistic
 * against a carrying capacity; drug killing follows a Hill function whose EC50 is
 * tied to that genotype's MIC, so resistance is expressed as a rightward shift of
 * the same dose-response curve rather than as a special case.
 *
 * Everything runs on typed arrays with a fixed 0.01 h step, which keeps a 14-day
 * course under about 40 ms in the browser and lets the interface run a whole
 * dose-response sweep while the user drags a slider.
 */

import { DRUGS, HOST, SIM, GENOTYPES, MECHANISMS, genotypeMic, genotypeCost } from './params.js';
import { concentrationAt, buildSchedule, makeRandom, pkSummary } from './pk.js';

const N_GENO = 8;
const SAMPLE_H = 0.05;
const MUTATION_RATE = { 1: MECHANISMS[0].mutationRate, 2: MECHANISMS[1].mutationRate };

export function simulate(cfg = {}) {
  const drug = DRUGS[cfg.drugKey] || DRUGS.ciprofloxacin;
  const comboDrug = cfg.comboKey && cfg.comboKey !== 'none' ? DRUGS[cfg.comboKey] : null;
  const doseMg = cfg.doseMg ?? drug.doseMg;
  const intervalH = cfg.intervalH ?? drug.intervalH;
  const durationD = cfg.durationD ?? drug.durationD;
  const adherence = clamp(cfg.adherence ?? 1, 0, 1);
  const horizonDays = cfg.horizonDays ?? SIM.horizonDays;
  const inoculum = cfg.inoculum ?? HOST.inoculum;
  const seed = cfg.seed ?? 12345;

  const random = makeRandom(seed);
  const pattern = Array.isArray(cfg.dosePattern) && cfg.dosePattern.length ? cfg.dosePattern : null;
  const schedule = buildSchedule({ intervalH, durationD, adherence, random, pattern });
  const comboDose = cfg.comboDoseMg ?? (comboDrug ? comboDrug.doseMg : 0);
  const comboInterval = cfg.comboIntervalH ?? (comboDrug ? comboDrug.intervalH : 24);
  const comboSchedule = comboDrug
    ? buildSchedule({ intervalH: comboInterval, durationD, adherence, random, pattern })
    : [];

  const dt = SIM.dtHours;
  const totalHours = horizonDays * 24;
  const steps = Math.round(totalHours / dt);
  const sampleEvery = Math.max(1, Math.round(SAMPLE_H / dt));

  // Per-genotype constants.
  const mic = new Float64Array(N_GENO);
  const comboMic = new Float64Array(N_GENO);
  const fold = new Float64Array(N_GENO);
  const gmax = new Float64Array(N_GENO);
  for (const g of GENOTYPES) {
    mic[g.index] = genotypeMic(drug, g.mask);
    comboMic[g.index] = comboDrug ? genotypeMic(comboDrug, g.mask) : Infinity;
    fold[g.index] = mic[g.index] / drug.mic0;
    gmax[g.index] = HOST.growthRatePerH * (1 - genotypeCost(g.mask));
  }

  const ec50 = new Float64Array(N_GENO);
  const comboEc50 = new Float64Array(N_GENO);
  for (let i = 0; i < N_GENO; i++) {
    ec50[i] = mic[i] * drug.ec50Ratio;
    comboEc50[i] = comboDrug ? comboMic[i] * comboDrug.ec50Ratio : Infinity;
  }

  const N = new Float64Array(N_GENO); // active cells
  const D = new Float64Array(N_GENO); // dormant cells
  const dN = new Float64Array(N_GENO);
  const dD = new Float64Array(N_GENO);
  const plasmidSeed = cfg.plasmidSeed ?? HOST.plasmidSeedFraction;
  N[0] = inoculum * (1 - plasmidSeed);
  N[4] = inoculum * plasmidSeed;

  const capacity = HOST.carryingCapacity;

  const out = {
    timeH: [],
    total: [],
    active: [],
    dormant: [],
    conc: [],
    comboConc: [],
    resistant: [],
    micShift: [],
    genotypes: Array.from({ length: N_GENO }, () => [])
  };

  let peakTotal = inoculum;
  let peakResistantFraction = 0;
  let resistanceFirstSeenH = null;
  let clearanceH = null;
  let relapseH = null;

  for (let step = 0; step <= steps; step++) {
    const t = step * dt;
    const conc = concentrationAt(drug, schedule, doseMg, t);
    const comboConc = comboDrug ? concentrationAt(comboDrug, comboSchedule, comboDose, t) : 0;

    let active = 0;
    let dormant = 0;
    let resistantActive = 0;
    for (let i = 0; i < N_GENO; i++) {
      active += N[i];
      dormant += D[i];
      if (fold[i] >= 8) resistantActive += N[i];
    }
    const total = active + dormant;

    if (step % sampleEvery === 0) {
      out.timeH.push(t);
      out.total.push(total);
      out.active.push(active);
      out.dormant.push(dormant);
      out.conc.push(conc);
      out.comboConc.push(comboConc);
      out.resistant.push(active > 0 ? resistantActive / active : 0);
      out.micShift.push(weightedMeanFold(N, fold));
      for (let i = 0; i < N_GENO; i++) out.genotypes[i].push(total > 0 ? N[i] / Math.max(active, 1e-12) : 0);
    }

    if (total > peakTotal) peakTotal = total;
    const frac = active > 0 ? resistantActive / active : 0;
    if (frac > peakResistantFraction) peakResistantFraction = frac;
    if (resistanceFirstSeenH === null && resistantActive > Math.max(1, active * 1e-4)) resistanceFirstSeenH = t;
    if (clearanceH === null && active < SIM.clearanceThreshold) clearanceH = t;
    if (clearanceH !== null && relapseH === null && t > clearanceH && active > 1e5) relapseH = t;

    if (step === steps) break;

    // --- growth, killing, mutation, transfer ---------------------------------
    const crowding = Math.max(0, 1 - total / capacity);
    dN.fill(0);
    dD.fill(0);

    const c1 = Math.pow(Math.max(conc, 0), drug.hill);
    const c2 = comboDrug ? Math.pow(Math.max(comboConc, 0), comboDrug.hill) : 0;

    const immune = immuneRate(total, t);

    for (let i = 0; i < N_GENO; i++) {
      if (N[i] <= 0) continue;
      const growthPerCell = gmax[i] * crowding; // per hour
      const kill1 = (drug.kmax * c1) / (Math.pow(ec50[i], drug.hill) + c1);
      const kill2 = comboDrug ? (comboDrug.kmax * c2) / (Math.pow(comboEc50[i], comboDrug.hill) + c2) : 0;
      const kill = kill1 + kill2 + immune;
      const growth = growthPerCell * N[i];
      const deaths = kill * N[i];
      dN[i] += (growth - deaths) * dt;

      // Persister formation from dividing cells.
      const switchFlow = HOST.persisterFraction * growth;
      dN[i] -= switchFlow * dt;
      dD[i] += switchFlow * dt;

      // Mutation to a chromosomal resistance allele, per cell division.
      for (let b = 1; b <= 2; b++) {
        if (i & b) continue;
        const rate = MUTATION_RATE[b];
        const flow = growth * rate;
        dN[i] -= flow * dt;
        dN[i | b] += flow * dt;
      }

      // Plasmid loss at division.
      if (i & 4) {
        const loss = growth * HOST.plasmidLossPerDivision;
        dN[i] -= loss * dt;
        dN[i & ~4] += loss * dt;
      }
    }

    // Conjugation: plasmid-bearing donors x plasmid-free recipients.
    let donors = 0;
    let recipients = 0;
    for (let i = 0; i < N_GENO; i++) {
      if (i & 4) donors += N[i];
      else recipients += N[i];
    }
    if (donors > 0 && recipients > 0) {
      const transferPerRecipient = HOST.conjugationRate * donors; // per hour
      for (let i = 0; i < N_GENO; i++) {
        if (i & 4) continue;
        if (N[i] <= 0) continue;
        const flow = N[i] * transferPerRecipient;
        dN[i] -= flow * dt;
        dN[i | 4] += flow * dt;
      }
    }

    // Resuscitation of dormant cells.
    for (let i = 0; i < N_GENO; i++) {
      if (D[i] <= 0) continue;
      const wake = D[i] * HOST.resuscitationPerH;
      dD[i] -= wake * dt;
      dN[i] += wake * dt;
    }

    for (let i = 0; i < N_GENO; i++) {
      N[i] = Math.max(0, N[i] + dN[i]);
      D[i] = Math.max(0, D[i] + dD[i]);
    }
  }

  // PK/PD indices for the primary drug.
  const mpc = drug.mic0 * drug.mpcRatio;
  const pk = pkSummary(drug, schedule, doseMg, { mic: drug.mic0, mpc, courseH: durationD * 24 });
  const aucOverMic = pk.auc24 / drug.mic0;
  const aucOverMpc = pk.auc24 / mpc;

  const finalTotal = out.total[out.total.length - 1];
  const finalResistant = out.resistant[out.resistant.length - 1];
  const endState = classify({ finalTotal, finalActive: out.active[out.active.length - 1], clearanceH, relapseH, peakTotal });

  return {
    config: { ...cfg, drugKey: drug.key, doseMg, intervalH, durationD, adherence, pattern, comboKey: comboDrug ? comboDrug.key : null, comboDoseMg: comboDose, comboIntervalH: comboInterval, horizonDays, inoculum, seed },
    drug,
    comboDrug,
    schedule,
    comboSchedule,
    mic,
    comboMic,
    fold,
    series: out,
    metrics: {
      peakTotal,
      finalTotal,
      finalActive: out.active[out.active.length - 1],
      peakResistantFraction,
      finalResistantFraction: finalResistant,
      resistanceFirstSeenH,
      clearanceH,
      relapseH,
      daysToClearance: clearanceH === null ? null : clearanceH / 24,
      cmax: pk.cmax,
      trough: pk.trough,
      auc24: pk.auc24,
      fractionAboveMic: pk.fractionAboveMic,
      fractionAboveMpc: pk.fractionAboveMpc,
      aucOverMic,
      aucOverMpc,
      mpc,
      mic0: drug.mic0,
      doses: schedule.length
    },
    endState
  };
}

/**
 * Host clearance rate per cell per hour. Falls off as the population grows
 * (phagocytes saturate), and ramps up over the first two days as adaptive
 * immunity matures.
 */
function immuneRate(total, tHours) {
  const n2 = total * total;
  const k2 = HOST.immuneHalfSaturation * HOST.immuneHalfSaturation;
  const densityTerm = k2 / (n2 + k2);
  const ramp = 1 - Math.exp(-tHours / HOST.immuneRampHours);
  return HOST.immuneMaxPerH * densityTerm * ramp;
}

function weightedMeanFold(N, fold) {
  let num = 0;
  let den = 0;
  for (let i = 0; i < N.length; i++) {
    num += N[i] * fold[i];
    den += N[i];
  }
  return den > 0 ? num / den : 1;
}

function classify({ finalTotal, finalActive, clearanceH, relapseH, peakTotal }) {
  if (relapseH !== null) return { key: 'relapse', label: 'Relapsed after clearance' };
  if (finalActive < SIM.clearanceThreshold && finalTotal < 1e4) return { key: 'cleared', label: 'Infection cleared' };
  if (finalTotal < 1e5) return { key: 'suppressed', label: 'Suppressed, not cleared' };
  if (peakTotal > finalTotal * 10) return { key: 'rebound', label: 'Rebounded on treatment' };
  return { key: 'failure', label: 'Treatment failed' };
}

export function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

/**
 * Population-weighted MIC distribution at a point in the run, used for the
 * histogram panel. Bins are half-log2 steps from 1/32x to 1024x the wild-type MIC.
 */
export function micDistribution(result, sampleIndex) {
  const { series, fold } = result;
  /* one bin per MIC fold the genotype set can actually reach, not a fixed ladder with
     seven bins that no cell can ever occupy */
  const folds = Array.from(new Set(Array.from(fold, (f) => Math.round(f * 1000) / 1000))).sort((a, b) => a - b);
  const bins = folds.map((f) => ({ fold: f, log2: Math.log2(f), weight: 0 }));
  for (let i = 0; i < N_GENO; i++) {
    const frac = series.genotypes[i][sampleIndex] || 0;
    const key = Math.round(fold[i] * 1000) / 1000;
    const idx = bins.findIndex((b) => b.fold === key);
    if (idx >= 0) bins[idx].weight += frac;
  }
  return bins;
}

/**
 * Dose-response sweep: run the same course at a ladder of doses and report what
 * survived at the end. This is the mutant selection window measured by the model
 * rather than asserted.
 */
export function doseSweep(baseCfg, doses) {
  return doses.map((doseMg) => {
    const r = simulate({ ...baseCfg, doseMg });
    return {
      doseMg,
      finalTotal: r.metrics.finalTotal,
      finalResistant: r.metrics.finalResistantFraction,
      peakResistant: r.metrics.peakResistantFraction,
      cmax: r.metrics.cmax,
      auc24: r.metrics.auc24,
      endState: r.endState
    };
  });
}

export const VALIDATION = [
  {
    id: 'untreated',
    title: 'No drug',
    stateLabel: 'Grew to the carrying capacity',
    why: 'A control: without drug the population grows to the carrying capacity and stays wild type.',
    cfg: { drugKey: 'ciprofloxacin', doseMg: 0, intervalH: 12, durationD: 0, horizonDays: 5 },
    check: (r) => r.metrics.finalTotal > 1e9 && r.metrics.finalResistantFraction < 0.01
  },
  {
    id: 'above-mpc',
    title: 'Concentration held above the MPC',
    why: 'The run starts with a resistant minority already present, so the row tests suppression rather than the absence of mutants: with the peak hundreds of times above the mutant prevention concentration, those cells never amplify and the population clears.',
    cfg: { drugKey: 'ciprofloxacin', doseMg: 2000, intervalH: 8, durationD: 7, horizonDays: 10, plasmidSeed: 1e-6 },
    check: (r) => r.endState.key === 'cleared' && r.metrics.peakResistantFraction < 0.05
  },
  {
    id: 'sub-mic',
    title: 'Sub-therapeutic dose',
    why: 'Forty milligrams once a day peaks at about seven times the wild-type MIC and falls back to almost nothing before the next dose. That sawtooth kills the susceptible majority and leaves the resistant minority, and it never reaches the mutant prevention concentration.',
    cfg: { drugKey: 'ciprofloxacin', doseMg: 40, intervalH: 24, durationD: 7, horizonDays: 10 },
    check: (r) => r.metrics.finalResistantFraction > 0.5
  },
  {
    id: 'stopped-early',
    title: 'Standard dose, stopped after two days',
    why: 'The course stops while the population is still held down. The comparison is the same course read at the moment it stops: from there the population regrows to the carrying capacity once the drug is gone, which is what a stopped course leaves behind.',
    cfg: { drugKey: 'ciprofloxacin', doseMg: 500, intervalH: 12, durationD: 2, horizonDays: 10 },
    compare: { drugKey: 'ciprofloxacin', doseMg: 500, intervalH: 12, durationD: 2, horizonDays: 2 },
    comparisonNote: 'when the course stopped',
    check: (r, c) => r.metrics.finalTotal > c.metrics.finalTotal * 10 && r.metrics.finalTotal > 1e8
  },
  {
    id: 'combination',
    title: 'Two drugs at a dose where one drug fails',
    why: 'At 100 mg once daily ciprofloxacin alone selects a resistant population from the one resistant cell per million already present; adding gentamicin clears the infection instead, because a cell now needs two independent resistance mechanisms.',
    cfg: { drugKey: 'ciprofloxacin', doseMg: 100, intervalH: 24, durationD: 7, comboKey: 'gentamicin', horizonDays: 10, plasmidSeed: 1e-6 },
    compare: { drugKey: 'ciprofloxacin', doseMg: 100, intervalH: 24, durationD: 7, horizonDays: 10, plasmidSeed: 1e-6 },
    comparisonNote: 'ciprofloxacin alone',
    check: (r, c) => r.endState.key === 'cleared' && c.metrics.finalResistantFraction > 0.5
  }
];

export function runValidation() {
  return VALIDATION.map((v) => {
    const r = simulate(v.cfg);
    const comparison = v.compare ? simulate(v.compare) : null;
    return {
      id: v.id,
      title: v.title,
      why: v.why,
      passed: !!v.check(r, comparison),
      observed: {
        /* a no-drug control is not a failed treatment, so a row can name its own outcome */
        endState: v.stateLabel || r.endState.label,
        finalTotal: r.metrics.finalTotal,
        peakResistant: r.metrics.peakResistantFraction,
        peakResistantComparison: comparison ? comparison.metrics.peakResistantFraction : null,
        finalTotalComparison: comparison ? comparison.metrics.finalTotal : null,
        comparisonNote: v.comparisonNote || null,
        relapseH: r.metrics.relapseH
      }
    };
  });
}
