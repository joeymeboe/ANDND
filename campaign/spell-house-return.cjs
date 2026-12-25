'use strict';
// Host-only proposal for one completed field cast. The caller owns the
// ordinary reader and obtains its current head again at handoff. Never copy
// an isolated sheet, payment or effect into the campaign.
const {isDeepStrictEqual:equal}=require('node:util');
const {Characters:C}=require('./game-runtime.cjs');
const {fromSheet,funding}=require('./spell-access.cjs');
const {edition}=require('./spell-build/bind.cjs');
const Field=require('./spell-house-field.cjs');
const Power=require('./session-powers43.cjs');
const {focused}=require('./session-senses43.cjs');
const {quiet,elapsed}=require('./dm-house-lifecycle43.cjs');
const {saveLines}=require('./dm-house-events43.cjs');
const {start}=require('../game/spell-timing.js');
const seats=['hero','ally'];
const {seconds}=Field;
const check=ok=>{if(!ok)throw Error('House spell return unavailable.')};
const integer=Number.isSafeInteger;
function eligible(h){
  check(quiet(h)&&seats.includes(h.actor)&&!h.support&&Field.canCarry(h)&&!h.inspirations?.length&&
    !h.concentrations?.length&&!h.delays.some(e=>e.at<=h.clock+6)&&
    !Object.values(h.doors).some(d=>d.lever));
  for(const k of seats){
    const a=h.sheets[k],m=h.members[k];
    check(a.id===k&&!focused(h,k)&&m.status==='alive'&&a.hp>0&&!m.bound&&!m.exhaustion&&
      !m.fallen&&!m.emerged&&m.place===h.members[h.actor].place&&
      (!m.light||m.light.until>h.clock+6)&&!m.immune.some(n=>n>h.clock&&n<=h.clock+6));
  }
}
function choices(dm,base,library){
  const h=base.play,actor=h.actor,other=actor==='hero'?'ally':'hero';
  const caster=fromSheet(library,C,h.sheets[actor]);
  const rows=[];
  // dm.scene exposes the private target record for the same opaque button
  // offered by the ordinary reader. Never infer authority from its label.
  for(const action of dm.scene(base).actions){
    if(action.op!=='ability'||action.verb!=='ability'||action.mode!==null)continue;
    const {id,target,amount:rank}=action.target;
    if(!Object.hasOwn(seconds,id)||!integer(rank)||rank<1||
      !equal(action.target,{id,target,amount:rank})||
      !funding(caster,id).some(g=>g.rank===rank&&g.mode==='slot'&&g.provider==='class'))continue;
    const both=target==='both';
    check(both?id==='longstrider'&&rank===2:seats.includes(target));
    const targets=Object.freeze(both?[actor,other]:[target]);
    const offer=Object.freeze({actor,id,rank,targets});
    check(!rows.some(r=>equal(r.offer,offer)));
    rows.push({offer,action});
  }
  return rows;
}
function paid(s,h,rows,library){
  const actor=h.actor,place=h.members[actor].place;
  const allowed=['units','casters','context','revision','sceneStamp','turn','effects','clock',
    'places','fieldHost','fieldOrigin','last','houseResult'];
  check(Object.keys(s).every(k=>allowed.includes(k))&&s.context==='field'&&s.revision===2&&
    s.clock===h.clock+6&&equal(s.turn,start(actor))&&equal(s.places,{[place]:{authorized:true}})&&
    equal(s.fieldOrigin,{actor,place,revision:h.revision})&&typeof s.sceneStamp==='string'&&s.sceneStamp);
  const {id,targets,rank,decision}=s.last.choice;
  const row=rows.find(r=>equal(r.offer,{actor,id,targets,rank}));
  check(row&&typeof decision==='string'&&/^a-[a-f0-9]{40}$/.test(decision));
  check(equal(s.last,{choice:{schema:1,actor,revision:1,id,targets,provider:'class',rank,mode:'slot',
    trigger:null,decision},local:{id,instance:2},events:targets.map(id=>({id})),rolls:[]}));
  check(equal(s.effects,targets.map(target=>({spell:id,caster:actor,rank,target,instance:2,
    concentration:false,start:h.clock,until:h.clock+seconds[id]}))));
  const expected=structuredClone(h);
  elapsed(expected,6);
  expected.clock+=6;
  check(expected.sheets[actor].slots[rank-1]>0);
  expected.sheets[actor].slots[rank-1]--;
  check(equal(s.fieldHost,expected)&&Object.keys(s.casters).length===2&&Object.keys(s.units).length===2);
  for(const k of seats){
    const a=expected.sheets[k],p=C.profile(a),{components,...caster}=s.casters[k],u=s.units[k];
    check(components&&equal(caster,fromSheet(library,C,a))&&u.hp===a.hp&&
      u.maxHp===p.maxHp-h.members[k].drain&&u.place===place&&u.ac===p.ac&&
      u.armored===(p.kit!=='unarmored')&&u.shield===!!p.shield&&equal(u.scores,a.scores)&&
      equal(u.conditions,[])&&!u.temp&&!u.dead);
  }
  return row;
}
function compare(dm,after,s,action,head,confirm){
  const h=after.play,{actor,play,revision}=h,{id,target,amount}=action.target;
  const rows=dm.resolve(after,{play,revision,head,rules:dm.rules,edition:dm.revision});
  check(rows.length===1&&rows[0].cause==='personal.'+id&&equal(rows[0].data,{actor,id,target,amount}));
  // Full-state comparison allows only the native history, journal line and
  // timed benefit in addition to the clock and the spell's one slot debit.
  const expected=structuredClone(s.fieldHost);
  expected.revision+=2;
  expected.history.push({id:action.id},{id:confirm.id});
  saveLines(expected,rows);
  expected.buffs??=[];
  for(const k of seats){
    const effect=s.effects.find(r=>r.target===k);
    if(effect)expected.buffs.push({spell:id,caster:actor,target:k,left:(effect.until-s.clock)/6});
    const profile=C.profile(h.sheets[k]);
    check(equal(Field.project(s,k,profile),{ac:Power.armor(h,k,profile),
      speed:profile.speed*5+(Power.buff(h,k,'longstrider')?10:0)}));
  }
  check(equal(expected,h));
}
function prepare({dm,ordinary,head,library}){
  check(library.edition===edition);
  const base=dm.restore(ordinary,head);
  eligible(base.play);
  const rows=choices(dm,base,library);
  const offers=Object.freeze(rows.map(r=>r.offer));
  function finish(reader,currentHead){
    check(currentHead===head&&dm.head(base)===head);
    // snapshot replays the isolated journal, including its private review.
    const {state,revision}=reader.snapshot();
    check(integer(revision)&&revision>=2);
    const {action}=paid(state,base.play,rows,library);
    const pending=dm.choose(base,{head,id:action.id});
    const confirmations=dm.scene(pending).actions.filter(a=>a.op==='confirm');
    check(confirmations.length===1);
    const confirm=confirmations[0],after=dm.choose(pending,{head:dm.head(pending),id:confirm.id});
    const next=dm.head(after);
    compare(dm,after,state,action,next,confirm);
    // Force cold replay. A cache hit on the original object is insufficient.
    const restored=dm.restore(structuredClone(after),next);
    check(equal(restored,after)&&dm.head(restored)===next);
    return Object.freeze({ordinary:restored,head:next});
  }
  return Object.freeze({offers,finish});
}
module.exports=Object.freeze({prepare});
