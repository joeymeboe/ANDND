'use strict';

// The authenticated owner supplies the accepted registration, subject sheet,
// current grant and proof. Never issue a grant from a class, sample or price.
module.exports = function(records,input,host) {
  const {fields,typed,index,ordered,integer}=host.inputs;
  const {head,registry,definition,roster,choice,grant,witness}=fields(input,
    ['head','registry','definition','roster','choice','grant','witness'],'learned');
  const denied={status:'unavailable'};
  if (!choice || !witness || !registry) return denied;
  const stamp=data=>host.digestText(JSON.stringify(ordered(data)));
  const base=typed(records,'Head',head);
  const proof=typed(records,'Witness',witness);
  const binding=index(registry,'learned.registry').get(definition.id);
  if (!binding || stamp(registry)!==base.binding.definitions) return denied;
  const {edition,fields:slots,parent,mode,source,id:operation,terms,issuer}=binding;
  if (terms!==stamp(definition) ||
      definition.source!==source || definition.id!==operation ||
      proof.authority!=='rules' || proof.observer!==roster.actor || proof.at!==base.digest)
    return denied;
  const active=index(roster.grants,'learned.grants').get(grant);
  if (!active || active.active!==true || active.id!==active.record.id ||
      (active.until!==null && integer(active.until,'learned.until',0)<=integer(roster.tick,'learned.tick',0)))
    return denied;
  const record=typed(records,'Grant',active.record);
  if (record.source!==source || record.holder!==roster.actor ||
      record.definition!==operation || record.witness!==proof.id) return denied;
  fields(choice,['holder','issuer','edition','field','parent','mode','at','effective'],'learned.choice');
  if (choice.holder!==record.holder || choice.edition!==edition || choice.issuer!==issuer ||
      !slots.includes(choice.field) || choice.parent!==parent || choice.mode!==mode ||
      choice.at!==base.digest || choice.effective!==true) return denied;
  const earned=index(roster.earned,'learned.earned');
  for (const key of definition.requires) {
    const fact=earned.get(key);
    if (!fact || fact.present!==true || fact.source!==source || fact.actor!==record.holder) return denied;
  }
  // A content digest cannot prove selection. Check the distinct owner evidence
  // for exactly this grant, selection, active level and generation.
  if (proof.proof!==stamp({head:base,choice,grant:record,level:roster.level})) return denied;
  return {status:'bound',grant:record.id,definition:operation,actor:record.holder,at:base.digest,
    witness:proof.id,edition};
};
