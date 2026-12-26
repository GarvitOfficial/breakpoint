import { simulate } from '/workspace/darwins-dish/js/model/engine.js';
const taken = new Array(15).fill(false);
[0,1,2,3,4,5,6,8].forEach(i => taken[i] = true);
[7,9,11,13].forEach(i => taken[i] = true);
console.log('taken count', taken.filter(Boolean).length, taken.map(b=>b?1:0).join(''));
const r = simulate({ drugKey:'amoxicillin', doseMg:500, intervalH:8, durationD:5, adherence:1, dosePattern: taken, comboKey:'none', inoculum:1e7, plasmidSeed:0, seed:4242, horizonDays:14 });
const m = r.metrics;
console.log(JSON.stringify({doses:m.doses, finalTotal:m.finalTotal, peak:m.peakTotal, res:m.finalResistantFraction, firstMut:m.resistanceFirstSeenH, aucOverMic:m.aucOverMic, tmic:m.fractionAboveMic, cmaxOverMic:m.cmax/m.mic0, cmaxOverMpc:m.cmax/m.mpc, dorm:r.series.dormant.at(-1)/r.series.total.at(-1), end:r.endState.label}, null, 1));
