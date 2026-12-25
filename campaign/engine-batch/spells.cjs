'use strict';
// The book, reader and historical grants are three different authorities.
// Rejoin current readers instead of inferring availability from registration.
const {compile,register,sha}=require('../spell-build/compile.cjs');
const {audit}=require('../spell-build/audit.cjs');
const {inventory}=require('../magic-spells-readers.cjs');
const {coverage}=require('../spell-build/integration/knowledge-access.cjs');
const assert=require('node:assert/strict');

function build(){
  const compiled=compile(),host=register(compiled),catalog=audit(compiled.records);
  assert.equal(host.registered+host.native+catalog.heldIds.length,catalog.total);
  const access=coverage(compiled.records);
  const grants=new Map(access.rows.map(g=>[g.id,g]));
  const offers=new Map(compiled.records.map(r=>[r.id,[]]));
  for(const {id,status,source,mode} of inventory()){
    assert(offers.has(id),'Unknown reader ID '+id);
    offers.get(id).push({status,source,mode});
  }
  const summary={total:catalog.total,registered:host.registered+host.native,
    withReader:0,withoutReader:0,unresolvedScene:0,levels:{},casts:host.gameplayCasts};
  const rows=compiled.records.map(record=>{
    const {id,level,adapter,route,definition,world,decision}=record;
    const reader=offers.get(id),a=grants.get(id);
    assert(a,'Missing source review for '+id);
    const live=reader.some(o=>o.status==='playable');
    const count=summary.levels[level]??={total:0,withReader:0};
    count.total++;
    if(live){summary.withReader++;count.withReader++}
    else summary.withoutReader++;
    if(world.unresolved.length)summary.unresolvedScene++;
    const issues=[];
    if(route==='held')issues.push({code:'binding',action:'Resolve missing handler or registration.'});
    if(!live)issues.push({code:'reader-'+(adapter||route),
      action:'Review the reader for this family, including choices, payment, recovery and permitted ranks.'});
    for(const reason of world.unresolved)
      issues.push({code:'scene-'+reason,action:'Resolve the shared '+reason+' requirement against the scene reader.'});
    return {id,group:definition?.template??adapter??route,
      state:route==='held'?'held':issues.length?'review':'ready',issues,
      data:{level,route,decision:!!decision,reader,live,world,prior:a.prior,
        sources:{candidates:a.candidates,conditional:a.conditional,held:a.held},
        definitionHash:sha(JSON.stringify(record))}};
  });
  return {rows,summary};
}
module.exports={build};
