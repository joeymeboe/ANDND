'use strict';

// The trusted installation owner supplies the signed decision, registry,
// installed generation and active save requirements. Only the passive pack
// is untrusted. A conditional plan cannot switch or delete any generation.
module.exports = function(records,input,host) {
  const {fields,index,ordered}=host.inputs;
  const {approval,registry,current,required,available,packet}=fields(input,
    ['approval','registry','current','required','available','packet'],'install');
  const stamp=x=>host.digestText(JSON.stringify(ordered(x)));
  const hold=reason=>({status:'hold',reason,active:current.generation});
  if (!approval || approval.authenticated!==true || approval.input!==stamp(packet) ||
      approval.base!==stamp(current) || approval.registry!==stamp(registry) ||
      approval.saves!==stamp(required)) return hold('authority');
  const compiled=host.compiler(records,packet,{digestText:host.digestText,registry,rules:host.rules});
  const {artifact,manifest}=compiled;
  if (approval.output!==manifest.output || manifest.rules!==current.rules ||
      artifact.id!==current.id || current.v!==artifact.v) return hold('incompatible');
  const installed=new Set(available);
  if (!manifest.bindings.every(id=>installed.has(id))) return hold('dependency');
  const definitions=index(artifact.definitions,'install.new');
  const old=index(current.members,'install.old');
  const members=[];
  for (const [id,row] of definitions) {
    const previous=old.get(id);
    const body=stamp(row);
    if (previous && (row.revision<previous.revision ||
        (row.revision===previous.revision && previous.body!==body))) return hold('revision');
    members.push({id,revision:row.revision,body});
  }
  const next=index(members,'install.members');
  for (const saved of required) {
    const member=next.get(saved.id);
    if (!member || member.body!==saved.body || member.revision!==saved.revision) return hold('save');
  }
  if (current.generation===manifest.output)
    return stamp(members)===stamp(current.members) ? {status:'unchanged',active:current.generation} : hold('revision');
  return {status:'conditional',expected:current.generation,retain:current.generation,
    next:{id:artifact.id,v:artifact.v,rules:manifest.rules,generation:manifest.output,members}};
};
