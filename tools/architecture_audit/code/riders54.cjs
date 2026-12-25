'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{fixture}=require('./journey54.cjs');
const K=require('../../../campaign/game-runtime.cjs').Characters.creator2;
const dm=require('../../../campaign/dm-house43.cjs').open();
const report=[];
for(const cls of ['ranger','rogue']){
 for(let seed=9;seed<=9&&!report.some(r=>r.cls===cls);seed++){
  const f=fixture({seed,partyBuild:K.party(K.defaults(cls),K.defaults('fighter'))},dm);
  f.train();f.reach('mine-den-patrol-charge');
  const C=require('../../../campaign/game-runtime.cjs').Characters;
  console.log(cls,seed,C.profile(f.state.play.sheets.hero).features.filter(s=>/slayer|sneak/.test(s)));
  for(let n=0;n<38&&f.state.play.fight&&!f.state.play.ending;n++){
   const state=f.state,s=state.play,k=s.actor,g=s.fight,options=f.offers();
   const distance=p=>Math.min(...g.origins.filter((q,i)=>q&&g.hp[i]).map(q=>Math.max(Math.abs(q[1]-p[1]),Math.abs(q[2]-p[2]))));
   const moves=options.filter(a=>a.target?.action==='move').sort((l,r)=>distance(l.target.key)-distance(r.target.key));
   const best=moves.find(a=>distance(a.target.key)<distance(s.members[k].position));
   const by=id=>options.find(a=>a.target?.action===id&&!a.target.rider);
   const rider=options.find(a=>a.target?.rider);
   if(rider){
     const plain=options.find(a=>a.target?.action===rider.target.action&&a.target.key===rider.target.key&&!a.target.rider);
     assert(plain);assert.notEqual(plain.id,rider.id);
     const view=dm.view(state);assert(view.actions.some(a=>a.id===rider.id));
     const head=dm.head(state);
     const apply=opt=>{
       let next=dm.choose(state,{head,id:opt.id});
       if(next.play.pending)next=dm.choose(next,{head:dm.head(next),id:dm.scene(next).actions.find(a=>a.op==='confirm').id});
       return next;
     };
     const normal=apply(plain),reward=apply(rider);
     const flag=cls==='rogue'?'sneakUsed':'colossusUsed';
     assert(!normal.play.fight?.effects[k][flag]);
     if(reward.play.fight?.effects[k][flag]){
       const after=dm.head(reward);
       assert(!dm.scene(reward).actions.some(x=>x.target?.rider===rider.target.rider));
       assert.throws(()=>dm.choose(reward,{id:rider.id,head}));
       assert.deepEqual(dm.restore(JSON.parse(JSON.stringify(reward)),after),reward);
       report.push({cls,seed,head,after,option:rider.target.rider,n:rider.target.dice,plain:dm.head(normal),restored:true});
       break;
     }
   }
   const a=by('decline')||best||by('strike')||by('end');
   if(!a)break;f.act(a);
  }
 }
}
console.log(report.map(v=>v.option));
assert.equal(report.length,2);
fs.writeFileSync('private/architecture-audit/5.4/code/riders.json',JSON.stringify(report,null,1)+'\n');
