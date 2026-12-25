'use strict';
const {check,choice,subject}=require('../../spell-rulings/host.cjs');
const {localSenses}=require('../../spell-rulings/knowledge.cjs');
const C=require('../../spell-engine/conditions.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const Focus=require('../../spell-focus.cjs');
const Fear=require('../../spell-levels/3/fear.cjs');
const integer=Number.isSafeInteger;

function inspect(d,s,q,a,rows){
  const sleep=d.id==='sleep',eligible=[];
  if(!sleep)check(integer(s.turnNo)&&s.turnNo>=0&&integer(a.nextCasterTurn)&&a.nextCasterTurn>s.turnNo);
  for(const {id} of rows){
    const u=subject(s,id);
    check(u.kind!=='object'&&integer(u.hp)&&integer(u.maxHp)&&u.maxHp>0&&u.hp>=0&&u.hp<=u.maxHp&&
      Array.isArray(u.conditionImmunities));
    if(!u.hp||C.list(s,id).some(r=>r.kind==='unconscious'))continue;
    const immune=C.immunities(s,id);
    if(sleep){
      check(C.knownType(u.type));
      if(u.type==='undead'||immune.has('charmed'))continue;
      check(typeof u.magicSleepImmune==='boolean');
      if(u.magicSleepImmune)continue;
    }else{
      const sees=choice(a.canSee,id);
      check(typeof sees==='boolean');
      if(!sees||localSenses(s,id).blinded)continue;
    }
    if(immune.has(d.condition)||C.prevents(s,id,d.condition,true))continue;
    check(!s.effects.some(r=>r.spell===d.id&&r.target===id&&C.inTime(s,r)));
    if(sleep){
      // Reuse the inventory owner's drop rule for ordinary items. A
      // separately simulated object or an unresolved fall needs a host.
      check(Fear.eligible(s,id)&&u.grounded===true&&!u.flying&&!u.airborne&&
        !Object.values(s.units).some(t=>t.kind==='object'&&t.heldBy===id));
    }
    eligible.push({id,hp:u.hp});
  }
  // The host breaks only equal-current-HP ties. It cannot reorder larger
  // targets, add an absent creature or redirect leftover points.
  if(new Set(eligible.map(t=>t.hp)).size<eligible.length){
    check(Array.isArray(a.order)&&new Set(a.order).size===a.order.length&&
      eligible.every(t=>a.order.includes(t.id)));
    eligible.sort((x,y)=>a.order.indexOf(x.id)-a.order.indexOf(y.id));
  }
  eligible.sort((x,y)=>x.hp-y.hp);
  return {eligible,through:sleep?null:a.nextCasterTurn,count:d.dice+(q.rank-1)*d.extra};
}
function apply(d,s,link,plan,roll){
  const {sum}=dice(roll,d.sides,plan.count);
  let remaining=sum;
  const events=[];
  for(const {id,hp} of plan.eligible){
    if(remaining<hp)break;
    remaining-=hp;
    const conditionId=d.id+'-'+link.instance+'-'+id;
    const row={...link,target:id,condition:d.condition,conditionId};
    if(plan.through!==null)Object.assign(row,{until:null,through:plan.through});
    s.effects.push(row);
    check(C.unique(s,id,conditionId));
    events.push({id,hp,conditionId});
  }
  s.last.local.pool={sum,remaining};
  if(d.id==='sleep')for(const {id,conditionId} of events){
    Focus.release(s,id);
    Fear.failed(s,id);
    if(!C.immunities(s,id).has('prone')&&!C.list(s,id).some(r=>r.kind==='prone')){
      const key=conditionId+'-prone';
      (s.units[id].conditions??=[]).push({id:key,kind:'prone'});
      check(C.unique(s,id,key));
    }
  }
  return events;
}
function wake(s,e){
  check(!s.focusSave);
  return require('../../spell-rulings/influence.cjs').wake(s,e,'sleep');
}
module.exports=Object.freeze({inspect,apply,wake});
