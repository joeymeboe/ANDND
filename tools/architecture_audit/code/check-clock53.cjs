'use strict';
const fs=require('node:fs'),A=require('node:assert/strict'),dir='private/architecture-audit/5.3/code/';
const hash=p=>require('node:crypto').createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const read=p=>JSON.parse(fs.readFileSync(dir+p));
const movement=[],proofs={},report={movement,proofs};
const distance=(p,q)=>Math.hypot(...p.map((x,i)=>x-q[i]));
for(const w of [320,390])for(const fixed of [true,false])for(const kind of ['house','interior']){
 const file='clock-'+w+'-'+kind+(fixed?'-fixed':'')+'.json',run=read(file);
 proofs[file]=hash(dir+file);
 for(const key of ['worker','client']){report[key]??=run[key];A.equal(run[key],report[key])}
 A(!run.errors.length);A.equal(run.records.length,4+(fixed?1:0)+(kind==='house'?0:2));
 for(const {id,input,obs,ok} of run.records){
   const rows=obs.samples,stop=id==='stop',ordinary=id.startsWith('ordinary');
   A(ok&&input.visible==='rv-board'&&rows.length);A.deepEqual(obs.ops.map(a=>a[0]),['walk']);
   const rev=input.rev+(stop?0:ordinary?1:2);
   A.equal(obs.rev,rev);
   const offset=r=>r.target.map((n,i)=>n-r.p[i]);
   for(const r of rows){
     A(r.board);A([input.rev,rev].includes(r.rev));
     for(const [i,key] of ['scale','right','up'].entries())A(distance(r[key],input.lens[i])<1e-9);
     A(Math.abs(offset(r)[2]-.68)<1e-8);
   }
   const item={w,fixed,id,kind,repeat:id.includes('repeat')};
   movement.push(item);
   if(stop){A.deepEqual(obs.feet,input.feet);A(rows.some(r=>distance(input.feet,r.p)>.01));continue}
   if(!ordinary)A.equal(input.threshold.key,obs.reverse.key);
   const delta=ordinary?input.goal.map((n,i)=>n-input.origin[i]):input.threshold.delta;
   A(Math.hypot(...delta)===1);
   const goal=input.feet.map((x,i)=>x+delta[i]),end=rows.find(r=>distance(goal,r.p)<1e-8);
   A(end&&end.rev===input.rev,id+' no visual landing');
   const arrived=rows.find(r=>r.rev===rev);
   A(arrived&&arrived.ms>=end.ms);
   const jump=distance(offset(end),offset(arrived));
   A(jump<.12,id+' relative lens discontinuity '+jump);
   if(fixed){
     A.equal(end.ms,355);
     for(let i=1;i<=32;i++){
       const q=rows.find(r=>r.ms===355*i/32);
       A(q&&distance(input.feet.map((x,j)=>x+delta[j]*i/32),q.p)<1e-7);
     }
     A(jump<.01);
   }
   Object.assign(item,{step:end.ms,arrival:arrived.ms,relativeLensShift:jump});
 }
}
const sources=['campaign/dm-house43.cjs','campaign/room-house43.cjs','game/minimap.js','tools/architecture_audit/code/clock53.cjs','tools/architecture_audit/code/door-guard53.cjs','tools/architecture_audit/code/check-clock53.cjs'];
report.inputs=Object.fromEntries(sources.map(p=>[p,hash(p)]));report.guard=read('door-guard.json');
for(const fixed of [true,false])for(const ordinary of [true,false])for(const repeat of [true,false]){
 const rows=movement.filter(m=>m.fixed===fixed&&m.id.startsWith('ordinary')===ordinary&&m.repeat===repeat&&m.step);
 const range=name=>[Math.min(...rows.map(r=>r[name])),Math.max(...rows.map(r=>r[name]))].map(n=>Math.round(n*10)/10);
 console.log(fixed?'fixed':'live',ordinary?'step':'door',repeat?'repeat':'first',rows.length,range('step'),range('arrival'));
}
fs.writeFileSync(dir+'clock.json',JSON.stringify(report,null,2)+'\n');
