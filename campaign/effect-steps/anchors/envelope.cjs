'use strict';

// Compare two detached phone slots to an independently attested journal cut.
// A match identifies evidence only. Never overwrite either slot or trim a row.
module.exports = function(records,input,host) {
  const {fields,integer,list}=host.inputs;
  const {slots,authority,cut}=fields(input,['slots','authority','cut'],'envelope');
  const hold=reason=>({status:'hold',reason,write:false});
  // The collector preserves JSON emission order and original bytes separately.
  // Never sort a record to make a seal match.
  const hash=x=>host.digestText(JSON.stringify(x));
  if (list(slots,'slots').length!==2 || authority.originals!==hash(slots)) return hold('originals');
  const {owner,journals,history}=fields(cut,['owner','journals','history'],'cut');
  if (authority.binding!==hash([owner.play,owner.origin,owner.edition,owner.content,owner.rules,
      authority.version,authority.reader,authority.generation,authority.local])) return hold('binding');
  // The storage contract describes the rules-change row as op=rules.
  // Never rewrite an operation before validating its issued bytes.
  const common=['op','play','width','operation'];
  const commands=new Map([
    ['initial',['new',['draft','seed'],['optionalRules','campaign']]],
    ['decision',['choose',['stamp','choice'],['advance','routine']]],
    ['preference',['rules',['stamp','values','revision'],[]]]
  ]);
  for (const [i,row] of history.entries()) {
    const command=commands.get(owner.issued.at(i)?.lane);
    if (!command || row.q?.op!==command[0] || ![320,390].includes(row.q.width)) return hold('command');
    fields(row.q,[...common,...command[1]],'envelope.command',command[2]);
  }
  let prior=null;
  const heads=[];
  for (const entry of slots) {
    if (entry===null) continue;
    const {data,seal}=fields(entry,['data','seal'],'envelope.slot');
    if (hash(data)!==seal) return hold('seal');
    if (prior!==null && prior!==seal) return hold('divergent');
    prior=seal;
    fields(data,['play','local','base','queue','offset','part','seen','reports','backups','conflict'],
      'outbox',['confirmed','synced','incompatible','keepLocal','lastBackup']);
    if (data.play!==owner.play || data.offset!==0 || data.part!==null || data.conflict!==null ||
        data.incompatible || data.keepLocal) return hold('branch');
    const c=fields(data.local,['v','reader','rules','generation','play','revision','snapshot','prefs','digest'],
      'envelope.checkpoint');
    if (c.v!==authority.version || c.reader!==authority.reader || c.play!==owner.play ||
        c.rules!==owner.rules || c.generation!==authority.generation || c.prefs?.v!==1 ||
        hash(c)!==authority.local || !c.snapshot) return hold('checkpoint');
    const n=integer(authority.acknowledged,'prefix',0);
    if (n>history.length || (n===0 ? data.base!==null :
        data.base?.digest!==history.at(n-1).after || hash(data.base)!==authority.base)) return hold('prefix');
    if (hash(list(data.queue,'queue'))!==hash(history.slice(n))) return hold('suffix');
    if (Object.hasOwn(data,'confirmed')) {
      const count=list(data.confirmed,'confirmed').length;
      if (count>n || hash(data.confirmed)!==hash(history.slice(n-count,n))) return hold('confirmed');
    }
    heads.push({play:c.play,origin:owner.origin,content:owner.content,edition:owner.edition,
      rules:c.rules,revision:c.revision,ruleRevision:c.prefs.revision,head:c.digest,seal});
  }
  if (!heads.length) return hold('missing');
  const proof=host.checkpoint(records,{journals,owner,history,heads});
  if (proof.status!=='correlated') return hold('history');
  return {status:'witnessed',originals:authority.originals,seal:prior,copies:heads.length,
    head:proof.head,pending:history.length-authority.acknowledged,write:false};
};
