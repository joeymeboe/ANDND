'use strict';

// Map objects, labels and the action drawer all select the same control.
// Only expose current choices for known recipients. The final selection
// yields a command for the shared session, never a client-supplied effect.
module.exports = function(records,input,host) {
  const {fields,index,identity}=host.inputs;
  const {owner,selection}=fields(input,['owner','selection'],'controls');
  const {actor,head,authorized}=owner.scope;
  const {id,at,offer,price,target,back}=fields(selection,['id','at','offer','price','target','back'],'selection');
  const hidden={status:'unavailable'};
  if (authorized!==true || actor!==owner.roster.actor || owner.previous || owner.scope.spent.includes(id))
    return hidden;
  if (head.digest!==at || owner.control.action.id!==offer) return {status:'refresh',actor};
  const binding={actor,at,offer,id:identity(id,'controls.command')};
  const name=owner.definition.id;
  const prices=index(owner.definition.tiers,'controls.tiers');
  const people=index(owner.targets,'controls.targets');
  if (price!==null && !prices.has(price)) return hidden;
  const visible=new Set(owner.codec.scope.entities.filter(e=>e.active && e.visible).map(e=>e.id));
  function options(choice) {
    const targets=[];
    let terms=null;
    for (const t of people.values()) {
      if (!visible.has(t.id) || t.eligible!==true) continue;
      const request={kind:'decision',command:{...binding,reply:'select',options:[name,choice,t.id]}};
      const view=host.resolve(records,{owner,request});
      if (view.status!=='quoted') continue;
      targets.push({id:t.id,command:view.request.command});
      terms={choice,amount:view.price,resource:owner.definition.currency,benefit:view.benefit,
        action:owner.definition.timing,expiry:owner.definition.expiry};
    }
    return {targets,terms};
  }
  if (price===null || (back && target===null)) {
    const choices=[];
    for (const k of prices.keys()) {
      const row=options(k);
      if (row.terms) choices.push(row.terms);
    }
    return choices.length ? {status:'prices',actor,offer,definition:name,choices} : hidden;
  }
  const row=options(price);
  if (!row.terms) return hidden;
  if (back || target===null)
    return {status:'targets',actor,offer,terms:row.terms,targets:row.targets.map(t=>t.id)};
  const hit=row.targets.find(t=>t.id===target);
  return hit ? {status:'selected',actor,terms:row.terms,command:hit.command} : hidden;
};
