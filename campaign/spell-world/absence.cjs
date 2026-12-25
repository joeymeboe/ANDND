'use strict';
// One reviewed native opponent. No ordinary encounter writer takes ownership
// while a return is owed. The old reader still requires every position.
const {isDeepStrictEqual:eq}=require('node:util');
const {createHash}=require('node:crypto');
const C=require('./continuity.cjs'),E=require('./encounter.cjs');
const {ordinary}=require('./pending.cjs'),{key}=require('./geometry.cjs');
const Focus=require('../spell-focus.cjs'),timing=require('../../game/spell-timing.js');
const check=b=>{if(!b)throw Error('Unverified absence or return.')};
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const empty=x=>!x||!Object.keys(x).length;
function quiet(s){
  return ordinary(s)&&!s.interrupt&&!s.pending&&!s.pendingFall&&!s.focusSave&&!s.turn.prompt&&
    empty(s.turn.held)&&!s.travelPending&&!s.pendingContacts&&!s.spellPath&&!s.steelWind&&!s.counterReview&&
    !s.controlled&&!s.blinkTransit&&!s.banishments&&!s.stride&&!s.triggerPending&&!s.legacyPending&&
    empty(s.areas)&&empty(s.walls)&&empty(s.contingencies)&&!s.fieldHost;
}
// Bind the host's actual initiative starting at the caster into the journal
// origin. Object enumeration and the foe HP array are not initiative.
function pin(s,order){
  const f=s.encounter;
  check(!f.absence&&!f.absenceOrder&&Array.isArray(order)&&order.length===3&&
    order[0]===f.actor&&new Set(order).size===3&&eq([...order].sort(),Object.keys(f.units).sort())&&
    eq(Object.keys(s.casters).sort(),['ally','hero'])&&eq(Object.keys(s.turn.reactions).sort(),['ally','hero'])&&
    !f.staticProps&&!f.projectilePin&&['turnNo','turnSerial'].every(z=>Number.isSafeInteger(s[z])&&s[z]>=0&&Number.isSafeInteger(s[z]+20))&&
    Number.isSafeInteger(f.round)&&f.round>0&&Number.isSafeInteger(f.round+10));
  f.absenceOrder=[...order];
}
function eligible(s,k,a,scene){
  const f=s.encounter,id=a.subjects[0],u=s.units[id],site=s.places?.[a.place];
  return !!(f?.absenceOrder?.includes(id)&&!f.absence&&!s.banishmentTransit&&quiet(s)&&
    f.source===a.place&&f.actor===k&&a.contactFree===true&&eq(s.localChoice,a)&&
    s.effects.length===0&&s.turn.actions===1&&!s.turn.otherCast&&!s.turn.bonusCast&&
    !Object.hasOwn(s.casters,id)&&(f.mode==='board'||eq(f.foeIds,[id]))&&
    u&&u.nativePlane&&u.nativePlane===site?.plane&&site.landingComplete===true&&
    scene.known(k,id)&&scene.knownPoint(k,u.position)&&
    Object.values(s.units).every(v=>v.place===a.place&&v.hp>0&&!v.dead&&empty(v.conditions)&&
      !v.heldBy&&!v.carriedBy&&!v.wornBy&&!v.hidden&&!v.invisible)&&
    new Set(Object.values(s.units).map(v=>key(v.position))).size===3);
}
function state(s){
  const f=s.encounter,p=f.absence;
  if(!p){check(!s.banishmentTransit);return C.state(s)}
  const {id,transit:t}=p,u=s.units[id],actor=f.actor;
  check(quiet(s)&&!s.review&&eq(s.banishmentTransit,{[id]:t})&&t.native===true&&t.caster===actor&&
    t.origin.id===id&&t.origin.place===f.source&&u.place===t.inside&&u.nativePlane===t.origin.plane&&
    !Object.hasOwn(u,'position')&&!Object.hasOwn(f.units[id],'position')&&u.hp===f.units[id].hp&&
    t.until===t.start+60&&s.clock===t.start+6*(f.round-p.round)&&s.clock>=t.start&&s.clock<t.until&&
    s.effects.length===1&&s.effects[0].target===id&&s.effects[0].condition==='incapacitated'&&
    Focus.current(s,actor)?.instance===t.instance&&
    eq(require('../spell-levels/4/banishment.cjs').reconcile(s),s));
  // Check the active projection privately. Never emit a shortened foe array.
  const units={...s.units},entries={...f.units};delete units[id];delete entries[id];
  check(Object.values(units).every(v=>v.place===f.source)&&f.absenceOrder.includes(id)&&
    (f.mode==='board'||eq(f.foeIds,[id])));
  E.changes({...s,units,encounter:{...f,units:entries,foeIds:[]}});
  return {actor,held:true};
}
function reader(options){
  check(eq(options.eligibleIds,['banishment'])&&options.handlers.length===1&&
    !options.houseProjection&&!options.transitions&&!options.ongoing&&!options.worldArrivals&&
    !options.spellPages&&options.inventory);
  const host=require('../spell-session.cjs').create(options);
  function menu(record,play){
    const {state:s,revision}=record;
    state(s);
    const p=s.encounter.absence;
    if(!p)return host.menu(record,play);
    const actor=s.turn.active,stamp=sha([play,revision,actor,s.sceneStamp,p.transit.instance,'return']);
    const id='release-'+stamp.slice(0,16);
    return {actor,stamp,actions:[{id,verb:'ability',label:'End concentration on Banishment'}],
      resolve(value,picked){
        check(value===stamp&&picked===id);
        return {kind:'release',actor,revision:s.revision,instance:p.transit.instance,reason:'release'};
      }};
  }
  function elapsed(s){
    state(s);
    const f=s.encounter,p=f.absence;
    check(p&&ordinary(s,6));
    const proof=options.absenceFor(structuredClone(s));
    const turns=f.absenceOrder.map(actor=>({actor,action:actor===p.id?'absent':'pass'}));
    check(eq(proof,{actor:f.actor,instance:p.transit.instance,round:f.round,stamp:s.sceneStamp,
      revision:s.revision,from:s.clock,until:s.clock+6,reviewed:true,uninterrupted:true,turns}));
    return {kind:'round',proof:structuredClone(proof)};
  }
  function execute(s,cmd,draw){
    state(s);
    const f=structuredClone(s.encounter),p=f.absence,k=f.actor;
    let n;
    if(!p){
      check(['review','cancel','cast'].includes(cmd.kind)&&quiet(s));
      n=host.execute(s,cmd,draw);
      if(!n.banishmentTransit)return C.project(s,n,cmd,options);
      const q=s.review.choice,id=q.targets[0],t=n.banishmentTransit[id];
      check(cmd.kind==='cast'&&q.actor===k&&q.id==='banishment'&&q.mode==='slot'&&q.provider==='class'&&
        q.targets.length===1&&t?.rank===q.rank&&t.start===s.clock&&n.clock===s.clock&&
        eq(t.origin.position,s.units[id].position)&&n.turn.actions===0&&
        n.spellLedger.balances[k].serial===s.spellLedger.balances[k].serial+1&&
        eq(E.slots(n,k),f.slots.map((v,i)=>v-Number(i+1===q.rank))));
      f.absence={id,transit:structuredClone(t),round:f.round};
      delete f.units[id].position;
    }else{
      if(cmd.kind==='round'){
        check(eq(cmd,elapsed(s)));
        n=require('../spell-engine/links.cjs').advance(s,6);
        // Only present participants refresh. The absent opponent has no
        // reaction entry and cannot be granted a turn by the clock.
        for(const id of [...f.absenceOrder.slice(1),k])if(id!==p.id){
          n.turn=timing.next(n.turn,id);n.turnSerial++;n.turnNo++;
        }
        f.round++;
      }else if(cmd.kind==='release'){
        check(cmd.actor===k&&cmd.reason==='release'&&cmd.instance===p.transit.instance);
        n=Focus.resolve(s,cmd,draw);
      }else{
        // Owner-reviewed scalar damage only. No resistance prompts, areas
        // or auras are admitted in this isolated interval.
        check(cmd.kind==='injury'&&cmd.actor===k&&cmd.stamp===s.sceneStamp&&
          Number.isSafeInteger(cmd.part?.sum)&&cmd.part.sum>0&&eq(Object.keys(cmd.part).sort(),['sum','type']));
        n=require('../spell-engine/attacks.cjs').injury(s,cmd,draw);
        f.units[k].hp=n.units[k].hp;
      }
      check(eq(n.spellLedger,s.spellLedger)&&eq(n.casters,s.casters));
      if(!n.banishmentTransit){
        const {id,transit:t}=p;
        check(!Focus.current(n,k)&&n.units[id].place===f.source&&eq(n.units[id].position,t.origin.position)&&
          Object.entries(n.units).every(([who,u])=>who===id||key(u.position)!==key(t.origin.position)));
        f.units[id].position={...t.origin.position};delete f.absence;
      }
    }
    check(n.revision===s.revision+1&&n.sceneStamp===s.sceneStamp&&eq(s.encounter,n.encounter));
    f.revision=n.revision;f.actions=n.turn.actions;f.slots=E.slots(n,k);
    n={...n,encounter:f};
    state(n);return n;
  }
  return {menu,execute,elapsed,state};
}
module.exports={pin,eligible,reader};
