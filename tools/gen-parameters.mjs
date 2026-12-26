/**
 * Generates docs/parameters.md from the parameter set, so the document can never
 * drift away from the code. Run: node tools/gen-parameters.mjs
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { DRUGS, HOST, MECHANISMS, SOURCES, SIM } from '../js/model/params.js';

const src = (id) => {
  const s = SOURCES[id];
  return s ? `${s.authors.split(',')[0]}${s.year ? ' ' + s.year : ''}` : id;
};

const lines = [];
lines.push('# Parameters and sources');
lines.push('');
lines.push('Generated from `js/model/params.js` by `node tools/gen-parameters.mjs`.');
lines.push('Every value the model uses is here. Rows marked **assumption** are modelling');
lines.push('choices rather than measurements.');
lines.push('');

for (const key of Object.keys(DRUGS)) {
  const d = DRUGS[key];
  lines.push(`## ${d.name}`);
  lines.push('');
  lines.push(`*${d.className}.* ${d.mechanismOfAction}`);
  lines.push('');
  lines.push('| Parameter | Value | Source |');
  lines.push('| --- | --- | --- |');
  lines.push(`| Wild-type MIC (E. coli) | ${d.mic0} mg/L (range ${d.micRange[0]}–${d.micRange[1]}) | ${src(d.micSource)} |`);
  lines.push(`| Half-life | ${d.halfLifeH} h | ${src(d.pkSource)} |`);
  lines.push(`| Apparent volume of distribution | ${d.vdL} L | ${src(d.pkSource)} |`);
  lines.push(`| Bioavailability | ${Math.round(d.bioavailability * 100)}% | ${src(d.labelSource)} |`);
  lines.push(`| Free fraction | ${Math.round(d.freeFraction * 100)}% | ${src(d.pkSource)} |`);
  lines.push(`| Absorption rate | ${d.kaPerH} /h | fitted to the reported Tmax |`);
  lines.push(`| Maximum kill rate | ${d.kmax} /h | **assumption** |`);
  lines.push(`| Hill coefficient | ${d.hill} | **assumption** |`);
  lines.push(`| MPC / MIC | ${d.mpcRatio}× | ${src(d.mpcSource)} |`);
  lines.push(`| MIC multiplier, target-site mutation | ${d.multipliers.m1}× | ${d.multiplierNote} |`);
  lines.push(`| MIC multiplier, reduced accumulation | ${d.multipliers.m2}× | ${d.multiplierNote} |`);
  lines.push(`| MIC multiplier, plasmid-borne gene | ${d.multipliers.pl}× | ${d.multiplierNote} |`);
  lines.push('');
}

lines.push('## Resistance mechanisms');
lines.push('');
lines.push('| Mechanism | Type | Fitness cost | Mutation rate | Source |');
lines.push('| --- | --- | --- | --- | --- |');
for (const m of MECHANISMS) {
  lines.push(`| ${m.label} | ${m.kind} | ${(m.fitnessCost * 100).toFixed(0)}% | ${m.mutationRate ? m.mutationRate.toExponential(0) + ' per division' : 'acquired by conjugation'} | ${src(m.costSource)} |`);
}
lines.push('');

lines.push('## Host and population');
lines.push('');
lines.push('| Parameter | Value | Note |');
lines.push('| --- | --- | --- |');
lines.push(`| Growth rate in the infection | ${HOST.growthRatePerH} /h | **assumption**; slower than broth culture |`);
lines.push(`| Carrying capacity | ${HOST.carryingCapacity.toExponential(0)} CFU/mL | ${HOST.carryingCapacityNote} |`);
lines.push(`| Starting population | ${HOST.inoculum.toExponential(0)} CFU/mL | typical of a dense infection |`);
lines.push(`| Persister fraction | ${HOST.persisterFraction.toExponential(0)} | ${src(HOST.persisterSource)} |`);
lines.push(`| Resuscitation rate | ${HOST.resuscitationPerH} /h | ${HOST.resuscitationNote} |`);
lines.push(`| Host clearance rate | ${HOST.immuneMaxPerH} /h at low density | **assumption**; ${HOST.immuneNote} |`);
lines.push(`| Host clearance half-saturation | ${HOST.immuneHalfSaturation.toExponential(0)} CFU/mL | **assumption** |`);
lines.push(`| Immunity maturation | ${HOST.immuneRampHours} h | **assumption** |`);
lines.push(`| Conjugation rate | ${HOST.conjugationRate.toExponential(0)} mL/cell/h | ${src(HOST.conjugationSource)} |`);
lines.push(`| Plasmid loss per division | ${HOST.plasmidLossPerDivision.toExponential(0)} | ${HOST.plasmidLossNote} |`);
lines.push(`| Plasmid-bearing cells at start | ${HOST.plasmidSeedFraction.toExponential(0)} | ${HOST.plasmidSeedNote} |`);
lines.push(`| Simulation step | ${SIM.dtHours} h | fixed step Euler |`);
lines.push(`| Horizon | ${SIM.horizonDays} days | |`);
lines.push(`| Clearance threshold | ${SIM.clearanceThreshold} CFU/mL | culture-negative |`);
lines.push('');

lines.push('## References');
lines.push('');
for (const s of Object.values(SOURCES)) {
  lines.push(`- **${s.title}.** ${s.authors}${s.journal ? '. ' + s.journal : ''}${s.year ? ' (' + s.year + ')' : ''}. [${s.url}](${s.url}) — ${s.note}`);
}
lines.push('');

mkdirSync(new URL('../docs/', import.meta.url), { recursive: true });
writeFileSync(new URL('../docs/parameters.md', import.meta.url), lines.join('\n'));
console.log('wrote docs/parameters.md', lines.length, 'lines');
