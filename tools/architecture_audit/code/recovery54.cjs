'use strict';
const {fixture}=require('./journey54.cjs'),A=require('node:assert/strict'),fs=require('node:fs');
const C=require('../../../campaign/game-runtime.cjs').Characters,K=C.house43.creator;
const druid=K.defaults('druid');
druid.picks['class-prepared'][0]='detect-magic';
const f=fixture({partyBuild:K.party(K.defaults('wizard'),druid)});
f.train();
const choose=re=>{const o=f.offers().find(x=>re.test(x.label));A(o,String(re));f.act(o)};
for(const id of ['hero','ally']){
 if(f.state.play.actor!==id)f.act(f.offers().find(x=>x.op==='switch'));
 choose(/Detect Magic.*Slot 3/);A.deepEqual(f.state.play.sheets[id].slots,[4,3,1]);
}
choose(/^Short rest/);
console.log(f.offers().map(o=>o.label).slice(0,5));
const dir='private/architecture-audit/5.4/code/';
const prior=require('../../../private/architecture-audit/5.4/code/before-recovery/rest.json');
let state=f.state;
for(const row of prior.branches){
 A.equal(row.head,f.dm.head(state));
 A(f.dm.scene(state).actions.some(x=>x.id===row.choice));
 state=f.dm.choose(state,{id:row.choice,head:row.head});
 if(state.play.pending)state=f.dm.choose(state,{id:f.dm.scene(state).actions.find(x=>x.op==='confirm').id,head:f.dm.head(state)});
}
A.equal(f.dm.head(state),prior.head);f.dm.restore(JSON.parse(JSON.stringify(state)),prior.head);
const {generation}=require('../../../campaign/offline/pack/index.cjs');
const dm=f.dm,engine=require('../../../campaign/offline/sync/engine.cjs').bind(dm,generation);
let raw=null,cp;
const phone=require('../../../campaign/offline/sync/phone.cjs').open({store:{read:()=>raw,write(p,before,next){A.equal(raw,before);raw=next}},dm,generation});
const {play,seed,partyBuild}=f.input,operation=n=>n.toString(16).padStart(32,'0');
cp=phone.commit({op:'new',campaign:'mine',play,width:390,operation:operation(1),draft:partyBuild,seed});
function save(id){
 while(cp.revision<f.commands.length){
  const n=cp.revision,{stamp}=engine.inspect(cp),{advance}=f.state.play.history[n];
  cp=phone.commit({op:'choose',play,width:390,operation:operation(n+2),stamp,choice:f.commands[n],routine:0,...advance?{advance}:{}});
 }
 A.equal(cp.snapshot.head,dm.head(f.state));
 fs.writeFileSync(dir+id+'.json',raw,{mode:0o600});
}
const rows=[];
for(const [k,id] of [['ally','natural-recovery'],['hero','arcane-recovery']]){
 save(id); A(!C.house43.inactive(id));
 const offer=f.offers().find(o=>/Recovery.*level 3/.test(o.label));A(offer);f.act(offer);
 const a=f.state.play.sheets[k];
 A.deepEqual(a.slots,[4,3,2]);A.equal(k==='hero'?a.recovery:a.resources[id],0);
 A(!f.offers().some(o=>o.label.includes('Recovery')));
 A.throws(()=>f.dm.choose(f.state,{id:offer.id,head:f.dm.head(f.state)}));
 rows.push({id,level:a.level,after:a.slots,remaining:0,staleRefused:true});
 choose(/Finish/);
}
f.resume();
fs.writeFileSync(dir+'recovery.json',JSON.stringify({prior:prior.head,rows,head:f.dm.head(f.state)},null,1)+'\n');
