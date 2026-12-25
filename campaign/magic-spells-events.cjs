'use strict';
// Desktop only. Read consecutive trusted resolutions, never previews or
// journal heads alone. Visibility is a positive, per-view host decision.
// The callback receives private primitives and MUST NOT go on the wire.
const {isDeepStrictEqual:equal}=require('node:util');
const {completed}=require('./spell-engine/completion.cjs');
const anchors=new Set(['actor','source','target']);
const int=Number.isSafeInteger;
const missile='magic-missile',arrow='melfs-acid-arrow';
function project(steps,authorize){
  if(!steps.length||typeof authorize!=='function')return [];
  const {select}=require('./magic-spells.cjs');
  const result=[];
  for(const step of steps){
    const allowed=authorize(Object.freeze(step));
    if(!allowed||!anchors.has(allowed.from)||!anchors.has(allowed.to))continue;
    const {from,to}=allowed;
    // A witnessed launch can be less informative than its actual result.
    if(allowed.phase!==undefined&&allowed.phase!=='cast'&&allowed.phase!==step.phase)continue;
    const phase=allowed.phase??step.phase;
    const element=step.element??allowed.element;
    if(allowed.element!==undefined&&element!==allowed.element)continue;
    if(allowed.mode!==undefined&&step.mode!==undefined&&allowed.mode!==step.mode)continue;
    const recipe=select(step.id,{mode:step.mode??allowed.mode,phase,element});
    if(!recipe)continue;
    const {kind,material}=recipe;
    // Preserve visible order. After filtering, adjacent indistinguishable
    // darts share a lane group without disclosing hidden gaps or indices.
    const last=result.at(-1);
    if((step.id===missile||step.id==='scorching-ray')&&last&&last.from===from&&last.to===to&&last.phase===phase&&
      last.kind===kind&&last.material===material&&last.count<12)last.count++;
    else result.push({kind,material,phase,from,to,count:1});
  }
  return result;
}
function darts(base,targets,events){
  if(base.rank<1||base.rank>7||targets.length!==base.rank+2)return [];
  const groups=new Map(events.map(e=>[e.id,e]));
  if(groups.size!==events.length||new Set(targets).size!==groups.size)return [];
  for(const [id,e] of groups){
    if(e.n!==targets.filter(k=>k===id).length||!e.n||
       !(e.blocked||e.ward?.passes===false||Array.isArray(e.darts)))return [];
  }
  return targets.map(target=>{
    const e=groups.get(target);
    const phase=e.blocked||e.ward?.passes===false?'block':'hit';
    return {...base,target,phase};
  });
}
function delayed(before,after){
  const tick=after.lastAcidArrow;
  if(!tick||equal(tick,before.lastAcidArrow)||tick.event?.skipped||
    tick.event?.part?.type!=='acid'||tick.turn!==before.turnNo||
    tick.event.id!==before.turn.active||after.acidArrows?.some(m=>m.instance===tick.instance))return [];
  const mark=before.acidArrows?.find(m=>m.instance===tick.instance&&m.target===tick.event.id&&
    m.body===before.units[m.target].instance&&m.due===tick.turn);
  return mark?[{id:arrow,instance:mark.instance,actor:mark.caster,target:mark.target,
    rank:mark.rank,mode:'delayed',phase:'hit'}]:[];
}
function resolved(before,after){
  if(!int(before?.revision)||after?.revision!==before.revision+1||
    after.pending||after.interrupt||after.review)return [];
  const c=completed(before,after);
  if(!c)return delayed(before,after);
  const {id,actor,rank,instance,targets}=c;
  const {choice,events=[],local}=after.last;
  if(!int(rank)||rank<0||rank>7||!Array.isArray(events)||
     local&&(local.id!==id||local.instance!==instance))return [];
  const base={id,actor,instance,rank,funding:choice.mode};
  if(id===missile)return darts(base,targets,events);
  const out=[];
  for(const e of events){
    if(e.skipped||e.backfire||e.mirror?.redirected||e.burst)continue;
    if(e.attack&&typeof e.attack.passes==='boolean'&&typeof e.id==='string'){
      const phase=e.blocked||e.sanctuary?.passes===false?'block':e.attack.passes?'hit':'miss';
      const step={...base,target:e.id,phase};
      if(id==='chromatic-orb'||id==='chaos-bolt')step.element=e.part?.type;
      out.push(step);
      if(id===arrow&&phase==='miss'&&e.part?.type==='acid')
        out.push({...base,target:e.id,mode:'miss',phase:'hit'});
    }
  }
  // A single approved blast at the original impact point, regardless of
  // how many bystanders rolled a save or remained visible after the hit.
  // The registered handler completes explode() even for an empty footprint.
  // An occupant-dependent test here could disclose a hidden survivor.
  if(id==='ice-knife'&&local&&out.length)
    out.push({...base,target:targets[0],mode:'burst',phase:'hit'});
  if(out.length||events.some(e=>e.attack||e.skipped||e.backfire))return out;
  // Other resolutions can support a witnessed cast only. Multiple
  // recipients or an area need the host's own footprint and later events.
  return [{...base,target:targets.length===1?targets[0]:null,phase:'cast'}];
}
function resolve(before,after,authorize){
  try{return project(resolved(before,after),authorize)}catch{return []}
}
// Consecutive native Tactics.step snapshots only. Never guess the result
// from HP, displayed names, prose or the final board after an auto-turn loop.
const attackDice=new Map([['fire-bolt',10],['ray-of-frost',8],['chromatic-orb',8],
  ['chill-touch',8],['shocking-grasp',8],['witch-bolt',12],['eldritch-blast',10],
  ['guiding-bolt',6],['inflict-wounds',10],['ray-of-sickness',8],['thorn-whip',6],['produce-flame',8]]);
