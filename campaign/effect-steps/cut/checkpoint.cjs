'use strict';

// Compare detached, independently issued facts at a single recovery boundary.
// No replay, choice generation, state inference or surviving-copy selection.
module.exports = function(records,input,host) {
  const {fields,typed,ordered,index}=host.inputs;
  const {journals,owner,history,heads}=fields(input,['journals','owner','history','heads'],'cut');
  const hold=(reason,step)=>({status:'hold',reason,step,write:false});
  const result=host.receipts(records,journals);
  if (result.status!=='linked') return hold(result.reason,null);
  const {origin,play,bindings}=result;
  const hash=data=>host.digestText(JSON.stringify(ordered(data)));
  const digest=x=>typeof x==='string' && /^[0-9a-f]{64}$/.test(x);
  if (owner.origin!==origin || owner.play!==play || !digest(owner.content) ||
      !digest(owner.edition) || !digest(owner.rules)) return hold('binding',null);
  // The owner supplies the sole attested end state and the list of issued
  // operations. A queue label, preference marker or newer copy cannot pick it.
  const sides=index(bindings,'cut.sides');
  const game=sides.get(owner.game);
  const prefs=sides.get(owner.preferences);
  if (sides.size!==2 || !game || !prefs || game===prefs) return hold('sides',null);
  const lines=index(journals.authority.heads,'cut.lines');
  const facts=lines.get(game.id).paths;
  const choices=lines.get(prefs.id).paths;
  if (history.length!==game.revision+prefs.revision+1 ||
      owner.issued.length!==history.length) return hold('history',null);
  let n=0,r=0,last=null;
  const used=new Set();
  const proofIds=new Set();
  for (const [i,row] of history.entries()) {
    fields(row,['q','actor','base','after','revision','ruleRevision'],'cut.row');
    const ref=owner.issued.at(i);
    const cmd=row.q;
    const who=typed(records,'Value',{kind:'ref',id:ref.actor});
    const proof=typed(records,'Witness',ref.outcome);
    if (row.actor!==who.id || ref.before!==last || row.base!==last ||
        cmd.play!==play || ref.operation!==cmd.operation ||
        typeof cmd.operation!=='string' || !/^[a-f0-9]{32}$/.test(cmd.operation) || used.has(cmd.operation) ||
        !digest(row.after) || row.after!==ref.after || row.after===last)
      return hold('identity',i);
    if (proof.authority!=='history' || proofIds.has(proof.id) ||
        !digest(ref.evidence) || proof.proof!==ref.evidence || hash(cmd)!==ref.input)
      return hold('outcome',i);
    if (i===0) {
      const {seed,...unseeded}=cmd;
      if (ref.lane!=='initial' || !Number.isSafeInteger(cmd.seed) || cmd.seed<0 ||
          cmd.seed>4294967295 || ![hash(unseeded),ref.input].includes(ref.original))
        return hold('initial',i);
    } else if (ref.lane==='decision') {
      n++;
      if (facts.at(n)?.operation!==cmd.operation) return hold('decision',i);
    } else if (ref.lane==='preference') {
      if (cmd.revision!==r || ref.mutable!==true) return hold('preference',i);
      r++;
      if (choices.at(r)?.operation!==cmd.operation) return hold('preference',i);
    } else return hold('lane',i);
    if (row.revision!==n || row.ruleRevision!==r || ref.game!==facts.at(n)?.after ||
        ref.preferences!==choices.at(r)?.after) return hold('lineage',i);
    if (hash([ref.game,ref.preferences,i,row.after,cmd.operation,who.id])!==ref.evidence)
      return hold('binding',i);
    used.add(cmd.operation);
    proofIds.add(proof.id);
    last=row.after;
  }
  if (n!==game.revision || r!==prefs.revision || last!==owner.terminal)
    return hold('detached',null);
  if (!heads.length) return hold('no-head',null);
  for (const candidate of heads) {
    if (candidate.play!==play || candidate.origin!==origin || candidate.head!==last ||
        candidate.revision!==n || candidate.ruleRevision!==r ||
        candidate.content!==owner.content || candidate.edition!==owner.edition ||
        candidate.rules!==owner.rules || candidate.seal!==owner.seal || !digest(owner.seal))
      return hold('divergent',null);
  }
  return {status:'correlated',head:last,revision:n,ruleRevision:r,decisions:used.size,write:false};
};
