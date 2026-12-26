'use strict';

// Project the inventory part of one conditional session append. The writer
// must compare and publish the receipt, pool and item at the same revision.
module.exports = function(records,input,host) {
  const {fields,typed,requireValue,identity,integer,index,ordered}=host.inputs;
  const {session,objects,accounts,permissions}=fields(input,
    ['session','objects','accounts','permissions'],'inventory');
  const verdict=host.commit(records,session);
  if (verdict.status!=='append') return verdict;
  const actor=session.scope.actor,tx=verdict.transaction;
  const items=index(objects,'inventory.items'),pools=index(accounts,'inventory.pools');
  const refuse={status:'refused'};
  const operations=index(permissions,'inventory.operations');
  const charges=new Set(tx.payments.map(p=>p.change));
  const other=tx.changes.filter(c=>!charges.has(c.id));
  if (other.length!==1 || tx.next || tx.samples.length || verdict.receipt.outcome!=='committed') return refuse;
  const change=other[0],rule=operations.get(change.operation),before=items.get(change.subject);
  if (!rule || change.authority!=='inventory' || !before || before.owner!==actor ||
      rule.grant!==tx.grant || !before.allowed.includes(rule.id) ||
      before.revision!==tx.base.revision) return refuse;
  fields(before,['id','revision','owner','count','equipped','tags','allowed','benefit'],'item');
  const after={...before,revision:verdict.receipt.revision};
  integer(after.count,'inventory.count',1);
  requireValue(typeof after.equipped==='boolean','inventory.equipped');
  const tags=index(after.tags,'inventory.tags',x=>x);
  const args=new Map(Object.entries(change)).get('arguments');
  if (rule.kind==='transfer') {
    if (args.length!==1 || args[0].kind!=='ref' || args[0].id===actor ||
        !rule.recipients.includes(args[0].id)) return refuse;
    after.owner=args[0].id;
    after.equipped=false;
  } else {
    if (args.length) return refuse;
    if (rule.kind==='clear') {
      if (!tags.delete(identity(rule.tag,'inventory.tag'))) return refuse;
    } else if (rule.kind==='mark') {
      if (tags.has(identity(rule.tag,'inventory.tag'))) return refuse;
      tags.set(rule.tag,rule.tag);
    } else if (rule.kind==='wear' || rule.kind==='store') {
      const wear=rule.kind==='wear';
      if (before.equipped===wear || (wear && rule.deny.some(k=>tags.has(k)))) return refuse;
      after.equipped=wear;
    } else if (rule.kind==='consume') {
      after.count-=1;
    } else if (rule.kind==='destroy') after.count=0;
    else return refuse;
  }
  after.tags=Array.from(tags.keys()).sort();
  const same=(a,b)=>JSON.stringify(ordered(a))===JSON.stringify(ordered(b));
  if (!same(rule.prices,tx.payments.map(p=>({resource:p.resource,amount:p.amount,milestone:p.milestone})))) return refuse;
  for (const pay of tx.payments) {
    const pool=pools.get(pay.resource);
    if (pay.stage!=='paid' || !pool || pool.actor!==actor || pay.payer!==actor ||
        tx.changes.find(c=>c.id===pay.change)?.operation!==pool.debit ||
        pool.balance.unit!==pay.amount.unit || pool.balance.atoms<pay.amount.atoms) return refuse;
    typed(records,'Measure',pool.balance);
    pools.set(pool.id,{...pool,balance:{...pool.balance,atoms:pool.balance.atoms-pay.amount.atoms}});
  }
  function enabled(item) {
    const effect=item.benefit;
    return effect && item.count && item.equipped && !effect.deny.some(k=>item.tags.includes(k)) ?
      {source:item.id,owner:item.owner,definition:identity(effect.id,'inventory.benefit')} : null;
  }
  const old=enabled(before),current=enabled(after);
  return {status:'conditional',expected:verdict.expected,receipt:verdict.receipt,
    item:after.count?after:null,retired:after.count?null:before.id,
    accounts:Array.from(pools.values()),revoke:same(old,current)?null:old,grant:same(old,current)?null:current};
};
