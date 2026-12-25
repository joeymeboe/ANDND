'use strict';
// Trusted offline editor. Read a single comparison, never a rule effect.
// Requests and saves carry no source text, threshold or eligibility assertion.
const {open}=require('./atlas-branchbook.cjs');
const {check,integer,fields,key,plain,digest,fingerprint,journal}=require('../rules-expansion/record.cjs');
const rules=require('../../game/dm-rules.js');
const PIN='53c219b23822ec253670e13c7a2df1723624e1ac0bf3b31bfbed6fd67b1b3776';

function select(raw,access){
  check(typeof raw==='string'&&digest(raw)===PIN);
  const data=JSON.parse(raw);
  plain(access);fields(access,['role','revision','group','entry']);
  check(data.authority==='comparison-only'&&!data.permissions.length&&!data.approvedEndings.length);
  check(access.role==='rule'&&access.revision===data.revision&&integer(access.group,0,24));
  const match=Object.values(data.rows).filter(q=>q.entry===access.entry&&q.group===access.group);
  check(match.length===1&&!match[0].permissions.length);
  return {row:match[0],inputs:data.inputs};
}

function result(row,basis,passes){
  check(typeof passes==='boolean');
  const match=row.passes===passes;
  return Object.freeze({status:match?'compare':'outside',
    reference:match?fingerprint([PIN,row.source,basis,row.verdict.pin]):null,
    permissions:Object.freeze([]),terminal:false});
}

function regional(files,branches,raw,access){
  const {row,inputs}=select(raw,access);
  check(row.mode==='regional');
  const reader=open(files,branches);
  check(inputs.regional===digest(files.regional)&&inputs.branches===digest(branches));
  return (scope,cp,held)=>{
    plain(held);fields(held,['play','visit','actor','head']);fields(cp,['text','head']);
    check(scope.id===held.play&&cp.head===held.head);
    const checked=reader.review(scope,cp,held.visit);
    check(!checked.permissions.length&&checked.observers===0&&checked.health==='withheld');
    const s=JSON.parse(cp.text),v=scope.visits[s.position-1],r=s.results.at(-1);
    check(s.boundary===held.visit&&v.id===held.visit&&v.variant===0&&v.decision===row.decision);
    check(v.region===row.region&&v.participants.length===1&&v.participants[0].actor===held.actor);
    check(r.record===row.record&&r.region===row.region&&!r.effectsApplied&&!r.terminal);
    // A passed check belongs to the old reader, never count it twice.
    return result(row,[checked.review,held.actor,v.id],r.success);
  };
}

function sample(raw,access,input){
  const {row}=select(raw,access);
  check(row.mode==='compact'||row.mode==='extra');
  plain(input);fields(input,['play','visit','actor','sheet']);
  const {play,visit,actor,sheet}=structuredClone(input);
  check(key(play)&&key(visit)&&key(actor)&&actor===sheet.id);
  const plan=rules.preview(sheet,row.option);
  check(rules.version==='5e-2014.1'&&plan.mode==='normal'&&!plan.autoFail&&plan.dice===1&&!plan.costs.length);
  const basis=[PIN,row.entry,play,visit,actor,sheet,rules.version];
  const base=['request','revision','verb','visit','actor'];
  const api=journal(basis,()=>({phase:'open',passed:null}),(s,c)=>{
    fields(c,c.verb==='confirm'?[...base,'face']:base);
    check(c.actor===actor&&c.visit===visit);
    if(c.verb==='prepare'){
      check(s.phase==='open');s.phase='prepared';return 'prepared';
    }
    check(s.phase==='prepared');
    if(c.verb==='cancel'){s.phase='open';return 'cancelled'}
    check(c.verb==='confirm'&&integer(c.face,1,20));
    const x=rules.resolve(sheet,row.option,[c.face]);
    check(!x.used.length&&x.actor===actor&&x.total===plan.modifier+c.face);
    s.phase='complete';s.passed=x.success;
    return fingerprint([s.basis,s.revision,x]);
  });
  function inspect(cp,held){
    plain(held);fields(held,['play','visit','actor','head']);fields(cp,['text','head']);
    check(held.play===play&&held.visit===visit&&held.actor===actor&&held.head===cp.head);
    const state=api.restore(cp.text,cp.head);
    check(state.phase==='complete'&&state.entries.at(-1).command.verb==='confirm');
    return result(row,cp.head,state.passed);
  }
  return Object.freeze({...api,inspect});
}

module.exports=Object.freeze({regional,sample});
