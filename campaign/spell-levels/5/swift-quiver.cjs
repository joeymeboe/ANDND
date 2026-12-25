'use strict';
// PHB 279. The equipment owner supplies a measured attack profile. Bonus
// attacks spend the bonus action, not another spell slot. Ephemeral pieces
// never transfer to permanent inventory.
const {ceremony,check,valid,Conditions}=require('../../dm-spell-ceremony.cjs');
const {sync}=require('../../spell-rulings/host.cjs');
const {series,dice,World}=require('../../dm-spell-instant.cjs');
const A=require('../../spell-engine/attacks.cjs');
const id='swift-quiver',level=5;
function current(s,k,ref){
  const b=s.supplies?.[k];
  return valid(ref)&&b?.id===ref&&b.owner===k&&b.kind==='quiver'&&b.approved===true&&b.possession===true;
}
function inspect(s,q,o){
  check(o.touch===true&&current(s,q.actor,o.supply)&&!s.quiverMagic?.[q.actor]);
  const b=s.supplies[q.actor];
  check(b.magical===false&&Number.isSafeInteger(b.quantity)&&b.quantity>0);
  return {supply:b.id,quantity:b.quantity};
}
function apply(s,c,d){
  const k=c.actor,until=s.clock+60;
  (s.quiverMagic??={})[k]={id:d.supply,instance:c.instance,generated:0,until};
  s.effects.push({spell:id,instance:c.instance,caster:k,target:k,rank:c.rank,
    concentration:true,start:s.clock,until});
}
function clean(s,k){
  const r=s.quiverMagic?.[k];
  if(!r)return s;
  const link=s.effects.find(t=>t.spell===id&&t.instance===r.instance&&t.caster===k);
  if(link&&Conditions.inTime(s,link)&&current(s,k,r.id))return s;
  const out=structuredClone(s);
  out.effects=out.effects.filter(t=>!(t.spell===id&&t.instance===r.instance&&t.caster===k));
  delete out.quiverMagic[k];return out;
}
function pair(s,e,scene,draw){
  sync(s,e);
  const k=e.actor,record=s.quiverMagic?.[k],b=s.supplies?.[k],profile=b?.profile;
  check(e.reviewed===true&&e.triggerFree===true&&scene.revision===s.revision&&
    !s.turn.prompt&&!s.pending&&!s.interrupt&&!s.review&&s.turn.active===k&&s.turn.bonus&&
    Conditions.traits(s,k).canAct&&Conditions.active(s,k,id)&&record&&record.instance===e.instance&&
    record.id===e.supply&&current(s,k,record.id)&&b.quantity+record.generated>=1&&
    profile?.reviewed===true&&profile.compatible===true&&Number.isSafeInteger(profile.attack)&&
    Number.isSafeInteger(profile.range)&&profile.range>0&&['str','dex'].includes(profile.ability)&&
    Number.isSafeInteger(profile.flat)&&[4,6,8,10,12].includes(profile.sides)&&
    ['bludgeoning','piercing','slashing'].includes(profile.type)&&typeof profile.magical==='boolean'&&
    Array.isArray(e.targets)&&e.targets.length===2&&e.targets.every(t=>t!==k&&s.units[t]?.hp>0));
  const out=structuredClone(s),rolls=[],events=[],die=series(rolls,draw);
  out.turn.bonus=false;
  for(const target of e.targets){
    if(out.units[target].dead||out.units[target].hp<=0)break;
    const frame=World.bind(scene,k,{kind:'creature',range:profile.range,sight:true},[target]);
    const event=A.attackOnly(out,{actor:k,id},{...profile,weaponAttack:true},frame.result,die);
    events.push(event);
    const box=out.quiverMagic[k];
    if(!box.generated){out.supplies[k].quantity--;box.generated++}
    if(event.attack.passes){
      const part=dice(die,profile.sides,1,profile.flat,event.attack.crit);
      A.damage(out,event,{type:profile.type,...part,sum:Math.max(0,part.sum)},
        {magical:profile.magical,crit:event.attack.crit,auraScene:scene},die);
    }
  }
  out.lastQuiver={actor:k,instance:e.instance,events,rolls};
  out.revision++;return out;
}
const base=ceremony({id,level,casting:[1,'bonus'],range:['point','touch',null],target:{kind:'self',range:0},
  duration:['timed','minute',1],seconds:60,material:'supplied-quiver',focus:true,inspect,apply});
module.exports=Object.freeze({...base,pair,clean});
