'use strict';
// The field menu cannot hold a two-seat interruption or arrival choice.
// Delegate both commands and their projections to the existing room reader.
const {isDeepStrictEqual:equal}=require('node:util');
const {connect}=require('../../spell-reader.cjs');
const {bind}=require('../bind.cjs');
const {ledger}=require('./knowledge-eligibility.cjs');
const {scene}=require('./world-scene.cjs');
const {valid,check}=require('../../spell-rulings/host.cjs');
const strike='steel-wind-strike',counter='counterspell';
const ids=Object.freeze([strike,counter]);
function open({store,play,rules,state,frame,ledger:history,draw,library,selection,geometryFor,approvedFor,strikeDestination,items,house,strikeSlot}){
  const scoped=strikeSlot!==undefined,rank=scoped?strikeSlot:5,mode=state.context;
  if(scoped){
    const k=state.turn.active,j=k==='hero'?'ally':'hero';
    check(Number.isInteger(rank)&&rank>=5&&rank<=7&&['room','board','field'].includes(mode)&&
      ['hero','ally'].includes(k)&&!state.steelWind&&!state.interrupt&&!state.pending&&!state.turn.prompt&&
      !state.focusSave&&!state.pendingContacts&&!state.pendingFall&&!state.spellPath&&
      !state.review&&!state.counterReview&&!state.travelPending&&!state.controlled?.[k]&&!state.controlled?.[j]&&
      !state.turn.held?.[k]&&!state.turn.held?.[j]&&
      (selection.includes(counter)?equal(state.counterOffers,{[j]:[k]}):!state.counterOffers)&&
      (mode==='field'?house&&!frame:frame&&!house));
  }
  check((scoped||mode==='room'&&frame)&&history&&typeof strikeDestination==='function'&&typeof approvedFor==='function');
  const withCounter=selection.includes(counter);
  check(equal([...selection].sort(),withCounter?[counter,strike]:[strike]));
  function geometry(s,k){
    const g=geometryFor(s,k);
    check(g.mode===mode&&(!scoped||g.actor===k)&&g.id===s.units[k].place&&g.stamp===s.sceneStamp);
    // The reaction engine gets its offers from the state, not the menu.
    for(const [who,casters] of Object.entries(s.counterOffers??{})){
      if(!casters.length)continue;
      const observer=who===k?g:geometryFor(s,who);
      check(withCounter&&observer.stamp===g.stamp&&observer.id===g.id&&observer.mode===mode&&(!scoped||observer.actor===who)&&
        observer.permitted?.[who]?.includes(counter)&&casters.every(t=>scene(s,who,observer).known(who,t)));
    }
    return g;
  }
  const eligibleIds=[...selection],access=ledger(library,geometry,eligibleIds);
  const options={library,eligibleIds,geometryFor:geometry,items,handlers:bind(library,eligibleIds),
    worldArrivals:true,...mode==='field'?{measuredStrike:true}:{},
    strikeDestination:s=>{
      const d=strikeDestination(s);
      if(!scoped)return d;
      const p=d?.proof;
      if(p?.contactFree!==true||p.rank!==rank||p.actor!==s.turn.active||p.spell!==strike||
        p.stamp!==s.sceneStamp||p.place!==s.units[s.turn.active].place||p.revision!==s.revision)return;
      return d;
    },plans(s){
      if(s.steelWind||!access.routes(s,strike).some(r=>r.mode==='slot'&&r.rank===rank&&(!scoped||r.provider==='class')))return [];
      const k=s.turn.active,g=geometry(s,k),a=s.localChoice;
      if(!a||a.kind!=='strike'||a.actor!==k||a.rank!==rank||a.spell!==strike||a.revision!==s.revision||
        a.place!==g.id||a.stamp!==g.stamp||!valid(a.token)||a.reviewed!==true||!Array.isArray(a.subjects)||
        !a.subjects.length||scoped&&(a.contactFree!==true||a.subjects.length!==1||s.casters[a.subjects[0]])||!a.subjects.every(t=>scene(s,k,g).known(k,t)))return [];
      const list=approvedFor(s,k,strike);
      if(!Array.isArray(list)||list.length!==1||!equal(list[0]?.record,a)||
        typeof list[0].label!=='string'||!list[0].label.trim())return [];
      return [{id:strike,rank,decision:a.token,target:list[0].label,targets:a.subjects.slice()}];
    }};
  return connect({store,play,rules,state,frame,house,ledger:history,draw,options});
}
module.exports=Object.freeze({open,ids});
