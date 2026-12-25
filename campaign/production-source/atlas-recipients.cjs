'use strict';
// Compare scoped evidence with the actual regional writer. Caller owns both
// checkpoint heads. No source prose or unlock reaches the narrator.
const {digest,wire,fields,check,key}=require('../rules-expansion/record.cjs');
const {open}=require('./atlas-branchbook.cjs');
const {load}=require('./regions-v2.cjs');
const PIN='8744b743faea2a6f28f4be35a4feb1b4d10e297ad4a3a3cb4e02639c71a7cf9d';
const hash=v=>digest(wire(v).replace(/[\x7f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))+'\n');
function witnesses(files,branches,raw){
  check(typeof raw==='string'&&raw.length<3000000&&digest(raw)===PIN);
  const data=JSON.parse(raw),book=open(files,branches),world=load(files);
  check(data.parents.includes(digest(branches))&&!data.permissions.length);
  return function inspect(scope,baseline,current,request){
    fields(request,['role','cue','visit','actor']);
    fields(current,['text','head']);
    const {cue,visit,actor}=request;
    check(request.role==='editor'&&typeof cue==='string'&&Object.hasOwn(data.recipients,cue)&&key(visit)&&key(actor));
    const claim=data.recipients[cue];
    book.review(scope,baseline,visit);
    const prior=JSON.parse(baseline.text);
    const api=world.tour(scope),state=api.restore(current.text,current.head);
    check(state.entries.length>=prior.entries.length&&wire(state.entries.slice(0,prior.entries.length))===wire(prior.entries));
    const frame=scope.visits[prior.position-1],result=prior.results.at(-1);
    check(frame.decision===claim.decision&&result.record===claim.record);
    const direct=claim.audience==='actor'?[frame.participants[0].actor]:frame.witnesses;
    const messages=api.observations(state,actor).filter(m=>m.source===visit);
    if(!messages.length)return {status:'unobserved',permissions:[]};
    check(result.success&&messages.length===1&&hash(messages[0].fact)===claim.claim);
    const m=messages[0];
    check(m.via==='direct'&&direct.includes(actor));
    return {status:m.via,permissions:[]};
  };
}
module.exports={witnesses};
