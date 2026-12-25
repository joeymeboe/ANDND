'use strict';
// Isolated exercises only. The host supplies a trusted compilation fingerprint,
// an actor and the already-witnessed trigger. No transitions, effects or writes.
const {createHash}=require('node:crypto');
const {createRules}=require('../rules-expansion/index.cjs');
const digest=text=>createHash('sha256').update(text).digest('hex');
function requireValue(ok){if(!ok)throw Error('Unverified mechanics exercise.');}
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9-]{0,48}$/.test(x);
function fields(row,names){
  requireValue(row && typeof row==='object' && Object.getPrototypeOf(row)===Object.prototype &&
    Reflect.ownKeys(row).length===names.length && names.every(name=>
      Object.hasOwn(row,name) && Object.hasOwn(Object.getOwnPropertyDescriptor(row,name),'value')));
}

function bind(C,bytes,approvedDigest){
  requireValue(typeof bytes==='string' && bytes.length<=65536 && digest(bytes)===approvedDigest);
  let batch;
  try{batch=JSON.parse(bytes);}catch{requireValue(false);}
  fields(batch,['format','scope','revision','checks']);
  requireValue(batch.format==='andnd.private.checks.1'&&batch.scope==='disposable-mechanics-only'&&
    /^[a-f0-9]{64}$/.test(batch.revision)&&Array.isArray(batch.checks)&&batch.checks.length>0&&batch.checks.length<=32);
  requireValue(JSON.stringify(batch)+'\n'===bytes);
  const cases=new Map(),rules=createRules(C),triggers=new Set();
  for(const item of batch.checks){
    fields(item,['id','requires','check']);
    requireValue(id(item.id)&&id(item.requires)&&!cases.has(item.id)&&!triggers.has(item.requires));
    requireValue(!Object.hasOwn(item.check,'advantage')&&!Object.hasOwn(item.check,'disadvantage'));
    rules.preview(C.intro('wizard'),item.check);
    cases.set(item.id,item);
    triggers.add(item.requires);
  }
  function exercise(input){
    const names=['decision','play','actor'];
    if(input && Object.hasOwn(input,'syntheticDisadvantage')) names.push('syntheticDisadvantage');
    fields(input,names);
    const {decision,play,actor,syntheticDisadvantage=false}=input;
    requireValue(cases.has(decision)&&id(play)&&typeof syntheticDisadvantage==='boolean');
    const item=cases.get(decision);
    const actorId=actor.id;
    const check=syntheticDisadvantage?{...item.check,disadvantage:1}:item.check;
    const session=rules.session({
      id:'p'+digest(JSON.stringify([approvedDigest,play,decision,actorId])).slice(0,60),
      actors:[actor],decisions:[{id:decision,check}]
    });
    function allow(context){
      fields(context,['decision','actor','trigger','present','revision','play']);
      requireValue(context.present===true && context.actor===actorId && context.play===play &&
        context.trigger===item.requires && context.decision===decision && context.revision===batch.revision);
    }
    function send(state,context,cmd){
      allow(context);
      return session.send(state,cmd);
    }
    function restore(text,head,context){
      allow(context);
      return session.restore(text,head);
    }
    return Object.freeze({start:session.start,checkpoint:session.checkpoint,send,restore});
  }
  return Object.freeze({exercise});
}
module.exports={bind};
