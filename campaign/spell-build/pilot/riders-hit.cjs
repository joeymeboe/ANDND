'use strict';
// One confirmed attack including its ordinary damage. Never follow strike()
// with the original damage routine a second time.
const {check,subject}=require('../../spell-rulings/host.cjs');
const Burst=require('../../spell-rulings/bursts.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const {dice,damage}=require('../../spell-engine/rolls.cjs');
const {save}=require('../../spell-levels/5/circle-of-power.cjs');
const A=require('../../spell-engine/attacks.cjs');
const C=require('../../spell-engine/conditions.cjs');
const int=Number.isSafeInteger;
function eligible(d,s,e,r){
  const u=s.units[e.target];
  return !!(r?.armed&&r.caster===e.actor&&r.target===r.caster&&e.hit===true&&e.weaponAttack===true&&
    u&&!u.dead&&(u.kind!=='object'||d.objects&&!u.destroyed)&&
    (d.hit==='any'||e.melee===(d.hit==='melee')));
}
function size(s,k){
  const size=subject(s,k).size;
  check(['tiny','small','medium','large','huge','gargantuan'].includes(size));
  return ['large','huge','gargantuan'].includes(size);
}
function test(s,k,ability,dc,scene,die,condition,better=false){
  const u=subject(s,k);
  check(int(u.saves?.[ability])&&int(dc)&&dc>0);
  let view=s;
  if(better){
    const prior=u.saveModifiers?.[ability];
    const saveModifiers={...u.saveModifiers,[ability]:{...prior,advantage:(prior?.advantage??0)+1}};
    view={...s,units:{...s.units,[k]:{...u,saveModifiers}}};
  }
  return save(view,scene,k,{key:ability,dc,cover:0,magical:true,half:false,
    causes:condition?[condition]:[]},die).save;
}
function blast(s,e,scene){
  Burst.measured(s,{actor:e.actor,targets:[]},scene,{place:scene.id,complete:e.complete});
  const center=s.units[e.target].position;
  const cells=scene.cells.filter(p=>distance(p,center)<=5);
  for(const u of Object.values(s.units))if(u.place===scene.id&&u.kind!=='object'&&!u.dead)
    check(scene.cells.some(p=>key(p)===key(u.position))&&(u.heightCells??1)===1);
  const rows=Burst.victims(s,scene,{place:scene.id},center,cells,'dex');
  check(rows.some(row=>row.id===e.target));
  return rows;
}
function shove(s,e,scene){
  const {actor,target}=e,a=s.units[actor],b=s.units[target],from=b.position,origin=a.position;
  const review={...e,place:scene.id};
  check((a.width??1)===1&&(b.width??1)===1&&!b.rider&&!b.mount&&
    (origin.z??0)===(from.z??0)&&distance(origin,from)>0);
  Burst.laneReady(s,review);
  const path=Burst.lane(s,review,target,p=>distance(origin,p),2,1);
  for(const [i,p] of path.entries()){
    check((p.z??0)===(from.z??0)&&['q','r'].every(axis=>
      (p[axis]-from[axis])*distance(origin,from)===(from[axis]-origin[axis])*5*(i+1)));
  }
  const carried=[];
  for(const [k,u] of Object.entries(s.units)){
    if(u.kind!=='object')continue;
    const owners=[u.heldBy,u.carriedBy,u.wornBy].filter(Boolean);
    if(!owners.includes(target))continue;
    check(new Set(owners).size===1&&u.place===b.place&&u.occupies===false&&key(u.position)===key(from));
    carried.push(k);
  }
  return {path,carried};
}
function thunder(s,k,r,plan){
  const moved=Burst.force(s,{moves:[{id:k,path:plan.path}]},[{id:k,test:{passes:false}}]);
  const u=s.units[k];
  for(const name of plan.carried)s.units[name].position={...u.position};
  if(!C.immunities(s,k).has('prone')&&!C.prevents(s,k,'prone',true)&&
      !C.list(s,k).some(c=>c.kind==='prone'))
    (u.conditions??=[]).push({id:'thunderous-'+r.instance+'-'+k,kind:'prone'});
  return moved;
}
function strike(d,s,e,r,die,scene){
  const k=e.target,u=subject(s,k),object=u.kind==='object',actor=s.units[e.actor];
  check(eligible(d,s,e,r)&&e.actor===e.caster&&e.actor!==k&&actor.place===u.place&&
    scene.entities.some(t=>t.id===k&&t.kind===(object?'object':'creature')&&key(t.position)===key(u.position))&&
    typeof e.critical==='boolean'&&typeof e.magical==='boolean'&&Array.isArray(e.parts)&&e.parts.length>0&&
    e.parts.every(p=>typeof p.type==='string'&&p.type&&int(p.sum))&&
    int(u.hp)&&u.hp>=0&&int(u.maxHp)&&u.maxHp>0&&u.hp<=u.maxHp);
  if(object)check(u.simpleDamage===true&&u.hp>0&&e.objectsReviewed===true&&u.immune?.includes('psychic')&&
    (u.width??1)===1&&(u.heightCells??1)===1&&!u.damageThreshold);
  const thorns=d.id==='hail-of-thorns',loud=d.id==='thunderous-smite',vines=d.id==='ensnaring-strike';
  const rows=thorns?blast(s,e,scene):null;
  const plan=loud&&!object?shove(s,e,scene):null;
  const large=vines&&size(s,k);
  if(!object&&!thorns)check(int(u.saves?.[d.save.slice(0,3)]));
  if(!object&&!thorns&&!loud)check(!s.effects.some(t=>t!==r&&t.spell===d.id&&t.target===k&&
    !t.armed&&C.inTime(s,t)));
  r.armed=false;
  r.target=k;
  r.lastTick=s.turnNo;
  const parts=structuredClone(e.parts),hit={id:k},out={hit};
  if(loud)out.sound={center:{...actor.position},place:actor.place,feet:300};
  if(d.hit==='melee'){
    out.extra={type:d.type,...dice(die,d.sides,d.extra??r.rank,0,e.critical)};
    parts.push(out.extra);
  }
  if(object){
    const delta=damage(u,parts,{crit:e.critical});
    Object.assign(u,{hp:delta.afterHP,temp:delta.afterTemp});
    if(!u.hp)u.destroyed=true;
    hit.delta=delta;
  }else A.damage(s,hit,parts,{crit:e.critical,magical:e.magical,auraScene:scene},die);
  // Defending against the attack can replace the entire effects array.
  // Never revive a concentration link lost to reflected injury.
  const live=s.effects.find(t=>t.spell===r.spell&&t.instance===r.instance&&t.caster===r.caster);
  if(!live)return out;
  const victim=s.units[k];
  if(thorns){
    // After the trigger there is no continuing effect to concentrate on.
    // The caster can be caught in the same burst as the primary target.
    end(s,r);
    out.burst=Burst.hit(s,r,rows.filter(x=>!s.units[x.id].dead),'dex',d.type,Math.min(6,r.rank),
      d.sides,r.dc,die,scene);
    return out;
  }else if(!object&&!victim.dead){
    if(d.id==='searing-smite')return out;
    const condition=vines?'restrained':loud?'prone':'frightened';
    out.save=test(s,k,d.save.slice(0,3),r.dc,scene,die,condition,large);
    if(!out.save.passes){
      if(loud)out.moved=thunder(s,k,r,plan);
      else if(!C.immunities(s,k).has(condition)&&!C.prevents(s,k,condition,true)){
        const conditionId=d.id+'-'+r.instance+'-'+k;
        check(!s.effects.some(t=>t.target===k&&t.conditionId===conditionId)&&
          !s.units[k].conditions?.some(t=>t.id===conditionId));
        Object.assign(live,{condition,conditionId});
        return out;
      }
    }
  }
  end(s,r);
  return out;
}
function end(s,r){
  s.effects=s.effects.filter(t=>t.spell!==r.spell||t.caster!==r.caster||t.instance!==r.instance);
}
function start(d,s,e,r,die,scene){
  const k=r.target,event={id:k};
  check(!r.armed&&e.actor===k&&s.turn.active===k&&e.turnNo===s.turnNo&&e.phase==='start'&&
    int(r.lastTick)&&s.turnNo>r.lastTick&&!s.units[k].dead);
  r.lastTick=s.turnNo;
  if(d.id==='searing-smite'){
    event.save=test(s,k,'con',r.dc,scene,die);
    if(event.save.passes){end(s,r);return event}
  }else if(!C.list(s,k).some(x=>x.id===r.conditionId))return {...event,suppressed:true};
  const part={type:d.type,...dice(die,d.sides,d.id==='searing-smite'?1:r.rank)};
  A.damage(s,event,part,{magical:true,auraScene:scene},die);
  if(s.units[k].dead)end(s,r);
  return event;
}
module.exports={eligible,strike,start,end};
