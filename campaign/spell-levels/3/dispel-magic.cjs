'use strict';
// PHB 2014 p. 234. Limit the continuation to audited creature links.
// The host decides whether any immunity, exception or nonstandard source
// precludes the ordinary procedure. A recipient never supplies the list.
const {check}=require('../../spell-rulings/host.cjs');
const Links=require('../../spell-engine/links.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const {ward}=require('./nondetection.cjs');
const id='dispel-magic';
function event({s,q,o,target,mod}){
  check(o.kind==='creature'&&o.standard===true&&Number.isSafeInteger(mod));
  const e={actor:q.actor,target,kind:'dispel',reviewed:true,revision:s.revision,mod,rank:q.rank};
  for(const k of ['advantage','disadvantage'])if(Object.hasOwn(o,k)){
    check(Number.isSafeInteger(o[k])&&o[k]>=0);
    e[k]=o[k];
  }
  if(Object.hasOwn(o,'fearInSight')){
    check(typeof o.fearInSight==='boolean');e.fearInSight=o.fearInSight;
  }
  return e;
}
function inspect(input){
  const {s,q}=input;
  return {sources:Links.eligible(s,event(input)),conditions:Conditions.list(s,q.actor)};
}
function apply(paid,input,facts,c,draw){
  // Fold cleanup into the one paid revision. A failed Counterspell might
  // already have consumed dice on this same command.
  const offset=paid.last.rolls.length;
  const out=Links.event({...paid,revision:input.s.revision},event(input),
    (sides,i)=>draw(sides,offset+i));
  out.last.rolls.push(...out.lastDispel.rolls);
  return out;
}
const handler=lookup=>ward({id,range:120,ability:true,inspect,apply},lookup);
module.exports=Object.freeze({id,handler});
