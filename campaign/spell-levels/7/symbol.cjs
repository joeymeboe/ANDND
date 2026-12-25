'use strict';
// PHB 280. The field reader owns the minute, the grant and payment.
// Only the host knows the inscription, its exemptions or the trigger rule.
const {check,valid,subject}=require('../../spell-rulings/host.cjs');
const {investigate}=require('../../spell-rulings/inscription.cjs');
const H=require('../../spell-rulings/influence.cjs');
const {hit}=require('../../spell-rulings/bursts.cjs');
const {distance,key,graph}=require('../../spell-world/geometry.cjs');
const {location}=require('../../spell-world/relocation.cjs');
const W=require('../../spell-world/wards.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Focus=require('../../spell-focus.cjs');
const Links=require('../../spell-engine/links.cjs');
const Circle=require('../5/circle-of-power.cjs');
const Fear=require('../3/fear.cjs');
const {ledger}=require('../shared/bonus.cjs');
const id='symbol',level=7,integer=Number.isSafeInteger;
const modes={death:['con'],discord:['con'],fear:['wis','frightened'],hopelessness:['cha'],
  insanity:['int'],pain:['con','incapacitated'],sleep:['wis','unconscious'],stunning:['wis','stunned']};
function inspect(s,a,f){
  const {anchor,trigger,rule,container,diameter,mode}=a;
  if(s.context!=='field'){
    // A measured point alone supplies no surface, sight or permission.
    const pin=s.wardSurface;
    check(s.encounter?.castingRounds===id&&s.context===s.encounter.mode&&['room','board'].includes(s.context)&&
      pin?.approved===true&&pin.actor===a.actor&&pin.stamp===a.stamp&&pin.place===a.place&&
      pin.anchor===anchor&&pin.fixed===true&&pin.clear===true&&pin.diameter===diameter&&
      a.contactFree===true&&!container&&trigger==='stand'&&mode==='sleep'&&rule==='threshold'&&
      key(pin.position)===key(f.aim(a.point,5,true)));
  }
  check(a.touch===true&&valid(anchor)&&valid(rule)&&valid(mode)&&Object.hasOwn(modes,mode)&&
    integer(diameter)&&diameter>0&&diameter<=10&&typeof container==='boolean'&&(!container||a.closable===true)&&
    (container?['open','see','read','approach']:['touch','stand','uncover','approach','manipulate']).includes(trigger));
  const center=f.aim(a.point,5);
  return {anchor,trigger,rule,container,diameter,mode,center,origin:center,observed:[]};
}
const rule=W.rule({id,level,range:null,minutes:1,seconds:0,cost:100000,
  material:{id:'mercury-phosphorus-diamond-opal',minCopper:100000,consume:true},inspect,
  apply(n,row,data){W.install(n,{...row,until:null},data)}});
function spec(row){
  check(row.consumes===true&&row.duration[0].join('/')==='permanent//'&&
    row.range.join('/')==='point/touch/'&&row.damageTypes.join('/')==='necrotic');
  return rule.spec(row);
}
const handler=lookup=>Object.freeze({...rule.handler(lookup),spec});
function source(s,e){
  const r=W.get(s,e,id);
  check(e.anchor===r.anchor&&r.place===e.place&&key(r.center)===key(e.at)&&integer(e.turn)&&!s.focusSave);
  return r;
}
function search(s,e,draw){
  const r=source(s,e);check(r.until===null);
  return investigate(s,e,draw,r,'observed');
}
function view(s,observer,place){
  return Object.values(s.wards??{}).filter(r=>r.spell===id&&r.place===place&&W.live(s,r)&&
    r.until===null&&r.observed.includes(observer)&&s.units[observer]?.place===place).map(()=>({found:true}));
}
function carry(s,e){
  const r=source(s,e);
  check(r.until===null&&e.kind==='carry'&&e.continuous===true&&e.toPlace===r.place);
  const to=graph(location(s,r.place)).position(e.to),n=structuredClone(s),ref=W.ref(e.instance);
  if(distance(r.origin,to)>10)delete n.wards[ref];
  else n.wards[ref].center=structuredClone(to);
  n.revision++;return n;
}
function inside(s,scene,r,p){
  check(scene.id===r.place&&scene.revision===s.revision&&scene.cells.some(c=>key(c)===key(p)));
  if(distance(r.center,p)>60)return false;
  const line=scene.ray(r.center,p);
  check(typeof line?.clear==='boolean');return line.clear;
}
function light(s,scene,instance,p){
  const r=s.wards?.[W.ref(instance)];
  return !!(r?.spell===id&&r.until!==null&&W.live(s,r)&&inside(s,scene,r,p));
}
function eligible(s,scene,r,k){
  const u=subject(s,k);
  if(u.place!==r.place||u.dead||u.kind==='object')return false;
  check((u.width??1)===1&&scene.entities.some(v=>v.id===k&&v.kind==='creature'&&key(v.position)===key(u.position)));
  return inside(s,scene,r,u.position);
}
function affect(s,r,k,condition){
  const {caster,instance,rank,mode}=r;
  if(mode==='fear')Fear.failed(s,k);
  if(condition&&Conditions.immunities(s,k).has(condition)||mode==='sleep'&&s.units[k].magicSleepImmune)return false;
  // Another failed exposure refreshes only this source. A success does
  // not clear an earlier failure, or a condition from another spell.
  const prior=s.effects.find(x=>x.spell===id&&x.instance===instance&&x.target===k);
  const until=s.clock+(mode==='sleep'?600:60);
  check(integer(until)&&!prior?.suppressed);
  if(prior)prior.until=until;
  else s.effects.push({spell:id,caster,instance,rank,mode,concentration:false,target:k,start:s.clock,until,
    ...(condition?{condition,conditionId:'symbol-'+instance+'-'+k,magical:true}:{}),
    ...(mode==='fear'?{origin:{...r.center},place:r.place}:{})});
  if(['stunning','sleep','pain'].includes(mode)&&Conditions.traits(s,k).incapacitated)Focus.release(s,k);
  return true;
}
function expose(s,n,r,kind,ids,scene,draw){
  const [ability,condition]=modes[r.mode];
  for(const k of ids){
    const u=subject(n,k);
    check(integer(u.saves?.[ability])&&integer(u.hp)&&integer(u.maxHp)&&u.hp>=0&&u.hp<=u.maxHp);
    if(r.mode==='sleep')check(typeof u.magicSleepImmune==='boolean');
    if(r.mode==='fear')Fear.eligible(n,k);
  }
  const {die,rolls}=ledger(draw);
  let events;
  if(r.mode==='death'){
    events=hit(n,r,ids.map(id=>({id,cover:0})),'con','necrotic',10,10,r.dc,die,scene);
  }else{
    // Resolve the cohort's saves before any failed save can end an aura.
    events=ids.map(id=>({id,...Circle.save(n,scene,id,{key:ability,dc:r.dc,cover:0,
      magical:true,half:false,causes:condition?[condition]:[]},die)}));
    for(const event of events)if(!event.save.passes)event.applied=affect(n,r,event.id,condition);
  }
  n.lastSymbol={kind,instance:r.instance,events,rolls};
  n.revision++;return Links.reconcile(s,n);
}
function trigger(s,e,scene,draw){
  const r=source(s,e),u=subject(s,e.actor);
  check(r.until===null&&e.kind==='trigger'&&e.trigger===r.trigger&&e.rule===r.rule&&e.witnessed===true&&
    typeof e.matches==='boolean'&&typeof e.exempt==='boolean'&&u.place===r.place&&u.kind!=='object'&&!u.dead);
  if(!e.matches||e.exempt||e.trigger==='read'&&Conditions.traits(s,e.actor).canRead===false)return s;
  check(e.complete===true&&integer(s.clock+600));
  const ids=Object.keys(s.units).filter(k=>eligible(s,scene,r,k));
  const n=structuredClone(s);
  Object.assign(n.wards[W.ref(r.instance)],{until:s.clock+600,entered:{},ended:{}});
  return expose(s,n,r,e.kind,ids,scene,draw);
}
// Entry belongs to the current turn, including forced movement on another
// creature's turn. Its mark is independent of activation and turn end.
function repeat(s,e,scene,draw){
  const r=source(s,e),k=e.actor;
  check(r.until!==null&&e.witnessed===true&&eligible(s,scene,r,k));
  const entering=e.kind==='enter';
  if(entering)check(!inside(s,scene,r,e.from)&&key(e.to)===key(s.units[k].position));
  else check(e.kind==='end-turn'&&s.turn.active===k);
  const mark=entering?'entered':'ended';
  check((r[mark][k]??-1)<e.turn);
  const n=structuredClone(s);
  n.wards[W.ref(r.instance)][mark][k]=e.turn;
  return expose(s,n,r,e.kind,[k],scene,draw);
}
function restrictions(s,actor){
  const rows=s.effects.filter(r=>r.spell===id&&r.target===actor&&!r.suppressed&&Conditions.inTime(s,r));
  const has=mode=>rows.some(r=>r.mode===mode);
  const fear=rows.findLast(r=>r.mode==='fear'&&Conditions.list(s,actor).some(c=>c.id===r.conditionId));
  return {discord:has('discord'),hopelessness:has('hopelessness'),insanity:has('insanity'),
    fear:fear?{origin:{...fear.origin},place:fear.place,feet:30}:null};
}
function wake(s,e){
  H.reviewed(s,e);
  const t=subject(s,e.target),u=subject(s,e.actor);
  const sleeping=r=>r.spell===id&&r.mode==='sleep'&&r.target===e.target&&!r.suppressed&&Conditions.inTime(s,r);
  check(!s.focusSave&&s.effects.some(r=>sleeping(r)&&r.instance===e.instance&&r.caster===e.caster));
  const n=structuredClone(s);
  if(e.kind==='damage')check(e.actor===e.target&&integer(e.amount)&&e.amount>0);
  else{
    check(e.kind==='shake'&&e.actor!==e.target&&e.actor===s.turn.active&&s.turn.actions>0&&
      Conditions.traits(s,e.actor).canAct&&u.place===t.place&&distance(u.position,t.position)<=5&&e.clear===true);
    n.turn.actions--;
  }
  n.effects=n.effects.filter(r=>!sleeping(r));n.revision++;
  return Links.reconcile(s,n);
}
module.exports=Object.freeze({id,level,spec,handler,carry,search,view,light,trigger,repeat,restrictions,wake});
