'use strict';
// Paid encounter return at the original measured cell. Nothing here creates
// a soul, infers consent, chooses a different site or grants a turn.
const {isDeepStrictEqual:eq}=require('node:util');
const {adapt}=require('../../spell-world/scene.cjs');
const {key,graph}=require('../../spell-world/geometry.cjs');
const {minuteAllowed}=require('../../spell-world/pending.cjs');
const {blocked}=require('../../spell-world/space.cjs');
const X=require('../../spell-world/encounter.cjs');
const C=require('../../spell-world/continuity.cjs');
const check=v=>{if(!v)throw Error('Unverified encounter return.')};
const empty=v=>!v||!Object.keys(v).length;
const supports=id=>['raise-dead','resurrection','reincarnate'].includes(id);
function partition(s,b,f){
  const {target:t,body,actor,id,rank}=b,units={...s.units};
  check(supports(id)&&minuteAllowed(id,'slot',rank,s.context)&&f.mode===s.context&&
    f.actor===actor&&s.turn.active===actor&&!Object.hasOwn(f.units,t)&&!Object.hasOwn(s.casters,t)&&
    !f.staticProps&&!f.instant&&!f.ritualPins&&!f.projectilePin&&!f.waitForRoster&&!s.fieldHost&&
    eq(units[t],body)&&body.dead===true&&body.hp===0&&body.kind!=='object'&&
    body.place===f.source&&!body.hidden&&!body.invisible&&!body.destroyed&&!body.mount&&!body.rider&&
    !body.owner&&!body.heldBy&&!body.carriedBy&&!body.wornBy&&(body.width??1)===1&&
    !s.pendingContacts&&!s.travelPending&&!s.spellPath&&!s.pendingFall&&!s.counterReview&&
    !s.triggerPending&&!s.legacyPending&&!s.stride&&!s.steelWind&&
    [s.summons,s.controlled,s.banishmentTransit,s.blinkTransit,s.wards,s.areas,s.walls,s.shelters,s.wristpockets].every(empty));
  delete units[t];
  const ids=Object.keys(units).sort();
  check(eq(ids,Object.keys(f.units).sort())&&ids.length===3&&eq(Object.keys(s.casters).sort(),['ally','hero'])&&
    units.hero&&units.ally&&Object.hasOwn(s.casters,actor)&&
    (s.context==='board'||eq(f.foeIds,ids.filter(k=>!s.casters[k]))));
  const cells=new Set([key(body.position)]);
  for(const u of Object.values(units)){
    check(!u.dead&&u.kind!=='object'&&(u.width??1)===1&&!u.rider&&!u.mount&&
      u.place===f.source&&!cells.has(key(u.position)));
    cells.add(key(u.position));
  }
  return units;
}
function attach(s,f,options){
  const id=options.eligibleIds[0],o=s.localChoice,actor=s.turn.active;
  check(eq(options.eligibleIds,[id])&&typeof options.roundFor==='function'&&typeof options.revivalFor==='function'&&
    !options.encounterRitual&&!f.revival&&!s.encounter&&!s.review&&!s.focusSave&&!s.effects.length&&
    o?.spell===id&&o.actor===actor&&o.place===f.source&&o.stamp===s.sceneStamp&&o.revision===s.revision&&
    o.reviewed===true&&eq(o.subjects,[o.target])&&Object.hasOwn(s.units,o.target));
  const b={id,actor,target:o.target,body:s.units[o.target],rank:o.rank,startedAt:s.clock,token:o.token};
  const units=partition(s,b,f);
  check(Object.values(units).every(u=>u.hp>0));
  const initial=X.attach({...s,units},f);
  initial.units=structuredClone(s.units);
  initial.encounter.revival=structuredClone(b);
  return initial;
}
function state(s){
  const f=s.encounter,b=f.revival;
  check(f.castingRounds===b.id&&s.localChoice?.token===b.token&&
    (s.pending?s.pending.choice.mode==='slot'&&s.pending.choice.id===b.id&&
      s.pending.local?.startedAt===b.startedAt&&eq(s.pending.choice.targets,[b.target]):s.clock>=b.startedAt));
  return C.state({...s,units:partition(s,b,f),pending:null});
}
// The permission is a second trusted fact source, independent of the
// appointment. Re-read it even at the final, advanced clock before payment.
function verify(s,k,o,g,revivalFor){
  const f=s.encounter,b=f?.revival,t=o.target;
  check(b&&b.id===o.spell&&b.actor===k&&b.rank===o.rank&&b.target===t&&b.token===o.token&&
    f.stamp===g.stamp&&s.sceneStamp===g.stamp&&f.source===g.id&&f.revision===s.revision&&
    (g.revision===undefined||g.revision===s.revision)&&o.revision===s.revision&&
    o.end===b.startedAt+3600&&s.clock>=b.startedAt&&s.clock<=o.end&&
    o.willing===true&&o.available===true&&o.oldAge===false&&o.contactFree===true&&
    o.siteApproved===true&&o.touch===true&&o.at===b.body.diedAt&&o.death===b.body.deathId&&
    eq(o.subjects,[t])&&eq(o.position,b.body.position)&&eq(b.body,s.units[t])&&
    s.places?.[g.id]?.authorized===true);
  if(o.spell==='raise-dead')check(o.viable===true);
  if(o.spell==='reincarnate')check(o.method==='choose'&&o.forms?.length===1&&o.forms[0].approved===true);
  const site=graph(s.places[g.id]),from=site.position(s.units[k].position),to=site.position(o.position);
  const scene=adapt(s,g,k),edge=site.edge(from,to),ray=scene.ray(from,to,t);
  check(edge?.feet===5&&edge.walk&&edge.spread&&!blocked(s,g.id,from,to,'ray')&&
    scene.known(k,t)&&scene.knownPoint(k,to)&&ray?.visible&&ray.clear&&
    !Object.values(f.units).some(u=>key(u.position)===key(to)));
  const approval=revivalFor(structuredClone(s),k,b.id);
  check(eq(approval,{id:b.id,actor:k,rank:b.rank,target:t,death:b.body.deathId,token:b.token,
    revision:s.revision,stamp:f.stamp,place:f.source,context:s.context,position:o.position,
    from:b.startedAt,through:o.end,reviewed:true,willing:true,available:true,
    clear:true,contactFree:true,arrivalApproved:true}));
}
function finish(s,n,f){
  const b=f.revival,{actor:k,id,rank,target:t,body}=b,q=n.last.choice,u=n.units[t];
  check(!n.pending&&n.last.local?.id===id&&n.last.local.instance===n.revision&&n.revision===s.revision+1&&
    s.pending.remaining===6&&n.clock===b.startedAt+3600&&q.id===id&&q.actor===k&&q.rank===rank&&
    q.decision===b.token&&q.mode==='slot'&&q.provider==='class'&&eq(q.targets,[t])&&
    u.dead===false&&u.occupies===true&&u.hp>0&&u.hp<=u.maxHp&&!u.deathId&&!u.deathSaves&&!u.remains&&
    u.place===f.source&&eq(u.position,body.position)&&(u.width??1)===1&&!n.casters[t]&&
    !Object.hasOwn(f.units,t)&&!Object.values(f.units).some(v=>key(v.position)===key(u.position)));
  if(id==='reincarnate'){
    const r=n.reincarnations?.[t];
    check(r?.at===n.clock&&r.instance===n.revision&&r.form===s.localChoice.forms[0].form&&
      u.hp===s.localChoice.hp&&u.adult===true&&!n.revivalPenalty?.[t]);
  }else{
    const r=n.revivalPenalty?.[t];
    check(r?.instance===n.revision&&r.amount===4&&r.at===n.clock&&r.lastRest===0);
    if(id==='resurrection'){
      const taxed=n.clock>=s.localChoice.anniversaries.first;
      check(u.hp===u.maxHp&&u.vitalParts&&!u.missingParts.length&&
        (taxed?n.resurrectionStrain?.[k]?.instance===n.revision&&n.units[k].mayCast===false:!n.resurrectionStrain?.[k]));
    }else check(u.hp===1);
  }
  delete f.revival;
  f.units[t]={hp:u.hp,position:{...u.position},...Number.isSafeInteger(u.ac)?{ac:u.ac}:{}};
  f.waitForRoster={id,actor:k,rank,revision:n.revision,members:[t]};
}
module.exports={supports,attach,state,verify,finish};
