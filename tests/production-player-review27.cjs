// Compare all source paths in memory. Keep titles and source identifiers private.
'use strict';
const fs=require('node:fs'),a=require('node:assert/strict'),vm=require('node:vm');
const {review}=require('../campaign/player-review.cjs');
const read=f=>fs.readFileSync(f,'utf8');
const {A,P,C}=vm.runInNewContext(['area','spell-data','player-content','characters'].map(n=>read('game/'+n+'.js')).join('\n;\n')+
  '\n;({A:Area,P:PlayerContent,C:Characters})',{TextEncoder});
function run(){
 const bytes=read('private/player-content/Pugilist-3.5.json'),input=read('private/player-content/pugilist-35-source-trace.json');
 const t=JSON.parse(input),r=review(A,P,C,bytes,input);
 a.equal(r.allRowsMarkedTrial,false);a.equal(r.rows,84);a.equal(r.paths.length,7);
 a.deepEqual(r.stages,[5,6]);
 const roots=t.rows.filter(x=>x.requires==='base').map(x=>x.id);
 let neg=0,granted=0;
 for(const [i,group] of t.clubs.entries()){
   // Independent forward closure instead of following each row's parent.
   const ids=new Set([...roots,group.id]);
   for(let pass=0;pass<t.rows.length;pass++){
     let size=ids.size;
     for(const item of t.rows)if(ids.has(item.requires))ids.add(item.id);
     if(ids.size===size)break;
   }
   const counts={trial:0,partial:0,unsupported:0};
   for(const step of t.progression){
     const current=r.paths[i].byLevel[step.level-1];
     const due={trial:0,partial:0,unsupported:0};
     for(const id of step.grants.filter(x=>ids.has(x))){
       const row=t.rows.find(x=>x.id===id);
       due[row.status]++;counts[row.status]++;
     }
     a.deepEqual(current.newAt,due);a.deepEqual(current.cumulative,counts);
     const gate=group.enabled&&step.level===5?'start':group.enabled&&step.level===6?'award required':'table only';
     a.equal(current.gate,gate);
     if(gate!=='table only')granted++;
   }
 }
 a.equal(granted,2);
 const changes=[
   x=>x.rows.push(x.rows[0]),x=>x.rows[0].requires=x.rows[0].id,
   x=>x.rows[0].requires='missing',x=>x.rows[0].firstLevel=20,
   x=>x.rows[1].alsoAt=[x.rows[1].firstLevel],x=>x.rows[0].status='unknown',
   x=>x.clubs[0].enabled=true,x=>x.clubs.forEach(c=>c.enabled=false),
   x=>x.clubs.find(c=>c.enabled).title='other',x=>x.clubs[0].requires=x.clubs[0].id,
   x=>x.clubs[1].id=x.rows[0].id,x=>x.progression[0].grants.pop(),
   x=>x.progression[4].gate='award required',x=>x.progression[3].gate='start',
   x=>x.progression[19].die++,x=>x.activeLevels.push(7),x=>x.packHash='other',
   x=>x.sourceHash='other',x=>x.edition='other',x=>x.revision++
 ];
 for(const change of changes){
   const modified=structuredClone(t);change(modified);
   a.throws(()=>review(A,P,C,bytes,JSON.stringify(modified)));neg++;
 }
 a.throws(()=>review(A,P,C,bytes+' ',input));
 a.throws(()=>review(A,P,C,read('examples/lantern-player.json'),input));
 a(!('title' in r));a(!JSON.stringify(r).includes(t.sourceHash));
 console.log('PASS',r.paths.length,'independent paths × 20 levels. 140 forward grant comparisons matched. Only the selected class path at level 5 and its earned level 6 are within the trial.');
 console.log('PASS',neg+2,'invalid gates, cycles, broken dependencies, substitutions or mismatched documents refused. Output contains aggregate counts and gates only.');
}
try{run()}catch(e){console.error('Failed redacted source audit',e.stack?.split('\n').filter(x=>x.includes('production-player-review27')).slice(0,1));process.exitCode=1}
