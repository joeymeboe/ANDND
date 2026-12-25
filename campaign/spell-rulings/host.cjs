// Called from trusted resolution or a stamped follow-up, never as a client
// command dispatcher. The shared engine owns permission, time and payment.
'use strict';
const {has,text}=require('./knowledge.cjs');
const check=ok=>{if(!ok)throw Error('Unavailable spell ruling.')};
const valid=id=>typeof id==='string'&&/^[a-z][a-z0-9-]{0,79}$/.test(id);
// A scene stamp is an opaque comparison value, never an object key.
const stamp=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*$/.test(v)&&v.length<=128;
function subject(s,id){
  check(valid(id)&&has(s.units,id));return s.units[id];
}
function choice(book,key){
  check(valid(key)&&has(book,key));return book[key];
}
function phrase(words){
  check(text(words).split(/\s+/u).length<=25);return words;
}
function sync(s,event){
  check(Number.isSafeInteger(s.clock)&&s.clock>=0&&s.revision===event.revision&&
    Number.isSafeInteger(s.revision)&&s.revision>=0&&event.stamp===s.sceneStamp&&stamp(event.stamp));
  subject(s,event.actor);
}
function begin(s,e,id,level,max=1,min=1){
  sync(s,e);
  check(e.spell===id&&e.kind==='resolved'&&valid(e.instance)&&!has(s.resolvedWorld,e.instance)&&
    Number.isSafeInteger(e.rank)&&e.rank>=level&&e.rank<=7&&Array.isArray(e.targets)&&
    e.targets.length>=min&&e.targets.length<=max&&new Set(e.targets).size===e.targets.length);
  for(const k of e.targets)subject(s,k);
  const out=structuredClone(s);
  (out.resolvedWorld??={})[e.instance]=id;
  out.revision++;
  return out;
}
function follow(s,e,spell){
  sync(s,e);
  const record=choice(s.conversations,e.instance);
  check(record.spell===spell&&s.clock<record.until&&record.started<=s.clock);
  const out=structuredClone(s);out.revision++;
  return {out,row:out.conversations[e.instance]};
}
module.exports={check,valid,stamp,subject,choice,phrase,sync,begin,follow};
