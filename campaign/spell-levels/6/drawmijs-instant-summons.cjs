// PHB p. 235. One object, one previously unused sapphire. The private
// mark does not disclose an object's location or its carrier before use.
'use strict';
const {check,subject,valid}=require('../../spell-rulings/host.cjs');
const {remember,text}=require('../../spell-rulings/knowledge.cjs');
const {bindWorld,effect}=require('../../spell-rulings/routes.cjs');
const L=require('../../spell-rulings/lasting.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {traits}=require('../../spell-engine/conditions.cjs');
const {action}=require('../5/mislead.cjs');
const id='drawmijs-instant-summons',level=6;
function sapphire(s,actor,gem){
  const stock=s.casters[actor].components.items.filter(i=>i.id===gem);
  const item=stock[0];
  check(valid(gem)&&stock.length===1&&item.type==='sapphire'&&item.owner===actor&&
    item.copper>=100000&&item.quantity===1);
  return item;
}
function custody(s,k){
  const t=subject(s,k),holders=[t.heldBy,t.carriedBy,t.wornBy].filter(x=>x!==null);
  check(t.kind==='object'&&t.destroyed===false&&t.occupies===false&&holders.every(valid)&&
    new Set(holders).size<=1);
  const holder=holders[0]??null;
  if(holder){
    const carrier=subject(s,holder);
    check(carrier.kind!=='object'&&carrier.place===t.place&&key(carrier.position)===key(t.position));
  }
  return holder;
}
function inspect(input){
  const {s,q,o}=input;
  const binding=bindWorld(input,{kind:'object',range:5,sight:false});
  const target=q.targets[0],item=subject(s,target),holder=custody(s,target);
  check(o.touch===true&&key(binding.positions[1])===key(item.position)&&o.gem!==target&&
    Number.isFinite(item.weightLb)&&item.weightLb>=0&&item.weightLb<=10&&
    Number.isFinite(item.longestIn)&&item.longestIn>0&&item.longestIn<=72&&
    (q.mode!=='ritual'||o.bookAvailable===true)&&!Object.hasOwn(s.inscribedGems??{},o.gem));
  sapphire(s,q.actor,o.gem);
  return {object:target,gem:o.gem,name:text(item.spokenName),holder,position:item.position,
    weightLb:item.weightLb,longestIn:item.longestIn};
}
const rule={id,level,casting:[[1,'minute']],range:['point','touch',null],duration:['permanent',null,null],
  ritual:true,material:{id:'sapphire',minCopper:100000},copper:100000,inspect,
  items({o},c){check(c.method==='item'&&c.itemId===o.gem&&!c.consume)},
  apply(s,input,{object,gem,name},c){
    (s.inscribedGems??={})[gem]={caster:c.actor,instance:c.instance};
    effect(s,c,gem,0,{object,name,until:null});
  }};
// A new scene must rebind the exact object ID and current custodian.
// An empty hand made available by destroying the held gem is sufficient.
function crush(s,e){
  const r=L.get(s,e,id),u=subject(s,e.actor),c=s.casters[e.actor]?.components;
  check(e.kind==='crush'&&e.actor===r.caster&&e.gem===r.target&&e.spoken===r.name&&
    e.audible===true&&e.accessible===true&&e.custodyApproved===true&&c?.canSpeak&&traits(s,e.actor).canSpeak);
  const gem=sapphire(s,e.actor,e.gem),holder=custody(s,r.object);
  check((gem.held||c.freeHands>0)&&s.inscribedGems[e.gem].instance===r.instance&&
    s.inscribedGems[e.gem].caster===r.caster);
  const out=action(s,e);
  const stock=out.casters[e.actor].components,stone=sapphire(out,e.actor,e.gem);
  if(stone.held){stone.held=false;stock.freeHands++}
  stone.quantity=0;
  const carried=holder!==null&&holder!==e.actor;
  if(carried){
    const d=e.disclosure;
    check(d?.actor===e.actor&&d.holder===holder&&d.object===r.object&&d.revision===s.revision&&
      d.at===s.clock&&d.permitted===true&&d.rough===true);
    remember(out,e.actor,d.who);remember(out,e.actor,d.where);
  }else{
    const me=subject(out,e.actor),t=subject(out,r.object);
    check(e.transferApproved===true&&Array.isArray(me.items)&&
      !Object.entries(out.units).some(([k,v])=>k!==e.actor&&v.items?.includes(r.object)));
    const mine=me.items.filter(k=>k===r.object);
    check(mine.length===Number(holder===e.actor));
    if(!holder)me.items.push(r.object);
    if(t.heldBy!==e.actor)stock.freeHands--;
    check(stock.freeHands>=0&&stock.freeHands<=2);
    Object.assign(t,{heldBy:e.actor,carriedBy:e.actor,wornBy:null,place:u.place,position:{...u.position}});
  }
  out.effects.splice(s.effects.indexOf(r),1);
  out.lastSummons={instance:r.instance,actor:e.actor,transported:!carried};
  return out;
}
module.exports=Object.freeze({id,level,rule,handler:lookup=>L.handler(id,lookup),crush,dispel:(s,e)=>L.dispel(s,e,id)});
