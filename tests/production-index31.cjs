// Use the source index only for local review. Do not echo any of its entries.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {review}=require('../campaign/player-review.cjs');
const read=f=>fs.readFileSync(f,'utf8');
function run(){
  const {A,P,C}=vm.runInNewContext(['area','spell-data','player-content','characters'].map(n=>read('game/'+n+'.js')).join('\n;\n')+
    '\n;({A:Area,P:PlayerContent,C:Characters})',{TextEncoder});
  const pack=read('private/player-content/Pugilist-3.5.json');
  const index=read('private/player-content/pugilist-35-source-trace.json');
  const initial=JSON.parse(index);
  const audit=t=>review(A,P,C,pack,JSON.stringify(t));
  const current=audit(initial).current;
  const reversed=Object.fromEntries(Object.entries(initial).reverse());
  a.deepEqual(audit(reversed).current,current);
  a.deepEqual(current.all,{trial:15,partial:10,unsupported:59});
  a.deepEqual(current.selected,{trial:15,partial:10,unsupported:11});
  a.deepEqual(current.throughEarnedLevel,{trial:15,partial:10,unsupported:0});
  a.deepEqual(Object.keys(current.unresolvedByOwner).sort(),['01','02','03','04','05']);
  const changes=[t=>t.rows.forEach(r=>r.status='trial'),t=>t.rows[0].page++,
    t=>t.rows[1].lines[0]++,t=>t.rows[2].owners.pop(),t=>t.rows[3].limit='',
    t=>t.extractionHash='0'.repeat(64),t=>t.sideMaterial.pop(),t=>t.rows[5].proof='verified'];
  for(const change of changes){const t=structuredClone(initial);change(t);a.throws(()=>audit(t))}
  const result=JSON.stringify(current);
  a(!result.includes(initial.sourceHash)&&!result.includes(initial.clubs[0].title));
  console.log('PASS archived grants preserved, current distinct counts separate, reordered fields accepted,',changes.length,'altered indexes denied.');
  console.log(result);
}
try{run()}catch(e){
  console.error('Class index check failed',e.name,e.stack?.split('\n').filter(x=>x.includes('production-index31.cjs')).slice(0,2));
  process.exitCode=1;
}