function board(before,after,intent){
  if(!before?.tactical||!after?.tactical||!int(before.sequence)||after.sequence!==before.sequence+1||
    before.pending||after.pending||before.result||before.map!==after.map||
    before.mapVersion!==after.mapVersion||before.initialSeed!==after.initialSeed)return [];
  const actor=before.active,unit=before.units[actor],instance=after.sequence;
  const spent=after.rolls.slice(before.rolls.length);
  if(spent.some(r=>r.command!==instance))return [];
  if(unit.acidArrow&&!after.units[actor].acidArrow&&spent.some(r=>r.kind==='acid-arrow-delayed'&&
    r.actorId===unit.acidArrow.caster&&r.sides===4)){
    return [{id:arrow,actor:unit.acidArrow.caster,target:actor,instance,rank:2,mode:'delayed',phase:'hit'}];
  }
  const aim=intent?.kind==='act'&&!before.aim?intent.aim:intent?.kind==='confirm'?before.aim:null;
  if(!aim||!after.castId||after.castId!==aim.action||unit.cards||unit.cardChoice)return [];
  const {action:id,slot:rank=0,target,element}=aim;
  if(!int(rank)||rank<0||rank>7)return [];
  const base={id,actor,instance,rank,funding:rank?'slot':'cantrip'};
  const rolls=spent.filter(r=>r.actorId===actor&&r.kind===id);
  if(id===missile){
    const list=aim.targets;
    if(!rank||!Array.isArray(list)||!list.length||list.length>rank+2||
      !list.every(k=>typeof k==='string'&&Object.hasOwn(before.units,k))||
      !rolls.some(r=>r.sides===4))return [];
    return Array.from({length:rank+2},(_,i)=>({...base,target:list[i]??list.at(-1),phase:'hit'}));
  }
  if(id==='scorching-ray'){
    const list=aim.targets;
    if(rank<2||!Array.isArray(list)||!list.length||list.length>rank+1||
      !list.every(k=>typeof k==='string'&&Object.hasOwn(before.units,k)))return [];
    // The native reader exposes the allocation, not the individual ray results.
    return Array.from({length:rank+1},(_,i)=>({...base,target:list[i]??list.at(-1),phase:'cast'}));
  }
  if(attackDice.has(id)){
    if(typeof target!=='string'||!before.units[target]||!rolls.some(r=>r.sides===20))return [];
    // Only these handlers emit their own damage dice exclusively on contact.
    if(id==='produce-flame')base.mode='throw';
    return [{...base,target,element,phase:rolls.some(r=>r.sides===attackDice.get(id))?'hit':'miss'}];
  }
  if(id===arrow&&target&&after.units[target]?.acidArrow?.caster===actor&&
    !equal(before.units[target]?.acidArrow,after.units[target].acidArrow))
    return [{...base,target,phase:'hit'}];
  if(aim.targets!==undefined){
    // Pair choices such as Longstrider must retain the actual recipients.
    if(!Array.isArray(aim.targets)||!aim.targets.length||aim.targets.length>12||
       !aim.targets.every(k=>typeof k==='string'&&Object.hasOwn(before.units,k)))return [];
    return aim.targets.map(k=>({...base,target:k,element,phase:'cast'}));
  }
  return [{...base,target:target??null,element,phase:'cast'}];
}
function resolveBoard(before,after,intent,authorize){
  try{return project(board(before,after,intent),authorize)}catch{return []}
}
module.exports=Object.freeze({resolve,resolveBoard});
