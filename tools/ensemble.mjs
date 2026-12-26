/**
 * Twenty-seed ensemble for one regimen, with and without a pre-existing
 * plasmid-bearing cell. Prints how many runs cure and how many end resistant.
 * usage: node tools/ensemble.mjs [plasmidSeed] [adherence] [kmax]
 */
import { simulate } from '../js/model/engine.js';
import { DRUGS } from '../js/model/params.js';

const plasmidSeed = Number(process.argv[2] ?? 0);
const adherence = Number(process.argv[3] ?? 1);
const kmax = process.argv[4] ? Number(process.argv[4]) : null;
if (kmax !== null) DRUGS.amoxicillin.kmax = kmax;

const base = { drugKey: 'amoxicillin', doseMg: 500, intervalH: 8, durationD: 5, adherence, inoculum: 1e7 };
let cleared = 0, resistant = 0, held = 0;
const rows = [];
for (let seed = 1; seed <= 20; seed++) {
  const r = simulate({ ...base, seed, plasmidSeed });
  const frac = r.metrics.finalResistantFraction;
  const key = r.endState.key;
  if (key === 'cleared') cleared++;
  if (frac > 0.5) resistant++;
  if (key !== 'cleared' && frac <= 0.5) held++;
  rows.push({ seed, key, frac: +(frac * 100).toFixed(1), final: r.metrics.finalTotal.toExponential(1), clearH: r.metrics.daysToClearance });
}
console.log(JSON.stringify({ plasmidSeed, adherence, kmax, cleared, resistant, held }, null, 0));
for (const r of rows) console.log(r.seed, r.key, r.frac + '%', r.final, 'clearDay', r.clearH);
