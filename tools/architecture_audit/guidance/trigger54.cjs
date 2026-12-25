'use strict';
const fs=require('node:fs'),A=require('assert/strict'),T=require('../../../tests/class-board54.cjs');
const {Characters:C,createTactics,Square}=require('../../../campaign/game-runtime.cjs'),K=C.house43.creator;
const split=require('../../../campaign/split-level.cjs').encounter.map,out=[];
const room={format:split.format,id:'test',feet:5,entry:'dock',revision:1,start:{hero:[0,0],ally:[0,1]},
 encounter:{...split.encounter,template:'animated-armor',pickup:false,at:[2,0]},
 floors:[{id:'dock',theme:'hall',name:'Practice',rows:['....','....','....'],links:[],scale:{x:[4,160,20],y:[3,120,15],tolerance:0}}]};
delete room.encounter.pickup;
const classes={paladin:'compelled-duel',druid:'entangle',ranger:'ensnaring-strike',wizard:'feather-fall'};
function start(cls,level,m,seed=8,edit=()=>{}){
 const d=K.defaults(cls);edit(d);
 const s=T.actors(m,seed,cls,K.party(d,K.defaults('fighter')));
 for(let n=2;n<=level;n++)s.actors.hero=C.growth.apply(s.actors.hero,{level:n,picks:C.house43.level(s.actors.hero,n).picks});
 return T.engage(m,s);
}
for(const [cls,id] of Object.entries(classes))for(const level of [3,4,5]){
 const m=cls==='wizard'?split:room;
 let b=start(cls,level,m);
 const pick=()=>T.choices(m,b).filter(v=>v.intent.aim?.action===id);
 if(id==='entangle'){
   A.equal(pick().length,0);
   const free=T.choices(m,b).find(v=>v.label.startsWith('Stow Scimitar'));
   A(free);b=T.confirm(m,b,free.intent.aim);
 }
 if(id==='feather-fall'){
   const v=T.choices(m,b).find(a=>a.intent.aim?.action==='move'&&a.intent.aim.cell.q===2&&a.intent.aim.cell.r===3);
   const next=T.confirm(m,b,v.intent.aim);A.equal(next.battle.pending.kind,id);T.verify(m,structuredClone(next));
   const options=T.choices(m,next);
   A.equal(options.length,2);
   for(const row of options){
     const {intent}=row,accepted=intent.accept,actorId=T.owner(next);
     const after=T.roll(m,next,{intent,actorId,revision:next.revision});T.verify(m,structuredClone(after));
     A.equal(next.actors.hero.slots[0]-after.actors.hero.slots[0],Number(accepted));
     if(accepted)A.equal(next.actors.hero.hp,after.actors.hero.hp);
     A.throws(()=>T.roll(m,after,{intent,actorId,revision:next.revision}));
     out.push({cls,level,id,accepted,head:next.sample,result:after.sample});
   }
 }else{
   const actions=pick();if(cls==='ranger'&&level<5){A(!b.actors.hero.prepared.includes(id));A.equal(actions.length,0);continue}A(actions.length,id);
   for(const rank of new Set(actions.map(a=>a.intent.aim.slot))){
     const row=actions.find(x=>x.intent.aim.slot===rank);
     const result=T.confirm(m,b,row.intent.aim);
     A.equal(b.actors.hero.slots[rank-1]-result.actors.hero.slots[rank-1],1);
     T.verify(m,structuredClone(result));
     A.throws(()=>T.confirm(m,b,{...row.intent.aim,slot:4}));
     out.push({cls,level,id,rank,decision:row.label,head:b.sample,result:result.sample});
   }
 }
}
const close=structuredClone(room);close.encounter.at=[1,0];
for(const id of ['booming-blade','green-flame-blade'])for(const level of [3,4,5]){
 const b=start('wizard',level,close,8,d=>d.picks['class-cantrips'][0]=id);
 const rows=T.choices(close,b).filter(v=>v.intent.aim?.action===id);
 A.equal(rows.length,id==='booming-blade'?1:2);
 for(const {intent:{aim},label} of rows){
   const result=T.confirm(close,b,aim);T.verify(close,structuredClone(result));
   const dice=result.battle.rolls.filter(r=>r.kind===id);
   A.deepEqual(dice.map(r=>r.sides),Array(level<5?0:2+Number(!!aim.targets)).fill(8));
   A.equal(result.actors.ally.hp<b.actors.ally.hp,!!aim.targets);
   A.equal(label.includes('Party at risk'),!!aim.targets);
   A.deepEqual(result.actors.hero.slots,b.actors.hero.slots);
   out.push({id,level,label,dice,head:b.sample,result:result.sample});
 }
}
fs.writeFileSync('private/architecture-audit/5.4/ui/triggers.json',JSON.stringify(out,null,1));console.log(out.length);
