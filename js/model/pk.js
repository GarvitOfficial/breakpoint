/**
 * Pharmacokinetics: one-compartment models with first-order absorption for oral
 * drugs and instantaneous input for intravenous drugs. Concentrations from each
 * dose are superposed, which is the standard way to describe multiple dosing.
 */

const LN2 = Math.log(2);

export function eliminationRate(halfLifeH) {
  return LN2 / halfLifeH;
}

/**
 * Free (unbound) plasma concentration at time t for a dosing history: the summed
 * contribution of every dose given so far, multiplied by the free fraction at the end.
 * @param {object} drug  drug parameter block from params.js
 * @param {number[]} doseTimesH  times of each administered dose, hours
 * @param {number} doseMg
 * @param {number} t  hours since the first dose
 */
export function concentrationAt(drug, doseTimesH, doseMg, t) {
  const ke = eliminationRate(drug.halfLifeH);
  const ka = drug.kaPerH;
  const scale = (drug.bioavailability * doseMg) / drug.vdL; // mg/L if the whole dose were in the central compartment
  let total = 0;
  for (let i = 0; i < doseTimesH.length; i++) {
    const dt = t - doseTimesH[i];
    if (dt < 0) break;
    if (dt > 40) continue; // >10 half-lives, no meaningful contribution
    if (drug.route === 'iv') {
      total += scale * Math.exp(-ke * dt);
    } else {
      /* Bateman: absorption minus elimination. Its integral from zero to infinity is
         F*D/CL, not 1 - the curve is scaled by the dose and the volume, and the area
         follows from the elimination rate, so nothing here is normalised to unit area. */
      total += (scale * ka) / (ka - ke) * (Math.exp(-ke * dt) - Math.exp(-ka * dt));
    }
  }
  return total * drug.freeFraction;
}

/**
 * Build the dose schedule for a course.
 * @param {object} opts
 * @param {number} opts.intervalH hours between doses
 * @param {number} opts.durationD days of treatment
 * @param {number} opts.adherence 0-1, probability that a scheduled dose is taken
 * @param {() => number} [opts.random] deterministic PRNG so a shared link reproduces a run
 */
export function buildSchedule({ intervalH, durationD, adherence = 1, random = Math.random, pattern = null }) {
  const times = [];
  const totalH = durationD * 24;
  const slots = Math.max(1, Math.ceil(totalH / intervalH));
  for (let i = 0; i < slots; i++) {
    const t = i * intervalH;
    if (t >= totalH - 1e-9) break;
    let take;
    if (pattern && pattern.length) {
      /* the foil is the record: the pressed set is mapped onto this schedule by position,
         so the doses the reader left in the pack are the doses the model leaves out */
      const j = slots === 1 ? 0 : Math.round((i / (slots - 1)) * (pattern.length - 1));
      take = !!pattern[j];
    } else {
      take = adherence >= 1 || random() < adherence;
    }
    if (take) times.push(t);
  }
  return times;
}

/** Simple deterministic PRNG (mulberry32) so a seeded run is reproducible. */
export function makeRandom(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pharmacokinetic summary for a course: peak, trough on the last day, area under
 * the free-concentration curve over 24 h at steady state, and time above a threshold.
 */
export function pkSummary(drug, doseTimesH, doseMg, opts = {}) {
  const { mic, mpc } = opts;
  const dt = 0.02;
  /* the window has to cover the whole course: a fixed 7-day horizon sampled the last
     day of a 14-day course outside itself and reported AUC24 = 0 */
  const lastDoseT0 = doseTimesH.length ? doseTimesH[doseTimesH.length - 1] : 0;
  const horizon = Math.max(24 * 7, lastDoseT0 + 24);
  let cmax = 0;
  let auc24 = 0;
  let timeAboveMic = 0;
  let timeAboveMpc = 0;
  let trough = Infinity;
  /* the last 24 h of the course, not a fixed window at the end of the horizon:
     a five-day course has no drug in hours 144-168 and the index collapsed to zero. */
  const lastDoseT = doseTimesH.length ? doseTimesH[doseTimesH.length - 1] : 0;
  const startOfLastDay = Math.max(0, lastDoseT - 24);
  /* the share of time above a threshold is measured across the course itself: counting
     the hours after the last dose against a shorter course reported more than 100% */
  const courseWindow = opts.courseH || horizon;
  for (let t = 0; t <= horizon; t += dt) {
    const c = concentrationAt(drug, doseTimesH, doseMg, t);
    if (c > cmax) cmax = c;
    if (t >= startOfLastDay && t < startOfLastDay + 24) {
      auc24 += c * dt;
      if (c < trough) trough = c;
    }
    if (t < courseWindow) {
      if (mic && c >= mic) timeAboveMic += dt;
      if (mpc && c >= mpc) timeAboveMpc += dt;
    }
  }
  return {
    cmax,
    trough: Number.isFinite(trough) ? trough : 0,
    auc24,
    /* share of the course spent above the threshold, not share of a fixed window: the
       course length is what the reader has in mind */
    fractionAboveMic: mic ? timeAboveMic / courseWindow : null,
    fractionAboveMpc: mpc ? timeAboveMpc / courseWindow : null
  };
}
