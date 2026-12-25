'use strict';
// PHB p. 230. A bead has no occupants until it explodes. Preserve the
// source on loss of focus, but resolve only on the current private scene.
const {check,sync,subject,stamp}=require('../../spell-rulings/host.cjs');
const S=require('../../spell-world/surfaces.cjs');
const {graph,distance}=require('../../spell-world/geometry.cjs');
const {ignite}=require('../../spell-world/ignition.cjs');
const {ledger}=require('../shared/bonus.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const Roll=require('../../spell-engine/rolls.cjs');
const Focus=require('../../spell-focus.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='delayed-blast-fireball',integer=Number.isSafeInteger;
const rule=S.rule({id,level:7,range:150,seconds:60,material:'guano-and-sulfur',save:true,
  inspect(s,a,f){
    check(!s.pendingBlast&&integer(s.turnNo)&&s.turnNo>=0&&integer(s.clock+60));
    return {center:f.aim(a.center),created:s.turnNo};
  },
  create(s,link,data){
    Object.assign(link.surface,data,{count:12,touches:[]});
  }});
function handler(lookup){
  function spec(row,grant){
    check(row.duration[0][1]==='minute'&&row.duration[0][2]===1&&
      row.saves[0]==='dexterity'&&row.damageTypes[0]==='fire');
    return rule.spec(row,grant);
  }
  return Object.freeze({...rule.handler(lookup),spec});
}
const same=(a,b)=>a?.caster===b.caster&&a.instance===b.instance;
function stage(before,after){
  const lost=before.effects.filter(r=>r.spell===id&&inTime(before,r)&&
    !after.effects.some(t=>t.spell===id&&same(t,r)&&inTime(after,t))&&
    !(same(after.lastBlast,r)&&after.lastBlast.revision===after.revision));
  if(!lost.length)return after;
  const [link]=lost;
  // Never guess an ordering or a position after another action, clock
  // jump past expiry, or an unresolved change of scene.
  check(lost.length===1&&!after.pendingBlast&&!link.suppressed&&after.clock<=link.until&&
    before.sceneStamp===after.sceneStamp&&stamp(after.sceneStamp)&&integer(after.turnNo));
  return {...after,pendingBlast:{link:structuredClone(link),clock:after.clock,
    stamp:after.sceneStamp,revision:after.revision,turn:after.turnNo}};
}
function review(s,e,kind){
  sync(s,e);
  check(e.reviewed===true&&e.kind===kind&&integer(e.turn)&&e.turn===s.turnNo&&
    !s.interrupt&&!s.review&&!s.focusSave&&!s.pendingFall&&!s.pendingContacts&&!s.turn.prompt);
}
function end(s,e){
  review(s,e,'end');
  const link=S.source(s,e,id),t=link.surface;
  check(!s.pendingBlast&&e.actor===link.caster&&e.actor===s.turn.active&&
    e.turn>=t.created&&e.turn>(t.lastEnd??-1));
  const n=structuredClone(s),bead=S.source(n,e,id).surface;
  bead.count++;bead.lastEnd=e.turn;n.revision++;
  return Links.reconcile(s,n);
}
function measure(s,scene,place,center){
  check(scene.id===place&&scene.revision===s.revision);
  const map=graph(S.geometry(s,place)),cells=map.burst(center,20);
  const ids=[],cover=[],objects=[];
  for(const [k,u] of Object.entries(s.units)){
    if(u.place!==place||u.dead||u.destroyed||u.occupies===false)continue;
    const p=map.position(S.point(u.position));
    check((u.width??1)===1);
    if(!S.has(cells,p))continue;
    if(u.kind==='object'){
      // Same simple object contract as Control Water. Equipment and
      // special material rules need an object-owner decision.
      check(u.simpleDamage===true&&integer(u.hp)&&u.hp>0&&integer(u.maxHp)&&u.hp<=u.maxHp&&
        !u.attached&&!u.heldBy&&u.wornBy===null&&u.carriedBy===null&&
        typeof u.flammable==='boolean'&&typeof u.burning==='boolean');
      objects.push(k);
      continue;
    }
    const ray=scene.ray(center,p,k);
    check(typeof ray?.clear==='boolean');
    const bonus=ray.clear?ray.cover:scene.bentCover?.(center,p,k);
    check([0,2,5].includes(bonus));
    ids.push(k);cover.push(bonus);
  }
  return {ids,cover,objects};
}
function explode(s,n,link,scene,center,{rolls,die}){
  const {caster,instance,rank,dc,surface:{place,count}}=link;
  const {ids,cover,objects}=measure(n,scene,place,center);
  const q={id,actor:caster,rank},selection={ids,cover};
  const effect={dc,save:{ability:'dex',half:true},damage:{type:'fire',sides:6,count}};
  Saves.validate(n,q,effect,selection);
  // The shared save reducer rolls one damage packet before the saves.
  // Recover it for objects even when all creature damage was negated.
  const first=rolls.length;
  const events=ids.length||objects.length?Saves.apply(n,q,effect,selection,die,scene):[];
  if(objects.length){
    const rolled=rolls.slice(first,first+count);
    check(rolled.length===count&&rolled.every(r=>r.sides===6));
    const part={type:'fire',sum:rolled.reduce((total,r)=>total+r.value,0)};
    for(const k of objects){
      const u=n.units[k],delta=Roll.damage(u,[part]);
      const ignited=ignite(u);
      u.temp=delta.afterTemp;u.hp=delta.afterHP;
      if(!u.hp)u.destroyed=true;
      events.push({id:k,ignited,hp:u.hp,delta});
    }
  }
  n.revision++;
  n.lastBlast={caster,instance,revision:n.revision,center:S.point(center),count,events,rolls};
  return Links.reconcile(s,n);
}
function detonate(s,e,scene,draw){
  review(s,e,'detonate');
  const pending=s.pendingBlast,link=pending?.link;
  check(link?.spell===id&&link.instance===e.instance&&e.actor===link.caster&&pending.stamp===e.stamp&&
    pending.turn===e.turn&&pending.clock===s.clock&&pending.revision===e.revision&&
    !s.effects.some(t=>t.spell===id&&same(t,link)));
  const n=structuredClone(s);
  delete n.pendingBlast;
  return explode(s,n,link,scene,link.surface.center,ledger(draw));
}
// Contact is an observed host occurrence. A throw needs a reviewed first
// collision, not merely a chosen destination. No free movement is granted.
function touch(s,e,scene,draw){
  review(s,e,'touch');
  const link=S.source(s,e,id),u=subject(s,e.actor),t=link.surface;
  check(!s.pendingBlast&&e.contact===true&&stamp(e.occurrence)&&!t.touches.includes(e.occurrence)&&
    scene.id===t.place&&scene.revision===s.revision&&!u.dead&&u.kind!=='object'&&
    (u.width??1)===1&&integer(u.saves?.dex)&&distance(u.position,t.center)<=5&&
    scene.ray(u.position,t.center)?.clear===true);
  let point;
  if(e.impact){
    const hit=subject(s,e.impact.target);
    point=S.point(hit.position);
    check(e.impact.firstCollision===true&&hit.place===t.place&&!hit.destroyed&&hit.occupies!==false&&
      (hit.kind==='object'?hit.solid===true:!hit.dead)&&distance(u.position,point)<=40&&
      scene.ray(u.position,point,e.impact.target)?.clear===true);
  }
  const n=structuredClone(s),src=S.source(n,e,id),tape=ledger(draw);
  const save=Saves.hasAuras(n)?require('../5/circle-of-power.cjs').save(n,scene,e.actor,
    {key:'dex',dc:link.dc,cover:0,magical:true,half:false,causes:[]},tape.die).save:
    Saves.save(n,e.actor,'dex',link.dc,0,tape.die);
  n.lastBeadTouch={instance:link.instance,actor:e.actor,occurrence:e.occurrence,save,rolls:[...tape.rolls]};
  if(save.passes&&!point){
    src.surface.touches.push(e.occurrence);n.revision++;
    return Links.reconcile(s,n);
  }
  check(Focus.current(n,src.caster)?.instance===src.instance);
  Focus.release(n,src.caster);
  return explode(s,n,link,scene,save.passes?point:t.center,tape);
}
const direct=handler(s=>{
  const a=s.localChoice,prior=s.interrupt?.choice;
  check(a&&stamp(a.token));
  if(prior)check(prior.id===id&&prior.decision===a.token&&prior.revision===a.revision);
  return {[a.token]:prior?{...a,revision:s.revision}:a};
});
module.exports=Object.freeze({...direct,handler,stage,end,detonate,touch});
