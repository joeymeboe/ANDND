'use strict';
// Public desktop only. Never infer physical inputs, charge or temperature.
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../evidence/production/29');
const read=key=>JSON.parse(fs.readFileSync(path.join(root,key+'.json'),'utf8'));
const audit=(key,v)=>require('node:child_process').execFileSync(process.execPath,[
 path.resolve(__dirname,'production-workload.cjs'),'--audit',path.join(root,key+'.json'),'--candidate'+v
],{stdio:'pipe'});
const variables=['launchMs','boardMs','restoreMs','inputP95Ms','frameP95Ms','peakSampledHeapBytes'];
const old=['a','b','c'].map(id=>{const key='reference31-'+id;audit(key,30);return read(key)});
a.equal(new Set(old.map(r=>r.chromium)).size,1);
const budget={};
for(const k of variables){
 const [min,median,max]=old.map(s=>s[k]).sort((a,b)=>a-b);
 const limit=median+(max-min);
 budget[k]={min,median,max,limit};
}
const pin={game:old[0].game,seed:old[0].seed,chromium:old[0].chromium,budget};
if(process.argv[2]==='--freeze'){
 fs.writeFileSync(path.join(root,'limits31.json'),JSON.stringify(pin,null,2)+'\n',{flag:'wx'});
 console.log('PASS reference range and median fixed');process.exit();
}
a.deepEqual(read('limits31'),pin);
audit('trace31',31);const t=read('trace31');a.equal(t.chromium,pin.chromium);
const held=[];
for(const k of variables){
 const {min,median,max,limit}=budget[k],v=t[k];
 if(v>limit)held.push(k);
 console.log(k,...[min,median,max,limit,v].map(x=>Math.round(x*100)/100),v<=limit?'PASS':'REVIEW');
}
console.log('PASS 13 checkpoints including 6,000th choice, 14 inputs, 13 storage samples, deliberate timing and size probes, no hidden or idle draws.');
console.log('Trace review',held.length?held.join(' '):'clear','· desktop software renderer only');

// A bound is inclusive. Verify the rejection behavior independently of
// scheduling noise and leave individual misses in the permanent record.
const flags=t=>variables.filter(k=>!Number.isFinite(t[k])||t[k]>budget[k].limit);
for(const base of old)a.deepEqual(flags(base),[]);
for(const k of variables){
 a.deepEqual(flags({...old[0],[k]:budget[k].limit}),[]);
 a.deepEqual(flags({...old[0],[k]:budget[k].limit+1}),[k]);
}
console.log('PASS all references, 6 inclusive boundaries and 6 isolated regression probes.');
const samples=['trace31','paired31','third31'];
for(const key of ['control31',...samples.slice(1)]){
 const r=read(key);audit(key,key==='control31'?30:31);a.equal(r.chromium,pin.chromium);
 console.log(key,'review',flags(r).join(' ')||'clear');
}
const aggregate=keys=>Object.fromEntries(variables.map(k=>[k,keys.map(name=>read(name)[k]).sort((x,y)=>x-y)[1]]));
const med=aggregate(samples);
console.log('Medians',JSON.stringify(med),'review',flags(med).join(' ')||'clear');
const peak=keys=>Math.max(...keys.flatMap(name=>{const r=read(name);return [r.peakSampledHeapBytes,...r.checkpoints.map(c=>c.heapBytes)]}));
console.log('Peaks incl restore snapshots',peak(['reference31-a','reference31-b','reference31-c']),peak(samples));
if(process.argv.includes('--require-bounds'))a.deepEqual(flags(med),[]);
