'use strict';
// One trusted, witnessed reaction in a disposable or newly pinned host
// segment. The enclosing encounter owns the triggering event and any
// outstanding verdict. This never infers an interrupt from spell knowledge.
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const {check,valid}=require('../../spell-rulings/host.cjs');
const {ordinary}=require('../../spell-world/pending.cjs');
const {attach}=require('../../spell-ledger.cjs');
const {record}=require('../../dm-spell-rights.cjs');
const {spend}=require('../../spell-access.cjs');
const {bind}=require('../../spell-journal.cjs');
const registry=require('../bind.cjs');
const Timing=require('../../../game/spell-timing.js');
const impacts=require('./combat-events.cjs');
const fall=require('./pools-fall.cjs');
const ids=Object.freeze(['absorb-elements','feather-fall','gift-of-gab','hellish-rebuke','shield',
  'silvery-barbs','soul-cage','temporal-shunt']);
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function open({library,state,ledger,selection,geometryFor,eventFor,royaltyFor,draw,play,store,rules,reactionSlot,windowFor}){
  const [id]=selection;
  check(ids.includes(id)&&selection.length===1&&typeof eventFor==='function'&&typeof draw==='function'&&
    !state.encounter&&!state.fieldHost&&['field','room','board'].includes(state.context));
  // The event owner selects one rank. Never upgrade an existing ticket
  // or use the event alone as evidence of a funded spell.
  const level=library.lookup(id).level;
  if(reactionSlot!==undefined)check((id!=='gift-of-gab'||typeof windowFor==='function')&&Number.isSafeInteger(reactionSlot)&&
    reactionSlot>level&&reactionSlot<=7);
  const initial=attach(library,state,ledger);
  const windows=require('./overnight-window.cjs');
  const sceneFor=(s,k)=>windows.measure(s,k,geometryFor(s,k),windowFor);
  const lookup=(s,k)=>{
    const o=s.combatReaction??s.reactionWitness;
    check(o&&o.actor===k&&o.spell===id);
    return {[o.token]:o};
  };
  const handlers=registry.bind(library,[id],new Map([[id,{lookup}]])),rule=handlers[0];
  const engine=require('../../spell-decision.cjs').create(library,sceneFor,handlers);
  function inspect(s){
    check(ordinary(s)&&!s.pending&&!s.review&&!s.interrupt&&!s.localChoice&&!s.turn.prompt&&!s.focusSave&&
      !s.reactionWitness&&!s.offeredReactions&&!s.combatReaction&&!s.featherPrompt&&!s.suspendedBarbs&&
      !s.barbsVerdict&&!s.suspendedShunt&&!s.travelPending&&!s.pendingContacts&&!s.spellPath&&
      (id==='feather-fall'||!s.pendingFall));
    const e=structuredClone(eventFor(structuredClone(s),id));
    const {actor:k,event,rank,subjects,token}=e;
    check(['hero','ally'].includes(k)&&e.reviewed===true&&e.spell===id&&e.stamp===s.sceneStamp&&
      e.revision===s.revision&&e.place===s.units[k].place&&event===s.turn.event+1&&valid(token)&&
      rank===(reactionSlot??level)&&Array.isArray(subjects)&&new Set(subjects).size===subjects.length&&
      s.units[k].mayCast!==false&&!s.units[k].dead&&!s.units[k].hidden&&s.turn.reactions[k]&&
      !Object.values(s.counterOffers??{}).some(v=>v.includes(k)));
    const g=geometryFor(s,k);
    check(g.permitted?.[k]?.includes(id)&&g.mode===s.context&&(g.mode!=='field'||g.actor===k));
    const v=windows.measure(s,k,g,windowFor,e);
    check(subjects.every(t=>valid(t)&&v.known(k,t)&&!s.units[t].hidden));
    let waiting;
    if(id==='shield'||id==='absorb-elements'){
      check(!subjects.length);
      waiting=impacts.open(s,e);
    }else if(id==='gift-of-gab'){
      check(typeof royaltyFor==='function'&&e.royalty?.settled===true&&equal(royaltyFor(s,k,id,rank),e.royalty));
      waiting=rule.trigger(s,e);
    }else if(id==='temporal-shunt'||id==='silvery-barbs'){
      waiting=rule.trigger(s,e,v);
    }else{
      if(id==='feather-fall')waiting=fall.trigger(s,e);
      else{
        // Soul Cage requires the independent witnessedDeaths entry. Rebuke
        // requires an already settled damage receipt from this exact event.
        if(id==='hellish-rebuke'){
          const paid=s.reactionDamage;
          check(paid?.settled===true&&paid.revision===s.revision&&paid.stamp===e.stamp&&
            paid.hpAfter===s.units[k].hp&&equal(paid.damage,e.damage));
        }else check(id==='soul-cage'&&e.trigger===event);
        waiting=structuredClone(s);
        waiting.turn=Timing.trigger(s.turn,k,event,rank);waiting.offeredReactions=[id];
      }
      waiting.reactionWitness={...e,revision:waiting.revision};
    }
    const choice={schema:1,revision:waiting.revision,actor:k,targets:subjects,id,trigger:event,
      decision:token,mode:'slot',provider:'class',rank};
    const quote=engine.quote(waiting,choice);
    check(!quote.replace&&!quote.seconds);
    const seal=hash([play,rules,library.edition,e,choice,quote]);
    return {waiting,choice,quote,ticket:{id,rank,actor:k,seal}};
  }
  function prepare(s,ordinal,request){
    check(ordinal===0);
    const {ticket}=inspect(s);
    check(equal(ticket,request));
    return ticket;
  }
  function execute(s,ticket,die){
    const r=inspect(s),k=r.choice.actor;
    check(equal(ticket,r.ticket));
    const next=engine.commit(r.waiting,r.choice,r.quote,null,die);
    check(!next.interrupt&&!next.turn.prompt&&!next.turn.reactions[k]&&next.clock===s.clock&&
      equal(next.casters[k].pools,spend(s.casters[k],r.choice).pools)&&
      equal(next.spellLedger,s.spellLedger));
    const prior=s.spellLedger.balances[k];
    next.spellLedger.balances[k]=record(prior,next.casters[k],prior.serial);
    delete next.reactionWitness;delete next.offeredReactions;
    if(id==='hellish-rebuke')delete next.reactionDamage;
    return next;
  }
  const journal=bind({store,play,library,sceneFor,initial,rules,handlers,session:{prepare,execute}});
  // Only this compact offer may leave the host. resume() and commit()
  // contain private state for the next host transition.
  return Object.freeze({
    start(){const {ticket}=inspect(initial);journal.start();return ticket},
    resume:journal.resume,
    commit(ticket,operation){return journal.submit(0,operation,ticket,draw)}
  });
}
module.exports=Object.freeze({ids,open});
