'use strict';
// In-memory coordinator. The scoped ticket and the local host authorization
// come from different owners. A ticket alone never runs a rule or shows prose.
const {check,fields,plain,wire,digest,fingerprint,integer}=require('../rules-expansion/record.cjs');
const original=require('./actor_outcomes.cjs');
const supplemental=require('./atlas_verdict.cjs');
const INDEX='1304d3cf3498bb23f7c932e0ef21757da0a5cd00767a0fc3fe9f664a638f96c6';

function bind(raw,scope,offer,owner){
  check(typeof raw==='string'&&digest(raw)===INDEX);
  const doc=JSON.parse(raw);
  plain(scope);fields(scope,['role','group','revision']);
  check(['story','source'].includes(scope.role)&&integer(scope.group,0,24)&&doc.revision===scope.revision);
  plain(offer);fields(offer,['authority','comparison','permissions','token']);
  const selected=Object.entries(doc.entries).filter(([,q])=>q.group===scope.group&&wire(q.views[scope.role])===wire(offer));
  check(selected.length===1);
  const [[id,row]]=selected;
  const ticket=offer.comparison;
  function project(answer,matched){
    check(!answer.terminal&&!answer.permissions.length&&(!matched||answer.reference));
    return Object.freeze({status:matched?'compare':'outside',permissions:Object.freeze([]),terminal:false,
      reference:matched?fingerprint([INDEX,ticket,answer.reference]):null});
  }
  if(row.extended){
    const {access,verdict}=owner;
    check(typeof verdict==='string'&&digest(verdict)===doc.parents[4]);
    const ext=JSON.parse(verdict).rows[id];
    check(access.group===scope.group&&access.entry===ext.entry&&access.revision===scope.revision);
    if(row.lane==='regional'){
      const inspect=supplemental.regional(owner.files,owner.branches,verdict,access);
      return Object.freeze({inspect(input,cp,held){
        const answer=inspect(input,cp,held);
        return project(answer,answer.status==='compare');
      }});
    }
    const api=supplemental.sample(verdict,access,owner.sample);
    return Object.freeze({inspect(cp,held){
      const answer=api.inspect(cp,held);
      return project(answer,answer.status==='compare');
    }});
  }
  const earlier=original.review(owner.role,owner.outcomes,owner.source);
  const repeat=row.lane==='repeat';
  const inspect=repeat?earlier.actorReader(owner.files):earlier.regionalReader(owner.files);
  return Object.freeze({inspect(input,cp,held){
    plain(held);fields(held,['play','actor','visit','head']);fields(cp,['text','head']);
    plain(input);
    check(input.id===held.play&&cp.head===held.head);
    const status=inspect(input,cp.text,cp.head);
    const s=JSON.parse(cp.text);
    if(repeat){
      const event=input.events[0];
      check(input.events.length===1&&event.id===held.visit&&event.actor===held.actor);
      return project(status,status.status==='repeat');
    }
    const visit=input.visits[s.position-1];
    check(row.lane==='regional'&&visit.id===held.visit&&visit.decision===row.decision);
    check(visit.participants[0].actor===held.actor);
    const match=s.results.at(-1).success===row.passes;
    check(!match||status.status==='compare');
    return project(status,match);
  }});
}

module.exports=Object.freeze({bind});
