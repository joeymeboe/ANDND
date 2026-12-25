'use strict';
// PHB 250. A host contact review describes the current object, including
// incidental contact. Heating it again does not retarget another object.
const {agent,check,World,key,distance,unit,valid,integer,Roll,Attacks,Conditions,save,follow}=require('../../dm-spell-agents.cjs');
const {subject}=require('../../spell-rulings/host.cjs');
const id='heat-metal',level=2;
function review(s,scene,a,k){
  const u=subject(s,k),row=scene.entities.find(r=>r.id===k);
  check(u.kind==='object'&&u.manufactured===true&&u.metal===true&&!u.destroyed&&
    valid(u.instance)&&u.place===a.place&&row?.kind==='object'&&key(row.position)===key(u.position)&&
    a.contactsComplete===true&&Array.isArray(a.contacts)&&integer(a.nextCasterTurn)&&a.nextCasterTurn>s.turnNo);
  const holders=new Set([u.heldBy,u.wornBy].filter(Boolean)),seen=new Set();
  check(holders.size<=1&&!(u.heldBy&&u.wornBy)&&(!u.carriedBy||holders.has(u.carriedBy)));
  const contacts=a.contacts.map(c=>{
    const v=unit(s,scene,a.place,c.id);
    const kind=u.heldBy===c.id?'held':u.wornBy===c.id?'worn':'touch';
    check(!seen.has(c.id)&&v.kind!=='object'&&integer(v.hp)&&integer(v.maxHp)&&kind===c.kind&&
      distance(v.position,u.position)<=(kind==='touch'?5:0)&&
      (kind==='touch'||integer(v.saves?.con))&&typeof c.canDrop==='boolean'&&
      (!c.canDrop||kind==='held'&&!u.secured&&!u.attached));
    holders.delete(c.id);seen.add(c.id);
    return {id:c.id,kind,canDrop:c.canDrop};
  });
  check(!holders.size);
  return {target:k,item:u.instance,contacts,nextCasterTurn:a.nextCasterTurn};
}
function measure(s,q,scene,a){
  check(q.targets.length===1&&a.target===q.targets[0]&&!Conditions.traits(s,q.actor).blinded);
  World.bind(scene,q.actor,{kind:'object',range:60,sight:true},q.targets);
  return review(s,scene,a,a.target);
}
function heat(s,scene,r,d,die){
  const penalties=[];
  const part=d.contacts.length?{type:'fire',...Roll.dice(die,8,r.rank)}:null;
  const events=d.contacts.map(c=>{
    const event={id:c.id};
    Attacks.damage(s,event,part,{magical:true,auraScene:scene},die);
    if(event.delta.damage>0&&c.kind!=='touch'&&!s.units[c.id].dead){
      event.save=save(s,scene,c.id,'con',r.dc,0,die);
      event.dropped=!event.save.passes&&c.canDrop;
      if(event.dropped)Object.assign(s.units[d.target],{heldBy:null,carriedBy:null,loose:true});
      else penalties.push(c.id);
    }
    return event;
  });
  // Damage to the caster can replace the effect list or end the spell.
  const active=s.effects.find(t=>t.spell===id&&t.instance===r.instance&&t.caster===r.caster);
  if(active)Object.assign(active,{penalties,nextCasterTurn:d.nextCasterTurn,turn:s.turnNo});
  return events;
}
function apply(s,scene,r,d,die){
  s.effects.push(Object.assign(r,{target:d.target,item:d.item}));
  return heat(s,scene,r,d,die);
}
function pulse(s,e,scene,draw){
  return follow(s,e,scene,id,'heat','bonus',draw,(out,r,map,die)=>{
    check(e.actor===r.caster&&e.target===r.target&&e.turn>=r.nextCasterTurn);
    const d=review(out,scene,e,r.target);
    check(d.item===r.item);
    return heat(out,scene,r,d,die);
  });
}
function disadvantage(s,k){
  return s.effects.some(r=>r.spell===id&&!r.suppressed&&Conditions.inTime(s,r)&&
    s.turnNo>=r.turn&&s.turnNo<r.nextCasterTurn&&r.penalties.includes(k));
}
module.exports=Object.freeze({...agent({id,level,range:60,material:'iron-and-flame',measure,apply}),pulse,disadvantage});
