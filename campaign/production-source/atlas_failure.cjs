'use strict';
// Desktop rule editor only. An unresolved outcome is never a successful
// disposition. The caller holds the accepted actor, visit and journal head.
const {open}=require('./atlas-branchbook.cjs');
const {check,fields,digest,integer,plain,fingerprint}=require('../rules-expansion/record.cjs');
const PIN='f16af7116404700d35fb1b5f3e57e505492626cb815b31843e760a2bf3195138';
function bind(files,branches,raw,access){
  check(typeof raw==='string'&&digest(raw)===PIN);
  const data=JSON.parse(raw),controller=open(files,branches);
  check(data.inputs[4]===digest(branches)&&data.inputs[5]===digest(files.regional)&&
    data.authority==='comparison-only'&&data.permissions.length===0);
  plain(access);fields(access,['role','revision','group','entry']);
  check(access.role==='rule'&&integer(access.group,0,24)&&access.revision===data.revision);
  const rows=Object.entries(data.rows).filter(([,v])=>v.entry===access.entry&&v.group===access.group);
  check(rows.length===1);
  const [[decision,binding]]=rows;
  check(binding.mode==='failure-only');
  return function inspect(scope,checkpoint,held){
    plain(held);fields(held,['actor','visit','head','play']);
    fields(checkpoint,['text','head']);
    check(scope.id===held.play&&checkpoint.head===held.head);
    const prior=controller.review(scope,checkpoint,held.visit);
    check(prior.health==='withheld'&&!prior.permissions.length&&prior.observers===0);
    const s=JSON.parse(checkpoint.text),v=scope.visits[s.position-1],r=s.results.at(-1);
    check(v.id===s.boundary&&v.id===held.visit&&v.decision===decision&&v.variant===0);
    check(v.participants.length===1&&v.participants[0].actor===held.actor&&v.region===binding.region);
    check(r.record===binding.record&&r.region===binding.region&&typeof r.success==='boolean'&&!r.effectsApplied);
    const basis=fingerprint([PIN,prior.review,held.actor,v.id,binding.entry]);
    const comparison=r.success?null:fingerprint([basis,binding.term.pin,binding.consequence.pin]);
    // Preserve the older flags, including any successful branch flag. Only
    // the additional source reference is unspecified for a successful save.
    return Object.freeze({basis,status:r.success?'unspecified':'inspect',comparison,permissions:Object.freeze([])});
  };
}
module.exports={bind};
