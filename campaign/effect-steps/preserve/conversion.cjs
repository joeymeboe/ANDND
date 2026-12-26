'use strict';

// Pure conversion of owner-attested inert records. Original bytes, active slot,
// last verified copy and authority mappings stay with the owner. Never parse a
// historical executable or choose an adapter based on a save-provided name.
module.exports = function(records,input,host) {
  const {fields,integer,index,identity,typed,ordered,requireValue}=host.inputs;
  const {facts,original,verified,preferences,authority,previous}=fields(input,
    ['facts','original','verified','preferences','authority','previous'],'migration');
  const hash=x=>host.digestText(JSON.stringify(ordered(x)));
  const keep=reason=>({status:'hold',reason,write:false});
  const {source,target,mapping,passages,decisions,approved,expected}=authority;
  const before=typed(records,'Lineage',source);
  const head=typed(records,'Head',target);
  if (approved!==true || !before.witnesses.length || before.ambiguities.length) return keep('lineage');
  if (before.original!==host.digestText(original) || before.lastVerified!==host.digestText(verified) ||
      before.preferenceHead!==hash(preferences) || before.origin!==head.origin ||
      preferences.play!==head.session || facts.play!==head.session || facts.revision!==head.revision)
    return keep('detached');
  if (before.history!==hash(facts.history) || authority.input!==hash(facts)) return keep('evidence');
  if (mapping!==hash(passages)) return keep('mapping');
  const rule=index(passages,'passages').get(before.format);
  if (!rule || rule.version!==facts.version || rule.target!==2) return keep('generation');
  const groups=new Map(Object.entries(facts));
  const moved=new Set();
  const copy=[];
  for (const entry of rule.fields) {
    const value=groups.get(identity(entry.from,'source.key'));
    const name=identity(entry.to,'target.key');
    if (value===undefined || moved.has(name)) return keep('mapping');
    moved.add(name);
    groups.delete(entry.from);
    copy.push([name,value]);
  }
  if (groups.size!==4 || !['version','play','revision','history'].every(key=>groups.has(key)))
    return keep('unmapped');
  const fixed=new Map(copy);
  const actors=index(fixed.get('data.members'),'members');
  const seats=new Set();
  const equipment=new Set();
  const claims=index(before.actors,'actors',a=>a);
  if (actors.size!==claims.size || !actors.size) return keep('actor');
  for (const member of actors.values()) {
    if (!claims.has(member.id) || seats.has(member.role) || member.sheet.id!==member.id ||
        !preferences.seats.some(s=>s.id===member.id && s.role===member.role)) return keep('actor');
    seats.add(member.role);
    for (const item of member.equipment) {
      if (equipment.has(item.id) || item.owner!==member.id) return keep('custody');
      equipment.add(item.id);
    }
    for (const account of member.balances) {
      if (integer(account.remaining,'balance',0)>integer(account.maximum,'capacity',0)) return keep('balance');
    }
    requireValue(member.place && member.position && member.facing!==undefined,'migration.location');
  }
  if (seats.size!==preferences.seats.length) return keep('actor');
  const prior=index(facts.history,'history');
  const order=Array.from(prior.keys());
  if (hash(decisions)!==hash(order)) return keep('history');
  const effects=fixed.get('data.effects'),clock=fixed.get('data.clock');
  if (effects.play!==head.session || effects.revision!==head.revision ||
      hash(effects.actors)!==hash(before.actors)) return keep('effects');
  const time=typed(records,'Measure',clock.clock);
  for (const row of index(effects.events,'effects').values()) {
    const effect=typed(records,'Effect',row);
    if (!claims.has(effect.subject) || !prior.has(effect.originEvent) || !effect.until ||
        effect.until.unit!==time.unit || effect.until.atoms<=time.atoms) return keep('duration');
  }
  const preserved=Array.from(moved).sort();
  const output={version:2,play:head.session,revision:head.revision,history:facts.history,...Object.fromEntries(copy)};
  const result=hash(output);
  if (result!==expected) return keep('comparison');
  const report=typed(records,'Migration',{id:authority.id,source:before,mapping,target:head,
    preserved,decisions,result:'conversion.staged'});
  const candidate={output,report,digest:result};
  if (previous!==null) {
    if (hash(previous)!==hash(candidate)) return keep('conflict');
    return {status:'unchanged',write:false,digest:result};
  }
  return {status:'stage',write:false,candidate};
};
