'use strict';
// The original admission pass measures personal ranks. A legal wand, staff,
// reward or feature can supply a rank absent from that list. Project just
// that already-eligible source, then reuse admission for the same policy.
// Never construct a grant, change the real caster or infer private choices.
const {admit}=require('../admission.cjs');
const {describe}=require('../bind.cjs');
const {ledger}=require('./knowledge-eligibility.cjs');
const {funding}=require('../../spell-access.cjs');
function funded(library,geometryFor,policies){
  const eligibleIds=policies.map(p=>p.id);
  const inventory=ledger(library,geometryFor,eligibleIds);
  const base=admit(library,geometryFor,policies);
  const direct=policies.filter(p=>{
    const d=describe(library.lookup(p.id));
    return !d.decision&&['standard','support','direct'].includes(d.adapter);
  }).map(p=>({id:p.id,measure:admit(library,geometryFor,[p]).plans}));
  function plans(s){
    const out=base.plans(s),k=s.turn.active;
    const awards=s.awardsActive&&s.spellAwards?.length;
    if(!s.spellItems?.length&&!awards&&!s.spellLedger?.records[k]?.features?.active)return out;
    const allowed=new Set(geometryFor(s,k).permitted?.[k]);
    for(const {id,measure} of direct){
      if(!allowed.has(id))continue;
      const covered=new Set(funding(s.casters[k],id).map(g=>g.rank));
      for(const r of inventory.routes(s,id)){
        if(r.kind==='personal'||covered.has(r.rank))continue;
        const {provider,rank,mode}=r;
        const staged=inventory.project(s,{id,actor:k,revision:s.revision,provider,rank,mode});
        const rows=measure(staged).filter(x=>x.id===id&&x.rank===rank);
        out.push(...rows);
        covered.add(rank);
      }
    }
    return out;
  }
  return {eligibleIds,handlers:base.handlers,plans};
}
module.exports=Object.freeze({funded});
