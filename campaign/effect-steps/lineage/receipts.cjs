'use strict';

// A data witness for independent receipt chains, never a reader or a route.
// The authority attests exact stored bytes, byte convention and a separately
// verified pre/post history. Only the submitted chains come from storage.
module.exports = function(records,input,host) {
  const {fields,integer,index,typed,requireValue}=host.inputs;
  const {authority,copies}=fields(input,['authority','copies'],'lineage');
  const hold=reason=>({status:'hold',reason,write:false});
  const {origin,play,heads}=authority;
  const key=x=>typeof x==='string' && /^[0-9a-f]{32}$/.test(x);
  const digest=x=>typeof x==='string' && /^[0-9a-f]{64}$/.test(x);
  if (!key(play) || authority.verified!==true || authority.ambiguities.length) return hold('owner');
  const copy=index(copies,'copies');
  const approved=index(heads,'heads');
  if (!approved.size || approved.size!==copy.size) return hold('membership');
  const domains=new Set();
  const proofIds=new Set();
  const bindings=[];
  for (const head of approved.values()) {
    const source=copy.get(head.id);
    if (!source || source.origin!==origin || source.version!==head.version ||
        head.domain!==source.domain || domains.has(head.domain)) return hold('generation');
    requireValue(typeof head.domain==='string' && head.domain.length>0,'lineage.domain');
    domains.add(head.domain);
    fields(source,['origin','domain','id','version','row','receipts'],'copy');
    const {row,receipts}=source;
    fields(row,['id','revision','body','seal'],'record');
    const revision=integer(row.revision,'revision',0);
    if (row.id!==play || row.revision!==head.revision || !digest(row.seal) ||
        row.seal!==head.seal || typeof row.body!=='string' ||
        host.digestText(row.body)!==head.digest) return hold('terminal');
    if (receipts.length!==revision+1 || head.paths.length!==receipts.length) return hold('count');
    const operations=new Set();
    let seal='';
    let last=null;
    for (const [i,item] of receipts.entries()) {
      fields(item,['id','revision','operation','digest'],'receipt');
      if (item.id!==play || item.revision!==i || !digest(item.digest) ||
          (i===0?item.operation!=='':!key(item.operation)) ||
          operations.has(item.operation)) return hold('sequence');
      operations.add(item.operation);
      const step=head.paths.at(i);
      const proof=typed(records,'Witness',step.proof);
      if (proofIds.has(proof.id) || proof.authority!==head.authority ||
          step.before!==last || step.digest!==item.digest || step.operation!==item.operation ||
          !digest(step.after) || proof.proof!==step.after) return hold('link');
      proofIds.add(proof.id);
      seal=host.digestText(JSON.stringify([head.domain,play,i,item.operation,item.digest,seal]));
      last=step.after;
    }
    requireValue(digest(last),'lineage.issuer');
    if (receipts.at(-1).digest!==head.digest || seal!==row.seal || last!==head.after)
      return hold('seal');
    bindings.push({id:head.id,revision,seal,digest:head.digest,after:last});
  }
  return {status:'linked',play,origin,bindings,write:false};
};
