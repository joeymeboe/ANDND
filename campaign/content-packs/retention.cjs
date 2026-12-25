// Desktop only. Bookmarks, drafts and backups are host records. Never accept
// their contents, the policy, or a reader table from an enrolled client.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const compat=require('./compat.cjs');
const issued=new WeakSet();
const digest=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const check=ok=>{if(!ok)throw Error('Campaign content unavailable.')};
const hold=reason=>({ok:false,hold:reason});
const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype;
function valid(pin){
  return plain(pin)&&pin.v===1&&typeof pin.campaign==='string'&&pin.campaign.length>0&&
    digest(pin.set)&&digest(pin.reader)&&equal(pin,{v:1,campaign:pin.campaign,set:pin.set,reader:pin.reader});
}
function binding(resolved,rules){
  check(compat.isResolved(resolved)&&digest(rules));
  const pin=Object.freeze({v:1,campaign:resolved.index.campaign,set:resolved.digest,reader:rules});
  issued.add(pin);
  return pin;
}
function select(snapshot,{legacy,load,policy,readers}){
  try{
    if(!plain(snapshot))return hold('invalid-save');
    if(!Object.hasOwn(snapshot,'content')){
      const reader=legacy(structuredClone(snapshot));
      return reader?{ok:true,reader,binding:null,resolved:null}:hold('original-reader-required');
    }
    const pin=snapshot.content;
    if(!valid(pin)||pin.campaign!==policy.campaign)return hold('invalid-binding');
    const reader=readers.get(pin.reader);
    if(!reader)return hold('original-reader-required');
    const bundle=load(pin.set);
    if(!bundle)return hold('original-set-required');
    const resolved=compat.resolve(bundle,policy);
    if(resolved.digest!==pin.set)return hold('original-set-required');
    return {ok:true,reader,resolved,binding:binding(resolved,pin.reader)};
  }catch{return hold('content-unavailable')}
}

// A play-scoped store for spell-journal. The underlying transaction still
// seals the complete snapshot and owns duplicate operation checks. Existing
// snapshots can never gain or change a binding via commit.
function bound(store,play,pin){
  check(issued.has(pin));
  function read(id){
    check(id===play);
    const row=store.read(id);
    check(equal(row.snapshot.content,pin));
    return row;
  }
  function wrap(id,snapshot){
    check(id===play&&plain(snapshot)&&!Object.hasOwn(snapshot,'content'));
    // Preserve accessors and hidden fields so the journal's own JSON
    // checks reject them instead of silently dropping or invoking them.
    const copy=Object.create(Object.prototype,Object.getOwnPropertyDescriptors(snapshot));
    return Object.defineProperty(copy,'content',{value:pin,enumerable:true});
  }
  return Object.freeze({
    read,
    create:(id,snapshot,before)=>store.create(id,wrap(id,snapshot),before),
    commit(id,revision,operation,snapshot){
      const row=read(id);
      check(row.revision===revision||row.revision===revision+1);
      return store.commit(id,revision,operation,wrap(id,snapshot));
    }
  });
}
// Use this at the host's start boundary under its activation lock. Recheck
// the offer against the durable active pointer and the current trust table.
function fresh(current,offer,options){
  if(!valid(offer)||!equal(current?.active,offer))return hold('refresh-offer');
  return select({content:offer},options);
}
function writer(store,play,pin,game){
  check(game.initial.set===pin.set&&digest(game.library.edition));
  return require('../spell-journal.cjs').bind({...game,store:bound(store,play,pin),play,rules:pin.reader});
}

// Pure pointer plans. The activation owner persists them only after both
// ends have verified availability. No gameplay events on a default swap.
function defaults(current,next){
  check(issued.has(next));
  if(current!==null){
    check(valid(current.active)&&current.active.campaign===next.campaign&&
      (current.previous===null||valid(current.previous)&&current.previous.campaign===next.campaign));
  }
  const previous=equal(current?.active,next)?current.previous:current?.active;
  return Object.freeze({active:next,previous:previous?Object.freeze({...previous}):null});
}
function rollback(current,options){
  if(!current?.previous)return hold('no-previous-set');
  const result=select({content:current.previous},options);
  if(!result.ok)return result;
  try{return {...result,defaults:defaults(current,result.binding)}}
  catch{return hold('invalid-defaults')}
}
module.exports={binding,bound,select,writer,fresh,defaults,rollback};
