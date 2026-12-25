// Offline arithmetic and shape checks only. No collection, device or network.
// Caller keeps raw readings private and authenticates their origin independently.
'use strict';
const ok=value=>{if(!value)throw Error('Incomparable or incomplete energy evidence')};
const fields=(o,list)=>ok(o&&Object.getPrototypeOf(o)===Object.prototype&&
  Object.keys(o).sort().join(' ')===[...list].sort().join(' '));
const natural=n=>Number.isSafeInteger(n)&&n>=0;
const positive=n=>Number.isFinite(n)&&n>0;
const modes=['play','idle','background'];
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
function calculate(plan,series){
 fields(plan,['baseline','candidate','workload','brightnessPercent','chargeRange','durationSeconds','network','refreshHz','resolutionUWh']);
 ok([plan.baseline,plan.candidate,plan.workload].every(hex)&&plan.baseline!==plan.candidate);
 ok(positive(plan.brightnessPercent)&&plan.brightnessPercent<=100&&positive(plan.refreshHz)&&plan.network==='offline');
 ok(positive(plan.durationSeconds)&&positive(plan.resolutionUWh));
 const band=plan.chargeRange;
 ok(Array.isArray(band)&&band.length===2&&band.every(n=>natural(n)&&n<=100)&&band[0]<band[1]);
 fields(series,['baseline','candidate']);
 const output={};
 for(const label of ['baseline','candidate']){
   const test=series[label];fields(test,['build','workload','brightnessPercent','network','refreshHz','charging','sameHardware','phases']);
   ok(test.build===plan[label]&&test.charging===false&&test.sameHardware===true);
   for(const key of ['workload','brightnessPercent','network','refreshHz'])ok(test[key]===plan[key]);
   fields(test.phases,modes);
   const figures=output[label]={};
   for(const mode of modes){
     const row=test.phases[mode];
     fields(row,['elapsedSeconds','startPercent','endPercent','startUWh','endUWh','thermalPeak','throttled','lastFrameMs']);
     ok(row.elapsedSeconds===plan.durationSeconds&&row.startPercent<=band[1]&&row.endPercent>=band[0]&&
       natural(row.startPercent)&&natural(row.endPercent)&&row.startPercent>=row.endPercent);
     ok(natural(row.startUWh)&&natural(row.endUWh)&&row.startUWh-row.endUWh>=plan.resolutionUWh);
     ok(natural(row.thermalPeak)&&typeof row.throttled==='boolean');
     ok(mode==='play'?positive(row.lastFrameMs):row.lastFrameMs===null);
     figures[mode]={microWhPerMinute:(row.startUWh-row.endUWh)*60/row.elapsedSeconds,
       thermalPeak:row.thermalPeak,throttled:row.throttled,lastFrameMs:row.lastFrameMs};
   }
 }
 return output;
}
module.exports={calculate};
if(require.main===module){
 const a=require('node:assert/strict');
 // Synthetic values test units only. They are never a profile or a budget.
 const plan={baseline:'a'.repeat(64),candidate:'b'.repeat(64),workload:'c'.repeat(64),
   brightnessPercent:40,refreshHz:60,network:'offline',durationSeconds:120,chargeRange:[60,80],resolutionUWh:2};
 const sample=build=>({build,workload:plan.workload,brightnessPercent:40,refreshHz:60,network:'offline',charging:false,sameHardware:true,
   phases:Object.fromEntries(modes.map(k=>[k,{elapsedSeconds:120,startPercent:70,endPercent:69,startUWh:500,endUWh:490,
     thermalPeak:0,throttled:false,lastFrameMs:k==='play'?15:null}]))});
 const pair={baseline:sample(plan.baseline),candidate:sample(plan.candidate)};
 const r=calculate(plan,pair);
 a.equal(r.candidate.play.microWhPerMinute,5);
 const changes=[s=>delete s.phases.idle,s=>s.build=plan.baseline,s=>s.workload='d'.repeat(64),s=>s.charging=true,
   s=>s.sameHardware=false,s=>s.brightnessPercent++,s=>s.network='online',s=>s.refreshHz++,
   s=>s.phases.play.elapsedSeconds--,s=>s.phases.play.endPercent=1,s=>s.phases.play.endUWh=499,
   s=>s.phases.play.startUWh=100,s=>s.phases.play.lastFrameMs=null,s=>s.phases.idle.lastFrameMs=1,
   s=>s.phases.background.thermalPeak=null,s=>delete s.phases.play.throttled,s=>s.device='unwanted'];
 for(const fn of changes){
   const bad=structuredClone(pair);fn(bad.candidate);a.throws(()=>calculate(plan,bad));
 }
 console.log('PASS synthetic unit conversion and',changes.length,'incomplete, mismatched or extraneous records refused');
 console.log('HOLD no device readings, physical budget or energy result');
}
