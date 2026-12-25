// Invoked by the local comparison over stdin. No private output, logs or files.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs');
const {Area:A,AreaPlay:P,AreaStore:V}=require('../campaign/game-runtime.cjs');
const {review}=require('../campaign/return37.cjs');
const {build,exercise,tag}=require('./production-source/route-matrix.cjs');

function survey(area,idx){
  let play=P.create(area,{play:String(idx+5).repeat(24),seed:[0,19][idx],rng:2});
  const send=action=>{play=P.step(area,play,P.request(area,play,action))};
  if(idx)send({verb:'switch'});
  const actor=play.actor,other=idx?'hero':'ally';
  const routes=area.routes.slice();
  if(idx)routes.reverse();
  for(const r of routes){
    a([r.from,r.to].includes(area.entry));
    const action={verb:'go',id:r.id};
    send(action);
    a.notEqual(play.at[actor],area.entry);
    for(const op of P.options(area,play)){
      if(['inspect','talk','take'].includes(op.verb))
        send({verb:op.verb,id:op.id});
    }
    send(action);a.equal(play.at[actor],area.entry);
  }
  a.equal(play.owners[area.items[0].id],actor);
  a(play.known[actor].length>0);a.deepEqual(play.known[other],[]);
  return {area,play,board:null,draft:''};
}
async function run(){
  const inputs=JSON.parse(fs.readFileSync(0,'utf8'));
  const reader=inputs.map(x=>A.read(JSON.stringify(x.area)));
  const check=inputs.map((x,i)=>review(reader[i],x.reference));
  const matrix=build();
  a.equal(tag(matrix),'444b61984d9affe8a8c151891765365ca1641d58255187b747af95e42af84c62');
  const totals={isolated:inputs.length,traces:0,directions:0,steps:0,portable:0,foreign:0};
  for(const i of [0,1]){
    const cases=[];
    for(const idx of [0,1]){
      const slot=i?survey(reader[i],idx):exercise(reader[i],matrix,idx,[0,19][idx]).slot;
      const initial=check[i].trace(slot);
      const raw=await V.backup(slot);
      await a.rejects(()=>V.restore(raw,undefined,[reader[1-i]]));
      a.throws(()=>check[1-i].trace(slot));
      const bad=structuredClone(slot);
      bad.play.owners[slot.area.items[0].id]=idx?'hero':'ally';
      a.throws(()=>check[i].trace(bad));
      totals.foreign+=3;
      const restored=await V.restore(raw,undefined,[reader[1-i],reader[i]]);
      a.deepEqual(restored,slot);
      a.deepEqual(check[i].trace(restored),initial);
      a(initial.arrivals.every(x=>x.party===1&&x.actor===(idx?'ally':'hero')));
      a.equal(new Set(initial.arrivals.map(x=>x.obligation)).size,reader[i].routes.length*2);
      a.equal(initial.fares+initial.paused+initial.retraced,0);
      totals.steps+=initial.arrivals.length;totals.portable++;totals.traces++;
      cases.push(restored);
    }
    const {coverage}=check[i].compare(cases);
    a(coverage.complete);totals.directions+=coverage.passed;
  }
  process.stdout.write(JSON.stringify(totals));
}
run().catch(e=>{
  const lines=e.stack.split('\n').flatMap(l=>l.match(/return37(?:-local)?\.cjs:\d+/g)||[]);
  console.error('HALT',e.name,lines.slice(0,5).join(' '));process.exitCode=1;
});
