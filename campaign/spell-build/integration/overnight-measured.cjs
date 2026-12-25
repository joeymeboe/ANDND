'use strict';
// A single earned instant in a stationary private encounter. The host
// retains the whole spell state. No ordinary mover or initiative advance
// can adopt a partial inventory, a shortened HP list or a new travel grant.
const {isDeepStrictEqual:eq}=require('node:util');
const X=require('../../spell-world/encounter.cjs');
const C=require('../../spell-world/continuity.cjs');
const {ordinary}=require('../../spell-world/pending.cjs');
const {key,graph}=require('../../spell-world/geometry.cjs');
const {adapt}=require('../../spell-world/scene.cjs');
const {create}=require('../../spell-session.cjs');
const check=b=>{if(!b)throw Error('Unsupported instant projection.')};
const items=new Set(['cordon-of-arrows','magic-weapon','heat-metal','wristpocket','telekinesis']);
const remains=new Set(['gentle-repose','speak-with-dead']);
const pulls=new Set(['pulse-wave','gravity-fissure']);
const shifts=new Set(['vortex-warp','dimension-door','scatter','teleport','levitate','reverse-gravity']);
const forms=new Set(['giant-insect','danse-macabre','animate-objects']);
const survey=require('./overnight-survey.cjs');
const supports=id=>survey.has(id)||forms.has(id)||items.has(id)||remains.has(id)||pulls.has(id)||shifts.has(id);
const empty=x=>!x||!Object.keys(x).length;
function safe(s){
  check(ordinary(s)&&!s.pending&&!s.pendingContacts&&!s.pendingFall&&!s.spellPath&&!s.focusSave&&
    !s.travelPending&&!s.counterReview&&!s.interrupt&&!s.steelWind&&!s.stride&&!s.turn.prompt&&
    empty(s.turn.held)&&(empty(s.controlled)||s.encounter?.instant?.done&&s.encounter.instant.policy.id==='animate-objects'&&
      !s.controlled.prompt&&empty(s.controlled.order))&&empty(s.summons)&&empty(s.banishmentTransit)&&
    empty(s.blinkTransit)&&!s.fieldHost&&!s.triggerPending&&!s.legacyPending);
}
function partition(s,id,member){
  const units={},pins={},serials=new Set();
  for(const [k,u] of Object.entries(s.units)){
    if(member===k){
      check(forms.has(id)&&!u.dead&&!u.destroyed&&!u.carriedBy&&!u.heldBy&&!u.wornBy);
      pins[k]=u;
    }else if(u.kind==='object'){
      check((items.has(id)||id==='gentle-repose')&&!u.destroyed&&u.occupies===false&&
        typeof u.instance==='string'&&u.instance&&!serials.has(u.instance));
      serials.add(u.instance);
      for(const who of [u.heldBy,u.carriedBy,u.wornBy].filter(Boolean)){
        const holder=s.units[who];
        check(holder&&!holder.dead&&holder.kind!=='object'&&holder.place===u.place&&key(holder.position)===key(u.position));
      }
      pins[k]=u;
    }else if(u.dead){
      check(remains.has(id)&&!s.casters[k]&&u.hp===0);
      pins[k]=u;
    }else{
      check(u.hp>0&&!u.rider&&!u.mount&&(u.width??1)===1);
      units[k]=u;
    }
  }
  check(eq(Object.keys(s.casters).sort(),['ally','hero'])&&units.hero&&units.ally&&
    Object.keys(units).length===3&&new Set(Object.values(units).map(u=>key(u.position))).size===3);
  return {units,pins};
}
function attach(s,f,options){
  const policy=options.measuredInstant,{id,actor,rank,context}=policy;
  check(supports(id)&&eq(options.eligibleIds,[id])&&actor===s.turn.active&&context===s.context&&
    Number.isSafeInteger(rank)&&rank>=options.library.lookup(id).level&&rank<=7&&!s.review&&
    !f.staticProps&&!f.projectilePin&&!f.instant&&empty(s.effects)&&empty(s.areas)&&empty(s.walls)&&
    empty(s.shelters)&&empty(s.wards)&&empty(s.wristpockets));
  safe(s);
  if(policy.supplement)check(typeof options.surveyFor==='function'&&survey.has(id));
  else check(!options.surveyFor&&(!survey.has(id)||context==='room'&&shifts.has(id)));
  const extra=Object.keys(s.units).filter(k=>!Object.hasOwn(f.units,k));
  const member=forms.has(id)?extra[0]:null;
  if(forms.has(id)){
    const u=s.units[member];
    check(extra.length===1&&u&&!u.owner&&!u.called&&!u.summon&&u.occupies===false&&
      (id==='giant-insect'?u.authorized===true&&u.kind==='creature'&&u.hp>0:u.kind==='object')&&
      empty(s.animations)&&empty(s.calls)&&empty(s.controlled)&&
      !Object.values(f.units).some(v=>key(v.position)===key(u.position)));
  }
  const {units,pins}=partition(s,id,member);
  const foes=Object.keys(units).filter(k=>!s.casters[k]);
  check(eq(Object.keys(units).sort(),Object.keys(f.units).sort())&&
    (context==='board'||eq(f.foeIds,foes))&&Object.keys(pins).length===(id==='gentle-repose'?3:
      items.has(id)||member||id==='speak-with-dead'?1:0));
  const g=options.geometryFor(s,actor),scene=adapt(s,g,actor);
  check(g.stamp===s.sceneStamp&&g.id===f.source&&g.actor===actor&&s.places[g.id].authorized===true);
  for(const [k,u] of Object.entries(s.units)){
    check(u.place===f.source&&!u.hidden&&!u.invisible&&scene.known(actor,k)&&
      scene.knownPoint(actor,u.position)&&scene.ray(units[actor].position,u.position,k)?.visible===true);
  }
  const initial=X.attach({...s,units},f);
  const pin=policy.supplement?{survey:survey.pin(s,policy,options.surveyFor,scene)}:{};
  initial.units=structuredClone(s.units);
  initial.encounter.instant=structuredClone({policy,...pin,pins,done:false,...member?{member}:{}});
  return initial;
}
function state(s){
  safe(s);
  if(s.encounter.instant.transfer)return survey.held(s);
  const {instant:b,source}=s.encounter,{units,pins}=partition(s,b.policy.id,b.member);
  check(eq(pins,b.pins)&&Object.values(s.units).every(u=>u.place===source));
  const view=C.state({...s,units});
  // Only the host can reconcile ongoing effects, custody and elevation.
  return b.done?{...view,held:true}:view;
}
function reader(options){
  const host=create(options),policy=options.measuredInstant,{actor,id,rank}=policy;
  check(supports(id)&&options.inventory&&eq(options.eligibleIds,[id])&&options.handlers.length===1&&
    !options.ongoing&&!options.transitions&&!options.spellPages&&!options.houseProjection);
  function menu(rec,play){
    const s=rec.state;
    state(s);check(eq(s.encounter.instant.policy,policy));
    if(s.encounter.instant.done){
      if(s.encounter.instant.transfer)return {actor,stamp:require('node:crypto').createHash('sha256').update(JSON.stringify([play,actor,rec.revision,'held'])).digest('hex'),actions:[],resolve(){check(false)}};
      return {...create({...options,candidates:()=>[]}).menu(rec,play),actions:[],resolve(){check(false)}};
    }
    return host.menu(rec,play);
  }
  function execute(s,cmd,draw){
    state(s);
    const f=structuredClone(s.encounter),b=f.instant;
    check(eq(b.policy,policy)&&!b.done&&['review','cancel','cast'].includes(cmd.kind));
    const n=host.execute(s,cmd,draw);
    check(eq(s.encounter,n.encounter)&&s.context===n.context&&n.turn.active===actor&&
      n.sceneStamp===s.sceneStamp&&s.clock===n.clock&&n.revision===s.revision+Number(cmd.kind==='cast'));
    if(cmd.kind!=='cast'){
      check(eq(n.units,s.units)&&eq(s.turn,n.turn)&&eq(s.casters,n.casters));
      state(n);return n;
    }
    const q=s.review.choice;
    check(q.id===id&&q.mode==='slot'&&q.provider==='class'&&q.actor===actor&&q.rank===rank&&
      eq(q,n.last.choice)&&eq(cmd.ticket,s.review.ticket)&&!q.ready&&q.trigger===null&&
      n.spellLedger.balances[actor].serial===s.spellLedger.balances[actor].serial+1&&
      eq(X.slots(n,actor),f.slots.map((v,i)=>v-Number(i+1===rank))));
    if(id==='plane-shift'){
      const moved=survey.receive(s,n,f,options);
      if(moved){state(moved);return moved}
    }
    const {units,pins}=partition(n,id,b.member);
    check(eq(Object.keys(f.units).sort(),Object.keys(units).sort()));
    const raw=adapt(s,options.geometryFor(s,actor),actor);
    const scene=policy.supplement?survey.frame(s,options,raw):raw,map=graph(scene);
    for(const [k,u] of Object.entries(units)){
      const from=s.units[k].position,to=u.position,entry=f.units[k];
      if(key(from)!==key(to)){
        check((pulls.has(id)||shifts.has(id))&&scene.knownPoint(actor,to)&&
          !Object.values(s.units).some(v=>v!==s.units[k]&&key(v.position)===key(to)));
        if(pulls.has(id)){
          let prev=from;
          while(key(prev)!==key(to)){
            const next={q:prev.q+Math.sign(to.q-prev.q),r:prev.r+Math.sign(to.r-prev.r),z:prev.z};
            check(prev.z===to.z&&map.edge(prev,next)?.walk&&scene.knownPoint(actor,next)&&
              !Object.values(s.units).some(v=>key(v.position)===key(next)));
            prev=next;
          }
        }
        entry.position={...to};
      }
      entry.hp=u.hp;
    }
    for(const [k,u] of Object.entries(b.pins)){
      const after=pins[k];
      if(b.member){
        // Preserve the complete replacement and its original. No turn,
        // owner substitution, new HP row or order is manufactured here.
        const animation=id==='animate-objects',g=animation?n.animations?.[actor]:n.calls?.[0];
        check(eq(q.targets,[k])&&after?.owner===actor&&after.hp>0&&after.ac>0&&after.place===u.place&&
          eq(after.position,u.position)&&g?.instance===n.revision&&eq(g.originals,{[k]:u})&&
          n.effects.some(e=>e.caster===actor&&e.instance===g.instance&&e.spell===id&&e.concentration));
        if(animation)check(eq(n.controlled?.actors,{[k]:{caster:actor,controller:actor,instance:g.instance}}));
        else check(n.calls.length===1&&g.caster===actor&&g.spell===id&&eq(g.members,[k])&&
          after.called===g.instance&&(id==='giant-insect'?after.turnWith===actor:after.order==='defend'));
        continue;
      }
      if(id==='wristpocket'){
        const t=n.wristpockets?.[actor];
        check(!after&&t?.item===k&&t.serial===u.instance&&t.stored?.instance===t.serial&&
          t.stored.place===null&&!t.stored.position&&!n.units[actor].held.includes(k)&&!n.units[actor].items.includes(k));
        continue;
      }
      check(after&&u.instance===after.instance&&u.kind===after.kind&&after.place===u.place&&
        scene.knownPoint(actor,after.position));
      if(id==='cordon-of-arrows'){
        check(u.carriedBy===actor&&after.carriedBy===null&&after.quantity===rank*2&&
          eq(after.position,s.localChoice.center));
      }else{
        for(const field of ['heldBy','wornBy','carriedBy'])check(after[field]===u[field]);
        if(id==='telekinesis')check(s.localChoice.movementReviewed&&eq(after.position,s.localChoice.path.at(-1)));
        else check(eq(u.position,after.position));
      }
    }
    b.done=true;b.pins=structuredClone(pins);
    f.revision=n.revision;f.actions=n.turn.actions;f.slots=X.slots(n,actor);
    const next={...n,encounter:f};state(next);return next;
  }
  return {menu,state,execute};
}
// Two ritual subjects use the stationary measured encounter's partition.
// Keep the authoritative creature list intact. A body and two copper pieces
// or one personal item are pinned alongside it and never receive turns.
function attachRite(s,f,options){
  const id=options.eligibleIds[0],actor=s.turn.active,context=s.context;
  check(options.encounterRitual===true&&options.ritualCustody===true&&typeof options.roundFor==='function'&&
    ['gentle-repose','wristpocket'].includes(id)&&!f.ritualPins&&!f.waitForRoster&&
    require('../../spell-world/pending.cjs').minuteAllowed(id,'ritual',2,context));
  const initial=attach(s,f,{...options,measuredInstant:{id,actor,context,rank:2}});
  const e=initial.encounter,{pins}=e.instant,choice=s.localChoice;
  check(choice?.complete===true&&choice.contactFree===true&&choice.actor===actor&&choice.spell===id&&
    choice.rank===2&&choice.stamp===s.sceneStamp&&choice.revision===s.revision&&choice.reviewed===true);
  if(id==='gentle-repose'){
    check(eq(choice.subjects,[choice.target])&&pins[choice.target]?.dead===true&&
      choice.coins?.length===2&&choice.coins.every(x=>pins[x.item]?.instance===x.serial));
  }else{
    const o=pins[choice.item];
    check(eq(choice.subjects,[])&&o?.kind==='object'&&o.instance===choice.objectInstance&&
      o.heldBy===actor&&o.carriedBy===actor&&s.units[actor].held.includes(choice.item));
  }
  delete e.instant;
  e.ritualPins={id,actor,pins,done:false};
  return initial;
}
function riteState(s){
  const f=s.encounter,b=f.ritualPins;
  check(b&&['gentle-repose','wristpocket'].includes(b.id)&&b.id===f.castingRounds&&b.actor===f.actor&&
    !f.instant&&!f.staticProps&&!f.projectilePin&&!f.waitForRoster&&!s.pendingContacts&&!s.travelPending&&
    !s.spellPath&&!s.pendingFall&&!s.triggerPending&&!s.legacyPending&&!s.controlled&&!s.counterReview&&
    (!s.pending||s.pending.choice.mode==='ritual'&&s.pending.choice.id===b.id));
  const {units,pins}=partition(s,b.id);
  check(eq(pins,b.pins)&&Object.values(s.units).every(u=>u.place===f.source)&&
    eq(Object.keys(units).sort(),Object.keys(f.units).sort()));
  if(b.done){
    check(!s.pending&&s.last?.choice?.id===b.id&&s.last.choice.actor===b.actor);
    if(b.id==='wristpocket')check(eq(s.wristpockets?.[b.actor],b.pocket));
  }
  const view=C.state({...s,pending:null,units});
  return b.done?{...view,held:true}:view;
}
function finishRite(s,n,f){
  const b=f.ritualPins,{actor,id,pins}=b,c=s.localChoice,q=n.last.choice;
  check(!b.done&&q.id===id&&q.mode==='ritual'&&q.provider==='class'&&q.rank===2&&q.actor===actor&&
    c.token===q.decision&&n.clock===s.pending.local.startedAt+606&&n.revision===s.revision+1&&
    n.last.local?.id===id&&eq(s.spellLedger,n.spellLedger));
  if(id==='gentle-repose'){
    check(eq(q.targets,[c.target])&&require('../../spell-levels/2/gentle-repose.cjs').active(n,c.target)&&
      n.effects.some(e=>e.spell===id&&e.target===c.target&&e.caster===actor&&e.start===n.clock&&
        e.death===pins[c.target].deathId&&eq(e.coins,c.coins)));
  }else{
    const t=n.wristpockets?.[actor],o=pins[c.item];
    check(!n.units[c.item]&&t?.item===c.item&&t.serial===o.instance&&
      eq(t.stored,{...o,heldBy:null,carriedBy:null,position:null,place:null})&&
      !n.units[actor].held.includes(c.item)&&!n.units[actor].items.includes(c.item)&&
      n.effects.some(e=>e.spell===id&&e.caster===actor&&e.instance===t.instance&&e.concentration));
    b.pocket=structuredClone(t);b.pins={};
  }
  b.done=true;
}
module.exports={supports,attach,reader,attachRite,riteState,finishRite};
