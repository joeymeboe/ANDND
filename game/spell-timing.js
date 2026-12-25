// 2014 turn timing. The host owns the turn, trigger sequence and spell identity.
// Only actions usable for casting belong in actions. Supply an unrestricted
// extra action here, never a restricted action that cannot cast a spell.
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/combat
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/spellcasting
const SpellTiming=(()=>{
  'use strict';
  function check(value,why){if(!value)throw Error('Spell timing: '+why)}
  const id=k=>typeof k==='string'&&/^[a-z][a-z0-9_-]{0,63}$/.test(k);
  const number=n=>Number.isSafeInteger(n)&&n>=0;
  const validRank=n=>number(n)&&n<=7;
  const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);

  function validate(t){
    check(record(t)&&record(t.reactions)&&record(t.held)&&number(t.actions)&&number(t.event),'turn');
    check(id(t.active)&&Object.hasOwn(t.reactions,t.active),'active actor');
    for(const [key,free] of Object.entries(t.reactions))check(id(key)&&typeof free==='boolean','actor');
    check([t.bonus,t.bonusCast,t.otherCast].every(x=>typeof x==='boolean')&&
      !(t.bonusCast&&(t.bonus||t.otherCast)),'turn flags');
    for(const [key,held] of Object.entries(t.held))
      check(Object.hasOwn(t.reactions,key)&&record(held)&&id(held.triggerId)&&validRank(held.rank),'held cast');
    const p=t.prompt;
    if(p!==null){
      check(record(p)&&id(p.actor)&&Object.hasOwn(t.reactions,p.actor)&&t.reactions[p.actor]&&
        validRank(p.rank)&&p.event===t.event&&t.event>0,'prompt');
      if(p.kind==='release'){
        const h=t.held[p.actor];
        check(h&&h.triggerId===p.triggerId&&h.rank===p.rank,'held trigger');
      }else check(p.kind==='reaction'&&!(t.active===p.actor&&t.bonusCast),'reaction');
    }
    return t;
  }
  function start(active,actors=['hero','ally'],actions=1){
    check(Array.isArray(actors)&&actors.every(id)&&new Set(actors).size===actors.length,'roster');
    return validate({active,actions,bonus:true,bonusCast:false,otherCast:false,
      reactions:Object.fromEntries(actors.map(k=>[k,true])),held:{},prompt:null,event:0});
  }
  function without(held,actor){
    const rest={...held};
    delete rest[actor];
    return rest;
  }
  // A reaction refreshes at its owner's next turn, not at a round boundary.
  function next(t,active,actions=1){
    validate(t);
    check(!t.prompt&&id(active)&&Object.hasOwn(t.reactions,active),'next actor');
    return validate({...t,active,actions,bonus:true,bonusCast:false,otherCast:false,
      reactions:{...t.reactions,[active]:true},held:without(t.held,active)});
  }
  function match(t,actor,event,kind){
    const p=t.prompt;
    check(p&&p.actor===actor&&p.event===event&&(!kind||p.kind===kind),'no matching prompt');
  }
  function spendReaction(t,actor){
    return {...t,prompt:null,reactions:{...t.reactions,[actor]:false}};
  }
  // A bonus spell of ANY rank permits only other one-action cantrips on
  // that same turn. otherCast remembers incompatible earlier casts.
  function use(t,actor,kind,rank,event=t?.event){
    validate(t);
    check(validRank(rank),'rank');
    if(kind==='reaction'){
      match(t,actor,event,'reaction');
      check(t.prompt.rank===rank,'reaction rank');
      return {...spendReaction(t,actor),otherCast:t.otherCast||actor===t.active};
    }
    check(!t.prompt&&actor===t.active,'wrong turn or suspended');
    if(kind==='bonus'){
      check(t.bonus&&!t.otherCast,'bonus unavailable');
      return {...t,bonus:false,bonusCast:true};
    }
    check(kind==='action'&&t.actions>0&&(!t.bonusCast||rank===0),'action unavailable');
    return {...t,actions:t.actions-1,otherCast:t.otherCast||rank>0};
  }
  // Host opens one prompt only after checking the triggering facts. A new
  // occurrence receives a fresh event number even for the same condition.
  function open(t,actor,event,rank,kind,extra){
    check(!t.prompt&&number(event)&&event>t.event,'stale event or suspended');
    return validate({...t,event,prompt:{actor,event,rank,kind,...extra}});
  }
  function trigger(t,actor,event,rank){
    validate(t);
    return open(t,actor,event,rank,'reaction');
  }
  function pass(t,actor,event){
    validate(t);
    match(t,actor,event);
    return {...t,prompt:null};
  }
  function expire(t,event){
    return pass(t,t?.prompt?.actor,event);
  }
  // The host supplies only spells with casting time one action. Pay slot and
  // begin concentration on Ready. Release spends the reaction, not the slot.
  function ready(t,actor,rank,triggerId){
    check(id(triggerId),'ready condition');
    const cast=use(t,actor,'action',rank);
    return {...cast,held:{...cast.held,[actor]:{rank,triggerId}}};
  }
  function signal(t,actor,event,triggerId){
    validate(t);
    check(id(actor)&&Object.hasOwn(t.held,actor)&&t.held[actor].triggerId===triggerId,'condition');
    return open(t,actor,event,t.held[actor].rank,'release',{triggerId});
  }
  function release(t,actor,event){
    validate(t);
    match(t,actor,event,'release');
    return {...spendReaction(t,actor),held:without(t.held,actor)};
  }
  function loseFocus(t,actor){
    validate(t);
    check(id(actor)&&Object.hasOwn(t.held,actor),'no held cast');
    const cancel=t.prompt?.actor===actor&&t.prompt.kind==='release';
    return {...t,held:without(t.held,actor),prompt:cancel?null:t.prompt};
  }
  return Object.freeze({start,next,use,trigger,pass,expire,ready,signal,release,loseFocus});
})();
if(typeof module!=='undefined')module.exports=SpellTiming;
