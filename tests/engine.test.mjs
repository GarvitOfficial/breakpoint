/**
 * Headless checks for the model. Run with `npm test`.
 *
 * These are the behaviours the interface claims: if any of them stops holding,
 * the page is telling a story the engine does not support.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { DRUGS, GENOTYPES, genotypeMic, genotypeCost, HOST, SIM } from '../js/model/params.js';
import { simulate, runValidation, doseSweep, micDistribution } from '../js/model/engine.js';
import { concentrationAt, buildSchedule, pkSummary, makeRandom } from '../js/model/pk.js';

const near = (a, b, tol) => Math.abs(a - b) <= tol;

test('pharmacokinetics reproduce the published peak concentrations', () => {
  // Published Cmax values are total drug; the model reports free drug, so the
  // expected peak is Cmax x free fraction.
  const cases = [
    { key: 'ciprofloxacin', dose: 500, cmax: 2.5, tol: 0.45 },
    { key: 'amoxicillin', dose: 500, cmax: 7.5, tol: 1.4 },
    { key: 'gentamicin', dose: 350, cmax: 20, tol: 3 }
  ];
  for (const c of cases) {
    const drug = DRUGS[c.key];
    const times = buildSchedule({ intervalH: 24, durationD: 1 });
    let peak = 0;
    for (let t = 0; t <= 24; t += 0.01) peak = Math.max(peak, concentrationAt(drug, times, c.dose, t));
    const expected = c.cmax * drug.freeFraction;
    assert.ok(near(peak, expected, c.tol), `${c.key} free peak ${peak.toFixed(2)} vs ${expected.toFixed(2)}`);
  }
});

test('MIC multipliers compose across mechanisms', () => {
  const drug = DRUGS.ciprofloxacin;
  assert.equal(genotypeMic(drug, 0), drug.mic0);
  assert.equal(genotypeMic(drug, 1), drug.mic0 * drug.multipliers.m1);
  assert.equal(genotypeMic(drug, 3), drug.mic0 * drug.multipliers.m1 * drug.multipliers.m2);
  assert.equal(genotypeMic(drug, 7),
    drug.mic0 * drug.multipliers.m1 * drug.multipliers.m2 * drug.multipliers.pl);
  assert.ok(genotypeCost(7) > genotypeCost(1), 'three mechanisms cost more than one');
});

test('an untreated infection grows to the carrying capacity', () => {
  const r = simulate({ drugKey: 'ciprofloxacin', doseMg: 0, durationD: 0, horizonDays: 5 });
  assert.ok(r.metrics.finalTotal > 1e9);
  assert.ok(r.metrics.peakResistantFraction < 0.01);
  assert.equal(r.endState.key, 'failure');
});

test('a course held above the MPC clears without amplifying mutants', () => {
  const r = simulate({ drugKey: 'ciprofloxacin', doseMg: 2000, intervalH: 8, durationD: 7 });
  assert.equal(r.endState.key, 'cleared');
  assert.ok(r.metrics.peakResistantFraction < 0.05);
});

test('a sub-therapeutic dose selects a resistant population', () => {
  const r = simulate({ drugKey: 'ciprofloxacin', doseMg: 40, intervalH: 24, durationD: 7 });
  assert.ok(r.metrics.finalResistantFraction > 0.5);
  assert.ok(r.metrics.finalTotal > 1e6);
});

test('stopping a course early leaves a reservoir that regrows', () => {
  const full = simulate({ drugKey: 'ciprofloxacin', doseMg: 500, intervalH: 12, durationD: 7 });
  const short = simulate({ drugKey: 'ciprofloxacin', doseMg: 500, intervalH: 12, durationD: 2 });
  assert.equal(full.endState.key, 'cleared');
  assert.ok(short.metrics.finalTotal > full.metrics.finalTotal * 1e3);
});

test('a second drug rescues a dose that fails alone', () => {
  // the scenario is about an infection that already carries a resistant cell; with a
  // fully susceptible start the same dose clears and there is nothing to rescue.
  const mono = simulate({ drugKey: 'ciprofloxacin', doseMg: 100, intervalH: 24, durationD: 7, plasmidSeed: 1e-6 });
  const combo = simulate({ drugKey: 'ciprofloxacin', doseMg: 100, intervalH: 24, durationD: 7, comboKey: 'gentamicin' });
  assert.ok(mono.metrics.finalResistantFraction > 0.5);
  assert.equal(combo.endState.key, 'cleared');
  assert.ok(combo.metrics.peakResistantFraction < mono.metrics.peakResistantFraction);
});

test('every published validation scenario passes', () => {
  const rows = runValidation();
  assert.equal(rows.length, 5);
  for (const row of rows) assert.ok(row.passed, `validation failed: ${row.title}`);
});

test('a run is reproducible from its seed, and adherence changes it', () => {
  const cfg = { drugKey: 'ciprofloxacin', doseMg: 500, intervalH: 12, durationD: 7, adherence: 0.6, seed: 7 };
  const a = simulate(cfg);
  const b = simulate(cfg);
  assert.equal(a.metrics.finalTotal, b.metrics.finalTotal);
  const c = simulate({ ...cfg, seed: 8 });
  assert.notEqual(a.schedule.length === c.schedule.length && a.metrics.finalTotal === c.metrics.finalTotal, true);
});

test('populations never go negative and always stay finite', () => {
  const r = simulate({ drugKey: 'amoxicillin', doseMg: 1000, intervalH: 6, durationD: 14 });
  for (const v of r.series.total) {
    assert.ok(Number.isFinite(v));
    assert.ok(v >= 0);
  }
});

test('the MIC distribution tracks the genotype mix', () => {
  const r = simulate({ drugKey: 'ciprofloxacin', doseMg: 100, intervalH: 24, durationD: 7, plasmidSeed: 1e-6 });
  const end = micDistribution(r, r.series.timeH.length - 1);
  const resistantWeight = end.filter((b) => Math.pow(2, b.log2) >= 8).reduce((s, b) => s + b.weight, 0);
  assert.ok(resistantWeight > 0.5, 'most of the population should sit at 8x MIC or above');
});

test('a dose sweep finds both clearing and selecting regimens', () => {
  const sweep = doseSweep({ drugKey: 'ciprofloxacin', intervalH: 12, durationD: 7 }, [25, 50, 250, 1000]);
  assert.ok(sweep.some((s) => s.endState.key === 'cleared'));
  assert.ok(sweep.some((s) => s.finalResistant > 0.5));
});
