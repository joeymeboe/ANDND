'use strict';
// Trusted single-class Wizard owner. One uninterrupted transcription, with
// no additional roll modifiers, discounts or tools outside this contract.
const {isDeepStrictEqual:equal}=require('node:util');
const L=require('./dm-spell-lists.cjs'),Prep=require('./spell-preparation.cjs');
const A=require('./spell-access.cjs'),Roll=require('./spell-engine/rolls.cjs');
const {skill}=require('./dm-spell-transcript.cjs');
const check=(v,k)=>{if(!v)throw Error('Scroll transcription: '+k)};
function inspect(lib,s){
  const {book,policy}=s,a=book.actor;
  check(policy.actor===a.actor&&policy.cls==='wizard'&&a.cls===policy.cls&&a.level===policy.level&&
    a.optional===(policy.optional??false)&&book.edition===lib.edition,'owner');
  const school=a.subclass;
  check(school===null||a.level>=2&&/^school-of-(abjuration|conjuration|divination|enchantment|evocation|illusion|necromancy|transmutation)$/.test(school),'school');
  check(policy.subclass==null&&!policy.discovery,'class exceptions');
  const view=L.view(lib,policy);
  L.wizardCheck(lib,policy,book.learned,book.copied);
  const input=Prep.input(view,book);
  check(!input.always.length,'outside grants');
  return {view,input};
}
function plan(lib,s){
  const {book,item,budget,policy,revision,arcana}=s,{actor,level}=policy;
  const {input}=inspect(lib,s);
  check(Number.isSafeInteger(revision)&&revision>=0&&revision<Number.MAX_SAFE_INTEGER,'revision');
  check(item?.group==='item-spell-scroll'&&item.quantity===1&&item.identified===true&&item.held===true&&
    item.owner===actor&&typeof item.instance==='string'&&/^[a-z][a-z0-9-]{0,45}$/.test(item.instance)&&
    !book.copied.some(x=>x.source.instance===item.instance),'physical item');
  const spell=lib.resolve(item.ref);
  check(spell.level>0&&L.lists(lib,policy).options.includes(spell.id)&&
    !input.learned.includes(spell.id),'ineligible entry');
  const cost=Prep.cost(book.actor,spell,level);
  check(budget?.bookAvailable===true&&['minutes','copper'].every(k=>
    Number.isSafeInteger(budget[k])&&budget[k]>=cost[k]),'budget');
  check(arcana?.plain===true,'unsupported modifier');
  const int=input.mods.int,proficiency=arcana.proficiency;
  return {edition:lib.edition,actor,revision,level,instance:item.instance,ref:lib.reference(spell.id),int,
    proficiency,cost,skill:skill(level,int,proficiency,spell.level)};
}
function finish(lib,s,quote,window,draw){
  const offer=plan(lib,s);
  check(equal(offer,quote),'stale approval');
  check(window?.complete===true&&window.uninterrupted===true&&window.actor===offer.actor&&
    window.revision===offer.revision&&window.minutes===offer.cost.minutes,'unearned study');
  const roll=Roll.resolve(offer.skill,draw);
  const next=structuredClone(s);
  next.revision++;
  next.item.quantity=0;
  for(const k of ['minutes','copper'])next.budget[k]-=offer.cost[k];
  if(roll.passes){
    const {actor,instance,ref,revision,int,proficiency}=offer;
    next.book.copied.push({level:offer.level,...offer.cost,
      source:{kind:'transcribed-scroll',actor,instance,ref,revision,int,proficiency,roll:structuredClone(roll)}});
  }
  inspect(lib,next);
  return {state:next,roll};
}
function profile(lib,s,spent={}){return A.derive(lib,inspect(lib,s).input,spent)}
module.exports=Object.freeze({inspect,plan,finish,profile});
