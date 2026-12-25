'use strict';
// An isolated, opt-in House reader. A native advance remains a choice
// record. Only the ordinary replayed award queue can authorize applying it.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,integer}=require('../rules-expansion/record.cjs');
const builder=require('./builder.cjs');
const {care}=require('./builder-care.cjs');
const identity=({creator,cls,name,origin,background,ability,picks})=>
  ({creator,cls,name,origin,background,ability,picks});
function reviewed(a,append){
  const steps=[...(a.advances??[]),...(append?[append]:[])];
  check(steps.length<=2);
  // Stable local acquisition keys identify earned levels, never extra
  // receipts. The reader verifies each original cause on its own ledger.
  const receipts=steps.map((step,i)=>{
    check(step.level===i+2);
    return {source:'house',actor:a.id,level:step.level,base:identity(a),
      id:'house-'+a.id+'-'+step.level,step};
  });
  return builder.session({receipts});
}
function binding(){
  const common=builder.session().bridge;
  return Object.freeze({...common,
    options(a,level,input){
      check(level<=3);
      return reviewed(a).bridge.options(a,level,input);
    },
    extend(row,step,preparedAt){
      return reviewed(row.actor,step).bridge.extend(row,step,preparedAt);
    },
    authorize(a,step,member){
      check(a.level===member?.level&&integer(step.level,2,3)&&a.level+1===step.level&&
        member.queue[0]?.level===step.level&&typeof member.queue[0].cause==='string'&&member.queue[0].cause);
    }
  });
}
function starter(C,name='Sage'){
  const K=C.house43.creator;
  const d=K.defaults('mystic');
  return K.adjust({...d,name,picks:{...d.picks,'mystic-disciplines':['psionic-restoration']}});
}
function party(C,draft){
  const {ally,...hero}=draft;
  C.house43.checkParty(draft);
  for(const d of [hero,ally])if(d.cls==='mystic')check(equal(d,starter(C,d.name)));
}
function choices(C,s,selected){
  const a=s.sheets[s.actor];
  if(a.cls!=='mystic')return C.house43.checkAdvance(a,selected);
  const member=s.awards.members[s.actor];
  check(member.level===a.level&&member.queue[0]?.level===selected.level&&selected.level<=3);
  // The pilot has a single reviewed progression. No arbitrary replacements.
  check(equal(selected.picks,C.house43.level(a,selected.level).picks));
}
function collect(C,E,s,emit,adjacent){
  const actor=s.actor,a=s.sheets[actor],target=actor==='hero'?'ally':'hero';
  if(a.cls!=='mystic'||a.subclass!=='avatar')return;
  const m=s.members[target],t=s.sheets[target],active=s.members[actor];
  if(m.status!=='alive'||m.emerged||m.fallen||!t.hp||t.dead||s.aid||m.drain||
      !a.resources.psi||!adjacent(s,actor,target)||t.hp>=C.profile(t).maxHp)return;
  const p=C.profile(a).mystic;
  if(!p.learning.disciplines.includes('psionic-restoration'))return;
  const pos=([,q,r])=>({q,r,z:0});
  for(let cost=1;cost<=Math.min(p.limit,a.resources.psi);cost++){
    const id='mend-wounds',label='Mend Wounds · '+t.name+' · Action · '+cost+' psi · '+cost+'d8 HP';
    emit('ability',{id,target,cost},label,'ability',{run(rows){
      const serial=s.revision+1;
      const host=reviewed(a).join(C);
      const decision=care(host,s.sheets,{verified:true,actor,target,actionAvailable:true,inReach:true,clear:true,
        quiet:true,healingAllowed:true,id,place:'room',clock:s.clock,serial,cost,
        positions:{[actor]:pos(active.position),[target]:pos(m.position)},
        dice:Array.from({length:cost},()=>E.die(s,8))});
      const result=decision.commit(s.sheets,{id,actor,serial});
      check(result.actionSpent&&result.quote.paid===cost);
      a.resources.psi=result.sheets[actor].resources.psi;
      t.hp=result.sheets[target].hp;
      E.tick(s,6,rows);
      E.effect(rows,'personal.'+id,target,[actor,target],label+' · '+result.healed+' HP restored.',
        {actor,id,target,amount:cost,healed:result.healed,rolls:result.rolls});
    }});
  }
}
module.exports={binding,starter,party,choices,collect};
