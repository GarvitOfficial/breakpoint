import { simulate } from '/workspace/darwins-dish/js/model/engine.js';
const base = [0,1,2,3,4,5,6,8];
const rest = [7,9,10,11,12,13,14];
const out = [];
for (let a = 0; a < rest.length; a++) for (let b = a+1; b < rest.length; b++)
for (let c = b+1; c < rest.length; c++) for (let d = c+1; d < rest.length; d++) {
  const press = [rest[a], rest[b], rest[c], rest[d]];
  const taken = new Array(15).fill(false);
  [...base, ...press].forEach(i => taken[i] = true);
  const r = simulate({ drugKey:'amoxicillin', doseMg:500, intervalH:8, durationD:5, adherence:1, dosePattern: taken, comboKey:'none', inoculum:1e7, plasmidSeed:0, seed:4242, horizonDays:14 });
  const m = r.metrics;
  out.push({ press: press.join(','), end: r.endState.key, res: +(m.finalResistantFraction*100).toFixed(2), peakRes: +(m.peakResistantFraction*100).toFixed(2), auc: +m.aucOverMic.toFixed(0), tmic: +(m.fractionAboveMic*100).toFixed(0), first: m.resistanceFirstSeenH === null ? null : +(m.resistanceFirstSeenH/24).toFixed(1), peakLoad: m.peakTotal, final: m.finalTotal, dorm: +(r.series.dormant.at(-1)/r.series.total.at(-1)*100).toFixed(1), clr: m.daysToClearance === null ? null : +m.daysToClearance.toFixed(1) });
}
out.sort((x,y) => (y.res - x.res) || (y.final - x.final));
for (const o of out.slice(0, 14)) console.log(JSON.stringify(o));
console.log('total', out.length, 'failures', out.filter(o=>o.end!=='cleared').length);
