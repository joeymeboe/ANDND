'use strict';
// Revision 12. Drop-in for dm-spell-access on the feature-aware host. An
// explicit source owner must verify the shared ki, daily and Pact balances.
// Item, award, class and non-opted-in records retain the original path.
const X=require('./dm-spell-access.cjs'),S=require('./dm-spell-special.cjs');
const R=require('./dm-spell-rights.cjs'),{isDeepStrictEqual:equal}=require('node:util');
const requireValid=v=>{if(!v)throw Error('Changed casting authority.')};
function featureSet(host,actor){
  const r=host.records[actor];
  // The common ki owner can be active without granting either the Shadow
  // or Four Elements lists. These two paths have their own event windows.
  if(r.policy.cls==='monk'&&['sun-soul','open-hand'].includes(r.features?.path))return null;
  return r.features?.active===true?r:null;
}
function query(lib,host,actor,id){
  const result=X.query(lib,host,actor,id),r=featureSet(host,actor);
  if(!r)return result;
  const p=X.restore(lib,host,actor);
  const [n,kind]=lib.lookup(id).casting[0];
  for(const offer of S.offers(lib,p,r,id)){
    if(offer.mode==='ritual'&&p.grants.some(g=>g.origin===offer.provider&&g.id===id&&
      g.mode==='ritual'&&g.ritualBook===offer.book))continue;
    if(n!==1||!['action','bonus'].includes(kind)||offer.mode!=='use'||offer.scribe||offer.chain){
      result.external.push({kind:'feature',offer});continue;
    }
    const {provider,rank,mode,stat,dc,attack,ki,daily,pact}=offer;
    const cost=ki||Number(daily||pact),count=ki?offer.remaining:pact?p.pools.pact.remaining:daily?1:null;
    requireValid(!result.routes.some(g=>g.provider===provider&&g.rank===rank&&g.mode===mode));
    result.routes.push({revision:host.revision,serial:host.balances[actor].serial,actor,id,
      rank,mode,provider,kind:'feature',instance:null,stat,dc,attack,cost,count,offer});
  }
  return result;
}
function project(lib,host,choice){
  if(choice.kind!=='feature')return X.project(lib,host,choice);
  const {actor,id}=choice;
  requireValid(query(lib,host,actor,id).routes.some(g=>equal(g,choice)));
  return S.project(lib,X.restore(lib,host,actor),host.records[actor],choice.offer);
}
function checkProfile(expected,actual){
  const {components,...p}=actual;requireValid(equal(expected,p));
}
function settle(lib,host,choice,before,paid,draw){
  if(choice.kind!=='feature')return X.settle(lib,host,choice,before,paid,draw);
  const {actor}=choice,q=paid.interrupt?.choice??paid.last?.choice;
  requireValid(q&&['actor','id','provider','rank','mode','revision'].every(k=>choice[k]===q[k])&&
    !host.pending&&!host.interrupt&&!before.pending&&!before.interrupt&&!paid.pending&&
    host.revision===before.revision&&paid.revision===before.revision+1&&
    equal(host.spellItems,before.spellItems)&&equal(host.spellAwards,before.spellAwards)&&
    equal(before.spellItems,paid.spellItems)&&equal(before.spellAwards,paid.spellAwards));
  checkProfile(project(lib,host,choice),before.casters[actor]);
  const base=X.restore(lib,host,actor);
  const {record,caster}=S.settle(lib,base,paid.casters[actor],host.records[actor],choice.offer,q);
  const out=structuredClone(host);
  out.records[actor]=record;
  out.revision=paid.revision;
  out.balances[actor]=R.record(host.balances[actor],caster,choice.serial);
  checkProfile(X.restore(lib,out,actor),caster);
  const state=structuredClone(paid);
  state.casters[actor]=caster;
  return {host:out,state,receipt:{ki:choice.offer.ki,pact:choice.offer.pact,daily:choice.offer.daily}};
}
function recover(host,e){
  // A trigger ledger must also settle its ward, use or attack window.
  requireValid(!host.triggerLedger?.[e.actor]&&!host.triggerPending&&!host.legacyPending);
  const out=X.recover(host,e);
  if(out.revision!==host.revision&&e.outcome==='complete'&&featureSet(host,e.actor))
    out.records[e.actor]=S.recover(host.records[e.actor],e);
  return out;
}
module.exports=Object.freeze({...X,query,project,settle,recover});
