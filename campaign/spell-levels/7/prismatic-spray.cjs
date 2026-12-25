'use strict';
// PHB 2014 p. 267. Resolve one Dexterity save per creature, including
// a double ray. Color assignment stays in the private cast journal.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,sync,choice,subject,valid}=require('../../spell-rulings/host.cjs');
const {instant}=require('../../spell-rulings/instant.cjs');
const {directed,victims}=require('../../spell-rulings/bursts.cjs');
const {hash}=require('../../spell-world/surfaces.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const R=require('../../spell-world/relocation.cjs');
const {series,dice,Conditions}=require('../../dm-spell-instant.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const {simultaneous}=require('../../spell-engine/attacks.cjs');
const Focus=require('../../spell-focus.cjs');
const Links=require('../../spell-engine/links.cjs');
const Circle=require('../5/circle-of-power.cjs');
const Gate=require('../4/gate-seal.cjs');
const Sanctum=require('../4/mordenkainens-private-sanctum.cjs');
const Forbiddance=require('../6/forbiddance.cjs');
const id='prismatic-spray',level=7;
const colors=[null,'fire','acid','lightning','poison','cold'];
function inspect(s,q,scene,a){
  const cells=directed(s,q,scene,a,'cone',60);
  const hits=victims(s,scene,a,s.units[q.actor].position,cells,'dex');
  const result={ids:hits.map(x=>x.id),cover:hits.map(x=>x.cover)};
  // Bind all potential aura benefits before the first random color.
  const effect={save:{ability:'dex',half:true},damage:{type:'poison'},repeat:{condition:'blinded'}};
  Saves.validate(s,q,effect,result);
  check(s.turnNo>=0);
  for(const k of result.ids){
    const u=subject(s,k);
    check(Number.isSafeInteger(u.saves.con)&&Number.isSafeInteger(u.saves.wis)&&
      Array.isArray(u.conditionImmunities)&&!s.effects.some(r=>r.spell===id&&r.target===k&&
        r.condition!=='petrified'&&Conditions.inTime(s,r)));
  }
  const auras=Saves.hasAuras(s)?Saves.measure(s,effect,result,scene):null;
  return {cells,hits,auras,turn:s.turnNo,effects:hash(s.effects)};
}
function rays(die){
  const first=die(8);
  if(first!==8)return [first];
  const pair=[];
  // A malformed source which never supplies a legal color aborts the
  // transaction. Do not turn a second 8 into another pair or pick a color.
  for(let i=0;i<128&&pair.length<2;i++){
    const color=die(8);
    if(color!==8)pair.push(color);
  }
  check(pair.length===2);
  return pair;
}
function apply(s,c,plan,dc,die,scene){
  const events=plan.hits.map(({id:k,cover})=>{
    const selected=rays(die),half=selected.some(n=>colors[n]);
    const causes=selected.includes(7)?['blinded']:[];
    const {save,negated}=Circle.save(s,scene,k,{key:'dex',dc,cover,magical:true,half,causes},die);
    return {id:k,rays:selected,save,negated};
  });
  // Share each color's damage across its recipients. Two occurrences
  // of the same damaging ray on one target receive two separate rolls.
  const packets=new Map();
  const damaging=events.filter(e=>e.rays.some(n=>colors[n]));
  simultaneous(s,damaging,null,scene,die,event=>event.rays.filter(n=>colors[n]).map((n,i,all)=>{
    const name=n+'-'+Number(i>0&&all[0]===n);
    if(!packets.has(name))packets.set(name,{type:colors[n],...dice(die,6,10)});
    return packets.get(name);
  }));
  for(const {id:k,rays,save} of events){
    if(save.passes||s.units[k].dead)continue;
    const link={spell:id,caster:c.actor,instance:c.instance,target:k,rank:c.rank,dc,start:s.clock,
      until:null,concentration:false,instantaneous:true,castTurn:plan.turn};
    // Identical conditions do not stack. A violet transport check survives
    // a cure for blindness alone, so it has its own non-condition row.
    for(const ray of new Set(rays)){
      if(ray<=5)continue;
      const condition=ray===6?'restrained':'blinded',conditionId=id+'-'+c.instance+'-'+k+'-'+ray;
      if(ray===7)s.effects.push({...link,ray,pendingViolet:true});
      if(Conditions.immunities(s,k).has(condition)||Conditions.prevents(s,k,condition,true))continue;
      s.effects.push({...link,ray,condition,conditionId,...(ray===6?{successes:0,failures:0,lastTurn:-1}:{})});
      check(Conditions.unique(s,k,conditionId));
    }
  }
  return {events};
}
function handler(lookup){
  const h=instant({id,level,components:'VS',shape:'cone',range:60,save:true,inspect,apply},lookup);
  return Object.freeze({...h,spec(row){
    check(equal(row.saves,['dexterity','constitution','wisdom'])&&equal(row.damageTypes,colors.slice(1).sort()));
    return h.spec(row);
  }});
}
function stage(s,e,kind){
  sync(s,e);
  check(e.kind===kind&&e.reviewed===true&&e.actor===s.turn.active&&Number.isSafeInteger(e.turn)&&
    e.turn===s.turnNo&&!s.pending&&!s.interrupt&&!s.review&&!s.turn.prompt&&!s.pendingContacts&&
    !s.focusSave&&!s.pendingFall&&!s.travelPending&&!s.spellPath);
  return structuredClone(s);
}
function repeat(n,r,ability,die,sceneFor){
  const scene=sceneFor?.(n,r.target);
  check(Number.isSafeInteger(subject(n,r.target).saves?.[ability])&&
    (!Saves.hasAuras(n)||scene?.revision===n.revision&&scene.id===n.units[r.target].place));
  return Circle.save(n,scene,r.target,{key:ability,dc:r.dc,cover:0,magical:true,half:false,
    causes:ability==='con'?['petrified']:[]},die).save;
}
// The original Dex save selects the restraint. The tally is of the
// subsequent end-of-turn Constitution saves, never consecutive only.
function endTurn(s,e,draw,sceneFor){
  const n=stage(s,e,'end-turn'),k=e.actor,rolls=[];
  const active=n.effects.filter(r=>r.spell===id&&r.ray===6&&r.target===k&&r.caster===e.caster&&
    r.instance===e.instance&&r.condition==='restrained'&&!r.suppressed&&Conditions.inTime(n,r));
  const r=active[0];
  check(active.length===1&&!n.units[k].dead&&e.turn>=r.castTurn&&e.turn>r.lastTurn&&
    [r.successes,r.failures].every(x=>Number.isInteger(x)&&x>=0&&x<3));
  const save=repeat(n,r,'con',series(rolls,draw),sceneFor);
  r.lastTurn=e.turn;
  if(save.passes)r.successes++;else r.failures++;
  if(r.successes===3)Conditions.remove(n,k,r.conditionId);
  if(r.failures===3){
    if(Conditions.immunities(n,k).has('petrified'))Conditions.remove(n,k,r.conditionId);
    else{
      r.condition='petrified';r.conditionId+='-stone';
      check(Conditions.unique(n,k,r.conditionId));
      if(n.casters[k])Focus.release(n,k);
    }
  }
  n.revision++;
  return {world:Links.reconcile(s,n),rolls,save,successes:r.successes,failures:r.failures};
}
// Only the DM selects the other plane and exact authorized destination.
// No guessed fallback, unreviewed contact or split equipment transfer.
function route(s,k,e){
  const u=subject(s,k),a=choice(e.destinations,k);
  const from=R.location(s,u.place),to=R.location(s,a.place),position=R.measured(s,a.place,a.position);
  check(a.reviewed===true&&e.contactFree===true&&valid(from.plane)&&valid(to.plane)&&from.plane!==to.plane&&
    to.landingComplete===true&&to.landingOrder.some(p=>key(p)===key(position))&&
    [a.position.q,a.position.r,a.position.z??0].every(Number.isSafeInteger)&&
    (u.width??1)===1&&u.occupies!==false&&!s.banishmentTransit?.[k]&&!s.banishments?.[k]&&
    !s.blinkTransit?.[k]&&!s.etherealTransit?.[k]&&!s.controlled?.actors[k]&&!s.stride);
  const places=[u.place,a.place];
  check(!Object.values(s.areas??{}).some(x=>(!x.place||places.includes(x.place))&&(x.onEntry||x.movable||x.barrier))&&
    !Object.values(s.shelters??{}).some(x=>places.includes(x.place))&&
    !Object.values(s.wards??{}).some(w=>places.includes(w.place)&&w.spell==='magic-circle'&&Conditions.inTime(s,w))&&
    !s.effects.some(r=>Conditions.inTime(s,r)&&(places.includes(r.surface?.place)||
      r.spell==='hallow'&&places.includes(r.place))));
  const gear=[];
  for(const [name,item] of Object.entries(s.units)){
    if(item.kind!=='object')continue;
    const owners=[item.wornBy,item.heldBy,item.carriedBy].filter(Boolean);
    if(!owners.includes(k))continue;
    check(new Set(owners).size===1&&item.occupies===false&&item.place===u.place&&key(item.position)===key(u.position));
    gear.push(name);
  }
  const blocked=Gate.blocks(s,{kind:'planar',from:u,to:a})||!Forbiddance.permits(s,a.place,position,'planar')||
    Sanctum.blocks(s,u.place,'planes',u.position)||Sanctum.blocks(s,a.place,'planes',position)||
    !require('./divine-word.cjs').permits(s,k,to.plane);
  return {k,place:a.place,position,gear,blocked};
}
function place(s,orders){
  let next=s;
  for(const dest of new Set(orders.map(o=>o.place))){
    const batch=orders.filter(o=>o.place===dest);
    next=R.placeAll(next,dest,batch.map(({k,position})=>({id:k,position})));
    for(const {gear,k} of batch)for(const item of gear)
      Object.assign(next.units[item],{place:dest,position:{...next.units[k].position}});
  }
  return next.units;
}
function start(s,e,draw,sceneFor){
  const n=stage(s,e,'start'),rolls=[],die=series(rolls,draw);
  const same=r=>r.spell===id&&r.ray===7&&r.caster===e.actor&&r.instance===e.instance;
  const pending=n.effects.filter(r=>same(r)&&r.pendingViolet);
  check(e.firstAfterCast===true&&pending.length>0&&pending.every(r=>e.turn>r.castTurn&&
    !r.suppressed&&Conditions.inTime(n,r))&&new Set(pending.map(r=>r.target)).size===pending.length);
  const live=pending.filter(r=>!subject(n,r.target).dead),routes=live.map(r=>route(n,r.target,e));
  place(n,routes.filter(r=>!r.blocked));
  const orders=[];
  const events=live.map((r,i)=>{
    const save=repeat(n,r,'wis',die,sceneFor),moved=!save.passes&&!routes[i].blocked;
    if(moved)orders.push(routes[i]);
    return {id:r.target,save,moved};
  });
  n.units=place(n,orders);
  n.effects=n.effects.filter(r=>!same(r));
  n.revision++;
  return {world:Links.reconcile(s,n),rolls,events};
}
module.exports=Object.freeze({id,level,handler,start,endTurn});
