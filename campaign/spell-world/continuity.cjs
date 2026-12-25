// Host-only projection for immediate encounter decisions that can suspend.
// The session owns every command, price and roll. The frame is a mirror of
// one measured encounter. Moving to another scene requires a separate handoff.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {create}=require('../spell-session.cjs');
const {changes,slots}=require('./encounter.cjs');
const Focus=require('../spell-focus.cjs');
const arrivals=require('./arrivals.cjs');
const {adapt}=require('./scene.cjs');
const {ordinary}=require('./pending.cjs');
const check=ok=>{if(!ok)throw Error('Encounter projection changed.')};
function state(s){
  const base=changes(s);
  check(!s.pending&&!s.travelPending&&!s.pendingContacts&&!s.spellPath&&
    !s.fieldHost&&['room','board'].includes(s.context));
  const party=Object.keys(s.casters);
  check(party.includes(base.actor)&&party.every(k=>s.units[k]));
  return {...base,resources:Object.fromEntries(party.map(k=>[k,slots(s,k)])),
    held:!!(!ordinary(s)||s.focusSave||s.review||s.interrupt||s.counterReview||s.pendingFall||s.steelWind||s.turn.prompt?.kind==='release')};
}
// Only a verified landing or explicitly admitted same-scene arrival may move a unit.
// The map and opponent order must stay fixed.
function project(s,after,command,options={}){
  state(s);
  const f=structuredClone(s.encounter),landing=command.kind==='land';
  check(equal(f,after.encounter)&&s.context===after.context&&s.turn.active===after.turn.active&&
    s.sceneStamp===after.sceneStamp&&s.clock===after.clock&&
    equal(Object.keys(s.casters).sort(),Object.keys(after.casters).sort()));
  const preview=['review','cancel','consider','reconsider'].includes(command.kind);
  check(after.revision===s.revision+Number(!preview));
  if(preview){
    check(equal(s.units,after.units)&&equal(s.casters,after.casters)&&equal(s.turn,after.turn));
    state(after);return after;
  }
  const route=arrivals.routed(s,command);
  if(route)check(options.worldArrivals===true);
  const changed=Object.entries(s.units).some(([k,u])=>{
    const v=after.units[k];return !equal(u.position,v?.position)||u.carriedBy!==v?.carriedBy||u.wornBy!==v?.wornBy;
  });
  const flight=command.kind==='cast'&&s.review?.choice?.id==='catapult'&&f.projectilePin!==undefined;
  if(flight)require('./projectile.cjs').project(s,after,command,options,f);
  const moved=!flight&&!landing&&options.worldArrivals===true&&(changed||route)?
    arrivals.approved(s,after,command,adapt(s,options.geometryFor(s,s.turn.active),s.turn.active),options):[];
  for(const [k,entry] of Object.entries(f.units)){
    const u=after.units[k];
    check(u&&Number.isSafeInteger(u.hp)&&u.hp>=0);
    entry.hp=u.hp;
    if(moved.includes(k))entry.position={...u.position};
    if(landing&&s.pendingFall?.[0]?.actor===k){
      check(equal(u.position,s.pendingFall[0].landing));
      entry.position={...u.position};
    }
  }
  f.actions=after.turn.actions;f.revision=after.revision;f.slots=slots(after,f.actor);
  let synced={...after,encounter:f};
  if(after.focusSave){
    check(command.kind==='injury'&&Focus.options(after).length===2);
    const {focusSave,...base}=synced;
    synced=Focus.offer(base,focusSave.actor,focusSave.damage);
  }
  state(synced);return synced;
}
function reader(options){
  const enabled=options.worldArrivals===true;
  function candidates(s){
    return Array.from(options.candidates(s)).filter(({choice:{id}})=>{
      if(!arrivals.route(id))return enabled||id!=='misty-step';
      if(!enabled)return false;
      try{arrivals.ready(s,id);return true}catch{return false}
    });
  }
  function transitions(s){
    return Array.from(options.transitions?.(s)??[]).filter(row=>{
      if(row.key!=='far-step')return true;
      if(!enabled)return false;
      try{
        const k=s.turn.active;
        arrivals.repeat(s,adapt(s,options.geometryFor(s,k),k));return true;
      }catch{return false}
    });
  }
  const host=create({...options,candidates,transitions});
  function menu(record,play){
    check(ordinary(record.state));
    state(record.state);
    if(record.state.steelWind){
      // The host supplies only the reviewed stay/teleport transitions.
      return create({...options,candidates:()=>[],transitions,ongoing:undefined}).menu(record,play);
    }
    const view=host.menu(record,play);
    if(!enabled&&arrivals.route(record.state.review?.choice?.id)){
      // A restored review can still be cancelled after opt-out.
      const actions=view.actions.filter(a=>a.verb==='cancel');
      return {...view,actions,resolve(stamp,id){
        check(actions.some(a=>a.id===id));return view.resolve(stamp,id);
      }};
    }
    return view;
  }
  function execute(s,cmd,draw){
    check(ordinary(s));
    state(s);
    if(arrivals.routed(s,cmd)){
      check(enabled);
      if(cmd.kind==='cast')arrivals.ready(s,s.review.choice.id);
    }
    check(['review','cancel','cast','consider','reconsider','counter','pass','expire','land','boundary','ready-signal','ready-release','ready-pass','injury','resistance','countercharm'].includes(cmd.kind));
    check(!!s.focusSave===(cmd.kind==='resistance'));
    // The host may offer same-scene effects such as voluntarily ending Fly.
    // Passage and turn changes belong to a different reader.
    if(cmd.kind==='boundary')check(!s.interrupt&&!s.review&&!s.pendingFall);
    if(s.steelWind){
      check(cmd.kind==='boundary');
      const next=host.execute(s,cmd,draw);
      check(!next.steelWind&&['stay','teleport'].includes(next.last?.local?.arrival));
      return project(s,next,cmd,options);
    }
    return project(s,host.execute(s,cmd,draw),cmd,options);
  }
  return {menu,execute};
}
module.exports={reader,state,project};
